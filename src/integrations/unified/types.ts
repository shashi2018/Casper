/**
 * Casper Integration Layer - Unified Type Definitions
 * 
 * Type definitions for the unified integration layer that provides
 * standardized data mapping and multi-source aggregation across domains.
 * 
 * @module @casper/integrations/unified/types
 */

import { DataDomain, UnifiedDataPoint, DataQuality, DataFreshness } from '../../pipeline/types';

/**
 * Integration source status
 */
export enum IntegrationStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  DEGRADED = 'degraded',
  MAINTENANCE = 'maintenance'
}

/**
 * Integration health check result
 */
export interface IntegrationHealthCheck {
  /** Source ID */
  sourceId: string;
  /** Source name */
  sourceName: string;
  /** Domain */
  domain: DataDomain;
  /** Current status */
  status: IntegrationStatus;
  /** Last successful sync */
  lastSuccessfulSync?: Date;
  /** Last error */
  lastError?: string;
  /** Response time in ms */
  responseTimeMs?: number;
  /** Data freshness */
  dataFreshness: DataFreshness;
  /** Data quality */
  dataQuality: DataQuality;
  /** Checked at */
  checkedAt: Date;
}

/**
 * Integration source configuration
 */
export interface IntegrationSourceConfig {
  /** Unique source identifier */
  id: string;
  /** Source name */
  name: string;
  /** Source domain */
  domain: DataDomain;
  /** Source type (api, webhook, batch, stream) */
  type: IntegrationSourceType;
  /** Connection configuration */
  connectionConfig: Record<string, unknown>;
  /** Authentication configuration */
  authConfig?: AuthConfig;
  /** Rate limiting configuration */
  rateLimitConfig?: RateLimitConfig;
  /** Data mapping configuration */
  mappingConfig?: DataMappingConfig;
  /** Sync schedule (cron expression) */
  syncSchedule?: string;
  /** Enable/disable source */
  enabled: boolean;
  /** Priority (lower = higher priority) */
  priority: number;
  /** Tags for categorization */
  tags?: string[];
}

/**
 * Integration source type
 */
export enum IntegrationSourceType {
  REST_API = 'rest_api',
  GRAPHQL = 'graphql',
  WEBHOOK = 'webhook',
  BATCH_FILE = 'batch_file',
  DATABASE = 'database',
  MESSAGE_QUEUE = 'message_queue',
  STREAM = 'stream',
  CUSTOM = 'custom'
}

/**
 * Authentication configuration
 */
export interface AuthConfig {
  /** Authentication type */
  type: AuthType;
  /** Credentials (encrypted) */
  credentials: Record<string, string>;
  /** Token refresh configuration */
  tokenRefresh?: TokenRefreshConfig;
  /** OAuth configuration */
  oauth?: OAuthConfig;
}

/**
 * Authentication type
 */
export enum AuthType {
  API_KEY = 'api_key',
  BEARER_TOKEN = 'bearer_token',
  BASIC = 'basic',
  OAUTH2 = 'oauth2',
  CERTIFICATE = 'certificate',
  NONE = 'none'
}

/**
 * Token refresh configuration
 */
export interface TokenRefreshConfig {
  /** Enable auto-refresh */
  enabled: boolean;
  /** Refresh interval in seconds */
  refreshIntervalSeconds: number;
  /** Refresh endpoint */
  refreshEndpoint?: string;
  /** Refresh token secret (encrypted) */
  refreshTokenSecret?: string;
}

/**
 * OAuth configuration
 */
export interface OAuthConfig {
  /** OAuth client ID */
  clientId: string;
  /** OAuth client secret (encrypted) */
  clientSecret: string;
  /** Authorization endpoint */
  authorizationEndpoint: string;
  /** Token endpoint */
  tokenEndpoint: string;
  /** Scopes */
  scopes: string[];
  /** Redirect URI */
  redirectUri: string;
}

/**
 * Rate limiting configuration
 */
export interface RateLimitConfig {
  /** Maximum requests per window */
  maxRequests: number;
  /** Time window in milliseconds */
  windowMs: number;
  /** Retry strategy */
  retryStrategy: RetryStrategy;
  /** Maximum retry attempts */
  maxRetries: number;
  /** Retry delay in milliseconds */
  retryDelayMs: number;
}

