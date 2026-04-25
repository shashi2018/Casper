/**
 * Casper NLP Pipeline - Conversational AI
 * 
 * Natural language response generation with context maintenance,
 * personality-consistent responses, and integration with bot responses.
 * 
 * @module @casper/ml/models/nlp/conversational-ai
 */

import {
  ConversationalResponse,
  IntentType,
  IntentCategory,
  ConversationContext,
  ConversationTurn,
  TurnType,
  NLPModelConfig,
  SentimentPolarity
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
 * Response template
 */
interface ResponseTemplate {
  intent?: IntentType;
  category?: IntentCategory;
  sentiment?: SentimentPolarity;
  templates: string[];
}

/**
 * Built-in response templates
 */
const RESPONSE_TEMPLATES: ResponseTemplate[] = [
  // Greeting responses
  {
    intent: IntentType.GREETING,
    templates: [
      "Hello! I'm Casper, your AI assistant. How can I help you today?",
      "Hi there! What can I do for you?",
      "Hey! Ready to help with your finances, schedule, and more."
    ]
  },
  // Farewell responses
  {
    intent: IntentType.FAREWELL,
    templates: [
      "Goodbye! Have a great day!",
      "See you later! Feel free to come back anytime.",
      "Bye! I'll be here when you need me."
    ]
  },
  // Thank you responses
  {
    intent: IntentType.THANK_YOU,
    templates: [
      "You're welcome! Happy to help.",
      "No problem at all! Let me know if you need anything else.",
      "Glad I could help!"
    ]
  },
  // Help responses
  {
    intent: IntentType.HELP_REQUEST,
    templates: [
      "I can help you with:\n• 💰 Financial queries - check balance, spending analysis, budgets\n• 📅 Calendar management - view schedule, create events\n• 🏃 Health tracking - exercise, sleep, wellness\n• ✅ Task management - create, prioritize tasks\n\nJust ask or use commands like /help for more info!"
    ]
  },
  // Unknown intent fallback
  {
    intent: IntentType.UNKNOWN,
    templates: [
      "I'm not sure I understand. Could you rephrase that?",
      "I didn't quite catch that. Can you try asking differently?",
      "Hmm, I'm not sure about that. Try using a command like /help to see what I can do."
    ]
  },
  // Financial category responses
  {
    category: IntentCategory.FINANCIAL,
    templates: [
      "Let me look into your financial information...",
      "Here's what I found about your finances:",
      "Analyzing your financial data..."
    ]
  },
  // Calendar category responses
  {
    category: IntentCategory.CALENDAR,
    templates: [
      "Checking your schedule...",
      "Here's what's on your calendar:",
      "Looking at your upcoming events..."
    ]
  },
  // Health category responses
  {
    category: IntentCategory.HEALTH,
    templates: [
      "Let me check your health data...",
      "Here's your health summary:",
      "Looking at your wellness information..."
    ]
  },
  // Task category responses
  {
    category: IntentCategory.TASK,
    templates: [
      "Here are your tasks:",
      "Let me show your task list:",
      "Checking your pending tasks..."
    ]
  }
];

/**
 * Conversational AI configuration
 */
export interface ConversationalAIConfig {
  /** Personality settings */
  personality: {
    /** Formality level (0-1) */
    formality: number;
    /** Friendliness level (0-1) */
    friendliness: number;
    /** Humor level (0-1) */
    humor: number;
  };
  /** Maximum conversation history turns */
  maxHistoryTurns: number;
  /** Context TTL in seconds */
  contextTtlSeconds: number;
  /** Fallback response for unknown intents */
  fallbackResponse: string;
}

/**
 * Conversational AI Service
 * 
 * Generates natural language responses with personality,
 * maintains conversation context, and integrates with bot responses.
 */
export class ConversationalAIService {
  private config: ConversationalAIConfig;
  private logger: ServiceLogger;
  private responseTemplates: ResponseTemplate[];

  constructor(config: ConversationalAIConfig, logger?: ServiceLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
    this.responseTemplates = [...RESPONSE_TEMPLATES];
  }

  /**
   * Generate a conversational response
   * 
   * @param intent - Detected intent
   * @param category - Intent category
   * @param context - Conversation context
   * @param sentimentPolarity - User sentiment polarity
   * @param data - Additional data for response
   * @returns Conversational response
   */
  generateResponse(
    intent: IntentType,
    category: IntentCategory,
    context?: ConversationContext,
    sentimentPolarity?: SentimentPolarity,
    data?: Record<string, unknown>
  ): ConversationalResponse {
    const startTime = Date.now();
    this.logger.info('Generating response', { intent, category });

    // Find matching template
    const template = this.findMatchingTemplate(intent, category, sentimentPolarity);
    
    // Generate response text
    let text = this.generateTextFromTemplate(template, intent, category, data);
    
    // Apply personality
    text = this.applyPersonality(text);
    
    // Determine response type
    const responseType = this.determineResponseType(intent, category);
    
    // Generate suggested actions
    const suggestedActions = this.generateSuggestedActions(intent, category, data);
    
    // Build context updates
    const contextUpdates = this.buildContextUpdates(intent, category, data);

    const result: ConversationalResponse = {
      text,
      responseType,
      intent,
      suggestedActions,
      contextUpdates,
      confidence: template ? 0.8 : 0.3,
      generatedAt: new Date()
    };

    const duration = Date.now() - startTime;
    this.logger.info('Response generated', { duration, responseType });

    return result;
  }

  /**
   * Generate a clarification response
   */
  generateClarification(
    questions: string[],
    context?: ConversationContext
  ): ConversationalResponse {
    const question = questions[0] || "Could you provide more details?";
    
    return {
      text: question,
      responseType: 'clarification',
      suggestedActions: questions.slice(1).map((q, i) => ({
        label: q,
        action: `clarification_${i}`,
        payload: { question: q }
      })),
      contextUpdates: { awaitingClarification: true },
      confidence: 0.9,
      generatedAt: new Date()
    };
  }

  /**
   * Generate an error response
   */
  generateErrorResponse(
    errorMessage: string,
    context?: ConversationContext
  ): ConversationalResponse {
    return {
      text: `Sorry, I encountered an error: ${errorMessage}. Please try again.`,
      responseType: 'error',
      confidence: 1.0,
      generatedAt: new Date()
    };
  }

  /**
   * Generate a confirmation response
   */
  generateConfirmation(
    action: string,
    details?: Record<string, unknown>
  ): ConversationalResponse {
    const detailStr = details
      ? `\n\nDetails: ${JSON.stringify(details, null, 2)}`
      : '';
    
    return {
      text: `✅ ${action} completed successfully!${detailStr}`,
      responseType: 'confirmation',
      suggestedActions: [
        { label: 'View Details', action: 'view_details', payload: details },
        { label: 'Go Back', action: 'go_back' }
      ],
      confidence: 1.0,
      generatedAt: new Date()
    };
  }

  /**
   * Create a new conversation context
   */
  createContext(userId: string, conversationId: string): ConversationContext {
    const now = new Date();
    return {
      conversationId,
      userId,
      currentState: 'idle',
      turns: [],
      pendingClarifications: [],
      variables: {},
      lastUpdated: now,
      createdAt: now
    };
  }

  /**
   * Add a turn to conversation context
   */
  addTurn(
    context: ConversationContext,
    content: string,
    type: TurnType,
    metadata?: Record<string, unknown>
  ): ConversationContext {
    const turn: ConversationTurn = {
      turnId: `turn_${Date.now()}`,
      type,
      content,
      timestamp: new Date(),
      metadata
    };

    const updatedTurns = [...context.turns, turn];
    
    // Trim to max history
    const trimmedTurns = updatedTurns.slice(-this.config.maxHistoryTurns);

    return {
      ...context,
      turns: trimmedTurns,
      lastUpdated: new Date()
    };
  }

  /**
   * Check if context is expired
   */
  isContextExpired(context: ConversationContext): boolean {
    const now = new Date();
    const ttlMs = this.config.contextTtlSeconds * 1000;
    return (now.getTime() - context.lastUpdated.getTime()) >= ttlMs;
  }

  /**
   * Find matching response template
   */
  private findMatchingTemplate(
    intent: IntentType,
    category: IntentCategory,
    sentiment?: SentimentPolarity
  ): ResponseTemplate | undefined {
    // Try exact intent match first
    const intentMatch = this.responseTemplates.find(t => t.intent === intent);
    if (intentMatch) return intentMatch;

    // Try category match
    const categoryMatch = this.responseTemplates.find(t => t.category === category);
    if (categoryMatch) return categoryMatch;

    // Try sentiment-based response
    if (sentiment) {
      const sentimentMatch = this.responseTemplates.find(t => t.sentiment === sentiment);
      if (sentimentMatch) return sentimentMatch;
    }

    // Return undefined for fallback
    return undefined;
  }

  /**
   * Generate text from template
   */
  private generateTextFromTemplate(
    template: ResponseTemplate | undefined,
    intent: IntentType,
    category: IntentCategory,
    data?: Record<string, unknown>
  ): string {
    if (template && template.templates.length > 0) {
      // Random selection from templates
      const idx = Math.floor(Math.random() * template.templates.length);
      return template.templates[idx];
    }

    // Generate default response based on category
    return this.generateDefaultResponse(intent, category, data);
  }

  /**
   * Generate default response when no template matches
   */
  private generateDefaultResponse(
    intent: IntentType,
    category: IntentCategory,
    data?: Record<string, unknown>
  ): string {
    // Check if we have data to present
    if (data && Object.keys(data).length > 0) {
      const dataStr = JSON.stringify(data, null, 2);
      return `Here's what I found:\n\n${dataStr}`;
    }

    // Category-based defaults
    switch (category) {
      case IntentCategory.FINANCIAL:
        return "I can help you with financial queries. Try commands like /balance, /spending, or /budget.";
      case IntentCategory.CALENDAR:
        return "I can help manage your schedule. Try /schedule to see your events.";
      case IntentCategory.HEALTH:
        return "I can track your health metrics. Try /health to get started.";
      case IntentCategory.TASK:
        return "I can help manage your tasks. Try /tasks to see your list.";
      case IntentCategory.HELP:
        return "I'm here to help! Use /help to see all available commands.";
      default:
        return this.config.fallbackResponse;
    }
  }

  /**
   * Apply personality to response text
   */
  private applyPersonality(text: string): string {
    let result = text;

    // Apply formality
    if (this.config.personality.formality < 0.3) {
      // Informal: add contractions, casual language
      result = result.replace('I am', "I'm")
        .replace('do not', "don't")
        .replace('cannot', "can't");
    } else if (this.config.personality.formality > 0.7) {
      // Formal: use complete forms
      result = result.replace(/I'm/g, 'I am')
        .replace(/don't/g, 'do not')
        .replace(/can't/g, 'cannot');
    }

    // Apply friendliness
    if (this.config.personality.friendliness > 0.7) {
      // Add friendly emoji or exclamation
      if (!result.includes('!')) {
        result = result.replace(/\.$/, '!');
      }
    }

    // Apply humor (subtle)
    if (this.config.personality.humor > 0.5 && Math.random() > 0.7) {
      const humorAdditions = [
        "\n\n*beep boop* AI at your service! 🤖",
        "\n\nYour friendly neighborhood AI 🦸",
        "\n\n*whirrs thoughtfully* 🤔"
      ];
      result += humorAdditions[Math.floor(Math.random() * humorAdditions.length)];
    }

    return result;
  }

  /**
   * Determine response type
   */
  private determineResponseType(
    intent: IntentType,
    category: IntentCategory
  ): 'answer' | 'clarification' | 'confirmation' | 'error' | 'fallback' {
    if (intent === IntentType.UNKNOWN) return 'fallback';
    if (intent === IntentType.HELP_REQUEST) return 'answer';
    if (intent === IntentType.GREETING || intent === IntentType.FAREWELL) return 'answer';
    return 'answer';
  }

  /**
   * Generate suggested actions
   */
  private generateSuggestedActions(
    intent: IntentType,
    category: IntentCategory,
    data?: Record<string, unknown>
  ): { label: string; action: string; payload?: Record<string, unknown> }[] {
    const actions: { label: string; action: string; payload?: Record<string, unknown> }[] = [];

    switch (intent) {
      case IntentType.HELP_REQUEST:
        actions.push(
          { label: '💰 Finances', action: 'category_financial' },
          { label: '📅 Calendar', action: 'category_calendar' },
          { label: '🏃 Health', action: 'category_health' },
          { label: '✅ Tasks', action: 'category_task' }
        );
        break;
      case IntentType.SPENDING_ANALYSIS:
        actions.push(
          { label: 'This Week', action: 'period_week' },
          { label: 'This Month', action: 'period_month' },
          { label: 'This Year', action: 'period_year' }
        );
        break;
      case IntentType.SCHEDULE_QUERY:
        actions.push(
          { label: 'Today', action: 'date_today' },
          { label: 'This Week', action: 'date_week' },
          { label: 'Create Event', action: 'create_event' }
        );
        break;
    }

    return actions;
  }

  /**
   * Build context updates
   */
  private buildContextUpdates(
    intent: IntentType,
    category: IntentCategory,
    data?: Record<string, unknown>
  ): Record<string, unknown> {
    return {
      lastIntent: intent,
      lastCategory: category,
      lastData: data
    };
  }

  /**
   * Register custom response template
   */
  registerTemplate(template: ResponseTemplate): void {
    this.responseTemplates.push(template);
  }

  /**
   * Get configuration
   */
  getConfig(): ConversationalAIConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<ConversationalAIConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

/**
 * Factory function to create ConversationalAIService
 */
export function createConversationalAIService(
  config: ConversationalAIConfig,
  logger?: ServiceLogger
): ConversationalAIService {
  return new ConversationalAIService(config, logger);
}

/**
 * Create default conversational AI config from NLP model config
 */
export function createDefaultConversationalAIConfig(nlpConfig: NLPModelConfig): ConversationalAIConfig {
  return {
    personality: nlpConfig.conversationalAI.personality,
    maxHistoryTurns: nlpConfig.conversationalAI.maxHistoryTurns,
    contextTtlSeconds: nlpConfig.conversationalAI.contextTtlSeconds,
    fallbackResponse: nlpConfig.conversationalAI.fallbackResponse
  };
}
