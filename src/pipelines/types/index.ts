/**
 * Casper Data Sync Pipeline - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for the data synchronization
 * pipeline including sync jobs, webhooks, monitoring, and conflict resolution.
 * 
 * @module @casper/pipelines/types
 */

import { GoogleServiceType } from '../../integrations/google/types';

// Shim for process when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Sync job status enumeration
 */
export enum SyncJobStatus {
  /** Job is pending execution */
  PENDING = 'pending',
  /** Job is currently running */
  RUNNING = 'running',
  /** Job completed successfully */
  COMPLETED = 'completed',
  /** Job failed with errors */
  FAILED = 'failed',
  /** Job was cancelled */
  CANCELLED = 'cancelled',
  /** Job is retrying after failure */
  RETRYING = 'retrying'
}

/**
 * Sync job type enumeration
 */
export enum SyncJobType {
  /** Full data synchronization */
  FULL_SYNC = 'full_sync',
  /** Incremental sync based on changes */
  INCREMENTAL_SYNC = 'incremental_sync',
  /** Webhook-triggered sync */
  WEBHOOK_SYNC = 'webhook_sync',
  /** Manual sync triggered by user */
  MANUAL_SYNC = 'manual_sync'
}

/**
 * Sync job configuration
 */
export interface SyncJobConfig {
  /** Unique job identifier */
  jobId: string;
  /** Type of sync job */
  jobType: SyncJobType;
  /** Google service type */
  serviceType: GoogleServiceType;
  /** User ID associated with this sync */
  userId: string;
  /** Maximum number of items to sync per batch */
  batchSize: number;
  /** Maximum number of retries on failure */
  maxRetries: number;
  /** Initial backoff delay in milliseconds */
  initialBackoffMs: number;
  /** Maximum backoff delay in milliseconds */
  maxBackoffMs: number;
  /** Backoff multiplier for exponential increase */
  backoffMultiplier: number;
  /** Whether to add jitter to backoff */
  enableJitter: boolean;
  /** Timeout for the entire sync job in milliseconds */
  timeoutMs: number;
  /** Whether to use Bigtable for large data storage */
  useBigtable: boolean;
  /** Whether to encrypt sensitive data */
  encryptSensitiveData: boolean;
  /** Additional job-specific configuration */
  metadata?: Record<string, unknown>;
}

/**
 * Sync job execution state
 */
export interface SyncJobState {
  /** Job configuration */
  config: SyncJobConfig;
  /** Current job status */
  status: SyncJobStatus;
  /** Number of items processed */
  itemsProcessed: number;
  /** Number of items synced successfully */
  itemsSynced: number;
  /** Number of items that failed to sync */
  itemsFailed: number;
  /** Last sync timestamp */
  lastSyncAt?: Date;
  /** Next scheduled sync timestamp */
  nextSyncAt?: Date;
  /** Job start timestamp */
  startedAt?: Date;
  /** Job completion timestamp */
  completedAt?: Date;
  /** Error messages if job failed */
  errors: SyncError[];
  /** Sync checkpoint for resuming */
  checkpoint?: SyncCheckpoint;
  /** Execution duration in milliseconds */
  durationMs?: number;
}

/**
 * Sync checkpoint for resumable sync operations
 */
export interface SyncCheckpoint {
  /** Page token for pagination */
  pageToken?: string;
  /** Last synced item ID */
  lastSyncedId?: string;
  /** Last synced timestamp */
  lastSyncedTimestamp?: Date;
  /** Sync history ID for tracking */
  historyId?: string;
  /** Additional checkpoint data */
  metadata?: Record<string, unknown>;
}

/**
 * Sync error information
 */
export interface SyncError {
  /** Unique error identifier */
  errorId: string;
  /** Error type */
  errorType: SyncErrorType;
  /** Error message */
  message: string;
  /** Stack trace if available */
  stack?: string;
  /** Item ID that caused the error */
  itemId?: string;
  /** Retry attempt number */
  retryAttempt: number;
  /** Whether this error is retryable */
  isRetryable: boolean;
  /** Timestamp when error occurred */
  timestamp: Date;
  /** Additional error context */
  context?: Record<string, unknown>;
}

/**
 * Sync error types
 */