/**
 * Retry strategy
 */
export enum RetryStrategy {
  FIXED = 'fixed',
  EXPONENTIAL = 'exponential',
  LINEAR = 'linear',
  NONE = 'none'
}

/**
 * Data mapping configuration
 */
export interface DataMappingConfig {
  /** Field mappings */
  fieldMappings: FieldMapping[];
  /** Value transformations */
  transformations?: ValueTransformation[];
  /** Default values for missing fields */
  defaults?: Record<string, unknown>;
  /** Field validation rules */
  validationRules?: ValidationRule[];
  /** Output schema version */
  outputSchemaVersion: string;
}

/**
 * Field mapping definition
 */
export interface FieldMapping {
  /** Source field path (dot notation) */
  sourceField: string;
  /** Target field name */
  targetField: string;
  /** Field type conversion */
  typeConversion?: TypeConversion;
  /** Required field */
  required: boolean;
  /** Custom transformation function name */
  transformFn?: string;
}

/**
 * Type conversion definition
 */
export interface TypeConversion {
  /** Source type */
  from: string;
  /** Target type */
  to: string;
  /** Conversion options */
  options?: Record<string, unknown>;
}

/**
 * Value transformation definition
 */
export interface ValueTransformation {
  /** Field to transform */
  field: string;
  /** Transformation type */
  type: TransformationType;
  /** Transformation configuration */
  config: Record<string, unknown>;
}

/**
 * Transformation type
 */
export enum TransformationType {
  NORMALIZE = 'normalize',
  SCALE = 'scale',
  ENCODE = 'encode',
  DECODE = 'decode',
  FORMAT = 'format',
  PARSE = 'parse',
  CUSTOM = 'custom'
}

/**
 * Validation rule definition
 */
export interface ValidationRule {
  /** Field to validate */
  field: string;
  /** Validation type */
  type: ValidationType;
  /** Validation configuration */
  config: Record<string, unknown>;
  /** Error message on failure */
  errorMessage?: string;
}

/**
 * Validation type
 */
export enum ValidationType {
  REQUIRED = 'required',
  TYPE = 'type',
  RANGE = 'range',
  PATTERN = 'pattern',
  ENUM = 'enum',
  CUSTOM = 'custom'
}

/**
 * Data mapping result
 */
export interface DataMappingResult {
  /** Source data */
  sourceData: unknown;
  /** Mapped unified data points */
  mappedData: UnifiedDataPoint[];
  /** Mapping errors */
  errors: MappingError[];
  /** Mapping metadata */
  metadata: Record<string, unknown>;
  /** Mapping duration in ms */
  durationMs: number;
  /** Mapping success */
  success: boolean;
}

/**
 * Mapping error
 */
export interface MappingError {
  /** Error code */
  code: string;
  /** Error message */
  message: string;
  /** Source field that caused error */
  sourceField?: string;
  /** Severity */
  severity: 'error' | 'warning' | 'info';
}

/**
 * Aggregation source result
 */
export interface AggregationSourceResult {
  /** Source ID */
  sourceId: string;
  /** Source name */
  sourceName: string;
  /** Domain */
  domain: DataDomain;
  /** Data points retrieved */
  dataPoints: UnifiedDataPoint[];
  /** Retrieval status */
  status: 'success' | 'partial' | 'failed';
  /** Error if failed */
  error?: string;
  /** Record count */
  recordCount: number;
  /** Retrieval duration in ms */
  durationMs: number;
  /** Data freshness */
  freshness: DataFreshness;
}

/**
 * Aggregation result
 */
export interface AggregationResult {
  /** Aggregation ID */
  id: string;
  /** User ID */
  userId: string;
  /** Aggregated data by domain */
  dataByDomain: Record<DataDomain, UnifiedDataPoint[]>;
  /** Source results */
  sourceResults: AggregationSourceResult[];
  /** Total data points */
  totalDataPoints: number;
  /** Aggregation status */
  status: 'success' | 'partial' | 'failed';
  /** Errors encountered */
  errors: string[];
  /** Aggregation duration in ms */
  durationMs: number;
  /** Generated at */
  generatedAt: Date;
}

