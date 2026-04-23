/**
 * Casper Investment Strategy - Risk Assessment Algorithms
 * 
 * Implements Value at Risk (VaR) calculations, Monte Carlo simulations
 * for risk modeling, correlation analysis between assets, and risk
 * tolerance profiling based on user data.
 * 
 * @module @casper/ml/models/investment/risk-assessor
 */

import {
  RiskAssessment,
  ValueAtRisk,
  CorrelationMatrix,
  RiskDecomposition,
  MarginalRiskContribution,
  ComponentRisk,
  StressTestResult,
  MarketShock,
  MonteCarloResults,
  SimulationPercentile,
  RiskToleranceProfile,
  RiskTolerance,
  RiskAssessmentFactor,
  PortfolioHolding,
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

/**
 * Default logger implementation
 */
const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Configuration for risk assessment
 */
export interface RiskAssessorConfig {
  /** VaR confidence levels */
  varConfidenceLevels: number[];
  /** VaR time horizon in days */
  varTimeHorizon: number;
  /** Number of Monte Carlo simulations */
  monteCarloSimulations: number;
  /** Monte Carlo time horizon in years */
  monteCarloHorizon: number;
  /** Stress test scenario names */
  stressTestScenarios: string[];
  /** Risk-free rate */
  riskFreeRate: number;
}

/**
 * Default configuration
 */
const DEFAULT_CONFIG: RiskAssessorConfig = {
  varConfidenceLevels: [0.95, 0.99],
  varTimeHorizon: 1,
  monteCarloSimulations: 10000,
  monteCarloHorizon: 10,
  stressTestScenarios: ['2008-financial-crisis', '2020-pandemic', 'stagflation', 'rate-hike'],
  riskFreeRate: 0.045
};

/**
 * Historical returns data for an asset
 */
interface AssetReturns {
  assetId: string;
  returns: number[];
  mean: number;
  stdDev: number;
}

/**
 * Risk Assessment Service
 * 
 * Provides comprehensive risk analysis including VaR calculations,
 * Monte Carlo simulations, correlation analysis, and stress testing.
 */
export class RiskAssessorService {
  private config: RiskAssessorConfig;
  private logger: ServiceLogger;

  constructor(config?: Partial<RiskAssessorConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Perform comprehensive risk assessment
   * 
   * @param portfolioId - Portfolio identifier
   * @param holdings - Portfolio holdings
   * @param assetReturns - Historical returns for each asset
   * @param portfolioValue - Total portfolio value
   * @returns Complete risk assessment
   */
  async assessRisk(
    portfolioId: string,
    holdings: PortfolioHolding[],
    assetReturns: AssetReturns[],
    portfolioValue: number,
    riskToleranceProfile?: RiskToleranceProfile
  ): Promise<RiskAssessment> {
    // Calculate VaR using different methods
    const varParametric = this.calculateParametricVaR(assetReturns, holdings, portfolioValue, this.config.varConfidenceLevels[0], this.config.varTimeHorizon);
    const varHistorical = this.calculateHistoricalVaR(assetReturns, holdings, portfolioValue, this.config.varConfidenceLevels[0], this.config.varTimeHorizon);
    const varMonteCarlo = await this.calculateMonteCarloVaR(assetReturns, holdings, portfolioValue, this.config.varConfidenceLevels[0], this.config.varTimeHorizon);

    // Calculate Conditional VaR (Expected Shortfall)
    const cvar = this.calculateCVaR(assetReturns, holdings, portfolioValue, this.config.varConfidenceLevels[0]);

    // Calculate correlation matrix
    const correlationMatrix = this.calculateCorrelationMatrix(assetReturns);

    // Calculate risk decomposition
    const riskDecomposition = this.calculateRiskDecomposition(assetReturns, holdings, portfolioValue);

    // Run stress tests
    const stressTests = this.runStressTests(holdings, portfolioValue);

    // Run Monte Carlo simulation
    const monteCarloResults = await this.runMonteCarloSimulation(assetReturns, holdings, portfolioValue);

    return {
      portfolioId,
      varParametric,
      varHistorical,
      varMonteCarlo,
      cvar,
      correlationMatrix,
      riskDecomposition,
      stressTests,
      monteCarloResults,
      riskToleranceProfile,
      assessedAt: new Date()
    };
  }

  /**
   * Calculate parametric VaR (variance-covariance method)
   * 
   * @param assetReturns - Asset returns data
   * @param holdings - Portfolio holdings
   * @param portfolioValue - Total portfolio value
   * @param confidenceLevel - Confidence level (e.g., 0.95)
   * @param timeHorizon - Time horizon in days
   * @returns Value at Risk
   */
  calculateParametricVaR(
    assetReturns: AssetReturns[],
    holdings: PortfolioHolding[],
    portfolioValue: number,
    confidenceLevel: number = 0.95,
    timeHorizon: number = 1
  ): ValueAtRisk {
    // Calculate portfolio weighted return and volatility
    const totalValue = holdings.reduce((sum, h) => sum + h.marketValue, 0);
    if (totalValue === 0 || assetReturns.length === 0) {
      return { confidenceLevel, timeHorizon, varAmount: 0, varPercent: 0 };
    }

    let portfolioMean = 0;
    let portfolioVariance = 0;

    for (const holding of holdings) {
      const weight = holding.marketValue / totalValue;
      const assetReturn = assetReturns.find(a => a.assetId === holding.assetId);
      if (assetReturn) {
        portfolioMean += weight * assetReturn.mean;
        portfolioVariance += Math.pow(weight * assetReturn.stdDev, 2);
      }
    }

    // Z-score for confidence level
    const zScore = this.getZScore(confidenceLevel);
    
    // VaR calculation
    const dailyVol = Math.sqrt(portfolioVariance);
    const horizonVol = dailyVol * Math.sqrt(timeHorizon);
    const varPercent = (portfolioMean * timeHorizon - zScore * horizonVol) * 100;
    const varAmount = Math.abs(portfolioValue * varPercent / 100);

    return {
      confidenceLevel,
      timeHorizon,
      varAmount,
      varPercent: Math.abs(varPercent)
    };
  }

  /**
   * Calculate historical VaR
   * 
   * @param assetReturns - Asset returns data
   * @param holdings - Portfolio holdings
   * @param portfolioValue - Total portfolio value
   * @param confidenceLevel - Confidence level
   * @param timeHorizon - Time horizon in days
   * @returns Value at Risk
   */
  calculateHistoricalVaR(
    assetReturns: AssetReturns[],
    holdings: PortfolioHolding[],
    portfolioValue: number,
    confidenceLevel: number = 0.95,
    timeHorizon: number = 1
  ): ValueAtRisk {
    if (assetReturns.length === 0 || assetReturns[0].returns.length === 0) {
      return { confidenceLevel, timeHorizon, varAmount: 0, varPercent: 0 };
    }

    // Use the first asset's returns as proxy for portfolio (simplified)
    const returns = assetReturns[0].returns;
    const sortedReturns = [...returns].sort((a, b) => a - b);
    const index = Math.floor((1 - confidenceLevel) * sortedReturns.length);
    const worstReturn = sortedReturns[Math.max(0, index)];
    
    // Scale to time horizon
    const scaledReturn = worstReturn * Math.sqrt(timeHorizon);
    const varPercent = Math.abs(scaledReturn) * 100;
    const varAmount = portfolioValue * Math.abs(scaledReturn);

    return {
      confidenceLevel,
      timeHorizon,
      varAmount,
      varPercent
    };
  }

  /**
   * Calculate Monte Carlo VaR
   * 
   * @param assetReturns - Asset returns data
   * @param holdings - Portfolio holdings
   * @param portfolioValue - Total portfolio value
   * @param confidenceLevel - Confidence level
   * @param timeHorizon - Time horizon in days
   * @returns Value at Risk
   */
  async calculateMonteCarloVaR(
    assetReturns: AssetReturns[],
    holdings: PortfolioHolding[],
    portfolioValue: number,
    confidenceLevel: number = 0.95,
    timeHorizon: number = 1
  ): Promise<ValueAtRisk> {
    const simulations = this.config.monteCarloSimulations;
    const simulatedReturns: number[] = [];

    for (let i = 0; i < simulations; i++) {
      let simReturn = 0;
      for (const holding of holdings) {
        const weight = holding.marketValue / portfolioValue;
        const assetReturn = assetReturns.find(a => a.assetId === holding.assetId);
        if (assetReturn) {
          // Generate random return using Box-Muller transform
          const randomReturn = this.generateNormalRandom(assetReturn.mean, assetReturn.stdDev);
          simReturn += weight * randomReturn;
        }
      }
      simulatedReturns.push(simReturn * Math.sqrt(timeHorizon));
    }

    const sortedReturns = simulatedReturns.sort((a, b) => a - b);
    const index = Math.floor((1 - confidenceLevel) * sortedReturns.length);
    const varReturn = sortedReturns[Math.max(0, index)];
    
    const varPercent = Math.abs(varReturn) * 100;
    const varAmount = portfolioValue * Math.abs(varReturn);

    return {
      confidenceLevel,
      timeHorizon,
      varAmount,
      varPercent
    };
  }

  /**
   * Calculate Conditional VaR (Expected Shortfall)
   * 
   * @param assetReturns - Asset returns data
   * @param holdings - Portfolio holdings
   * @param portfolioValue - Total portfolio value
   * @param confidenceLevel - Confidence level
   * @returns CVaR as decimal
   */
  calculateCVaR(
    assetReturns: AssetReturns[],
    holdings: PortfolioHolding[],
    portfolioValue: number,
    confidenceLevel: number = 0.95
  ): number {
    if (assetReturns.length === 0 || assetReturns[0].returns.length === 0) return 0;

    const returns = assetReturns[0].returns;
    const sortedReturns = [...returns].sort((a, b) => a - b);
    const cutoffIndex = Math.floor((1 - confidenceLevel) * sortedReturns.length);
    
    // Average of returns below VaR
    const tailReturns = sortedReturns.slice(0, Math.max(1, cutoffIndex));
    const avgTailReturn = tailReturns.reduce((sum, r) => sum + r, 0) / tailReturns.length;
    
    return Math.abs(avgTailReturn);
  }

  /**
   * Calculate correlation matrix between assets
   * 
   * @param assetReturns - Asset returns data
   * @returns Correlation matrix
   */
  calculateCorrelationMatrix(assetReturns: AssetReturns[]): CorrelationMatrix {
    const assetIds = assetReturns.map(a => a.assetId);
    const n = assetIds.length;
    const correlations: number[][] = [];

    for (let i = 0; i < n; i++) {
      correlations[i] = [];
      for (let j = 0; j < n; j++) {
        if (i === j) {
          correlations[i][j] = 1;
        } else if (j < i) {
          correlations[i][j] = correlations[j][i];
        } else {
          correlations[i][j] = this.calculateCorrelation(
            assetReturns[i].returns,
            assetReturns[j].returns
          );
        }
      }
    }

    return { assetIds, correlations };
  }

  /**
   * Calculate risk decomposition
   * 
   * @param assetReturns - Asset returns data
   * @param holdings - Portfolio holdings
   * @param portfolioValue - Total portfolio value
   * @returns Risk decomposition
   */
  calculateRiskDecomposition(
    assetReturns: AssetReturns[],
    holdings: PortfolioHolding[],
    portfolioValue: number
  ): RiskDecomposition {
    const totalValue = holdings.reduce((sum, h) => sum + h.marketValue, 0);
    const marginalContributions: MarginalRiskContribution[] = [];
    const componentRiskMap = new Map<AssetClass, { riskContribution: number }>();
    let totalRisk = 0;

    for (const holding of holdings) {
      const weight = holding.marketValue / totalValue;
      const assetReturn = assetReturns.find(a => a.assetId === holding.assetId);
      
      if (assetReturn) {
        const marginalContribution = weight * assetReturn.stdDev;
        marginalContributions.push({
          assetId: holding.assetId,
          marginalContribution,
          percentContribution: 0 // Will be calculated after total
        });
        totalRisk += marginalContribution;
      }
    }

    // Calculate percentages
    for (const mc of marginalContributions) {
      mc.percentContribution = totalRisk > 0 ? (mc.marginalContribution / totalRisk) * 100 : 0;
    }

    // Component risk by asset class
    for (const holding of holdings) {
      const assetReturn = assetReturns.find(a => a.assetId === holding.assetId);
      if (assetReturn) {
        const existing = componentRiskMap.get(holding.assetClass) || { riskContribution: 0 };
        existing.riskContribution += (holding.marketValue / totalValue) * assetReturn.stdDev;
        componentRiskMap.set(holding.assetClass, existing);
      }
    }

    const componentRisk: ComponentRisk[] = Array.from(componentRiskMap.entries()).map(
      ([assetClass, data]) => ({
        assetClass,
        riskContribution: data.riskContribution,
        percentOfTotalRisk: totalRisk > 0 ? (data.riskContribution / totalRisk) * 100 : 0
      })
    );

    // Diversification ratio
    const weightedAvgVol = holdings.reduce((sum, h) => {
      const assetReturn = assetReturns.find(a => a.assetId === h.assetId);
      return sum + (h.marketValue / totalValue) * (assetReturn?.stdDev || 0);
    }, 0);
    const diversificationRatio = weightedAvgVol > 0 ? totalRisk / weightedAvgVol : 1;

    // Concentration risk (Herfindahl index of risk contributions)
    const riskWeights = marginalContributions.map(mc => mc.percentContribution / 100);
    const concentrationRisk = riskWeights.reduce((sum, w) => sum + w * w, 0);

    return {
      totalRisk: totalRisk * 100, // Convert to percentage
      marginalContributions,
      componentRisk,
      diversificationRatio,
      concentrationRisk
    };
  }

  /**
   * Run stress tests on portfolio
   * 
   * @param holdings - Portfolio holdings
   * @param portfolioValue - Total portfolio value
   * @returns Array of stress test results
   */
  runStressTests(holdings: PortfolioHolding[], portfolioValue: number): StressTestResult[] {
    const scenarios = this.getStressTestScenarios();
    return scenarios.map(scenario => {
      let totalImpact = 0;
      for (const holding of holdings) {
        const shock = scenario.assumptions.find(a => 
          a.assetClass === holding.assetClass || a.assetClass === 'all'
        );
        if (shock) {
          totalImpact += holding.marketValue * (shock.shockPercent / 100);
        }
      }

      return {
        scenarioName: scenario.name,
        description: scenario.description,
        assumptions: scenario.assumptions,
        portfolioImpact: totalImpact,
        impactPercent: portfolioValue > 0 ? (totalImpact / portfolioValue) * 100 : 0,
        severity: this.getSeverityLevel(Math.abs(totalImpact / portfolioValue))
      };
    });
  }

  /**
   * Run Monte Carlo simulation for portfolio outcomes
   * 
   * @param assetReturns - Asset returns data
   * @param holdings - Portfolio holdings
   * @param portfolioValue - Total portfolio value
   * @returns Monte Carlo simulation results
   */
  async runMonteCarloSimulation(
    assetReturns: AssetReturns[],
    holdings: PortfolioHolding[],
    portfolioValue: number
  ): Promise<MonteCarloResults> {
    const simulations = this.config.monteCarloSimulations;
    const horizon = this.config.monteCarloHorizon;
    const terminalValues: number[] = [];

    for (let i = 0; i < simulations; i++) {
      let value = portfolioValue;
      for (let year = 0; year < horizon; year++) {
        let annualReturn = 0;
        for (const holding of holdings) {
          const weight = holding.marketValue / portfolioValue;
          const assetReturn = assetReturns.find(a => a.assetId === holding.assetId);
          if (assetReturn) {
            annualReturn += weight * this.generateNormalRandom(assetReturn.mean, assetReturn.stdDev);
          }
        }
        value *= (1 + annualReturn);
      }
      terminalValues.push(value);
    }

    terminalValues.sort((a, b) => a - b);
    
    const percentiles: SimulationPercentile[] = [5, 10, 25, 50, 75, 90, 95].map(p => {
      const index = Math.floor((p / 100) * terminalValues.length);
      const value = terminalValues[Math.min(index, terminalValues.length - 1)];
      const annualizedReturn = (Math.pow(value / portfolioValue, 1 / horizon) - 1) * 100;
      return { percentile: p, portfolioValue: value, annualizedReturn };
    });

    const expectedValue = terminalValues.reduce((sum, v) => sum + v, 0) / terminalValues.length;
    const medianValue = terminalValues[Math.floor(terminalValues.length / 2)];
    const variance = terminalValues.reduce((sum, v) => sum + Math.pow(v - expectedValue, 2), 0) / terminalValues.length;
    
    const probabilityOfLoss = terminalValues.filter(v => v < portfolioValue).length / terminalValues.length;

    return {
      simulationCount: simulations,
      timeHorizon: horizon,
      percentiles,
      probabilityOfLoss,
      probabilityOfTarget: 0, // Would need target return input
      expectedTerminalValue: expectedValue,
      medianTerminalValue: medianValue,
      outcomeStdDev: Math.sqrt(variance)
    };
  }

  /**
   * Build risk tolerance profile from user data
   * 
   * @param userId - User identifier
   * @param questionnaireAnswers - Risk questionnaire answers
   * @param financialData - User financial data
   * @returns Risk tolerance profile
   */
  buildRiskToleranceProfile(
    userId: string,
    questionnaireAnswers: Record<string, number>,
    financialData: {
      annualIncome: number;
      netWorth: number;
      liquidAssets: number;
      timeHorizon: number;
      incomeStability: 'low' | 'medium' | 'high';
    }
  ): RiskToleranceProfile {
    // Calculate risk capacity score (based on financial situation)
    const riskCapacityScore = this.calculateRiskCapacityScore(financialData);
    
    // Calculate risk willingness score (based on questionnaire)
    const riskWillingnessScore = this.calculateRiskWillingnessScore(questionnaireAnswers);
    
    // Combined risk score
    const riskScore = (riskCapacityScore * 0.5) + (riskWillingnessScore * 0.5);
    
    // Determine risk level
    const riskLevel = this.getRiskLevelFromScore(riskScore);
    
    // Calculate max acceptable drawdown
    const maxAcceptableDrawdown = this.getMaxAcceptableDrawdown(riskLevel);

    const assessmentFactors: RiskAssessmentFactor[] = [
      { factorName: 'Financial Capacity', score: riskCapacityScore, weight: 0.5 },
      { factorName: 'Risk Willingness', score: riskWillingnessScore, weight: 0.5 },
      { factorName: 'Time Horizon', score: Math.min(100, (financialData.timeHorizon / 30) * 100), weight: 0.3 },
      { factorName: 'Income Stability', score: financialData.incomeStability === 'high' ? 80 : financialData.incomeStability === 'medium' ? 50 : 20, weight: 0.2 }
    ];

    return {
      userId,
      riskLevel,
      riskScore,
      maxAcceptableDrawdown,
      timeHorizon: financialData.timeHorizon,
      liquidityNeeds: financialData.liquidAssets < financialData.annualIncome * 0.5 ? 'high' : financialData.liquidAssets < financialData.annualIncome ? 'medium' : 'low',
      incomeRequirements: 0,
      riskCapacityScore,
      riskWillingnessScore,
      assessmentFactors,
      profiledAt: new Date()
    };
  }

  // ==================== Private Helper Methods ====================

  /**
   * Get Z-score for a given confidence level
   */
  private getZScore(confidenceLevel: number): number {
    // Approximation of inverse normal CDF
    const zScores: Record<number, number> = {
      0.90: 1.282,
      0.95: 1.645,
      0.975: 1.96,
      0.99: 2.326,
      0.995: 2.576
    };
    return zScores[confidenceLevel] || 1.645;
  }

  /**
   * Generate normally distributed random number using Box-Muller transform
   */
  private generateNormalRandom(mean: number, stdDev: number): number {
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return mean + z * stdDev;
  }

  /**
   * Calculate Pearson correlation coefficient
   */
  private calculateCorrelation(x: number[], y: number[]): number {
    const n = Math.min(x.length, y.length);
    if (n < 2) return 0;

    const xMean = x.slice(0, n).reduce((a, b) => a + b, 0) / n;
    const yMean = y.slice(0, n).reduce((a, b) => a + b, 0) / n;

    let numerator = 0;
    let xVariance = 0;
    let yVariance = 0;

    for (let i = 0; i < n; i++) {
      const xDiff = x[i] - xMean;
      const yDiff = y[i] - yMean;
      numerator += xDiff * yDiff;
      xVariance += xDiff * xDiff;
      yVariance += yDiff * yDiff;
    }

    const denominator = Math.sqrt(xVariance * yVariance);
    return denominator > 0 ? numerator / denominator : 0;
  }

  /**
   * Get predefined stress test scenarios
   */
  private getStressTestScenarios(): { name: string; description: string; assumptions: MarketShock[] }[] {
    return [
      {
        name: '2008-financial-crisis',
        description: 'Global financial crisis scenario based on 2008 market conditions',
        assumptions: [
          { assetClass: AssetClass.DOMESTIC_EQUITY, shockPercent: -45 },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, shockPercent: -50 },
          { assetClass: AssetClass.EMERGING_EQUITY, shockPercent: -55 },
          { assetClass: AssetClass.GOVERNMENT_BOND, shockPercent: 5 },
          { assetClass: AssetClass.CORPORATE_BOND, shockPercent: -15 },
          { assetClass: AssetClass.HIGH_YIELD_BOND, shockPercent: -25 },
          { assetClass: AssetClass.REAL_ESTATE, shockPercent: -40 },
          { assetClass: AssetClass.COMMODITIES, shockPercent: -50 },
          { assetClass: AssetClass.CASH, shockPercent: 0 }
        ]
      },
      {
        name: '2020-pandemic',
        description: 'COVID-19 pandemic market shock scenario',
        assumptions: [
          { assetClass: AssetClass.DOMESTIC_EQUITY, shockPercent: -30 },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, shockPercent: -35 },
          { assetClass: AssetClass.EMERGING_EQUITY, shockPercent: -40 },
          { assetClass: AssetClass.GOVERNMENT_BOND, shockPercent: 8 },
          { assetClass: AssetClass.CORPORATE_BOND, shockPercent: -10 },
          { assetClass: AssetClass.HIGH_YIELD_BOND, shockPercent: -20 },
          { assetClass: AssetClass.REAL_ESTATE, shockPercent: -25 },
          { assetClass: AssetClass.COMMODITIES, shockPercent: -35 },
          { assetClass: AssetClass.CRYPTO, shockPercent: -50 },
          { assetClass: AssetClass.CASH, shockPercent: 0 }
        ]
      },
      {
        name: 'stagflation',
        description: 'High inflation with economic stagnation scenario',
        assumptions: [
          { assetClass: AssetClass.DOMESTIC_EQUITY, shockPercent: -15 },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, shockPercent: -18 },
          { assetClass: AssetClass.GOVERNMENT_BOND, shockPercent: -10 },
          { assetClass: AssetClass.CORPORATE_BOND, shockPercent: -12 },
          { assetClass: AssetClass.COMMODITIES, shockPercent: 20 },
          { assetClass: AssetClass.REAL_ESTATE, shockPercent: 5 },
          { assetClass: AssetClass.CASH, shockPercent: -5 }
        ]
      },
      {
        name: 'rate-hike',
        description: 'Rapid interest rate increase scenario',
        assumptions: [
          { assetClass: AssetClass.DOMESTIC_EQUITY, shockPercent: -10 },
          { assetClass: AssetClass.GOVERNMENT_BOND, shockPercent: -15 },
          { assetClass: AssetClass.CORPORATE_BOND, shockPercent: -12 },
          { assetClass: AssetClass.HIGH_YIELD_BOND, shockPercent: -8 },
          { assetClass: AssetClass.REAL_ESTATE, shockPercent: -15 },
          { assetClass: AssetClass.CASH, shockPercent: 2 }
        ]
      }
    ];
  }

  /**
   * Get severity level from impact ratio
   */
  private getSeverityLevel(impactRatio: number): 'low' | 'medium' | 'high' | 'extreme' {
    if (impactRatio < 0.1) return 'low';
    if (impactRatio < 0.25) return 'medium';
    if (impactRatio < 0.4) return 'high';
    return 'extreme';
  }

  /**
   * Calculate risk capacity score (0-100)
   */
  private calculateRiskCapacityScore(data: {
    annualIncome: number;
    netWorth: number;
    liquidAssets: number;
    timeHorizon: number;
    incomeStability: 'low' | 'medium' | 'high';
  }): number {
    let score = 0;
    
    // Income factor (0-25)
    if (data.annualIncome > 150000) score += 25;
    else if (data.annualIncome > 100000) score += 20;
    else if (data.annualIncome > 75000) score += 15;
    else if (data.annualIncome > 50000) score += 10;
    else score += 5;

    // Net worth factor (0-25)
    if (data.netWorth > 1000000) score += 25;
    else if (data.netWorth > 500000) score += 20;
    else if (data.netWorth > 250000) score += 15;
    else if (data.netWorth > 100000) score += 10;
    else score += 5;

    // Liquidity factor (0-25)
    const liquidityRatio = data.liquidAssets / Math.max(1, data.annualIncome);
    if (liquidityRatio > 1) score += 25;
    else if (liquidityRatio > 0.5) score += 20;
    else if (liquidityRatio > 0.25) score += 15;
    else score += 5;

    // Time horizon factor (0-25)
    if (data.timeHorizon > 20) score += 25;
    else if (data.timeHorizon > 10) score += 20;
    else if (data.timeHorizon > 5) score += 15;
    else if (data.timeHorizon > 2) score += 10;
    else score += 5;

    return Math.min(100, score);
  }

  /**
   * Calculate risk willingness score from questionnaire
   */
  private calculateRiskWillingnessScore(answers: Record<string, number>): number {
    const values = Object.values(answers);
    if (values.length === 0) return 50;
    const maxPossible = values.length * 5; // Assuming 1-5 scale
    const total = values.reduce((sum, v) => sum + v, 0);
    return (total / maxPossible) * 100;
  }

  /**
   * Get risk level from score
   */
  private getRiskLevelFromScore(score: number): RiskTolerance {
    if (score < 25) return RiskTolerance.VERY_CONSERVATIVE;
    if (score < 40) return RiskTolerance.CONSERVATIVE;
    if (score < 60) return RiskTolerance.MODERATE;
    if (score < 80) return RiskTolerance.GROWTH;
    return RiskTolerance.AGGRESSIVE;
  }

  /**
   * Get maximum acceptable drawdown for risk level
   */
  private getMaxAcceptableDrawdown(riskLevel: RiskTolerance): number {
    switch (riskLevel) {
      case RiskTolerance.VERY_CONSERVATIVE: return -5;
      case RiskTolerance.CONSERVATIVE: return -10;
      case RiskTolerance.MODERATE: return -20;
      case RiskTolerance.GROWTH: return -30;
      case RiskTolerance.AGGRESSIVE: return -40;
      default: return -20;
    }
  }
}

/**
 * Factory function to create RiskAssessorService
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns RiskAssessorService instance
 */
export function createRiskAssessorService(
  config?: Partial<RiskAssessorConfig>,
  logger?: ServiceLogger
): RiskAssessorService {
  return new RiskAssessorService(config, logger);
}