export enum SyncErrorType {
  /** Authentication error */
  AUTH_ERROR = 'auth_error',
  /** Rate limit exceeded */
  RATE_LIMIT_ERROR = 'rate_limit_error',
  /** Network error */
  NETWORK_ERROR = 'network_error',
  /** Data parsing error */
  PARSE_ERROR = 'parse_error',
  /** Database write error */
  DATABASE_ERROR = 'database_error',
  /** Conflict resolution error */
  CONFLICT_ERROR = 'conflict_error',
  /** Timeout error */
  TIMEOUT_ERROR = 'timeout_error',
  /** Validation error */
  VALIDATION_ERROR = 'validation_error',
  /** Unknown error */
  UNKNOWN_ERROR = 'unknown_error'
}

/**
 * Webhook notification payload from Google
 */
export interface GoogleWebhookPayload {
  /** Webhook state token for validation */
  state: string;
  /** Resource ID that triggered the notification */
  resourceId: string;
  /** Resource URI */
  resourceUri: string;
  /** Notification expiration timestamp */
  expiration: string;
  /** History ID for Gmail */
  historyId?: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Processed webhook event
 */
export interface WebhookEvent {
  /** Unique event identifier */
  eventId: string;
  /** Webhook source service */
  serviceType: GoogleServiceType;
  /** User ID associated with the webhook */
  userId: string;
  /** Event type */
  eventType: WebhookEventType;
  /** Raw webhook payload */
  rawPayload: GoogleWebhookPayload;
  /** Processed data extracted from payload */
  processedData?: Record<string, unknown>;
  /** Event processing timestamp */
  receivedAt: Date;
  /** Event processing status */
  processingStatus: WebhookProcessingStatus;
  /** Processing errors */
  errors?: SyncError[];
}

/**
 * Webhook event types
 */
export enum WebhookEventType {
  /** Gmail message added */
  GMAIL_MESSAGE_ADDED = 'gmail_message_added',
  /** Gmail message deleted */
  GMAIL_MESSAGE_DELETED = 'gmail_message_deleted',
  /** Gmail label changed */
  GMAIL_LABEL_CHANGED = 'gmail_label_changed',
  /** Calendar event created */
  CALENDAR_EVENT_CREATED = 'calendar_event_created',
  /** Calendar event updated */
  CALENDAR_EVENT_UPDATED = 'calendar_event_updated',
  /** Calendar event deleted */
  CALENDAR_EVENT_DELETED = 'calendar_event_deleted',
  /** Calendar event response changed */
  CALENDAR_EVENT_RESPONSE_CHANGED = 'calendar_event_response_changed',
  /** Unknown event type */
  UNKNOWN = 'unknown'
}

/**
 * Webhook processing status
 */
export enum WebhookProcessingStatus {
  /** Event received but not processed */
  RECEIVED = 'received',
  /** Event is being processed */
  PROCESSING = 'processing',
  /** Event processed successfully */
  COMPLETED = 'completed',
  /** Event processing failed */
  FAILED = 'failed',
  /** Event was deduplicated and skipped */
  DEDUPLICATED = 'deduplicated'
}

/**
 * Conflict resolution strategy
 */
export enum ConflictResolutionStrategy {
  /** Last write wins based on timestamp */
  LAST_WRITE_WINS = 'last_write_wins',
  /** Server data takes precedence */
  SERVER_WINS = 'server_wins',
  /** Client data takes precedence */
  CLIENT_WINS = 'client_wins',
  /** Merge changes when possible */
  MERGE = 'merge',
  /** Manual resolution required */
  MANUAL = 'manual'
}

/**
 * Conflict resolution result
 */
export interface ConflictResolutionResult {
  /** Whether conflict was resolved */
  resolved: boolean;
  /** Strategy used to resolve conflict */
  strategy: ConflictResolutionStrategy;
  /** Winning data source */
  winner: 'local' | 'remote' | 'merged';
  /** Resolved data */
  resolvedData?: Record<string, unknown>;
  /** Resolution timestamp */
  resolvedAt: Date;
  /** Resolution notes */
  notes?: string;
}

/**
 * Retry configuration
 */
export interface RetryConfig {
  /** Maximum number of retry attempts */
  maxAttempts: number;
  /** Initial backoff delay in milliseconds */
  initialDelayMs: number;
  /** Maximum backoff delay in milliseconds */
  maxDelayMs: number;
  /** Backoff multiplier */
  multiplier: number;
  /** Whether to add jitter */
  jitter: boolean;
  /** Retryable error types */
  retryableErrors: SyncErrorType[];
}

/**
 * Default retry configuration
 */
export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxAttempts: 3,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  multiplier: 2,
  jitter: true,
  retryableErrors: [
    SyncErrorType.NETWORK_ERROR,
    SyncErrorType.RATE_LIMIT_ERROR,
    SyncErrorType.TIMEOUT_ERROR
  ]
};

