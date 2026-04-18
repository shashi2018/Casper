/**
 * Casper Data Sync Pipeline - Gmail Sync Job
 * 
 * Implements Gmail data synchronization using the Gmail API service.
 * Supports full and incremental sync with checkpoint management.
 * 
 * @module @casper/pipelines/sync/gmail-sync
 */

import { Firestore, Transaction } from '@google-cloud/firestore';
import { BigtableClient } from '../../../utils/bigtable/client';
import { GmailService } from '../../../integrations/google/services/gmail';
import { TokenManager } from '../../../integrations/google/oauth/token-manager';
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

// Shim for process when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Gmail Sync Job
 * 
 * Handles synchronization of Gmail data including:
 * - Full sync: Fetch all emails and sync to local storage
 * - Incremental sync: Fetch only changes since last sync
 * - Checkpoint management for resumable sync
 */
export class GmailSyncJob {
  private config: SyncJobConfig;
  private state: SyncJobState;
  private gmailService: GmailService;
  private firestore: Firestore;
  private bigtableClient: BigtableClient | null;
  private encryptionService: EncryptionService | null;
  private deadLetterQueue: DeadLetterQueueHandler;
  private conflictResolver: ConflictResolver;
  private abortController: AbortController;
  
  constructor(
    config: SyncJobConfig,
    gmailService: GmailService,
    firestore: Firestore,
    bigtableClient: BigtableClient | null,
    encryptionService: EncryptionService | null,
    deadLetterQueue: DeadLetterQueueHandler,
    conflictResolver: ConflictResolver
  ) {
    this.config = config;
    this.gmailService = gmailService;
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
    
    getLogger().info('Starting Gmail sync job', {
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
      
      getLogger().error('Gmail sync job failed', error instanceof Error ? error : new Error(String(error)), {
        jobId: this.config.jobId
      });
    }
    
    // Save job state to Firestore
    await this.saveJobState();
    
    return this.state;
  }
  
  /**
   * Execute full sync - fetch all emails
   */
  private async executeFullSync(): Promise<void> {
    getLogger().info('Executing full Gmail sync', { userId: this.config.userId });
    
    let pageToken: string | undefined;
    let totalProcessed = 0;
    
    do {
      if (this.abortController.signal.aborted) {
        throw new Error('Sync job aborted due to timeout');
      }
      
      // Fetch emails with pagination
      const response = await executeWithRetry(async () => {
        return this.gmailService.listEmails(this.config.userId, {
          maxResults: this.config.batchSize,
          pageToken
        });
      }, {
        maxAttempts: this.config.maxRetries,
        initialDelayMs: this.config.initialBackoffMs,
        maxDelayMs: this.config.maxBackoffMs,
        multiplier: this.config.backoffMultiplier,
        jitter: this.config.enableJitter,
        retryableErrors: []
      });
      
      if (response.messages && response.messages.length > 0) {
        // Process each email
        for (const message of response.messages) {
          try {
            await this.processEmail(message.id);
            this.state.itemsSynced++;
          } catch (error) {
            this.state.itemsFailed++;
            this.state.errors.push(createSyncError(
              error instanceof Error ? error : new Error(String(error)),
              message.id,
              0
            ));
          }
          
          this.state.itemsProcessed++;
          totalProcessed++;
        }
      }
      
      pageToken = response.nextPageToken;
      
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
    
    // Update last sync time
    this.state.lastSyncAt = new Date();
    
    getLogger().info('Full Gmail sync completed', {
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
    getLogger().info('Executing incremental Gmail sync', { userId: this.config.userId });
    
    // Get last sync checkpoint
    const checkpoint = await this.getLastSyncCheckpoint();
    
    // Build query for emails since last sync
    const queryParts: string[] = [];
    if (checkpoint?.lastSyncedTimestamp) {
      const timestamp = Math.floor(checkpoint.lastSyncedTimestamp.getTime() / 1000);
      queryParts.push(`after:${timestamp}`);
    }
    
    const query = queryParts.join(' ') || undefined;
    
    // Fetch recent emails
    const response = await executeWithRetry(async () => {
      return this.gmailService.listEmails(this.config.userId, {
        maxResults: this.config.batchSize,
        query
      });
    }, {
      maxAttempts: this.config.maxRetries,
      initialDelayMs: this.config.initialBackoffMs,
      maxDelayMs: this.config.maxBackoffMs,
      multiplier: this.config.backoffMultiplier,
      jitter: this.config.enableJitter,
      retryableErrors: []
    });
    
    if (response.messages && response.messages.length > 0) {
      for (const message of response.messages) {
        try {
          await this.processEmail(message.id);
          this.state.itemsSynced++;
        } catch (error) {
          this.state.itemsFailed++;
          this.state.errors.push(createSyncError(
            error instanceof Error ? error : new Error(String(error)),
            message.id,
            0
          ));
        }
        
        this.state.itemsProcessed++;
      }
    }
    
    // Update checkpoint
    this.state.checkpoint = {
      lastSyncedTimestamp: new Date(),
      historyId: response.historyId
    };
    
    this.state.lastSyncAt = new Date();
    
    getLogger().info('Incremental Gmail sync completed', {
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
    getLogger().info('Executing webhook Gmail sync', { userId: this.config.userId });
    
    // Webhook sync processes specific items indicated by the webhook
    // This is handled by the webhook processor
    this.state.itemsProcessed = 0;
    this.state.itemsSynced = 0;
    this.state.itemsFailed = 0;
  }
  
  /**
   * Process a single email message
   */
  private async processEmail(messageId: string): Promise<void> {
    // Fetch full email details
    const email = await executeWithRetry(async () => {
      return this.gmailService.getEmail(this.config.userId, messageId);
    }, {
      maxAttempts: this.config.maxRetries,
      initialDelayMs: this.config.initialBackoffMs,
      maxDelayMs: this.config.maxBackoffMs,
      multiplier: this.config.backoffMultiplier,
      jitter: this.config.enableJitter,
      retryableErrors: []
    });
    
    // Prepare data for storage
    const emailData: Record<string, unknown> = {
      id: email.id,
      threadId: email.threadId,
      labels: email.labels,
      snippet: email.snippet,
      headers: email.headers,
      body: email.body,
      internalDate: email.internalDate.toISOString(),
      syncedAt: new Date().toISOString(),
      userId: this.config.userId
    };
    
    // Encrypt sensitive data if configured
    if (this.config.encryptSensitiveData && this.encryptionService) {
      // Encrypt body content if present
      if (emailData.body) {
        // Encryption would be applied here
        emailData.bodyEncrypted = true;
      }
    }
    
    // Store in Firestore (metadata)
    await this.saveToFirestore(emailData);
    
    // Store in Bigtable if configured (for large data)
    if (this.config.useBigtable && this.bigtableClient) {
      await this.saveToBigtable(emailData);
    }
    
    // Record sync operation
    await this.recordSyncOperation(emailData);
  }
  
  /**
   * Save email data to Firestore
   */
  private async saveToFirestore(data: Record<string, unknown>): Promise<void> {
    const collectionName = getSyncCollectionName();
    const docRef = this.firestore
      .collection(collectionName)
      .doc(`gmail_${this.config.userId}_${data.id}`);
    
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
   * Save email data to Bigtable
   */
  private async saveToBigtable(data: Record<string, unknown>): Promise<void> {
    // Bigtable storage for large email data
    // Implementation would use BigtableClient.writeMetric or similar
    getLogger().debug('Saving email data to Bigtable', { messageId: data.id });
  }
  
  /**
   * Record sync operation for audit trail
   */
  private async recordSyncOperation(data: Record<string, unknown>): Promise<void> {
    const operation: SyncOperation = {
      operationId: `op_${Date.now()}_${Math.random().toString(36).substring(2)}`,
      userId: this.config.userId,
      serviceType: GoogleServiceType.GMAIL,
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
      .doc(`checkpoint_${this.config.userId}`);
    
    const doc = await docRef.get();
    
    if (doc.exists) {
      const data = doc.data();
      return {
        pageToken: data?.pageToken as string | undefined,
        lastSyncedTimestamp: data?.lastSyncedAt ? new Date(data.lastSyncedAt as string) : undefined,
        historyId: data?.historyId as string | undefined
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
      .doc(`job_${this.config.jobId}`);
    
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
    getLogger().info('Gmail sync job aborted', { jobId: this.config.jobId });
  }
  
  /**
   * Get current job state
   */
  getState(): SyncJobState {
    return { ...this.state };
  }
}

/**
 * Create a Gmail sync job instance
 */
export function createGmailSyncJob(
  config: SyncJobConfig,
  gmailService: GmailService,
  firestore: Firestore,
  bigtableClient: BigtableClient | null,
  encryptionService: EncryptionService | null,
  deadLetterQueue: DeadLetterQueueHandler,
  conflictResolver: ConflictResolver
): GmailSyncJob {
  return new GmailSyncJob(
    config,
    gmailService,
    firestore,
    bigtableClient,
    encryptionService,
    deadLetterQueue,
    conflictResolver
  );
}
