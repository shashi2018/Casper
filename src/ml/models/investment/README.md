# Investment Strategy Recommendations System

A comprehensive investment analysis and recommendation system that integrates with the existing Vertex AI Infrastructure and Financial Analytics Dashboard.

## Overview

The Investment Strategy Recommendations System provides:

- **Portfolio Performance Analysis** - Calculate returns, volatility, Sharpe ratio, and benchmark comparisons
- **Risk Assessment** - Value at Risk (VaR), Monte Carlo simulations, correlation analysis, stress testing
- **Rebalancing Recommendations** - Threshold-based triggers, tax-efficient strategies, cost-benefit analysis
- **Market Trend Analysis** - Technical indicators (SMA, EMA, RSI, MACD, Bollinger Bands), sentiment analysis
- **Personalized Strategy Generation** - Goal-based recommendations, risk tolerance-based allocation, ESG preferences

## Directory Structure

```
src/ml/models/investment/
├── types.ts                 # TypeScript interfaces and enums
├── config.ts                # Configuration builder and presets
├── portfolio-analyzer.ts    # Portfolio performance analysis
├── risk-assessor.ts         # Risk assessment algorithms
├── rebalancer.ts            # Rebalancing recommendation engine
├── market-analyzer.ts       # Market trend analysis integration
├── strategy-generator.ts    # Personalized investment strategy generator
├── service.ts               # Main orchestrating service
├── index.ts                 # Main export file
└── README.md                # This file
```

## Quick Start

```typescript
import { 
  InvestmentStrategyService,
  InvestmentModelType,
  RiskTolerance,
  AssetClass,
  createInvestmentStrategyService
} from '@casper/ml/models/investment';

// Create the service
const service = createInvestmentStrategyService();

// Define your portfolio holdings
const holdings = [
  {
    assetId: 'AAPL',
    assetName: 'Apple Inc.',
    assetClass: AssetClass.DOMESTIC_EQUITY,
    quantity: 100,
    averageCost: 150,
    currentPrice: 175,
    marketValue: 17500,
    unrealizedGainLoss: 2500,
    unrealizedGainLossPercent: 16.67,
    weight: 50
  },
  // ... more holdings
];

// Define user profile
const userProfile = {
  userId: 'user-123',
  riskTolerance: RiskTolerance.MODERATE,
  investmentGoal: {
    goalType: InvestmentGoalType.RETIREMENT,
    goalName: 'Retirement Fund',
    targetAmount: 1000000,
    currentAmount: 100000,
    targetDate: new Date('2045-01-01'),
    monthlyContribution: 1000,
    priority: 5
  },
  timeHorizon: 20,
  monthlyContribution: 1000,
  currentPortfolioValue: 100000,
  incomeLevel: 'medium',
  investmentExperience: 'intermediate'
};

// Run comprehensive analysis
const result = await service.analyzeInvestment({
  userId: 'user-123',
  portfolioId: 'portfolio-456',
  analysisTypes: [
    InvestmentModelType.PORTFOLIO_ANALYSIS,
    InvestmentModelType.RISK_ASSESSMENT,
    InvestmentModelType.REBALANCING,
    InvestmentModelType.MARKET_TREND,
    InvestmentModelType.STRATEGY_GENERATION
  ],
  includeRiskAssessment: true,
  includeRebalancing: true,
  includeMarketTrends: true,
  includeStrategy: true
}, holdings, userProfile);

console.log(`Portfolio Health Score: ${result.healthScore}/100`);
console.log(`Key Insights: ${result.keyInsights}`);
```

## Module Details

### Portfolio Analyzer

Calculates comprehensive portfolio performance metrics:

```typescript
import { createPortfolioAnalyzerService } from '@casper/ml/models/investment';

const analyzer = createPortfolioAnalyzerService();

// Calculate portfolio summary
const summary = analyzer.calculatePortfolioSummary(holdings, cashBalance);

// Calculate performance metrics
const performance = analyzer.calculatePerformance(
  'portfolio-id',
  monthlyReturns,      // Array of monthly returns (decimal)
  benchmarkReturns,    // Array of benchmark returns
  startDate,
  endDate
);

// Key metrics available:
// - totalReturn, annualizedReturn
// - volatility, sharpeRatio, sortinoRatio
// - maxDrawdown, beta, alpha
// - informationRatio, trackingError
```

### Risk Assessor

Implements comprehensive risk analysis:

```typescript
import { createRiskAssessorService } from '@casper/ml/models/investment';

const assessor = createRiskAssessorService();

// Calculate Value at Risk
const varResult = assessor.calculateParametricVaR(
  assetReturns,    // Historical returns for each asset
  holdings,
  portfolioValue,
  0.95,            // Confidence level
  1                // Time horizon (days)
);

// Run stress tests
const stressResults = assessor.runStressTests(holdings, portfolioValue);

// Build risk tolerance profile
const profile = assessor.buildRiskToleranceProfile(
  'user-id',
  questionnaireAnswers,  // Risk questionnaire responses
  financialData          // User financial information
);
```

### Rebalancer

Generates tax-efficient rebalancing recommendations:

```typescript
import { createRebalancerService, RebalancingTriggerType } from '@casper/ml/models/investment';

const rebalancer = createRebalancerService();

const recommendation = rebalancer.analyzeAndRecommend(
  'portfolio-id',
  holdings,
  targetAllocations,  // Target asset allocations
  cashBalance,
  RebalancingTriggerType.THRESHOLD
);

// Recommendation includes:
// - allocationDrift: Current vs target allocation
// - recommendedTrades: Specific buy/sell actions
// - taxImpact: Tax implications of trades
// - costBenefit: Cost-benefit analysis
```

