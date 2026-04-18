/**
 * Casper Transaction Categorization Engine - Unit Tests
 *
 * Comprehensive test suite for the categorization engine.
 */

import {
  createCategorizationEngine,
  createMLCategorizer,
  createRuleEngine,
  createConfidenceScorer,
  createCategoryManager,
  createFeedbackCollector,
  createPatternAnalyzer,
  DefaultCategoryTemplate,
  DEFAULT_CATEGORIZATION_RULES,
  normalizeText,
  tokenize,
  extractFeatures,
  buildVocabulary,
  calculateTFIDF,
  validateCategory,
  validateRule,
  validateFeedback,
  cleanTransactionDescription,
  extractMerchantName,
  calculateTextSimilarity
} from '../../../src/financial/categorization';
import { MLCategorizer } from '../../../src/financial/categorization/models/ml-categorizer';
import { RuleEngine } from '../../../src/financial/categorization/models/rule-engine';
import { ConfidenceScorer } from '../../../src/financial/categorization/models/confidence-scorer';
import { CategoryManager } from '../../../src/financial/categorization/services/category-manager';
import { FeedbackCollector } from '../../../src/financial/categorization/services/feedback-collector';
import { PatternAnalyzer } from '../../../src/financial/categorization/services/pattern-analyzer';

// Mock Plaid transaction
function createMockTransaction(overrides: Partial<import('../../../src/integrations/plaid/types').PlaidTransaction> = {}): import('../../../src/integrations/plaid/types').PlaidTransaction {
  return {
    transaction_id: 'tx_test_123',
    account_id: 'acc_test_123',
    item_id: 'item_test_123',
    amount: 25.50,
    iso_currency_code: 'USD',
    transaction_type: 'purchase' as import('../../../src/integrations/plaid/types').PlaidTransactionType,
    pending: false,
    name: 'Starbucks Store #1234',
    merchant_name: 'Starbucks',
    original_description: 'POS Purchase Starbucks Store #1234',
    date: '2024-01-15',
    category: ['Food and Drink', 'Restaurants'],
    personal_finance_category: {
      primary: 'GENERAL_MERCHANDISE',
      detailed: 'dining'
    },
    ...overrides
  };
}

describe('Text Processor', () => {
  describe('normalizeText', () => {
    it('should convert text to lowercase', () => {
      expect(normalizeText('Hello World')).toBe('hello world');
    });

    it('should trim whitespace', () => {
      expect(normalizeText('  hello  ')).toBe('hello');
    });

    it('should remove extra spaces', () => {
      expect(normalizeText('hello   world')).toBe('hello world');
    });

    it('should remove special characters when enabled', () => {
      expect(normalizeText('hello@world!', { removeSpecialChars: true })).toBe('hello world');
    });
  });

  describe('cleanTransactionDescription', () => {
    it('should clean POS purchase descriptions', () => {
      const cleaned = cleanTransactionDescription('POS Purchase Starbucks Store #1234');
      expect(cleaned).toContain('starbucks');
    });

    it('should remove trailing numbers', () => {
      const cleaned = cleanTransactionDescription('Amazon Purchase 12345');
      expect(cleaned).toContain('amazon');
    });
  });

  describe('tokenize', () => {
    it('should split text into tokens', () => {
      const tokens = tokenize('hello world test');
      expect(tokens).toContain('hello');
      expect(tokens).toContain('world');
      expect(tokens).toContain('test');
    });

    it('should remove stop words', () => {
      const tokens = tokenize('the quick brown fox');
      expect(tokens).not.toContain('the');
      expect(tokens).toContain('quick');
    });

    it('should filter short tokens', () => {
      const tokens = tokenize('a an the hello');
      expect(tokens).not.toContain('a');
      expect(tokens).not.toContain('an');
      expect(tokens).toContain('hello');
    });
  });

  describe('extractFeatures', () => {
    it('should extract unigrams and bigrams', () => {
      const features = extractFeatures('hello world test');
      expect(features.length).toBeGreaterThan(0);
    });
  });

  describe('buildVocabulary', () => {
    it('should build vocabulary from texts', () => {
      const vocab = buildVocabulary(['hello world', 'hello test', 'world test']);
      expect(vocab.size).toBeGreaterThan(0);
      expect(vocab.has('hello')).toBe(true);
    });

    it('should respect minimum frequency', () => {
      const vocab = buildVocabulary(['hello world', 'hello test'], 2);
      expect(vocab.has('hello')).toBe(true);
      expect(vocab.has('world')).toBe(false);
    });
  });

  describe('extractMerchantName', () => {
    it('should extract merchant from description', () => {
      const merchant = extractMerchantName('POS Purchase Starbucks Store #1234');
      expect(merchant).toBeTruthy();
    });
  });

  describe('calculateTextSimilarity', () => {
    it('should return 1 for identical texts', () => {
      expect(calculateTextSimilarity('hello world', 'hello world')).toBe(1);
    });

    it('should return 0 for completely different texts', () => {
      expect(calculateTextSimilarity('hello world', 'xyz abc')).toBe(0);
    });

    it('should return partial similarity for overlapping texts', () => {
      const similarity = calculateTextSimilarity('hello world', 'hello test');
      expect(similarity).toBeGreaterThan(0);
      expect(similarity).toBeLessThan(1);
    });
  });
});

