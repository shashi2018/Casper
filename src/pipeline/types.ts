/**
 * Casper Unified Data Pipeline - Type Definitions
 * 
 * Core type definitions for the unified data pipeline system that orchestrates
 * and correlates data across health, financial, travel, and news modules.
 * 
 * @module @casper/pipeline/types
 */

/**
 * Data source domains supported by the pipeline
 */
export enum DataDomain {
  HEALTH = 'health',
  FINANCIAL = 'financial',
  TRAVEL = 'travel',
  NEWS = 'news',
  CALENDAR = 'calendar',
  USER_PROFILE = 'user_profile',
  SYSTEM = 'system'
}

/**
 * Data freshness levels
 */
export enum DataFreshness {
  REAL_TIME = 'real_time',
  NEAR_REAL_TIME = 'near_real_time',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  STALE = 'stale'
}

/**
 * Data quality levels
 */
export enum DataQuality {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  UNKNOWN = 'unknown'
}

/**
 * Pipeline execution status
 */
export enum PipelineStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout'
}

/**
 * Correlation strength levels
 */
export enum CorrelationStrength {
  VERY_STRONG = 'very_strong',
  STRONG = 'strong',
  MODERATE = 'moderate',
  WEAK = 'weak',
  VERY_WEAK = 'very_weak',
  NONE = 'none'
}

/**
 * Correlation type classification
 */
export enum CorrelationType {
  POSITIVE_LINEAR = 'positive_linear',
  NEGATIVE_LINEAR = 'negative_linear',
  NON_LINEAR = 'non_linear',
  TEMPORAL = 'temporal',
  CAUSAL = 'causal',
  SPURIOUS = 'spurious'
}

/**
 * Event priority levels for pipeline events
 */
export enum EventPriority {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low'
}

/**
 * Unified data point that can represent data from any domain
 */
export interface UnifiedDataPoint {
  /** Unique identifier for this data point */
  id: string;
  /** Source domain of the data */
  domain: DataDomain;
  /** Sub-type within the domain (e.g., 'heart_rate', 'transaction', 'flight') */
  subType: string;
  /** User ID this data belongs to */
  userId: string;
  /** The actual data payload */
  data: Record<string, unknown>;
  /** When the data was originally generated */
  timestamp: Date;
  /** When the data was ingested into the pipeline */
  ingestedAt: Date;
  /** Data quality assessment */
  quality: DataQuality;
  /** Data freshness level */
  freshness: DataFreshness;
  /** Optional metadata for processing */
  metadata?: DataPointMetadata;
  /** Schema version for backward compatibility */
  schemaVersion: string;
}

/**
 * Metadata associated with a data point
 */
export interface DataPointMetadata {
  /** Source system identifier */
  sourceId?: string;
  /** Data version */
  version?: string;
  /** Processing tags */
  tags?: string[];
  /** Confidence score (0-1) */
  confidence?: number;
  /** Geographic location if applicable */
  location?: GeoLocation;
  /** Related data point IDs */
  relatedIds?: string[];
  /** Custom extension fields */
  extensions?: Record<string, unknown>;
}

/**
 * Geographic location
 */
export interface GeoLocation {
  latitude: number;
  longitude: number;
  altitude?: number;
  accuracy?: number;
  address?: string;
}

/**
 * Pipeline execution context
 */
export interface PipelineContext {
  /** Unique execution ID */
  executionId: string;
  /** Pipeline name */
  pipelineName: string;
  /** Execution status */
  status: PipelineStatus;
  /** Start time */
  startedAt: Date;
  /** End time (if completed) */
  completedAt?: Date;
  /** Data points processed */
  processedCount: number;
  /** Data points failed */
  failedCount: number;
  /** Execution errors */
  errors: PipelineError[];
  /** Execution metadata */
  metadata: Record<string, unknown>;
}

/**
 * Pipeline error information
 */
