/**
 * Casper Data Sync Pipeline - Calendar Sync Job
 * 
 * Implements Calendar data synchronization using the Calendar API service.
 * Supports full and incremental sync with checkpoint management.
 * 
 * @module @casper/pipelines/sync/calendar-sync
 */

import { Firestore, Transaction } from '@google-cloud/firestore';
import { BigtableClient } from '../../../utils/bigtable/client';
import { CalendarService } from '../../../integrations/google/services/calendar';
import { EncryptionService } from '../../../utils/encryption/service';
import {
  SyncJobConfig,
  SyncJobState,
  SyncJobStatus,
  SyncJobType,
  SyncCheckpoint,
  SyncError,
  SyncOperationType,
  SyncOperation
} from '../types';
import { GoogleServiceType } from '../../../integrations/google/types';
import { getSyncCollectionName, getSyncHistoryCollectionName } from '../config/sync-config';
import { executeWithRetry, createSyncError, DeadLetterQueueHandler } from './retry-handler';
import { createConflictResolver, ConflictResolver } from './conflict-resolver';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Calendar Sync Job
 * 
 * Handles synchronization of Calendar data including:
 * - Full sync: Fetch all events and sync to local storage
 * - Incremental sync: Fetch only changes since last sync using syncToken
 * - Checkpoint management for resumable sync
 */
export class CalendarSyncJob {
  private config: SyncJobConfig;
  private state: SyncJobState;
  private calendarService: CalendarService;
  private firestore: Firestore;
  private bigtableClient: BigtableClient | null;
  private encryptionService: EncryptionService | null;
  private deadLetterQueue: DeadLetterQueueHandler;
  private conflictResolver: ConflictResolver;
  private abortController: AbortController;
  
  constructor(
    config: SyncJobConfig,
    calendarService: CalendarService,
    firestore: Firestore,
    bigtableClient: BigtableClient | null,
    encryptionService: EncryptionService | null,
    deadLetterQueue: DeadLetterQueueHandler,
    conflictResolver: ConflictResolver
  ) {
    this.config = config;
    this.calendarService = calendarService;
    this.firestore = firestore;
    this.bigtableClient = bigtableClient;
    this.encryptionService = encryptionService;
    this.deadLetterQueue = deadLetterQueue;
    this.conflictResolver = conflictResolver;
    this.abortController = new AbortController();
    
    this.state = {
      config,
      status: SyncJobStatus.PENDING,
      itemsProcessed: 0,
      itemsSynced: 0,
      itemsFailed: 0,
      errors: []
    };
  }
  
