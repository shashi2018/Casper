/**
 * Casper News Aggregation - NLP-based Content Classifier
 * 
 * Classifies news articles into categories using keyword matching and ML-based
 * techniques with multi-label support and confidence scoring.
 * 
 * @module @casper/news/filtering/classifier
 */

import {
  NewsArticle,
  NewsCategory,
} from '../types/index.js';

import {
  SummaryType,
  SummaryLength,
} from '../../ml/models/nlp/types.js';

import {
  ContentSummarizationService,
  createDefaultContentSummarizerConfig,
} from '../../ml/models/nlp/content-summarizer.js';
import { getLogger } from '../../bot/utils/logger';

/**
 * Classification result for a single category
 */
export interface CategoryClassification {
  /** The category */
  category: NewsCategory;
  /** Confidence score (0-1) */
  confidence: number;
  /** Keywords that matched */
  matchedKeywords: string[];
  /** Whether this was determined by keyword matching or ML */
  method: 'keyword' | 'ml' | 'hybrid';
}

/**
 * Full classification result for an article
 */
export interface ArticleClassification {
  /** The original article */
  article: NewsArticle;
  /** All category classifications with confidence */
  classifications: CategoryClassification[];
  /** Primary category (highest confidence) */
  primaryCategory: NewsCategory;
  /** Secondary categories (above threshold) */
  secondaryCategories: NewsCategory[];
  /** Processing timestamp */
  classifiedAt: Date;
}

/**
 * Text features extracted from an article
 */
interface TextFeatures {
  title: string;
  description: string;
  content: string;
  tags: string[];
  author: string;
  keyPoints: string[];
  fullText: string;
}

/**
 * Keyword score tracking
 */
