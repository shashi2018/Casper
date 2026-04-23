/**
 * Casper NLP Pipeline - Sentiment Analysis
 * 
 * Sentiment analysis for user feedback with emotion detection,
 * confidence scores, sentiment intensity, and contextual analysis.
 * 
 * @module @casper/ml/models/nlp/sentiment-analyzer
 */

import {
  SentimentResult,
  SentimentPolarity,
  EmotionType,
  NLPModelConfig,
  ConversationContext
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
 * Sentiment lexicon entry
 */
interface SentimentLexiconEntry {
  score: number; // -1 to 1
  emotion?: EmotionType;
}

/**
 * Built-in sentiment lexicon
 */
const SENTIMENT_LEXICON: Record<string, SentimentLexiconEntry> = {
  // Positive words
  'good': { score: 0.6, emotion: EmotionType.SATISFACTION },
  'great': { score: 0.8, emotion: EmotionType.JOY },
  'excellent': { score: 0.9, emotion: EmotionType.JOY },
  'amazing': { score: 0.9, emotion: EmotionType.JOY },
  'awesome': { score: 0.8, emotion: EmotionType.JOY },
  'fantastic': { score: 0.9, emotion: EmotionType.JOY },
  'wonderful': { score: 0.8, emotion: EmotionType.JOY },
  'perfect': { score: 1.0, emotion: EmotionType.JOY },
  'love': { score: 0.9, emotion: EmotionType.JOY },
  'like': { score: 0.4, emotion: EmotionType.SATISFACTION },
  'happy': { score: 0.8, emotion: EmotionType.JOY },
  'pleased': { score: 0.7, emotion: EmotionType.SATISFACTION },
  'satisfied': { score: 0.7, emotion: EmotionType.SATISFACTION },
  'thank': { score: 0.6, emotion: EmotionType.GRATITUDE },
  'thanks': { score: 0.6, emotion: EmotionType.GRATITUDE },
  'appreciate': { score: 0.7, emotion: EmotionType.GRATITUDE },
  'helpful': { score: 0.6, emotion: EmotionType.SATISFACTION },
  'useful': { score: 0.5, emotion: EmotionType.SATISFACTION },
  'nice': { score: 0.5, emotion: EmotionType.SATISFACTION },
  'better': { score: 0.4, emotion: EmotionType.SATISFACTION },
  'best': { score: 0.8, emotion: EmotionType.JOY },
  'impressive': { score: 0.8, emotion: EmotionType.SURPRISE },
  'brilliant': { score: 0.9, emotion: EmotionType.JOY },
  'outstanding': { score: 0.9, emotion: EmotionType.JOY },
  
  // Negative words
  'bad': { score: -0.6, emotion: EmotionType.ANGER },
  'terrible': { score: -0.9, emotion: EmotionType.ANGER },
  'awful': { score: -0.8, emotion: EmotionType.ANGER },
  'horrible': { score: -0.9, emotion: EmotionType.ANGER },
  'worst': { score: -1.0, emotion: EmotionType.ANGER },
  'hate': { score: -0.9, emotion: EmotionType.ANGER },
  'dislike': { score: -0.5, emotion: EmotionType.DISGUST },
  'angry': { score: -0.8, emotion: EmotionType.ANGER },
  'frustrated': { score: -0.7, emotion: EmotionType.FRUSTRATION },
  'frustrating': { score: -0.7, emotion: EmotionType.FRUSTRATION },
  'annoyed': { score: -0.6, emotion: EmotionType.ANGER },
  'annoying': { score: -0.6, emotion: EmotionType.ANGER },
  'disappointed': { score: -0.7, emotion: EmotionType.SADNESS },
  'disappointing': { score: -0.6, emotion: EmotionType.SADNESS },
  'sad': { score: -0.7, emotion: EmotionType.SADNESS },
  'unhappy': { score: -0.6, emotion: EmotionType.SADNESS },
  'upset': { score: -0.7, emotion: EmotionType.ANGER },
  'confused': { score: -0.4, emotion: EmotionType.CONFUSION },
  'confusing': { score: -0.5, emotion: EmotionType.CONFUSION },
  'useless': { score: -0.8, emotion: EmotionType.FRUSTRATION },
  'broken': { score: -0.7, emotion: EmotionType.FRUSTRATION },
  'error': { score: -0.5, emotion: EmotionType.FRUSTRATION },
  'wrong': { score: -0.5, emotion: EmotionType.ANGER },
  'fail': { score: -0.6, emotion: EmotionType.FRUSTRATION },
  'failed': { score: -0.6, emotion: EmotionType.FRUSTRATION },
  'not working': { score: -0.7, emotion: EmotionType.FRUSTRATION },
  'dont work': { score: -0.7, emotion: EmotionType.FRUSTRATION },
  "don't work": { score: -0.7, emotion: EmotionType.FRUSTRATION },
  'waste': { score: -0.6, emotion: EmotionType.ANGER },
  'poor': { score: -0.5, emotion: EmotionType.SADNESS },
  
  // Neutral/Intensifiers
  'very': { score: 0, emotion: undefined },
  'really': { score: 0, emotion: undefined },
  'extremely': { score: 0, emotion: undefined },
  'absolutely': { score: 0, emotion: undefined },
  'completely': { score: 0, emotion: undefined },
  'totally': { score: 0, emotion: undefined },
  'quite': { score: 0, emotion: undefined },
  'somewhat': { score: 0, emotion: undefined },
  'slightly': { score: 0, emotion: undefined }
};

/**
 * Emotion keyword mappings
 */
const EMOTION_KEYWORDS: Record<EmotionType, string[]> = {
  [EmotionType.JOY]: ['happy', 'joy', 'glad', 'delighted', 'cheerful', 'excited', 'thrilled', 'pleased'],
  [EmotionType.ANGER]: ['angry', 'mad', 'furious', 'enraged', 'irritated', 'livid', 'outraged'],
  [EmotionType.SADNESS]: ['sad', 'unhappy', 'depressed', 'down', 'miserable', 'gloomy', 'sorrowful'],
  [EmotionType.FEAR]: ['scared', 'afraid', 'fearful', 'anxious', 'worried', 'nervous', 'terrified'],
  [EmotionType.SURPRISE]: ['surprised', 'shocked', 'amazed', 'astonished', 'stunned', 'unexpected'],
  [EmotionType.DISGUST]: ['disgusted', 'revolted', 'sick', 'nauseated', 'repulsed'],
  [EmotionType.SATISFACTION]: ['satisfied', 'content', 'pleased', 'fulfilled', 'gratified'],
  [EmotionType.FRUSTRATION]: ['frustrated', 'annoyed', 'irritated', 'exasperated', 'bothered'],
  [EmotionType.CONFUSION]: ['confused', 'puzzled', 'bewildered', 'perplexed', 'uncertain', 'unsure'],
  [EmotionType.GRATITUDE]: ['thankful', 'grateful', 'appreciative', 'indebted', 'obliged']
};

/**
 * Sentiment analyzer configuration
 */
export interface SentimentAnalyzerConfig {
  /** Sentiment thresholds */
  thresholds: {
    veryNegative: number;
    negative: number;
    positive: number;
    veryPositive: number;
  };
  /** Enable emotion detection */
  enableEmotionDetection: boolean;
  /** Enable contextual sentiment */
  enableContextualSentiment: boolean;
}

/**
 * Sentiment Analysis Service
 * 
 * Analyzes user input for sentiment polarity, intensity, and emotions.
 * Supports contextual sentiment analysis using conversation history.
 */
export class SentimentAnalysisService {
  private config: SentimentAnalyzerConfig;
  private logger: ServiceLogger;

  constructor(config: SentimentAnalyzerConfig, logger?: ServiceLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
  }

  /**
   * Analyze sentiment of user input
   * 
   * @param text - User input text
   * @param context - Optional conversation context
   * @returns Sentiment analysis result
   */
  analyzeSentiment(text: string, context?: ConversationContext): SentimentResult {
    const startTime = Date.now();
    this.logger.info('Analyzing sentiment', { textLength: text.length });

    const normalizedText = text.toLowerCase().trim();
    
    // Calculate base sentiment score
    const score = this.calculateSentimentScore(normalizedText);
    
    // Determine polarity
    const polarity = this.determinePolarity(score);
    
    // Calculate intensity
    const intensity = Math.abs(score);
    
    // Detect emotions
    const emotions = this.config.enableEmotionDetection
      ? this.detectEmotions(normalizedText)
      : [];
    
    // Get primary emotion
    const primaryEmotion = emotions.length > 0 ? emotions[0].emotion : undefined;
    
    // Calculate contextual sentiment if context available
    const contextualScore = this.config.enableContextualSentiment && context
      ? this.calculateContextualSentiment(score, context)
      : undefined;
    
    // Determine sentiment change
    const sentimentChange = this.determineSentimentChange(score, context);

    const result: SentimentResult = {
      polarity,
      score,
      intensity,
      emotions,
      primaryEmotion,
      contextualScore,
      sentimentChange,
      inputText: text,
      processedAt: new Date()
    };

    const duration = Date.now() - startTime;
    this.logger.info('Sentiment analysis completed', {
      duration,
      polarity,
      score,
      primaryEmotion
    });

    return result;
  }

  /**
   * Calculate sentiment score for text
   */
  private calculateSentimentScore(text: string): number {
    const words = text.split(/\s+/);
    let totalScore = 0;
    let wordCount = 0;
    let intensifier = 1.0;

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const entry = SENTIMENT_LEXICON[word];
      
      if (entry) {
        if (entry.score === 0) {
          // This is an intensifier
          intensifier = this.getIntensifierMultiplier(word);
        } else {
          totalScore += entry.score * intensifier;
          wordCount++;
          intensifier = 1.0; // Reset intensifier
        }
      }
      
      // Check for multi-word phrases
      if (i < words.length - 1) {
        const bigram = `${words[i]} ${words[i + 1]}`;
        const bigramEntry = SENTIMENT_LEXICON[bigram];
        if (bigramEntry && bigramEntry.score !== 0) {
          totalScore += bigramEntry.score * intensifier;
          wordCount++;
          intensifier = 1.0;
          i++; // Skip next word
        }
      }
    }

    // Check for negation patterns
    const negatedScore = this.applyNegation(text, totalScore);

    // Normalize score
    if (wordCount === 0) {
      return 0;
    }

    return Math.max(-1, Math.min(1, negatedScore / Math.sqrt(wordCount)));
  }

  /**
   * Get intensifier multiplier
   */
  private getIntensifierMultiplier(word: string): number {
    const intensifiers: Record<string, number> = {
      'very': 1.5,
      'really': 1.4,
      'extremely': 1.8,
      'absolutely': 1.7,
      'completely': 1.5,
      'totally': 1.4,
      'quite': 1.2,
      'somewhat': 0.7,
      'slightly': 0.5
    };
    return intensifiers[word] || 1.0;
  }

  /**
   * Apply negation to sentiment score
   */
  private applyNegation(text: string, score: number): number {
    const negationPatterns = [
      /\b(not|no|never|neither|nor|n't)\b\s+\w+/gi,
      /\b(don't|doesn't|didn't|won't|wouldn't|can't|cannot|couldn't|shouldn't|isn't|aren't|wasn't|weren't)\b/gi
    ];

    let negationCount = 0;
    for (const pattern of negationPatterns) {
      const matches = text.match(pattern);
      if (matches) {
        negationCount += matches.length;
      }
    }

    // Odd number of negations flips the sentiment
    if (negationCount % 2 === 1) {
      return -score;
    }

    return score;
  }

  /**
   * Determine sentiment polarity from score
   */
  private determinePolarity(score: number): SentimentPolarity {
    const { thresholds } = this.config;
    
    if (score <= thresholds.veryNegative) return SentimentPolarity.VERY_NEGATIVE;
    if (score <= thresholds.negative) return SentimentPolarity.NEGATIVE;
    if (score >= thresholds.veryPositive) return SentimentPolarity.VERY_POSITIVE;
    if (score >= thresholds.positive) return SentimentPolarity.POSITIVE;
    return SentimentPolarity.NEUTRAL;
  }

  /**
   * Detect emotions in text
   */
  private detectEmotions(text: string): { emotion: EmotionType; confidence: number }[] {
    const words = text.split(/\s+/);
    const emotionScores: Record<EmotionType, number> = {
      [EmotionType.JOY]: 0,
      [EmotionType.ANGER]: 0,
      [EmotionType.SADNESS]: 0,
      [EmotionType.FEAR]: 0,
      [EmotionType.SURPRISE]: 0,
      [EmotionType.DISGUST]: 0,
      [EmotionType.SATISFACTION]: 0,
      [EmotionType.FRUSTRATION]: 0,
      [EmotionType.CONFUSION]: 0,
      [EmotionType.GRATITUDE]: 0
    };

    // Score from lexicon
    for (const word of words) {
      const entry = SENTIMENT_LEXICON[word];
      if (entry?.emotion) {
        emotionScores[entry.emotion] += Math.abs(entry.score);
      }
    }

    // Score from emotion keywords
    for (const [emotion, keywords] of Object.entries(EMOTION_KEYWORDS)) {
      for (const keyword of keywords) {
        if (text.includes(keyword)) {
          emotionScores[emotion as EmotionType] += 0.5;
        }
      }
    }

    // Convert to confidence scores and filter
    const maxScore = Math.max(...Object.values(emotionScores), 1);
    const emotions = Object.entries(emotionScores)
      .filter(([, score]) => score > 0)
      .map(([emotion, score]) => ({
        emotion: emotion as EmotionType,
        confidence: Math.min(1, score / maxScore)
      }))
      .sort((a, b) => b.confidence - a.confidence);

    return emotions.slice(0, 3); // Return top 3 emotions
  }

  /**
   * Calculate contextual sentiment using conversation history
   */
  private calculateContextualSentiment(currentScore: number, context: ConversationContext): number {
    if (!context.turns || context.turns.length === 0) {
      return currentScore;
    }

    // Get recent sentiment from conversation history
    const recentTurns = context.turns
      .filter(t => t.sentiment)
      .slice(-3);

    if (recentTurns.length === 0) {
      return currentScore;
    }

    // Calculate average recent sentiment
    const avgRecentScore = recentTurns.reduce(
      (sum, t) => sum + (t.sentiment?.score || 0),
      0
    ) / recentTurns.length;

    // Weighted average: 70% current, 30% historical
    return currentScore * 0.7 + avgRecentScore * 0.3;
  }

  /**
   * Determine sentiment change from previous turn
   */
  private determineSentimentChange(
    currentScore: number,
    context?: ConversationContext
  ): 'improved' | 'declined' | 'stable' | undefined {
    if (!context || !context.turns || context.turns.length === 0) {
      return undefined;
    }

    const lastTurnWithSentiment = [...context.turns]
      .reverse()
      .find(t => t.sentiment);

    if (!lastTurnWithSentiment?.sentiment) {
      return undefined;
    }

    const previousScore = lastTurnWithSentiment.sentiment.score;
    const diff = currentScore - previousScore;

    if (diff > 0.1) return 'improved';
    if (diff < -0.1) return 'declined';
    return 'stable';
  }

  /**
   * Get configuration
   */
  getConfig(): SentimentAnalyzerConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<SentimentAnalyzerConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

/**
 * Factory function to create SentimentAnalysisService
 */
export function createSentimentAnalysisService(
  config: SentimentAnalyzerConfig,
  logger?: ServiceLogger
): SentimentAnalysisService {
  return new SentimentAnalysisService(config, logger);
}

/**
 * Create default sentiment analyzer config from NLP model config
 */
export function createDefaultSentimentAnalyzerConfig(nlpConfig: NLPModelConfig): SentimentAnalyzerConfig {
  return {
    thresholds: nlpConfig.sentimentAnalysis.thresholds,
    enableEmotionDetection: nlpConfig.sentimentAnalysis.enableEmotionDetection,
    enableContextualSentiment: nlpConfig.sentimentAnalysis.enableContextualSentiment
  };
}
