/**
 * Casper News Aggregation - Relevance Scoring Engine
 * 
 * Scores news articles based on user preferences, recency, source credibility,
 * geographic relevance, and language preferences.
 * 
 * @module @casper/news/filtering/relevance-scorer
 */

import {
  NewsArticle,
  NewsCategory,
  UserNewsPreferences,
} from '../types/index.js';
import { getLogger } from '../../bot/utils/logger';

/**
 * Relevance scoring result
 */
export interface RelevanceScore {
  /** The article being scored */
  article: NewsArticle;
  /** Overall relevance score (0-100) */
  score: number;
  /** Breakdown of score components */
  breakdown: RelevanceBreakdown;
  /** Whether this article meets the minimum threshold */
  meetsThreshold: boolean;
  /** Scored at timestamp */
  scoredAt: Date;
}

/**
 * Breakdown of relevance score components
 */
export interface RelevanceBreakdown {
  /** Category interest score (0-100) */
  categoryInterest: number;
  /** Source preference score (0-100) */
  sourcePreference: number;
  /** Recency score (0-100) */
  recency: number;
  /** Source credibility score (0-100) */
  sourceCredibility: number;
  /** Geographic relevance score (0-100) */
  geographicRelevance: number;
  /** Language preference score (0-100) */
  languagePreference: number;
  /** Keyword match score (0-100) */
  keywordMatch: number;
  /** Topic match score (0-100) */
  topicMatch: number;
}

/**
 * Weight configuration for relevance scoring
 */
export interface RelevanceWeights {
  /** Weight for category interest */
  categoryInterest: number;
  /** Weight for source preference */
  sourcePreference: number;
  /** Weight for recency */
  recency: number;
  /** Weight for source credibility */
  sourceCredibility: number;
  /** Weight for geographic relevance */
  geographicRelevance: number;
  /** Weight for language preference */
  languagePreference: number;
  /** Weight for keyword matching */
  keywordMatch: number;
  /** Weight for topic matching */
  topicMatch: number;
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
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
};

/**
 * Default relevance weights
 */
export const DEFAULT_RELEVANCE_WEIGHTS: RelevanceWeights = {
  categoryInterest: 0.25,
  sourcePreference: 0.10,
  recency: 0.20,
  sourceCredibility: 0.15,
  geographicRelevance: 0.10,
  languagePreference: 0.05,
  keywordMatch: 0.10,
  topicMatch: 0.05,
};

/**
 * Configuration for the relevance scorer
 */
export interface RelevanceScorerConfig {
  /** Weights for different score components */
  weights: RelevanceWeights;
  /** Recency decay rate (hours until score halves) */
  recencyHalfLifeHours: number;
  /** Maximum age in hours for articles to be considered */
  maxAgeHours: number;
  /** Default minimum relevance threshold */
  defaultMinThreshold: number;
}

/**
 * Default relevance scorer configuration
 */
export const DEFAULT_SCORER_CONFIG: RelevanceScorerConfig = {
  weights: DEFAULT_RELEVANCE_WEIGHTS,
  recencyHalfLifeHours: 24,
  maxAgeHours: 168, // 7 days
  defaultMinThreshold: 30,
};

/**
 * User interest profile with category weights
 */
interface InterestProfile {
  categoryWeights: Map<NewsCategory, number>;
  preferredSources: Set<string>;
  excludedSources: Set<string>;
  preferredLanguages: Set<string>;
  alertKeywords: string[];
  alertTopics: string[];
  mutedTopics: string[];
}

/**
 * Relevance Scoring Engine
 * 
 * Scores news articles based on user preferences including:
 * - Category interest weights
 * - Source preferences
 * - Article recency
 * - Source credibility
 * - Geographic relevance
 * - Language preferences
 * - Keyword and topic matching
 */
export class RelevanceScorer {
  private config: RelevanceScorerConfig;
  private logger: ServiceLogger;
  private interestProfiles: Map<string, InterestProfile>;

  constructor(config: Partial<RelevanceScorerConfig> = {}, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_SCORER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
    this.interestProfiles = new Map();
  }

