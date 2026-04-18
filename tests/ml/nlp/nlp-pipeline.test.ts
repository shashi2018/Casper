/**
 * Casper NLP Pipeline - Unit Tests
 *
 * Comprehensive unit tests for the NLP pipeline components.
 *
 * @module @casper/tests/ml/nlp
 */

import {
  NLPModelType,
  IntentType,
  IntentCategory,
  SentimentPolarity,
  EmotionType,
  SummaryType,
  SummaryLength,
  EntityType,
  DEFAULT_NLP_CONFIG,
  BUILTIN_COMMAND_MAPPINGS,
  buildNLPModelConfig,
  validateNLPModelConfig,
  createConservativePreset,
  createAggressivePreset,
  createBalancedPreset,
  IntentClassificationService,
  createIntentClassificationService,
  createDefaultIntentClassifierConfig,
  SentimentAnalysisService,
  createSentimentAnalysisService,
  createDefaultSentimentAnalyzerConfig,
  ContentSummarizationService,
  createContentSummarizationService,
  createDefaultContentSummarizerConfig,
  QueryUnderstandingService,
  createQueryUnderstandingService,
  createDefaultQueryProcessorConfig,
  ConversationalAIService,
  createConversationalAIService,
  createDefaultConversationalAIConfig,
  NLPService,
  createNLPService,
  TurnType
} from '../../../src/ml/models/nlp';

// Mock logger for tests
const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
};

describe('NLP Types', () => {
  describe('DEFAULT_NLP_CONFIG', () => {
    it('should have valid default configuration', () => {
      expect(DEFAULT_NLP_CONFIG.intentClassification.enabled).toBe(true);
      expect(DEFAULT_NLP_CONFIG.sentimentAnalysis.enabled).toBe(true);
      expect(DEFAULT_NLP_CONFIG.contentSummarization.enabled).toBe(true);
      expect(DEFAULT_NLP_CONFIG.queryUnderstanding.enabled).toBe(true);
      expect(DEFAULT_NLP_CONFIG.conversationalAI.enabled).toBe(true);
    });

    it('should have valid thresholds', () => {
      const { thresholds } = DEFAULT_NLP_CONFIG.sentimentAnalysis;
      expect(thresholds.veryNegative).toBeLessThan(thresholds.negative);
      expect(thresholds.negative).toBeLessThan(0);
      expect(thresholds.positive).toBeGreaterThan(0);
      expect(thresholds.positive).toBeLessThan(thresholds.veryPositive);
    });
  });

  describe('BUILTIN_COMMAND_MAPPINGS', () => {
    it('should have mappings for all major categories', () => {
      const categories = new Set(BUILTIN_COMMAND_MAPPINGS.map(m => m.category));
      expect(categories.has(IntentCategory.FINANCIAL)).toBe(true);
      expect(categories.has(IntentCategory.CALENDAR)).toBe(true);
      expect(categories.has(IntentCategory.HEALTH)).toBe(true);
      expect(categories.has(IntentCategory.GENERAL)).toBe(true);
      expect(categories.has(IntentCategory.TASK)).toBe(true);
    });
  });
});

