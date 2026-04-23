/**
 * Casper NLP Pipeline - Content Summarization
 * 
 * Content summarization for news articles, documents, and long-form content
 * with extractive and abstractive summarization, configurable lengths,
 * and key point extraction.
 * 
 * @module @casper/ml/models/nlp/content-summarizer
 */

import {
  SummarizationResult,
  SummaryType,
  SummaryLength,
  NLPModelConfig
} from './types';
import { getLogger } from '../../../bot/utils/logger';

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
 * Content summarizer configuration
 */
export interface ContentSummarizerConfig {
  /** Default summary type */
  defaultSummaryType: SummaryType;
  /** Default summary length */
  defaultSummaryLength: SummaryLength;
  /** Maximum content length to summarize */
  maxContentLength: number;
  /** Minimum content length for summarization */
  minContentLength: number;
}

/**
 * Sentence scoring result
 */
interface SentenceScore {
  sentence: string;
  score: number;
  position: number;
}

/**
 * Content Summarization Service
 * 
 * Provides extractive and abstractive summarization capabilities
 * for news articles, documents, and long-form content.
 */
export class ContentSummarizationService {
  private config: ContentSummarizerConfig;
  private logger: ServiceLogger;

  constructor(config: ContentSummarizerConfig, logger?: ServiceLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
  }

  /**
   * Summarize content
   * 
   * @param content - Content to summarize
   * @param summaryType - Type of summary to generate
   * @param summaryLength - Length of summary
   * @returns Summarization result
   */
  summarize(
    content: string,
    summaryType?: SummaryType,
    summaryLength?: SummaryLength
  ): SummarizationResult {
    const startTime = Date.now();
    const type = summaryType || this.config.defaultSummaryType;
    const length = summaryLength || this.config.defaultSummaryLength;

    this.logger.info('Starting content summarization', {
      contentLength: content.length,
      summaryType: type,
      summaryLength: length
    });

    // Validate content length
    if (content.length < this.config.minContentLength) {
      this.logger.warn('Content too short for summarization', {
        contentLength: content.length,
        minLength: this.config.minContentLength
      });
      return {
        summaryType: type,
        summary: content,
        keyPoints: [content],
        originalLength: content.length,
        summaryLength: content.length,
        compressionRatio: 1,
        topics: [],
        processedAt: new Date()
      };
    }

    if (content.length > this.config.maxContentLength) {
      this.logger.warn('Content exceeds maximum length, truncating', {
        contentLength: content.length,
        maxLength: this.config.maxContentLength
      });
      content = content.substring(0, this.config.maxContentLength);
    }

    // Generate summary based on type
    let result: SummarizationResult;
    switch (type) {
      case SummaryType.EXTRACTIVE:
        result = this.generateExtractiveSummary(content, length);
        break;
      case SummaryType.ABSTRACTIVE:
        result = this.generateAbstractiveSummary(content, length);
        break;
      case SummaryType.KEY_POINTS:
        result = this.extractKeyPoints(content, length);
        break;
      case SummaryType.BULLET_POINTS:
        result = this.generateBulletPoints(content, length);
        break;
      default:
        result = this.generateExtractiveSummary(content, length);
    }

    const duration = Date.now() - startTime;
    this.logger.info('Content summarization completed', {
      duration,
      compressionRatio: result.compressionRatio,
      keyPointsCount: result.keyPoints.length
    });

    return result;
  }

