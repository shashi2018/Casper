/**
 * News Digest Feed Builder - Personalized feed construction
 * 
 * Provides user preference-based article selection, category quota management,
 * recency weighting, source diversity, and duplicate detection.
 * 
 * @module @casper/news/digest/feed-builder
 */

import {
  NewsArticle,
  NewsCategory,
  UserNewsPreferences,
  NewsSource
} from '../types';
import { getLogger } from '../../bot/utils/logger';

/**
 * Digest length options
 */
export enum DigestLength {
  SHORT = 'short',    // 5 articles
  MEDIUM = 'medium',  // 15 articles
  LONG = 'long'       // 30 articles
}

/**
 * Time of day for digest generation
 */
export enum DigestTimeOfDay {
  MORNING = 'morning',   // Morning briefing
  EVENING = 'evening',   // Evening wrap-up
  CUSTOM = 'custom'      // Custom time
}

/**
 * Feed builder configuration
 */
export interface FeedBuilderConfig {
  /** Default digest length */
  defaultDigestLength: DigestLength;
  /** Default time of day */
  defaultTimeOfDay: DigestTimeOfDay;
  /** Category quota weights (higher = more articles from this category) */
  categoryQuotas: Partial<Record<NewsCategory, number>>;
  /** Maximum articles from a single source (percentage) */
  maxSourcePercentage: number;
  /** Recency weight (higher = prefer newer articles) */
  recencyWeight: number;
  /** Duplicate detection window (hours) */
  duplicateWindowHours: number;
  /** Minimum relevance score threshold */
  minRelevanceScore: number;
  /** Enable source diversity enforcement */
  enforceSourceDiversity: boolean;
}

/**
 * Default feed builder configuration
 */
export const DEFAULT_FEED_BUILDER_CONFIG: FeedBuilderConfig = {
  defaultDigestLength: DigestLength.MEDIUM,
  defaultTimeOfDay: DigestTimeOfDay.MORNING,
  categoryQuotas: {
    [NewsCategory.TECHNOLOGY]: 1.5,
    [NewsCategory.AI]: 1.5,
    [NewsCategory.BUSINESS]: 1.2,
    [NewsCategory.SCIENCE]: 1.0,
    [NewsCategory.HEALTH]: 1.0,
    [NewsCategory.POLITICS]: 1.0,
    [NewsCategory.SPACE]: 0.8,
    [NewsCategory.ENTERTAINMENT]: 0.7,
    [NewsCategory.SPORTS]: 0.7,
    [NewsCategory.GENERAL]: 0.5
  },
  maxSourcePercentage: 0.3,
  recencyWeight: 0.6,
  duplicateWindowHours: 24,
  minRelevanceScore: 0.5,
  enforceSourceDiversity: true
};

/**
 * Article score with metadata
 */
interface ScoredArticle {
  article: NewsArticle;
  score: number;
  relevanceScore: number;
  recencyScore: number;
  categoryScore: number;
  sourceDiversityBonus: number;
}

/**
 * Feed builder result
 */
export interface FeedResult {
  articles: NewsArticle[];
  categoryDistribution: Record<NewsCategory, number>;
  sourceDistribution: Record<string, number>;
  averageRelevanceScore: number;
  averageRecencyScore: number;
  generatedAt: Date;
  digestLength: DigestLength;
  timeOfDay: DigestTimeOfDay;
}

/**
 * Duplicate tracker for digest generations
 */
export class DuplicateTracker {
  private seenArticleIds: Map<string, Date>;
  private windowHours: number;

  constructor(windowHours: number) {
    this.seenArticleIds = new Map();
    this.windowHours = windowHours;
  }

  /**
   * Check if article was recently seen
   */
  isDuplicate(articleId: string): boolean {
    this.cleanup();
    const lastSeen = this.seenArticleIds.get(articleId);
    if (!lastSeen) {
      return false;
    }

    const hoursSince = (Date.now() - lastSeen.getTime()) / (1000 * 60 * 60);
    return hoursSince < this.windowHours;
  }

  /**
   * Mark article as seen
   */
  markAsSeen(articleId: string): void {
    this.seenArticleIds.set(articleId, new Date());
  }

  /**
   * Mark multiple articles as seen
   */
  markMultipleAsSeen(articleIds: string[]): void {
    const now = new Date();
    for (const id of articleIds) {
      this.seenArticleIds.set(id, now);
    }
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    const windowMs = this.windowHours * 60 * 60 * 1000;

    for (const [id, timestamp] of this.seenArticleIds.entries()) {
      if (now - timestamp.getTime() > windowMs) {
        this.seenArticleIds.delete(id);
      }
    }
  }

