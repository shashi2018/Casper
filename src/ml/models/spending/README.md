# Spending Pattern Analysis Model

Comprehensive ML system for analyzing spending patterns, detecting anomalies, forecasting future expenses, and providing personalized budget recommendations.

## Overview

The Spending Pattern Analysis Model is part of the Casper ML infrastructure (Task 4.2). It provides:

- **Time Series Analysis**: Trend detection, seasonal pattern identification, and spending velocity tracking
- **Anomaly Detection**: Statistical methods for identifying unusual transactions
- **Predictive Forecasting**: Multiple forecasting models for future expense prediction
- **Budget Recommendations**: Personalized budget optimization suggestions
- **Insights Generation**: Actionable insights about spending habits

## Directory Structure

```
src/ml/models/spending/
├── types.ts                    # Type definitions and interfaces
├── config.ts                   # Configuration builder and validation
├── time-series.ts              # Time series analysis service
├── anomaly-detection.ts        # Anomaly detection service
├── predictive-forecasting.ts   # Predictive forecasting service
├── budget-recommendation.ts    # Budget recommendation service
├── insights-generation.ts      # Insights generation service
├── service.ts                  # Main orchestration service
├── index.ts                    # Module exports
└── README.md                   # This file
```

## Quick Start

```typescript
import { 
  createSpendingPatternAnalysisService,
  SpendingModelType,
  TimeGranularity
} from '@casper/ml/models/spending';

// Create service with default configuration
const service = createSpendingPatternAnalysisService();

// Prepare transaction data
const transactions = [
  {
    id: 'tx-1',
    userId: 'user-123',
    categoryId: 'groceries',
    amount: 85.50,
    date: new Date('2024-01-15'),
    merchantName: 'Whole Foods',
    type: 'purchase' as const
  },
  // ... more transactions
];

// Category metadata
const categoryMetadata = {
  groceries: { name: 'Groceries', type: 'essential' },
  dining: { name: 'Dining Out', type: 'discretionary' },
  // ... more categories
};

// Run analysis
const result = await service.analyzeSpending({
  userId: 'user-123',
  categoryIds: [], // Empty for all categories
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-12-31'),
  granularity: TimeGranularity.DAILY,
  analysisTypes: [
    SpendingModelType.TREND_ANALYSIS,
    SpendingModelType.ANOMALY_DETECTION,
    SpendingModelType.PREDICTIVE_FORECASTING,
    SpendingModelType.BUDGET_RECOMMENDATION,
    SpendingModelType.INSIGHTS_GENERATION
  ],
  includeAnomalyDetection: true,
  includePredictions: true,
  includeRecommendations: true,
  includeInsights: true
}, transactions, categoryMetadata);

// Access results
console.log(result.summary.totalSpending);
console.log(result.insights.length);
console.log(result.anomalyResults.length);
```

## Configuration

### Default Configuration

```typescript
import { DEFAULT_SPENDING_MODEL_CONFIG } from '@casper/ml/models/spending';
```

### Custom Configuration

```typescript
import { createSpendingPatternAnalysisService } from '@casper/ml/models/spending';

const service = createSpendingPatternAnalysisService({
  timeSeries: {
    enabled: true,
    defaultGranularity: 'daily',
    minDataPoints: 30,
    trendSensitivity: 0.7
  },
  anomalyDetection: {
    enabled: true,
    sensitivity: 0.8,
    zScoreThreshold: 2.5,
    methods: ['z-score', 'iqr', 'moving-average']
  },
  predictiveModeling: {
    enabled: true,
    defaultHorizonDays: 30,
    modelType: 'exponential_smoothing'
  },
  budgetRecommendation: {
    enabled: true,
    riskTolerance: 'moderate',
    minConfidence: 0.7
  },
  insightsGeneration: {
    enabled: true,
    maxInsights: 10,
    minRelevanceScore: 0.6
  }
});
```

### Configuration Presets

```typescript
import { 
  buildSpendingModelConfig,
  createConservativePreset,
  createAggressivePreset,
  createBalancedPreset
} from '@casper/ml/models/spending';

// Conservative - high confidence, low risk
const conservativeConfig = buildSpendingModelConfig(createConservativePreset());

// Aggressive - detect more patterns, higher tolerance for false positives
const aggressiveConfig = buildSpendingModelConfig(createAggressivePreset());

// Balanced - default settings
const balancedConfig = buildSpendingModelConfig(createBalancedPreset());
```