interface KeywordScore {
  score: number;
  matchedKeywords: string[];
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
 * Keyword mappings for each news category
 */
const CATEGORY_KEYWORDS: Record<NewsCategory, string[]> = {
  [NewsCategory.POLITICS]: [
    'government', 'election', 'congress', 'senate', 'president', 'parliament',
    'legislation', 'policy', 'campaign', 'vote', 'democrat', 'republican',
    'bipartisan', 'lawmaker', 'minister', 'prime minister', 'diplomatic',
    'treaty', 'sanctions', 'political', 'governor', 'mayor', 'cabinet',
    'executive order', 'supreme court', 'judicial', 'constitutional',
    'impeachment', 'referendum', 'ballot', 'partisan', 'lobbyist',
  ],
  [NewsCategory.SCIENCE]: [
    'research', 'study', 'discovery', 'experiment', 'hypothesis', 'scientific',
    'laboratory', 'peer-reviewed', 'journal', 'nature', 'physics', 'chemistry',
    'biology', 'genetics', 'evolution', 'quantum', 'molecule', 'atom',
    'telescope', 'microscope', 'data analysis', 'methodology', 'findings',
    'breakthrough', 'innovation', 'academic', 'university', 'publication',
  ],
  [NewsCategory.TECHNOLOGY]: [
    'software', 'hardware', 'startup', 'tech', 'digital', 'computer',
    'internet', 'cybersecurity', 'cloud', 'app', 'application', 'platform',
    'programming', 'developer', 'coding', 'algorithm', 'database', 'server',
    'network', 'blockchain', 'cryptocurrency', 'semiconductor', 'chip',
    'processor', 'device', 'gadget', 'innovation', 'silicon', 'API',
    'machine learning', 'artificial intelligence', 'automation',
  ],
  [NewsCategory.AI]: [
    'artificial intelligence', 'AI', 'machine learning', 'deep learning',
    'neural network', 'natural language processing', 'NLP', 'computer vision',
    'GPT', 'LLM', 'large language model', 'generative AI', 'chatbot',
    'transformer', 'training data', 'model training', 'inference',
    'reinforcement learning', 'AGI', 'autonomous', 'robotics', 'algorithm',
    'prompt engineering', 'fine-tuning', 'embedding', 'token', 'LLaMA',
    'Claude', 'Gemini', 'OpenAI', 'Anthropic', 'Google DeepMind',
  ],
  [NewsCategory.SPACE]: [
    'NASA', 'space', 'rocket', 'satellite', 'orbit', 'Mars', 'Moon',
    'astronaut', 'cosmos', 'galaxy', 'star', 'planet', 'solar system',
    'telescope', 'Hubble', 'James Webb', 'SpaceX', 'launch', 'mission',
    'exploration', 'ISS', 'space station', 'asteroid', 'comet', 'black hole',
    'exoplanet', 'constellation', 'nebula', 'supernova', 'interstellar',
  ],
  [NewsCategory.BUSINESS]: [
    'market', 'stock', 'investment', 'economy', 'financial', 'revenue',
    'profit', 'loss', 'earnings', 'quarterly', 'GDP', 'inflation',
    'interest rate', 'Federal Reserve', 'Wall Street', 'trading', 'merger',
    'acquisition', 'IPO', 'startup', 'entrepreneur', 'CEO', 'corporate',
    'banking', 'finance', 'budget', 'tax', 'tariff', 'trade', 'supply chain',
    'employment', 'unemployment', 'recession', 'bull market', 'bear market',
  ],
  [NewsCategory.HEALTH]: [
    'health', 'medical', 'disease', 'treatment', 'hospital', 'doctor',
    'patient', 'clinical trial', 'FDA', 'vaccine', 'pandemic', 'epidemic',
    'virus', 'bacteria', 'infection', 'symptom', 'diagnosis', 'therapy',
    'surgery', 'pharmaceutical', 'drug', 'medication', 'wellness', 'nutrition',
    'mental health', 'depression', 'anxiety', 'fitness', 'exercise', 'diet',
    'obesity', 'diabetes', 'cancer', 'heart disease', 'stroke',
  ],
  [NewsCategory.ENTERTAINMENT]: [
    'movie', 'film', 'music', 'celebrity', 'actor', 'actress', 'director',
    'Hollywood', 'streaming', 'Netflix', 'Disney', 'award', 'Oscar', 'Grammy',
    'Emmy', 'concert', 'tour', 'album', 'song', 'TV show', 'series',
    'entertainment', 'theater', 'Broadway', 'comedy', 'drama', 'animation',
    'gaming', 'video game', 'esports', 'festival', 'premiere', 'box office',
  ],
  [NewsCategory.SPORTS]: [
    'sports', 'football', 'basketball', 'baseball', 'soccer', 'tennis',
    'golf', 'hockey', 'Olympics', 'athlete', 'team', 'championship', 'playoff',
    'tournament', 'league', 'NFL', 'NBA', 'MLB', 'NHL', 'FIFA', 'World Cup',
    'Super Bowl', 'MVP', 'coach', 'manager', 'stadium', 'score', 'win', 'loss',
    'draft', 'trade', 'free agent', 'record', 'medal', 'gold', 'silver',
  ],
  [NewsCategory.GENERAL]: [
    'news', 'report', 'update', 'announcement', 'story', 'event',
  ],
};

/**
 * Configuration for the news classifier
 */
export interface NewsClassifierConfig {
  /** Minimum confidence threshold for classification (0-1) */
  minConfidence: number;
  /** Maximum number of categories to assign */
  maxCategories: number;
  /** Weight for keyword matching (0-1) */
  keywordWeight: number;
  /** Weight for ML-based classification (0-1) */
  mlWeight: number;
  /** Enable multi-label classification */
  multiLabel: boolean;
  /** Secondary category confidence threshold */
  secondaryThreshold: number;
  /** Use NLP summarization for feature extraction */
  useNLPFeatures: boolean;
}

/**
 * Default classifier configuration
 */
export const DEFAULT_CLASSIFIER_CONFIG: NewsClassifierConfig = {
  minConfidence: 0.3,
  maxCategories: 3,
  keywordWeight: 0.6,
  mlWeight: 0.4,
  multiLabel: true,
  secondaryThreshold: 0.5,
  useNLPFeatures: true,
};

/**
 * NLP-based Content Classifier
 * 
 * Classifies news articles into categories using a hybrid approach
 * combining keyword matching with NLP-based feature extraction.
 */
export class NewsClassifier {
  private config: NewsClassifierConfig;
  private logger: ServiceLogger;
  private summarizer: ContentSummarizationService | null;

  constructor(config: Partial<NewsClassifierConfig> = {}, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CLASSIFIER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
    this.summarizer = null;

    if (this.config.useNLPFeatures) {
      try {
        const nlpConfig = createDefaultContentSummarizerConfig({
          contentSummarization: {
            enabled: true,
            defaultSummaryType: SummaryType.KEY_POINTS,
            defaultSummaryLength: SummaryLength.SHORT,
            maxContentLength: 10000,
            minContentLength: 50,
          },
        } as any);
        this.summarizer = new ContentSummarizationService(nlpConfig, this.logger);
      } catch (error) {
        this.logger.warn('Failed to initialize NLP summarizer, falling back to keyword-only', {
          error: error instanceof Error ? error.message : String(error),
        });
        this.summarizer = null;
        this.config.useNLPFeatures = false;
      }
    }
  }

