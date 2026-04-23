/**
 * Casper News Aggregation - Content Quality Assessment
 * 
 * Evaluates news article quality based on content length, source reputation,
 * writing quality indicators, media presence, and citation detection.
 * 
 * @module @casper/news/filtering/quality-assessment
 */

import {
  NewsArticle,
  ContentQuality,
} from '../types/index.js';
import { getLogger } from '../../bot/utils/logger';

/**
 * Detailed quality metrics for an article
 */
export interface QualityMetrics {
  /** Content length score (0-100) */
  contentLength: number;
  /** Source reputation score (0-100) */
  sourceReputation: number;
  /** Writing quality indicators (0-100) */
  writingQuality: number;
  /** Image/media presence score (0-100) */
  mediaPresence: number;
  /** Citation/reference detection score (0-100) */
  citations: number;
  /** Readability score (0-100) */
  readability: number;
  /** Overall quality score (0-100) */
  overall: number;
}

/**
 * Quality assessment result
 */
export interface QualityAssessment {
  /** The article being assessed */
  article: NewsArticle;
  /** Overall quality level */
  quality: ContentQuality;
  /** Detailed quality metrics */
  metrics: QualityMetrics;
  /** Assessment timestamp */
  assessedAt: Date;
}

/**
 * Weight configuration for quality assessment
 */
export interface QualityWeights {
  /** Weight for content length */
  contentLength: number;
  /** Weight for source reputation */
  sourceReputation: number;
  /** Weight for writing quality */
  writingQuality: number;
  /** Weight for media presence */
  mediaPresence: number;
  /** Weight for citations */
  citations: number;
  /** Weight for readability */
  readability: number;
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
 * Default quality weights
 */
export const DEFAULT_QUALITY_WEIGHTS: QualityWeights = {
  contentLength: 0.20,
  sourceReputation: 0.25,
  writingQuality: 0.20,
  mediaPresence: 0.10,
  citations: 0.15,
  readability: 0.10,
};

/**
 * Configuration for quality assessment
 */
export interface QualityAssessmentConfig {
  /** Weights for quality components */
  weights: QualityWeights;
  /** Minimum content length for high quality (characters) */
  minLengthHigh: number;
  /** Minimum content length for medium quality (characters) */
  minLengthMedium: number;
  /** Minimum word count for quality content */
  minWordCount: number;
  /** Maximum title length for quality (characters) */
  maxTitleLength: number;
  /** Minimum title length for quality (characters) */
  minTitleLength: number;
}

/**
 * Default quality assessment configuration
 */
export const DEFAULT_QUALITY_CONFIG: QualityAssessmentConfig = {
  weights: DEFAULT_QUALITY_WEIGHTS,
  minLengthHigh: 1000,
  minLengthMedium: 300,
  minWordCount: 50,
  maxTitleLength: 150,
  minTitleLength: 10,
};

/**
 * Content Quality Assessment Service
 * 
 * Evaluates news articles on multiple quality dimensions:
 * - Content length analysis
 * - Source reputation scoring
 * - Writing quality indicators
 * - Image/media presence
 * - Citation/reference detection
 * - Readability assessment
 */
export class QualityAssessmentService {
  private config: QualityAssessmentConfig;
  private logger: ServiceLogger;

