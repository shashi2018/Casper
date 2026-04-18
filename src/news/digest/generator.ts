/**
 * News Digest Generator
 * Main digest generation engine that orchestrates feed-builder, summarizer, and formatter
 */

import {
  NewsArticle,
  NewsCategory,
  NewsDigest,
  DigestArticle,
  DigestType,
  DigestFormat,
  NewsPriority,
  TrendInsight,
  TrendDirection,
  SentimentLabel,
  UserNewsPreferences,
  DigestFrequency,
} from '../types';
import { FeedBuilder, FeedBuilderConfig, DigestLength, DigestTimeOfDay } from './feed-builder';
import { DigestSummarizer, ArticleSummary, DigestSummaryLength } from './summarizer';
import { DigestFormatter, OutputFormat, FormattedDigest } from './formatter';

/**
 * Digest generation configuration
 */
export interface DigestGeneratorConfig {
  feedBuilderConfig?: FeedBuilderConfig;
  cacheEnabled?: boolean;
  cacheTTL?: number; // milliseconds
}

/**
 * Digest configuration for generation
 */
export interface DigestGenerationConfig {
  type: DigestType;
  length: DigestLength;
  format: DigestFormat;
  categories?: NewsCategory[];
  userId?: string;
  timeOfDay?: 'morning' | 'evening' | 'custom';
}

/**
 * Digest section structure
 */
export interface DigestSection {
  id: string;
  title: string;
  category: NewsCategory;
  articles: DigestArticle[];
  order: number;
}

/**
 * Digest metadata
 */
export interface DigestMetadata {
  generationTime: Date;
  articleCount: number;
  categoriesCovered: NewsCategory[];
  sourceCount: number;
  averageRelevanceScore: number;
  digestType: DigestType;
  digestLength: DigestLength;
  incrementalUpdate: boolean;
  lastUpdated?: Date;
}

/**
 * Generation metrics tracking
 */
export interface GenerationMetrics {
  totalDigestsGenerated: number;
  averageGenerationTimeMs: number;
  cacheHits: number;
  cacheMisses: number;
  lastGenerationTime: Date | null;
}

/**
 * Digest generation result
 */
export interface DigestGenerationResult {
  digest: NewsDigest;
  metrics: GenerationMetrics;
  cached: boolean;
}

/**
 * Main digest generator class
 */
export class DigestGenerator {
  private feedBuilder: FeedBuilder;
  private summarizer: DigestSummarizer;
  private formatter: DigestFormatter;
  private cache: Map<string, { digest: NewsDigest; timestamp: number }> = new Map();
  private metrics: GenerationMetrics = {
    totalDigestsGenerated: 0,
    averageGenerationTimeMs: 0,
    cacheHits: 0,
    cacheMisses: 0,
    lastGenerationTime: null,
  };
  private cacheEnabled: boolean;
  private cacheTTL: number;

  constructor(config: DigestGeneratorConfig = {}) {
    this.feedBuilder = new FeedBuilder(config.feedBuilderConfig);
    this.summarizer = new DigestSummarizer({
      defaultLength: DigestSummaryLength.STANDARD,
      maxBatchSize: 50,
      enableKeyPoints: true,
      enableTopics: true,
      fallbackToDescription: true,
      nlpConfig: {
        defaultSummaryType: 0 as any,
        defaultSummaryLength: 1 as any,
        maxContentLength: 50000,
        minContentLength: 50
      }
    });
    this.formatter = new DigestFormatter();
    this.cacheEnabled = config.cacheEnabled ?? true;
    this.cacheTTL = config.cacheTTL ?? 30 * 60 * 1000; // 30 minutes default
  }