describe('NLP Configuration', () => {
  describe('buildNLPModelConfig', () => {
    it('should build config with defaults', () => {
      const config = buildNLPModelConfig();
      expect(config.intentClassification.enabled).toBe(true);
      expect(config.sentimentAnalysis.enabled).toBe(true);
    });

    it('should apply overrides', () => {
      const config = buildNLPModelConfig({
        intentClassification: {
          confidenceThreshold: 0.9
        } as any
      });
      expect(config.intentClassification.confidenceThreshold).toBe(0.9);
    });
  });

  describe('validateNLPModelConfig', () => {
    it('should validate default config', () => {
      const config = buildNLPModelConfig();
      const errors = validateNLPModelConfig(config);
      expect(errors).toHaveLength(0);
    });

    it('should detect invalid confidence threshold', () => {
      const config = buildNLPModelConfig({
        intentClassification: {
          confidenceThreshold: 1.5
        } as any
      });
      const errors = validateNLPModelConfig(config);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0]).toContain('confidenceThreshold');
    });

    it('should detect invalid sentiment thresholds', () => {
      const config = buildNLPModelConfig({
        sentimentAnalysis: {
          thresholds: {
            veryNegative: -0.3,
            negative: -0.5,
            positive: 0.3,
            veryPositive: 0.8
          }
        } as any
      });
      const errors = validateNLPModelConfig(config);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('Configuration Presets', () => {
    it('should create conservative preset', () => {
      const preset = createConservativePreset();
      expect(preset.intentClassification?.confidenceThreshold).toBe(0.85);
    });

    it('should create aggressive preset', () => {
      const preset = createAggressivePreset();
      expect(preset.intentClassification?.confidenceThreshold).toBe(0.5);
    });

    it('should create balanced preset', () => {
      const preset = createBalancedPreset();
      expect(preset.intentClassification?.confidenceThreshold).toBe(0.7);
    });
  });
});

describe('IntentClassificationService', () => {
  let service: IntentClassificationService;

  beforeEach(() => {
    service = createIntentClassificationService(
      createDefaultIntentClassifierConfig(DEFAULT_NLP_CONFIG),
      mockLogger
    );
  });

  describe('classifyCommand', () => {
    it('should classify known commands', () => {
      const result = service.classifyCommand('balance', []);
      expect(result).not.toBeNull();
      expect(result!.intent).toBe(IntentType.CHECK_BALANCE);
      expect(result!.category).toBe(IntentCategory.FINANCIAL);
      expect(result!.confidence).toBe(1.0);
    });

    it('should classify spending command', () => {
      const result = service.classifyCommand('spending', ['last', 'month']);
      expect(result).not.toBeNull();
      expect(result!.intent).toBe(IntentType.SPENDING_ANALYSIS);
    });

    it('should return null for unknown commands', () => {
      const result = service.classifyCommand('unknowncommand', []);
      expect(result).toBeNull();
    });
  });

  describe('classifyIntent', () => {
    it('should classify command-style input', () => {
      const result = service.classifyIntent('/balance');
      expect(result.intent).toBe(IntentType.CHECK_BALANCE);
      expect(result.confidence).toBe(1.0);
    });

    it('should classify greeting text', () => {
      const result = service.classifyIntent('Hello there!');
      expect(result.intent).toBe(IntentType.GREETING);
      expect(result.category).toBe(IntentCategory.GENERAL);
    });

    it('should classify spending query', () => {
      const result = service.classifyIntent('How much did I spend last month?');
      expect(result.intent).toBe(IntentType.SPENDING_ANALYSIS);
    });

    it('should classify help request', () => {
      const result = service.classifyIntent('Can you help me?');
      expect(result.intent).toBe(IntentType.HELP_REQUEST);
    });

    it('should classify thank you', () => {
      const result = service.classifyIntent('Thank you very much!');
      expect(result.intent).toBe(IntentType.THANK_YOU);
    });

    it('should return UNKNOWN for unrecognizable input', () => {
      const result = service.classifyIntent('xyzabc123');
      expect(result.intent).toBe(IntentType.UNKNOWN);
      expect(result.confidence).toBe(0);
    });

    it('should detect multiple intents when applicable', () => {
      const result = service.classifyIntent('Hello, show me my spending');
      expect(result.allIntents.length).toBeGreaterThan(0);
    });
  });
});

describe('SentimentAnalysisService', () => {
  let service: SentimentAnalysisService;

  beforeEach(() => {
    service = createSentimentAnalysisService(
      createDefaultSentimentAnalyzerConfig(DEFAULT_NLP_CONFIG),
      mockLogger
    );
  });

  describe('analyzeSentiment', () => {
    it('should detect positive sentiment', () => {
      const result = service.analyzeSentiment('I love this feature, it is amazing!');
      expect(result.polarity).toBe(SentimentPolarity.VERY_POSITIVE);
      expect(result.score).toBeGreaterThan(0);
    });

    it('should detect negative sentiment', () => {
      const result = service.analyzeSentiment('This is terrible and broken');
      expect(result.polarity).toBe(SentimentPolarity.NEGATIVE);
      expect(result.score).toBeLessThan(0);
    });

    it('should detect neutral sentiment', () => {
      const result = service.analyzeSentiment('The sky is blue');
      expect(result.polarity).toBe(SentimentPolarity.NEUTRAL);
    });

    it('should detect emotions', () => {
      const result = service.analyzeSentiment('I am so happy and grateful!');
      expect(result.emotions.length).toBeGreaterThan(0);
      expect(result.primaryEmotion).toBeDefined();
    });

    it('should handle negation', () => {
      const positiveResult = service.analyzeSentiment('This is good');
      const negatedResult = service.analyzeSentiment('This is not good');
      expect(negatedResult.score).toBeLessThan(positiveResult.score);
    });

    it('should handle intensifiers', () => {
      const normalResult = service.analyzeSentiment('This is good');
      const intensifiedResult = service.analyzeSentiment('This is very good');
      expect(Math.abs(intensifiedResult.score)).toBeGreaterThanOrEqual(Math.abs(normalResult.score));
    });

    it('should track sentiment change with context', () => {
      const context = {
        conversationId: 'test-conv',
        userId: 'user-1',
        currentState: 'idle',
        turns: [
          {
            turnId: 'turn-1',
            type: TurnType.USER_INPUT,
            content: 'This is bad',
            timestamp: new Date(),
            sentiment: { polarity: SentimentPolarity.NEGATIVE, score: -0.6, intensity: 0.6, emotions: [], inputText: 'This is bad', processedAt: new Date() }
          }
        ],
        pendingClarifications: [],
        variables: {},
        lastUpdated: new Date(),
        createdAt: new Date()
      };

      const result = service.analyzeSentiment('Actually this is great!', context);
      expect(result.sentimentChange).toBe('improved');
    });
  });
});

describe('ContentSummarizationService', () => {
  let service: ContentSummarizationService;

  beforeEach(() => {
    service = createContentSummarizationService(
      createDefaultContentSummarizerConfig(DEFAULT_NLP_CONFIG),
      mockLogger
    );
  });

  describe('summarize', () => {
    const longContent = `
      The financial markets experienced significant volatility today. 
      Tech stocks led the decline with major indices falling sharply. 
      Investors are concerned about rising interest rates and inflation. 
      The Federal Reserve signaled potential rate hikes in the coming months. 
      Analysts recommend diversification and cautious positioning. 
      Bond yields rose to their highest levels in years. 
      Energy stocks bucked the trend with strong gains. 
      Market experts suggest focusing on defensive sectors. 
      The dollar strengthened against major currencies. 
      Gold prices fell as investors moved to riskier assets.
    `.trim();

    it('should generate extractive summary', () => {
      const result = service.summarize(longContent, SummaryType.EXTRACTIVE, SummaryLength.SHORT);
      expect(result.summaryType).toBe(SummaryType.EXTRACTIVE);
      expect(result.summary.length).toBeLessThan(longContent.length);
      expect(result.compressionRatio).toBeLessThan(1);
    });

    it('should generate abstractive summary', () => {
      const result = service.summarize(longContent, SummaryType.ABSTRACTIVE, SummaryLength.MEDIUM);
      expect(result.summaryType).toBe(SummaryType.ABSTRACTIVE);
      expect(result.summary.length).toBeLessThan(longContent.length);
    });

    it('should extract key points', () => {
      const result = service.summarize(longContent, SummaryType.KEY_POINTS, SummaryLength.SHORT);
      expect(result.keyPoints.length).toBeGreaterThan(0);
      expect(result.keyPoints.length).toBeLessThanOrEqual(3);
    });

    it('should generate bullet points', () => {
      const result = service.summarize(longContent, SummaryType.BULLET_POINTS, SummaryLength.MEDIUM);
      expect(result.summary).toContain('•');
    });

    it('should return original content for short text', () => {
      const result = service.summarize('Short text', SummaryType.EXTRACTIVE, SummaryLength.SHORT);
      expect(result.summary).toBe('Short text');
      expect(result.compressionRatio).toBe(1);
    });

    it('should extract topics', () => {
      const result = service.summarize(longContent);
      expect(result.topics.length).toBeGreaterThan(0);
    });
  });
});

describe('QueryUnderstandingService', () => {
  let service: QueryUnderstandingService;

  beforeEach(() => {
    service = createQueryUnderstandingService(
      createDefaultQueryProcessorConfig(DEFAULT_NLP_CONFIG),
      mockLogger
    );
  });

  describe('processQuery', () => {
    it('should detect intent from query', () => {
      const result = service.processQuery('Show me my balance');
      expect(result.intent).toBe(IntentType.CHECK_BALANCE);
      expect(result.category).toBe(IntentCategory.FINANCIAL);
    });

    it('should extract date entities', () => {
      const result = service.processQuery('Show transactions from 01/15/2024');
      const dateEntity = result.entities.find(e => e.type === EntityType.DATE);
      expect(dateEntity).toBeDefined();
    });

    it('should extract money entities', () => {
      const result = service.processQuery('Show expenses over $500');
      const moneyEntity = result.entities.find(e => e.type === EntityType.MONEY);
      expect(moneyEntity).toBeDefined();
      expect(moneyEntity?.value).toBe(500);
    });

    it('should extract percentage entities', () => {
      const result = service.processQuery('Show returns above 15%');
      const pctEntity = result.entities.find(e => e.type === EntityType.PERCENTAGE);
      expect(pctEntity).toBeDefined();
    });

    it('should build parameters from entities', () => {
      const result = service.processQuery('Show expenses over $100 last week');
      expect(result.parameters).toBeDefined();
    });

    it('should generate clarifications for ambiguous queries', () => {
      const result = service.processQuery('Show me');
      expect(result.ambiguityScore).toBeGreaterThan(0);
    });
  });
});

describe('ConversationalAIService', () => {
  let service: ConversationalAIService;

  beforeEach(() => {
    service = createConversationalAIService(
      createDefaultConversationalAIConfig(DEFAULT_NLP_CONFIG),
      mockLogger
    );
  });

  describe('generateResponse', () => {
    it('should generate greeting response', () => {
      const context = service.createContext('user-1', 'conv-1');
      const response = service.generateResponse(
        IntentType.GREETING,
        IntentCategory.GENERAL,
        context
      );
      expect(response.text.length).toBeGreaterThan(0);
      expect(response.responseType).toBe('answer');
    });

    it('should generate help response', () => {
      const context = service.createContext('user-1', 'conv-1');
      const response = service.generateResponse(
        IntentType.HELP_REQUEST,
        IntentCategory.HELP,
        context
      );
      expect(response.text.length).toBeGreaterThan(0);
    });

    it('should generate fallback for unknown intent', () => {
      const context = service.createContext('user-1', 'conv-1');
      const response = service.generateResponse(
        IntentType.UNKNOWN,
        IntentCategory.UNKNOWN,
        context
      );
      expect(response.responseType).toBe('fallback');
    });
  });

  describe('generateClarification', () => {
    it('should generate clarification response', () => {
      const response = service.generateClarification(['What time period?', 'Which category?']);
      expect(response.responseType).toBe('clarification');
      expect(response.suggestedActions?.length).toBeGreaterThan(0);
    });
  });

  describe('generateConfirmation', () => {
    it('should generate confirmation response', () => {
      const response = service.generateConfirmation('Task created', { taskId: '123' });
      expect(response.responseType).toBe('confirmation');
      expect(response.text).toContain('completed successfully');
    });
  });

  describe('generateErrorResponse', () => {
    it('should generate error response', () => {
      const response = service.generateErrorResponse('Something went wrong');
      expect(response.responseType).toBe('error');
      expect(response.text).toContain('error');
    });
  });

  describe('Context Management', () => {
    it('should create new context', () => {
      const context = service.createContext('user-1', 'conv-1');
      expect(context.userId).toBe('user-1');
      expect(context.turns).toHaveLength(0);
    });

    it('should add turns to context', () => {
      const context = service.createContext('user-1', 'conv-1');
      const updated = service.addTurn(context, 'Hello', TurnType.USER_INPUT);
      expect(updated.turns).toHaveLength(1);
      expect(updated.turns[0].content).toBe('Hello');
    });

    it('should trim context to max history', () => {
      const config = createDefaultConversationalAIConfig(DEFAULT_NLP_CONFIG);
      config.maxHistoryTurns = 2;
      const smallService = createConversationalAIService(config);
      
      let context = smallService.createContext('user-1', 'conv-1');
      context = smallService.addTurn(context, 'Turn 1', TurnType.USER_INPUT);
      context = smallService.addTurn(context, 'Turn 2', TurnType.USER_INPUT);
      context = smallService.addTurn(context, 'Turn 3', TurnType.USER_INPUT);
      
      expect(context.turns).toHaveLength(2);
    });

    it('should detect expired context', () => {
      const config = createDefaultConversationalAIConfig(DEFAULT_NLP_CONFIG);
      config.contextTtlSeconds = 0; // Immediate expiry
      const smallService = createConversationalAIService(config);
      
      const context = smallService.createContext('user-1', 'conv-1');
      expect(smallService.isContextExpired(context)).toBe(true);
    });
  });
});

describe('NLPService', () => {
  let service: NLPService;

  beforeEach(() => {
    service = createNLPService({}, mockLogger);
  });

  describe('processInput', () => {
    it('should process natural language input', async () => {
      const result = await service.processInput({
        userId: 'user-1',
        text: 'Hello',
        analysisTypes: [
          NLPModelType.INTENT_CLASSIFICATION,
          NLPModelType.SENTIMENT_ANALYSIS,
          NLPModelType.QUERY_UNDERSTANDING,
          NLPModelType.CONVERSATIONAL_AI
        ]
      });

      expect(result.userId).toBe('user-1');
      expect(result.intentResult).toBeDefined();
      expect(result.conversationalResponse).toBeDefined();
      expect(result.metadata.modelsUsed.length).toBeGreaterThan(0);
    });

    it('should maintain conversation context', async () => {
      await service.processInput({
        userId: 'user-2',
        text: 'Hello',
        analysisTypes: [NLPModelType.INTENT_CLASSIFICATION]
      });

      const result = await service.processInput({
        userId: 'user-2',
        text: 'How is my spending?',
        analysisTypes: [NLPModelType.INTENT_CLASSIFICATION]
      });

      expect(result.updatedContext).toBeDefined();
    });
  });

  describe('processCommand', () => {
    it('should process valid commands', async () => {
      const result = await service.processCommand('balance', [], 'user-1');
      expect(result.intentResult).toBeDefined();
      expect(result.intentResult?.intent).toBe(IntentType.CHECK_BALANCE);
    });

    it('should handle unknown commands', async () => {
      const result = await service.processCommand('unknowncmd', [], 'user-1');
      expect(result.intentResult?.intent).toBe(IntentType.UNKNOWN);
    });
  });

  describe('summarizeContent', () => {
    it('should summarize content', () => {
      const content = 'This is a test. '.repeat(20);
      const result = service.summarizeContent(content, 'user-1');
      expect(result.summary.length).toBeLessThan(content.length);
    });
  });

  describe('Context Management', () => {
    it('should get context for user', () => {
      const context = service.getContext('user-1');
      expect(context).toBeUndefined(); // No context yet
    });

    it('should clear context', async () => {
      await service.processInput({
        userId: 'user-3',
        text: 'Hello',
        analysisTypes: [NLPModelType.INTENT_CLASSIFICATION]
      });

      expect(service.getContext('user-3')).toBeDefined();
      service.clearContext('user-3');
      expect(service.getContext('user-3')).toBeUndefined();
    });
  });

  describe('Component Access', () => {
    it('should provide access to component services', () => {
      expect(service.getIntentClassifier()).toBeDefined();
      expect(service.getSentimentAnalyzer()).toBeDefined();
      expect(service.getContentSummarizer()).toBeDefined();
      expect(service.getQueryProcessor()).toBeDefined();
      expect(service.getConversationalAI()).toBeDefined();
    });
  });
});
