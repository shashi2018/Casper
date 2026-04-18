/**
 * Casper Investment Strategy Recommendations System - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for the investment strategy
 * system including portfolio analysis, risk assessment, rebalancing,
 * market trend analysis, and personalized strategy generation.
 * 
 * @module @casper/ml/models/investment/types
 */

/**
 * Investment model types for different analysis approaches
 */
export enum InvestmentModelType {
  /** Portfolio performance analysis */
  PORTFOLIO_ANALYSIS = 'portfolio-analysis',
  /** Risk assessment and modeling */
  RISK_ASSESSMENT = 'risk-assessment',
  /** Rebalancing recommendations */
  REBALANCING = 'rebalancing',
  /** Market trend analysis */
  MARKET_TREND = 'market-trend',
  /** Strategy generation */
  STRATEGY_GENERATION = 'strategy-generation'
}

/**
 * Asset class types
 */
export enum AssetClass {
  /** Domestic equities */
  DOMESTIC_EQUITY = 'domestic_equity',
  /** International equities */
  INTERNATIONAL_EQUITY = 'international_equity',
  /** Emerging market equities */
  EMERGING_EQUITY = 'emerging_equity',
  /** Government bonds */
  GOVERNMENT_BOND = 'government_bond',
  /** Corporate bonds */
  CORPORATE_BOND = 'corporate_bond',
  /** High yield bonds */
  HIGH_YIELD_BOND = 'high_yield_bond',
  /** Real estate (REITs) */
  REAL_ESTATE = 'real_estate',
  /** Commodities */
  COMMODITIES = 'commodities',
  /** Cryptocurrency */
  CRYPTO = 'crypto',
  /** Cash and equivalents */
  CASH = 'cash',
  /** Alternative investments */
  ALTERNATIVES = 'alternatives'
}

/**
 * Risk tolerance levels
 */
export enum RiskTolerance {
  /** Very conservative - minimal risk acceptance */
  VERY_CONSERVATIVE = 'very_conservative',
  /** Conservative - low risk acceptance */
  CONSERVATIVE = 'conservative',
  /** Moderate - balanced risk acceptance */
  MODERATE = 'moderate',
  /** Growth-oriented - higher risk acceptance */
  GROWTH = 'growth',
  /** Aggressive - maximum risk acceptance */
  AGGRESSIVE = 'aggressive'
}

/**
 * Investment goal types
 */
export enum InvestmentGoalType {
  /** Retirement savings */
  RETIREMENT = 'retirement',
  /** Wealth accumulation */
  WEALTH_ACCUMULATION = 'wealth_accumulation',
  /** Income generation */
  INCOME_GENERATION = 'income_generation',
  /** Capital preservation */
  CAPITAL_PRESERVATION = 'capital_preservation',
  /** Education funding */
  EDUCATION = 'education',
  /** Major purchase */
  MAJOR_PURCHASE = 'major_purchase',
  /** Custom goal */
  CUSTOM = 'custom'
}

/**
 * Market trend direction
 */
export enum TrendDirection {
  /** Strong bullish */
  STRONG_BULLISH = 'strong_bullish',
  /** Bullish */
  BULLISH = 'bullish',
  /** Neutral */
  NEUTRAL = 'neutral',
  /** Bearish */
  BEARISH = 'bearish',
  /** Strong bearish */
  STRONG_BEARISH = 'strong_bearish'
}

/**
 * Technical indicator types
 */
export enum TechnicalIndicatorType {
  /** Simple Moving Average */
  SMA = 'sma',
  /** Exponential Moving Average */
  EMA = 'ema',
  /** Relative Strength Index */
  RSI = 'rsi',
  /** Moving Average Convergence Divergence */
  MACD = 'macd',
  /** Bollinger Bands */
  BOLLINGER = 'bollinger',
  /** Stochastic Oscillator */
  STOCHASTIC = 'stochastic',
  /** Average True Range */
  ATR = 'atr',
  /** Volume Weighted Average Price */
  VWAP = 'vwap'
}

