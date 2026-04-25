/**
 * Casper NLP Pipeline - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for the NLP pipeline
 * including intent classification, sentiment analysis, content summarization,
 * query understanding, and conversational AI.
 * 
 * @module @casper/ml/models/nlp/types
 */

/**
 * NLP model types for different analysis approaches
 */
export enum NLPModelType {
  /** Intent classification for bot commands */
  INTENT_CLASSIFICATION = 'intent-classification',
  /** Sentiment analysis for user feedback */
  SENTIMENT_ANALYSIS = 'sentiment-analysis',
  /** Content summarization */
  CONTENT_SUMMARIZATION = 'content-summarization',
  /** Query understanding */
  QUERY_UNDERSTANDING = 'query-understanding',
  /** Conversational AI */
  CONVERSATIONAL_AI = 'conversational-ai'
}

/**
 * Intent categories for bot commands
 */
export enum IntentCategory {
  /** Financial queries and commands */
  FINANCIAL = 'financial',
  /** Calendar and scheduling commands */
  CALENDAR = 'calendar',
  /** Health and wellness commands */
  HEALTH = 'health',
  /** General queries and chit-chat */
  GENERAL = 'general',
  /** Task management commands */
  TASK = 'task',
  /** Settings and configuration */
  SETTINGS = 'settings',
  /** Help and support */
  HELP = 'help',
  /** Unknown or unrecognized intent */
  UNKNOWN = 'unknown'
}

/**
 * Specific intent types within categories
 */
export enum IntentType {
  // Financial intents
  CHECK_BALANCE = 'check_balance',
  SPENDING_ANALYSIS = 'spending_analysis',
  BUDGET_QUERY = 'budget_query',
  TRANSACTION_HISTORY = 'transaction_history',
  INVESTMENT_QUERY = 'investment_query',
  
  // Calendar intents
  SCHEDULE_QUERY = 'schedule_query',
  CREATE_EVENT = 'create_event',
  MODIFY_EVENT = 'modify_event',
  CANCEL_EVENT = 'cancel_event',
  MEETING_OPTIMIZATION = 'meeting_optimization',
  
  // Health intents
  HEALTH_TRACKING = 'health_tracking',
  EXERCISE_LOG = 'exercise_log',
  SLEEP_ANALYSIS = 'sleep_analysis',
  WELLNESS_CHECK = 'wellness_check',
  
  // Task intents
  CREATE_TASK = 'create_task',
  UPDATE_TASK = 'update_task',
  DELETE_TASK = 'delete_task',
  TASK_PRIORITIZATION = 'task_prioritization',
  
  // General intents
  GREETING = 'greeting',
  FAREWELL = 'farewell',
  THANK_YOU = 'thank_you',
  HELP_REQUEST = 'help_request',
  CHIT_CHAT = 'chit_chat',
  
  // Settings intents
  UPDATE_PREFERENCES = 'update_preferences',
  NOTIFICATION_SETTINGS = 'notification_settings',
  
  // Unknown
  UNKNOWN = 'unknown'
}

/**
 * Sentiment polarity classifications
 */
export enum SentimentPolarity {
  /** Very negative sentiment */
  VERY_NEGATIVE = 'very_negative',
  /** Negative sentiment */
  NEGATIVE = 'negative',
  /** Neutral sentiment */
  NEUTRAL = 'neutral',
  /** Positive sentiment */
  POSITIVE = 'positive',
  /** Very positive sentiment */
  VERY_POSITIVE = 'very_positive'
}

/**
 * Emotion types for emotion detection
 */
export enum EmotionType {
  /** Joy/happiness */
  JOY = 'joy',
  /** Anger/frustration */
  ANGER = 'anger',
  /** Sadness */
  SADNESS = 'sadness',
  /** Fear/anxiety */
  FEAR = 'fear',
  /** Surprise */
  SURPRISE = 'surprise',
  /** Disgust */
  DISGUST = 'disgust',
  /** Satisfaction */
  SATISFACTION = 'satisfaction',
  /** Frustration */
  FRUSTRATION = 'frustration',
  /** Confusion */
  CONFUSION = 'confusion',
  /** Gratitude */
  GRATITUDE = 'gratitude'
}