export interface PipelineError {
  /** Error code */
  code: string;
  /** Error message */
  message: string;
  /** Error severity */
  severity: 'error' | 'warning' | 'info';
  /** Domain where error occurred */
  domain?: DataDomain;
  /** Stack trace (development only) */
  stack?: string;
  /** Additional context */
  context?: Record<string, unknown>;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Configuration for a pipeline source
 */
export interface PipelineSourceConfig {
  /** Source domain */
  domain: DataDomain;
  /** Enable/disable this source */
  enabled: boolean;
  /** Polling interval in milliseconds */
  pollingIntervalMs: number;
  /** Maximum batch size */
  maxBatchSize: number;
  /** Data retention period in days */
  retentionDays: number;
  /** Source-specific configuration */
  options?: Record<string, unknown>;
}

/**
 * Pipeline configuration
 */
export interface PipelineConfig {
  /** Pipeline name */
  name: string;
  /** Environment */
  environment: 'development' | 'staging' | 'production';
  /** Enable/disable pipeline */
  enabled: boolean;
  /** Source configurations */
  sources: PipelineSourceConfig[];
  /** Maximum concurrent processing */
  maxConcurrency: number;
  /** Processing timeout in milliseconds */
  processingTimeoutMs: number;
  /** Enable correlation analysis */
  correlationEnabled: boolean;
  /** Correlation analysis interval */
  correlationIntervalMs: number;
  /** Cache configuration */
  cache?: CacheConfig;
  /** Event bus configuration */
  eventBus?: EventBusConfig;
}

/**
 * Cache configuration
 */
export interface CacheConfig {
  /** Enable caching */
  enabled: boolean;
  /** Redis connection string */
  redisUrl: string;
  /** Default TTL in seconds */
  defaultTtlSeconds: number;
  /** Maximum cache size in MB */
  maxMemoryMb?: number;
  /** Cache key prefix */
  keyPrefix: string;
}

/**
 * Event bus configuration
 */
export interface EventBusConfig {
  /** Enable event bus */
  enabled: boolean;
  /** Maximum event queue size */
  maxQueueSize: number;
  /** Event processing timeout */
  processingTimeoutMs: number;
  /** Enable event persistence */
  persistEvents: boolean;
}

/**
 * Correlation result between two data domains
 */
export interface DomainCorrelation {
  /** Unique correlation ID */
  id: string;
  /** First domain */
  domainA: DataDomain;
  /** Second domain */
  domainB: DataDomain;
  /** Correlation coefficient (-1 to 1) */
  coefficient: number;
  /** Correlation strength */
  strength: CorrelationStrength;
  /** Correlation type */
  type: CorrelationType;
  /** Statistical significance (p-value) */
  pValue?: number;
  /** Sample size used for calculation */
  sampleSize: number;
  /** Time window of analysis */
  timeWindow: TimeWindow;
  /** Contributing factors */
  factors: CorrelationFactor[];
  /** Confidence in the correlation (0-1) */
  confidence: number;
  /** When this correlation was detected */
  detectedAt: Date;
  /** Human-readable description */
  description: string;
  /** Actionable insights */
  insights: string[];
}

/**
 * Time window for analysis
 */
export interface TimeWindow {
  /** Start of window */
  start: Date;
  /** End of window */
  end: Date;
  /** Window duration in milliseconds */
  durationMs: number;
}

/**
 * Factor contributing to a correlation
 */
export interface CorrelationFactor {
  /** Factor name */
  name: string;
  /** Factor domain */
  domain: DataDomain;
  /** Weight/importance (0-1) */
  weight: number;
  /** Description */
  description: string;
  /** Data points involved */
  dataPointIds?: string[];
}

/**
 * Cross-domain insight generated from correlation analysis
 */
export interface CrossDomainInsight {
  /** Unique insight ID */
  id: string;
  /** User ID */
  userId: string;
  /** Insight title */
  title: string;
  /** Insight description */
  description: string;
  /** Related domains */
  domains: DataDomain[];
  /** Related correlations */
  correlations: string[];
  /** Insight category */
  category: InsightCategory;
  /** Priority level */
  priority: EventPriority;
  /** Confidence score (0-1) */
  confidence: number;
  /** Actionable recommendations */
  recommendations: InsightRecommendation[];
  /** Supporting data points */
  supportingData: UnifiedDataPoint[];
  /** When insight was generated */
  createdAt: Date;
  /** Insight expiration (if applicable) */
  expiresAt?: Date;
}

/**
 * Insight category
 */
export enum InsightCategory {
  HEALTH_FINANCE = 'health_finance',
  HEALTH_TRAVEL = 'health_travel',
  HEALTH_PRODUCTIVITY = 'health_productivity',
  FINANCE_TRAVEL = 'finance_travel',
  NEWS_MOOD = 'news_mood',
  LIFESTYLE = 'lifestyle',
  RISK_ALERT = 'risk_alert',
  OPPORTUNITY = 'opportunity',
  GENERAL = 'general'
}

/**
 * Recommendation associated with an insight
 */
export interface InsightRecommendation {
  /** Recommendation text */
  text: string;
  /** Expected impact (0-100) */
  expectedImpact: number;
  /** Required effort level */
  effortLevel: 'low' | 'medium' | 'high';
  /** Timeframe to see results */
  timeframe: string;
  /** Related actions */
  actions?: string[];
}

/**
 * Pipeline data transformer interface
 */
export interface DataTransformer {
  /** Transform input data to unified format */
  transform(input: unknown, domain: DataDomain): Promise<UnifiedDataPoint[]>;
  /** Validate data conforms to expected schema */
  validate(data: unknown, domain: DataDomain): boolean;
  /** Get supported domain */
  getSupportedDomain(): DataDomain;
}

/**
 * Pipeline data processor interface
 */
export interface DataProcessor {
  /** Process a batch of unified data points */
  process(dataPoints: UnifiedDataPoint[]): Promise<ProcessingResult>;
  /** Get processor name */
  getName(): string;
  /** Check if processor is ready */
  isReady(): boolean;
  /** Initialize processor */
  initialize(): Promise<void>;
  /** Shutdown processor */
  shutdown(): Promise<void>;
}

/**
 * Processing result
 */
export interface ProcessingResult {
  /** Successfully processed count */
  successCount: number;
  /** Failed count */
  failureCount: number;
  /** Processed data points */
  processedData: UnifiedDataPoint[];
  /** Processing errors */
  errors: PipelineError[];
  /** Processing duration in ms */
  durationMs: number;
}

/**
 * Pipeline lifecycle hooks
 */
export interface PipelineHooks {
  /** Called before pipeline starts */
  onBeforeStart?(context: PipelineContext): Promise<void>;
  /** Called after pipeline completes */
  onAfterComplete?(context: PipelineContext): Promise<void>;
  /** Called when pipeline fails */
  onError?(context: PipelineContext, error: PipelineError): Promise<void>;
  /** Called when data is ingested */
  onDataIngested?(dataPoints: UnifiedDataPoint[]): Promise<void>;
  /** Called when correlations are detected */
  onCorrelationDetected?(correlations: DomainCorrelation[]): Promise<void>;
  /** Called when insights are generated */
  onInsightGenerated?(insights: CrossDomainInsight[]): Promise<void>;
}

/**
 * Health metrics data point
 */
export interface HealthDataPoint extends UnifiedDataPoint {
  domain: DataDomain.HEALTH;
  data: HealthMetrics;
}

/**
 * Health metrics
 */
export interface HealthMetrics {
  /** Heart rate (bpm) */
  heartRate?: number;
  /** Heart rate variability */
  heartRateVariability?: number;
  /** Sleep quality (0-100) */
  sleepQuality?: number;
  /** Sleep duration (hours) */
  sleepDuration?: number;
  /** Stress level (0-100) */
  stressLevel?: number;
  /** Energy level (0-100) */
  energyLevel?: number;
  /** Activity level (steps) */
  activityLevel?: number;
  /** Nutrition score (0-100) */
  nutritionScore?: number;
  /** Weight (kg) */
  weight?: number;
  /** Blood pressure */
  bloodPressure?: { systolic: number; diastolic: number };
  /** Mood score (0-100) */
  moodScore?: number;
  /** Additional metrics */
  customMetrics?: Record<string, number>;
  /** Index signature for Record<string, unknown> compatibility */
  [key: string]: unknown;
}

/**
 * Financial data point
 */
export interface FinancialDataPoint extends UnifiedDataPoint {
  domain: DataDomain.FINANCIAL;
  data: FinancialMetrics;
}

/**
 * Financial metrics
 */
export interface FinancialMetrics {
  /** Account balance */
  balance?: number;
  /** Transaction amount */
  transactionAmount?: number;
  /** Transaction category */
  transactionCategory?: string;
  /** Income amount */
  income?: number;
  /** Expense amount */
  expense?: number;
  /** Savings rate (0-1) */
  savingsRate?: number;
  /** Investment value */
  investmentValue?: number;
  /** Credit score */
  creditScore?: number;
  /** Budget utilization (0-1) */
  budgetUtilization?: number;
  /** Additional metrics */
  customMetrics?: Record<string, number>;
  /** Index signature for Record<string, unknown> compatibility */
  [key: string]: unknown;
}

/**
 * Travel data point
 */
export interface TravelDataPoint extends UnifiedDataPoint {
  domain: DataDomain.TRAVEL;
  data: TravelMetrics;
}

/**
 * Travel metrics
 */
export interface TravelMetrics {
  /** Trip ID */
  tripId?: string;
  /** Destination */
  destination?: string;
  /** Trip duration (days) */
  tripDuration?: number;
  /** Trip cost */
  tripCost?: number;
  /** Travel stress level (0-100) */
  travelStress?: number;
  /** Jet lag severity (0-100) */
  jetLagSeverity?: number;
  /** Time zone changes */
  timeZoneChanges?: number;
  /** Travel frequency (trips per month) */
  travelFrequency?: number;
  /** Additional metrics */
  customMetrics?: Record<string, number>;
  /** Index signature for Record<string, unknown> compatibility */
  [key: string]: unknown;
}

/**
 * News data point
 */
export interface NewsDataPoint extends UnifiedDataPoint {
  domain: DataDomain.NEWS;
  data: NewsMetrics;
}

/**
 * News metrics
 */
export interface NewsMetrics {
  /** Article ID */
  articleId?: string;
  /** Sentiment score (-1 to 1) */
  sentimentScore?: number;
  /** Topic categories */
  topics?: string[];
  /** Credibility score (0-1) */
  credibility?: number;
  /** Relevance to user (0-1) */
  relevance?: number;
  /** Reading time (minutes) */
  readingTime?: number;
  /** Emotional impact (0-100) */
  emotionalImpact?: number;
  /** Additional metrics */
  customMetrics?: Record<string, number>;
  /** Index signature for Record<string, unknown> compatibility */
  [key: string]: unknown;
}
