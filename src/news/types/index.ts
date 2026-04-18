/**
 * Core type definitions for the News Aggregation System
 */

/**
 * Represents a single news article from any source
 */
export interface NewsArticle {
  id: string;
  title: string;
  description: string;
  content: string;
  url: string;
  imageUrl?: string;
  source: NewsSource;
  publishedAt: Date;
  author?: string;
  category: NewsCategory;
  language: string;
  country?: string;
  sentiment?: SentimentScore;
  relevanceScore?: number;
  qualityScore?: number;
  tags: string[];
  raw?: Record<string, unknown>;
}

/**
 * News source information
 */
export interface NewsSource {
  id: string;
  name: string;
  type: SourceType;
  url?: string;
  credibility: number;
}

/**
 * Types of news sources
 */
export enum SourceType {
  NEWS_API = 'news_api',
  GDELT = 'gdelt',
  RSS_FEED = 'rss_feed',
  SOCIAL_MEDIA = 'social_media',
}

/**
 * News categories
 */
export enum NewsCategory {
  POLITICS = 'politics',
  SCIENCE = 'science',
  TECHNOLOGY = 'technology',
  AI = 'ai',
  SPACE = 'space',
  BUSINESS = 'business',
  HEALTH = 'health',
  ENTERTAINMENT = 'entertainment',
  SPORTS = 'sports',
  GENERAL = 'general',
}

/**
 * Sentiment analysis score
 */
export interface SentimentScore {
  score: number; // -1 to 1
  magnitude: number; // 0 to infinity
  label: SentimentLabel;
}

/**
 * Sentiment labels
 */
export enum SentimentLabel {
  POSITIVE = 'positive',
  NEGATIVE = 'negative',
  NEUTRAL = 'neutral',
  MIXED = 'mixed',
}

/**
 * User preferences for news personalization
 */
export interface UserNewsPreferences {
  userId: string;
  preferredCategories: NewsCategory[];
  preferredSources: string[];
  excludedSources: string[];
  preferredLanguages: string[];
  minRelevanceScore: number;
  minQualityScore: number;
  digestFrequency: DigestFrequency;
  digestFormat: DigestFormat;
  alertKeywords: string[];
  alertTopics: string[];
  mutedTopics: string[];
  updatedAt: Date;
}

/**
 * Digest frequency options
 */
export enum DigestFrequency {
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
}

/**
 * Digest format options
 */
export enum DigestFormat {
  BRIEF = 'brief',
  DETAILED = 'detailed',
  AUDIO_READY = 'audio_ready',
}

/**
 * News digest structure
 */
export interface NewsDigest {
  id: string;
  userId: string;
  type: DigestType;
  period: DigestPeriod;
  articles: DigestArticle[];
  summary: string;
  trends: TrendInsight[];
  generatedAt: Date;
  format: DigestFormat;
}

/**
 * Types of digests
 */
export enum DigestType {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  CUSTOM = 'custom',
}

/**
 * Digest period
 */
export interface DigestPeriod {
  start: Date;
  end: Date;
}

/**
 * Article in a digest
 */
export interface DigestArticle {
  article: NewsArticle;
  summary: string;
  reason: string; // Why this article was included
}

/**
 * Trend insight
 */
export interface TrendInsight {
  topic: string;
  trend: TrendDirection;
  score: number;
  articleCount: number;
  sentiment: SentimentScore;
  description: string;
}

/**
 * Trend direction
 */
export enum TrendDirection {
  RISING = 'rising',
  FALLING = 'falling',
  STABLE = 'stable',
  EMERGING = 'emerging',
}

/**
 * Alert rule configuration
 */