/**
 * Summary type classifications
 */
export enum SummaryType {
  /** Extractive summary using key sentences */
  EXTRACTIVE = 'extractive',
  /** Abstractive summary with generated text */
  ABSTRACTIVE = 'abstractive',
  /** Key points extraction */
  KEY_POINTS = 'key_points',
  /** Bullet point summary */
  BULLET_POINTS = 'bullet_points'
}

/**
 * Summary length options
 */
export enum SummaryLength {
  /** Short summary (1-2 sentences) */
  SHORT = 'short',
  /** Medium summary (3-5 sentences) */
  MEDIUM = 'medium',
  /** Long summary (6-10 sentences) */
  LONG = 'long'
}

/**
 * Entity types for query understanding
 */
export enum EntityType {
  /** Date entity */
  DATE = 'date',
  /** Time entity */
  TIME = 'time',
  /** Date range entity */
  DATE_RANGE = 'date_range',
  /** Monetary amount */
  MONEY = 'money',
  /** Percentage */
  PERCENTAGE = 'percentage',
  /** Category reference */
  CATEGORY = 'category',
  /** Person name */
  PERSON = 'person',
  /** Location */
  LOCATION = 'location',
  /** Organization */
  ORGANIZATION = 'organization',
  /** Event reference */
  EVENT = 'event',
  /** Task reference */
  TASK = 'task',
  /** Number/quantity */
  NUMBER = 'number',
  /** Custom entity */
  CUSTOM = 'custom'
}

/**
 * Conversation turn types
 */
export enum TurnType {
  /** User input turn */
  USER_INPUT = 'user_input',
  /** System response turn */
  SYSTEM_RESPONSE = 'system_response',
  /** System clarification request */
  SYSTEM_CLARIFICATION = 'system_clarification',
  /** User clarification response */
  USER_CLARIFICATION = 'user_clarification'
}

/**
 * Intent classification result
 */
export interface IntentResult {
  /** Detected intent type */
  intent: IntentType;
  /** Intent category */
  category: IntentCategory;
  /** Confidence score (0-1) */
  confidence: number;
  /** All detected intents with scores (for multi-intent) */
  allIntents: {
    intent: IntentType;
    confidence: number;
  }[];
  /** Raw input text */
  inputText: string;
  /** Processing timestamp */
  processedAt: Date;
}

/**
 * Sentiment analysis result
 */
export interface SentimentResult {
  /** Overall sentiment polarity */
  polarity: SentimentPolarity;
  /** Sentiment score (-1 to 1) */
  score: number;
  /** Sentiment intensity (0-1) */
  intensity: number;
  /** Detected emotions with confidence */
  emotions: {
    emotion: EmotionType;
    confidence: number;
  }[];
  /** Primary emotion */
  primaryEmotion?: EmotionType;
  /** Contextual sentiment (considering conversation history) */
  contextualScore?: number;
  /** Sentiment change from previous turn */
  sentimentChange?: 'improved' | 'declined' | 'stable';
  /** Raw input text */
  inputText: string;
  /** Processing timestamp */
  processedAt: Date;
}

/**
 * Content summarization result
 */
export interface SummarizationResult {
  /** Summary type used */
  summaryType: SummaryType;
  /** Generated summary text */
  summary: string;
  /** Key points extracted */
  keyPoints: string[];
  /** Original content length (characters) */
  originalLength: number;
  /** Summary length (characters) */
  summaryLength: number;
  /** Compression ratio */
  compressionRatio: number;
  /** Main topics identified */
  topics: string[];
  /** Processing timestamp */
  processedAt: Date;
}

/**
 * Extracted entity from query
 */
export interface ExtractedEntity {
  /** Entity type */
  type: EntityType;
  /** Entity value (parsed) */
  value: unknown;
  /** Raw text span */
  text: string;
  /** Start position in text */
  startOffset: number;
  /** End position in text */
  endOffset: number;
  /** Confidence in extraction */
  confidence: number;
}