/**
 * Rebalancing trigger types
 */
export enum RebalancingTriggerType {
  /** Time-based periodic rebalancing */
  TIME_BASED = 'time-based',
  /** Threshold-based drift rebalancing */
  THRESHOLD = 'threshold',
  /** Event-driven rebalancing */
  EVENT_DRIVEN = 'event-driven',
  /** Tax-loss harvesting opportunity */
  TAX_LOSS_HARVESTING = 'tax-loss-harvesting'
}

/**
 * ESG preference categories
 */
export enum ESGCategory {
  /** Environmental factors */
  ENVIRONMENTAL = 'environmental',
  /** Social factors */
  SOCIAL = 'social',
  /** Governance factors */
  GOVERNANCE = 'governance'
}

/**
 * Portfolio holding representation
 */
export interface PortfolioHolding {
  /** Asset identifier (ticker or fund ID) */
  assetId: string;
  /** Asset name */
  assetName: string;
  /** Asset class */
  assetClass: AssetClass;
  /** Number of shares/units held */
  quantity: number;
  /** Average cost per share */
  averageCost: number;
  /** Current price per share */
  currentPrice: number;
  /** Current market value */
  marketValue: number;
  /** Unrealized gain/loss */
  unrealizedGainLoss: number;
  /** Unrealized gain/loss percentage */
  unrealizedGainLossPercent: number;
  /** Weight in portfolio (percentage) */
  weight: number;
  /** Sector (for equities) */
  sector?: string;
  /** ESG score (0-100) */
  esgScore?: number;
  /** Dividend yield percentage */
  dividendYield?: number;
  /** Expense ratio percentage */
  expenseRatio?: number;
}

/**
 * Portfolio summary metrics
 */
export interface PortfolioSummary {
  /** Total portfolio value */
  totalValue: number;
  /** Total cost basis */
  totalCostBasis: number;
  /** Total unrealized gain/loss */
  totalUnrealizedGainLoss: number;
  /** Total unrealized gain/loss percentage */
  totalUnrealizedGainLossPercent: number;
  /** Number of holdings */
  holdingCount: number;
  /** Cash balance */
  cashBalance: number;
  /** Cash percentage of portfolio */
  cashPercentage: number;
  /** Asset allocation breakdown */
  assetAllocation: AssetAllocation[];
  /** Sector allocation (if applicable) */
  sectorAllocation?: SectorAllocation[];
  /** Geographic allocation */
  geographicAllocation?: GeographicAllocation[];
  /** Last updated timestamp */
  lastUpdated: Date;
}

/**
 * Asset allocation breakdown
 */
export interface AssetAllocation {
  /** Asset class */
  assetClass: AssetClass;
  /** Current allocation percentage */
  currentWeight: number;
  /** Target allocation percentage */
  targetWeight?: number;
  /** Market value in this asset class */
  marketValue: number;
  /** Number of holdings in this class */
  holdingCount: number;
}

/**
 * Sector allocation
 */
export interface SectorAllocation {
  /** Sector name */
  sector: string;
  /** Allocation percentage */
  weight: number;
  /** Market value */
  marketValue: number;
}

/**
 * Geographic allocation
 */
export interface GeographicAllocation {
  /** Region name */
  region: string;
  /** Allocation percentage */
  weight: number;
  /** Market value */
  marketValue: number;
}

/**
 * Portfolio performance metrics
 */
export interface PortfolioPerformance {
  /** Portfolio ID */
  portfolioId: string;
  /** Analysis period start */
  periodStart: Date;
  /** Analysis period end */
  periodEnd: Date;
  /** Total return percentage */
  totalReturn: number;
  /** Annualized return percentage */
  annualizedReturn: number;
  /** Volatility (standard deviation) percentage */
  volatility: number;
  /** Sharpe ratio */
  sharpeRatio: number;
  /** Sortino ratio */
  sortinoRatio: number;
  /** Maximum drawdown percentage */
  maxDrawdown: number;
  /** Maximum drawdown period start */
  maxDrawdownStart?: Date;
  /** Maximum drawdown period end */
  maxDrawdownEnd?: Date;
  /** Beta relative to benchmark */
  beta: number;
  /** Alpha relative to benchmark */
  alpha: number;
  /** Information ratio */
  informationRatio: number;
  /** Tracking error percentage */
  trackingError: number;
  /** Benchmark comparison */
  benchmark: BenchmarkPerformance;
  /** Performance attribution */
  attribution?: PerformanceAttribution;
  /** Monthly returns array */
  monthlyReturns: MonthlyReturn[];
  /** Calculated at timestamp */
  calculatedAt: Date;
}

