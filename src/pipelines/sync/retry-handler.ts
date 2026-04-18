/**
 * Casper Data Sync Pipeline - Retry Handler
 * 
 * Implements exponential backoff with jitter for retrying failed sync operations.
 * Includes dead letter queue handling for permanently failed operations.
 * 
 * @module @casper/pipelines/sync/retry-handler
 */

import { Firestore } from '@google-cloud/firestore';
import {
  RetryConfig,
  DEFAULT_RETRY_CONFIG,
  SyncError,
  SyncErrorType,
  DeadLetterEntry,
  SyncJobConfig
} from '../types';
import { getDeadLetterCollectionName } from '../config/sync-config';
import { getLogger } from '../../../bot/utils/logger';

// Shim for crypto when @types/node is not available
declare const require: (name: string) => any;

/**
 * Generate a unique identifier
 */
function generateId(): string {
  try {
    const crypto = require('crypto');
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).substring(2)}`;
  }
}

/**
 * Calculate delay with exponential backoff and optional jitter
 * 
 * @param attempt - Current attempt number (0-based)
 * @param config - Retry configuration
 * @returns Delay in milliseconds
 */
export function calculateBackoffDelay(attempt: number, config: RetryConfig): number {
  const { initialDelayMs, maxDelayMs, multiplier, jitter } = config;
  
  // Calculate exponential backoff
  let delay = initialDelayMs * Math.pow(multiplier, attempt);
  
  // Apply jitter if enabled
  if (jitter) {
    // Add random jitter between 0 and 50% of the delay
    delay = delay * (0.5 + Math.random() * 0.5);
  }
  
  // Cap at maximum delay
  return Math.min(delay, maxDelayMs);
}

/**
 * Sleep for specified milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Execute a function with retry logic and exponential backoff
 * 
 * @param fn - Function to execute
 * @param config - Retry configuration
 * @param onError - Optional error callback
 * @returns Result of the function
 */
export async function executeWithRetry<T>(
  fn: () => Promise<T>,
  config: RetryConfig = DEFAULT_RETRY_CONFIG,
  onError?: (error: Error, attempt: number, delay: number) => void
): Promise<T> {
  let lastError: Error | null = null;
  
  for (let attempt = 0; attempt <= config.maxAttempts; attempt++) {
    try {
      if (attempt > 0) {
        const delay = calculateBackoffDelay(attempt - 1, config);
        getLogger().info(`Retry attempt ${attempt}/${config.maxAttempts}, waiting ${delay}ms`, {
          attempt,
          maxAttempts: config.maxAttempts,
          delay
        });
        
        if (onError && lastError) {
          onError(lastError, attempt, delay);
        }
        
        await sleep(delay);
      }
      
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      // Check if error is retryable
      if (!isRetryableError(lastError, config)) {
        getLogger().error('Non-retryable error encountered', lastError);
        throw lastError;
      }
      
      getLogger().warn(`Attempt ${attempt + 1}/${config.maxAttempts + 1} failed`, {
        attempt: attempt + 1,
        maxAttempts: config.maxAttempts + 1,
        error: lastError.message
      });
    }
  }
  
  // All retries exhausted
  throw lastError || new Error('All retry attempts exhausted');
}

/**
 * Check if an error is retryable based on configuration
 */
export function isRetryableError(error: Error, config: RetryConfig): boolean {
  // Check error message for known retryable patterns
  const retryablePatterns = [
    'ECONNRESET',
    'ECONNREFUSED',
    'ETIMEDOUT',
    'ENOTFOUND',
    'rate limit',
    'quota exceeded',
    'too many requests',
    '429',
    '500',
    '502',
    '503',
    '504'
  ];
  
  const errorMessage = error.message.toLowerCase();
  
  // Check if any retryable pattern matches
  const isRetryableByMessage = retryablePatterns.some(pattern => 
    errorMessage.includes(pattern.toLowerCase())
  );
  
  return isRetryableByMessage;
}

/**
 * Create a sync error from an error object
 */
export function createSyncError(
  error: Error,
  itemId?: string,
  retryAttempt: number = 0,
  context?: Record<string, unknown>
): SyncError {
  const errorType = classifyError(error);
  
  return {
    errorId: generateId(),
    errorType,
    message: error.message,
    stack: error.stack,
    itemId,
    retryAttempt,
    isRetryable: isRetryableError(error, DEFAULT_RETRY_CONFIG),
    timestamp: new Date(),
    context
  };
}

/**
 * Classify an error into a SyncErrorType
 */
export function classifyError(error: Error): SyncErrorType {
  const message = error.message.toLowerCase();
  
  // Authentication errors
  if (message.includes('auth') || message.includes('unauthorized') || message.includes('401')) {
    return SyncErrorType.AUTH_ERROR;
  }
  
  // Rate limit errors
  if (message.includes('rate limit') || message.includes('quota') || message.includes('429')) {
    return SyncErrorType.RATE_LIMIT_ERROR;
  }
  
  // Network errors
  if (message.includes('econn') || message.includes('etimedout') || message.includes('enotfound') ||
      message.includes('network') || message.includes('fetch')) {
    return SyncErrorType.NETWORK_ERROR;
  }
  
  // Parse errors
  if (message.includes('parse') || message.includes('json') || message.includes('syntax') ||
      message.includes('unexpected')) {
    return SyncErrorType.PARSE_ERROR;
  }
  
  // Database errors
  if (message.includes('firestore') || message.includes('bigtable') || message.includes('database') ||
      message.includes('write')) {
    return SyncErrorType.DATABASE_ERROR;
  }
  
  // Timeout errors
  if (message.includes('timeout') || message.includes('timed out') || message.includes('deadline')) {
    return SyncErrorType.TIMEOUT_ERROR;
  }
  
  // Validation errors
  if (message.includes('validation') || message.includes('invalid') || message.includes('required')) {
    return SyncErrorType.VALIDATION_ERROR;
  }
  
  return SyncErrorType.UNKNOWN_ERROR;
}

/**
 * Dead Letter Queue Handler
 * 
 * Manages permanently failed operations that have exhausted all retry attempts.
 */
export class DeadLetterQueueHandler {
  private firestore: Firestore;
  private collectionName: string;
  
  constructor(firestore: Firestore, collectionName?: string) {
    this.firestore = firestore;
    this.collectionName = collectionName || getDeadLetterCollectionName();
  }
  
  /**
   * Add an entry to the dead letter queue
   */
  async addToDeadLetterQueue(
    jobConfig: SyncJobConfig,
    itemData: Record<string, unknown>,
    errors: SyncError[],
    retryAttempts: number
  ): Promise<string> {
    const entryId = generateId();
    const entry: DeadLetterEntry = {
      entryId,
      jobConfig,
      itemData,
      errors,
      retryAttempts,
      firstFailedAt: errors[0]?.timestamp || new Date(),
      lastFailedAt: errors[errors.length - 1]?.timestamp || new Date(),
      acknowledged: false
    };
    
    const docRef = this.firestore.collection(this.collectionName).doc(entryId);
    await docRef.set(this.serializeDeadLetterEntry(entry));
    
    getLogger().warn('Entry added to dead letter queue', {
      entryId,
      jobId: jobConfig.jobId,
      retryAttempts,
      errorCount: errors.length
    });
    
    return entryId;
  }
  
  /**
   * Get all unacknowledged entries from the dead letter queue
   */
  async getUnacknowledgedEntries(limit: number = 100): Promise<DeadLetterEntry[]> {
    const snapshot = await this.firestore
      .collection(this.collectionName)
      .where('acknowledged', '==', false)
      .orderBy('lastFailedAt', 'asc')
      .limit(limit)
      .get();
    
    return snapshot.docs.map((doc: { data: () => Record<string, unknown> }) => this.deserializeDeadLetterEntry(doc.data()));
  }
  
  /**
   * Acknowledge a dead letter queue entry
   */
  async acknowledgeEntry(entryId: string, notes?: string): Promise<void> {
    const docRef = this.firestore.collection(this.collectionName).doc(entryId);
    await docRef.update({
      acknowledged: true,
      acknowledgedAt: new Date().toISOString(),
      resolutionNotes: notes || null
    });
    
    getLogger().info('Dead letter queue entry acknowledged', { entryId, notes });
  }
  
  /**
   * Delete a dead letter queue entry
   */
  async deleteEntry(entryId: string): Promise<void> {
    await this.firestore.collection(this.collectionName).doc(entryId).delete();
    getLogger().info('Dead letter queue entry deleted', { entryId });
  }
  
  /**
   * Get dead letter queue statistics
   */
  async getStatistics(): Promise<{
    totalEntries: number;
    unacknowledgedEntries: number;
    acknowledgedEntries: number;
    oldestEntryDate: Date | null;
  }> {
    const totalSnapshot = await this.firestore.collection(this.collectionName).count().get();
    const unacknowledgedSnapshot = await this.firestore
      .collection(this.collectionName)
      .where('acknowledged', '==', false)
      .count()
      .get();
    const acknowledgedSnapshot = await this.firestore
      .collection(this.collectionName)
      .where('acknowledged', '==', true)
      .count()
      .get();
    
    const oldestSnapshot = await this.firestore
      .collection(this.collectionName)
      .orderBy('firstFailedAt', 'asc')
      .limit(1)
      .get();
    
    const oldestEntry = oldestSnapshot.docs[0];
    
    return {
      totalEntries: (totalSnapshot.data() as { count: number }).count,
      unacknowledgedEntries: (unacknowledgedSnapshot.data() as { count: number }).count,
      acknowledgedEntries: (acknowledgedSnapshot.data() as { count: number }).count,
      oldestEntryDate: oldestEntry ? new Date(oldestEntry.data().firstFailedAt) : null
    };
  }
  
  /**
   * Clean up old entries from the dead letter queue
   */
  async cleanupOlderThan(retentionDays: number): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
    
    const snapshot = await this.firestore
      .collection(this.collectionName)
      .where('firstFailedAt', '<', cutoffDate.toISOString())
      .get();
    
    const batch = this.firestore.batch();
    snapshot.docs.forEach((doc: { ref: { delete: () => Promise<void> } }) => {
      batch.delete(doc.ref);
    });
    
    await batch.commit();
    
    getLogger().info('Cleaned up old dead letter queue entries', {
      count: snapshot.size,
      retentionDays,
      cutoffDate: cutoffDate.toISOString()
    });
    
    return snapshot.size;
  }
  
  /**
   * Serialize dead letter entry for Firestore storage
   */
  private serializeDeadLetterEntry(entry: DeadLetterEntry): Record<string, unknown> {
    return {
      ...entry,
      firstFailedAt: entry.firstFailedAt.toISOString(),
      lastFailedAt: entry.lastFailedAt.toISOString(),
      acknowledgedAt: entry.acknowledgedAt?.toISOString() || null,
      errors: entry.errors.map(e => ({
        ...e,
        timestamp: e.timestamp.toISOString()
      }))
    };
  }
  
  /**
   * Deserialize dead letter entry from Firestore data
   */
  private deserializeDeadLetterEntry(data: Record<string, unknown>): DeadLetterEntry {
    return {
      ...data,
      firstFailedAt: new Date(data.firstFailedAt as string),
      lastFailedAt: new Date(data.lastFailedAt as string),
      acknowledgedAt: data.acknowledgedAt ? new Date(data.acknowledgedAt as string) : undefined,
      errors: (data.errors as Record<string, unknown>[]).map(e => ({
        ...e,
        timestamp: new Date(e.timestamp as string)
      }))
    } as DeadLetterEntry;
  }
}

/**
 * Create a dead letter queue handler
 */
export function createDeadLetterQueueHandler(firestore: Firestore): DeadLetterQueueHandler {
  return new DeadLetterQueueHandler(firestore);
}