### Market Analyzer

Provides technical analysis and trend detection:

```typescript
import { createMarketAnalyzerService } from '@casper/ml/models/investment';

const marketAnalyzer = createMarketAnalyzerService();

const analysis = marketAnalyzer.analyzeMarketTrends(
  'SPY',
  'S&P 500 ETF',
  priceData,        // Historical OHLCV data
  sentimentData,    // Optional market sentiment
  economicData      // Optional economic indicators
);

// Analysis includes:
// - technicalIndicators: SMA, EMA, RSI, MACD, Bollinger Bands
// - supportResistance: Key price levels
// - momentumIndicators: Rate of Change, etc.
// - trendDirection: Overall market trend
```

### Strategy Generator

Creates personalized investment strategies:

```typescript
import { createStrategyGeneratorService } from '@casper/ml/models/investment';

const generator = createStrategyGeneratorService();

const strategy = generator.generateStrategy(userProfile);

// Strategy includes:
// - targetAllocation: Optimal asset allocation
// - recommendedInvestments: Specific fund recommendations
// - expectedMetrics: Projected performance
// - implementationSteps: Action items to implement
```

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `INVESTMENT_PA_ENABLED` | Enable portfolio analysis | `true` |
| `INVESTMENT_PA_BENCHMARK` | Default benchmark | `SPY` |
| `INVESTMENT_PA_RISK_FREE_RATE` | Risk-free rate | `0.045` |
| `INVESTMENT_RA_ENABLED` | Enable risk assessment | `true` |
| `INVESTMENT_RA_MC_SIMULATIONS` | Monte Carlo simulations | `10000` |
| `INVESTMENT_RB_ENABLED` | Enable rebalancing | `true` |
| `INVESTMENT_RB_DRIFT_THRESHOLD` | Drift threshold (%) | `5` |
| `INVESTMENT_MT_ENABLED` | Enable market trends | `true` |
| `INVESTMENT_SG_ENABLED` | Enable strategy generation | `true` |

### Configuration Presets

```typescript
import { 
  createConservativePreset,
  createModeratePreset,
  createAggressivePreset,
  buildInvestmentModelConfig
} from '@casper/ml/models/investment';

// Use a preset
const config = createConservativePreset();

// Or build custom config
const customConfig = buildInvestmentModelConfig({
  portfolioAnalysis: {
    riskFreeRate: 0.05,
    defaultBenchmark: 'VTI'
  },
  rebalancing: {
    defaultDriftThreshold: 3,
    taxAware: true
  }
});
```

## Integration Points

### Vertex AI Integration

The system integrates with Vertex AI for model predictions and monitoring:

```typescript
const vertexAI = {
  predict: async (modelId, input) => { /* Your Vertex AI prediction */ },
  getModelMetadata: async (modelId) => { /* Model metadata */ },
  logPrediction: async (data) => { /* Log for monitoring */ }
};

const service = createInvestmentStrategyService(config, logger, vertexAI);
```

### Financial Analytics Dashboard

Connect with the existing dashboard for data retrieval and result display:

```typescript
const dashboard = {
  getPortfolioData: async (userId) => { /* Get holdings from dashboard */ },
  getPriceHistory: async (assetIds, days) => { /* Get price data */ },
  updateAnalysisResults: async (userId, results) => { /* Update UI */ }
};

const service = createInvestmentStrategyService(config, logger, vertexAI, dashboard);
```

## Testing

Run the test suite:

```bash
# Run all investment tests
npm test -- tests/ml/investment/

# Run with coverage
npm test -- --coverage tests/ml/investment/
```

Test files are located in `tests/ml/investment/`:
- `portfolio-analyzer.test.ts` - Portfolio performance tests
- `risk-assessor.test.ts` - Risk assessment tests
- `rebalancer.test.ts` - Rebalancing recommendation tests
- `market-analyzer.test.ts` - Market trend analysis tests
- `strategy-generator.test.ts` - Strategy generation tests

## Performance Metrics

| Metric | Target | Notes |
|--------|--------|-------|
| Portfolio Analysis Time | < 100ms | For 50 holdings |
| VaR Calculation | < 200ms | Parametric method |
| Monte Carlo (10k sims) | < 2s | 10-year horizon |
| Strategy Generation | < 500ms | Full analysis |

## API Reference

### InvestmentStrategyService

| Method | Description | Returns |
|--------|-------------|---------|
| `analyzeInvestment(request, holdings, profile)` | Full investment analysis | `Promise<InvestmentAnalysisResponse>` |

### PortfolioAnalyzerService

| Method | Description | Returns |
|--------|-------------|---------|
| `calculatePortfolioSummary(holdings, cash)` | Portfolio overview | `PortfolioSummary` |
| `calculatePerformance(id, returns, benchmark, start, end)` | Performance metrics | `PortfolioPerformance` |
| `calculateSharpeRatio(returns, riskFreeRate)` | Risk-adjusted return | `number` |
| `calculateDiversificationMetrics(holdings)` | Diversification analysis | `DiversificationMetrics` |

### RiskAssessorService

| Method | Description | Returns |
|--------|-------------|---------|
| `assessRisk(portfolioId, holdings, returns, value)` | Full risk assessment | `Promise<RiskAssessment>` |
| `calculateParametricVaR(returns, holdings, value, confidence, horizon)` | VaR calculation | `ValueAtRisk` |
| `runStressTests(holdings, value)` | Stress test scenarios | `StressTestResult[]` |
| `buildRiskToleranceProfile(userId, answers, financials)` | User risk profile | `RiskToleranceProfile` |

## License

Internal use - Casper Financial Assistant