  /**
   * Classify a single article
   * 
   * @param article - The news article to classify
   * @returns Classification result with confidence scores
   */
  classify(article: NewsArticle): ArticleClassification {
    const startTime = Date.now();

    this.logger.info('Classifying article', {
      articleId: article.id,
      title: article.title.substring(0, 50),
    });

    // Extract text features
    const textFeatures = this.extractTextFeatures(article);

    // Perform keyword-based classification
    const keywordScores = this.keywordClassification(textFeatures);

    // Perform ML-based classification if available
    const mlScores = this.mlClassification(textFeatures);

    // Combine scores
    const combinedScores = this.combineScores(keywordScores, mlScores);

    // Build classification results
    const classifications = this.buildClassifications(combinedScores);

    // Sort by confidence
    classifications.sort((a: CategoryClassification, b: CategoryClassification) => b.confidence - a.confidence);

    // Apply thresholds and limits
    const filteredClassifications = this.applyThresholds(classifications);

    // Determine primary and secondary categories
    const primaryCategory = filteredClassifications[0]?.category ?? article.category;
    const secondaryCategories = filteredClassifications
      .slice(1)
      .filter((c: CategoryClassification) => c.confidence >= this.config.secondaryThreshold)
      .map((c: CategoryClassification) => c.category);

    const duration = Date.now() - startTime;
    this.logger.info('Article classification completed', {
      articleId: article.id,
      primaryCategory,
      secondaryCategories,
      duration,
    });

    return {
      article,
      classifications: filteredClassifications,
      primaryCategory,
      secondaryCategories,
      classifiedAt: new Date(),
    };
  }

  /**
   * Classify multiple articles in batch
   * 
   * @param articles - Array of articles to classify
   * @returns Array of classification results
   */
  classifyBatch(articles: NewsArticle[]): ArticleClassification[] {
    return articles.map((article: NewsArticle) => this.classify(article));
  }