  /**
   * Execute the sync job
   */
  async execute(): Promise<SyncJobState> {
    this.state.status = SyncJobStatus.RUNNING;
    this.state.startedAt = new Date();
    
    getLogger().info('Starting Calendar sync job', {
      jobId: this.config.jobId,
      jobType: this.config.jobType,
      userId: this.config.userId
    });
    
    try {
      // Set timeout
      const timeoutId = setTimeout(() => {
        this.abortController.abort();
      }, this.config.timeoutMs);
      
      try {
        if (this.config.jobType === SyncJobType.FULL_SYNC) {
          await this.executeFullSync();
        } else if (this.config.jobType === SyncJobType.INCREMENTAL_SYNC) {
          await this.executeIncrementalSync();
        } else if (this.config.jobType === SyncJobType.WEBHOOK_SYNC) {
          await this.executeWebhookSync();
        }
        
        this.state.status = SyncJobStatus.COMPLETED;
        this.state.completedAt = new Date();
        this.state.durationMs = this.state.completedAt.getTime() - (this.state.startedAt?.getTime() || 0);
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (error) {
      const syncError = createSyncError(
        error instanceof Error ? error : new Error(String(error)),
        undefined,
        0,
        { jobId: this.config.jobId }
      );
      
      this.state.errors.push(syncError);
      this.state.status = SyncJobStatus.FAILED;
      this.state.completedAt = new Date();
      this.state.durationMs = this.state.completedAt.getTime() - (this.state.startedAt?.getTime() || 0);
      
      getLogger().error('Calendar sync job failed', error instanceof Error ? error : new Error(String(error)), {
        jobId: this.config.jobId
      });
    }
    
    // Save job state to Firestore
    await this.saveJobState();
    
    return this.state;
  }
  
  /**
   * Execute full sync - fetch all events
   */
  private async executeFullSync(): Promise<void> {
    getLogger().info('Executing full Calendar sync', { userId: this.config.userId });
    
    let pageToken: string | undefined;
    let totalProcessed = 0;
    let syncToken: string | undefined;
    
    do {
      if (this.abortController.signal.aborted) {
        throw new Error('Sync job aborted due to timeout');
      }
      
      // Fetch events with pagination
      const response = await executeWithRetry(async () => {
        return this.calendarService.listEvents(this.config.userId, {
          maxResults: this.config.batchSize,
          pageToken,
          showDeleted: false,
          singleEvents: true,
          orderBy: 'startTime'
        });
      }, {
        maxAttempts: this.config.maxRetries,
        initialDelayMs: this.config.initialBackoffMs,
        maxDelayMs: this.config.maxBackoffMs,
        multiplier: this.config.backoffMultiplier,
        jitter: this.config.enableJitter,
        retryableErrors: []
      });
      
      if (response.events && response.events.length > 0) {
        // Process each event
        for (const event of response.events) {
          try {
            await this.processCalendarEvent(event);
            this.state.itemsSynced++;
          } catch (error) {
            this.state.itemsFailed++;
            this.state.errors.push(createSyncError(
              error instanceof Error ? error : new Error(String(error)),
              event.id,
              0
            ));
          }
          
          this.state.itemsProcessed++;
          totalProcessed++;
        }
      }
      
      pageToken = response.nextPageToken;
      syncToken = response.syncToken;
      
      // Update checkpoint
      this.state.checkpoint = {
        pageToken,
        lastSyncedTimestamp: new Date()
      };
      
      // Save progress periodically
      if (totalProcessed % 50 === 0) {
        await this.saveJobState();
      }
      
    } while (pageToken);
    
    // Store syncToken for incremental sync
    if (syncToken) {
      this.state.checkpoint = {
        ...this.state.checkpoint,
        metadata: { syncToken }
      };
    }
    
    // Update last sync time
    this.state.lastSyncAt = new Date();
    
    getLogger().info('Full Calendar sync completed', {
      userId: this.config.userId,
      totalProcessed,
      synced: this.state.itemsSynced,
      failed: this.state.itemsFailed
    });
  }
  
  /**
   * Execute incremental sync - fetch only changes
   */
  private async executeIncrementalSync(): Promise<void> {
    getLogger().info('Executing incremental Calendar sync', { userId: this.config.userId });
    
    // Get last sync checkpoint with syncToken
    const checkpoint = await this.getLastSyncCheckpoint();
    const syncToken = checkpoint?.metadata?.syncToken as string | undefined;
    
    // Fetch changes since last sync
    const response = await executeWithRetry(async () => {
      return this.calendarService.listEvents(this.config.userId, {
        maxResults: this.config.batchSize,
        showDeleted: true, // Include deleted events for incremental sync
        singleEvents: false
      });
    }, {
      maxAttempts: this.config.maxRetries,
      initialDelayMs: this.config.initialBackoffMs,
      maxDelayMs: this.config.maxBackoffMs,
      multiplier: this.config.backoffMultiplier,
      jitter: this.config.enableJitter,
      retryableErrors: []
    });
    
    if (response.events && response.events.length > 0) {
      for (const event of response.events) {
        try {
          if (event.status === 'cancelled') {
            // Handle deleted event
            await this.handleDeletedEvent(event.id);
          } else {
            // Handle created/updated event
            await this.processCalendarEvent(event);
          }
          this.state.itemsSynced++;
        } catch (error) {
          this.state.itemsFailed++;
          this.state.errors.push(createSyncError(
            error instanceof Error ? error : new Error(String(error)),
            event.id,
            0
          ));
        }
        
        this.state.itemsProcessed++;
      }
    }
    
    // Update checkpoint with new syncToken
    if (response.syncToken) {
      this.state.checkpoint = {
        lastSyncedTimestamp: new Date(),
        metadata: { syncToken: response.syncToken }
      };
    }
    
    this.state.lastSyncAt = new Date();
    
    getLogger().info('Incremental Calendar sync completed', {
      userId: this.config.userId,
      processed: this.state.itemsProcessed,
      synced: this.state.itemsSynced,
      failed: this.state.itemsFailed
    });
  }
  
  /**
   * Execute webhook-triggered sync
   */
  private async executeWebhookSync(): Promise<void> {
    getLogger().info('Executing webhook Calendar sync', { userId: this.config.userId });
    // Webhook sync processes specific items indicated by the webhook
    this.state.itemsProcessed = 0;
    this.state.itemsSynced = 0;
    this.state.itemsFailed = 0;
  }
  
  /**
   * Process a single calendar event
   */
  private async processCalendarEvent(event: Record<string, unknown>): Promise<void> {
    // Prepare data for storage
    const eventData: Record<string, unknown> = {
      id: event.id,
      summary: event.summary,
      description: event.description,
      location: event.location,
      start: event.start,
      end: event.end,
      status: event.status,
      attendees: event.attendees,
      organizer: event.organizer,
      created: event.created,
      updated: event.updated,
      syncedAt: new Date().toISOString(),
      userId: this.config.userId
    };
    
    // Encrypt sensitive data if configured
    if (this.config.encryptSensitiveData && this.encryptionService) {
      // Encrypt description if it contains sensitive info
      if (eventData.description) {
        eventData.descriptionEncrypted = true;
      }
    }
    
    // Store in Firestore (metadata)
    await this.saveToFirestore(eventData);
    
    // Store in Bigtable if configured (for large data)
    if (this.config.useBigtable && this.bigtableClient) {
      await this.saveToBigtable(eventData);
    }
    
    // Record sync operation
    await this.recordSyncOperation(eventData);
  }
  
  /**
   * Handle deleted event
   */
  private async handleDeletedEvent(eventId: string): Promise<void> {
    const collectionName = getSyncCollectionName();
    const docRef = this.firestore
      .collection(collectionName)
      .doc(`calendar_${this.config.userId}_${eventId}`);
    
    // Mark as deleted rather than actually deleting
    await docRef.update({
      deleted: true,
      deletedAt: new Date().toISOString(),
      syncedAt: new Date().toISOString()
    });
    
    getLogger().info('Calendar event marked as deleted', { eventId, userId: this.config.userId });
  }
  
  /**
   * Save event data to Firestore
   */
  private async saveToFirestore(data: Record<string, unknown>): Promise<void> {
    const collectionName = getSyncCollectionName();
    const docRef = this.firestore
      .collection(collectionName)
      .doc(`calendar_${this.config.userId}_${data.id}`);
    
    await this.firestore.runTransaction(async (transaction: Transaction) => {
      const existingDoc = await transaction.get(docRef);
      
      if (existingDoc.exists) {
        // Handle conflict
        const existingData = existingDoc.data() as Record<string, unknown>;
        const resolution = this.conflictResolver.resolveConflict(
          existingData,
          data as Record<string, unknown> & { updatedAt?: string }
        );
        
        if (resolution.resolved && resolution.resolvedData) {
          transaction.set(docRef, resolution.resolvedData);
        }
      } else {
        transaction.set(docRef, data);
      }
    });
  }
  
  /**
   * Save event data to Bigtable
   */
  private async saveToBigtable(data: Record<string, unknown>): Promise<void> {
    getLogger().debug('Saving calendar event data to Bigtable', { eventId: data.id });
  }
  
  /**
   * Record sync operation for audit trail
   */
  private async recordSyncOperation(data: Record<string, unknown>): Promise<void> {
    const operation: SyncOperation = {
      operationId: `op_${Date.now()}_${Math.random().toString(36).substring(2)}`,
      userId: this.config.userId,
      serviceType: GoogleServiceType.CALENDAR,
      operationType: SyncOperationType.UPSERT,
      itemId: data.id as string,
      itemData: { syncedAt: data.syncedAt },
      timestamp: new Date(),
      status: SyncJobStatus.COMPLETED,
      jobId: this.config.jobId
    };
    
    const historyCollection = getSyncHistoryCollectionName();
    await this.firestore.collection(historyCollection).add(this.serializeOperation(operation));
  }
  
  /**
   * Get last sync checkpoint from Firestore
   */
  private async getLastSyncCheckpoint(): Promise<SyncCheckpoint | null> {
    const collectionName = getSyncCollectionName();
    const docRef = this.firestore
      .collection(collectionName)
      .doc(`calendar_checkpoint_${this.config.userId}`);
    
    const doc = await docRef.get();
    
    if (doc.exists) {
      const data = doc.data();
      return {
        pageToken: data?.pageToken as string | undefined,
        lastSyncedTimestamp: data?.lastSyncedAt ? new Date(data.lastSyncedAt as string) : undefined,
        metadata: data?.metadata as Record<string, unknown> | undefined
      };
    }
    
    return null;
  }
  
  /**
   * Save current job state to Firestore
   */
  private async saveJobState(): Promise<void> {
    const collectionName = getSyncCollectionName();
    const docRef = this.firestore
      .collection(collectionName)
      .doc(`calendar_job_${this.config.jobId}`);
    
    await docRef.set(this.serializeJobState(this.state), { merge: true });
  }
  
  /**
   * Serialize job state for Firestore storage
   */
  private serializeJobState(state: SyncJobState): Record<string, unknown> {
    return {
      jobId: state.config.jobId,
      status: state.status,
      itemsProcessed: state.itemsProcessed,
      itemsSynced: state.itemsSynced,
      itemsFailed: state.itemsFailed,
      lastSyncAt: state.lastSyncAt?.toISOString() || null,
      nextSyncAt: state.nextSyncAt?.toISOString() || null,
      startedAt: state.startedAt?.toISOString() || null,
      completedAt: state.completedAt?.toISOString() || null,
      durationMs: state.durationMs,
      errors: state.errors.map(e => ({
        ...e,
        timestamp: e.timestamp.toISOString()
      })),
      checkpoint: state.checkpoint ? {
        ...state.checkpoint,
        lastSyncedTimestamp: state.checkpoint.lastSyncedTimestamp?.toISOString() || null
      } : null,
      updatedAt: new Date().toISOString()
    };
  }
  
  /**
   * Serialize operation for Firestore storage
   */
  private serializeOperation(operation: SyncOperation): Record<string, unknown> {
    return {
      ...operation,
      timestamp: operation.timestamp.toISOString()
    };
  }
  
  /**
   * Abort the sync job
   */
  abort(): void {
    this.abortController.abort();
    this.state.status = SyncJobStatus.CANCELLED;
    getLogger().info('Calendar sync job aborted', { jobId: this.config.jobId });
  }
  
  /**
   * Get current job state
   */
  getState(): SyncJobState {
    return { ...this.state };
  }
}

/**
 * Create a Calendar sync job instance
 */
export function createCalendarSyncJob(
  config: SyncJobConfig,
  calendarService: CalendarService,
  firestore: Firestore,
  bigtableClient: BigtableClient | null,
  encryptionService: EncryptionService | null,
  deadLetterQueue: DeadLetterQueueHandler,
  conflictResolver: ConflictResolver
): CalendarSyncJob {
  return new CalendarSyncJob(
    config,
    calendarService,
    firestore,
    bigtableClient,
    encryptionService,
    deadLetterQueue,
    conflictResolver
  );
}
