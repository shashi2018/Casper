/**
 * Casper Investment Strategy - Personalized Investment Strategy Generator
 * 
 * Implements goal-based investment recommendations, risk tolerance-based
 * asset allocation, time horizon considerations, and ESG preferences
 * integration.
 * 
 * @module @casper/ml/models/investment/strategy-generator
 */

import {
  InvestmentStrategy,
  InvestmentGoal,
  InvestmentGoalType,
  RiskTolerance,
  TargetAllocation,
  InvestmentRecommendation,
  ExpectedStrategyMetrics,
  ESGPreferences,
  ImplementationStep,
  AssetClass
} from './types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Configuration for strategy generation
 */
export interface StrategyGeneratorConfig {
  /** Maximum number of recommendations */
  maxRecommendations: number;
  /** Minimum confidence threshold */
  minConfidenceThreshold: number;
  /** Include ESG options */
  includeESG: boolean;
  /** Default investment universe */
  defaultUniverse: string;
  /** Risk-free rate */
  riskFreeRate: number;
}

const DEFAULT_CONFIG: StrategyGeneratorConfig = {
  maxRecommendations: 10,
  minConfidenceThreshold: 0.7,
  includeESG: true,
  defaultUniverse: 'global-diversified',
  riskFreeRate: 0.045
};

/**
 * User profile for strategy generation
 */
export interface UserProfile {
  userId: string;
  riskTolerance: RiskTolerance;
  investmentGoal: InvestmentGoal;
  timeHorizon: number;
  monthlyContribution: number;
  currentPortfolioValue: number;
  esgPreferences?: ESGPreferences;
  incomeLevel: 'low' | 'medium' | 'high';
  investmentExperience: 'beginner' | 'intermediate' | 'advanced';
}

/**
 * Strategy Generator Service
 * 
 * Generates personalized investment strategies based on user
 * goals, risk tolerance, time horizon, and preferences.
 */
export class StrategyGeneratorService {
  private config: StrategyGeneratorConfig;
  private logger: ServiceLogger;