/**
 * Dead letter queue entry
 */
export interface DeadLetterEntry {
  /** Unique entry identifier */
  entryId: string;
  /** Original job configuration */
  jobConfig: SyncJobConfig;
  /** Failed item data */
  itemData: Record<string, unknown>;
  /** Errors that caused failure */
  errors: SyncError[];
  /** Number of retry attempts made */
  retryAttempts: number;
  /** First failure timestamp */
  firstFailedAt: Date;
  /** Last failure timestamp */
  lastFailedAt: Date;
  /** Whether entry has been acknowledged */
  acknowledged: boolean;
  /** Acknowledgement timestamp */
  acknowledgedAt?: Date;
  /** Resolution notes */
  resolutionNotes?: string;
}

/**
 * Health check status
 */
export enum HealthStatus {
  /** System is healthy and operational */
  HEALTHY = 'healthy',
  /** System is degraded but functional */
  DEGRADED = 'degraded',
  /** System is experiencing partial failure */
  PARTIAL_FAILURE = 'partial_failure',
  /** System is completely non-functional */
  CRITICAL_FAILURE = 'critical_failure'
}

/**
 * Health check result
 */
export interface HealthCheckResult {
  /** Component name */
  component: string;
  /** Health status */
  status: HealthStatus;
  /** Check timestamp */
  timestamp: Date;
  /** Response time in milliseconds */
  responseTimeMs?: number;
  /** Error message if unhealthy */
  error?: string;
  /** Additional details */
  details?: Record<string, unknown>;
}

/**
 * Pipeline health summary
 */
export interface PipelineHealthSummary {
  /** Overall health status */
  overallStatus: HealthStatus;
  /** Individual component health checks */
  components: HealthCheckResult[];
  /** Summary timestamp */
  timestamp: Date;
  /** Number of active sync jobs */
  activeJobs: number;
  /** Number of failed jobs in last hour */
  recentFailures: number;
  /** Average sync duration in milliseconds */
  avgSyncDurationMs: number;
  /** Sync success rate (0-1) */
  successRate: number;
}

/**
 * Sync metrics for monitoring
 */
export interface SyncMetrics {
  /** Total sync operations */
  totalSyncs: number;
  /** Successful sync operations */
  successfulSyncs: number;
  /** Failed sync operations */
  failedSyncs: number;
  /** Total items synced */
  totalItemsSynced: number;
  /** Total items failed */
  totalItemsFailed: number;
  /** Average sync duration in milliseconds */
  avgSyncDurationMs: number;
  /** P95 sync duration in milliseconds */
  p95SyncDurationMs: number;
  /** P99 sync duration in milliseconds */
  p99SyncDurationMs: number;
  /** Current active sync jobs */
  activeJobs: number;
  /** Dead letter queue size */
  deadLetterQueueSize: number;
  /** Webhook events processed */
  webhooksProcessed: number;
  /** Webhook events failed */
  webhooksFailed: number;
  /** Conflicts resolved */
  conflictsResolved: number;
  /** Metrics collection timestamp */
  collectedAt: Date;
}

/**
 * Sync schedule configuration
 */