## Services

### Time Series Analysis

Analyzes spending trends over time:

```typescript
import { createTimeSeriesAnalysisService, TimeGranularity } from '@casper/ml/models/spending';

const timeSeriesService = createTimeSeriesAnalysisService();

const result = timeSeriesService.analyze(
  'groceries',
  'Groceries',
  transactions,
  TimeGranularity.DAILY
);

// Access results
console.log(result.trend.direction);  // 'increasing' | 'decreasing' | 'stable' | 'volatile'
console.log(result.seasonalPatterns); // Detected seasonal patterns
console.log(result.velocity);         // Spending velocity metrics
console.log(result.statistics);       // Statistical summary
```

### Anomaly Detection

Detects unusual transactions:

```typescript
import { 
  createAnomalyDetectionService,
  AnomalyDetectionMethod
} from '@casper/ml/models/spending';

const anomalyService = createAnomalyDetectionService({
  methods: [
    AnomalyDetectionMethod.Z_SCORE,
    AnomalyDetectionMethod.IQR,
    AnomalyDetectionMethod.MOVING_AVERAGE
  ],
  sensitivity: 0.8,
  zScoreThreshold: 2.5,
  iqrMultiplier: 1.5,
  minTransactions: 10,
  severityThresholds: {
    low: 0.3,
    medium: 0.5,
    high: 0.7,
    critical: 0.9
  }
});

const anomalies = anomalyService.detectAnomalies(transactions, categoryMetadata);

// Access results
for (const anomaly of anomalies) {
  console.log(anomaly.severity);      // 'low' | 'medium' | 'high' | 'critical'
  console.log(anomaly.score);         // 0-1 anomaly score
  console.log(anomaly.recommendedAction);
}
```

### Predictive Forecasting

Forecasts future spending:

```typescript
import { 
  createPredictiveForecastingService
} from '@casper/ml/models/spending';

const forecastService = createPredictiveForecastingService({
  defaultHorizonDays: 30,
  confidenceLevels: [0.8, 0.9, 0.95],
  modelType: 'exponential_smoothing',
  minHistoricalDataDays: 90,
  seasonalPeriods: [7, 30, 365],
  smoothingFactor: 0.3
});

const forecast = forecastService.forecast(
  'groceries',
  'Groceries',
  categoryTransactions,
  30 // horizon days
);

// Access results
console.log(forecast.summary.totalPredictedSpending);
console.log(forecast.confidenceIntervals);
console.log(forecast.modelMetrics); // MAE, RMSE, MAPE, R-squared
```

### Budget Recommendation

Generates budget recommendations:

```typescript
import { 
  createBudgetRecommendationService
} from '@casper/ml/models/spending';

const budgetService = createBudgetRecommendationService({
  riskTolerance: 'moderate',
  minConfidence: 0.7,
  considerSeasonality: true,
  bufferPercentage: 10,
  budgetPeriod: 'monthly'
});

const recommendations = budgetService.generateRecommendations(
  transactions,
  categoryMetadata,
  currentBudgets // optional
);

// Generate optimization plan
const plan = budgetService.generateOptimizationPlan('user-123', recommendations);

console.log(plan.potentialSavings.monthlySavings);
console.log(plan.priorityActions);
```

### Insights Generation

Generates personalized insights:

```typescript
import { 
  createInsightsGenerationService,
  InsightType
} from '@casper/ml/models/spending';

const insightsService = createInsightsGenerationService({
  maxInsights: 10,
  minRelevanceScore: 0.6,
  insightTypes: [
    InsightType.SPENDING_TREND,
    InsightType.ANOMALY,
    InsightType.SAVINGS_OPPORTUNITY,
    InsightType.RECURRING_EXPENSE,
    InsightType.SEASONAL_PATTERN,
    InsightType.PREDICTIVE
  ],
  personalizationFactors: {
    considerSpendingHistory: true,
    considerFinancialGoals: true,
    considerRiskProfile: true
  }
});

const insights = insightsService.generateInsights(
  transactions,
  timeSeriesResults,
  anomalyResults,
  forecastResults,
  budgetRecommendations,
  categoryMetadata
);
```

## Integration Points

### With Transaction Categorization Engine

```typescript
import { SpendingPatternAnalysisService } from '@casper/ml/models/spending';
import { CategorizationEngine } from '@casper/financial/categorization';

// The spending model uses categorized transactions
const categorizedTransactions = categorizationEngine.categorize(rawTransactions);
const analysis = await spendingService.analyzeSpending(request, categorizedTransactions, metadata);
```

