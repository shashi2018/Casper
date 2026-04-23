/**
 * Casper News Aggregation - Filtering Module
 * 
 * Main entry point for the news filtering system.
 * Re-exports all filtering components and provides a pipeline for chaining filters.
 * 
 * @module @casper/news/filtering
 * 
 * @example
 * ```typescript
 * import { 
 *   NewsFilterPipeline,
 *   createNewsFilterPipeline,
 *   NewsClassifier,
 *   RelevanceScorer,
 *   QualityAssessmentService,
 *   SpamFilter,
 * } from '@casper/news/filtering';
 * 
 * // Create individual filters
 * const classifier = new NewsClassifier();
 * const spamFilter = new SpamFilter();
 * const qualityAssessment = new QualityAssessmentService();
 * const relevanceScorer = new RelevanceScorer();
 * 
 * // Create pipeline
 * const pipeline = createNewsFilterPipeline({
 *   classifier,
 *   spamFilter,
 *   qualityAssessment,
 *   relevanceScorer,
 * });
 * 
 * // Process articles through pipeline
 * const result = await pipeline.process(articles, userPreferences);
 * ```
 */

// Classifier exports
export {
  NewsClassifier,
  createNewsClassifier,
  DEFAULT_CLASSIFIER_CONFIG,
} from './classifier.js';
export type {
  CategoryClassification,
  ArticleClassification,
  NewsClassifierConfig,
} from './classifier.js';

// Relevance Scorer exports
export {
  RelevanceScorer,
  createRelevanceScorer,
  DEFAULT_SCORER_CONFIG,
  DEFAULT_RELEVANCE_WEIGHTS,
} from './relevance-scorer.js';
export type {
  RelevanceScore,
  RelevanceBreakdown,
  RelevanceWeights,
  RelevanceScorerConfig,
} from './relevance-scorer.js';

// Quality Assessment exports
export {
  QualityAssessmentService,
  createQualityAssessmentService,
  DEFAULT_QUALITY_CONFIG,
  DEFAULT_QUALITY_WEIGHTS,
} from './quality-assessment.js';
export type {
  QualityMetrics,
  QualityAssessment,
  QualityWeights,
  QualityAssessmentConfig,
} from './quality-assessment.js';

// Spam Filter exports
export {
  SpamFilter,
  createSpamFilter,
  DEFAULT_SPAM_CONFIG,
  SpamType,
} from './spam-filter.js';
export type {
  SpamCheckResult,
  SpamReason,
  SpamFilterConfig,
} from './spam-filter.js';

import {
  NewsArticle,
  NewsCategory,
  UserNewsPreferences,
  ContentQuality,
  NewsFilters,
} from '../types/index.js';

import {
  NewsClassifier,
  ArticleClassification,
} from './classifier.js';

import {
  RelevanceScorer,
  RelevanceScore,
} from './relevance-scorer.js';

import {
  QualityAssessmentService,
  QualityAssessment,
} from './quality-assessment.js';

import {
  SpamFilter,
  SpamCheckResult,
} from './spam-filter.js';
import { getLogger } from '../../bot/utils/logger';

/**
 * Filter pipeline result
 */
export interface FilterPipelineResult {
  /** Articles that passed all filters */
  articles: NewsArticle[];
  /** Articles rejected by spam filter */
  spamRejected: SpamCheckResult[];
  /** Articles rejected by quality filter */
  qualityRejected: QualityAssessment[];
  /** Articles below relevance threshold */
  relevanceRejected: RelevanceScore[];
  /** Classification results for accepted articles */
  classifications: ArticleClassification[];
  /** Quality assessments for accepted articles */
  qualityAssessments: QualityAssessment[];
  /** Relevance scores for accepted articles */
  relevanceScores: RelevanceScore[];
  /** Processing timestamp */
  processedAt: Date;
  /** Processing duration in milliseconds */
  processingDurationMs: number;
}

/**
 * Filter pipeline configuration
 */