  /**
   * Extract text features from an article for classification
   */
  private extractTextFeatures(article: NewsArticle): TextFeatures {
    const title = article.title.toLowerCase();
    const description = article.description.toLowerCase();
    const content = article.content.toLowerCase();
    const tags = article.tags.map((t: string) => t.toLowerCase());
    const author = (article.author || '').toLowerCase();

    // Use NLP to extract key points if available
    let keyPoints: string[] = [];
    if (this.summarizer && content.length > 100) {
      try {
        const summary = this.summarizer.summarize(
          article.content,
          SummaryType.KEY_POINTS,
          SummaryLength.SHORT
        );
        keyPoints = summary.keyPoints.map((kp: string) => kp.toLowerCase());
      } catch (error) {
        this.logger.warn('Failed to extract key points via NLP', {
          articleId: article.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return {
      title,
      description,
      content,
      tags,
      author,
      keyPoints,
      fullText: `${title} ${description} ${content}`,
    };
  }

  /**
   * Perform keyword-based classification
   */
  private keywordClassification(features: TextFeatures): Map<NewsCategory, KeywordScore> {
    const scores = new Map<NewsCategory, KeywordScore>();

    // Initialize scores for all categories
    for (const category of Object.values(NewsCategory)) {
      scores.set(category, { score: 0, matchedKeywords: [] });
    }

    // Weight different text sections
    const sections = [
      { text: features.title, weight: 3.0 },
      { text: features.description, weight: 2.0 },
      { text: features.content, weight: 1.0 },
      { text: features.keyPoints.join(' '), weight: 2.5 },
    ];

    // Check each category's keywords against text sections
    for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
      const catScore = scores.get(category as NewsCategory)!;

      for (const keyword of keywords) {
        const keywordLower = keyword.toLowerCase();

        for (const section of sections) {
          if (section.text.includes(keywordLower)) {
            // Count occurrences
            const regex = new RegExp(keywordLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
            const matches = section.text.match(regex);
            const count = matches ? matches.length : 0;

            if (count > 0) {
              catScore.score += count * section.weight;
              if (!catScore.matchedKeywords.includes(keyword)) {
                catScore.matchedKeywords.push(keyword);
              }
            }
          }
        }
      }

      // Bonus for tag matches
      for (const tag of features.tags) {
        for (const keyword of keywords) {
          if (tag.includes(keyword.toLowerCase()) || keyword.toLowerCase().includes(tag)) {
            catScore.score += 5;
            if (!catScore.matchedKeywords.includes(keyword)) {
              catScore.matchedKeywords.push(keyword);
            }
          }
        }
      }
    }

    return scores;
  }

  /**
   * Perform ML-based classification (simulated using NLP features)
   * 
   * In production, this would call a trained ML model via Vertex AI.
   * Currently uses NLP-extracted features for enhanced classification.
   */
  private mlClassification(features: TextFeatures): Map<NewsCategory, number> {
    const scores = new Map<NewsCategory, number>();

    // Initialize scores
    for (const category of Object.values(NewsCategory)) {
      scores.set(category, 0);
    }

    if (!this.summarizer || features.keyPoints.length === 0) {
      return scores;
    }

    // Use key points for enhanced category detection
    for (const keyPoint of features.keyPoints) {
      for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
        let matchCount = 0;
        for (const keyword of keywords) {
          if (keyPoint.includes(keyword.toLowerCase())) {
            matchCount++;
          }
        }
        if (matchCount > 0) {
          const currentScore = scores.get(category as NewsCategory) || 0;
          scores.set(category as NewsCategory, currentScore + matchCount * 2);
        }
      }
    }

    return scores;
  }

  /**
   * Combine keyword and ML scores with configured weights
   */
  private combineScores(
    keywordScores: Map<NewsCategory, KeywordScore>,
    mlScores: Map<NewsCategory, number>
  ): Map<NewsCategory, { score: number; matchedKeywords: string[]; method: 'keyword' | 'ml' | 'hybrid' }> {
    const combined = new Map<
      NewsCategory,
      { score: number; matchedKeywords: string[]; method: 'keyword' | 'ml' | 'hybrid' }
    >();

    for (const category of Object.values(NewsCategory)) {
      const kw = keywordScores.get(category)!;
      const ml = mlScores.get(category) || 0;

      // Normalize scores to 0-1 range
      const maxKwScore = Math.max(...Array.from(keywordScores.values()).map((s: KeywordScore) => s.score), 1);
      const maxMlScore = Math.max(...Array.from(mlScores.values()).map((s: number) => s), 1);

      const normalizedKw = kw.score / maxKwScore;
      const normalizedMl = ml / maxMlScore;

      // Determine method
      let method: 'keyword' | 'ml' | 'hybrid';
      if (normalizedKw > 0 && normalizedMl > 0) {
        method = 'hybrid';
      } else if (normalizedKw > 0) {
        method = 'keyword';
      } else {
        method = 'ml';
      }

      // Weighted combination
      const combinedScore =
        normalizedKw * this.config.keywordWeight +
        normalizedMl * this.config.mlWeight;

      combined.set(category, {
        score: combinedScore,
        matchedKeywords: kw.matchedKeywords,
        method,
      });
    }

    return combined;
  }

  /**
   * Build classification results from combined scores
   */
  private buildClassifications(
    combinedScores: Map<
      NewsCategory,
      { score: number; matchedKeywords: string[]; method: 'keyword' | 'ml' | 'hybrid' }
    >
  ): CategoryClassification[] {
    const classifications: CategoryClassification[] = [];

    for (const [category, data] of combinedScores) {
      classifications.push({
        category,
        confidence: Math.min(Math.max(data.score, 0), 1), // Clamp to 0-1
        matchedKeywords: data.matchedKeywords.slice(0, 10), // Limit keywords
        method: data.method,
      });
    }

    return classifications;
  }

  /**
   * Apply confidence thresholds and category limits
   */
  private applyThresholds(classifications: CategoryClassification[]): CategoryClassification[] {
    // Filter by minimum confidence
    let filtered = classifications.filter((c: CategoryClassification) => c.confidence >= this.config.minConfidence);

    // Limit to max categories if multi-label is disabled or exceeded
    if (!this.config.multiLabel) {
      filtered = filtered.slice(0, 1);
    } else if (filtered.length > this.config.maxCategories) {
      filtered = filtered.slice(0, this.config.maxCategories);
    }

    return filtered;
  }

  /**
   * Get configuration
   */
  getConfig(): NewsClassifierConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<NewsClassifierConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

/**
 * Factory function to create NewsClassifier
 */
export function createNewsClassifier(
  config: Partial<NewsClassifierConfig> = {},
  logger?: ServiceLogger
): NewsClassifier {
  return new NewsClassifier(config, logger);
}
