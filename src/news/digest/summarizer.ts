/**
 * News Digest Summarizer - NLP-based content summarization
 * 
 * Provides article-level summarization, key point extraction,
 * and multi-article topic summarization for trend sections.
 * 
 * @module @casper/news/digest/summarizer
 */

import { NewsArticle, NewsCategory } from '../types';
import {
  ContentSummarizationService,
  createContentSummarizationService,
  ContentSummarizerConfig
} from '../../ml/models/nlp/content-summarizer';
import {
  SummaryType,
  SummaryLength,
  SummarizationResult
} from '../../ml/models/nlp/types';
import { getLogger } from '../../bot/utils/logger';

/**
 * Summary length configuration for digest
 */
export enum DigestSummaryLength {
  BRIEF = 'brief',      // ~50 words
  STANDARD = 'standard', // ~150 words
  DETAILED = 'detailed'  // ~300 words
}

/**
 * Article summary result
 */
export interface ArticleSummary {
  articleId: string;
  summary: string;
  keyPoints: string[];
  wordCount: number;
  topics: string[];
  generatedAt: Date;
}

/**
 * Multi-article topic summary
 */
export interface TopicSummary {
  topic: string;
  category: NewsCategory;
  summary: string;
  articleCount: number;
  articleIds: string[];
  keyThemes: string[];
  sentimentTrend: 'positive' | 'negative' | 'neutral' | 'mixed';
  generatedAt: Date;
}

/**
 * Summarizer configuration
 */
export interface DigestSummarizerConfig {
  /** Default summary length */
  defaultLength: DigestSummaryLength;
  /** Maximum articles to summarize in batch */
  maxBatchSize: number;
  /** Enable key point extraction */
  enableKeyPoints: boolean;
  /** Enable topic extraction */
  enableTopics: boolean;
  /** Fallback to article description if summarization fails */
  fallbackToDescription: boolean;
  /** NLP summarizer config */
  nlpConfig: ContentSummarizerConfig;
}

/**
 * Default summarizer configuration
 */
export const DEFAULT_SUMMARIZER_CONFIG: DigestSummarizerConfig = {
  defaultLength: DigestSummaryLength.STANDARD,
  maxBatchSize: 50,
  enableKeyPoints: true,
  enableTopics: true,
  fallbackToDescription: true,
  nlpConfig: {
    defaultSummaryType: SummaryType.ABSTRACTIVE,
    defaultSummaryLength: SummaryLength.MEDIUM,
    maxContentLength: 50000,
    minContentLength: 50
  }
};

/**
 * Word count targets for summary lengths
 */
const SUMMARY_WORD_TARGETS: Record<DigestSummaryLength, number> = {
  [DigestSummaryLength.BRIEF]: 50,
  [DigestSummaryLength.STANDARD]: 150,
  [DigestSummaryLength.DETAILED]: 300
};

/**
 * Map digest summary length to NLP summary length
 */
function mapToNlpLength(length: DigestSummaryLength): SummaryLength {
  switch (length) {
    case DigestSummaryLength.BRIEF:
      return SummaryLength.SHORT;
    case DigestSummaryLength.DETAILED:
      return SummaryLength.LONG;
    default:
      return SummaryLength.MEDIUM;
  }
}

/**
 * Truncate summary to target word count
 */
function truncateToWordCount(text: string, targetWords: number): string {
  const words = text.split(/\s+/);
  if (words.length <= targetWords) {
    return text;
  }
  return words.slice(0, targetWords).join(' ') + '...';
}

/**
 * Count words in text
 */