describe('ML Categorizer', () => {
  let categorizer: MLCategorizer;

  beforeEach(() => {
    categorizer = createMLCategorizer();
  });

  it('should initialize with empty model', () => {
    expect(categorizer.isTrained()).toBe(false);
    expect(categorizer.getModel()).toBeNull();
  });

  it('should train on labeled data', () => {
    const transactions = [
      createMockTransaction({ name: 'Starbucks coffee', merchant_name: 'Starbucks', amount: 5.50 }),
      createMockTransaction({ name: 'Whole Foods grocery', merchant_name: 'Whole Foods', amount: 45.00 }),
      createMockTransaction({ name: 'Uber ride', merchant_name: 'Uber', amount: 15.00 }),
      createMockTransaction({ name: 'Netflix subscription', merchant_name: 'Netflix', amount: 15.99 }),
      createMockTransaction({ name: 'Starbucks latte', merchant_name: 'Starbucks', amount: 6.00 }),
    ];
    const labels = ['dining', 'groceries', 'transportation', 'entertainment', 'dining'];

    const accuracy = categorizer.train(transactions, labels, {
      learningRate: 0.1,
      epochs: 50,
      batchSize: 2,
      regularization: 0.001,
      minSamplesPerCategory: 1,
      validationSplit: 0.2,
      earlyStoppingPatience: 10
    });

    expect(categorizer.isTrained()).toBe(true);
    expect(accuracy).toBeGreaterThanOrEqual(0);
    expect(accuracy).toBeLessThanOrEqual(1);
  });

  it('should categorize a transaction after training', () => {
    const transactions = [
      createMockTransaction({ name: 'Starbucks coffee', merchant_name: 'Starbucks', amount: 5.50 }),
      createMockTransaction({ name: 'Whole Foods grocery', merchant_name: 'Whole Foods', amount: 45.00 }),
      createMockTransaction({ name: 'Starbucks latte', merchant_name: 'Starbucks', amount: 6.00 }),
      createMockTransaction({ name: 'Starbucks tea', merchant_name: 'Starbucks', amount: 4.00 }),
      createMockTransaction({ name: 'Starbucks mocha', merchant_name: 'Starbucks', amount: 5.00 }),
    ];
    const labels = ['dining', 'groceries', 'dining', 'dining', 'dining'];

    categorizer.train(transactions, labels, {
      learningRate: 0.1,
      epochs: 100,
      batchSize: 2,
      regularization: 0.001,
      minSamplesPerCategory: 1,
      validationSplit: 0,
      earlyStoppingPatience: 10
    });

    const result = categorizer.categorize(
      createMockTransaction({ name: 'Starbucks cappuccino', merchant_name: 'Starbucks', amount: 5.50 })
    );

    expect(result).not.toBeNull();
    expect(result?.categoryId).toBeDefined();
    expect(result?.confidence).toBeGreaterThan(0);
    expect(result?.confidence).toBeLessThanOrEqual(1);
  });

  it('should return null when not trained', () => {
    const result = categorizer.categorize(createMockTransaction());
    expect(result).toBeNull();
  });

  it('should update model with new data', () => {
    const transactions = [
      createMockTransaction({ name: 'Starbucks coffee', merchant_name: 'Starbucks', amount: 5.50 }),
      createMockTransaction({ name: 'Starbucks latte', merchant_name: 'Starbucks', amount: 6.00 }),
    ];
    const labels = ['dining', 'dining'];

    categorizer.train(transactions, labels, {
      learningRate: 0.1,
      epochs: 50,
      batchSize: 2,
      regularization: 0.001,
      minSamplesPerCategory: 1,
      validationSplit: 0,
      earlyStoppingPatience: 10
    });

    const initialStats = categorizer.getStats();

    categorizer.update(
      [createMockTransaction({ name: 'Starbucks tea', merchant_name: 'Starbucks', amount: 4.00 })],
      ['dining'],
      0.01
    );

    const updatedStats = categorizer.getStats();
    expect(updatedStats?.totalSamples).toBeGreaterThan(initialStats?.totalSamples || 0);
  });
});

