# Casper Transaction Categorization Engine

An intelligent transaction categorization system for the Casper financial management platform. This engine combines machine learning, rule-based processing, and user feedback to automatically categorize financial transactions with high accuracy.

## Features

- **Machine Learning Categorization**: Logistic regression model with TF-IDF features for automatic transaction categorization
- **Rule-Based Engine**: Priority-based rule system for edge cases and specific merchant patterns
- **Confidence Scoring**: Calibrated confidence scores with alternative category suggestions
- **User Feedback Integration**: Collect and use user corrections to improve model accuracy over time
- **Category Management**: Full CRUD operations with hierarchical support, merging, and splitting
- **Spending Pattern Analysis**: Trend detection, anomaly identification, and predictive insights

## Architecture

```
src/financial/categorization/
├── index.ts                 # Main entry point
├── types.ts                 # Type definitions
├── config.ts                # Default categories and rules
├── models/
│   ├── ml-categorizer.ts    # ML model (logistic regression)
│   ├── rule-engine.ts       # Rule-based categorization
│   └── confidence-scorer.ts # Confidence calibration
├── services/
│   ├── categorization-service.ts  # Main orchestrator
│   ├── category-manager.ts        # Category CRUD
│   ├── feedback-collector.ts      # User feedback handling
│   └── pattern-analyzer.ts        # Spending analysis
├── algorithms/
│   ├── spending-patterns.ts       # Pattern detection
│   ├── trend-analysis.ts          # Trend analysis
│   └── anomaly-detection.ts       # Anomaly detection
└── utils/
    ├── feature-extractor.ts       # ML feature extraction
    ├── text-processor.ts          # Text normalization
    └── validation.ts              # Input validation
```

## Quick Start

```typescript
import { createCategorizationEngine, DefaultCategoryTemplate } from '@casper/financial/categorization';

// Create the engine
const engine = createCategorizationEngine();

// Initialize with default categories
engine.categories.initializeWithDefaults(DefaultCategoryTemplate.PERSONAL_FINANCE);

// Set categories for the categorization service
const categories = engine.categories.getAllCategories();
engine.categorization.setCategories(categories);

// Categorize a transaction
const result = await engine.categorization.categorize({
  transaction: plaidTransaction,
  userId: 'user_123',
  useML: true,
  useRules: true,
  includeAlternatives: true
});

console.log(result.categoryName, result.confidence, result.method);
```

## Components

### ML Categorizer

The ML categorizer uses multi-class logistic regression with TF-IDF features extracted from transaction descriptions, merchant names, and metadata.

```typescript
const mlCategorizer = engine.categorization.getMLCategorizer();

// Train with labeled data
const accuracy = mlCategorizer.train(transactions, labels, {
  learningRate: 0.01,
  epochs: 100,
  batchSize: 32,
  regularization: 0.001,
  minSamplesPerCategory: 5,
  validationSplit: 0.2,
  earlyStoppingPatience: 10
});

// Update with new feedback
mlCategorizer.update(newTransactions, newLabels, 0.001);
```

### Rule Engine

The rule engine evaluates transactions against a set of prioritized rules with pattern matching support.

```typescript
const ruleEngine = engine.categorization.getRuleEngine();

// Add custom rules
ruleEngine.addRule({
  id: 'my_custom_rule',
  name: 'Custom Rule',
  description: 'My custom categorization rule',
  priority: 5,
  categoryId: 'dining',
  conditions: [
    { field: 'merchant_name', matchType: 'contains', value: 'restaurant', caseInsensitive: true }
  ],
  isActive: true,
  isUserDefined: true,
  matchCount: 0,
  createdAt: new Date(),
  updatedAt: new Date()
});
```

### Category Manager

Full CRUD operations for transaction categories with hierarchical support.

```typescript
// Create a category
const category = engine.categories.createCategory({
  name: 'Subscriptions',
  description: 'Recurring subscription payments',
  isDefault: false,
  isActive: true,
  keywords: ['subscription', 'monthly', 'recurring'],
  merchantPatterns: ['netflix', 'spotify', 'hulu']
}, 'user_123');

// Merge categories
engine.categories.mergeCategories({
  sourceCategoryIds: ['streaming', 'music_services'],
  targetCategoryId: 'entertainment',
  userId: 'user_123',
  reassignTransactions: true
});
```

