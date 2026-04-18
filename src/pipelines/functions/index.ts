/**
 * Casper Data Sync Pipeline - Cloud Functions
 * 
 * Cloud Function entry points for sync pipeline operations.
 * Deployed as Google Cloud Functions triggered by Pub/Sub and HTTP.
 * 
 * @module @casper/pipelines/functions
 */

import { Firestore } from '@google-cloud/firestore';
import { GmailService } from '../../../integrations/google/services/gmail';
import { CalendarService } from '../../../integrations/google/services/calendar';
import { TokenManager } from '../../../integrations/google/oauth/token-manager';
import { BigtableClient } from '../../../utils/bigtable/client';
import { EncryptionService } from '../../../utils/encryption/service';
import { PubSubMessage, CloudFunctionContext, SyncJobType } from '../types';
import { GoogleServiceType } from '../../../integrations/google/types';
import { createGmailSyncJob } from '../sync/gmail-sync';
import { createCalendarSyncJob } from '../sync/calendar-sync';
import { createSyncJobConfig } from '../config/sync-config';
import { createDeadLetterQueueHandler } from '../sync/retry-handler';
import { createConflictResolver } from '../sync/conflict-resolver';
import { createWebhookProcessor } from '../webhooks/webhook-processor';
import { createHealthChecker } from '../monitoring/health-checker';
import { createMetricsCollector } from '../monitoring/metrics-collector';
import { getLogger } from '../../../bot/utils/logger';

// Shim for process when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Shared Firestore instance
 */
let firestoreInstance: Firestore | null = null;

/**
 * Get or create Firestore instance
 */
function getFirestore(): Firestore {
  if (!firestoreInstance) {
    firestoreInstance = new Firestore({
      projectId: process.env.GOOGLE_CLOUD_PROJECT,
      databaseId: process.env.FIRESTORE_DATABASE_ID || '(default)'
    });
  }
  return firestoreInstance;
}

/**
 * Cloud Function: Gmail Full Sync
 * 
 * Triggered by Pub/Sub message or HTTP request.
 * Performs a full synchronization of Gmail data for a user.
 */
export async function gmailFullSync(
  message: PubSubMessage,
  context: CloudFunctionContext
): Promise<void> {
  getLogger().info('Gmail full sync function triggered', {
    eventId: context.eventId,
    messageId: message.messageId
  });
  
  try {
    // Parse message data
    const data = JSON.parse(Buffer.from(message.data, 'base64').toString('utf-8'));
    const userId = data.userId || message.attributes?.userId;
    
    if (!userId) {
      throw new Error('userId is required in message data or attributes');
    }
    
    // Initialize services
    const firestore = getFirestore();
    const tokenManager = new TokenManager(firestore);
    const gmailService = new GmailService(tokenManager);
    const bigtableClient = new BigtableClient({});
    const encryptionService = new EncryptionService('default');
    
    // Create sync job
    const config = createSyncJobConfig(userId, GoogleServiceType.GMAIL, SyncJobType.FULL_SYNC);
    const deadLetterQueue = createDeadLetterQueueHandler(firestore);
    const conflictResolver = createConflictResolver(firestore);
    
    const syncJob = createGmailSyncJob(
      config,
      gmailService,
      firestore,
      bigtableClient,
      encryptionService,
      deadLetterQueue,
      conflictResolver
    );
    
    // Execute sync
    const result = await syncJob.execute();
    
    getLogger().info('Gmail full sync completed', {
      jobId: config.jobId,
      status: result.status,
      itemsSynced: result.itemsSynced,
      itemsFailed: result.itemsFailed
    });
  } catch (error) {
    getLogger().error('Gmail full sync function failed', error instanceof Error ? error : new Error(String(error)));
    throw error;
  }
}

/**
 * Cloud Function: Gmail Incremental Sync
 * 
 * Triggered by Pub/Sub message on a schedule.
 * Performs an incremental synchronization of Gmail data.
 */
export async function gmailIncrementalSync(
  message: PubSubMessage,
  context: CloudFunctionContext
): Promise<void> {
  getLogger().info('Gmail incremental sync function triggered', {
    eventId: context.eventId
  });
  
  try {
    const data = JSON.parse(Buffer.from(message.data, 'base64').toString('utf-8'));
    const userId = data.userId || message.attributes?.userId;
    
    if (!userId) {
      throw new Error('userId is required');
    }
    
    const firestore = getFirestore();
    const tokenManager = new TokenManager(firestore);
    const gmailService = new GmailService(tokenManager);
    const bigtableClient = new BigtableClient({});
    const encryptionService = new EncryptionService('default');
    
    const config = createSyncJobConfig(userId, GoogleServiceType.GMAIL, SyncJobType.INCREMENTAL_SYNC);
    const deadLetterQueue = createDeadLetterQueueHandler(firestore);
    const conflictResolver = createConflictResolver(firestore);
    
    const syncJob = createGmailSyncJob(
      config,
      gmailService,
      firestore,
      bigtableClient,
      encryptionService,
      deadLetterQueue,
      conflictResolver
    );
    
    const result = await syncJob.execute();
    
    getLogger().info('Gmail incremental sync completed', {
      jobId: config.jobId,
      status: result.status
    });
  } catch (error) {
    getLogger().error('Gmail incremental sync function failed', error instanceof Error ? error : new Error(String(error)));
    throw error;
  }
}

/**
 * Cloud Function: Calendar Full Sync
 * 
 * Triggered by Pub/Sub message or HTTP request.
 * Performs a full synchronization of Calendar data for a user.
 */