  /**
   * Get count of tracked articles
   */
  getTrackedCount(): number {
    return this.seenArticleIds.size;
  }

  /**
   * Clear all tracked articles
   */
  clear(): void {
    this.seenArticleIds.clear();
  }
}

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Article count for digest length
 */
const DIGEST_LENGTH_COUNTS: Record<DigestLength, number> = {
  [DigestLength.SHORT]: 5,
  [DigestLength.MEDIUM]: 15,
  [DigestLength.LONG]: 30
};

/**
 * Personalized Feed Builder
 * 
 * Constructs personalized news feeds based on user preferences,
 * category quotas, recency weighting, and source diversity.
 */
export class FeedBuilder {
  private config: FeedBuilderConfig;
  private duplicateTracker: DuplicateTracker;
  private logger: ServiceLogger;
  private refreshSchedule: Map<string, Date>;

  constructor(config: Partial<FeedBuilderConfig> = {}, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_FEED_BUILDER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
    this.duplicateTracker = new DuplicateTracker(this.config.duplicateWindowHours);
    this.refreshSchedule = new Map();
  }

  /**
   * Build personalized feed for user
   * 
   * @param articles - Pool of articles to select from
   * @param preferences - User news preferences
   * @param length - Digest length (optional, uses config default)
   * @param timeOfDay - Time of day for digest (optional, uses config default)
   * @returns Feed result with selected articles
   */
  buildFeed(
    articles: NewsArticle[],
    preferences: UserNewsPreferences,
    length?: DigestLength,
    timeOfDay?: DigestTimeOfDay
  ): FeedResult {
    const startTime = Date.now();
    const digestLength = length || this.config.defaultDigestLength;
    const timeOfDayValue = timeOfDay || this.config.defaultTimeOfDay;
    const targetCount = DIGEST_LENGTH_COUNTS[digestLength];

    this.logger.info('Building personalized feed', {
      userId: preferences.userId,
      articlePoolSize: articles.length,
      targetCount,
      digestLength,
      timeOfDay: timeOfDayValue
    });

    // Filter articles based on user preferences
    let filteredArticles = this.filterByPreferences(articles, preferences);

    // Remove duplicates
    filteredArticles = this.removeDuplicates(filteredArticles);

    // Score articles
    const scoredArticles = this.scoreArticles(filteredArticles, preferences, timeOfDayValue);

    // Select articles with category quotas
    const selectedArticles = this.selectWithQuotas(scoredArticles, targetCount, preferences);

    // Enforce source diversity
    const finalArticles = this.enforceSourceDiversity(selectedArticles, targetCount);

    // Mark selected articles as seen
    this.duplicateTracker.markMultipleAsSeen(finalArticles.map(a => a.id));

    // Calculate distribution metrics
    const categoryDistribution = this.calculateCategoryDistribution(finalArticles);
    const sourceDistribution = this.calculateSourceDistribution(finalArticles);
    const avgRelevance = this.calculateAverageRelevance(finalArticles);
    const avgRecency = this.calculateAverageRecency(scoredArticles, finalArticles);

    const result: FeedResult = {
      articles: finalArticles,
      categoryDistribution,
      sourceDistribution,
      averageRelevanceScore: avgRelevance,
      averageRecencyScore: avgRecency,
      generatedAt: new Date(),
      digestLength,
      timeOfDay: timeOfDayValue
    };

    const duration = Date.now() - startTime;
    this.logger.info('Feed built successfully', {
      userId: preferences.userId,
      selectedArticles: finalArticles.length,
      duration,
      averageRelevance: avgRelevance
    });

    // Update refresh schedule
    this.updateRefreshSchedule(preferences.userId);

    return result;
  }

  /**
   * Get next scheduled refresh time for user
   */
  getNextRefreshTime(userId: string): Date | undefined {
    return this.refreshSchedule.get(userId);
  }

  /**
   * Clear duplicate tracker
   */
  clearDuplicates(): void {
    this.duplicateTracker.clear();
    this.logger.info('Duplicate tracker cleared');
  }

  /**
   * Get duplicate tracker count
   */
  getDuplicateTrackerCount(): number {
    return this.duplicateTracker.getTrackedCount();
  }

