/**
 * Casper Financial Analytics Dashboard
 * 
 * Comprehensive financial analytics dashboard for the Telegram bot system.
 * Integrates with the Transaction Categorization Engine and Plaid Integration
 * Service to provide spending analysis, budget tracking, portfolio management,
 * and goal tracking.
 * 
 * @module @casper/financial/dashboard
 * 
 * @example
 * ```typescript
 * import {
 *   createDashboardService,
 *   createSpendingAnalyzer,
 *   createBudgetTracker,
 *   createPortfolioManager,
 *   createGoalTracker
 * } from '@casper/financial/dashboard';
 * 
 * // Initialize services
 * const dashboardService = createDashboardService(dependencies);
 * const spendingAnalyzer = createSpendingAnalyzer();
 * const budgetTracker = createBudgetTracker();
 * const portfolioManager = createPortfolioManager();
 * const goalTracker = createGoalTracker();
 * ```
 */

// Types
export type {
  DashboardPeriod,
  DateRange,
  DashboardOverview,
  CategorySpending,
  TransactionSummary,
  BudgetAlert,
  GoalProgressUpdate,
  FinancialGoalType,
  FinancialGoal,
  GoalMilestone,
  Budget,
  BudgetStatus,
  PortfolioOverview,
  AssetAllocation,
  PortfolioHolding,
  PerformanceDataPoint,
  SpendingTrendAnalysis,
  TrendDirection,
  CategoryTrend,
  TimeSeriesPoint,
  MonthlyAverage,
  SpendingPatternInsight,
  SpendingPrediction,
  TextChartData,
  TextChartPoint,
  TextChartFormat,
  DashboardConfig,
  DashboardDependencies,
  DashboardCommandContext
} from './types';

// Re-export default config
export { DEFAULT_DASHBOARD_CONFIG } from './types';

// Configuration
export {
  getDashboardConfig,
  PERIOD_DURATION_DAYS,
  PERIOD_LABELS,
  PREVIOUS_PERIOD_LABELS,
  ALERT_THRESHOLD_LABELS,
  getAlertLevel,
  getAlertMessage,
  CATEGORY_EMOJIS,
  getCategoryEmoji,
  CHART_COLORS,
  getCategoryColor,
  TREND_INDICATORS,
  GOAL_TYPE_EMOJIS,
  getGoalTypeEmoji,
  ASSET_TYPE_EMOJIS,
  getAssetTypeEmoji,
  DEFAULT_MILESTONES,
  MILESTONE_MESSAGES,
  getMilestoneMessage,
  MOTIVATIONAL_MESSAGES,
  getMotivationalMessage
} from './config';

// Services
export {
  DashboardService,
  createDashboardService
} from './services/dashboard-service';

export {
  SpendingAnalyzer,
  createSpendingAnalyzer
} from './services/spending-analyzer';

export {
  BudgetTracker,
  createBudgetTracker
} from './services/budget-tracker';

export {
  PortfolioManager,
  createPortfolioManager
} from './services/portfolio-manager';

export {
  GoalTracker,
  createGoalTracker
} from './services/goal-tracker';

// Utilities
export {
  DataAggregator,
  createDataAggregator,
  AggregatedFinancialData
} from './utils/data-aggregator';

export {
  getDateRangeForPeriod,
  getPreviousPeriodRange,
  getDaysInRange,
  getBusinessDaysInRange,
  getDaysRemaining,
  getDaysElapsed,
  calculateDailyAverage,
  projectEndOfPeriodSpending,
  splitIntoMonths,
  splitIntoWeeks,
  getMonthName,
  getWeekLabel,
  calculateCompoundGrowthRate,
  calculateSimpleGrowthRate,
  determineTrend,
  calculateMovingAverage,
  calculateEMA
} from './utils/period-calculator';

export {
  formatCurrency,
  formatPercent,
  formatDate,
  formatDateRange,
  formatPeriodLabel,
  formatLargeNumber,
  formatNumber,
  formatChange,
  formatChangePercent,
  generateBarChart,
  generateProgressBar,
  generateLineChart,
  generatePieChart,
  generateSpendingTable,
  formatDashboardOverview,
  escapeMarkdown,
  truncateText
} from './utils/formatter';

// Visualizations
export {
  createSpendingBreakdownChart,
  createBudgetProgressChart,
  createGoalProgressChart,
  createPortfolioAllocationChart,
  createTrendComparisonChart,
  createLineChart,
  createSummaryBlock,
  createComparisonTable
} from './visualizations/chart-generator';

export {
  generateSpendingByCategoryChart,
  generateSpendingTrendChart,
  generateMonthlySpendingComparison,
  generateDailySpendingPattern,
  generateTopSpendingInsight,
  generatePeriodSpendingSummary
} from './visualizations/spending-charts';

export {
  generateBudgetStatusChart,
  generateBudgetAlertsMessage,
  generateBudgetSummaryCard,
  generateBudgetComparisonChart
} from './visualizations/budget-charts';

export {
  generatePortfolioAllocationChart,
  generatePortfolioSummaryCard,
  generateTopHoldingsChart,
  generateHoldingsPerformanceTable,
  generateDiversificationAnalysis
} from './visualizations/portfolio-charts';
