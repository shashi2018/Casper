# Casper Financial Analytics Dashboard

Comprehensive financial analytics dashboard for the Telegram bot system. This module provides spending analysis, budget tracking, portfolio management, and goal tracking with text-based visualizations suitable for Telegram message display.

## Features

- **Spending Analysis** - Daily, weekly, monthly, and yearly spending breakdowns with category-wise analysis
- **Budget Tracking** - Real-time budget monitoring with configurable threshold alerts (50%, 75%, 90%, 100%)
- **Portfolio Management** - Investment portfolio overview with performance metrics and asset allocation
- **Goal Tracking** - Financial goal progress tracking with milestone management and motivational messages
- **Text-based Charts** - Visualizations optimized for Telegram message display
- **Trend Analysis** - Spending pattern detection and comparative period analysis

## Installation

This module is part of the Casper project and should be used alongside:
- `@casper/financial/categorization` - Transaction categorization engine
- `@casper/integrations/plaid` - Plaid integration service

## Quick Start

```typescript
import {
  createDashboardService,
  createSpendingAnalyzer,
  createBudgetTracker,
  createPortfolioManager,
  createGoalTracker
} from '@casper/financial/dashboard';

// Initialize with dependencies
const dashboardService = createDashboardService({
  transactionService: plaidTransactionService,
  accountService: plaidAccountService,
  categorizationService: categorizationService,
  patternAnalyzer: patternAnalyzer
});

// Get dashboard overview
const overview = await dashboardService.getDashboardOverview(userId, 'monthly');

// Analyze spending trends
const spendingAnalyzer = createSpendingAnalyzer();
const trends = await spendingAnalyzer.analyzeSpendingTrends(userId, transactions, categories);

// Track budgets
const budgetTracker = createBudgetTracker();
const alerts = await budgetTracker.checkBudgetAlerts(userId, transactions, categories);

// Manage portfolio
const portfolioManager = createPortfolioManager();
const portfolio = await portfolioManager.getPortfolioOverview(userId, accounts, holdings);

// Track goals
const goalTracker = createGoalTracker();
const goalProgress = goalTracker.getAllGoalProgress(userId);
```

## Telegram Commands

| Command | Description |
|---------|-------------|
| `/dashboard` | Main dashboard overview |
| `/spending [period]` | Detailed spending analysis (daily/weekly/monthly/yearly) |
| `/budget` | Budget status and management |
| `/portfolio` | Investment portfolio overview |
| `/goals` | Financial goals progress |
| `/analyze [category/period]` | Deep dive analysis |

## Architecture

```
src/financial/dashboard/
├── index.ts              # Main entry point with all exports
├── config.ts             # Configuration and constants
├── types.ts              # TypeScript type definitions
├── README.md             # This file
├── services/
│   ├── dashboard-service.ts    # Main dashboard orchestration
│   ├── spending-analyzer.ts    # Spending pattern analysis
│   ├── budget-tracker.ts       # Budget management and alerts
│   ├── portfolio-manager.ts    # Investment portfolio tracking
│   └── goal-tracker.ts         # Financial goal progress
├── visualizations/
│   ├── chart-generator.ts      # Generic chart generation
│   ├── spending-charts.ts      # Spending-specific charts
│   ├── budget-charts.ts        # Budget visualization charts
│   └── portfolio-charts.ts     # Portfolio visualization charts
└── utils/
    ├── data-aggregator.ts      # Data aggregation utilities
    ├── period-calculator.ts    # Date range calculations
    └── formatter.ts            # Text formatting utilities
```

## Integration Points

### Transaction Categorization Engine

The dashboard integrates with the existing categorization engine for:
- Category-based spending analysis
- Spending pattern detection
- Trend analysis

```typescript
import { createCategorizationEngine } from '@casper/financial/categorization';

const categorizationEngine = createCategorizationEngine();
const categories = await categorizationEngine.categoryManager.getAllCategories();
```

### Plaid Integration Service

