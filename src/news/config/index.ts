/**
 * Configuration for the News Aggregation System
 */

import { SourceConfig, NewsCategory, SourceType } from '../types';

// Environment variable interface for type safety
export interface NewsEnvVariables {
  NEWS_API_KEY?: string;
  TWITTER_API_KEY?: string;
  GCP_PROJECT_ID?: string;
  BIGTABLE_INSTANCE_ID?: string;
  BIGTABLE_CLUSTER_ID?: string;
  FIRESTORE_DATABASE_ID?: string;
}

// Declare process.env for TypeScript
declare const process: {
  env: Record<string, string | undefined>;
};

/**
 * Default source configurations
 */
export const DEFAULT_SOURCES: SourceConfig[] = [
  {
    id: 'newsapi',
    type: SourceType.NEWS_API,
    enabled: true,
    apiKey: process.env.NEWS_API_KEY,
    rateLimit: 100, // requests per minute
    retryAttempts: 3,
    timeout: 10000,
    categories: [
      NewsCategory.TECHNOLOGY,
      NewsCategory.BUSINESS,
      NewsCategory.SCIENCE,
      NewsCategory.HEALTH,
      NewsCategory.GENERAL,
    ],
    languages: ['en'],
  },
  {
    id: 'gdelt',
    type: SourceType.GDELT,
    enabled: true,
    url: 'https://api.gdeltproject.org/api/v2/doc/doc',
    rateLimit: 30,
    retryAttempts: 3,
    timeout: 15000,
    categories: [
      NewsCategory.POLITICS,
      NewsCategory.BUSINESS,
      NewsCategory.HEALTH,
      NewsCategory.GENERAL,
    ],
    languages: ['en'],
  },
  {
    id: 'rss-feeds',
    type: SourceType.RSS_FEED,
    enabled: true,
    rateLimit: 60,
    retryAttempts: 2,
    timeout: 10000,
    categories: [
      NewsCategory.SPACE,
      NewsCategory.AI,
      NewsCategory.TECHNOLOGY,
      NewsCategory.SCIENCE,
    ],
  },
  {
    id: 'twitter',
    type: SourceType.SOCIAL_MEDIA,
    enabled: false, // Requires additional setup
    apiKey: process.env.TWITTER_API_KEY,
    rateLimit: 450,
    retryAttempts: 3,
    timeout: 10000,
    categories: [
      NewsCategory.TECHNOLOGY,
      NewsCategory.AI,
      NewsCategory.BUSINESS,
    ],
  },
];

/**
 * RSS Feed URLs for specialized sources
 */
export const RSS_FEED_URLS: Record<string, { url: string; category: NewsCategory }> = {
  // Space
  'nasa-breaking': {
    url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss',
    category: NewsCategory.SPACE,
  },
  'space-news': {
    url: 'https://www.spacenews.com/feed/',
    category: NewsCategory.SPACE,
  },
  // AI
  'arxiv-ai': {
    url: 'http://export.arxiv.org/rss/cs.AI',
    category: NewsCategory.AI,
  },
  'arxiv-ml': {
    url: 'http://export.arxiv.org/rss/cs.LG',
    category: NewsCategory.AI,
  },
  // Technology
  'techcrunch': {
    url: 'https://techcrunch.com/feed/',
    category: NewsCategory.TECHNOLOGY,
  },
  'wired': {
    url: 'https://www.wired.com/feed/rss',
    category: NewsCategory.TECHNOLOGY,
  },
  // Science
  'nature': {
    url: 'https://www.nature.com/nature.rss',
    category: NewsCategory.SCIENCE,
  },
  'science-daily': {
    url: 'https://www.sciencedaily.com/rss/all.xml',
    category: NewsCategory.SCIENCE,
  },
  // Business
  'reuters-business': {
    url: 'https://www.reutersagency.com/feed/?best-topics=business-finance&post_type=best',
    category: NewsCategory.BUSINESS,
  },
  // Health
  'who-news': {
    url: 'https://www.who.int/rss-feeds/news-english.xml',
    category: NewsCategory.HEALTH,
  },
  'medical-news': {
    url: 'https://www.medicalnewstoday.com/rss/medical_all.xml',
    category: NewsCategory.HEALTH,
  },
  // Politics
  'politico': {
    url: 'https://www.politico.com/rss/politicopicks.xml',
    category: NewsCategory.POLITICS,
  },
};

/**
 * Relevance scoring weights
 */