/**
 * Benchmark performance comparison
 */
export interface BenchmarkPerformance {
  /** Benchmark name */
  name: string;
  /** Benchmark total return percentage */
  totalReturn: number;
  /** Benchmark annualized return percentage */
  annualizedReturn: number;
  /** Benchmark volatility percentage */
  volatility: number;
  /** Benchmark Sharpe ratio */
  sharpeRatio: number;
  /** Excess return over benchmark */
  excessReturn: number;
}

/**
 * Performance attribution analysis
 */
export interface PerformanceAttribution {
  /** Asset allocation effect */
  allocationEffect: number;
  /** Security selection effect */
  selectionEffect: number;
  /** Interaction effect */
  interactionEffect: number;
  /** Total active return */
  totalActiveReturn: number;
  /** Contribution by asset class */
  assetClassContribution: AssetClassContribution[];
}

/**
 * Asset class contribution to performance
 */
export interface AssetClassContribution {
  /** Asset class */
  assetClass: AssetClass;
  /** Portfolio weight */
  weight: number;
  /** Asset class return */
  return_: number;
  /** Contribution to portfolio return */
  contribution: number;
}

/**
 * Monthly return data point
 */
export interface MonthlyReturn {
  /** Month start date */
  month: Date;
  /** Return percentage for the month */
  return_: number;
  /** Cumulative return percentage */
  cumulativeReturn: number;
}

/**
 * Risk assessment result
 */
export interface RiskAssessment {
  /** Portfolio ID */
  portfolioId: string;
  /** Value at Risk (parametric) */
  varParametric: ValueAtRisk;
  /** Value at Risk (historical) */
  varHistorical: ValueAtRisk;
  /** Value at Risk (Monte Carlo) */
  varMonteCarlo: ValueAtRisk;
  /** Conditional Value at Risk (Expected Shortfall) */
  cvar: number;
  /** Correlation matrix */
  correlationMatrix: CorrelationMatrix;
  /** Risk decomposition */
  riskDecomposition: RiskDecomposition;
  /** Stress test results */
  stressTests: StressTestResult[];
  /** Monte Carlo simulation results */
  monteCarloResults?: MonteCarloResults;
  /** Risk tolerance profile */
  riskToleranceProfile?: RiskToleranceProfile;
  /** Assessment timestamp */
  assessedAt: Date;
}

/**
 * Value at Risk calculation
 */
export interface ValueAtRisk {
  /** Confidence level (e.g., 0.95, 0.99) */
  confidenceLevel: number;
  /** Time horizon in days */
  timeHorizon: number;
  /** VaR amount (absolute value) */
  varAmount: number;
  /** VaR percentage of portfolio */
  varPercent: number;
}

/**
 * Correlation matrix between assets
 */
export interface CorrelationMatrix {
  /** Asset IDs in order */
  assetIds: string[];
  /** Correlation values (flattened matrix) */
  correlations: number[][];
}

/**
 * Risk decomposition by asset/factor
 */
export interface RiskDecomposition {
  /** Total portfolio risk (volatility) */
  totalRisk: number;
  /** Marginal contribution to risk by asset */
  marginalContributions: MarginalRiskContribution[];
  /** Component risk by asset class */
  componentRisk: ComponentRisk[];
  /** Diversification ratio */
  diversificationRatio: number;
  /** Concentration risk measure */
  concentrationRisk: number;
}

/**
 * Marginal risk contribution by asset
 */
