/**
 * Casper Bigtable Client - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for Cloud Bigtable
 * operations with time-series user metrics data.
 * 
 * @module @casper/bigtable/types
 */

/**
 * Metric domains for user metrics data
 */
export enum MetricDomain {
  /** Health metrics and biometric data */
  HEALTH = 'health',
  /** Financial transaction and account data */
  FINANCIAL = 'financial',
  /** User activity and behavioral data */
  ACTIVITY = 'activity'
}

/**
 * Health metric types
 */
export enum HealthMetricType {
  HEART_RATE = 'heart_rate',
  BLOOD_PRESSURE = 'blood_pressure',
  WEIGHT = 'weight',
  SLEEP = 'sleep',
  STEPS = 'steps',
  CALORIES = 'calories',
  BLOOD_OXYGEN = 'blood_oxygen',
  BODY_TEMPERATURE = 'body_temperature',
  RESPIRATORY_RATE = 'respiratory_rate',
  BLOOD_GLUCOSE = 'blood_glucose'
}

/**
 * Financial metric types
 */
export enum FinancialMetricType {
  BALANCE = 'balance',
  TRANSACTION = 'transaction',
  INVESTMENT_VALUE = 'investment_value',
  CREDIT_SCORE = 'credit_score',
  INCOME = 'income',
  EXPENSE = 'expense',
  NET_WORTH = 'net_worth'
}

/**
 * Activity metric types
 */
export enum ActivityMetricType {
  APP_USAGE = 'app_usage',
  FEATURE_USAGE = 'feature_usage',
  SESSION_DURATION = 'session_duration',
  PREFERENCE_CHANGE = 'preference_change',
  SCREEN_TIME = 'screen_time',
  NOTIFICATION_INTERACTION = 'notification_interaction',
  SEARCH_QUERY = 'search_query'
}

/**
 * Row key components for Bigtable
 */
export interface RowKeyComponents {
  /** First 2 characters of SHA256 hash of user ID */
  userIdHashPrefix: string;
  /** Metric domain */
  domain: MetricDomain;
  /** Specific metric type */
  metricType: string;
  /** Timestamp (will be reversed for storage) */
  timestamp: Date;
}

/**
 * Complete row key structure
 */
export interface RowKey {
  /** Full row key string */
  full: string;
  /** Hash prefix component */
  userIdHashPrefix: string;
  /** Domain component */
  domain: MetricDomain;
  /** Metric type component */
  metricType: string;
  /** Reverse timestamp component */
  reverseTimestamp: string;
  /** Original timestamp */
  timestamp: Date;
}

/**
 * Column family names
 */
export enum ColumnFamily {
  HEALTH = 'health',
  FINANCIAL = 'financial',
  ACTIVITY = 'activity'
}

/**
 * Health column qualifiers
 */
export enum HealthColumnQualifier {
  VALUE = 'value',
  UNIT = 'unit',
  DEVICE = 'device',
  METADATA = 'metadata',
  QUALITY = 'quality'
}

/**
 * Financial column qualifiers
 */
export enum FinancialColumnQualifier {
  VALUE = 'value',
  CURRENCY = 'currency',
  ACCOUNT_ID = 'account_id',
  TRANSACTION_ID = 'transaction_id',
  CATEGORY = 'category',
  METADATA = 'metadata'
}

/**
 * Activity column qualifiers
 */
export enum ActivityColumnQualifier {
  VALUE = 'value',
  ACTION = 'action',
  FEATURE = 'feature',
  SESSION_ID = 'session_id',
  METADATA = 'metadata'
}

/**
 * Health metric data
 */
export interface HealthMetricData {
  /** Primary metric value */
  value: number;
  /** Unit of measurement */
  unit: string;
  /** Source device identifier */
  device?: string;
  /** Additional context */
  metadata?: Record<string, unknown>;
  /** Data quality score (0-1) */
  quality?: number;
}

/**
 * Financial metric data
 */
export interface FinancialMetricData {
  /** Primary financial value */
  value: number;
  /** ISO 4217 currency code */
  currency: string;
  /** Associated account identifier */
  accountId?: string;
  /** Transaction reference */
  transactionId?: string;
  /** Transaction category */
  category?: string;
  /** Additional transaction details */
  metadata?: Record<string, unknown>;
}

/**
 * Activity metric data
 */
export interface ActivityMetricData {
  /** Metric value (duration, count, etc.) */
  value: number;
  /** Action performed */
  action?: string;
  /** Feature interacted with */
  feature?: string;
  /** Session identifier */
  sessionId?: string;
  /** Additional context */
  metadata?: Record<string, unknown>;
}

/**
 * Union type for all metric data
 */
export type MetricData = HealthMetricData | FinancialMetricData | ActivityMetricData;

/**
 * Bigtable row entry for writing
 */
export interface BigtableEntry {
  /** Row key */
  rowKey: string;
  /** Column family */
  columnFamily: ColumnFamily;
  /** Column qualifier */
  qualifier: string;
  /** Cell value */
  value: string | Buffer;
  /** Optional timestamp for the cell */
  timestamp?: number;
}