/**
 * Query understanding result
 */
export interface QueryUnderstandingResult {
  /** Detected intent */
  intent: IntentType;
  /** Intent category */
  category: IntentCategory;
  /** Extracted entities */
  entities: ExtractedEntity[];
  /** Query parameters (structured) */
  parameters: Record<string, unknown>;
  /** Ambiguity score (0-1, higher = more ambiguous) */
  ambiguityScore: number;
  /** Clarification questions if ambiguous */
  clarificationQuestions?: string[];
  /** Suggested disambiguations */
  disambiguations?: {
    interpretation: string;
    confidence: number;
  }[];
  /** Context used for understanding */
  contextUsed: Record<string, unknown>;
  /** Raw query text */
  queryText: string;
  /** Processing timestamp */
  processedAt: Date;
}

/**
 * Conversation turn record
 */
export interface ConversationTurn {
  /** Turn ID */
  turnId: string;
  /** Turn type */
  type: TurnType;
  /** Message content */
  content: string;
  /** Timestamp */
  timestamp: Date;
  /** Associated intent (if user turn) */
  intent?: IntentResult;
  /** Associated sentiment (if user turn) */
  sentiment?: SentimentResult;
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Conversation context for maintaining state
 */
export interface ConversationContext {
  /** Conversation/session ID */
  conversationId: string;
  /** User ID */
  userId: string;
  /** Current conversation state */
  currentState: string;
  /** Conversation history */
  turns: ConversationTurn[];
  /** Active intent */
  activeIntent?: IntentType;
  /** Pending clarifications */
  pendingClarifications: string[];
  /** Context variables */
  variables: Record<string, unknown>;
  /** Last updated */
  lastUpdated: Date;
  /** Created at */
  createdAt: Date;
}

/**
 * Conversational AI response
 */
export interface ConversationalResponse {
  /** Response text */
  text: string;
  /** Response type */
  responseType: 'answer' | 'clarification' | 'confirmation' | 'error' | 'fallback';
  /** Associated intent */
  intent?: IntentType;
  /** Suggested actions */
  suggestedActions?: {
    label: string;
    action: string;
    payload?: Record<string, unknown>;
  }[];
  /** Context updates */
  contextUpdates?: Record<string, unknown>;
  /** Confidence in response */
  confidence: number;
  /** Generated at */
  generatedAt: Date;
}

/**
 * NLP analysis request
 */
export interface NLPAnalysisRequest {
  /** User ID */
  userId: string;
  /** Input text to analyze */
  text: string;
  /** Analysis types to perform */
  analysisTypes: NLPModelType[];
  /** Conversation context (if available) */
  conversationContext?: ConversationContext;
  /** Additional parameters */
  parameters?: Record<string, unknown>;
}

/**
 * NLP analysis response
 */
export interface NLPAnalysisResponse {
  /** User ID */
  userId: string;
  /** Intent classification result */
  intentResult?: IntentResult;
  /** Sentiment analysis result */
  sentimentResult?: SentimentResult;
  /** Summarization result (if applicable) */
  summarizationResult?: SummarizationResult;
  /** Query understanding result */
  queryResult?: QueryUnderstandingResult;
  /** Conversational AI response */
  conversationalResponse?: ConversationalResponse;
  /** Updated conversation context */
  updatedContext?: ConversationContext;
  /** Analysis metadata */
  metadata: {
    /** Analysis duration in milliseconds */
    analysisDurationMs: number;
    /** Models used */
    modelsUsed: string[];
    /** Analysis timestamp */
    analyzedAt: Date;
  };
}

/**
 * NLP model configuration
 */
export interface NLPModelConfig {
  /** Intent classification configuration */
  intentClassification: {
    /** Enable intent classification */
    enabled: boolean;
    /** Confidence threshold for intent detection */
    confidenceThreshold: number;
    /** Maximum number of intents to detect */
    maxIntents: number;
    /** Multi-intent detection threshold */
    multiIntentThreshold: number;
    /** Custom intent mappings */
    customIntentMappings: Record<string, IntentType>;
  };
  /** Sentiment analysis configuration */
  sentimentAnalysis: {
    /** Enable sentiment analysis */
    enabled: boolean;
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
  };
  /** Content summarization configuration */
  contentSummarization: {
    /** Enable content summarization */
    enabled: boolean;
    /** Default summary type */
    defaultSummaryType: SummaryType;
    /** Default summary length */
    defaultSummaryLength: SummaryLength;
    /** Maximum content length to summarize */
    maxContentLength: number;
    /** Minimum content length for summarization */
    minContentLength: number;
  };
  /** Query understanding configuration */
  queryUnderstanding: {
    /** Enable query understanding */
    enabled: boolean;
    /** Ambiguity threshold for clarification */
    ambiguityThreshold: number;
    /** Maximum clarifications per query */
    maxClarifications: number;
    /** Enable entity extraction */
    enableEntityExtraction: boolean;
    /** Entity confidence threshold */
    entityConfidenceThreshold: number;
  };
  /** Conversational AI configuration */
  conversationalAI: {
    /** Enable conversational AI */
    enabled: boolean;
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
  };
  /** Vertex AI integration configuration */
  vertexAI: {
    /** Enable Vertex AI integration */
    enabled: boolean;
    /** Vertex AI project ID */
    projectId: string;
    /** Vertex AI region */
    region: string;
    /** Model endpoints */
    endpoints: {
      intentClassification?: string;
      sentimentAnalysis?: string;
      summarization?: string;
      queryUnderstanding?: string;
      conversationalAI?: string;
    };
    /** Request timeout (ms) */
    requestTimeoutMs: number;
    /** Enable caching */
    enableCaching: boolean;
    /** Cache TTL (seconds) */
    cacheTtlSeconds: number;
  };
  /** Rate limiting configuration */
  rateLimiting: {
    /** Enable rate limiting */
    enabled: boolean;
    /** Maximum requests per minute */
    maxRequestsPerMinute: number;
    /** Maximum requests per hour */
    maxRequestsPerHour: number;
  };
  /** Feature flags */
  featureFlags: {
    /** Enable batch processing */
    enableBatchProcessing: boolean;
    /** Enable real-time processing */
    enableRealTimeProcessing: boolean;
    /** Enable debug logging */
    enableDebugLogging: boolean;
  };
}

/**
 * Default NLP model configuration
 */
export const DEFAULT_NLP_CONFIG: NLPModelConfig = {
  intentClassification: {
    enabled: true,
    confidenceThreshold: 0.7,
    maxIntents: 3,
    multiIntentThreshold: 0.5,
    customIntentMappings: {}
  },
  sentimentAnalysis: {
    enabled: true,
    thresholds: {
      veryNegative: -0.95,
      negative: -0.3,
      positive: 0.3,
      veryPositive: 0.8
    },
    enableEmotionDetection: true,
    enableContextualSentiment: true
  },
  contentSummarization: {
    enabled: true,
    defaultSummaryType: SummaryType.ABSTRACTIVE,
    defaultSummaryLength: SummaryLength.MEDIUM,
    maxContentLength: 50000,
    minContentLength: 100
  },
  queryUnderstanding: {
    enabled: true,
    ambiguityThreshold: 0.6,
    maxClarifications: 2,
    enableEntityExtraction: true,
    entityConfidenceThreshold: 0.7
  },
  conversationalAI: {
    enabled: true,
    personality: {
      formality: 0.5,
      friendliness: 0.8,
      humor: 0.3
    },
    maxHistoryTurns: 10,
    contextTtlSeconds: 3600,
    fallbackResponse: "I'm not sure I understand. Could you please rephrase that?"
  },
  vertexAI: {
    enabled: false,
    projectId: '',
    region: 'us-central1',
    endpoints: {},
    requestTimeoutMs: 30000,
    enableCaching: true,
    cacheTtlSeconds: 300
  },
  rateLimiting: {
    enabled: true,
    maxRequestsPerMinute: 60,
    maxRequestsPerHour: 1000
  },
  featureFlags: {
    enableBatchProcessing: true,
    enableRealTimeProcessing: true,
    enableDebugLogging: false
  }
};

/**
 * NLP model metrics
 */
export interface NLPModelMetrics {
  /** Model type */
  modelType: NLPModelType;
  /** Model version */
  version: string;
  /** Accuracy metrics */
  accuracy: {
    /** Intent classification accuracy */
    intentAccuracy?: number;
    /** Sentiment analysis accuracy */
    sentimentAccuracy?: number;
    /** Entity extraction F1 score */
    entityF1Score?: number;
    /** Summary quality score */
    summaryQualityScore?: number;
  };
  /** Performance metrics */
  performance: {
    /** Average processing time (ms) */
    averageProcessingTimeMs: number;
    /** P95 processing time (ms) */
    p95ProcessingTimeMs: number;
    /** P99 processing time (ms) */
  p99ProcessingTimeMs: number;
  };
  /** Model status */
  status: 'ready' | 'loading' | 'degraded' | 'error';
  /** Last updated */
  lastUpdated: Date;
}

/**
 * Telegram command to intent mapping
 */
export interface CommandIntentMapping {
  /** Telegram command */
  command: string;
  /** Mapped intent */
  intent: IntentType;
  /** Intent category */
  category: IntentCategory;
  /** Description */
  description: string;
}

/**
 * Built-in command intent mappings
 */
export const BUILTIN_COMMAND_MAPPINGS: CommandIntentMapping[] = [
  // Financial commands
  { command: 'balance', intent: IntentType.CHECK_BALANCE, category: IntentCategory.FINANCIAL, description: 'Check account balance' },
  { command: 'spending', intent: IntentType.SPENDING_ANALYSIS, category: IntentCategory.FINANCIAL, description: 'View spending analysis' },
  { command: 'budget', intent: IntentType.BUDGET_QUERY, category: IntentCategory.FINANCIAL, description: 'View or manage budget' },
  { command: 'transactions', intent: IntentType.TRANSACTION_HISTORY, category: IntentCategory.FINANCIAL, description: 'View transaction history' },
  { command: 'invest', intent: IntentType.INVESTMENT_QUERY, category: IntentCategory.FINANCIAL, description: 'Investment queries' },
  
  // Calendar commands
  { command: 'schedule', intent: IntentType.SCHEDULE_QUERY, category: IntentCategory.CALENDAR, description: 'View schedule' },
  { command: 'createevent', intent: IntentType.CREATE_EVENT, category: IntentCategory.CALENDAR, description: 'Create calendar event' },
  { command: 'meetings', intent: IntentType.MEETING_OPTIMIZATION, category: IntentCategory.CALENDAR, description: 'Meeting optimization' },
  
  // Health commands
  { command: 'health', intent: IntentType.HEALTH_TRACKING, category: IntentCategory.HEALTH, description: 'Health tracking' },
  { command: 'exercise', intent: IntentType.EXERCISE_LOG, category: IntentCategory.HEALTH, description: 'Exercise logging' },
  { command: 'sleep', intent: IntentType.SLEEP_ANALYSIS, category: IntentCategory.HEALTH, description: 'Sleep analysis' },
  
  // Task commands
  { command: 'task', intent: IntentType.CREATE_TASK, category: IntentCategory.TASK, description: 'Create task' },
  { command: 'tasks', intent: IntentType.TASK_PRIORITIZATION, category: IntentCategory.TASK, description: 'View tasks' },
  
  // General commands
  { command: 'start', intent: IntentType.GREETING, category: IntentCategory.GENERAL, description: 'Start bot' },
  { command: 'help', intent: IntentType.HELP_REQUEST, category: IntentCategory.HELP, description: 'Get help' },
  { command: 'settings', intent: IntentType.UPDATE_PREFERENCES, category: IntentCategory.SETTINGS, description: 'Settings' }
];