  /**
   * Generate a news digest based on configuration and articles
   */
  async generateDigest(
    articles: NewsArticle[],
    config: DigestGenerationConfig
  ): Promise<DigestGenerationResult> {
    const startTime = Date.now();
    const cacheKey = this.generateCacheKey(config);

    // Check cache first
    if (this.cacheEnabled) {
      const cached = this.getFromCache(cacheKey);
      if (cached) {
        this.metrics.cacheHits++;
        this.metrics.totalDigestsGenerated++;
        this.metrics.lastGenerationTime = new Date();
        this.updateAverageGenerationTime(Date.now() - startTime);

        return {
          digest: cached,
          metrics: { ...this.metrics },
          cached: true,
        };
      }
      this.metrics.cacheMisses++;
    }

    // Build user preferences for feed
    const userPrefs: UserNewsPreferences = {
      userId: config.userId ?? 'anonymous',
      preferredCategories: config.categories ?? Object.values(NewsCategory),
      preferredSources: [],
      excludedSources: [],
      preferredLanguages: ['en'],
      minRelevanceScore: 0.5,
      minQualityScore: 0.3,
      digestFrequency: config.type === DigestType.DAILY ? DigestFrequency.DAILY : DigestFrequency.WEEKLY,
      digestFormat: config.format,
      alertKeywords: [],
      alertTopics: [],
      mutedTopics: [],
      updatedAt: new Date(),
    };

    // Build personalized feed
    const feedResult = this.feedBuilder.buildFeed(
      articles,
      userPrefs,
      config.length,
      config.timeOfDay === 'morning' ? DigestTimeOfDay.MORNING : config.timeOfDay === 'evening' ? DigestTimeOfDay.EVENING : DigestTimeOfDay.CUSTOM
    );

    const feedArticles = feedResult.articles;

    // Generate sections based on digest type
    const sections = await this.generateSections(feedArticles, config);

    // Generate summaries for each article
    const summarizedArticles = await this.summarizeArticles(feedArticles);

    // Generate trends
    const trends = await this.generateTrends(feedArticles);

    // Create digest object
    const digest: NewsDigest = {
      id: `digest_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      userId: config.userId ?? 'anonymous',
      type: config.type,
      period: {
        start: new Date(Date.now() - 24 * 60 * 60 * 1000),
        end: new Date(),
      },
      articles: summarizedArticles,
      summary: this.generateOverallSummary(summarizedArticles),
      trends,
      generatedAt: new Date(),
      format: config.format,
    };

    // Cache the result
    if (this.cacheEnabled) {
      this.addToCache(cacheKey, digest);
    }

    // Update metrics
    const generationTime = Date.now() - startTime;
    this.metrics.totalDigestsGenerated++;
    this.metrics.lastGenerationTime = new Date();
    this.updateAverageGenerationTime(generationTime);

    return {
      digest,
      metrics: { ...this.metrics },
      cached: false,
    };
  }

  /**
   * Generate digest in specific format
   */
  async generateFormattedDigest(
    articles: NewsArticle[],
    config: DigestGenerationConfig
  ): Promise<string> {
    const { digest } = await this.generateDigest(articles, config);
    const formatted = this.formatter.format(digest, this.outputFormatFromDigestFormat(config.format));
    return formatted.content;
  }

  /**
   * Incremental digest update - add new articles without regenerating
   */
  async updateDigest(
    existingDigest: NewsDigest,
    newArticles: NewsArticle[],
    config: DigestGenerationConfig
  ): Promise<NewsDigest> {
    const startTime = Date.now();

    // Build user preferences for feed
    const userPrefs: UserNewsPreferences = {
      userId: config.userId ?? 'anonymous',
      preferredCategories: config.categories ?? Object.values(NewsCategory),
      preferredSources: [],
      excludedSources: [],
      preferredLanguages: ['en'],
      minRelevanceScore: 0.5,
      minQualityScore: 0.3,
      digestFrequency: DigestFrequency.DAILY,
      digestFormat: config.format,
      alertKeywords: [],
      alertTopics: [],
      mutedTopics: [],
      updatedAt: new Date(),
    };

    // Filter and score new articles
    const feedResult = this.feedBuilder.buildFeed(
      newArticles,
      userPrefs,
      DigestLength.SHORT
    );

    const articlesToAdd = feedResult.articles.slice(0, 5);

    // Summarize new articles
    const summarizedNewArticles = await this.summarizeArticles(articlesToAdd);

    // Add to existing articles
    const updatedArticles = [...existingDigest.articles, ...summarizedNewArticles];

    // Update sections with new articles
    const updatedSections = await this.updateSectionsWithNewArticles(
      existingDigest,
      summarizedNewArticles,
      config
    );

    // Update trends
    const updatedTrends = await this.generateTrends([...existingDigest.articles.map(a => a.article), ...articlesToAdd]);

    // Update metadata
    const updatedDigest: NewsDigest = {
      ...existingDigest,
      articles: updatedArticles,
      summary: this.generateOverallSummary(updatedArticles),
      trends: updatedTrends,
      generatedAt: new Date(),
    };

    // Update metrics
    const generationTime = Date.now() - startTime;
    this.metrics.totalDigestsGenerated++;
    this.metrics.lastGenerationTime = new Date();
    this.updateAverageGenerationTime(generationTime);

    return updatedDigest;
  }

  /**
   * Clear digest cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get generation metrics
   */
  getMetrics(): GenerationMetrics {
    return { ...this.metrics };
  }

  /**
   * Generate cache key based on config
   */
  private generateCacheKey(config: DigestGenerationConfig): string {
    return `${config.type}_${config.length}_${config.userId ?? 'anonymous'}_${JSON.stringify(config.categories ?? [])}`;
  }

  /**
   * Get digest from cache if valid
   */
  private getFromCache(key: string): NewsDigest | null {
    const cached = this.cache.get(key);
    if (!cached) return null;

    const age = Date.now() - cached.timestamp;
    if (age > this.cacheTTL) {
      this.cache.delete(key);
      return null;
    }

    return cached.digest;
  }

  /**
   * Add digest to cache
   */
  private addToCache(key: string, digest: NewsDigest): void {
    this.cache.set(key, {
      digest,
      timestamp: Date.now(),
    });
  }

  /**
   * Update average generation time
   */
  private updateAverageGenerationTime(time: number): void {
    const totalTime = this.metrics.averageGenerationTimeMs * (this.metrics.totalDigestsGenerated - 1) + time;
    this.metrics.averageGenerationTimeMs = totalTime / this.metrics.totalDigestsGenerated;
  }

  /**
   * Generate sections based on digest type and categories
   */
  private async generateSections(
    articles: NewsArticle[],
    config: DigestGenerationConfig
  ): Promise<DigestSection[]> {
    const sections: DigestSection[] = [];

    if (config.type === DigestType.DAILY || config.type === DigestType.WEEKLY) {
      // Category-based sections
      const categories = config.categories ?? Object.values(NewsCategory);

      for (const category of categories) {
        const categoryArticles = articles.filter((a) => a.category === category);
        if (categoryArticles.length > 0) {
          const maxArticles = this.getMaxArticlesForLength(config.length);
          const digestArticles = await this.summarizeArticles(categoryArticles.slice(0, maxArticles));
          sections.push({
            id: `section_${category.toLowerCase()}`,
            title: this.getCategoryTitle(category),
            category,
            articles: digestArticles,
            order: categories.indexOf(category),
          });
        }
      }
    } else if (config.type === DigestType.CUSTOM) {
      // Breaking news section - high priority articles only
      const breakingArticles = articles.filter(
        (a) => (a as any).priority === NewsPriority.URGENT || (a as any).priority === NewsPriority.HIGH
      );
      if (breakingArticles.length > 0) {
        const digestArticles = await this.summarizeArticles(breakingArticles.slice(0, 5));
        sections.push({
          id: 'section_breaking',
          title: 'Breaking News',
          category: NewsCategory.GENERAL,
          articles: digestArticles,
          order: 0,
        });
      }
    }

    // Add top stories section if not enough category sections
    const totalArticlesInSections = sections.reduce((sum, s) => sum + s.articles.length, 0);
    if (totalArticlesInSections < articles.length) {
      const sectionArticleIds = new Set(sections.flatMap((s) => s.articles.map((a) => a.article.id)));
      const remainingArticles = articles.filter((a) => !sectionArticleIds.has(a.id));
      if (remainingArticles.length > 0) {
        const digestArticles = await this.summarizeArticles(
          remainingArticles.slice(0, this.getMaxArticlesForLength(config.length))
        );
        sections.unshift({
          id: 'section_top_stories',
          title: 'Top Stories',
          category: NewsCategory.GENERAL,
          articles: digestArticles,
          order: -1,
        });
      }
    }

    return sections.sort((a, b) => a.order - b.order);
  }

  /**
   * Summarize articles using the summarizer
   */
  private summarizeArticles(articles: NewsArticle[]): DigestArticle[] {
    const summaries = this.summarizer.summarizeArticles(articles);
    return articles.map((article) => {
      const summary = summaries.get(article.id);
      return {
        article,
        summary: summary?.summary ?? article.description,
        reason: `Matched your interests (${article.category})`,
      };
    });
  }

  /**
   * Update sections with new articles from incremental update
   */
  private async updateSectionsWithNewArticles(
    existingDigest: NewsDigest,
    newArticles: DigestArticle[],
    config: DigestGenerationConfig
  ): Promise<DigestSection[]> {
    // For now, return empty sections - this would integrate with section management
    return [];
  }

  /**
   * Generate trend insights from articles
   */
  private async generateTrends(articles: NewsArticle[]): Promise<TrendInsight[]> {
    const trends: TrendInsight[] = [];
    
    // Group articles by category
    const categoryGroups = new Map<NewsCategory, NewsArticle[]>();
    for (const article of articles) {
      const existing = categoryGroups.get(article.category) ?? [];
      categoryGroups.set(article.category, [...existing, article]);
    }

    for (const [category, categoryArticles] of categoryGroups.entries()) {
      if (categoryArticles.length >= 3) {
        // Calculate sentiment distribution
        const sentimentDist: Record<SentimentLabel, number> = {
          [SentimentLabel.POSITIVE]: 0,
          [SentimentLabel.NEGATIVE]: 0,
          [SentimentLabel.NEUTRAL]: 0,
          [SentimentLabel.MIXED]: 0,
        };
        
        for (const article of categoryArticles) {
          if (article.sentiment) {
            sentimentDist[article.sentiment.label] = (sentimentDist[article.sentiment.label] ?? 0) + 1;
          }
        }

        const dominantSentiment = Object.entries(sentimentDist).reduce((a, b) => 
          (b[1] > a[1] ? b : a)
        )[0] as SentimentLabel;

        trends.push({
          topic: this.getCategoryTitle(category),
          trend: categoryArticles.length > 5 ? TrendDirection.RISING : TrendDirection.STABLE,
          score: Math.min(categoryArticles.length / 10, 1),
          articleCount: categoryArticles.length,
          sentiment: {
            score: 0,
            magnitude: 0,
            label: dominantSentiment,
          },
          description: `${categoryArticles.length} articles about ${this.getCategoryTitle(category).toLowerCase()} in the past period`,
        });
      }
    }

    return trends.sort((a, b) => b.score - a.score).slice(0, 5);
  }

  /**
   * Generate overall summary for digest
   */
  private generateOverallSummary(articles: DigestArticle[]): string {
    const categories = new Set(articles.map((a) => a.article.category));
    return `Your ${articles.length}-article digest covering ${categories.size} categories: ${Array.from(categories)
      .slice(0, 3)
      .map((c) => this.getCategoryTitle(c))
      .join(', ')}.`;
  }

  /**
   * Get category display title
   */
  private getCategoryTitle(category: NewsCategory): string {
    const titles: Record<NewsCategory, string> = {
      [NewsCategory.POLITICS]: 'Politics',
      [NewsCategory.SCIENCE]: 'Science',
      [NewsCategory.TECHNOLOGY]: 'Technology',
      [NewsCategory.AI]: 'Artificial Intelligence',
      [NewsCategory.SPACE]: 'Space',
      [NewsCategory.BUSINESS]: 'Business',
      [NewsCategory.HEALTH]: 'Health',
      [NewsCategory.ENTERTAINMENT]: 'Entertainment',
      [NewsCategory.SPORTS]: 'Sports',
      [NewsCategory.GENERAL]: 'General',
    };
    return titles[category] ?? 'General';
  }

  /**
   * Get max articles based on digest length
   */
  private getMaxArticlesForLength(length: DigestLength): number {
    switch (length) {
      case DigestLength.SHORT:
        return 5;
      case DigestLength.MEDIUM:
        return 15;
      case DigestLength.LONG:
        return 30;
      default:
        return 15;
    }
  }

  /**
   * Convert digest format to output format
   */
  private outputFormatFromDigestFormat(format: DigestFormat): OutputFormat {
    switch (format) {
      case DigestFormat.BRIEF:
        return OutputFormat.BRIEF;
      case DigestFormat.DETAILED:
        return OutputFormat.DETAILED;
      case DigestFormat.AUDIO_READY:
        return OutputFormat.AUDIO_READY;
      default:
        return OutputFormat.DETAILED;
    }
  }
}

/**
 * Factory function to create a configured digest generator
 */
export function createDigestGenerator(config?: DigestGeneratorConfig): DigestGenerator {
  return new DigestGenerator(config);
}

/**
 * Convenience function for quick digest generation
 */
export async function generateQuickDigest(
  articles: NewsArticle[],
  config: DigestGenerationConfig
): Promise<NewsDigest> {
  const generator = new DigestGenerator();
  const result = await generator.generateDigest(articles, config);
  return result.digest;
}
