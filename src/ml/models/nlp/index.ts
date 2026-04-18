/**
 * Casper NLP Pipeline
 * 
 * Main entry point for the NLP pipeline system.
 * Re-exports all modules for convenient imports.
 * 
 * @module @casper/ml/models/nlp
 * 
 * @example
 * ```typescript
 * import { 
 *   NLPService,
 *   NLPModelType,
 *   IntentType,
 *   createNLPService
 * } from '@casper/ml/models/nlp';
 * 
 * const service = createNLPService();
 * 
 * const result = await service.processInput({
 *   userId: 'user-123',
 *   text: 'How much did I spend last month?',
 *   analysisTypes: [
 *     NLPModelType.INTENT_CLASSIFICATION,
 *     NLPModelType.SENTIMENT_ANALYSIS,
 *     NLPModelType.QUERY_UNDERSTANDING,
 *     NLPModelType.CONVERSATIONAL_AI
 *   ]
 * });
 * ```
 */

// Types
export {
  NLPModelType,
  IntentCategory,
  IntentType,
  SentimentPolarity,
  EmotionType,
  SummaryType,
  SummaryLength,
  EntityType,
  TurnType,
  IntentResult,
  SentimentResult,
  SummarizationResult,
  ExtractedEntity,
  QueryUnderstandingResult,
  ConversationTurn,
  ConversationContext,
  ConversationalResponse,
  NLPAnalysisRequest,
  NLPAnalysisResponse,
  NLPModelConfig,
  DEFAULT_NLP_CONFIG,
  NLPModelMetrics,
  CommandIntentMapping,
  BUILTIN_COMMAND_MAPPINGS
} from './types';

// Configuration
export {
  buildNLPModelConfig,
  validateNLPModelConfig,
  createConservativePreset,
  createAggressivePreset,
  createBalancedPreset
} from './config';

// Intent Classification
export {
  IntentClassificationService,
  createIntentClassificationService,
  createDefaultIntentClassifierConfig
} from './intent-classifier';
export type { IntentClassifierConfig } from './intent-classifier';

// Sentiment Analysis
export {
  SentimentAnalysisService,
  createSentimentAnalysisService,
  createDefaultSentimentAnalyzerConfig
} from './sentiment-analyzer';
export type { SentimentAnalyzerConfig } from './sentiment-analyzer';

// Content Summarization
export {
  ContentSummarizationService,
  createContentSummarizationService,
  createDefaultContentSummarizerConfig
} from './content-summarizer';
export type { ContentSummarizerConfig } from './content-summarizer';

// Query Understanding
export {
  QueryUnderstandingService,
  createQueryUnderstandingService,
  createDefaultQueryProcessorConfig
} from './query-processor';
export type { QueryProcessorConfig } from './query-processor';

// Conversational AI
export {
  ConversationalAIService,
  createConversationalAIService,
  createDefaultConversationalAIConfig
} from './conversational-ai';
export type { ConversationalAIConfig } from './conversational-ai';

// Main service
export {
  NLPService,
  createNLPService
} from './service';
