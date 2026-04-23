/**
 * Casper NLP Pipeline - Main Service
 * 
 * Unified service that orchestrates all NLP pipeline components
 * including intent classification, sentiment analysis, content summarization,
 * query understanding, and conversational AI.
 * 
 * @module @casper/ml/models/nlp/service
 */

import {
  NLPModelType,
  NLPAnalysisRequest,
  NLPAnalysisResponse,
  NLPModelConfig,
  ConversationContext,
  TurnType,
  IntentType,
  IntentCategory
} from './types';
import {
  buildNLPModelConfig,
  validateNLPModelConfig
} from './config';
import {
  IntentClassificationService,
  createIntentClassificationService,
  createDefaultIntentClassifierConfig
} from './intent-classifier';
import {
  SentimentAnalysisService,
  createSentimentAnalysisService,
  createDefaultSentimentAnalyzerConfig
} from './sentiment-analyzer';
import {
  ContentSummarizationService,
  createContentSummarizationService,
  createDefaultContentSummarizerConfig
} from './content-summarizer';
import {
  QueryUnderstandingService,
  createQueryUnderstandingService,
  createDefaultQueryProcessorConfig
} from './query-processor';
import {
  ConversationalAIService,
  createConversationalAIService,
  createDefaultConversationalAIConfig
} from './conversational-ai';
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
 * NLP Pipeline Service
 * 
 * Main service that orchestrates all NLP pipeline components
 * for comprehensive natural language processing.
 */
export class NLPService {
  private config: NLPModelConfig;
  private logger: ServiceLogger;
  
  // Component services
  private intentClassifier: IntentClassificationService;
  private sentimentAnalyzer: SentimentAnalysisService;
  private contentSummarizer: ContentSummarizationService;
  private queryProcessor: QueryUnderstandingService;
  private conversationalAI: ConversationalAIService;

  // Conversation context cache
  private conversationContexts: Map<string, ConversationContext> = new Map();

  constructor(config?: Partial<NLPModelConfig>, logger?: ServiceLogger) {
    this.config = buildNLPModelConfig(config);
    this.logger = logger || defaultLogger;

    // Validate configuration
    const errors = validateNLPModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings', { errors });
    }

    // Initialize component services
    this.intentClassifier = createIntentClassificationService(
      createDefaultIntentClassifierConfig(this.config),
      this.logger
    );

    this.sentimentAnalyzer = createSentimentAnalysisService(
      createDefaultSentimentAnalyzerConfig(this.config),
      this.logger
    );

    this.contentSummarizer = createContentSummarizationService(
      createDefaultContentSummarizerConfig(this.config),
      this.logger
    );

    this.queryProcessor = createQueryUnderstandingService(
      createDefaultQueryProcessorConfig(this.config),
      this.logger
    );

    this.conversationalAI = createConversationalAIService(
      createDefaultConversationalAIConfig(this.config),
      this.logger
    );