  /**
   * Generate extractive summary by selecting important sentences
   */
  private generateExtractiveSummary(content: string, length: SummaryLength): SummarizationResult {
    const sentences = this.splitIntoSentences(content);
    const wordFreq = this.calculateWordFrequency(sentences);
    const sentenceScores = this.scoreSentences(sentences, wordFreq);
    const sentenceCount = this.getSentenceCountForLength(length, sentences.length);
    
    // Select top sentences
    const topSentences = sentenceScores
      .sort((a, b) => b.score - a.score)
      .slice(0, sentenceCount)
      .sort((a, b) => a.position - b.position) // Restore original order
      .map(s => s.sentence);

    const summary = topSentences.join(' ');
    const keyPoints = this.extractKeyPointsFromSentences(topSentences);
    const topics = this.extractTopics(sentences, wordFreq);

    return {
      summaryType: SummaryType.EXTRACTIVE,
      summary,
      keyPoints,
      originalLength: content.length,
      summaryLength: summary.length,
      compressionRatio: content.length > 0 ? summary.length / content.length : 1,
      topics,
      processedAt: new Date()
    };
  }

  /**
   * Generate abstractive summary (simulated with extractive + paraphrasing)
   */
  private generateAbstractiveSummary(content: string, length: SummaryLength): SummarizationResult {
    // For now, use extractive summary with some text transformation
    // In production, this would call a Vertex AI model for true abstractive summarization
    const extractiveResult = this.generateExtractiveSummary(content, length);
    
    // Simulate abstractive transformation
    const summary = this.simulateAbstractiveTransformation(extractiveResult.summary);

    return {
      summaryType: SummaryType.ABSTRACTIVE,
      summary,
      keyPoints: extractiveResult.keyPoints,
      originalLength: content.length,
      summaryLength: summary.length,
      compressionRatio: content.length > 0 ? summary.length / content.length : 1,
      topics: extractiveResult.topics,
      processedAt: new Date()
    };
  }

  /**
   * Extract key points from content
   */
  private extractKeyPoints(content: string, length: SummaryLength): SummarizationResult {
    const sentences = this.splitIntoSentences(content);
    const wordFreq = this.calculateWordFrequency(sentences);
    const sentenceScores = this.scoreSentences(sentences, wordFreq);
    const pointCount = this.getPointCountForLength(length);
    
    const keyPoints = sentenceScores
      .sort((a, b) => b.score - a.score)
      .slice(0, pointCount)
      .map(s => s.sentence);

    const summary = keyPoints.join('. ');
    const topics = this.extractTopics(sentences, wordFreq);

    return {
      summaryType: SummaryType.KEY_POINTS,
      summary,
      keyPoints,
      originalLength: content.length,
      summaryLength: summary.length,
      compressionRatio: content.length > 0 ? summary.length / content.length : 1,
      topics,
      processedAt: new Date()
    };
  }

  /**
   * Generate bullet point summary
   */
  private generateBulletPoints(content: string, length: SummaryLength): SummarizationResult {
    const keyPointsResult = this.extractKeyPoints(content, length);
    const summary = keyPointsResult.keyPoints.map(p => `• ${p}`).join('\n');

    return {
      summaryType: SummaryType.BULLET_POINTS,
      summary,
      keyPoints: keyPointsResult.keyPoints,
      originalLength: content.length,
      summaryLength: summary.length,
      compressionRatio: content.length > 0 ? summary.length / content.length : 1,
      topics: keyPointsResult.topics,
      processedAt: new Date()
    };
  }

  /**
   * Split content into sentences
   */
  private splitIntoSentences(content: string): string[] {
    return content
      .split(/(?<=[.!?])\s+/)
      .map(s => s.trim())
      .filter(s => s.length > 0);
  }