  /**
   * Get configuration
   */
  getConfig(): FeedBuilderConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<FeedBuilderConfig>): void {
    this.config = { ...this.config, ...config };
    if (config.duplicateWindowHours !== undefined) {
      this.duplicateTracker = new DuplicateTracker(config.duplicateWindowHours);
    }
  }

  /**
   * Filter articles based on user preferences
   */
  private filterByPreferences(
    articles: NewsArticle[],
    preferences: UserNewsPreferences
  ): NewsArticle[] {
    return articles.filter(article => {
      // Check minimum relevance score
      const minRelevance = preferences.minRelevanceScore || this.config.minRelevanceScore;
      if (article.relevanceScore !== undefined && article.relevanceScore < minRelevance) {
        return false;
      }

      // Check minimum quality score
      const minQuality = preferences.minQualityScore || 0;
      if (article.qualityScore !== undefined && article.qualityScore < minQuality) {
        return false;
      }

      // Check excluded sources
      if (preferences.excludedSources.includes(article.source.id)) {
        return false;
      }

      // Check preferred categories (if specified)
      if (preferences.preferredCategories.length > 0) {
        if (!preferences.preferredCategories.includes(article.category)) {
          return false;
        }
      }

      // Check preferred languages
      if (preferences.preferredLanguages.length > 0) {
        if (!preferences.preferredLanguages.includes(article.language)) {
          return false;
        }
      }

      return true;
    });
  }

  /**
   * Remove duplicate articles
   */
  private removeDuplicates(articles: NewsArticle[]): NewsArticle[] {
    return articles.filter(article => !this.duplicateTracker.isDuplicate(article.id));
  }

  /**
   * Score articles based on multiple factors
   */
  private scoreArticles(
    articles: NewsArticle[],
    preferences: UserNewsPreferences,
    timeOfDay: DigestTimeOfDay
  ): ScoredArticle[] {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;

    return articles.map(article => {
      // Relevance score (0-1)
      const relevanceScore = article.relevanceScore || 0.5;

      // Recency score (0-1, newer = higher)
      const ageMs = now - article.publishedAt.getTime();
      const recencyScore = Math.max(0, 1 - (ageMs / oneDayMs));

      // Category preference score
      const categoryIndex = preferences.preferredCategories.indexOf(article.category);
      const categoryScore = categoryIndex >= 0
        ? 1 - (categoryIndex / preferences.preferredCategories.length)
        : 0.3;

      // Source preference bonus
      const sourceBonus = preferences.preferredSources.includes(article.source.id) ? 0.2 : 0;

      // Time-of-day adjustment
      const timeAdjustment = this.getTimeOfDayAdjustment(article, timeOfDay);

      // Combined score
      const rawScore = (
        relevanceScore * 0.3 +
        recencyScore * this.config.recencyWeight +
        categoryScore * 0.2 +
        sourceBonus +
        timeAdjustment
      );

      return {
        article,
        score: Math.min(1, rawScore),
        relevanceScore,
        recencyScore,
        categoryScore,
        sourceDiversityBonus: 0
      };
    });
  }

  /**
   * Get time-of-day adjustment for article
   */
  private getTimeOfDayAdjustment(article: NewsArticle, timeOfDay: DigestTimeOfDay): number {
    switch (timeOfDay) {
      case DigestTimeOfDay.MORNING:
        // Prefer overnight developments and morning briefings
        if (article.category === NewsCategory.BUSINESS || article.category === NewsCategory.POLITICS) {
          return 0.1;
        }
        break;
      case DigestTimeOfDay.EVENING:
        // Prefer day's developments and analysis pieces
        if (article.category === NewsCategory.TECHNOLOGY || article.category === NewsCategory.SCIENCE) {
          return 0.1;
        }
        break;
    }
    return 0;
  }

  /**
   * Select articles with category quota management
   */
  private selectWithQuotas(
    scoredArticles: ScoredArticle[],
    targetCount: number,
    preferences: UserNewsPreferences
  ): NewsArticle[] {
    // Sort by score descending
    const sorted = [...scoredArticles].sort((a, b) => b.score - a.score);

    // Calculate category quotas
    const categoryQuotas = this.calculateCategoryQuotas(targetCount, preferences);
    const categoryCounts: Record<string, number> = {};
    const selected: NewsArticle[] = [];
    const sourceCounts: Record<string, number> = {};

    for (const scored of sorted) {
      if (selected.length >= targetCount) {
        break;
      }

      const category = scored.article.category;
      const sourceId = scored.article.source.id;
      const currentCategoryCount = categoryCounts[category] || 0;
      const currentSourceCount = sourceCounts[sourceId] || 0;
      const maxSourceCount = Math.ceil(targetCount * this.config.maxSourcePercentage);

      // Check category quota
      if (currentCategoryCount >= (categoryQuotas[category] || 0)) {
        continue;
      }

      // Check source diversity
      if (this.config.enforceSourceDiversity && currentSourceCount >= maxSourceCount) {
        continue;
      }

      selected.push(scored.article);
      categoryCounts[category] = currentCategoryCount + 1;
      sourceCounts[sourceId] = currentSourceCount + 1;
    }

    // Fill remaining slots if we haven't reached target
    if (selected.length < targetCount) {
      const remaining = sorted.filter(s => !selected.includes(s.article));
      for (const scored of remaining) {
        if (selected.length >= targetCount) {
          break;
        }
        selected.push(scored.article);
      }
    }

    return selected;
  }

  /**
   * Calculate category quotas based on target count and preferences
   */
  private calculateCategoryQuotas(
    targetCount: number,
    preferences: UserNewsPreferences
  ): Record<string, number> {
    const quotas: Record<string, number> = {};
    const categories = preferences.preferredCategories.length > 0
      ? preferences.preferredCategories
      : Object.values(NewsCategory);

    // Calculate total weight
    let totalWeight = 0;
    for (const category of categories) {
      const weight = this.config.categoryQuotas[category] || 1;
      totalWeight += weight;
    }

    // Calculate quotas
    for (const category of categories) {
      const weight = this.config.categoryQuotas[category] || 1;
      quotas[category] = Math.max(1, Math.round((weight / totalWeight) * targetCount));
    }

    return quotas;
  }

  /**
   * Enforce source diversity on selected articles
   */
  private enforceSourceDiversity(
    articles: NewsArticle[],
    targetCount: number
  ): NewsArticle[] {
    if (!this.config.enforceSourceDiversity) {
      return articles;
    }

    const maxPerSource = Math.ceil(targetCount * this.config.maxSourcePercentage);
    const sourceCounts: Record<string, number> = {};
    const result: NewsArticle[] = [];

    for (const article of articles) {
      const sourceId = article.source.id;
      const count = sourceCounts[sourceId] || 0;

      if (count < maxPerSource) {
        result.push(article);
        sourceCounts[sourceId] = count + 1;
      }
    }

    return result;
  }

  /**
   * Calculate category distribution
   */
  private calculateCategoryDistribution(articles: NewsArticle[]): Record<NewsCategory, number> {
    const distribution: Record<string, number> = {};

    for (const article of articles) {
      distribution[article.category] = (distribution[article.category] || 0) + 1;
    }

    return distribution as Record<NewsCategory, number>;
  }

  /**
   * Calculate source distribution
   */
  private calculateSourceDistribution(articles: NewsArticle[]): Record<string, number> {
    const distribution: Record<string, number> = {};

    for (const article of articles) {
      const sourceName = article.source.name;
      distribution[sourceName] = (distribution[sourceName] || 0) + 1;
    }

    return distribution;
  }

  /**
   * Calculate average relevance score
   */
  private calculateAverageRelevance(articles: NewsArticle[]): number {
    if (articles.length === 0) return 0;

    const sum = articles.reduce((acc, article) => {
      return acc + (article.relevanceScore || 0);
    }, 0);

    return sum / articles.length;
  }

  /**
   * Calculate average recency score
   */
  private calculateAverageRecency(
    scoredArticles: ScoredArticle[],
    selectedArticles: NewsArticle[]
  ): number {
    const selectedIds = new Set(selectedArticles.map(a => a.id));
    const selectedScored = scoredArticles.filter(s => selectedIds.has(s.article.id));

    if (selectedScored.length === 0) return 0;

    const sum = selectedScored.reduce((acc, s) => acc + s.recencyScore, 0);
    return sum / selectedScored.length;
  }

  /**
   * Update refresh schedule for user
   */
  private updateRefreshSchedule(userId: string): void {
    const now = new Date();
    let nextRefresh: Date;

    // Schedule based on typical digest frequencies
    // For now, set to 6 hours from now
    nextRefresh = new Date(now.getTime() + 6 * 60 * 60 * 1000);

    this.refreshSchedule.set(userId, nextRefresh);
  }
}

/**
 * Factory function to create FeedBuilder
 */
export function createFeedBuilder(
  config: Partial<FeedBuilderConfig> = {},
  logger?: ServiceLogger
): FeedBuilder {
  return new FeedBuilder(config, logger);
}