/**
 * Bigtable cell data
 */
export interface BigtableCell {
  /** Column qualifier */
  qualifier: string;
  /** Cell value */
  value: Buffer;
  /** Cell timestamp */
  timestamp?: bigint;
  /** Column family */
  family: string;
}

/**
 * Bigtable row data
 */
export interface BigtableRow {
  /** Row key */
  key: string;
  /** Array of cells in the row */
  cells: BigtableCell[];
}

/**
 * Query result from Bigtable
 */
export interface QueryResult {
  /** Rows returned from query */
  rows: BigtableRow[];
  /** Whether there are more results */
  hasMore: boolean;
  /** Query execution time in ms */
  executionTimeMs: number;
}

/**
 * Time range for queries
 */
export interface TimeRange {
  /** Start timestamp (inclusive) */
  start: Date;
  /** End timestamp (exclusive) */
  end: Date;
}

/**
 * Query options for Bigtable reads
 */
export interface QueryOptions {
  /** Time range filter */
  timeRange?: TimeRange;
  /** Maximum number of rows to return */
  limit?: number;
  /** Column families to include */
  columnFamilies?: ColumnFamily[];
  /** Specific columns to include within families */
  columns?: Record<ColumnFamily, string[]>;
  /** Whether to return results in reverse order */
  reverse?: boolean;
}

/**
 * Batch write options
 */
export interface BatchWriteOptions {
  /** Maximum batch size */
  batchSize?: number;
  /** Whether to retry on failure */
  retryOnFailure?: boolean;
  /** Maximum retry attempts */
  maxRetries?: number;
  /** Retry delay in milliseconds */
  retryDelayMs?: number;
}

/**
 * Connection configuration
 */
export interface BigtableConfig {
  /** GCP project ID */
  projectId: string;
  /** Bigtable instance ID */
  instanceId: string;
  /** Table name */
  tableName: string;
  /** App profile ID */
  appProfileId?: string;
  /** Enable connection pooling */
  enablePooling?: boolean;
  /** Maximum pool size */
  maxPoolSize?: number;
  /** Connection timeout in milliseconds */
  connectionTimeoutMs?: number;
  /** Request timeout in milliseconds */
  requestTimeoutMs?: number;
  /** Maximum retry attempts */
  maxRetries?: number;
  /** Retry delay in milliseconds */
  retryDelayMs?: number;
  /** Enable debug logging */
  debugLogging?: boolean;
}

/**
 * Error types for Bigtable operations
 */
export enum BigtableErrorType {
  /** Connection error */
  CONNECTION_ERROR = 'CONNECTION_ERROR',
  /** Read operation failed */
  READ_ERROR = 'READ_ERROR',
  /** Write operation failed */
  WRITE_ERROR = 'WRITE_ERROR',
  /** Batch operation failed */
  BATCH_ERROR = 'BATCH_ERROR',
  /** Invalid row key */
  INVALID_ROW_KEY = 'INVALID_ROW_KEY',
  /** Invalid column family */
  INVALID_COLUMN_FAMILY = 'INVALID_COLUMN_FAMILY',
  /** Table not found */
  TABLE_NOT_FOUND = 'TABLE_NOT_FOUND',
  /** Permission denied */
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  /** Timeout error */
  TIMEOUT_ERROR = 'TIMEOUT_ERROR',
  /** Serialization error */
  SERIALIZATION_ERROR = 'SERIALIZATION_ERROR'
}

/**
 * Custom error class for Bigtable operations
 */
export class BigtableError extends Error {
  /** Error type */
  public readonly type: BigtableErrorType;
  /** Original error (if wrapped) */
  public readonly cause?: Error;
  /** Additional error context */
  public readonly context?: Record<string, unknown>;
  /** Whether the error is retryable */
  public readonly retryable: boolean;

  constructor(
    message: string,
    type: BigtableErrorType,
    cause?: Error,
    context?: Record<string, unknown>,
    retryable: boolean = false
  ) {
    super(message);
    this.name = 'BigtableError';
    this.type = type;
    this.cause = cause;
    this.context = context;
    this.retryable = retryable;
    
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, BigtableError);
    }
  }
}

/**
 * Metrics for monitoring Bigtable operations
 */
export interface BigtableMetrics {
  /** Total read operations */
  totalReads: number;
  /** Total write operations */
  totalWrites: number;
  /** Total batch operations */
  totalBatchOps: number;
  /** Failed operations */
  totalErrors: number;
  /** Average read latency in ms */
  avgReadLatencyMs: number;
  /** Average write latency in ms */
  avgWriteLatencyMs: number;
  /** Connection pool size */
  poolSize: number;
  /** Active connections */
  activeConnections: number;
}

/**
 * Logger interface for Bigtable operations
 */
export interface BigtableLogger {
  /** Log debug message */
  debug(message: string, context?: Record<string, unknown>): void;
  /** Log info message */
  info(message: string, context?: Record<string, unknown>): void;
  /** Log warning message */
  warn(message: string, context?: Record<string, unknown>): void;
  /** Log error message */
  error(message: string, error?: Error, context?: Record<string, unknown>): void;
}