  constructor(config?: Partial<StrategyGeneratorConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Generate personalized investment strategy
   * 
   * @param profile - User profile
   * @param marketConditions - Current market conditions (optional)
   * @returns Generated investment strategy
   */
  generateStrategy(
    profile: UserProfile,
    marketConditions?: Record<string, unknown>
  ): InvestmentStrategy {
    // Generate target allocation based on risk tolerance and goals
    const targetAllocation = this.generateTargetAllocation(
      profile.riskTolerance,
      profile.investmentGoal,
      profile.timeHorizon
    );

    // Generate investment recommendations
    const recommendedInvestments = this.generateInvestmentRecommendations(
      targetAllocation,
      profile.esgPreferences
    );

    // Calculate expected metrics
    const expectedMetrics = this.calculateExpectedMetrics(
      targetAllocation,
      profile.riskTolerance,
      profile.investmentGoal
    );

    // Generate implementation steps
    const implementationSteps = this.generateImplementationSteps(
      profile,
      recommendedInvestments
    );

    // Calculate confidence score
    const confidenceScore = this.calculateConfidenceScore(profile, targetAllocation);

    // Calculate valid until date (strategy review period)
    const validUntil = new Date();
    validUntil.setMonth(validUntil.getMonth() + 3); // Review every 3 months

    return {
      id: `strategy-${profile.userId}-${Date.now()}`,
      userId: profile.userId,
      name: this.generateStrategyName(profile),
      description: this.generateStrategyDescription(profile),
      goal: profile.investmentGoal,
      riskTolerance: profile.riskTolerance,
      targetAllocation,
      recommendedInvestments,
      expectedMetrics,
      esgPreferences: profile.esgPreferences,
      implementationSteps,
      confidenceScore,
      generatedAt: new Date(),
      validUntil
    };
  }

  /**
   * Generate target asset allocation based on risk profile
   */
  private generateTargetAllocation(
    riskTolerance: RiskTolerance,
    goal: InvestmentGoal,
    timeHorizon: number
  ): TargetAllocation[] {
    const baseAllocation = this.getBaseAllocation(riskTolerance);
    
    // Adjust for time horizon
    const timeAdjustedAllocation = this.adjustForTimeHorizon(baseAllocation, timeHorizon);
    
    // Adjust for specific goal type
    const goalAdjustedAllocation = this.adjustForGoal(timeAdjustedAllocation, goal.goalType);
    
    return goalAdjustedAllocation;
  }

  /**
   * Get base allocation for risk tolerance level
   */
  private getBaseAllocation(riskTolerance: RiskTolerance): TargetAllocation[] {
    switch (riskTolerance) {
      case RiskTolerance.VERY_CONSERVATIVE:
        return [
          { assetClass: AssetClass.CASH, targetPercent: 30, minPercent: 20, maxPercent: 40, rationale: 'High liquidity for capital preservation' },
          { assetClass: AssetClass.GOVERNMENT_BOND, targetPercent: 40, minPercent: 30, maxPercent: 50, rationale: 'Low-risk fixed income' },
          { assetClass: AssetClass.CORPORATE_BOND, targetPercent: 20, minPercent: 10, maxPercent: 30, rationale: 'Moderate yield with low risk' },
          { assetClass: AssetClass.DOMESTIC_EQUITY, targetPercent: 10, minPercent: 5, maxPercent: 15, rationale: 'Limited equity exposure' }
        ];
      case RiskTolerance.CONSERVATIVE:
        return [
          { assetClass: AssetClass.CASH, targetPercent: 15, minPercent: 10, maxPercent: 20, rationale: 'Emergency fund and liquidity' },
          { assetClass: AssetClass.GOVERNMENT_BOND, targetPercent: 30, minPercent: 20, maxPercent: 40, rationale: 'Stable fixed income' },
          { assetClass: AssetClass.CORPORATE_BOND, targetPercent: 25, minPercent: 15, maxPercent: 35, rationale: 'Income generation' },
          { assetClass: AssetClass.DOMESTIC_EQUITY, targetPercent: 20, minPercent: 15, maxPercent: 25, rationale: 'Moderate growth' },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, targetPercent: 10, minPercent: 5, maxPercent: 15, rationale: 'Geographic diversification' }
        ];
      case RiskTolerance.MODERATE:
        return [
          { assetClass: AssetClass.CASH, targetPercent: 10, minPercent: 5, maxPercent: 15, rationale: 'Liquidity buffer' },
          { assetClass: AssetClass.GOVERNMENT_BOND, targetPercent: 20, minPercent: 15, maxPercent: 25, rationale: 'Stability' },
          { assetClass: AssetClass.CORPORATE_BOND, targetPercent: 15, minPercent: 10, maxPercent: 20, rationale: 'Income' },
          { assetClass: AssetClass.DOMESTIC_EQUITY, targetPercent: 30, minPercent: 25, maxPercent: 35, rationale: 'Core growth' },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, targetPercent: 15, minPercent: 10, maxPercent: 20, rationale: 'International diversification' },
          { assetClass: AssetClass.REAL_ESTATE, targetPercent: 10, minPercent: 5, maxPercent: 15, rationale: 'Inflation hedge' }
        ];
      case RiskTolerance.GROWTH:
        return [
          { assetClass: AssetClass.CASH, targetPercent: 5, minPercent: 2, maxPercent: 10, rationale: 'Minimal cash drag' },
          { assetClass: AssetClass.GOVERNMENT_BOND, targetPercent: 10, minPercent: 5, maxPercent: 15, rationale: 'Portfolio stability' },
          { assetClass: AssetClass.CORPORATE_BOND, targetPercent: 10, minPercent: 5, maxPercent: 15, rationale: 'Income diversification' },
          { assetClass: AssetClass.DOMESTIC_EQUITY, targetPercent: 35, minPercent: 25, maxPercent: 45, rationale: 'Primary growth engine' },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, targetPercent: 20, minPercent: 15, maxPercent: 25, rationale: 'Global growth' },
          { assetClass: AssetClass.EMERGING_EQUITY, targetPercent: 10, minPercent: 5, maxPercent: 15, rationale: 'High growth potential' },
          { assetClass: AssetClass.REAL_ESTATE, targetPercent: 10, minPercent: 5, maxPercent: 15, rationale: 'Alternative exposure' }
        ];
      case RiskTolerance.AGGRESSIVE:
        return [
          { assetClass: AssetClass.CASH, targetPercent: 2, minPercent: 0, maxPercent: 5, rationale: 'Minimal cash' },
          { assetClass: AssetClass.DOMESTIC_EQUITY, targetPercent: 35, minPercent: 25, maxPercent: 45, rationale: 'Maximum growth' },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, targetPercent: 20, minPercent: 15, maxPercent: 25, rationale: 'Global exposure' },
          { assetClass: AssetClass.EMERGING_EQUITY, targetPercent: 15, minPercent: 10, maxPercent: 20, rationale: 'Emerging market growth' },
          { assetClass: AssetClass.REAL_ESTATE, targetPercent: 10, minPercent: 5, maxPercent: 15, rationale: 'Alternative assets' },
          { assetClass: AssetClass.COMMODITIES, targetPercent: 8, minPercent: 3, maxPercent: 12, rationale: 'Inflation protection' },
          { assetClass: AssetClass.CRYPTO, targetPercent: 5, minPercent: 0, maxPercent: 10, rationale: 'Speculative growth' },
          { assetClass: AssetClass.ALTERNATIVES, targetPercent: 5, minPercent: 0, maxPercent: 10, rationale: 'Diversification' }
        ];
      default:
        return this.getBaseAllocation(RiskTolerance.MODERATE);
    }
  }

  /**
   * Adjust allocation based on time horizon
   */
  private adjustForTimeHorizon(allocation: TargetAllocation[], timeHorizon: number): TargetAllocation[] {
    const adjusted = [...allocation];
    
    if (timeHorizon < 3) {
      // Short horizon - reduce equities, increase bonds/cash
      for (const a of adjusted) {
        if (a.assetClass === AssetClass.CASH) a.targetPercent = Math.min(a.targetPercent + 10, a.maxPercent || 100);
        if (a.assetClass === AssetClass.GOVERNMENT_BOND) a.targetPercent = Math.min(a.targetPercent + 10, a.maxPercent || 100);
        if (a.assetClass === AssetClass.DOMESTIC_EQUITY || a.assetClass === AssetClass.INTERNATIONAL_EQUITY) {
          a.targetPercent = Math.max(a.targetPercent - 10, a.minPercent || 0);
        }
      }
    } else if (timeHorizon > 20) {
      // Long horizon - can afford more equities
      for (const a of adjusted) {
        if (a.assetClass === AssetClass.CASH) a.targetPercent = Math.max(a.targetPercent - 5, a.minPercent || 0);
        if (a.assetClass === AssetClass.DOMESTIC_EQUITY || a.assetClass === AssetClass.INTERNATIONAL_EQUITY) {
          a.targetPercent = Math.min(a.targetPercent + 5, a.maxPercent || 100);
        }
      }
    }
    
    return adjusted;
  }

  /**
   * Adjust allocation based on goal type
   */
  private adjustForGoal(allocation: TargetAllocation[], goalType: InvestmentGoalType): TargetAllocation[] {
    const adjusted = [...allocation];
    
    switch (goalType) {
      case InvestmentGoalType.RETIREMENT:
        // Target date glide path - more conservative as target approaches
        break;
      case InvestmentGoalType.INCOME_GENERATION:
        // Increase bonds and dividend-paying equities
        for (const a of adjusted) {
          if (a.assetClass === AssetClass.CORPORATE_BOND || a.assetClass === AssetClass.HIGH_YIELD_BOND) {
            a.targetPercent = Math.min(a.targetPercent + 10, a.maxPercent || 100);
          }
        }
        break;
      case InvestmentGoalType.CAPITAL_PRESERVATION:
        // Increase cash and government bonds
        for (const a of adjusted) {
          if (a.assetClass === AssetClass.CASH || a.assetClass === AssetClass.GOVERNMENT_BOND) {
            a.targetPercent = Math.min(a.targetPercent + 10, a.maxPercent || 100);
          }
          if (a.assetClass === AssetClass.DOMESTIC_EQUITY || a.assetClass === AssetClass.EMERGING_EQUITY) {
            a.targetPercent = Math.max(a.targetPercent - 10, a.minPercent || 0);
          }
        }
        break;
      default:
        break;
    }
    
    return adjusted;
  }

  /**
   * Generate specific investment recommendations
   */
  private generateInvestmentRecommendations(
    targetAllocation: TargetAllocation[],
    esgPreferences?: ESGPreferences
  ): InvestmentRecommendation[] {
    const recommendations: InvestmentRecommendation[] = [];
    
    for (const allocation of targetAllocation) {
      const recommendation = this.createInvestmentRecommendation(allocation, esgPreferences);
      if (recommendation) {
        recommendations.push(recommendation);
      }
    }
    
    return recommendations.slice(0, this.config.maxRecommendations);
  }

  /**
   * Create a single investment recommendation
   */
  private createInvestmentRecommendation(
    allocation: TargetAllocation,
    esgPreferences?: ESGPreferences
  ): InvestmentRecommendation | null {
    // In a real system, this would query a database of available investments
    // For now, we'll create generic index fund recommendations
    
    const expectedReturn = this.getExpectedReturn(allocation.assetClass);
    const expectedVolatility = this.getExpectedVolatility(allocation.assetClass);
    const riskRating = this.getRiskRating(allocation.assetClass);
    const esgScore = esgPreferences ? this.getESGScore(allocation.assetClass) : undefined;
    
    return {
      assetId: `fund-${allocation.assetClass}`,
      assetName: this.getAssetName(allocation.assetClass),
      assetClass: allocation.assetClass,
      recommendationType: 'buy',
      allocationPercent: allocation.targetPercent,
      expectedReturn,
      expectedVolatility,
      riskRating,
      esgScore,
      expenseRatio: this.getExpenseRatio(allocation.assetClass),
      rationale: allocation.rationale || `Diversified exposure to ${allocation.assetClass}`,
      alternatives: [`alt-fund-${allocation.assetClass}`]
    };
  }

  /**
   * Get expected annual return for asset class
   */
  private getExpectedReturn(assetClass: AssetClass): number {
    const returns: Record<AssetClass, number> = {
      [AssetClass.CASH]: 0.02,
      [AssetClass.GOVERNMENT_BOND]: 0.035,
      [AssetClass.CORPORATE_BOND]: 0.045,
      [AssetClass.HIGH_YIELD_BOND]: 0.055,
      [AssetClass.DOMESTIC_EQUITY]: 0.08,
      [AssetClass.INTERNATIONAL_EQUITY]: 0.075,
      [AssetClass.EMERGING_EQUITY]: 0.09,
      [AssetClass.REAL_ESTATE]: 0.07,
      [AssetClass.COMMODITIES]: 0.05,
      [AssetClass.CRYPTO]: 0.15,
      [AssetClass.ALTERNATIVES]: 0.08
    };
    return returns[assetClass] || 0.06;
  }

  /**
   * Get expected volatility for asset class
   */
  private getExpectedVolatility(assetClass: AssetClass): number {
    const volatilities: Record<AssetClass, number> = {
      [AssetClass.CASH]: 0.01,
      [AssetClass.GOVERNMENT_BOND]: 0.04,
      [AssetClass.CORPORATE_BOND]: 0.05,
      [AssetClass.HIGH_YIELD_BOND]: 0.08,
      [AssetClass.DOMESTIC_EQUITY]: 0.15,
      [AssetClass.INTERNATIONAL_EQUITY]: 0.17,
      [AssetClass.EMERGING_EQUITY]: 0.22,
      [AssetClass.REAL_ESTATE]: 0.18,
      [AssetClass.COMMODITIES]: 0.20,
      [AssetClass.CRYPTO]: 0.60,
      [AssetClass.ALTERNATIVES]: 0.15
    };
    return volatilities[assetClass] || 0.12;
  }

  /**
   * Get risk rating (1-10) for asset class
   */
  private getRiskRating(assetClass: AssetClass): number {
    const ratings: Record<AssetClass, number> = {
      [AssetClass.CASH]: 1,
      [AssetClass.GOVERNMENT_BOND]: 2,
      [AssetClass.CORPORATE_BOND]: 3,
      [AssetClass.HIGH_YIELD_BOND]: 5,
      [AssetClass.DOMESTIC_EQUITY]: 6,
      [AssetClass.INTERNATIONAL_EQUITY]: 6,
      [AssetClass.EMERGING_EQUITY]: 8,
      [AssetClass.REAL_ESTATE]: 6,
      [AssetClass.COMMODITIES]: 7,
      [AssetClass.CRYPTO]: 10,
      [AssetClass.ALTERNATIVES]: 6
    };
    return ratings[assetClass] || 5;
  }

  /**
   * Get ESG score for asset class
   */
  private getESGScore(assetClass: AssetClass): number {
    const scores: Record<AssetClass, number> = {
      [AssetClass.CASH]: 50,
      [AssetClass.GOVERNMENT_BOND]: 60,
      [AssetClass.CORPORATE_BOND]: 55,
      [AssetClass.HIGH_YIELD_BOND]: 40,
      [AssetClass.DOMESTIC_EQUITY]: 65,
      [AssetClass.INTERNATIONAL_EQUITY]: 60,
      [AssetClass.EMERGING_EQUITY]: 45,
      [AssetClass.REAL_ESTATE]: 55,
      [AssetClass.COMMODITIES]: 35,
      [AssetClass.CRYPTO]: 20,
      [AssetClass.ALTERNATIVES]: 50
    };
    return scores[assetClass] || 50;
  }

  /**
   * Get expense ratio for asset class
   */
  private getExpenseRatio(assetClass: AssetClass): number {
    const ratios: Record<AssetClass, number> = {
      [AssetClass.CASH]: 0.05,
      [AssetClass.GOVERNMENT_BOND]: 0.10,
      [AssetClass.CORPORATE_BOND]: 0.15,
      [AssetClass.HIGH_YIELD_BOND]: 0.25,
      [AssetClass.DOMESTIC_EQUITY]: 0.10,
      [AssetClass.INTERNATIONAL_EQUITY]: 0.15,
      [AssetClass.EMERGING_EQUITY]: 0.25,
      [AssetClass.REAL_ESTATE]: 0.20,
      [AssetClass.COMMODITIES]: 0.30,
      [AssetClass.CRYPTO]: 0.50,
      [AssetClass.ALTERNATIVES]: 0.35
    };
    return ratios[assetClass] || 0.15;
  }

  /**
   * Get human-readable asset name
   */
  private getAssetName(assetClass: AssetClass): string {
    const names: Record<AssetClass, string> = {
      [AssetClass.CASH]: 'Money Market Fund',
      [AssetClass.GOVERNMENT_BOND]: 'US Treasury Bond Index',
      [AssetClass.CORPORATE_BOND]: 'Investment Grade Corporate Bond Index',
      [AssetClass.HIGH_YIELD_BOND]: 'High Yield Bond Index',
      [AssetClass.DOMESTIC_EQUITY]: 'S&P 500 Index Fund',
      [AssetClass.INTERNATIONAL_EQUITY]: 'International Developed Markets Index',
      [AssetClass.EMERGING_EQUITY]: 'Emerging Markets Index Fund',
      [AssetClass.REAL_ESTATE]: 'REIT Index Fund',
      [AssetClass.COMMODITIES]: 'Broad Commodities Index',
      [AssetClass.CRYPTO]: 'Bitcoin ETF',
      [AssetClass.ALTERNATIVES]: 'Multi-Strategy Alternative Fund'
    };
    return names[assetClass] || 'Diversified Fund';
  }

  /**
   * Calculate expected strategy metrics
   */
  private calculateExpectedMetrics(
    targetAllocation: TargetAllocation[],
    riskTolerance: RiskTolerance,
    goal: InvestmentGoal
  ): ExpectedStrategyMetrics {
    // Calculate weighted average return and volatility
    let expectedReturn = 0;
    let expectedVolatility = 0;
    
    for (const allocation of targetAllocation) {
      const weight = allocation.targetPercent / 100;
      expectedReturn += weight * this.getExpectedReturn(allocation.assetClass);
      expectedVolatility += Math.pow(weight * this.getExpectedVolatility(allocation.assetClass), 2);
    }
    
    expectedVolatility = Math.sqrt(expectedVolatility);
    
    const sharpeRatio = (expectedReturn - this.config.riskFreeRate) / expectedVolatility;
    
    // Estimate max drawdown (simplified: 2x volatility for equities)
    const equityWeight = targetAllocation
      .filter(a => a.assetClass.includes('EQUITY'))
      .reduce((sum, a) => sum + a.targetPercent, 0) / 100;
    const expectedMaxDrawdown = expectedVolatility * 2 * equityWeight;
    
    // Monte Carlo success rate (simplified)
    const yearsToGoal = goal.targetAmount > 0 && goal.currentAmount >= 0
      ? this.estimateYearsToGoal(goal.currentAmount, goal.targetAmount, expectedReturn, goal.monthlyContribution)
      : goal.targetDate ? (goal.targetDate.getTime() - Date.now()) / (365.25 * 24 * 60 * 60 * 1000) : 10;
    
    const probabilityOfSuccess = this.estimateSuccessRate(expectedReturn, expectedVolatility, yearsToGoal);

    return {
      expectedAnnualReturn: expectedReturn * 100,
      expectedVolatility: expectedVolatility * 100,
      expectedSharpeRatio: Math.round(sharpeRatio * 100) / 100,
      expectedMaxDrawdown: expectedMaxDrawdown * 100,
      probabilityOfSuccess,
      expectedTimeToGoal: yearsToGoal,
      monteCarloSuccessRate: probabilityOfSuccess
    };
  }

  /**
   * Estimate years to reach goal
   */
  private estimateYearsToGoal(
    currentAmount: number,
    targetAmount: number,
    annualReturn: number,
    monthlyContribution: number
  ): number {
    if (currentAmount >= targetAmount) return 0;
    if (annualReturn === 0 && monthlyContribution === 0) return Infinity;
    
    const monthlyReturn = annualReturn / 12;
    let months = 0;
    let balance = currentAmount;
    
    while (balance < targetAmount && months < 600) { // Cap at 50 years
      balance = balance * (1 + monthlyReturn) + monthlyContribution;
      months++;
    }
    
    return months / 12;
  }

  /**
   * Estimate probability of success
   */
  private estimateSuccessRate(
    expectedReturn: number,
    volatility: number,
    years: number
  ): number {
    // Simplified Monte Carlo success estimation
    if (years <= 0) return 100;
    
    const annualizedVolatility = volatility / Math.sqrt(years);
    const zScore = expectedReturn / annualizedVolatility;
    
    // Approximate normal CDF
    const probability = 0.5 * (1 + this.erf(zScore / Math.sqrt(2)));
    return Math.round(probability * 100);
  }

  /**
   * Error function approximation for normal CDF
   */
  private erf(x: number): number {
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const p = 0.3275911;
    
    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    
    const t = 1.0 / (1.0 + p * x);
    const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
    
    return sign * y;
  }

  /**
   * Generate implementation steps
   */
  private generateImplementationSteps(
    profile: UserProfile,
    recommendations: InvestmentRecommendation[]
  ): ImplementationStep[] {
    const steps: ImplementationStep[] = [];
    let stepNumber = 1;

    // Step 1: Account setup (if needed)
    if (profile.currentPortfolioValue === 0) {
      steps.push({
        stepNumber: stepNumber++,
        description: 'Open investment account with recommended broker',
        actionType: 'open_account',
        estimatedTimeline: '1-2 days',
        priority: 'high'
      });
    }

    // Step 2: Fund account
    steps.push({
      stepNumber: stepNumber++,
      description: `Fund account with initial investment of $${profile.currentPortfolioValue.toLocaleString()}`,
      actionType: 'fund_account',
      estimatedTimeline: '3-5 business days',
      priority: 'high'
    });

    // Step 3: Buy recommended investments
    for (const rec of recommendations.slice(0, 5)) {
      const amount = (profile.currentPortfolioValue * rec.allocationPercent) / 100;
      if (amount > 100) {
        steps.push({
          stepNumber: stepNumber++,
          description: `Purchase ${rec.assetName} (${rec.allocationPercent}% allocation)`,
          actionType: 'buy_asset',
          assetDetails: {
            assetId: rec.assetId,
            assetName: rec.assetName,
            amount
          },
          estimatedTimeline: '1 day',
          priority: rec.allocationPercent > 20 ? 'high' : 'medium'
        });
      }
    }

    // Step 4: Set up recurring contributions
    if (profile.monthlyContribution > 0) {
      steps.push({
        stepNumber: stepNumber++,
        description: `Set up monthly contribution of $${profile.monthlyContribution.toLocaleString()}`,
        actionType: 'monitor',
        estimatedTimeline: 'Ongoing',
        priority: 'medium'
      });
    }

    // Step 5: Review schedule
    steps.push({
      stepNumber: stepNumber++,
      description: 'Schedule quarterly portfolio review',
      actionType: 'rebalance',
      estimatedTimeline: 'Every 3 months',
      priority: 'medium'
    });

    return steps;
  }

  /**
   * Calculate confidence score for strategy
   */
  private calculateConfidenceScore(
    profile: UserProfile,
    targetAllocation: TargetAllocation[]
  ): number {
    let score = 0.7; // Base confidence
    
    // Higher confidence with more experience
    if (profile.investmentExperience === 'advanced') score += 0.1;
    else if (profile.investmentExperience === 'intermediate') score += 0.05;
    
    // Higher confidence with longer time horizon
    if (profile.timeHorizon > 10) score += 0.1;
    else if (profile.timeHorizon > 5) score += 0.05;
    
    // Higher confidence with higher income
    if (profile.incomeLevel === 'high') score += 0.05;
    
    return Math.min(0.95, Math.round(score * 100) / 100);
  }

  /**
   * Generate strategy name
   */
  private generateStrategyName(profile: UserProfile): string {
    const riskNames: Record<RiskTolerance, string> = {
      [RiskTolerance.VERY_CONSERVATIVE]: 'Capital Preservation',
      [RiskTolerance.CONSERVATIVE]: 'Conservative Income',
      [RiskTolerance.MODERATE]: 'Balanced Growth',
      [RiskTolerance.GROWTH]: 'Growth Oriented',
      [RiskTolerance.AGGRESSIVE]: 'Aggressive Growth'
    };
    
    const goalNames: Record<InvestmentGoalType, string> = {
      [InvestmentGoalType.RETIREMENT]: 'Retirement',
      [InvestmentGoalType.WEALTH_ACCUMULATION]: 'Wealth Building',
      [InvestmentGoalType.INCOME_GENERATION]: 'Income Focus',
      [InvestmentGoalType.CAPITAL_PRESERVATION]: 'Capital Protection',
      [InvestmentGoalType.EDUCATION]: 'Education Fund',
      [InvestmentGoalType.MAJOR_PURCHASE]: 'Major Purchase',
      [InvestmentGoalType.CUSTOM]: 'Custom Goal'
    };
    
    return `${riskNames[profile.riskTolerance]} ${goalNames[profile.investmentGoal.goalType]}`;
  }

  /**
   * Generate strategy description
   */
  private generateStrategyDescription(profile: UserProfile): string {
    return `This ${profile.riskTolerance} strategy is designed for ${profile.investmentGoal.goalName} with a ${profile.timeHorizon}-year time horizon. The portfolio balances growth and risk according to your ${profile.riskTolerance} risk tolerance, with ${profile.esgPreferences ? 'ESG-conscious ' : ''}investment selections optimized for your financial goals.`;
  }
}

/**
 * Factory function to create StrategyGeneratorService
 */
export function createStrategyGeneratorService(
  config?: Partial<StrategyGeneratorConfig>,
  logger?: ServiceLogger
): StrategyGeneratorService {
  return new StrategyGeneratorService(config, logger);
}