  constructor(config: Partial<QualityAssessmentConfig> = {}, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_QUALITY_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Assess the quality of a single article
   * 
   * @param article - The article to assess
   * @returns Quality assessment with metrics and level
   */
  assessQuality(article: NewsArticle): QualityAssessment {
    const startTime = Date.now();

    this.logger.info('Assessing article quality', {
      articleId: article.id,
      title: article.title.substring(0, 50),
    });

    // Calculate individual metrics
    const contentLengthScore = this.assessContentLength(article);
    const sourceReputationScore = this.assessSourceReputation(article);
    const writingQualityScore = this.assessWritingQuality(article);
    const mediaPresenceScore = this.assessMediaPresence(article);
    const citationScore = this.assessCitations(article);
    const readabilityScore = this.assessReadability(article);

    // Calculate weighted overall score
    const weights = this.config.weights;
    const overallScore =
      contentLengthScore * weights.contentLength +
      sourceReputationScore * weights.sourceReputation +
      writingQualityScore * weights.writingQuality +
      mediaPresenceScore * weights.mediaPresence +
      citationScore * weights.citations +
      readabilityScore * weights.readability;

    // Determine quality level
    const quality = this.determineQualityLevel(overallScore, article);

    const duration = Date.now() - startTime;
    this.logger.info('Quality assessment completed', {
      articleId: article.id,
      quality,
      overallScore,
      duration,
    });

    return {
      article,
      quality,
      metrics: {
        contentLength: Math.round(contentLengthScore * 100) / 100,
        sourceReputation: Math.round(sourceReputationScore * 100) / 100,
        writingQuality: Math.round(writingQualityScore * 100) / 100,
        mediaPresence: Math.round(mediaPresenceScore * 100) / 100,
        citations: Math.round(citationScore * 100) / 100,
        readability: Math.round(readabilityScore * 100) / 100,
        overall: Math.round(overallScore * 100) / 100,
      },
      assessedAt: new Date(),
    };
  }

  /**
   * Assess quality of multiple articles
   * 
   * @param articles - Array of articles to assess
   * @returns Array of quality assessments
   */
  assessBatchQuality(articles: NewsArticle[]): QualityAssessment[] {
    return articles.map((article) => this.assessQuality(article));
  }

  /**
   * Filter articles by minimum quality level
   * 
   * @param articles - Array of articles to filter
   * @param minQuality - Minimum quality level required
   * @returns Filtered articles meeting the quality threshold
   */
  filterByQuality(articles: NewsArticle[], minQuality: ContentQuality): NewsArticle[] {
    const assessments = this.assessBatchQuality(articles);
    const qualityOrder = [ContentQuality.LOW, ContentQuality.MEDIUM, ContentQuality.HIGH, ContentQuality.PREMIUM];
    const minIndex = qualityOrder.indexOf(minQuality);

    return assessments
      .filter((a) => qualityOrder.indexOf(a.quality) >= minIndex)
      .map((a) => a.article);
  }

  /**
   * Assess content length quality
   */
  private assessContentLength(article: NewsArticle): number {
    const contentLength = article.content.length;

    if (contentLength >= this.config.minLengthHigh) {
      return 100;
    }

    if (contentLength >= this.config.minLengthMedium) {
      // Linear interpolation between medium and high
      const ratio = (contentLength - this.config.minLengthMedium) /
        (this.config.minLengthHigh - this.config.minLengthMedium);
      return 60 + ratio * 40;
    }

    if (contentLength >= this.config.minWordCount * 5) {
      // Linear interpolation between 0 and medium
      const ratio = contentLength / this.config.minLengthMedium;
      return ratio * 60;
    }

    return Math.max(contentLength / (this.config.minWordCount * 5) * 30, 10);
  }

  /**
   * Assess source reputation
   */
  private assessSourceReputation(article: NewsArticle): number {
    // Source credibility is already 0-1, convert to 0-100
    return article.source.credibility * 100;
  }

  /**
   * Assess writing quality indicators
   */
  private assessWritingQuality(article: NewsArticle): number {
    let score = 50; // Base score

    // Title quality
    const titleLength = article.title.length;
    if (titleLength >= this.config.minTitleLength && titleLength <= this.config.maxTitleLength) {
      score += 10;
    } else if (titleLength < this.config.minTitleLength) {
      score -= 15;
    } else {
      score -= 5;
    }

    // Description quality
    const hasDescription = article.description && article.description.length > 20;
    if (hasDescription) {
      score += 10;
    }

    // Author presence
    if (article.author && article.author.length > 0) {
      score += 10;
    }

    // Paragraph structure (estimate by sentence count)
    const sentences = article.content.split(/[.!?]+/).filter((s) => s.trim().length > 0);
    const sentenceCount = sentences.length;

    if (sentenceCount >= 5) {
      score += 10;
    }

    // Average sentence length (readability indicator)
    if (sentenceCount > 0) {
      const avgSentenceLength = article.content.length / sentenceCount;
      if (avgSentenceLength >= 15 && avgSentenceLength <= 100) {
        score += 10;
      } else if (avgSentenceLength < 15) {
        score -= 5;
      }
    }

    // Vocabulary diversity (unique words / total words)
    const words = article.content.toLowerCase().split(/\s+/).filter((w) => w.length > 0);
    if (words.length > 0) {
      const uniqueWords = new Set(words);
      const diversity = uniqueWords.size / words.length;
      if (diversity > 0.6) {
        score += 10;
      } else if (diversity < 0.3) {
        score -= 10;
      }
    }

    return Math.min(Math.max(score, 0), 100);
  }

  /**
   * Assess media presence
   */
  private assessMediaPresence(article: NewsArticle): number {
    let score = 0;

    // Image presence
    if (article.imageUrl && article.imageUrl.length > 0) {
      score += 60;
    }

    // Check for embedded media indicators in content
    const hasVideoIndicator = article.content.includes('<video') ||
      article.content.includes('youtube.com') ||
      article.content.includes('vimeo.com');
    if (hasVideoIndicator) {
      score += 20;
    }

    // Check for infographic or chart indicators
    const hasInfographicIndicator = article.content.toLowerCase().includes('infographic') ||
      article.content.toLowerCase().includes('chart') ||
      article.content.toLowerCase().includes('graph');
    if (hasInfographicIndicator) {
      score += 10;
    }

    // Check for multiple images in content (img tags)
    const imgMatches = article.content.match(/<img/gi);
    if (imgMatches && imgMatches.length > 1) {
      score += 10;
    }

    return Math.min(score, 100);
  }

  /**
   * Assess citation and reference presence
   */
  private assessCitations(article: NewsArticle): number {
    let score = 0;
    const content = article.content;

    // Check for URL citations
    const urlPattern = /https?:\/\/[^\s]+/g;
    const urls = content.match(urlPattern);
    if (urls && urls.length > 0) {
      score += Math.min(urls.length * 15, 40);
    }

    // Check for reference indicators
    const referenceIndicators = [
      'according to',
      'research shows',
      'study found',
      'experts say',
      'reported by',
      'citing',
      'source:',
      'reference',
      'bibliography',
      'footnote',
      '[1]',
      '[2]',
      '[3]',
      'doi:',
      'journal of',
    ];

    let referenceCount = 0;
    const contentLower = content.toLowerCase();
    for (const indicator of referenceIndicators) {
      if (contentLower.includes(indicator)) {
        referenceCount++;
      }
    }

    if (referenceCount > 0) {
      score += Math.min(referenceCount * 10, 40);
    }

    // Check for quoted sources
    const quotePattern = /"[^"]{20,}"/g;
    const quotes = content.match(quotePattern);
    if (quotes && quotes.length > 0) {
      score += Math.min(quotes.length * 5, 20);
    }

    return Math.min(score, 100);
  }