  /**
   * Calculate word frequency across sentences
   */
  private calculateWordFrequency(sentences: string[]): Map<string, number> {
    const stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
      'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
      'could', 'should', 'may', 'might', 'must', 'shall', 'can', 'need',
      'dare', 'ought', 'used', 'it', 'its', 'this', 'that', 'these', 'those',
      'i', 'you', 'he', 'she', 'we', 'they', 'what', 'which', 'who', 'whom',
      'whose', 'where', 'when', 'why', 'how', 'all', 'each', 'every', 'both',
      'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not',
      'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just', 'don',
      'now', 'about', 'as', 'into', 'through', 'during', 'before', 'after',
      'above', 'below', 'between', 'under', 'again', 'further', 'then', 'once'
    ]);

    const freq = new Map<string, number>();
    
    for (const sentence of sentences) {
      const words = sentence.toLowerCase().split(/\W+/);
      for (const word of words) {
        if (word.length > 2 && !stopWords.has(word)) {
          freq.set(word, (freq.get(word) || 0) + 1);
        }
      }
    }

    return freq;
  }

  /**
   * Score sentences based on word frequency and position
   */
  private scoreSentences(sentences: string[], wordFreq: Map<string, number>): SentenceScore[] {
    const maxFreq = Math.max(...wordFreq.values(), 1);
    
    return sentences.map((sentence, index) => {
      const words = sentence.toLowerCase().split(/\W+/);
      let score = 0;
      
      for (const word of words) {
        const freq = wordFreq.get(word) || 0;
        score += freq / maxFreq;
      }
      
      // Normalize by sentence length
      score = words.length > 0 ? score / words.length : 0;
      
      // Position bonus (first and last sentences are often important)
      const positionBonus = this.getPositionBonus(index, sentences.length);
      
      return {
        sentence,
        score: score * (1 + positionBonus),
        position: index
      };
    });
  }

  /**
   * Get position bonus for sentence importance
   */
  private getPositionBonus(index: number, total: number): number {
    if (index === 0) return 0.3; // First sentence bonus
    if (index === 1) return 0.15; // Second sentence bonus
    if (index === total - 1) return 0.2; // Last sentence bonus
    if (index === total - 2) return 0.1; // Second to last bonus
    return 0;
  }

  /**
   * Extract key points from sentences
   */
  private extractKeyPointsFromSentences(sentences: string[]): string[] {
    return sentences
      .map(s => s.trim())
      .filter(s => s.length > 10 && s.length < 200)
      .slice(0, 5);
  }

  /**
   * Extract topics from content
   */
  private extractTopics(sentences: string[], wordFreq: Map<string, number>): string[] {
    const sortedWords = Array.from(wordFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([word]) => word);

    return sortedWords;
  }

  /**
   * Get sentence count for summary length
   */
  private getSentenceCountForLength(length: SummaryLength, totalSentences: number): number {
    switch (length) {
      case SummaryLength.SHORT:
        return Math.min(2, totalSentences);
      case SummaryLength.MEDIUM:
        return Math.min(5, totalSentences);
      case SummaryLength.LONG:
        return Math.min(10, totalSentences);
      default:
        return Math.min(5, totalSentences);
    }
  }

  /**
   * Get point count for summary length
   */
  private getPointCountForLength(length: SummaryLength): number {
    switch (length) {
      case SummaryLength.SHORT:
        return 3;
      case SummaryLength.MEDIUM:
        return 5;
      case SummaryLength.LONG:
        return 8;
      default:
        return 5;
    }
  }

  /**
   * Simulate abstractive transformation (placeholder for Vertex AI integration)
   */
  private simulateAbstractiveTransformation(extractiveSummary: string): string {
    // In production, this would call Vertex AI for true abstractive summarization
    // For now, return the extractive summary with minor cleanup
    return extractiveSummary
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Get configuration
   */
  getConfig(): ContentSummarizerConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<ContentSummarizerConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

/**
 * Factory function to create ContentSummarizationService
 */
export function createContentSummarizationService(
  config: ContentSummarizerConfig,
  logger?: ServiceLogger
): ContentSummarizationService {
  return new ContentSummarizationService(config, logger);
}

/**
 * Create default content summarizer config from NLP model config
 */
export function createDefaultContentSummarizerConfig(nlpConfig: NLPModelConfig): ContentSummarizerConfig {
  return {
    defaultSummaryType: nlpConfig.contentSummarization.defaultSummaryType,
    defaultSummaryLength: nlpConfig.contentSummarization.defaultSummaryLength,
    maxContentLength: nlpConfig.contentSummarization.maxContentLength,
    minContentLength: nlpConfig.contentSummarization.minContentLength
  };
}