/**
 * Aggregation configuration
 */
export interface AggregationConfig {
  /** Sources to aggregate from */
  sources: string[];
  /** Domains to include */
  domains: DataDomain[];
  /** Time window for aggregation */
  timeWindowMs: number;
  /** Maximum data points per domain */
  maxDataPointsPerDomain: number;
  /** Enable deduplication */
  deduplicationEnabled: boolean;
  /** Deduplication similarity threshold */
  deduplicationThreshold: number;
  /** Aggregation timeout in ms */
  timeoutMs: number;
  /** Parallel source fetching */
  parallelFetching: boolean;
  /** Maximum concurrent source requests */
  maxConcurrentSources: number;
}

/**
 * Unified integration client interface
 */
export interface IntegrationClient {
  /** Get client ID */
  getId(): string;
  /** Get client domain */
  getDomain(): DataDomain;
  /** Get client status */
  getStatus(): IntegrationStatus;
  /** Initialize client */
  initialize(): Promise<void>;
  /** Shutdown client */
  shutdown(): Promise<void>;
  /** Health check */
  healthCheck(): Promise<IntegrationHealthCheck>;
  /** Fetch data from source */
  fetchData(query: IntegrationQuery): Promise<UnifiedDataPoint[]>;
  /** Push data to source */
  pushData(data: UnifiedDataPoint[]): Promise<void>;
  /** Subscribe to real-time updates */
  subscribe?(handler: (data: UnifiedDataPoint[]) => void): Promise<void>;
  /** Unsubscribe from updates */
  unsubscribe?(): Promise<void>;
}

/**
 * Integration query parameters
 */
export interface IntegrationQuery {
  /** User ID */
  userId: string;
  /** Data sub-type */
  subType?: string;
  /** Time range start */
  startTime?: Date;
  /** Time range end */
  endTime?: Date;
  /** Maximum results */
  maxResults?: number;
  /** Additional filters */
  filters?: Record<string, unknown>;
  /** Include metadata */
  includeMetadata?: boolean;
}

/**
 * Integration registry
 */
export interface IntegrationRegistry {
  /** Register a new integration client */
  register(client: IntegrationClient): void;
  /** Unregister an integration client */
  unregister(clientId: string): void;
  /** Get client by ID */
  getClient(clientId: string): IntegrationClient | undefined;
  /** Get clients by domain */
  getClientsByDomain(domain: DataDomain): IntegrationClient[];
  /** Get all registered clients */
  getAllClients(): IntegrationClient[];
  /** Get health status of all integrations */
  getHealthStatus(): Promise<IntegrationHealthCheck[]>;
}

/**
 * Integration event types
 */
export enum IntegrationEventType {
  SOURCE_CONNECTED = 'integration:source:connected',
  SOURCE_DISCONNECTED = 'integration:source:disconnected',
  SOURCE_ERROR = 'integration:source:error',
  DATA_FETCHED = 'integration:data:fetched',
  DATA_PUSHED = 'integration:data:pushed',
  HEALTH_CHECK_PASSED = 'integration:health:passed',
  HEALTH_CHECK_FAILED = 'integration:health:failed',
  RATE_LIMIT_EXCEEDED = 'integration:rate_limit:exceeded',
  AUTH_TOKEN_EXPIRED = 'integration:auth:token_expired',
  AUTH_TOKEN_REFRESHED = 'integration:auth:token_refreshed'
}

/**
 * Integration event
 */
export interface IntegrationEvent {
  /** Event type */
  type: IntegrationEventType;
  /** Source ID */
  sourceId: string;
  /** Domain */
  domain: DataDomain;
  /** Event timestamp */
  timestamp: Date;
  /** Event data */
  data?: Record<string, unknown>;
  /** Error if applicable */
  error?: Error;
}

/**
 * Integration event handler
 */
export interface IntegrationEventHandler {
  /** Handler name */
  name: string;
  /** Event types to handle */
  eventTypes: IntegrationEventType[];
  /** Handle event */
  handle(event: IntegrationEvent): Promise<void>;
}