export async function calendarFullSync(
  message: PubSubMessage,
  context: CloudFunctionContext
): Promise<void> {
  getLogger().info('Calendar full sync function triggered', {
    eventId: context.eventId
  });
  
  try {
    const data = JSON.parse(Buffer.from(message.data, 'base64').toString('utf-8'));
    const userId = data.userId || message.attributes?.userId;
    
    if (!userId) {
      throw new Error('userId is required');
    }
    
    const firestore = getFirestore();
    const tokenManager = new TokenManager(firestore);
    const calendarService = new CalendarService(tokenManager);
    const bigtableClient = new BigtableClient({});
    const encryptionService = new EncryptionService('default');
    
    const config = createSyncJobConfig(userId, GoogleServiceType.CALENDAR, SyncJobType.FULL_SYNC);
    const deadLetterQueue = createDeadLetterQueueHandler(firestore);
    const conflictResolver = createConflictResolver(firestore);
    
    const syncJob = createCalendarSyncJob(
      config,
      calendarService,
      firestore,
      bigtableClient,
      encryptionService,
      deadLetterQueue,
      conflictResolver
    );
    
    const result = await syncJob.execute();
    
    getLogger().info('Calendar full sync completed', {
      jobId: config.jobId,
      status: result.status
    });
  } catch (error) {
    getLogger().error('Calendar full sync function failed', error instanceof Error ? error : new Error(String(error)));
    throw error;
  }
}

/**
 * Cloud Function: Calendar Incremental Sync
 * 
 * Triggered by Pub/Sub message on a schedule.
 * Performs an incremental synchronization of Calendar data.
 */
export async function calendarIncrementalSync(
  message: PubSubMessage,
  context: CloudFunctionContext
): Promise<void> {
  getLogger().info('Calendar incremental sync function triggered', {
    eventId: context.eventId
  });
  
  try {
    const data = JSON.parse(Buffer.from(message.data, 'base64').toString('utf-8'));
    const userId = data.userId || message.attributes?.userId;
    
    if (!userId) {
      throw new Error('userId is required');
    }
    
    const firestore = getFirestore();
    const tokenManager = new TokenManager(firestore);
    const calendarService = new CalendarService(tokenManager);
    const bigtableClient = new BigtableClient({});
    const encryptionService = new EncryptionService('default');
    
    const config = createSyncJobConfig(userId, GoogleServiceType.CALENDAR, SyncJobType.INCREMENTAL_SYNC);
    const deadLetterQueue = createDeadLetterQueueHandler(firestore);
    const conflictResolver = createConflictResolver(firestore);
    
    const syncJob = createCalendarSyncJob(
      config,
      calendarService,
      firestore,
      bigtableClient,
      encryptionService,
      deadLetterQueue,
      conflictResolver
    );
    
    const result = await syncJob.execute();
    
    getLogger().info('Calendar incremental sync completed', {
      jobId: config.jobId,
      status: result.status
    });
  } catch (error) {
    getLogger().error('Calendar incremental sync function failed', error instanceof Error ? error : new Error(String(error)));
    throw error;
  }
}

/**
 * Cloud Function: Webhook Processor
 * 
 * Triggered by Pub/Sub message from Google push notifications.
 * Processes webhook events for Gmail and Calendar.
 */
export async function webhookProcessor(
  message: PubSubMessage,
  context: CloudFunctionContext
): Promise<void> {
  getLogger().info('Webhook processor function triggered', {
    eventId: context.eventId
  });
  
  try {
    const firestore = getFirestore();
    const tokenManager = new TokenManager(firestore);
    const gmailService = new GmailService(tokenManager);
    const calendarService = new CalendarService(tokenManager);
    
    const processor = createWebhookProcessor(firestore, gmailService, calendarService);
    
    await processor.processPubSubMessage(message);
    
    getLogger().info('Webhook processed successfully', {
      messageId: message.messageId
    });
  } catch (error) {
    getLogger().error('Webhook processor function failed', error instanceof Error ? error : new Error(String(error)));
    throw error;
  }
}

/**
 * Cloud Function: Health Check
 * 
 * Triggered by HTTP request or scheduled Pub/Sub.
 * Returns the current health status of the sync pipeline.
 */
export async function healthCheck(
  _req: unknown,
  _res: unknown
): Promise<{ status: string; components: unknown[] }> {
  try {
    const firestore = getFirestore();
    const bigtableClient = new BigtableClient({});
    
    const healthChecker = createHealthChecker(firestore, bigtableClient);
    const summary = await healthChecker.runAllChecks();
    
    return {
      status: summary.overallStatus,
      components: summary.components
    };
  } catch (error) {
    getLogger().error('Health check function failed', error instanceof Error ? error : new Error(String(error)));
    throw error;
  }
}

/**
 * Cloud Function: Metrics Collector
 * 
 * Triggered by HTTP request or scheduled Pub/Sub.
 * Returns current sync pipeline metrics.
 */
export async function metricsCollector(
  _req: unknown,
  _res: unknown
): Promise<unknown> {
  try {
    const firestore = getFirestore();
    const collector = createMetricsCollector(firestore);
    return collector.getMetrics();
  } catch (error) {
    getLogger().error('Metrics collector function failed', error instanceof Error ? error : new Error(String(error)));
    throw error;
  }
}

// Shim for Buffer
declare const Buffer: {
  from(data: string, encoding?: string): { toString(encoding: string): string };
};