export interface AlertRule {
  id: string;
  userId: string;
  name: string;
  keywords: string[];
  topics: string[];
  sources: string[];
  categories: NewsCategory[];
  minPriority: AlertPriority;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Alert priority levels
 */
export enum AlertPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

/**
 * News priority levels for article classification
 */
export enum NewsPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

/**
 * Content quality levels
 */
export enum ContentQuality {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  PREMIUM = 'premium',
}

/**
 * News alert
 */
export interface NewsAlert {
  id: string;
  ruleId: string;
  userId: string;
  priority: AlertPriority;
  title: string;
  message: string;
  articles: NewsArticle[];
  delivered: boolean;
  deliveredAt?: Date;
  createdAt: Date;
}

/**
 * Alert delivery channel
 */
export enum AlertChannel {
  TELEGRAM = 'telegram',
  EMAIL = 'email',
  PUSH = 'push',
}

/**
 * Source configuration for news collection
 */
export interface SourceConfig {
  id: string;
  type: SourceType;
  enabled: boolean;
  apiKey?: string;
  url?: string;
  rateLimit?: number; // requests per minute
  retryAttempts?: number;
  timeout?: number; // milliseconds
  categories?: NewsCategory[];
  languages?: string[];
  countries?: string[];
}

/**
 * News query parameters
 */
export interface NewsQuery {
  keywords?: string[];
  categories?: NewsCategory[];
  sources?: string[];
  languages?: string[];
  countries?: string[];
  dateFrom?: Date;
  dateTo?: Date;
  minRelevanceScore?: number;
  maxResults?: number;
  page?: number;
}

/**
 * Paginated news response
 */
export interface PaginatedNewsResponse {
  articles: NewsArticle[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/**
 * Trend analysis result
 */
export interface TrendAnalysis {
  topic: string;
  category: NewsCategory;
  trendDirection: TrendDirection;
  confidence: number;
  articleCount: number;
  sentimentDistribution: Record<SentimentLabel, number>;
  topArticles: NewsArticle[];
  timeSeriesData: TimeSeriesPoint[];
  prediction?: TrendPrediction;
}

/**
 * Time series data point
 */
export interface TimeSeriesPoint {
  timestamp: Date;
  value: number;
}

/**
 * Trend prediction
 */
export interface TrendPrediction {
  direction: TrendDirection;
  confidence: number;
  expectedPeak?: Date;
  factors: string[];
}

/**
 * Content quality metrics (detailed scores)
 */
export interface ContentQualityMetrics {
  credibility: number;
  freshness: number;
  depth: number;
  readability: number;
  overall: number;
}

/**
 * Deduplication cluster
 */
export interface DedupCluster {
  id: string;
  representative: NewsArticle;
  duplicates: NewsArticle[];
  similarityScore: number;
  topic: string;
}

/**
 * Ingestion pipeline status
 */
export interface IngestionStatus {
  sourceId: string;
  lastIngestion: Date;
  articlesIngested: number;
  articlesDeduplicated: number;
  errors: string[];
  status: 'active' | 'error' | 'paused';
}

/**
 * Filter configuration for news collection
 */
export interface NewsFilters {
  categories?: NewsCategory[];
  keywords?: string[];
  sources?: string[];
  excludedSources?: string[];
  languages?: string[];
  countries?: string[];
  dateRange?: {
    start: Date;
    end: Date;
  };
  minRelevanceScore?: number;
  minQualityScore?: number;
  priority?: NewsPriority;
}

/**
 * Rate limiting configuration for news collection
 */
export interface RateLimitingConfig {
  globalRateLimit?: number; // requests per minute
  perSourceRateLimit?: number; // requests per minute per source
  burstLimit?: number; // maximum burst requests
  retryAttempts?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
}

/**
 * Storage configuration for news collection
 */
export interface StorageConfig {
  bigtable?: {
    projectId: string;
    instanceId: string;
    tableId: string;
    familyName: string;
    ttlDays?: number;
  };
  firestore?: {
    projectId: string;
    databaseId?: string;
    collectionName: string;
    ttlDays?: number;
  };
  cache?: {
    enabled: boolean;
    ttlSeconds?: number;
    maxSize?: number;
  };
}

/**
 * Main configuration for news collection
 */
export interface NewsCollectionConfig {
  sources: SourceConfig[];
  filters: NewsFilters;
  rateLimiting: RateLimitingConfig;
  storage: StorageConfig;
  enabled: boolean;
  pollingIntervalMs?: number;
  maxArticlesPerPoll?: number;
  deduplicationEnabled?: boolean;
  sentimentAnalysisEnabled?: boolean;
  nlpProcessingEnabled?: boolean;
}