export interface SyncScheduleConfig {
  /** Schedule identifier */
  scheduleId: string;
  /** Service type */
  serviceType: GoogleServiceType;
  /** Cron expression for scheduling */
  cronExpression: string;
  /** Timezone for cron expression */
  timezone: string;
  /** Sync job type */
  jobType: SyncJobType;
  /** Whether schedule is enabled */
  enabled: boolean;
  /** Maximum concurrent executions */
  maxConcurrent: number;
  /** Schedule metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Pub/Sub message wrapper
 */
export interface PubSubMessage {
  /** Message data (base64 encoded) */
  data: string;
  /** Message attributes */
  attributes: Record<string, string>;
  /** Message ID */
  messageId: string;
  /** Publish time */
  publishTime: string;
}

/**
 * Cloud Function context
 */
export interface CloudFunctionContext {
  /** Event ID */
  eventId: string;
  /** Event type */
  eventType: string;
  /** Resource that triggered the event */
  resource: string;
  /** Timestamp of the event */
  timestamp: string;
}

/**
 * Sync operation type
 */
export enum SyncOperationType {
  /** Create new record */
  CREATE = 'create',
  /** Update existing record */
  UPDATE = 'update',
  /** Delete record */
  DELETE = 'delete',
  /** Upsert (create or update) */
  UPSERT = 'upsert'
}

/**
 * Sync operation record
 */
export interface SyncOperation {
  /** Operation identifier */
  operationId: string;
  /** User ID */
  userId: string;
  /** Service type */
  serviceType: GoogleServiceType;
  /** Operation type */
  operationType: SyncOperationType;
  /** Item ID being operated on */
  itemId: string;
  /** Item data */
  itemData: Record<string, unknown>;
  /** Operation timestamp */
  timestamp: Date;
  /** Operation status */
  status: SyncJobStatus;
  /** Associated job ID */
  jobId: string;
}

/**
 * Lock entry for distributed locking
 */
export interface LockEntry {
  /** Lock identifier */
  lockId: string;
  /** Resource being locked */
  resource: string;
  /** User ID */
  userId: string;
  /** Lock owner (job ID or process ID) */
  owner: string;
  /** Lock acquisition timestamp */
  acquiredAt: Date;
  /** Lock expiration timestamp */
  expiresAt: Date;
  /** Whether lock is still valid */
  isValid: boolean;
}

/**
 * Pipeline configuration
 */
export interface PipelineConfig {
  /** Pipeline identifier */
  pipelineId: string;
  /** Google Cloud project ID */
  projectId: string;
  /** Region for Cloud Functions */
  region: string;
  /** Firestore database ID */
  firestoreDatabaseId: string;
  /** Bigtable instance ID */
  bigtableInstanceId: string;
  /** Bigtable table name */
  bigtableTableName: string;
  /** Pub/Sub topic prefix */
  pubsubTopicPrefix: string;
  /** Encryption key name */
  encryptionKeyName: string;
  /** Environment (development, staging, production) */
  environment: 'development' | 'staging' | 'production';
  /** Logging level */
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  /** Maximum concurrent sync jobs */
  maxConcurrentSyncs: number;
  /** Default sync schedule configurations */
  defaultSchedules: SyncScheduleConfig[];
  /** Dead letter queue retention period in days */
  dlqRetentionDays: number;
  /** Health check interval in seconds */
  healthCheckIntervalSec: number;
}

/**
 * Default pipeline configuration
 */
export const DEFAULT_PIPELINE_CONFIG: PipelineConfig = {
  pipelineId: 'casper-data-sync',
  projectId: process.env.GOOGLE_CLOUD_PROJECT || '',
  region: process.env.GOOGLE_CLOUD_REGION || 'us-central1',
  firestoreDatabaseId: process.env.FIRESTORE_DATABASE_ID || '(default)',
  bigtableInstanceId: process.env.BIGTABLE_INSTANCE_ID || 'casper-metrics',
  bigtableTableName: process.env.BIGTABLE_TABLE_NAME || 'user-metrics',
  pubsubTopicPrefix: 'casper-sync-',
  encryptionKeyName: 'casper-sync-key',
  environment: (process.env.NODE_ENV as 'development' | 'staging' | 'production') || 'development',
  logLevel: (process.env.LOG_LEVEL as 'debug' | 'info' | 'warn' | 'error') || 'info',
  maxConcurrentSyncs: 10,
  defaultSchedules: [
    {
      scheduleId: 'gmail-full-sync',
      serviceType: GoogleServiceType.GMAIL,
      cronExpression: '0 */6 * * *', // Every 6 hours
      timezone: 'UTC',
      jobType: SyncJobType.FULL_SYNC,
      enabled: true,
      maxConcurrent: 1
    },
    {
      scheduleId: 'gmail-incremental-sync',
      serviceType: GoogleServiceType.GMAIL,
      cronExpression: '*/15 * * * *', // Every 15 minutes
      timezone: 'UTC',
      jobType: SyncJobType.INCREMENTAL_SYNC,
      enabled: true,
      maxConcurrent: 5
    },
    {
      scheduleId: 'calendar-full-sync',
      serviceType: GoogleServiceType.CALENDAR,
      cronExpression: '0 */4 * * *', // Every 4 hours
      timezone: 'UTC',
      jobType: SyncJobType.FULL_SYNC,
      enabled: true,
      maxConcurrent: 1
    },
    {
      scheduleId: 'calendar-incremental-sync',
      serviceType: GoogleServiceType.CALENDAR,
      cronExpression: '*/10 * * * *', // Every 10 minutes
      timezone: 'UTC',
      jobType: SyncJobType.INCREMENTAL_SYNC,
      enabled: true,
      maxConcurrent: 5
    }
  ],
  dlqRetentionDays: 30,
  healthCheckIntervalSec: 60
};