function countWords(text: string): number {
  return text.split(/\s+/).filter(w => w.length > 0).length;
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
 * Digest Summarization Service
 * 
 * Provides article-level and multi-article summarization capabilities
 * for news digest generation.
 */
export class DigestSummarizer {
  private config: DigestSummarizerConfig;
  private nlpService: ContentSummarizationService;
  private logger: ServiceLogger;
  private summaryCache: Map<string, ArticleSummary>;

  constructor(config: DigestSummarizerConfig, logger?: ServiceLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
    this.summaryCache = new Map();
    this.nlpService = createContentSummarizationService(config.nlpConfig, this.logger);
  }

  /**
   * Summarize a single article
   * 
   * @param article - Article to summarize
   * @param length - Summary length (optional, uses config default)
   * @returns Article summary result
   */
  summarizeArticle(
    article: NewsArticle,
    length?: DigestSummaryLength
  ): ArticleSummary {
    const summaryLength = length || this.config.defaultLength;
    const cacheKey = `${article.id}:${summaryLength}`;

    // Check cache first
    if (this.summaryCache.has(cacheKey)) {
      this.logger.info('Using cached summary', { articleId: article.id });
      return this.summaryCache.get(cacheKey)!;
    }

    try {
      const content = this.extractArticleContent(article);
      const nlpLength = mapToNlpLength(summaryLength);
      const wordTarget = SUMMARY_WORD_TARGETS[summaryLength];

      const result = this.nlpService.summarize(content, SummaryType.ABSTRACTIVE, nlpLength);

      // Truncate to target word count if needed
      let summary = result.summary;
      if (countWords(summary) > wordTarget + 10) {
        summary = truncateToWordCount(summary, wordTarget);
      }

      const articleSummary: ArticleSummary = {
        articleId: article.id,
        summary,
        keyPoints: this.config.enableKeyPoints
          ? result.keyPoints.slice(0, 5)
          : [],
        wordCount: countWords(summary),
        topics: this.config.enableTopics
          ? result.topics.slice(0, 5)
          : [],
        generatedAt: new Date()
      };

      // Cache the result
      this.summaryCache.set(cacheKey, articleSummary);

      this.logger.info('Article summarized successfully', {
        articleId: article.id,
        wordCount: articleSummary.wordCount,
        summaryLength
      });

      return articleSummary;
    } catch (error) {
      this.logger.error('Failed to summarize article', {
        articleId: article.id,
        error: error instanceof Error ? error.message : String(error)
      });

      // Fallback to article description
      if (this.config.fallbackToDescription) {
        return this.createFallbackSummary(article, summaryLength);
      }

      throw error;
    }
  }

  /**
   * Summarize multiple articles in batch
   * 
   * @param articles - Articles to summarize
   * @param length - Summary length (optional)
   * @returns Map of article ID to summary
   */
  summarizeArticles(
    articles: NewsArticle[],
    length?: DigestSummaryLength
  ): Map<string, ArticleSummary> {
    const results = new Map<string, ArticleSummary>();
    const batchSize = Math.min(articles.length, this.config.maxBatchSize);

    this.logger.info('Starting batch summarization', {
      totalArticles: articles.length,
      batchSize
    });

    for (let i = 0; i < batchSize; i++) {
      const article = articles[i];
      const summary = this.summarizeArticle(article, length);
      results.set(article.id, summary);
    }

    return results;
  }

  /**
   * Extract key points from a single article
   * 
   * @param article - Article to extract key points from
   * @returns Array of key points
   */
  extractKeyPoints(article: NewsArticle): string[] {
    try {
      const content = this.extractArticleContent(article);
      const result = this.nlpService.summarize(content, SummaryType.KEY_POINTS, SummaryLength.SHORT);
      return result.keyPoints.slice(0, 5);
    } catch (error) {
      this.logger.error('Failed to extract key points', {
        articleId: article.id,
        error: error instanceof Error ? error.message : String(error)
      });
      return [];
    }
  }

  /**
   * Generate topic summary from multiple articles
   * 
   * @param articles - Articles to analyze for topic summary
   * @param topicName - Name of the topic
   * @param category - Category of the topic
   * @returns Topic summary result
   */
  summarizeTopic(
    articles: NewsArticle[],
    topicName: string,
    category: NewsCategory
  ): TopicSummary {
    const startTime = Date.now();

    this.logger.info('Generating topic summary', {
      topic: topicName,
      articleCount: articles.length,
      category
    });

    // Combine content from all articles
    const combinedContent = articles
      .map(a => `${a.title}. ${a.content || a.description}`)
      .join('\n\n');

    try {
      const result = this.nlpService.summarize(
        combinedContent,
        SummaryType.ABSTRACTIVE,
        SummaryLength.MEDIUM
      );

      // Analyze sentiment trend across articles
      const sentimentTrend = this.analyzeSentimentTrend(articles);

      // Extract key themes from topics
      const keyThemes = this.extractKeyThemes(articles);

      const topicSummary: TopicSummary = {
        topic: topicName,
        category,
        summary: result.summary,
        articleCount: articles.length,
        articleIds: articles.map(a => a.id),
        keyThemes,
        sentimentTrend,
        generatedAt: new Date()
      };

      const duration = Date.now() - startTime;
      this.logger.info('Topic summary generated', {
        topic: topicName,
        duration,
        articleCount: articles.length
      });

      return topicSummary;
    } catch (error) {
      this.logger.error('Failed to generate topic summary', {
        topic: topicName,
        error: error instanceof Error ? error.message : String(error)
      });

      // Fallback: create a simple topic summary
      return {
        topic: topicName,
        category,
        summary: `${articles.length} articles about ${topicName} in ${category}.`,
        articleCount: articles.length,
        articleIds: articles.map(a => a.id),
        keyThemes: articles.flatMap(a => a.tags).slice(0, 5),
        sentimentTrend: 'neutral',
        generatedAt: new Date()
      };
    }
  }

  /**
   * Clear the summary cache
   */
  clearCache(): void {
    this.summaryCache.clear();
    this.logger.info('Summary cache cleared');
  }

  /**
   * Get cache size
   */
  getCacheSize(): number {
    return this.summaryCache.size;
  }

  /**
   * Get configuration
   */
  getConfig(): DigestSummarizerConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<DigestSummarizerConfig>): void {
    this.config = { ...this.config, ...config };
    this.nlpService.updateConfig(config.nlpConfig || this.config.nlpConfig);
  }

  /**
   * Extract content from article for summarization
   */
  private extractArticleContent(article: NewsArticle): string {
    // Prefer full content, fall back to description
    if (article.content && article.content.length > 100) {
      return `${article.title}\n\n${article.content}`;
    }
    return `${article.title}\n\n${article.description}`;
  }

  /**
   * Create fallback summary from article description
   */
  private createFallbackSummary(
    article: NewsArticle,
    length: DigestSummaryLength
  ): ArticleSummary {
    const wordTarget = SUMMARY_WORD_TARGETS[length];
    const text = article.description || article.title;
    const summary = truncateToWordCount(text, wordTarget);

    const fallbackSummary: ArticleSummary = {
      articleId: article.id,
      summary,
      keyPoints: [],
      wordCount: countWords(summary),
      topics: article.tags.slice(0, 3),
      generatedAt: new Date()
    };

    this.logger.info('Created fallback summary', {
      articleId: article.id,
      wordCount: fallbackSummary.wordCount
    });

    return fallbackSummary;
  }

  /**
   * Analyze sentiment trend across articles
   */
  private analyzeSentimentTrend(articles: NewsArticle[]): TopicSummary['sentimentTrend'] {
    const sentiments = articles
      .map(a => a.sentiment)
      .filter(s => s !== undefined);

    if (sentiments.length === 0) {
      return 'neutral';
    }

    const avgScore = sentiments.reduce((sum, s) => sum + s.score, 0) / sentiments.length;

    // Check for mixed sentiment
    const hasPositive = sentiments.some(s => s.score > 0.3);
    const hasNegative = sentiments.some(s => s.score < -0.3);

    if (hasPositive && hasNegative) {
      return 'mixed';
    }

    if (avgScore > 0.2) {
      return 'positive';
    } else if (avgScore < -0.2) {
      return 'negative';
    }

    return 'neutral';
  }

  /**
   * Extract key themes from articles
   */
  private extractKeyThemes(articles: NewsArticle[]): string[] {
    const tagFrequency = new Map<string, number>();

    for (const article of articles) {
      for (const tag of article.tags) {
        tagFrequency.set(tag, (tagFrequency.get(tag) || 0) + 1);
      }
    }

    return Array.from(tagFrequency.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([tag]) => tag);
  }
}

/**
 * Factory function to create DigestSummarizer
 */
export function createDigestSummarizer(
  config: Partial<DigestSummarizerConfig> = {},
  logger?: ServiceLogger
): DigestSummarizer {
  const mergedConfig: DigestSummarizerConfig = {
    ...DEFAULT_SUMMARIZER_CONFIG,
    ...config,
    nlpConfig: {
      ...DEFAULT_SUMMARIZER_CONFIG.nlpConfig,
      ...(config.nlpConfig || {})
    }
  };

  return new DigestSummarizer(mergedConfig, logger);
}
