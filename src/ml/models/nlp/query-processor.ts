/**
 * Casper NLP Pipeline - Query Understanding
 * 
 * Query understanding for complex user requests with entity extraction,
 * intent disambiguation, and context-aware processing.
 * 
 * @module @casper/ml/models/nlp/query-processor
 */

import {
  QueryUnderstandingResult,
  IntentType,
  IntentCategory,
  EntityType,
  ExtractedEntity,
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
 * Query processor configuration
 */
export interface QueryProcessorConfig {
  /** Ambiguity threshold for clarification */
  ambiguityThreshold: number;
  /** Maximum clarifications per query */
  maxClarifications: number;
  /** Enable entity extraction */
  enableEntityExtraction: boolean;
  /** Entity confidence threshold */
  entityConfidenceThreshold: number;
}

/**
 * Entity extraction pattern
 */
interface EntityPattern {
  type: EntityType;
  regex: RegExp;
  parser: (match: string) => unknown;
}

/**
 * Built-in entity patterns
 */
const ENTITY_PATTERNS: EntityPattern[] = [
  // Date patterns
  {
    type: EntityType.DATE,
    regex: /\b(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\b/g,
    parser: (m: string) => m
  },
  {
    type: EntityType.DATE,
    regex: /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},?\s+\d{4}\b/gi,
    parser: (m: string) => m
  },
  {
    type: EntityType.DATE,
    regex: /\b(today|tomorrow|yesterday|next\s+week|last\s+week|this\s+week|next\s+month|last\s+month)\b/gi,
    parser: (m: string) => m.toLowerCase()
  },
  
  // Time patterns
  {
    type: EntityType.TIME,
    regex: /\b(\d{1,2}:\d{2}\s*(am|pm)?)\b/gi,
    parser: (m: string) => m
  },
  {
    type: EntityType.TIME,
    regex: /\b(\d{1,2}\s*(am|pm))\b/gi,
    parser: (m: string) => m
  },
  
  // Money patterns
  {
    type: EntityType.MONEY,
    regex: /\$[\d,]+(?:\.\d{2})?/g,
    parser: (m: string) => parseFloat(m.replace(/[$,]/g, ''))
  },
  {
    type: EntityType.MONEY,
    regex: /\b(\d+(?:\.\d{2})?)\s*(dollars?|bucks?|usd)\b/gi,
    parser: (m: string) => parseFloat(m.replace(/[a-zA-Z\s]/g, ''))
  },
  
  // Percentage patterns
  {
    type: EntityType.PERCENTAGE,
    regex: /\b(\d+(?:\.\d+)?)\s*%/g,
    parser: (m: string) => parseFloat(m.replace('%', '')) / 100
  },
  
  // Number patterns
  {
    type: EntityType.NUMBER,
    regex: /\b(\d+(?:,\d{3})*(?:\.\d+)?)\b/g,
    parser: (m: string) => parseFloat(m.replace(/,/g, ''))
  },
  
  // Date range patterns
  {
    type: EntityType.DATE_RANGE,
    regex: /\b(from\s+.+?\s+to\s+.+?)\b/gi,
    parser: (m: string) => m
  },
  {
    type: EntityType.DATE_RANGE,
    regex: /\b(between\s+.+?\s+and\s+.+?)\b/gi,
    parser: (m: string) => m
  }
];

/**
 * Intent keyword mappings for query understanding
 */
const INTENT_KEYWORDS: Record<IntentType, string[]> = {
  [IntentType.CHECK_BALANCE]: ['balance', 'how much', 'account'],
  [IntentType.SPENDING_ANALYSIS]: ['spending', 'spent', 'expenses', 'spend'],
  [IntentType.BUDGET_QUERY]: ['budget', 'budget limit', 'remaining'],
  [IntentType.TRANSACTION_HISTORY]: ['transactions', 'purchases', 'history'],
  [IntentType.INVESTMENT_QUERY]: ['investment', 'portfolio', 'stocks', 'returns'],
  [IntentType.SCHEDULE_QUERY]: ['schedule', 'calendar', 'appointments', 'events'],
  [IntentType.CREATE_EVENT]: ['create event', 'schedule meeting', 'add event'],
  [IntentType.MODIFY_EVENT]: ['change event', 'move meeting', 'reschedule'],
  [IntentType.CANCEL_EVENT]: ['cancel event', 'delete meeting', 'remove'],
  [IntentType.MEETING_OPTIMIZATION]: ['optimize meetings', 'too many meetings'],
  [IntentType.HEALTH_TRACKING]: ['health', 'wellness', 'health status'],
  [IntentType.EXERCISE_LOG]: ['exercise', 'workout', 'gym', 'fitness'],
  [IntentType.SLEEP_ANALYSIS]: ['sleep', 'sleep quality', 'rest'],
  [IntentType.WELLNESS_CHECK]: ['wellness check', 'how am i doing'],
  [IntentType.CREATE_TASK]: ['create task', 'add task', 'remind me'],
  [IntentType.UPDATE_TASK]: ['update task', 'change task', 'modify task'],
  [IntentType.DELETE_TASK]: ['delete task', 'remove task'],
  [IntentType.TASK_PRIORITIZATION]: ['my tasks', 'task list', 'prioritize'],
  [IntentType.GREETING]: ['hello', 'hi', 'hey', 'good morning'],
  [IntentType.FAREWELL]: ['bye', 'goodbye', 'see you'],
  [IntentType.THANK_YOU]: ['thank', 'thanks', 'appreciate'],
  [IntentType.HELP_REQUEST]: ['help', 'what can you do', 'commands'],
  [IntentType.CHIT_CHAT]: ['how are you', 'joke', 'fun fact'],
  [IntentType.UPDATE_PREFERENCES]: ['settings', 'preferences', 'update settings'],
  [IntentType.NOTIFICATION_SETTINGS]: ['notifications', 'alerts', 'reminders'],
  [IntentType.UNKNOWN]: []
};

/**
 * Query Understanding Service
 * 
 * Parses complex user requests into structured data with entity extraction,
 * intent disambiguation, and context-aware processing.
 */
export class QueryUnderstandingService {
  private config: QueryProcessorConfig;
  private logger: ServiceLogger;
  private entityPatterns: EntityPattern[];

  constructor(config: QueryProcessorConfig, logger?: ServiceLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
    this.entityPatterns = ENTITY_PATTERNS;
  }

  /**
   * Process and understand a user query
   * 
   * @param query - User query text
   * @param context - Optional context variables
   * @returns Query understanding result
   */
  processQuery(query: string, context?: Record<string, unknown>): QueryUnderstandingResult {
    const startTime = Date.now();
    this.logger.info('Processing query', { queryLength: query.length });

    const normalizedQuery = query.toLowerCase().trim();

    // Detect intent
    const { intent, category } = this.detectIntent(normalizedQuery);

    // Extract entities
    const entities = this.config.enableEntityExtraction
      ? this.extractEntities(query)
      : [];

    // Build parameters from entities
    const parameters = this.buildParameters(entities, context);

    // Calculate ambiguity score
    const ambiguityScore = this.calculateAmbiguity(normalizedQuery, intent, entities);

    // Generate clarification questions if ambiguous
    const clarificationQuestions = ambiguityScore > this.config.ambiguityThreshold
      ? this.generateClarificationQuestions(intent, entities)
      : undefined;

    // Generate disambiguations
    const disambiguations = ambiguityScore > this.config.ambiguityThreshold
      ? this.generateDisambiguations(normalizedQuery)
      : undefined;

    const result: QueryUnderstandingResult = {
      intent,
      category,
      entities,
      parameters,
      ambiguityScore,
      clarificationQuestions,
      disambiguations,
      contextUsed: context || {},
      queryText: query,
      processedAt: new Date()
    };

    const duration = Date.now() - startTime;
    this.logger.info('Query processing completed', {
      duration,
      intent,
      entityCount: entities.length,
      ambiguityScore
    });

    return result;
  }

  /**
   * Detect intent from query
   */
  private detectIntent(query: string): { intent: IntentType; category: IntentCategory } {
    const words = query.split(/\s+/);
    const intentScores: Record<IntentType, number> = {} as Record<IntentType, number>;

    // Initialize scores
    for (const intent of Object.keys(INTENT_KEYWORDS)) {
      intentScores[intent as IntentType] = 0;
    }

    // Score each intent
    for (const [intentStr, keywords] of Object.entries(INTENT_KEYWORDS)) {
      const intent = intentStr as IntentType;
      for (const keyword of keywords) {
        if (query.includes(keyword)) {
          intentScores[intent] += keyword.split(/\s+/).length * 0.5;
        }
      }
    }

    // Find highest scoring intent
    let bestIntent = IntentType.UNKNOWN;
    let bestScore = 0;

    for (const [intent, score] of Object.entries(intentScores)) {
      if (score > bestScore) {
        bestScore = score;
        bestIntent = intent as IntentType;
      }
    }

    // Determine category
    const category = this.getCategoryForIntent(bestIntent);

    return { intent: bestIntent, category };
  }

  /**
   * Get category for intent
   */
  private getCategoryForIntent(intent: IntentType): IntentCategory {
    const categoryMap: Record<IntentType, IntentCategory> = {
      [IntentType.CHECK_BALANCE]: IntentCategory.FINANCIAL,
      [IntentType.SPENDING_ANALYSIS]: IntentCategory.FINANCIAL,
      [IntentType.BUDGET_QUERY]: IntentCategory.FINANCIAL,
      [IntentType.TRANSACTION_HISTORY]: IntentCategory.FINANCIAL,
      [IntentType.INVESTMENT_QUERY]: IntentCategory.FINANCIAL,
      [IntentType.SCHEDULE_QUERY]: IntentCategory.CALENDAR,
      [IntentType.CREATE_EVENT]: IntentCategory.CALENDAR,
      [IntentType.MODIFY_EVENT]: IntentCategory.CALENDAR,
      [IntentType.CANCEL_EVENT]: IntentCategory.CALENDAR,
      [IntentType.MEETING_OPTIMIZATION]: IntentCategory.CALENDAR,
      [IntentType.HEALTH_TRACKING]: IntentCategory.HEALTH,
      [IntentType.EXERCISE_LOG]: IntentCategory.HEALTH,
      [IntentType.SLEEP_ANALYSIS]: IntentCategory.HEALTH,
      [IntentType.WELLNESS_CHECK]: IntentCategory.HEALTH,
      [IntentType.CREATE_TASK]: IntentCategory.TASK,
      [IntentType.UPDATE_TASK]: IntentCategory.TASK,
      [IntentType.DELETE_TASK]: IntentCategory.TASK,
      [IntentType.TASK_PRIORITIZATION]: IntentCategory.TASK,
      [IntentType.GREETING]: IntentCategory.GENERAL,
      [IntentType.FAREWELL]: IntentCategory.GENERAL,
      [IntentType.THANK_YOU]: IntentCategory.GENERAL,
      [IntentType.HELP_REQUEST]: IntentCategory.HELP,
      [IntentType.CHIT_CHAT]: IntentCategory.GENERAL,
      [IntentType.UPDATE_PREFERENCES]: IntentCategory.SETTINGS,
      [IntentType.NOTIFICATION_SETTINGS]: IntentCategory.SETTINGS,
      [IntentType.UNKNOWN]: IntentCategory.UNKNOWN
    };

    return categoryMap[intent] || IntentCategory.UNKNOWN;
  }

  /**
   * Extract entities from query text
   */
  private extractEntities(text: string): ExtractedEntity[] {
    const entities: ExtractedEntity[] = [];

    for (const pattern of this.entityPatterns) {
      // Reset regex lastIndex for global patterns
      pattern.regex.lastIndex = 0;
      
      let match: RegExpExecArray | null;
      while ((match = pattern.regex.exec(text)) !== null) {
        try {
          const value = pattern.parser(match[0]);
          entities.push({
            type: pattern.type,
            value,
            text: match[0],
            startOffset: match.index,
            endOffset: match.index + match[0].length,
            confidence: 0.9
          });
        } catch (e) {
          this.logger.warn('Failed to parse entity', { match: match[0], error: e });
        }
      }
    }

    // Filter by confidence threshold
    return entities.filter(e => e.confidence >= this.config.entityConfidenceThreshold);
  }

  /**
   * Build parameters from entities and context
   */
  private buildParameters(
    entities: ExtractedEntity[],
    context?: Record<string, unknown>
  ): Record<string, unknown> {
    const params: Record<string, unknown> = {};

    for (const entity of entities) {
      const key = this.getEntityParamKey(entity.type);
      if (key) {
        params[key] = entity.value;
      }
    }

    // Merge with context
    if (context) {
      Object.assign(params, context);
    }

    return params;
  }

  /**
   * Get parameter key for entity type
   */
  private getEntityParamKey(type: EntityType): string | null {
    const keyMap: Record<EntityType, string | null> = {
      [EntityType.DATE]: 'date',
      [EntityType.TIME]: 'time',
      [EntityType.DATE_RANGE]: 'dateRange',
      [EntityType.MONEY]: 'amount',
      [EntityType.PERCENTAGE]: 'percentage',
      [EntityType.CATEGORY]: 'category',
      [EntityType.PERSON]: 'person',
      [EntityType.LOCATION]: 'location',
      [EntityType.ORGANIZATION]: 'organization',
      [EntityType.EVENT]: 'event',
      [EntityType.TASK]: 'task',
      [EntityType.NUMBER]: 'number',
      [EntityType.CUSTOM]: null
    };

    return keyMap[type];
  }

  /**
   * Calculate ambiguity score for query
   */
  private calculateAmbiguity(
    query: string,
    intent: IntentType,
    entities: ExtractedEntity[]
  ): number {
    let ambiguity = 0;

    // Short queries are more ambiguous
    if (query.split(/\s+/).length < 3) {
      ambiguity += 0.3;
    }

    // Unknown intent increases ambiguity
    if (intent === IntentType.UNKNOWN) {
      ambiguity += 0.4;
    }

    // No entities increases ambiguity for certain intents
    if (entities.length === 0 && intent !== IntentType.GREETING && intent !== IntentType.HELP_REQUEST) {
      ambiguity += 0.2;
    }

    // Multiple possible intents increase ambiguity
    const intentMatches = this.countMatchingIntents(query);
    if (intentMatches > 2) {
      ambiguity += 0.2;
    }

    return Math.min(1, ambiguity);
  }

  /**
   * Count how many intents have significant matches
   */
  private countMatchingIntents(query: string): number {
    let count = 0;
    for (const [, keywords] of Object.entries(INTENT_KEYWORDS)) {
      for (const keyword of keywords) {
        if (query.includes(keyword)) {
          count++;
          break;
        }
      }
    }
    return count;
  }

  /**
   * Generate clarification questions for ambiguous queries
   */
  private generateClarificationQuestions(
    intent: IntentType,
    entities: ExtractedEntity[]
  ): string[] {
    const questions: string[] = [];

    switch (intent) {
      case IntentType.SPENDING_ANALYSIS:
        if (!entities.some(e => e.type === EntityType.DATE)) {
          questions.push('What time period would you like to analyze?');
        }
        if (!entities.some(e => e.type === EntityType.CATEGORY)) {
          questions.push('Would you like to analyze all categories or specific ones?');
        }
        break;
      case IntentType.SCHEDULE_QUERY:
        if (!entities.some(e => e.type === EntityType.DATE)) {
          questions.push('Which day would you like to check?');
        }
        break;
      case IntentType.CREATE_TASK:
        if (!entities.some(e => e.type === EntityType.DATE)) {
          questions.push('When is this task due?');
        }
        break;
      default:
        questions.push('Could you provide more details about what you\'re looking for?');
    }

    return questions.slice(0, this.config.maxClarifications);
  }

  /**
   * Generate possible disambiguations
   */
  private generateDisambiguations(query: string): { interpretation: string; confidence: number }[] {
    const disambiguations: { interpretation: string; confidence: number }[] = [];
    
    // Find all matching intents
    const matches: { intent: IntentType; score: number }[] = [];
    
    for (const [intentStr, keywords] of Object.entries(INTENT_KEYWORDS)) {
      let score = 0;
      for (const keyword of keywords) {
        if (query.includes(keyword)) {
          score += keyword.split(/\s+/).length * 0.5;
        }
      }
      if (score > 0) {
        matches.push({ intent: intentStr as IntentType, score });
      }
    }

    // Sort by score and take top matches
    const totalScore = matches.reduce((sum, m) => sum + m.score, 0) || 1;
    
    for (const match of matches.slice(0, 3)) {
      disambiguations.push({
        interpretation: `Did you mean to ${match.intent.replace(/_/g, ' ')}?`,
        confidence: match.score / totalScore
      });
    }

    return disambiguations;
  }

  /**
   * Get configuration
   */
  getConfig(): QueryProcessorConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<QueryProcessorConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Register custom entity pattern
   */
  registerEntityPattern(pattern: EntityPattern): void {
    this.entityPatterns.push(pattern);
  }
}

/**
 * Factory function to create QueryUnderstandingService
 */
export function createQueryUnderstandingService(
  config: QueryProcessorConfig,
  logger?: ServiceLogger
): QueryUnderstandingService {
  return new QueryUnderstandingService(config, logger);
}

/**
 * Create default query processor config from NLP model config
 */
export function createDefaultQueryProcessorConfig(nlpConfig: NLPModelConfig): QueryProcessorConfig {
  return {
    ambiguityThreshold: nlpConfig.queryUnderstanding.ambiguityThreshold,
    maxClarifications: nlpConfig.queryUnderstanding.maxClarifications,
    enableEntityExtraction: nlpConfig.queryUnderstanding.enableEntityExtraction,
    entityConfidenceThreshold: nlpConfig.queryUnderstanding.entityConfidenceThreshold
  };
}