The dashboard uses Plaid data for:
- Transaction history
- Account balances
- Investment holdings

```typescript
import { PlaidTransactionService, PlaidAccountService } from '@casper/integrations/plaid';

const transactions = await transactionService.getTransactions(userId);
const accounts = await accountService.getAccounts(userId);
```

## Configuration

```typescript
import { getDashboardConfig, DEFAULT_DASHBOARD_CONFIG } from '@casper/financial/dashboard';

const config = getDashboardConfig({
  defaultPeriod: 'monthly',
  budgetAlertThresholds: [50, 75, 90, 100],
  chartWidth: 40,
  currency: 'USD',
  locale: 'en-US'
});
```

## API Reference

### DashboardService

Main service for generating dashboard overviews.

```typescript
interface DashboardService {
  getDashboardOverview(userId: string, period?: DashboardPeriod): Promise<DashboardOverview>;
  getSpendingAnalysis(userId: string, period?: DashboardPeriod): Promise<SpendingAnalysisSummary>;
  getCategorySpending(userId: string, period?: DashboardPeriod): Promise<CategorySpending[]>;
  getRecentTransactions(userId: string, limit?: number): Promise<TransactionSummary[]>;
  getAccountsSummary(userId: string): Promise<{ accounts: PlaidAccount[]; totalBalance: number }>;
  getSpendingTrend(userId: string, months?: number): Promise<MonthlyTrend[]>;
}
```

### SpendingAnalyzer

Analyzes spending patterns and trends.

```typescript
interface SpendingAnalyzer {
  analyzeSpendingTrends(userId: string, transactions: PlaidTransaction[], categories: Map<string, TransactionCategory>, period?: DashboardPeriod): Promise<SpendingTrendAnalysis>;
  getTopSpendingCategories(transactions: PlaidTransaction[], categories: Map<string, TransactionCategory>, limit?: number): Array<{ categoryId: string; categoryName: string; amount: number }>;
  getSpendingComparison(transactions: PlaidTransaction[], categories: Map<string, TransactionCategory>, currentPeriod: DateRange, previousPeriod: DateRange): SpendingComparison;
}
```

### BudgetTracker

Manages budgets and generates alerts.

```typescript
interface BudgetTracker {
  createBudget(budget: Omit<Budget, 'id' | 'createdAt' | 'updatedAt'>): Budget;
  updateBudget(budgetId: string, updates: Partial<Budget>): Budget | null;
  deleteBudget(budgetId: string): boolean;
  getBudgetStatus(budgetId: string, transactions: PlaidTransaction[], categories: Map<string, TransactionCategory>): Promise<BudgetStatus | null>;
  checkBudgetAlerts(userId: string, transactions: PlaidTransaction[], categories: Map<string, TransactionCategory>): Promise<BudgetAlert[]>;
  getBudgetSummary(userId: string, transactions: PlaidTransaction[], categories: Map<string, TransactionCategory>): Promise<BudgetSummary>;
}
```

### PortfolioManager

Manages investment portfolio data.

```typescript
interface PortfolioManager {
  getPortfolioOverview(userId: string, accounts: PlaidAccount[], holdings: PortfolioHolding[]): Promise<PortfolioOverview>;
  getPortfolioSummary(userId: string, accounts: PlaidAccount[], holdings: PortfolioHolding[]): Promise<PortfolioSummary>;
  calculateDiversificationScore(holdings: PortfolioHolding[]): number;
}
```

### GoalTracker

Manages financial goals and progress.

```typescript
interface GoalTracker {
  createGoal(goal: Omit<FinancialGoal, 'id' | 'createdAt' | 'updatedAt'>): FinancialGoal;
  updateGoalProgress(goalId: string, currentAmount: number): FinancialGoal | null;
  getGoalProgress(goalId: string): GoalProgressUpdate | null;
  getAllGoalProgress(userId: string): GoalProgressUpdate[];
  getGoalsSummary(userId: string): GoalsSummary;
}
```

## License

MIT