export const RELEVANCE_WEIGHTS = {
  categoryMatch: 0.3,
  keywordMatch: 0.25,
  sourceCredibility: 0.15,
  recency: 0.15,
  userHistory: 0.15,
};

/**
 * Quality assessment thresholds
 */
export const QUALITY_THRESHOLDS = {
  minCredibility: 0.5,
  minFreshness: 0.3,
  minDepth: 0.2,
  minOverall: 0.4,
};

/**
 * Deduplication settings
 */
export const DEDUP_CONFIG = {
  similarityThreshold: 0.85,
  titleWeight: 0.4,
  contentWeight: 0.4,
  sourceWeight: 0.2,
  timeWindowMs: 24 * 60 * 60 * 1000, // 24 hours
};

/**
 * Alert configuration
 */
export const ALERT_CONFIG = {
  maxAlertsPerHour: 10,
  groupingWindowMs: 5 * 60 * 1000, // 5 minutes
  minPriorityForImmediate: 'high',
  digestCooldownMs: 60 * 60 * 1000, // 1 hour
};

/**
 * Trend analysis configuration
 */
export const TREND_CONFIG = {
  minArticleCount: 5,
  timeWindowHours: 24,
  predictionHorizonHours: 48,
  sentimentWeight: 0.3,
  volumeWeight: 0.5,
  velocityWeight: 0.2,
};

/**
 * Digest generation configuration
 */
export const DIGEST_CONFIG = {
  maxArticlesPerCategory: 10,
  maxArticlesTotal: 50,
  minRelevanceScore: 0.5,
  summaryMaxLength: 200,
  briefArticleLength: 100,
  detailedArticleLength: 500,
};

/**
 * Rate limiting configuration
 */
export const RATE_LIMIT_CONFIG = {
  global: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 1000,
  },
  perSource: {
    windowMs: 60 * 1000,
    maxRequests: 100,
  },
};

/**
 * Storage configuration
 */
export const STORAGE_CONFIG = {
  newsTableId: 'news_articles',
  trendsTableId: 'news_trends',
  alertsTableId: 'news_alerts',
  preferencesTableId: 'user_preferences',
  ttlDays: 90,
};

/**
 * Bigtable storage configuration
 */
export const BIGTABLE_CONFIG = {
  projectId: process.env.GCP_PROJECT_ID || '',
  instanceId: process.env.BIGTABLE_INSTANCE_ID || 'news-aggregation',
  tableId: 'news_articles',
  columnFamilies: {
    articles: 'a',
    metadata: 'm',
    analytics: 'an',
  },
  gcPolicy: {
    maxAgeDays: 90,
    maxVersions: 1,
  },
  clusterId: process.env.BIGTABLE_CLUSTER_ID || 'news-cluster-1',
};

/**
 * Firestore storage configuration
 */
export const FIRESTORE_CONFIG = {
  projectId: process.env.GCP_PROJECT_ID || '',
  databaseId: process.env.FIRESTORE_DATABASE_ID || '(default)',
  collections: {
    articles: 'news_articles',
    sources: 'news_sources',
    alerts: 'news_alerts',
    preferences: 'user_preferences',
    digests: 'news_digests',
    trends: 'news_trends',
  },
  indexes: {
    articles: [
      { fields: ['category', 'publishedAt'], order: 'DESC' },
      { fields: ['source.id', 'publishedAt'], order: 'DESC' },
      { fields: ['tags'], order: 'ASC' },
      { fields: ['relevanceScore'], order: 'DESC' },
    ],
  },
  ttlDays: 90,
};

/**
 * Source priority configuration
 */
export const SOURCE_PRIORITY = {
  [SourceType.NEWS_API]: 1, // Highest priority - verified sources
  [SourceType.RSS_FEED]: 2,
  [SourceType.GDELT]: 3,
  [SourceType.SOCIAL_MEDIA]: 4, // Lowest priority - unverified
};

/**
 * NLP pipeline configuration
 */
export const NLP_CONFIG = {
  maxContentLength: 10000,
  summaryLength: 150,
  minConfidence: 0.6,
  supportedLanguages: ['en'],
};

/**
 * Get configuration value
 */
export function getConfig<T>(key: string, defaultValue?: T): T {
  const envKey = `NEWS_${key.toUpperCase()}`;
  const envValue = process.env[envKey];
  
  if (envValue !== undefined) {
    try {
      return JSON.parse(envValue) as T;
    } catch {
      return envValue as unknown as T;
    }
  }
  
  return defaultValue as T;
}
