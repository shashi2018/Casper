/**
 * Casper Financial Analytics Dashboard - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for the financial analytics
 * dashboard including spending analysis, budget tracking, portfolio management,
 * and goal tracking.
 * 
 * @module @casper/financial/dashboard/types
 */

import { PlaidTransaction, PlaidAccount, PlaidAccountBalance, PlaidAccountType } from '../../integrations/plaid/types';
import { SpendingAnalysisSummary, TransactionCategory } from '../categorization/types';

/**
 * Dashboard period types
 */
export type DashboardPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

/**
 * Date range for dashboard queries
 */
export interface DateRange {
  /** Start date */
  startDate: Date;
  /** End date */
  endDate: Date;
  /** Period type */
  period: DashboardPeriod;
  /** Custom label (for custom periods) */
  customLabel?: string;
}

/**
 * Dashboard overview data
 */
export interface DashboardOverview {
  /** User ID */
  userId: string;
  /** Current period */
  period: DateRange;
  /** Previous period (for comparison) */
  previousPeriod: DateRange;
  /** Total balance across all accounts */
  totalBalance: number;
  /** Balance change from previous period */
  balanceChange: number;
  /** Balance change percentage */
  balanceChangePercent: number;
  /** Total income for period */
  totalIncome: number;
  /** Total expenses for period */
  totalExpenses: number;
  /** Net savings for period */
  netSavings: number;
  /** Savings rate percentage */
  savingsRate: number;
  /** Spending by category */
  spendingByCategory: CategorySpending[];
  /** Recent transactions */
  recentTransactions: TransactionSummary[];
  /** Budget alerts */
  budgetAlerts: BudgetAlert[];
  /** Goal progress updates */
  goalUpdates: GoalProgressUpdate[];
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Category spending breakdown
 */
export interface CategorySpending {
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Category icon */
  categoryIcon?: string;
  /** Category color */
  categoryColor?: string;
  /** Total spent in period */
  amount: number;
  /** Percentage of total spending */
  percentage: number;
  /** Transaction count */
  transactionCount: number;
  /** Average transaction amount */
  averageTransaction: number;
  /** Previous period amount */
  previousAmount: number;
  /** Change from previous period */
  changeAmount: number;
  /** Change percentage */
  changePercent: number;
  /** Trend direction */
  trend: 'increasing' | 'decreasing' | 'stable';
}

/**
 * Transaction summary for display
 */
export interface TransactionSummary {
  /** Transaction ID */
  id: string;
  /** Merchant name */
  merchantName: string;
  /** Category name */
  category: string;
  /** Amount (positive for income, negative for expense) */
  amount: number;
  /** Currency code */
  currency: string;
  /** Transaction date */
  date: Date;
  /** Is pending */
  pending: boolean;
  /** Icon emoji */
  icon?: string;
}

/**
 * Budget alert
 */
export interface BudgetAlert {
  /** Alert ID */
  id: string;
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Budget amount */
  budgetAmount: number;
  /** Spent amount */
  spentAmount: number;
  /** Remaining amount */
  remainingAmount: number;
  /** Usage percentage */
  usagePercent: number;
  /** Alert threshold reached */
  threshold: number;
  /** Alert level */
  alertLevel: 'info' | 'warning' | 'critical' | 'exceeded';
  /** Alert message */
  message: string;
  /** Days remaining in period */
  daysRemaining?: number;
  /** Projected end-of-period spending */
  projectedSpending?: number;
}

/**
 * Goal progress update
 */
export interface GoalProgressUpdate {
  /** Goal ID */
  goalId: string;
  /** Goal name */
  goalName: string;
  /** Goal type */
  goalType: FinancialGoalType;
  /** Target amount */
  targetAmount: number;
  /** Current amount */
  currentAmount: number;
  /** Progress percentage */
  progressPercent: number;
  /** Recent progress */
  recentProgress: number;
  /** Milestone reached */
  milestoneReached?: number;
  /** Estimated completion date */
  estimatedCompletionDate?: Date;
  /** Days until target */
  daysUntilTarget?: number;
  /** Motivational message */
  message?: string;
}

/**
 * Financial goal types
 */
export enum FinancialGoalType {
  /** Savings goal */
  SAVINGS = 'savings',
  /** Debt reduction goal */
  DEBT_REDUCTION = 'debt_reduction',
  /** Investment target */
  INVESTMENT = 'investment',
  /** Emergency fund */
  EMERGENCY_FUND = 'emergency_fund',
  /** Purchase goal */
  PURCHASE = 'purchase',
  /** Custom goal */
  CUSTOM = 'custom'
}

/**
 * Financial goal definition
 */
export interface FinancialGoal {
  /** Goal ID */
  id: string;
  /** User ID */
  userId: string;
  /** Goal name */
  name: string;
  /** Goal description */
  description?: string;
  /** Goal type */
  type: FinancialGoalType;
  /** Target amount */
  targetAmount: number;
  /** Current progress amount */
  currentAmount: number;
  /** Starting amount */
  startingAmount: number;
  /** Currency code */
  currency: string;
  /** Target date */
  targetDate?: Date;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
  /** Is goal active */
  isActive: boolean;
  /** Milestones */
  milestones?: GoalMilestone[];
  /** Associated category (for spending goals) */
  categoryId?: string;
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Goal milestone
 */
export interface GoalMilestone {
  /** Milestone ID */
  id: string;
  /** Milestone name */
  name: string;
  /** Target percentage (0-100) */
  targetPercent: number;
  /** Target amount */
  targetAmount: number;
  /** Is milestone reached */
  isReached: boolean;
  /** Date reached */
  reachedAt?: Date;
  /** Reward message */
  rewardMessage?: string;
}

/**
 * Budget definition
 */
export interface Budget {
  /** Budget ID */
  id: string;
  /** User ID */
  userId: string;
  /** Category ID (null for overall budget) */
  categoryId: string | null;
  /** Category name */
  categoryName?: string;
  /** Budget amount */
  amount: number;
  /** Currency code */
  currency: string;
  /** Budget period */
  period: DashboardPeriod;
  /** Rollover unused budget */
  rolloverEnabled: boolean;
  /** Rollover amount */
  rolloverAmount?: number;
  /** Alert thresholds */
  alertThresholds: number[];
  /** Is budget active */
  isActive: boolean;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
  /** Start date for current period */
  periodStart?: Date;
  /** End date for current period */
  periodEnd?: Date;
}

/**
 * Budget status
 */
export interface BudgetStatus {
  /** Budget ID */
  budgetId: string;
  /** Category ID */
  categoryId: string | null;
  /** Category name */
  categoryName: string;
  /** Budget amount */
  budgetAmount: number;
  /** Spent amount */
  spentAmount: number;
  /** Remaining amount */
  remainingAmount: number;
  /** Usage percentage */
  usagePercent: number;
  /** Period */
  period: DateRange;
  /** Daily average spending */
  dailyAverage: number;
  /** Projected end-of-period spending */
  projectedSpending: number;
  /** Days remaining */
  daysRemaining: number;
  /** Alert thresholds reached */
  thresholdsReached: number[];
  /** Status */
  status: 'on_track' | 'warning' | 'critical' | 'exceeded';
  /** Recommendations */
  recommendations?: string[];
}

/**
 * Portfolio overview
 */
export interface PortfolioOverview {
  /** User ID */
  userId: string;
  /** Total portfolio value */
  totalValue: number;
  /** Total cost basis */
  totalCostBasis: number;
  /** Total gain/loss */
  totalGainLoss: number;
  /** Total gain/loss percentage */
  totalGainLossPercent: number;
  /** Day change */
  dayChange: number;
  /** Day change percentage */
  dayChangePercent: number;
  /** Asset allocations */
  assetAllocations: AssetAllocation[];
  /** Holdings */
  holdings: PortfolioHolding[];
  /** Performance history */
  performanceHistory: PerformanceDataPoint[];
  /** Last updated */
  updatedAt: Date;
}

/**
 * Asset allocation
 */
export interface AssetAllocation {
  /** Asset class */
  assetClass: string;
  /** Asset type */
  assetType: string;
  /** Current value */
  value: number;
  /** Percentage of portfolio */
  percentage: number;
  /** Target percentage (if set) */
  targetPercentage?: number;
  /** Deviation from target */
  deviationFromTarget?: number;
  /** Color for visualization */
  color?: string;
}

/**
 * Portfolio holding
 */
export interface PortfolioHolding {
  /** Security ID */
  securityId: string;
  /** Security name */
  name: string;
  /** Ticker symbol */
  ticker?: string;
  /** Security type */
  type: string;
  /** Number of shares */
  shares: number;
  /** Cost basis per share */
  costBasisPerShare: number;
  /** Total cost basis */
  totalCostBasis: number;
  /** Current price per share */
  currentPrice: number;
  /** Current value */
  currentValue: number;
  /** Gain/loss */
  gainLoss: number;
  /** Gain/loss percentage */
  gainLossPercent: number;
  /** Percentage of portfolio */
  portfolioPercent: number;
  /** Institution name */
  institutionName?: string;
  /** Account ID */
  accountId?: string;
}

/**
 * Performance data point
 */
export interface PerformanceDataPoint {
  /** Date */
  date: Date;
  /** Portfolio value */
  value: number;
  /** Day change */
  dayChange?: number;
  /** Day change percent */
  dayChangePercent?: number;
  /** Cumulative return */
  cumulativeReturn?: number;
}

/**
 * Spending trend analysis
 */
export interface SpendingTrendAnalysis {
  /** User ID */
  userId: string;
  /** Analysis period */
  period: DateRange;
  /** Overall trend */
  overallTrend: TrendDirection;
  /** Overall change percent */
  overallChangePercent: number;
  /** Category trends */
  categoryTrends: CategoryTrend[];
  /** Monthly averages */
  monthlyAverages: MonthlyAverage[];
  /** Spending patterns */
  patterns: SpendingPatternInsight[];
  /** Predictions */
  predictions: SpendingPrediction[];
  /** Generated at */
  generatedAt: Date;
}

/**
 * Trend direction
 */
export enum TrendDirection {
  INCREASING = 'increasing',
  DECREASING = 'decreasing',
  STABLE = 'stable'
}

/**
 * Category trend
 */
export interface CategoryTrend {
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Trend direction */
  trend: TrendDirection;
  /** Current period amount */
  currentAmount: number;
  /** Previous period amount */
  previousAmount: number;
  /** Change percent */
  changePercent: number;
  /** Historical data points */
  history: TimeSeriesPoint[];
}

/**
 * Time series data point
 */
export interface TimeSeriesPoint {
  /** Date */
  date: Date;
  /** Value */
  value: number;
  /** Label */
  label?: string;
}

/**
 * Monthly average
 */
export interface MonthlyAverage {
  /** Month */
  month: string;
  /** Year */
  year: number;
  /** Average daily spending */
  averageDaily: number;
  /** Total spending */
  total: number;
  /** Transaction count */
  transactionCount: number;
}

/**
 * Spending pattern insight
 */
export interface SpendingPatternInsight {
  /** Pattern type */
  type: 'recurring' | 'seasonal' | 'anomaly' | 'prediction';
  /** Description */
  description: string;
  /** Category ID */
  categoryId?: string;
  /** Confidence score */
  confidence: number;
  /** Data */
  data: Record<string, unknown>;
}

/**
 * Spending prediction
 */
export interface SpendingPrediction {
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Predicted amount for next period */
  predictedAmount: number;
  /** Confidence interval low */
  confidenceLow: number;
  /** Confidence interval high */
  confidenceHigh: number;
  /** Confidence level */
  confidence: number;
}

/**
 * Chart data for text-based visualization
 */
export interface TextChartData {
  /** Chart title */
  title: string;
  /** Chart type */
  type: 'bar' | 'line' | 'pie' | 'progress' | 'table';
  /** Data points */
  data: TextChartPoint[];
  /** Maximum value (for scaling) */
  maxValue?: number;
  /** Width in characters */
  width?: number;
  /** Format options */
  format?: TextChartFormat;
}

/**
 * Text chart data point
 */
export interface TextChartPoint {
  /** Label */
  label: string;
  /** Value */
  value: number;
  /** Percentage */
  percentage?: number;
  /** Color/emoji indicator */
  indicator?: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Text chart format options
 */
export interface TextChartFormat {
  /** Show values */
  showValues: boolean;
  /** Show percentages */
  showPercentages: boolean;
  /** Show indicators */
  showIndicators: boolean;
  /** Decimal places */
  decimalPlaces: number;
  /** Currency symbol */
  currencySymbol?: string;
  /** Bar character */
  barChar?: string;
  /** Empty bar character */
  emptyBarChar?: string;
}

/**
 * Dashboard configuration
 */
export interface DashboardConfig {
  /** Default period */
  defaultPeriod: DashboardPeriod;
  /** Available periods */
  availablePeriods: DashboardPeriod[];
  /** Maximum transactions to analyze */
  maxTransactions: number;
  /** Budget alert thresholds */
  budgetAlertThresholds: number[];
  /** Enable spending predictions */
  enablePredictions: boolean;
  /** Enable anomaly detection */
  enableAnomalyDetection: boolean;
  /** Chart width for Telegram messages */
  chartWidth: number;
  /** Currency code */
  currency: string;
  /** Locale for formatting */
  locale: string;
}

/**
 * Default dashboard configuration
 */
export const DEFAULT_DASHBOARD_CONFIG: DashboardConfig = {
  defaultPeriod: 'monthly',
  availablePeriods: ['daily', 'weekly', 'monthly', 'yearly'],
  maxTransactions: 1000,
  budgetAlertThresholds: [50, 75, 90, 100],
  enablePredictions: true,
  enableAnomalyDetection: true,
  chartWidth: 40,
  currency: 'USD',
  locale: 'en-US'
};

/**
 * Dashboard service dependencies
 */
export interface DashboardDependencies {
  /** Plaid transaction service */
  transactionService: {
    getTransactions: (userId: string, options?: Record<string, unknown>) => Promise<PlaidTransaction[]>;
  };
  /** Plaid account service */
  accountService: {
    getAccounts: (userId: string) => Promise<PlaidAccount[]>;
  };
  /** Categorization service */
  categorizationService: {
    categorizeTransaction: (transaction: PlaidTransaction) => Promise<{ categoryId: string; categoryName: string; confidence: number }>;
    getCategories: () => Promise<Map<string, TransactionCategory>>;
  };
  /** Pattern analyzer */
  patternAnalyzer: {
    analyzeSpending: (transactions: PlaidTransaction[], userId: string, categoryMap: Map<string, { name: string }>, options?: Record<string, unknown>) => SpendingAnalysisSummary;
  };
}

/**
 * Dashboard command context
 */
export interface DashboardCommandContext {
  /** User ID from Telegram */
  userId: string;
  /** Chat ID */
  chatId: string;
  /** Command arguments */
  args: string[];
  /** Reply function */
  reply: (text: string, options?: Record<string, unknown>) => Promise<void>;
  /** Edit message function */
  editMessage: (text: string, options?: Record<string, unknown>) => Promise<void>;
  /** Delete message function */
  deleteMessage: () => Promise<void>;
}