### Feedback Collector

Collect user feedback to improve model accuracy.

```typescript
// Submit feedback
await engine.feedback.submitFeedback({
  userId: 'user_123',
  transactionId: 'tx_456',
  originalCategoryId: 'shopping',
  correctedCategoryId: 'groceries',
  userConfidenceRating: 5,
  comments: 'This was a grocery purchase, not general shopping'
});

// Get statistics
const stats = await engine.feedback.getStatistics();
console.log(stats.correctionRate, stats.totalFeedback);

// Retrain model
const result = await engine.feedback.retrainModel();
```

### Pattern Analyzer

Analyze spending patterns and detect anomalies.

```typescript
const analysis = engine.patterns.analyzeSpending(transactions, 'user_123', categoryMap, {
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-12-31')
});

console.log(analysis.totalSpending);
console.log(analysis.spendingByCategory);
console.log(analysis.trends);
console.log(analysis.anomalies);

// Get predictive insights
const insights = engine.patterns.getPredictiveInsights(transactions, categoryMap);
```

## Integration with Plaid

The categorization engine integrates with the existing Plaid Integration Service:

```typescript
import { PlaidTransaction } from '@casper/integrations/plaid/types';
import { createCategorizationEngine } from '@casper/financial/categorization';

// After syncing transactions via PlaidTransactionService
const transactions = await plaidTransactionService.getUserTransactions(userId);

// Categorize each transaction
for (const tx of transactions) {
  const result = await engine.categorization.categorize({
    transaction: tx,
    userId,
    useML: true,
    useRules: true
  });
  
  // Store or use the categorization result
  console.log(`${tx.name} -> ${result.categoryName} (${result.confidence})`);
}
```

## Configuration

```typescript
import { CategorizationEngineConfig } from '@casper/financial/categorization';

const config: CategorizationEngineConfig = {
  ml: {
    enabled: true,
    modelType: 'logistic_regression',
    training: {
      learningRate: 0.01,
      epochs: 100,
      batchSize: 32,
      regularization: 0.001,
      minSamplesPerCategory: 5,
      validationSplit: 0.2,
      earlyStoppingPatience: 10
    },
    autoRetrainOnFeedback: true,
    minFeedbackForRetrain: 10,
    modelVersion: '1.0.0'
  },
  rules: {
    enabled: true,
    allowUserDefinedRules: true,
    maxUserRulesPerUser: 50
  },
  confidence: {
    minThreshold: 0.5,
    fallbackCategoryId: 'uncategorized',
    enableCalibration: true
  },
  patterns: {
    enabled: true,
    minDataPoints: 10,
    anomalySensitivity: 0.8,
    trendWindowDays: 90,
    predictionHorizonDays: 30,
    budgetThresholds: {
      warningPercent: 80,
      criticalPercent: 100
    }
  },
  feedback: {
    enabled: true,
    storeHistory: true,
    maxFeedbackAgeDays: 365
  }
};

const engine = createCategorizationEngine(config);
```

## Default Categories

The engine comes with 20 pre-configured categories:

| Category | Description |
|----------|-------------|
| Groceries | Food and grocery purchases |
| Dining & Restaurants | Restaurant meals and food delivery |
| Transportation | Gas, transit, rideshare |
| Utilities | Electric, water, internet, phone |
| Entertainment | Movies, streaming, games |
| Shopping | Retail purchases |
| Healthcare & Medical | Medical bills, pharmacy |
| Housing & Rent | Rent, mortgage |
| Insurance | Health, auto, home insurance |
| Income | Salary, wages, bonuses |
| Transfer | Account transfers |
| Fees & Charges | Bank fees, service charges |
| Subscriptions | Recurring subscriptions |
| Education | Tuition, books, courses |
| Travel | Flights, hotels, vacation |
| Pets | Pet food, veterinary |
| Personal Care | Salon, gym, spa |
| Gifts & Donations | Gifts, charity |
| Business Services | Software, professional services |
| Uncategorized | Fallback category |

## Testing

Run the test suite:

```bash
cd tests/financial/categorization
npm test
```

## License

Proprietary - Casper Financial Management System