export interface FilterPipelineConfig {
  /** Enable spam filtering */
  enableSpamFilter: boolean;
  /** Enable quality assessment */
  enableQualityAssessment: boolean;
  /** Enable relevance scoring */
  enableRelevanceScoring: boolean;
  /** Enable content classification */
  enableClassification: boolean;
  /** Minimum quality level required */
  minQualityLevel: ContentQuality;
  /** Minimum relevance score required */
  minRelevanceScore: number;
  /** Maximum number of articles to return */
  maxArticles: number;
  /** Sort articles by relevance score */
  sortByRelevance: boolean;
}

/**
 * Default pipeline configuration
 */
export const DEFAULT_PIPELINE_CONFIG: FilterPipelineConfig = {
  enableSpamFilter: true,
  enableQualityAssessment: true,
  enableRelevanceScoring: true,
  enableClassification: true,
  minQualityLevel: ContentQuality.MEDIUM,
  minRelevanceScore: 30,
  maxArticles: 50,
  sortByRelevance: true,
};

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
 * News Filter Pipeline
 * 
 * Chains multiple filters together in a configurable pipeline:
 * 1. Spam Filter - Remove spam and low-quality content
 * 2. Quality Assessment - Filter by content quality
 * 3. Relevance Scoring - Score and filter by user preferences
 * 4. Content Classification - Classify articles into categories
 * 
 * Each filter is independently testable and can be enabled/disabled.
 * Filtering decisions are logged for audit purposes.
 */
export class NewsFilterPipeline {
  private config: FilterPipelineConfig;
  private logger: ServiceLogger;
  private classifier: NewsClassifier;
  private spamFilter: SpamFilter;
  private qualityAssessment: QualityAssessmentService;
  private relevanceScorer: RelevanceScorer;

  constructor(
    options: {
      classifier?: NewsClassifier;
      spamFilter?: SpamFilter;
      qualityAssessment?: QualityAssessmentService;
      relevanceScorer?: RelevanceScorer;
      config?: Partial<FilterPipelineConfig>;
      logger?: ServiceLogger;
    } = {}
  ) {
    this.config = { ...DEFAULT_PIPELINE_CONFIG, ...options.config };
    this.logger = options.logger || defaultLogger;
    this.classifier = options.classifier || new NewsClassifier();
    this.spamFilter = options.spamFilter || new SpamFilter();
    this.qualityAssessment = options.qualityAssessment || new QualityAssessmentService();
    this.relevanceScorer = options.relevanceScorer || new RelevanceScorer();
  }