    // Start context cleanup timer
    this.startContextCleanup();
  }

  /**
   * Process user input through the NLP pipeline
   * 
   * @param request - Analysis request
   * @returns Analysis response
   */
  async processInput(request: NLPAnalysisRequest): Promise<NLPAnalysisResponse> {
    const startTime = Date.now();
    this.logger.info('Starting NLP pipeline processing', { 
      userId: request.userId, 
      analysisTypes: request.analysisTypes 
    });

    // Get or create conversation context
    const context = this.getOrCreateContext(request.userId, request.conversationContext);

    // Check if context is expired
    if (this.conversationalAI.isContextExpired(context)) {
      this.logger.info('Conversation context expired, creating new one', { userId: request.userId });
      const newContext = this.conversationalAI.createContext(request.userId, context.conversationId);
      Object.assign(context, newContext);
    }

    // Intent classification
    const intentResult = this.config.intentClassification.enabled
      ? this.intentClassifier.classifyIntent(request.text)
      : undefined;

    // Sentiment analysis
    const sentimentResult = this.config.sentimentAnalysis.enabled
      ? this.sentimentAnalyzer.analyzeSentiment(request.text, context)
      : undefined;

    // Query understanding
    const queryResult = this.config.queryUnderstanding.enabled
      ? this.queryProcessor.processQuery(request.text, context.variables)
      : undefined;

    // Check if this is a content summarization request
    const summarizationResult = this.config.contentSummarization.enabled && this.isSummarizationRequest(request)
      ? this.contentSummarizer.summarize(request.text)
      : undefined;

    // Generate conversational response
    const conversationalResponse = this.config.conversationalAI.enabled
      ? this.generateConversationalResponse(intentResult, queryResult, context, sentimentResult, request.parameters)
      : undefined;

    // Update conversation context
    const updatedContext = this.updateContext(context, request.text, intentResult, sentimentResult);

    const analysisDuration = Date.now() - startTime;

    const response: NLPAnalysisResponse = {
      userId: request.userId,
      intentResult,
      sentimentResult,
      summarizationResult,
      queryResult,
      conversationalResponse,
      updatedContext,
      metadata: {
        analysisDurationMs: analysisDuration,
        modelsUsed: this.getModelsUsed(request),
        analyzedAt: new Date()
      }
    };

    this.logger.info('NLP pipeline processing completed', { 
      duration: analysisDuration,
      intent: intentResult?.intent
    });

    return response;
  }

  /**
   * Process Telegram command
   * 
   * @param command - Command name
   * @param args - Command arguments
   * @param userId - User ID
   * @returns Analysis response
   */
  async processCommand(
    command: string,
    args: string[],
    userId: string
  ): Promise<NLPAnalysisResponse> {
    const startTime = Date.now();
    const text = `/${command} ${args.join(' ')}`.trim();
    
    this.logger.info('Processing command', { command, args, userId });

    // Classify command
    const intentResult = this.intentClassifier.classifyCommand(command, args);
    
    if (!intentResult) {
      return {
        userId,
        intentResult: {
          intent: IntentType.UNKNOWN,
          category: IntentCategory.UNKNOWN,
          confidence: 0,
          allIntents: [],
          inputText: text,
          processedAt: new Date()
        },
        metadata: {
          analysisDurationMs: Date.now() - startTime,
          modelsUsed: ['intent-classification'],
          analyzedAt: new Date()
        }
      };
    }

    // Get context
    const context = this.getOrCreateContext(userId);

    // Generate response
    const conversationalResponse = this.conversationalAI.generateResponse(
      intentResult.intent,
      intentResult.category,
      context
    );

    // Update context
    const updatedContext = this.updateContext(context, text, intentResult);

    return {
      userId,
      intentResult,
      conversationalResponse,
      updatedContext,
      metadata: {
        analysisDurationMs: Date.now() - startTime,
        modelsUsed: ['intent-classification', 'conversational-ai'],
        analyzedAt: new Date()
      }
    };
  }

  /**
   * Summarize content
   * 
   * @param content - Content to summarize
   * @param userId - User ID
   * @returns Summarization result
   */
  summarizeContent(content: string, userId: string) {
    return this.contentSummarizer.summarize(content);
  }

  /**
   * Get conversation context for user
   */
  getContext(userId: string): ConversationContext | undefined {
    return this.conversationContexts.get(userId);
  }

  /**
   * Clear conversation context
   */
  clearContext(userId: string): void {
    this.conversationContexts.delete(userId);
  }

  /**
   * Get configuration
   */
  getConfig(): NLPModelConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<NLPModelConfig>): void {
    this.config = buildNLPModelConfig(config);
    const errors = validateNLPModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings after update', { errors });
    }
  }

  /**
   * Get intent classifier service
   */
  getIntentClassifier(): IntentClassificationService {
    return this.intentClassifier;
  }

  /**
   * Get sentiment analyzer service
   */
  getSentimentAnalyzer(): SentimentAnalysisService {
    return this.sentimentAnalyzer;
  }

  /**
   * Get content summarizer service
   */
  getContentSummarizer(): ContentSummarizationService {
    return this.contentSummarizer;
  }

  /**
   * Get query processor service
   */
  getQueryProcessor(): QueryUnderstandingService {
    return this.queryProcessor;
  }

  /**
   * Get conversational AI service
   */
  getConversationalAI(): ConversationalAIService {
    return this.conversationalAI;
  }

  /**
   * Get or create conversation context
   */
  private getOrCreateContext(userId: string, existingContext?: ConversationContext): ConversationContext {
    if (existingContext) {
      this.conversationContexts.set(userId, existingContext);
      return existingContext;
    }

    const existing = this.conversationContexts.get(userId);
    if (existing) {
      return existing;
    }

    const newContext = this.conversationalAI.createContext(userId, `conv_${userId}_${Date.now()}`);
    this.conversationContexts.set(userId, newContext);
    return newContext;
  }

  /**
   * Update conversation context with new turn
   */
  private updateContext(
    context: ConversationContext,
    text: string,
    intentResult?: { intent: IntentType; category: IntentCategory },
    sentimentResult?: { score: number; polarity: string }
  ): ConversationContext {
    let updated = this.conversationalAI.addTurn(context, text, TurnType.USER_INPUT, {
      intent: intentResult?.intent,
      sentiment: sentimentResult?.polarity
    });

    // Update active intent
    if (intentResult) {
      updated = {
        ...updated,
        activeIntent: intentResult.intent,
        variables: {
          ...updated.variables,
          lastIntent: intentResult.intent,
          lastCategory: intentResult.category
        }
      };
    }

    // Update context in cache
    this.conversationContexts.set(context.userId, updated);
    return updated;
  }

  /**
   * Generate conversational response
   */
  private generateConversationalResponse(
    intentResult: { intent: IntentType; category: IntentCategory } | undefined,
    queryResult: { clarificationQuestions?: string[]; disambiguations?: { interpretation: string; confidence: number }[] } | undefined,
    context: ConversationContext,
    sentimentResult: { polarity: string } | undefined,
    parameters?: Record<string, unknown>
  ) {
    if (!intentResult) {
      return this.conversationalAI.generateErrorResponse('No intent detected');
    }

    // Check for clarification needs
    if (queryResult?.clarificationQuestions && queryResult.clarificationQuestions.length > 0) {
      return this.conversationalAI.generateClarification(queryResult.clarificationQuestions, context);
    }

    return this.conversationalAI.generateResponse(
      intentResult.intent,
      intentResult.category,
      context,
      sentimentResult?.polarity as any,
      parameters
    );
  }

  /**
   * Check if request is for content summarization
   */
  private isSummarizationRequest(request: NLPAnalysisRequest): boolean {
    // Check if text is long enough to warrant summarization
    if (request.text.length < this.config.contentSummarization.minContentLength) {
      return false;
    }

    // Check for summarization keywords
    const summaryKeywords = ['summarize', 'summary', 'tl;dr', 'too long', 'key points', 'brief'];
    const lowerText = request.text.toLowerCase();
    return summaryKeywords.some(kw => lowerText.includes(kw));
  }

  /**
   * Get list of models used based on request
   */
  private getModelsUsed(request: NLPAnalysisRequest): string[] {
    const models: string[] = [];
    
    if (this.config.intentClassification.enabled) {
      models.push('intent-classification');
    }
    if (this.config.sentimentAnalysis.enabled) {
      models.push('sentiment-analysis');
    }
    if (this.config.contentSummarization.enabled && this.isSummarizationRequest(request)) {
      models.push('content-summarization');
    }
    if (this.config.queryUnderstanding.enabled) {
      models.push('query-understanding');
    }
    if (this.config.conversationalAI.enabled) {
      models.push('conversational-ai');
    }

    return models;
  }

  /**
   * Start periodic context cleanup
   */
  private startContextCleanup(): void {
    setInterval(() => {
      const now = Date.now();
      for (const [userId, context] of this.conversationContexts.entries()) {
        if ((now - context.lastUpdated.getTime()) > this.config.conversationalAI.contextTtlSeconds * 1000) {
          this.conversationContexts.delete(userId);
          this.logger.info('Cleaned up expired context', { userId });
        }
      }
    }, 60000); // Check every minute
  }
}

/**
 * Factory function to create NLPService
 * 
 * @param config - Optional configuration overrides
 * @param logger - Optional logger instance
 * @returns NLPService instance
 */
export function createNLPService(
  config?: Partial<NLPModelConfig>,
  logger?: ServiceLogger
): NLPService {
  return new NLPService(config, logger);
}