  /**
   * Score a single article for a user
   * 
   * @param article - The article to score
   * @param preferences - User's news preferences
   * @param userLocation - Optional user location for geographic relevance
   * @returns Relevance score with breakdown
   */
  scoreArticle(
    article: NewsArticle,
    preferences: UserNewsPreferences,
    userLocation?: { country?: string; region?: string }
  ): RelevanceScore {
    const startTime = Date.now();

    // Build or retrieve interest profile
    const profile = this.buildInterestProfile(preferences);

    // Calculate individual score components
    const categoryScore = this.calculateCategoryInterest(article, profile);
    const sourcePrefScore = this.calculateSourcePreference(article, profile);
    const recencyScore = this.calculateRecency(article);
    const credibilityScore = this.calculateSourceCredibility(article);
    const geoScore = this.calculateGeographicRelevance(article, userLocation);
    const langScore = this.calculateLanguagePreference(article, profile);
    const keywordScore = this.calculateKeywordMatch(article, profile);
    const topicScore = this.calculateTopicMatch(article, profile);

    // Calculate weighted total
    const weights = this.config.weights;
    const totalScore =
      categoryScore * weights.categoryInterest +
      sourcePrefScore * weights.sourcePreference +
      recencyScore * weights.recency +
      credibilityScore * weights.sourceCredibility +
      geoScore * weights.geographicRelevance +
      langScore * weights.languagePreference +
      keywordScore * weights.keywordMatch +
      topicScore * weights.topicMatch;

    // Normalize to 0-100
    const normalizedScore = Math.min(Math.max(totalScore, 0), 100);

    // Check against user's minimum threshold
    const minThreshold = preferences.minRelevanceScore || this.config.defaultMinThreshold;
    const meetsThreshold = normalizedScore >= minThreshold;

    const duration = Date.now() - startTime;
    this.logger.info('Article relevance scored', {
      articleId: article.id,
      userId: preferences.userId,
      score: normalizedScore,
      meetsThreshold,
      duration,
    });

    return {
      article,
      score: Math.round(normalizedScore * 100) / 100, // Round to 2 decimal places
      breakdown: {
        categoryInterest: Math.round(categoryScore * 100) / 100,
        sourcePreference: Math.round(sourcePrefScore * 100) / 100,
        recency: Math.round(recencyScore * 100) / 100,
        sourceCredibility: Math.round(credibilityScore * 100) / 100,
        geographicRelevance: Math.round(geoScore * 100) / 100,
        languagePreference: Math.round(langScore * 100) / 100,
        keywordMatch: Math.round(keywordScore * 100) / 100,
        topicMatch: Math.round(topicScore * 100) / 100,
      },
      meetsThreshold,
      scoredAt: new Date(),
    };
  }

  /**
   * Score multiple articles for a user
   * 
   * @param articles - Array of articles to score
   * @param preferences - User's news preferences
   * @param userLocation - Optional user location
   * @returns Array of relevance scores, sorted by score descending
   */
  scoreArticles(
    articles: NewsArticle[],
    preferences: UserNewsPreferences,
    userLocation?: { country?: string; region?: string }
  ): RelevanceScore[] {
    const scores = articles.map((article) =>
      this.scoreArticle(article, preferences, userLocation)
    );

    // Sort by score descending
    scores.sort((a, b) => b.score - a.score);

    return scores;
  }

  /**
   * Filter articles by minimum relevance threshold
   * 
   * @param articles - Array of articles to filter
   * @param preferences - User's news preferences
   * @param minScore - Optional minimum score override
   * @returns Filtered and scored articles
   */
  filterByRelevance(
    articles: NewsArticle[],
    preferences: UserNewsPreferences,
    minScore?: number
  ): RelevanceScore[] {
    const threshold = minScore ?? preferences.minRelevanceScore ?? this.config.defaultMinThreshold;

    const scores = this.scoreArticles(articles, preferences);
    return scores.filter((s) => s.score >= threshold);
  }

  /**
   * Build interest profile from user preferences
   */
  private buildInterestProfile(preferences: UserNewsPreferences): InterestProfile {
    // Check cache first
    const cached = this.interestProfiles.get(preferences.userId);
    if (cached) {
      return cached;
    }

    // Build category weights based on preferences
    const categoryWeights = new Map<NewsCategory, number>();
    const allCategories = Object.values(NewsCategory);

    if (preferences.preferredCategories.length > 0) {
      // Assign higher weights to preferred categories
      const baseWeight = 100 / allCategories.length;
      const preferredWeight = 100 / preferences.preferredCategories.length;

      for (const category of allCategories) {
        if (preferences.preferredCategories.includes(category)) {
          categoryWeights.set(category, preferredWeight);
        } else {
          categoryWeights.set(category, baseWeight * 0.5);
        }
      }
    } else {
      // Equal weights if no preferences
      for (const category of allCategories) {
        categoryWeights.set(category, 50);
      }
    }

    const profile: InterestProfile = {
      categoryWeights,
      preferredSources: new Set(preferences.preferredSources),
      excludedSources: new Set(preferences.excludedSources),
      preferredLanguages: new Set(preferences.preferredLanguages),
      alertKeywords: preferences.alertKeywords,
      alertTopics: preferences.alertTopics,
      mutedTopics: preferences.mutedTopics,
    };

    // Cache the profile
    this.interestProfiles.set(preferences.userId, profile);

    return profile;
  }

  /**
   * Calculate category interest score
   */
  private calculateCategoryInterest(
    article: NewsArticle,
    profile: InterestProfile
  ): number {
    const weight = profile.categoryWeights.get(article.category);
    return weight ?? 50;
  }