export interface MarginalRiskContribution {
  /** Asset ID */
  assetId: string;
  /** Marginal contribution to portfolio risk */
  marginalContribution: number;
  /** Percentage contribution to total risk */
  percentContribution: number;
}

/**
 * Component risk by asset class
 */
export interface ComponentRisk {
  /** Asset class */
  assetClass: AssetClass;
  /** Risk contribution (volatility) */
  riskContribution: number;
  /** Percentage of total risk */
  percentOfTotalRisk: number;
}

/**
 * Stress test scenario and result
 */
export interface StressTestResult {
  /** Scenario name */
  scenarioName: string;
  /** Scenario description */
  description: string;
  /** Market shock assumptions */
  assumptions: MarketShock[];
  /** Portfolio impact (loss) */
  portfolioImpact: number;
  /** Portfolio impact percentage */
  impactPercent: number;
  /** Severity level */
  severity: 'low' | 'medium' | 'high' | 'extreme';
}

/**
 * Market shock assumption
 */
export interface MarketShock {
  /** Asset class or factor affected */
  assetClass: AssetClass | string;
  /** Shock percentage */
  shockPercent: number;
}

/**
 * Monte Carlo simulation results
 */
export interface MonteCarloResults {
  /** Number of simulations run */
  simulationCount: number;
  /** Time horizon in years */
  timeHorizon: number;
  /** Percentile outcomes */
  percentiles: SimulationPercentile[];
  /** Probability of loss */
  probabilityOfLoss: number;
  /** Probability of meeting target return */
  probabilityOfTarget: number;
  /** Expected terminal value */
  expectedTerminalValue: number;
  /** Median terminal value */
  medianTerminalValue: number;
  /** Standard deviation of outcomes */
  outcomeStdDev: number;
}

/**
 * Simulation percentile outcome
 */
export interface SimulationPercentile {
  /** Percentile (e.g., 5, 25, 50, 75, 95) */
  percentile: number;
  /** Portfolio value at this percentile */
  portfolioValue: number;
  /** Annualized return at this percentile */
  annualizedReturn: number;
}

/**
 * Risk tolerance profile for user
 */
export interface RiskToleranceProfile {
  /** User ID */
  userId: string;
  /** Assessed risk tolerance level */
  riskLevel: RiskTolerance;
  /** Risk score (0-100) */
  riskScore: number;
  /** Maximum acceptable drawdown percentage */
  maxAcceptableDrawdown: number;
  /** Investment time horizon in years */
  timeHorizon: number;
  /** Liquidity needs (low/medium/high) */
  liquidityNeeds: 'low' | 'medium' | 'high';
  /** Income requirements */
  incomeRequirements: number;
  /** Risk capacity score */
  riskCapacityScore: number;
  /** Risk willingness score */
  riskWillingnessScore: number;
  /** Assessment factors */
  assessmentFactors: RiskAssessmentFactor[];
  /** Profile date */
  profiledAt: Date;
}

/**
 * Risk assessment factor
 */
export interface RiskAssessmentFactor {
  /** Factor name */
  factorName: string;
  /** Factor score */
  score: number;
  /** Factor weight in overall assessment */
  weight: number;
}

/**
 * Rebalancing recommendation
 */