  /**
   * Assess readability
   */
  private assessReadability(article: NewsArticle): number {
    const content = article.content;
    const words = content.split(/\s+/).filter((w) => w.length > 0);
    const sentences = content.split(/[.!?]+/).filter((s) => s.trim().length > 0);

    if (words.length === 0 || sentences.length === 0) {
      return 0;
    }

    // Average words per sentence
    const avgWordsPerSentence = words.length / sentences.length;

    // Ideal range: 15-25 words per sentence
    let sentenceScore = 100;
    if (avgWordsPerSentence > 25) {
      sentenceScore = Math.max(100 - (avgWordsPerSentence - 25) * 5, 0);
    } else if (avgWordsPerSentence < 10) {
      sentenceScore = Math.max(avgWordsPerSentence * 10, 0);
    }

    // Average word length (complexity indicator)
    const avgWordLength = words.reduce((sum, w) => sum + w.length, 0) / words.length;

    // Ideal average word length: 4-6 characters
    let wordLengthScore = 100;
    if (avgWordLength > 6) {
      wordLengthScore = Math.max(100 - (avgWordLength - 6) * 15, 0);
    } else if (avgWordLength < 4) {
      wordLengthScore = avgWordLength * 25;
    }

    // Paragraph count and structure
    const paragraphs = content.split(/\n\n+/).filter((p) => p.trim().length > 0);
    let paragraphScore = 50;
    if (paragraphs.length >= 3) {
      paragraphScore = 80;
    }
    if (paragraphs.length >= 5) {
      paragraphScore = 100;
    }

    // Combined readability score
    const readabilityScore = (sentenceScore * 0.4 + wordLengthScore * 0.3 + paragraphScore * 0.3);

    return Math.min(Math.max(readabilityScore, 0), 100);
  }

  /**
   * Determine quality level from overall score
   */
  private determineQualityLevel(overallScore: number, article: NewsArticle): ContentQuality {
    // Premium: 80-100
    if (overallScore >= 80) {
      return ContentQuality.PREMIUM;
    }

    // High: 60-79
    if (overallScore >= 60) {
      return ContentQuality.HIGH;
    }

    // Medium: 40-59
    if (overallScore >= 40) {
      return ContentQuality.MEDIUM;
    }

    // Low: 0-39
    return ContentQuality.LOW;
  }

  /**
   * Get configuration
   */
  getConfig(): QualityAssessmentConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<QualityAssessmentConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

/**
 * Factory function to create QualityAssessmentService
 */
export function createQualityAssessmentService(
  config: Partial<QualityAssessmentConfig> = {},
  logger?: ServiceLogger
): QualityAssessmentService {
  return new QualityAssessmentService(config, logger);
}