  /**
   * Calculate source preference score
   */
  private calculateSourcePreference(
    article: NewsArticle,
    profile: InterestProfile
  ): number {
    const sourceId = article.source.id;
    const sourceName = article.source.name.toLowerCase();

    // Check if source is excluded
    if (profile.excludedSources.has(sourceId) || profile.excludedSources.has(sourceName)) {
      return 0;
    }

    // Check if source is preferred
    if (profile.preferredSources.has(sourceId) || profile.preferredSources.has(sourceName)) {
      return 100;
    }

    // Neutral score for unknown sources
    return 50;
  }

  /**
   * Calculate recency score using exponential decay
   */
  private calculateRecency(article: NewsArticle): number {
    const now = new Date();
    const publishedAt = new Date(article.publishedAt);
    const ageHours = (now.getTime() - publishedAt.getTime()) / (1000 * 60 * 60);

    // If article is too old, return 0
    if (ageHours > this.config.maxAgeHours) {
      return 0;
    }

    // Exponential decay: score = 100 * 0.5^(age / halfLife)
    const decay = Math.pow(0.5, ageHours / this.config.recencyHalfLifeHours);
    return decay * 100;
  }

  /**
   * Calculate source credibility score
   */
  private calculateSourceCredibility(article: NewsArticle): number {
    // Source credibility is already a 0-1 value in the source
    return article.source.credibility * 100;
  }

  /**
   * Calculate geographic relevance score
   */
  private calculateGeographicRelevance(
    article: NewsArticle,
    userLocation?: { country?: string; region?: string }
  ): number {
    if (!userLocation || (!userLocation.country && !userLocation.region)) {
      return 50; // Neutral if no location provided
    }

    const articleCountry = article.country?.toLowerCase();
    const userCountry = userLocation.country?.toLowerCase();

    // Exact country match
    if (articleCountry && userCountry && articleCountry === userCountry) {
      return 100;
    }

    // Partial match (country mentioned in content)
    if (userCountry && article.content.toLowerCase().includes(userCountry)) {
      return 70;
    }

    // No geographic relevance
    return 30;
  }

  /**
   * Calculate language preference score
   */
  private calculateLanguagePreference(
    article: NewsArticle,
    profile: InterestProfile
  ): number {
    if (profile.preferredLanguages.size === 0) {
      return 50; // No preference
    }

    if (profile.preferredLanguages.has(article.language)) {
      return 100;
    }

    return 20; // Low score for non-preferred languages
  }

  /**
   * Calculate keyword match score
   */
  private calculateKeywordMatch(
    article: NewsArticle,
    profile: InterestProfile
  ): number {
    if (profile.alertKeywords.length === 0) {
      return 50; // No keywords to match
    }

    const text = `${article.title} ${article.description} ${article.content}`.toLowerCase();
    let matchCount = 0;

    for (const keyword of profile.alertKeywords) {
      if (text.includes(keyword.toLowerCase())) {
        matchCount++;
      }
    }

    // Score based on keyword density
    const maxPossible = profile.alertKeywords.length;
    return Math.min((matchCount / Math.max(maxPossible, 1)) * 200, 100);
  }

  /**
   * Calculate topic match score
   */
  private calculateTopicMatch(
    article: NewsArticle,
    profile: InterestProfile
  ): number {
    if (profile.alertTopics.length === 0) {
      return 50; // No topics to match
    }

    // Check if article matches any alert topics
    const articleTags = article.tags.map((t) => t.toLowerCase());
    const articleText = `${article.title} ${article.description}`.toLowerCase();

    let matchCount = 0;
    for (const topic of profile.alertTopics) {
      const topicLower = topic.toLowerCase();
      if (
        articleTags.some((tag) => tag.includes(topicLower)) ||
        articleText.includes(topicLower)
      ) {
        matchCount++;
      }
    }

    // Penalize if article matches muted topics
    let mutedPenalty = 0;
    for (const mutedTopic of profile.mutedTopics) {
      const mutedLower = mutedTopic.toLowerCase();
      if (
        articleTags.some((tag) => tag.includes(mutedLower)) ||
        articleText.includes(mutedLower)
      ) {
        mutedPenalty += 25;
      }
    }

    const baseScore = Math.min((matchCount / Math.max(profile.alertTopics.length, 1)) * 150, 100);
    return Math.max(baseScore - mutedPenalty, 0);
  }

  /**
   * Clear cached interest profiles
   */
  clearCache(): void {
    this.interestProfiles.clear();
  }

  /**
   * Get configuration
   */
  getConfig(): RelevanceScorerConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<RelevanceScorerConfig>): void {
    this.config = { ...this.config, ...config };
    // Clear cache when config changes
    this.clearCache();
  }
}

/**
 * Factory function to create RelevanceScorer
 */
export function createRelevanceScorer(
  config: Partial<RelevanceScorerConfig> = {},
  logger?: ServiceLogger
): RelevanceScorer {
  return new RelevanceScorer(config, logger);
}