export interface RebalancingRecommendation {
  /** Recommendation ID */
  id: string;
  /** Portfolio ID */
  portfolioId: string;
  /** Trigger type */
  triggerType: RebalancingTriggerType;
  /** Trigger description */
  triggerDescription: string;
  /** Current allocation drift */
  allocationDrift: AllocationDrift[];
  /** Recommended trades */
  recommendedTrades: RecommendedTrade[];
  /** Tax impact analysis */
  taxImpact?: TaxImpactAnalysis;
  /** Cost-benefit analysis */
  costBenefit?: CostBenefitAnalysis;
  /** Priority level */
  priority: 'low' | 'medium' | 'high' | 'urgent';
  /** Recommendation confidence */
  confidence: number;
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Allocation drift from target
 */
export interface AllocationDrift {
  /** Asset class */
  assetClass: AssetClass;
  /** Current allocation percentage */
  currentAllocation: number;
  /** Target allocation percentage */
  targetAllocation: number;
  /** Drift amount (absolute) */
  driftAmount: number;
  /** Drift percentage relative to target */
  driftPercent: number;
  /** Exceeds threshold */
  exceedsThreshold: boolean;
  /** Threshold value */
  threshold: number;
}

/**
 * Recommended trade for rebalancing
 */
export interface RecommendedTrade {
  /** Asset ID */
  assetId: string;
  /** Asset name */
  assetName: string;
  /** Action type */
  action: 'buy' | 'sell';
  /** Number of shares/units */
  quantity: number;
  /** Estimated price per share */
  estimatedPrice: number;
  /** Estimated trade value */
  estimatedValue: number;
  /** Current holding quantity (if selling) */
  currentQuantity?: number;
  /** Tax lot information */
  taxLots?: TaxLotInfo[];
  /** Estimated transaction cost */
  transactionCost?: number;
  /** Estimated tax impact */
  estimatedTaxImpact?: number;
}

/**
 * Tax lot information for trades
 */
export interface TaxLotInfo {
  /** Lot identifier */
  lotId: string;
  /** Acquisition date */
  acquisitionDate: Date;
  /** Quantity in lot */
  quantity: number;
  /** Cost basis per share */
  costBasis: number;
  /** Current value per share */
  currentValue: number;
  /** Unrealized gain/loss */
  unrealizedGainLoss: number;
  /** Holding period type */
  holdingPeriod: 'short-term' | 'long-term';
}

/**
 * Tax impact analysis for rebalancing
 */
export interface TaxImpactAnalysis {
  /** Total short-term capital gains */
  shortTermGains: number;
  /** Total long-term capital gains */
  longTermGains: number;
  /** Total capital losses */
  capitalLosses: number;
  /** Estimated tax liability */
  estimatedTaxLiability: number;
  /** Tax-loss harvesting opportunities */
  harvestingOpportunities: HarvestingOpportunity[];
  /** Net tax impact */
  netTaxImpact: number;
}

/**
 * Tax-loss harvesting opportunity
 */
export interface HarvestingOpportunity {
  /** Asset ID */
  assetId: string;
  /** Asset name */
  assetName: string;
  /** Realizable loss amount */
  lossAmount: number;
  /** Tax benefit estimate */
  taxBenefit: number;
  /** Wash sale risk */
  washSaleRisk: 'low' | 'medium' | 'high';
  /** Similar replacement asset (if available) */
  replacementAsset?: string;
}

/**
 * Cost-benefit analysis for rebalancing
 */
export interface CostBenefitAnalysis {
  /** Expected benefit (risk reduction) */
  expectedBenefit: number;
  /** Transaction costs */
  transactionCosts: number;
  /** Tax costs */
  taxCosts: number;
  /** Total costs */
  totalCosts: number;
  /** Net benefit */
  netBenefit: number;
  /** Benefit-cost ratio */
  benefitCostRatio: number;
  /** Recommendation */
  recommendation: 'proceed' | 'defer' | 'partial';
}

/**
 * Market trend analysis result
 */
export interface MarketTrendAnalysis {
  /** Asset or market identifier */
  assetId: string;
  /** Asset name */
  assetName: string;
  /** Analysis period */
  period: {
    start: Date;
    end: Date;
  };
  /** Overall trend direction */
  trendDirection: TrendDirection;
  /** Trend strength (0-1) */
  trendStrength: number;
  /** Technical indicators */
  technicalIndicators: TechnicalIndicatorResult[];
  /** Support and resistance levels */
  supportResistance: SupportResistanceLevels;
  /** Momentum indicators */
  momentumIndicators: MomentumIndicator[];
  /** Volume analysis */
  volumeAnalysis?: VolumeAnalysis;
  /** Market sentiment */
  marketSentiment?: MarketSentiment;
  /** Economic indicator correlation */
  economicCorrelation?: EconomicCorrelation[];
  /** Analysis timestamp */
  analyzedAt: Date;
}

/**
 * Technical indicator calculation result
 */
export interface TechnicalIndicatorResult {
  /** Indicator type */
  indicatorType: TechnicalIndicatorType;
  /** Current value */
  value: number;
  /** Signal (buy/sell/neutral) */
  signal: 'buy' | 'sell' | 'neutral';
  /** Historical values for charting */
  historicalValues?: number[];
  /** Indicator-specific metadata */
  metadata?: Record<string, number>;
}

/**
 * Support and resistance levels
 */
export interface SupportResistanceLevels {
  /** Strong resistance level */
  strongResistance?: number;
  /** Resistance level */
  resistance?: number;
  /** Minor resistance level */
  minorResistance?: number;
  /** Current price */
  currentPrice: number;
  /** Minor support level */
  minorSupport?: number;
  /** Support level */
  support?: number;
  /** Strong support level */
  strongSupport?: number;
}

/**
 * Momentum indicator
 */
export interface MomentumIndicator {
  /** Indicator name */
  name: string;
  /** Current value */
  value: number;
  /** Signal */
  signal: 'bullish' | 'bearish' | 'neutral';
  /** Divergence detected */
  divergence?: 'bullish' | 'bearish';
}

/**
 * Volume analysis
 */
export interface VolumeAnalysis {
  /** Average volume */
  averageVolume: number;
  /** Current volume */
  currentVolume: number;
  /** Volume trend */
  volumeTrend: 'increasing' | 'decreasing' | 'stable';
  /** On-balance volume trend */
  obvTrend: 'bullish' | 'bearish' | 'neutral';
  /** Volume price trend */
  vptValue?: number;
}

/**
 * Market sentiment analysis
 */
export interface MarketSentiment {
  /** Overall sentiment score (-1 to 1) */
  sentimentScore: number;
  /** Sentiment label */
  sentimentLabel: 'very_bearish' | 'bearish' | 'neutral' | 'bullish' | 'very_bullish';
  /** Fear and Greed index value */
  fearGreedIndex?: number;
  /** Put/call ratio */
  putCallRatio?: number;
  /** VIX level */
  vixLevel?: number;
  /** News sentiment score */
  newsSentiment?: number;
  /** Social media sentiment */
  socialSentiment?: number;
}

/**
 * Economic indicator correlation
 */
export interface EconomicCorrelation {
  /** Economic indicator name */
  indicatorName: string;
  /** Correlation coefficient */
  correlation: number;
  /** Statistical significance */
  pValue?: number;
  /** Leading/lagging relationship */
  relationship: 'leading' | 'lagging' | 'coincident';
}

/**
 * Investment strategy recommendation
 */
export interface InvestmentStrategy {
  /** Strategy ID */
  id: string;
  /** User ID */
  userId: string;
  /** Strategy name */
  name: string;
  /** Strategy description */
  description: string;
  /** Associated goal */
  goal: InvestmentGoal;
  /** Risk tolerance level */
  riskTolerance: RiskTolerance;
  /** Target asset allocation */
  targetAllocation: TargetAllocation[];
  /** Recommended investments */
  recommendedInvestments: InvestmentRecommendation[];
  /** Expected performance metrics */
  expectedMetrics: ExpectedStrategyMetrics;
  /** ESG considerations */
  esgPreferences?: ESGPreferences;
  /** Implementation steps */
  implementationSteps: ImplementationStep[];
  /** Strategy confidence score */
  confidenceScore: number;
  /** Generated at timestamp */
  generatedAt: Date;
  /** Strategy valid until */
  validUntil?: Date;
}

/**
 * Investment goal definition
 */
export interface InvestmentGoal {
  /** Goal type */
  goalType: InvestmentGoalType;
  /** Goal name */
  goalName: string;
  /** Target amount */
  targetAmount: number;
  /** Current amount invested */
  currentAmount: number;
  /** Target date */
  targetDate: Date;
  /** Monthly contribution */
  monthlyContribution: number;
  /** Priority (1-10) */
  priority: number;
}

/**
 * Target allocation for asset class
 */
export interface TargetAllocation {
  /** Asset class */
  assetClass: AssetClass;
  /** Target percentage */
  targetPercent: number;
  /** Minimum acceptable percentage */
  minPercent?: number;
  /** Maximum acceptable percentage */
  maxPercent?: number;
  /** Rationale for allocation */
  rationale?: string;
}

/**
 * Investment recommendation
 */
export interface InvestmentRecommendation {
  /** Asset/fund identifier */
  assetId: string;
  /** Asset name */
  assetName: string;
  /** Asset class */
  assetClass: AssetClass;
  /** Recommendation type */
  recommendationType: 'buy' | 'hold' | 'sell' | 'avoid';
  /** Allocation percentage */
  allocationPercent: number;
  /** Expected annual return */
  expectedReturn: number;
  /** Expected volatility */
  expectedVolatility: number;
  /** Risk rating (1-10) */
  riskRating: number;
  /** ESG score */
  esgScore?: number;
  /** Expense ratio */
  expenseRatio?: number;
  /** Rationale for recommendation */
  rationale: string;
  /** Alternative options */
  alternatives?: string[];
}

/**
 * Expected strategy performance metrics
 */
export interface ExpectedStrategyMetrics {
  /** Expected annual return percentage */
  expectedAnnualReturn: number;
  /** Expected volatility percentage */
  expectedVolatility: number;
  /** Expected Sharpe ratio */
  expectedSharpeRatio: number;
  /** Expected maximum drawdown percentage */
  expectedMaxDrawdown: number;
  /** Probability of meeting goal */
  probabilityOfSuccess: number;
  /** Expected time to goal (years) */
  expectedTimeToGoal?: number;
  /** Monte Carlo success rate */
  monteCarloSuccessRate?: number;
}

/**
 * ESG preferences for strategy
 */
export interface ESGPreferences {
  /** Minimum ESG score requirement */
  minESGScore?: number;
  /** Excluded sectors/industries */
  excludedSectors?: string[];
  /** ESG category weights */
  categoryWeights?: {
    environmental: number;
    social: number;
    governance: number;
  };
  /** Impact investing preference */
  impactInvesting: boolean;
  /** Green energy preference */
  greenEnergyPreference: boolean;
  /** Social responsibility focus */
  socialResponsibility: boolean;
}

/**
 * Implementation step for strategy
 */
export interface ImplementationStep {
  /** Step number */
  stepNumber: number;
  /** Step description */
  description: string;
  /** Action type */
  actionType: 'open_account' | 'fund_account' | 'buy_asset' | 'sell_asset' | 'rebalance' | 'monitor';
  /** Asset details (if applicable) */
  assetDetails?: {
    assetId: string;
    assetName: string;
    amount: number;
  };
  /** Estimated timeline */
  estimatedTimeline?: string;
  /** Priority */
  priority: 'low' | 'medium' | 'high';
}

/**
 * Investment analysis request
 */
export interface InvestmentAnalysisRequest {
  /** User ID */
  userId: string;
  /** Portfolio ID */
  portfolioId: string;
  /** Analysis types requested */
  analysisTypes: InvestmentModelType[];
  /** Analysis period */
  period?: {
    start: Date;
    end: Date;
  };
  /** Include risk assessment */
  includeRiskAssessment: boolean;
  /** Include rebalancing recommendations */
  includeRebalancing: boolean;
  /** Include market trends */
  includeMarketTrends: boolean;
  /** Include strategy recommendations */
  includeStrategy: boolean;
  /** Benchmark identifier */
  benchmarkId?: string;
  /** Risk-free rate for calculations */
  riskFreeRate?: number;
}

/**
 * Investment analysis response
 */
export interface InvestmentAnalysisResponse {
  /** User ID */
  userId: string;
  /** Portfolio ID */
  portfolioId: string;
  /** Portfolio summary */
  portfolioSummary: PortfolioSummary;
  /** Portfolio performance */
  portfolioPerformance?: PortfolioPerformance;
  /** Risk assessment */
  riskAssessment?: RiskAssessment;
  /** Rebalancing recommendations */
  rebalancingRecommendations?: RebalancingRecommendation[];
  /** Market trend analyses */
  marketTrends?: MarketTrendAnalysis[];
  /** Investment strategy recommendations */
  strategyRecommendations?: InvestmentStrategy[];
  /** Overall portfolio health score (0-100) */
  healthScore: number;
  /** Key insights */
  keyInsights: string[];
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Investment model configuration
 */
export interface InvestmentModelConfig {
  /** Portfolio analysis configuration */
  portfolioAnalysis: {
    enabled: boolean;
    /** Default benchmark */
    defaultBenchmark: string;
    /** Risk-free rate */
    riskFreeRate: number;
    /** Minimum data points for analysis */
    minDataPoints: number;
    /** Return calculation method */
    returnMethod: 'time-weighted' | 'money-weighted';
  };
  /** Risk assessment configuration */
  riskAssessment: {
    enabled: boolean;
    /** VaR confidence levels */
    varConfidenceLevels: number[];
    /** VaR time horizon (days) */
    varTimeHorizon: number;
    /** Monte Carlo simulation count */
    monteCarloSimulations: number;
    /** Monte Carlo time horizon (years) */
    monteCarloHorizon: number;
    /** Stress test scenarios */
    stressTestScenarios: string[];
  };
  /** Rebalancing configuration */
  rebalancing: {
    enabled: boolean;
    /** Default drift threshold percentage */
    defaultDriftThreshold: number;
    /** Minimum trade size */
    minTradeSize: number;
    /** Tax-aware rebalancing */
    taxAware: boolean;
    /** Rebalancing frequency */
    rebalanceFrequency: 'monthly' | 'quarterly' | 'semi-annual' | 'annual';
  };
  /** Market trend configuration */
  marketTrend: {
    enabled: boolean;
    /** Technical indicators to calculate */
    indicators: TechnicalIndicatorType[];
    /** Lookback period for analysis (days) */
    lookbackPeriod: number;
    /** Include sentiment analysis */
    includeSentiment: boolean;
  };
  /** Strategy generation configuration */
  strategyGeneration: {
    enabled: boolean;
    /** Maximum recommendations */
    maxRecommendations: number;
    /** Minimum confidence threshold */
    minConfidenceThreshold: number;
    /** Include ESG options */
    includeESG: boolean;
    /** Default investment universe */
    defaultUniverse: string;
  };
}

/**
 * Default investment model configuration
 */
export const DEFAULT_INVESTMENT_MODEL_CONFIG: InvestmentModelConfig = {
  portfolioAnalysis: {
    enabled: true,
    defaultBenchmark: 'SPY',
    riskFreeRate: 0.045,
    minDataPoints: 30,
    returnMethod: 'time-weighted'
  },
  riskAssessment: {
    enabled: true,
    varConfidenceLevels: [0.95, 0.99],
    varTimeHorizon: 1,
    monteCarloSimulations: 10000,
    monteCarloHorizon: 10,
    stressTestScenarios: ['2008-financial-crisis', '2020-pandemic', 'stagflation', 'rate-hike']
  },
  rebalancing: {
    enabled: true,
    defaultDriftThreshold: 5,
    minTradeSize: 100,
    taxAware: true,
    rebalanceFrequency: 'quarterly'
  },
  marketTrend: {
    enabled: true,
    indicators: [
      TechnicalIndicatorType.SMA,
      TechnicalIndicatorType.EMA,
      TechnicalIndicatorType.RSI,
      TechnicalIndicatorType.MACD,
      TechnicalIndicatorType.BOLLINGER
    ],
    lookbackPeriod: 252,
    includeSentiment: true
  },
  strategyGeneration: {
    enabled: true,
    maxRecommendations: 10,
    minConfidenceThreshold: 0.7,
    includeESG: true,
    defaultUniverse: 'global-diversified'
  }
};
