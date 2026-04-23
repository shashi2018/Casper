/**
 * Casper NLP Pipeline - Intent Classification
 * 
 * Intent classification for bot commands with support for multi-intent
 * detection, confidence scoring, and Telegram bot command integration.
 * 
 * @module @casper/ml/models/nlp/intent-classifier
 */

import {
  IntentResult,
  IntentCategory,
  IntentType,
  NLPModelConfig,
  BUILTIN_COMMAND_MAPPINGS,
  CommandIntentMapping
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

/**
 * Default logger implementation
 */
const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Intent pattern for keyword-based matching
 */
interface IntentPattern {
  intent: IntentType;
  category: IntentCategory;
  keywords: string[];
  regexPatterns: RegExp[];
}

/**
 * Built-in intent patterns for keyword matching
 */
const BUILTIN_INTENT_PATTERNS: IntentPattern[] = [
  // Financial patterns
  {
    intent: IntentType.CHECK_BALANCE,
    category: IntentCategory.FINANCIAL,
    keywords: ['balance', 'how much', 'account balance', 'total', 'available'],
    regexPatterns: [/what\s*'?\s*s?\s+my?\s+balance/i, /how\s+much\s+(do\s+i\s+have|money)/i, /check\s+balance/i]
  },
  {
    intent: IntentType.SPENDING_ANALYSIS,
    category: IntentCategory.FINANCIAL,
    keywords: ['spending', 'spent', 'expenses', 'where did my money go', 'spend'],
    regexPatterns: [/how\s+much\s+did\s+i\s+spend/i, /my\s+spending/i, /spending\s+(analysis|pattern|report)/i]
  },
  {
    intent: IntentType.BUDGET_QUERY,
    category: IntentCategory.FINANCIAL,
    keywords: ['budget', 'budget limit', 'remaining budget', 'budget status'],
    regexPatterns: [/my\s+budget/i, /budget\s+(status|limit|remaining)/i, /how\s*'?\s*s?\s+my\s+budget/i]
  },
  {
    intent: IntentType.TRANSACTION_HISTORY,
    category: IntentCategory.FINANCIAL,
    keywords: ['transactions', 'transaction history', 'recent purchases', 'last purchases'],
    regexPatterns: [/show\s+transactions/i, /recent\s+transactions/i, /transaction\s+history/i]
  },
  {
    intent: IntentType.INVESTMENT_QUERY,
    category: IntentCategory.FINANCIAL,
    keywords: ['investment', 'portfolio', 'stocks', 'invest', 'returns', 'profit'],
    regexPatterns: [/how\s*'?\s*s?\s+my\s+(portfolio|investment)/i, /investment\s+(performance|returns)/i]
  },
  
  // Calendar patterns
  {
    intent: IntentType.SCHEDULE_QUERY,
    category: IntentCategory.CALENDAR,
    keywords: ['schedule', 'calendar', 'upcoming', 'appointments'],
    regexPatterns: [/what\s*'?\s*s?\s+on\s+(my\s+)?(schedule|calendar)/i, /my\s+schedule/i, /upcoming\s+(events|meetings)/i]
  },
  {
    intent: IntentType.CREATE_EVENT,
    category: IntentCategory.CALENDAR,
    keywords: ['create event', 'schedule meeting', 'add to calendar', 'set up meeting'],
    regexPatterns: [/create\s+(an?\s+)?event/i, /schedule\s+(a\s+)?meeting/i, /add\s+to\s+calendar/i]
  },
  {
    intent: IntentType.MEETING_OPTIMIZATION,
    category: IntentCategory.CALENDAR,
    keywords: ['meeting optimization', 'optimize meetings', 'too many meetings', 'meeting overload'],
    regexPatterns: [/optimize\s+my\s+meetings/i, /too\s+many\s+meetings/i, /meeting\s+optimization/i]
  },
  
  // Health patterns
  {
    intent: IntentType.HEALTH_TRACKING,
    category: IntentCategory.HEALTH,
    keywords: ['health', 'health tracking', 'wellness', 'health status'],
    regexPatterns: [/my\s+health/i, /health\s+(tracking|status)/i]
  },
  {
    intent: IntentType.EXERCISE_LOG,
    category: IntentCategory.HEALTH,
    keywords: ['exercise', 'workout', 'gym', 'training', 'fitness'],
    regexPatterns: [/log\s+(my\s+)?(exercise|workout)/i, /exercise\s+log/i]
  },
  {
    intent: IntentType.SLEEP_ANALYSIS,
    category: IntentCategory.HEALTH,
    keywords: ['sleep', 'sleep quality', 'sleep tracking', 'rest'],
    regexPatterns: [/my\s+sleep/i, /sleep\s+(analysis|quality|tracking)/i]
  },
  
  // Task patterns
  {
    intent: IntentType.CREATE_TASK,
    category: IntentCategory.TASK,
    keywords: ['create task', 'add task', 'new task', 'remind me'],
    regexPatterns: [/create\s+(a\s+)?task/i, /add\s+(a\s+)?task/i, /remind\s+me\s+to/i]
  },
  {
    intent: IntentType.TASK_PRIORITIZATION,
    category: IntentCategory.TASK,
    keywords: ['my tasks', 'task list', 'prioritize', 'what should i do'],
    regexPatterns: [/my\s+tasks/i, /task\s+(list|priority)/i, /what\s+should\s+i\s+do/i]
  },
  
  // General patterns
  {
    intent: IntentType.GREETING,
    category: IntentCategory.GENERAL,
    keywords: ['hello', 'hi', 'hey', 'good morning', 'good afternoon', 'good evening', 'start'],
    regexPatterns: [/^(hi|hello|hey|g'day)/i, /good\s+(morning|afternoon|evening)/i]
  },
  {
    intent: IntentType.FAREWELL,
    category: IntentCategory.GENERAL,
    keywords: ['bye', 'goodbye', 'see you', 'later', 'exit', 'quit'],
    regexPatterns: [/^(bye|goodbye|see\s+you)/i, /talk\s+to\s+you\s+later/i]
  },
  {
    intent: IntentType.HELP_REQUEST,
    category: IntentCategory.HELP,
    keywords: ['help', 'what can you do', 'commands', 'how to use', 'support'],
    regexPatterns: [/help/i, /what\s+can\s+you\s+do/i, /show\s+commands/i]
  },
  {
    intent: IntentType.THANK_YOU,
    category: IntentCategory.GENERAL,
    keywords: ['thank', 'thanks', 'appreciate', 'great', 'awesome'],
    regexPatterns: [/thank\s+you/i, /thanks\s+(a\s+)?lot/i, /i\s+appreciate/i]
  },
  {
    intent: IntentType.CHIT_CHAT,
    category: IntentCategory.GENERAL,
    keywords: ['how are you', 'tell me a joke', 'fun fact'],
    regexPatterns: [/how\s+are\s+you/i, /what\s*'?\s*s?\s+up/i, /tell\s+me\s+(a\s+)?(joke|story)/i]
  }
];

/**
 * Intent classification service configuration
 */
export interface IntentClassifierConfig {
  /** Confidence threshold for intent detection */
  confidenceThreshold: number;
  /** Maximum number of intents to detect */
  maxIntents: number;
  /** Multi-intent detection threshold */
  multiIntentThreshold: number;
  /** Custom intent mappings */
  customIntentMappings: CommandIntentMapping[];
  /** Custom intent patterns */
  customPatterns?: IntentPattern[];
}

/**
 * Intent Classification Service
 * 
 * Classifies user input into predefined intent categories using
 * a combination of command parsing, keyword matching, and pattern recognition.
 */
export class IntentClassificationService {
  private config: IntentClassifierConfig;
  private logger: ServiceLogger;
  private patterns: IntentPattern[];
  private commandMappings: Map<string, CommandIntentMapping>;

  constructor(config: IntentClassifierConfig, logger?: ServiceLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
    this.patterns = [...BUILTIN_INTENT_PATTERNS, ...(config.customPatterns || [])];
    this.commandMappings = new Map();
    
    // Register built-in command mappings
    for (const mapping of BUILTIN_COMMAND_MAPPINGS) {
      this.commandMappings.set(mapping.command, mapping);
    }
    
    // Register custom command mappings
    for (const mapping of config.customIntentMappings) {
      this.commandMappings.set(mapping.command, mapping);
    }
  }

  /**
   * Classify intent from user input text
   * 
   * @param text - User input text
   * @returns Intent classification result
   */
  classifyIntent(text: string): IntentResult {
    const startTime = Date.now();
    this.logger.info('Classifying intent', { textLength: text.length });

    // Check for command pattern first (/command args)
    const commandResult = this.extractCommandIntent(text);
    if (commandResult) {
      const duration = Date.now() - startTime;
      this.logger.info('Command intent detected', { duration, intent: commandResult.intent });
      return commandResult;
    }

    // Perform keyword/pattern-based classification
    const intentScores = this.calculateIntentScores(text);
    const sortedIntents = this.sortIntentsByScore(intentScores);
    const result = this.buildIntentResult(text, sortedIntents);

    const duration = Date.now() - startTime;
    this.logger.info('Intent classification completed', {
      duration,
      primaryIntent: result.intent,
      confidence: result.confidence,
      intentCount: result.allIntents.length
    });

    return result;
  }

  /**
   * Classify intent from Telegram command
   * 
   * @param command - Command name (without /)
   * @param args - Command arguments
   * @returns Intent classification result or null if no mapping found
   */
  classifyCommand(command: string, args: string[]): IntentResult | null {
    const mapping = this.commandMappings.get(command.toLowerCase());
    if (!mapping) {
      return null;
    }

    return {
      intent: mapping.intent,
      category: mapping.category,
      confidence: 1.0,
      allIntents: [{ intent: mapping.intent, confidence: 1.0 }],
      inputText: `/${command} ${args.join(' ')}`.trim(),
      processedAt: new Date()
    };
  }

  /**
   * Extract command intent from text if it matches /command pattern
   */
  private extractCommandIntent(text: string): IntentResult | null {
    const commandMatch = text.match(/^\/(\w+)(?:\s+(.*))?$/);
    if (!commandMatch) {
      return null;
    }

    const command = commandMatch[1].toLowerCase();
    const args = commandMatch[2] ? commandMatch[2].split(/\s+/) : [];
    
    return this.classifyCommand(command, args);
  }

  /**
   * Calculate intent scores for all patterns
   */
  private calculateIntentScores(text: string): Map<IntentType, number> {
    const scores = new Map<IntentType, number>();
    const normalizedText = text.toLowerCase().trim();
    const words = normalizedText.split(/\s+/);

    for (const pattern of this.patterns) {
      let score = 0;

      // Keyword matching
      for (const keyword of pattern.keywords) {
        if (normalizedText.includes(keyword.toLowerCase())) {
          // Longer keyword matches get higher scores
          score += Math.min(1, keyword.length / 10);
        }
      }

      // Regex pattern matching
      for (const regex of pattern.regexPatterns) {
        if (regex.test(normalizedText)) {
          score += 1.0;
        }
      }

      // Word overlap scoring
      const keywordWords = pattern.keywords.flatMap(k => k.toLowerCase().split(/\s+/));
      const overlap = words.filter(w => keywordWords.includes(w)).length;
      if (overlap > 0) {
        score += (overlap / Math.max(words.length, keywordWords.length)) * 0.5;
      }

      if (score > 0) {
        scores.set(pattern.intent, Math.min(1, score));
      }
    }

    return scores;
  }

  /**
   * Sort intents by score descending
   */
  private sortIntentsByScore(scores: Map<IntentType, number>): { intent: IntentType; confidence: number }[] {
    return Array.from(scores.entries())
      .map(([intent, confidence]) => ({ intent, confidence }))
      .sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Build intent classification result
   */
  private buildIntentResult(
    text: string,
    sortedIntents: { intent: IntentType; confidence: number }[]
  ): IntentResult {
    if (sortedIntents.length === 0) {
      return {
        intent: IntentType.UNKNOWN,
        category: IntentCategory.UNKNOWN,
        confidence: 0,
        allIntents: [],
        inputText: text,
        processedAt: new Date()
      };
    }

    // Primary intent is the highest scoring one
    const primaryIntent = sortedIntents[0];
    
    // Determine category from intent
    const category = this.getCategoryForIntent(primaryIntent.intent);

    // Filter intents based on thresholds
    const allIntents = sortedIntents
      .filter(i => i.confidence >= this.config.confidenceThreshold)
      .slice(0, this.config.maxIntents);

    // Add multi-intent detection if applicable
    const multiIntents = sortedIntents
      .filter(i => i.confidence >= this.config.multiIntentThreshold && i.confidence < this.config.confidenceThreshold)
      .slice(0, this.config.maxIntents - allIntents.length);

    const finalIntents = [...allIntents, ...multiIntents];

    return {
      intent: primaryIntent.intent,
      category,
      confidence: primaryIntent.confidence,
      allIntents: finalIntents,
      inputText: text,
      processedAt: new Date()
    };
  }

  /**
   * Get category for an intent type
   */
  private getCategoryForIntent(intent: IntentType): IntentCategory {
    // Check command mappings first
    for (const [, mapping] of this.commandMappings) {
      if (mapping.intent === intent) {
        return mapping.category;
      }
    }

    // Default category mapping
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
   * Get configuration
   */
  getConfig(): IntentClassifierConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<IntentClassifierConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Register a custom command mapping
   */
  registerCommandMapping(mapping: CommandIntentMapping): void {
    this.commandMappings.set(mapping.command, mapping);
  }

  /**
   * Register a custom intent pattern
   */
  registerPattern(pattern: IntentPattern): void {
    this.patterns.push(pattern);
  }
}

/**
 * Factory function to create IntentClassificationService
 * 
 * @param config - Intent classifier configuration
 * @param logger - Optional logger instance
 * @returns IntentClassificationService instance
 */
export function createIntentClassificationService(
  config: IntentClassifierConfig,
  logger?: ServiceLogger
): IntentClassificationService {
  return new IntentClassificationService(config, logger);
}

/**
 * Create default intent classifier config from NLP model config
 */
export function createDefaultIntentClassifierConfig(nlpConfig: NLPModelConfig): IntentClassifierConfig {
  return {
    confidenceThreshold: nlpConfig.intentClassification.confidenceThreshold,
    maxIntents: nlpConfig.intentClassification.maxIntents,
    multiIntentThreshold: nlpConfig.intentClassification.multiIntentThreshold,
    customIntentMappings: Object.entries(nlpConfig.intentClassification.customIntentMappings).map(
      ([command, intent]) => ({
        command,
        intent,
        category: IntentCategory.GENERAL,
        description: `Custom mapping for /${command}`
      })
    )
  };
}