describe('Rule Engine', () => {
  let ruleEngine: RuleEngine;

  beforeEach(() => {
    ruleEngine = createRuleEngine();
  });

  it('should start with no rules', () => {
    expect(ruleEngine.getAllRules()).toHaveLength(0);
  });

  it('should add rules', () => {
    ruleEngine.addRule({
      id: 'test_rule',
      name: 'Test Rule',
      description: 'A test rule',
      priority: 1,
      categoryId: 'dining',
      conditions: [
        { field: 'merchant_name' as const, matchType: 'contains' as const, value: 'starbucks', caseInsensitive: true }
      ],
      isActive: true,
      isUserDefined: false,
      matchCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    expect(ruleEngine.getAllRules()).toHaveLength(1);
  });

  it('should evaluate transaction against rules', () => {
    ruleEngine.addRule({
      id: 'test_rule',
      name: 'Test Rule',
      description: 'A test rule',
      priority: 1,
      categoryId: 'dining',
      conditions: [
        { field: 'merchant_name' as const, matchType: 'contains' as const, value: 'starbucks', caseInsensitive: true }
      ],
      isActive: true,
      isUserDefined: false,
      matchCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    const result = ruleEngine.evaluate(
      createMockTransaction({ merchant_name: 'Starbucks' })
    );

    expect(result).not.toBeNull();
    expect(result?.categoryId).toBe('dining');
    expect(result?.confidence).toBe(1.0);
  });

  it('should return null for non-matching transaction', () => {
    ruleEngine.addRule({
      id: 'test_rule',
      name: 'Test Rule',
      description: 'A test rule',
      priority: 1,
      categoryId: 'dining',
      conditions: [
        { field: 'merchant_name' as const, matchType: 'contains' as const, value: 'starbucks', caseInsensitive: true }
      ],
      isActive: true,
      isUserDefined: false,
      matchCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    const result = ruleEngine.evaluate(
      createMockTransaction({ merchant_name: 'Whole Foods' })
    );

    expect(result).toBeNull();
  });

  it('should respect rule priority order', () => {
    ruleEngine.addRules([
      {
        id: 'high_priority',
        name: 'High Priority',
        description: 'High priority rule',
        priority: 1,
        categoryId: 'dining',
        conditions: [
          { field: 'merchant_name' as const, matchType: 'contains' as const, value: 'starbucks', caseInsensitive: true }
        ],
        isActive: true,
        isUserDefined: false,
        matchCount: 0,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 'low_priority',
        name: 'Low Priority',
        description: 'Low priority rule',
        priority: 10,
        categoryId: 'shopping',
        conditions: [
          { field: 'merchant_name' as const, matchType: 'contains' as const, value: 'starbucks', caseInsensitive: true }
        ],
        isActive: true,
        isUserDefined: false,
        matchCount: 0,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ]);

    const result = ruleEngine.evaluate(
      createMockTransaction({ merchant_name: 'Starbucks' })
    );

    expect(result?.categoryId).toBe('dining');
  });

  it('should handle regex conditions', () => {
    ruleEngine.addRule({
      id: 'regex_rule',
      name: 'Regex Rule',
      description: 'A regex rule',
      priority: 1,
      categoryId: 'dining',
      conditions: [
        { field: 'merchant_name' as const, matchType: 'regex' as const, value: 'starbucks|coffee', caseInsensitive: true }
      ],
      isActive: true,
      isUserDefined: false,
      matchCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    const result = ruleEngine.evaluate(
      createMockTransaction({ merchant_name: 'Coffee Shop' })
    );

    expect(result?.categoryId).toBe('dining');
  });

  it('should handle amount conditions', () => {
    ruleEngine.addRule({
      id: 'amount_rule',
      name: 'Amount Rule',
      description: 'A rule based on amount',
      priority: 1,
      categoryId: 'income',
      conditions: [
        { field: 'amount' as const, matchType: 'less_than' as const, value: 0 }
      ],
      isActive: true,
      isUserDefined: false,
      matchCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    const result = ruleEngine.evaluate(
      createMockTransaction({ amount: -1000 })
    );

    expect(result?.categoryId).toBe('income');
  });

  it('should track match counts', () => {
    ruleEngine.addRule({
      id: 'count_rule',
      name: 'Count Rule',
      description: 'A rule to test counting',
      priority: 1,
      categoryId: 'dining',
      conditions: [
        { field: 'merchant_name' as const, matchType: 'contains' as const, value: 'starbucks', caseInsensitive: true }
      ],
      isActive: true,
      isUserDefined: false,
      matchCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    ruleEngine.evaluate(createMockTransaction({ merchant_name: 'Starbucks' }));
    ruleEngine.evaluate(createMockTransaction({ merchant_name: 'Starbucks' }));

    const rule = ruleEngine.getRule('count_rule');
    expect(rule?.matchCount).toBe(2);
  });

  it('should export and import rules', () => {
    const rule = {
      id: 'export_rule',
      name: 'Export Rule',
      description: 'A rule to test export',
      priority: 1,
      categoryId: 'dining',
      conditions: [
        { field: 'merchant_name' as const, matchType: 'contains' as const, value: 'starbucks', caseInsensitive: true }
      ],
      isActive: true,
      isUserDefined: false,
      matchCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    ruleEngine.addRule(rule);
    const exported = ruleEngine.exportRules();
    
    const newEngine = createRuleEngine();
    newEngine.importRules(exported);
    
    expect(newEngine.getAllRules()).toHaveLength(1);
  });
});

describe('Confidence Scorer', () => {
  let scorer: ConfidenceScorer;

  beforeEach(() => {
    scorer = createConfidenceScorer();
  });

  it('should calculate confidence from rule result', () => {
    const confidence = scorer.calculateConfidence(
      null,
      {
        ruleId: 'test',
        categoryId: 'dining',
        confidence: 1.0,
        matchedRule: {} as any,
        matchedConditions: []
      },
      'dining'
    );

    expect(confidence).toBeGreaterThan(0);
  });

  it('should calculate confidence from ML result', () => {
    const confidence = scorer.calculateConfidence(
      {
        categoryId: 'dining',
        confidence: 0.85,
        confidenceLevel: 'high' as any,
        allScores: [{ categoryId: 'dining', score: 0.85 }],
        topFeatures: [],
        modelVersion: '1.0.0'
      },
      null,
      'dining'
    );

    expect(confidence).toBeGreaterThan(0);
  });

  it('should get confidence level from score', () => {
    expect(scorer.getConfidenceLevel(0.95)).toBe('very_high');
    expect(scorer.getConfidenceLevel(0.8)).toBe('high');
    expect(scorer.getConfidenceLevel(0.6)).toBe('medium');
    expect(scorer.getConfidenceLevel(0.4)).toBe('low');
    expect(scorer.getConfidenceLevel(0.2)).toBe('very_low');
  });

  it('should check threshold', () => {
    expect(scorer.meetsThreshold(0.6)).toBe(true);
    expect(scorer.meetsThreshold(0.3)).toBe(false);
  });

  it('should build complete result', () => {
    const result = scorer.buildResult(
      'dining',
      {
        categoryId: 'dining',
        confidence: 0.85,
        confidenceLevel: 'high' as any,
        allScores: [{ categoryId: 'dining', score: 0.85 }, { categoryId: 'groceries', score: 0.1 }],
        topFeatures: [],
        modelVersion: '1.0.0'
      },
      null,
      'ml',
      true,
      2
    );

    expect(result.categoryId).toBe('dining');
    expect(result.confidence).toBeGreaterThan(0);
    expect(result.alternatives).toBeDefined();
  });
});

describe('Category Manager', () => {
  let manager: CategoryManager;

  beforeEach(() => {
    manager = createCategoryManager();
  });

  it('should initialize with default categories', () => {
    manager.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);
    expect(manager.getCategoryCount()).toBeGreaterThan(0);
  });

  it('should create a new category', () => {
    manager.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);
    
    const category = manager.createCategory({
      name: 'Test Category',
      description: 'A test category',
      isDefault: false,
      isActive: true,
      keywords: ['test'],
      merchantPatterns: ['test merchant']
    }, 'user_123');

    expect(category.id).toBe('test_category');
    expect(manager.getCategory('test_category')).toBeDefined();
  });

  it('should update a category', () => {
    manager.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);
    
    const updated = manager.updateCategory('groceries', {
      description: 'Updated description'
    }, 'user_123');

    expect(updated.description).toBe('Updated description');
  });

  it('should delete a non-default category', () => {
    manager.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);
    
    manager.createCategory({
      name: 'Temporary',
      description: 'Temporary category',
      isDefault: false,
      isActive: true,
      keywords: [],
      merchantPatterns: []
    }, 'user_123');

    manager.deleteCategory('temporary', 'user_123');
    expect(manager.getCategory('temporary')).toBeUndefined();
  });

  it('should not delete default categories', () => {
    manager.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);
    
    expect(() => manager.deleteCategory('groceries', 'user_123')).toThrow();
  });

  it('should search categories', () => {
    manager.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);
    
    const results = manager.searchCategories('food');
    expect(results.length).toBeGreaterThan(0);
  });

  it('should get categories by keyword match', () => {
    manager.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);
    
    const results = manager.getCategoriesByKeywordMatch('starbucks coffee');
    expect(results.length).toBeGreaterThan(0);
  });

  it('should export and import categories', () => {
    manager.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);
    
    const exported = manager.exportCategories();
    
    const newManager = createCategoryManager();
    newManager.importCategories(exported, 'user_123');
    
    expect(newManager.getCategoryCount()).toBe(exported.length);
  });

  it('should get audit log', () => {
    manager.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);
    
    manager.createCategory({
      name: 'Audit Test',
      description: 'Test',
      isDefault: false,
      isActive: true,
      keywords: [],
      merchantPatterns: []
    }, 'user_123');

    const log = manager.getAuditLog();
    expect(log.length).toBeGreaterThan(0);
  });
});

describe('Feedback Collector', () => {
  let collector: FeedbackCollector;

  beforeEach(() => {
    collector = createFeedbackCollector();
  });

  it('should submit feedback', async () => {
    const feedback = await collector.submitFeedback({
      userId: 'user_123',
      transactionId: 'tx_456',
      originalCategoryId: 'shopping',
      correctedCategoryId: 'groceries',
      userConfidenceRating: 5,
      comments: 'This was groceries'
    });

    expect(feedback.id).toBeDefined();
    expect(feedback.userId).toBe('user_123');
    expect(feedback.correctedCategoryId).toBe('groceries');
  });

  it('should get user feedback', async () => {
    await collector.submitFeedback({
      userId: 'user_123',
      transactionId: 'tx_456',
      originalCategoryId: 'shopping',
      correctedCategoryId: 'groceries'
    });

    const feedback = await collector.getUserFeedback('user_123');
    expect(feedback.length).toBe(1);
  });

  it('should get statistics', async () => {
    await collector.submitFeedback({
      userId: 'user_123',
      transactionId: 'tx_456',
      originalCategoryId: 'shopping',
      correctedCategoryId: 'groceries',
      userConfidenceRating: 5
    });

    await collector.submitFeedback({
      userId: 'user_123',
      transactionId: 'tx_457',
      originalCategoryId: 'dining',
      userConfidenceRating: 4
    });

    const stats = await collector.getStatistics();
    expect(stats.totalFeedback).toBe(2);
    expect(stats.correctionRate).toBe(0.5);
  });

  it('should validate feedback', async () => {
    await expect(collector.submitFeedback({
      userId: '',
      transactionId: 'tx_456',
      originalCategoryId: 'shopping'
    })).rejects.toThrow();
  });
});

describe('Pattern Analyzer', () => {
  let analyzer: PatternAnalyzer;

  beforeEach(() => {
    analyzer = createPatternAnalyzer();
  });

  it('should analyze spending patterns', () => {
    const transactions = [
      createMockTransaction({ amount: 25, date: '2024-01-01' }),
      createMockTransaction({ amount: 30, date: '2024-01-08' }),
      createMockTransaction({ amount: 28, date: '2024-01-15' }),
      createMockTransaction({ amount: 35, date: '2024-01-22' }),
      createMockTransaction({ amount: 22, date: '2024-01-29' }),
    ];

    const categoryMap = new Map([
      ['dining', { name: 'Dining' }]
    ]);

    const result = analyzer.analyzeSpending(transactions, 'user_123', categoryMap);
    expect(result.userId).toBe('user_123');
    expect(result.totalSpending).toBeGreaterThan(0);
  });

  it('should set and remove budgets', () => {
    analyzer.setBudget({
      categoryId: 'dining',
      budgetedAmount: 200,
      period: 'monthly',
      currency: 'USD'
    });

    analyzer.removeBudget('dining');
  });

  it('should get time series data', () => {
    const transactions = [
      createMockTransaction({ amount: 25, date: '2024-01-01' }),
      createMockTransaction({ amount: 30, date: '2024-01-02' }),
      createMockTransaction({ amount: 28, date: '2024-01-03' }),
    ];

    const data = analyzer.getTimeSeriesData(transactions, 'dining', 'daily');
    expect(data.length).toBeGreaterThan(0);
  });
});

describe('Validation', () => {
  describe('validateCategory', () => {
    it('should validate a valid category', () => {
      const result = validateCategory({
        name: 'Test Category',
        description: 'A test',
        isDefault: false,
        isActive: true,
        keywords: ['test'],
        merchantPatterns: ['test']
      });
      expect(result.valid).toBe(true);
    });

    it('should reject empty name', () => {
      const result = validateCategory({ name: '' });
      expect(result.valid).toBe(false);
    });

    it('should reject invalid color', () => {
      const result = validateCategory({ name: 'Test', color: 'invalid' });
      expect(result.valid).toBe(false);
    });
  });

  describe('validateRule', () => {
    it('should validate a valid rule', () => {
      const result = validateRule({
        name: 'Test Rule',
        categoryId: 'dining',
        priority: 1,
        conditions: [
          { field: 'merchant_name', matchType: 'contains', value: 'test' }
        ]
      });
      expect(result.valid).toBe(true);
    });

    it('should reject rule without conditions', () => {
      const result = validateRule({ name: 'Test', categoryId: 'dining', conditions: [] });
      expect(result.valid).toBe(false);
    });
  });

  describe('validateFeedback', () => {
    it('should validate valid feedback', () => {
      const result = validateFeedback({
        userId: 'user_123',
        transactionId: 'tx_456',
        originalCategoryId: 'dining'
      });
      expect(result.valid).toBe(true);
    });

    it('should reject feedback without required fields', () => {
      const result = validateFeedback({});
      expect(result.valid).toBe(false);
    });
  });
});

describe('Categorization Engine Integration', () => {
  it('should create a complete engine', () => {
    const engine = createCategorizationEngine();
    
    expect(engine.categorization).toBeDefined();
    expect(engine.categories).toBeDefined();
    expect(engine.feedback).toBeDefined();
    expect(engine.patterns).toBeDefined();
    expect(engine.ml).toBeDefined();
    expect(engine.rules).toBeDefined();
    expect(engine.confidence).toBeDefined();
  });

  it('should categorize transactions end-to-end', async () => {
    const engine = createCategorizationEngine();
    engine.categories.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);
    
    const categories = engine.categories.getAllCategories();
    engine.categorization.setCategories(categories);

    // Add some rules
    engine.rules.addRules(DEFAULT_CATEGORIZATION_RULES);

    const result = await engine.categorization.categorize({
      transaction: createMockTransaction({ merchant_name: 'Starbucks', amount: 5.50 }),
      userId: 'user_123',
      useML: true,
      useRules: true,
      includeAlternatives: true
    });

    expect(result.categoryId).toBeDefined();
    expect(result.confidence).toBeGreaterThan(0);
  });
});