### With Vertex AI Infrastructure

```typescript
import { MLService, ModelType } from '@casper/ml';
import { SpendingPatternAnalysisService } from '@casper/ml/models/spending';

// The spending model integrates with the main ML service
const mlService = createMLService({ enableMonitoring: true });
await mlService.initialize();

// Use Vertex AI for cloud-based model training
const spendingService = createSpendingPatternAnalysisService();
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `SPENDING_TS_ENABLED` | Enable time series analysis | `true` |
| `SPENDING_TS_GRANULARITY` | Default time granularity | `daily` |
| `SPENDING_TS_MIN_DATA_POINTS` | Minimum data points | `30` |
| `SPENDING_AD_ENABLED` | Enable anomaly detection | `true` |
| `SPENDING_AD_SENSITIVITY` | Anomaly sensitivity | `0.8` |
| `SPENDING_AD_ZSCORE_THRESHOLD` | Z-score threshold | `2.5` |
| `SPENDING_PM_ENABLED` | Enable predictive modeling | `true` |
| `SPENDING_PM_HORIZON_DAYS` | Default forecast horizon | `30` |
| `SPENDING_BR_ENABLED` | Enable budget recommendations | `true` |
| `SPENDING_IG_ENABLED` | Enable insights generation | `true` |

## Types

### SpendingModelType

```typescript
enum SpendingModelType {
  TREND_ANALYSIS = 'trend-analysis',
  SEASONAL_DETECTION = 'seasonal-detection',
  ANOMALY_DETECTION = 'anomaly-detection',
  VELOCITY_TRACKING = 'velocity-tracking',
  PREDICTIVE_FORECASTING = 'predictive-forecasting',
  BUDGET_RECOMMENDATION = 'budget-recommendation',
  INSIGHTS_GENERATION = 'insights-generation'
}
```

### TimeGranularity

```typescript
enum TimeGranularity {
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly'
}
```

### AnomalySeverity

```typescript
enum AnomalySeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}
```

### InsightType

```typescript
enum InsightType {
  SPENDING_TREND = 'spending_trend',
  ANOMALY = 'anomaly',
  BUDGET_VARIANCE = 'budget_variance',
  SAVINGS_OPPORTUNITY = 'savings_opportunity',
  RECURRING_EXPENSE = 'recurring_expense',
  SEASONAL_PATTERN = 'seasonal_pattern',
  SPENDING_VELOCITY = 'spending_velocity',
  CATEGORY_COMPARISON = 'category_comparison',
  GOAL_PROGRESS = 'goal_progress',
  BEHAVIORAL_PATTERN = 'behavioral_pattern',
  PREDICTIVE = 'predictive',
  MILESTONE = 'milestone'
}
```

## Error Handling

All services include proper error handling and logging:

```typescript
import { createSpendingPatternAnalysisService } from '@casper/ml/models/spending';

const logger = {
  info: (msg, meta) => console.log('[INFO]', msg, meta),
  warn: (msg, meta) => console.warn('[WARN]', msg, meta),
  error: (msg, meta) => console.error('[ERROR]', msg, meta)
};

const service = createSpendingPatternAnalysisService({}, logger);

try {
  const result = await service.analyzeSpending(request, transactions, metadata);
} catch (error) {
  logger.error('Analysis failed', { error });
}
```

## Testing

```typescript
import { 
  createSpendingPatternAnalysisService,
  SpendingTransaction,
  TimeGranularity
} from '@casper/ml/models/spending';

describe('SpendingPatternAnalysisService', () => {
  it('should analyze spending patterns', async () => {
    const service = createSpendingPatternAnalysisService();
    
    const transactions: SpendingTransaction[] = [
      // Test transactions
    ];
    
    const result = await service.analyzeSpending({
      userId: 'test-user',
      startDate: new Date('2024-01-01'),
      endDate: new Date('2024-12-31'),
      granularity: TimeGranularity.DAILY,
      analysisTypes: [],
      includeAnomalyDetection: true,
      includePredictions: true,
      includeRecommendations: true,
      includeInsights: true
    }, transactions, {});
    
    expect(result.summary.totalSpending).toBeGreaterThan(0);
    expect(result.timeSeriesResults).toBeDefined();
  });
});
```