  /**
   * Process articles through the filter pipeline
   * 
   * @param articles - Articles to process
   * @param userPreferences - User preferences for relevance scoring
   * @param userLocation - Optional user location for geographic relevance
   * @returns Filter pipeline result with accepted and rejected articles
   */
  process(
    articles: NewsArticle[],
    userPreferences: UserNewsPreferences,
    userLocation?: { country?: string; region?: string }
  ): FilterPipelineResult {
    const startTime = Date.now();

    this.logger.info('Starting filter pipeline', {
      articleCount: articles.length,
      userId: userPreferences.userId,
    });

    let currentArticles = [...articles];
    const spamRejected: SpamCheckResult[] = [];
    const qualityRejected: QualityAssessment[] = [];
    const relevanceRejected: RelevanceScore[] = [];
    const classifications: ArticleClassification[] = [];
    const qualityAssessments: QualityAssessment[] = [];
    const relevanceScores: RelevanceScore[] = [];

    // Step 1: Spam Filter
    if (this.config.enableSpamFilter) {
      this.logger.info('Running spam filter', { articleCount: currentArticles.length });
      const spamResult = this.spamFilter.filterSpam(currentArticles);
      currentArticles = spamResult.articles;
      spamRejected.push(...spamResult.spamResults);
      this.logger.info('Spam filter completed', {
        remaining: currentArticles.length,
        rejected: spamResult.spamResults.length,
      });
    }

    // Step 2: Quality Assessment
    if (this.config.enableQualityAssessment) {
      this.logger.info('Running quality assessment', { articleCount: currentArticles.length });
      const assessments = this.qualityAssessment.assessBatchQuality(currentArticles);
      
      const qualityOrder = [ContentQuality.LOW, ContentQuality.MEDIUM, ContentQuality.HIGH, ContentQuality.PREMIUM];
      const minIndex = qualityOrder.indexOf(this.config.minQualityLevel);

      const passed: NewsArticle[] = [];
      for (const assessment of assessments) {
        const articleIndex = qualityOrder.indexOf(assessment.quality);
        if (articleIndex >= minIndex) {
          passed.push(assessment.article);
          qualityAssessments.push(assessment);
        } else {
          qualityRejected.push(assessment);
        }
      }

      currentArticles = passed;
      this.logger.info('Quality assessment completed', {
        remaining: currentArticles.length,
        rejected: qualityRejected.length,
      });
    }

    // Step 3: Relevance Scoring
    if (this.config.enableRelevanceScoring) {
      this.logger.info('Running relevance scoring', { articleCount: currentArticles.length });
      const scores = this.relevanceScorer.scoreArticles(
        currentArticles,
        userPreferences,
        userLocation
      );

      const minScore = userPreferences.minRelevanceScore ?? this.config.minRelevanceScore;
      const passed: NewsArticle[] = [];

      for (const score of scores) {
        if (score.score >= minScore) {
          passed.push(score.article);
          relevanceScores.push(score);
        } else {
          relevanceRejected.push(score);
        }
      }

      currentArticles = passed;
      this.logger.info('Relevance scoring completed', {
        remaining: currentArticles.length,
        rejected: relevanceRejected.length,
      });
    }

    // Step 4: Content Classification
    if (this.config.enableClassification) {
      this.logger.info('Running content classification', { articleCount: currentArticles.length });
      const classificationResults = this.classifier.classifyBatch(currentArticles);
      classifications.push(...classificationResults);
      this.logger.info('Content classification completed', {
        classified: classificationResults.length,
      });
    }

    // Sort by relevance if enabled
    if (this.config.sortByRelevance && relevanceScores.length > 0) {
      const scoreMap = new Map<string, number>();
      for (const score of relevanceScores) {
        scoreMap.set(score.article.id, score.score);
      }

      currentArticles.sort((a, b) => {
        const scoreA = scoreMap.get(a.id) ?? 0;
        const scoreB = scoreMap.get(b.id) ?? 0;
        return scoreB - scoreA;
      });
    }

    // Limit to max articles
    if (currentArticles.length > this.config.maxArticles) {
      currentArticles = currentArticles.slice(0, this.config.maxArticles);
    }

    const duration = Date.now() - startTime;
    this.logger.info('Filter pipeline completed', {
      totalInput: articles.length,
      totalOutput: currentArticles.length,
      spamRejected: spamRejected.length,
      qualityRejected: qualityRejected.length,
      relevanceRejected: relevanceRejected.length,
      duration,
    });

    return {
      articles: currentArticles,
      spamRejected,
      qualityRejected,
      relevanceRejected,
      classifications,
      qualityAssessments,
      relevanceScores,
      processedAt: new Date(),
      processingDurationMs: duration,
    };
  }

  /**
   * Get configuration
   */
  getConfig(): FilterPipelineConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<FilterPipelineConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get the spam filter instance
   */
  getSpamFilter(): SpamFilter {
    return this.spamFilter;
  }

  /**
   * Get the quality assessment instance
   */
  getQualityAssessment(): QualityAssessmentService {
    return this.qualityAssessment;
  }

  /**
   * Get the relevance scorer instance
   */
  getRelevanceScorer(): RelevanceScorer {
    return this.relevanceScorer;
  }

  /**
   * Get the classifier instance
   */
  getClassifier(): NewsClassifier {
    return this.classifier;
  }
}

/**
 * Factory function to create NewsFilterPipeline
 */
export function createNewsFilterPipeline(
  options: {
    classifier?: NewsClassifier;
    spamFilter?: SpamFilter;
    qualityAssessment?: QualityAssessmentService;
    relevanceScorer?: RelevanceScorer;
    config?: Partial<FilterPipelineConfig>;
    logger?: ServiceLogger;
  } = {}
): NewsFilterPipeline {
  return new NewsFilterPipeline(options);
}
