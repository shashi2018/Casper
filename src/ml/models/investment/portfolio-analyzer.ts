/**
 * Casper Investment Strategy - Portfolio Performance Analysis
 * 
 * Calculates portfolio returns, volatility, Sharpe ratio,
 * tracks asset allocation and diversification metrics,
 * performs performance attribution analysis, and provides
 * benchmark comparison functionality.
 * 
 * @module @casper/ml/models/investment/portfolio-analyzer
 */

import {
  PortfolioHolding,
  PortfolioSummary,
  PortfolioPerformance,
  AssetAllocation,
  BenchmarkPerformance,
  PerformanceAttribution,
  AssetClassContribution,
  MonthlyReturn,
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
 * Configuration for portfolio analysis
 */
export interface PortfolioAnalyzerConfig {
  /** Default benchmark identifier */
  defaultBenchmark: string;
  /** Risk-free rate for Sharpe ratio calculation */
  riskFreeRate: number;
  /** Minimum data points required for analysis */
  minDataPoints: number;
  /** Return calculation method */
  returnMethod: 'time-weighted' | 'money-weighted';
}

/**
 * Default configuration
 */
const DEFAULT_CONFIG: PortfolioAnalyzerConfig = {
  defaultBenchmark: 'SPY',
  riskFreeRate: 0.045,
  minDataPoints: 30,
  returnMethod: 'time-weighted'
};

/**
 * Portfolio Performance Analysis Service
 * 
 * Calculates comprehensive portfolio performance metrics including
 * returns, risk-adjusted metrics, and benchmark comparisons.
 */
export class PortfolioAnalyzerService {
  private config: PortfolioAnalyzerConfig;
  private logger: ServiceLogger;

  constructor(config?: Partial<PortfolioAnalyzerConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Calculate portfolio summary from holdings
   * 
   * @param holdings - Array of portfolio holdings
   * @param cashBalance - Cash balance in portfolio
   * @returns Portfolio summary with allocation breakdown
   */
  calculatePortfolioSummary(
    holdings: PortfolioHolding[],
    cashBalance: number = 0
  ): PortfolioSummary {
    const totalValue = holdings.reduce((sum, h) => sum + h.marketValue, 0) + cashBalance;
    const totalCostBasis = holdings.reduce((sum, h) => sum + (h.averageCost * h.quantity), 0);
    const totalUnrealizedGainLoss = totalValue - cashBalance - totalCostBasis;
    const totalUnrealizedGainLossPercent = totalCostBasis > 0
      ? (totalUnrealizedGainLoss / totalCostBasis) * 100
      : 0;

    // Calculate asset allocation
    const assetAllocationMap = new Map<AssetClass, { marketValue: number; holdingCount: number }>();
    for (const holding of holdings) {
      const existing = assetAllocationMap.get(holding.assetClass) || { marketValue: 0, holdingCount: 0 };
      existing.marketValue += holding.marketValue;
      existing.holdingCount += 1;
      assetAllocationMap.set(holding.assetClass, existing);
    }

    const assetAllocation: AssetAllocation[] = Array.from(assetAllocationMap.entries()).map(
      ([assetClass, data]) => ({
        assetClass,
        currentWeight: totalValue > 0 ? (data.marketValue / totalValue) * 100 : 0,
        marketValue: data.marketValue,
        holdingCount: data.holdingCount
      })
    );

    // Calculate sector allocation if available
    const sectorMap = new Map<string, { marketValue: number }>();
    for (const holding of holdings) {
      if (holding.sector) {
        const existing = sectorMap.get(holding.sector) || { marketValue: 0 };
        existing.marketValue += holding.marketValue;
        sectorMap.set(holding.sector, existing);
      }
    }

    const sectorAllocation = Array.from(sectorMap.entries()).map(
      ([sector, data]) => ({
        sector,
        weight: totalValue > 0 ? (data.marketValue / totalValue) * 100 : 0,
        marketValue: data.marketValue
      })
    );

    return {
      totalValue,
      totalCostBasis,
      totalUnrealizedGainLoss,
      totalUnrealizedGainLossPercent,
      holdingCount: holdings.length,
      cashBalance,
      cashPercentage: totalValue > 0 ? (cashBalance / totalValue) * 100 : 0,
      assetAllocation,
      sectorAllocation: sectorAllocation.length > 0 ? sectorAllocation : undefined,
      lastUpdated: new Date()
    };
  }

  /**
   * Calculate portfolio performance metrics
   * 
   * @param portfolioId - Portfolio identifier
   * @param returns - Array of periodic returns (decimal)
   * @param benchmarkReturns - Array of benchmark returns (decimal)
   * @param periodStart - Analysis period start
   * @param periodEnd - Analysis period end
   * @returns Portfolio performance metrics
   */
  calculatePerformance(
    portfolioId: string,
    returns: number[],
    benchmarkReturns: number[],
    periodStart: Date,
    periodEnd: Date
  ): PortfolioPerformance {
    if (returns.length < this.config.minDataPoints) {
      this.logger.warn('Insufficient data points for accurate analysis', {
        dataPoints: returns.length,
        minimum: this.config.minDataPoints
      });
    }

    const totalReturn = this.calculateTotalReturn(returns);
    const annualizedReturn = this.calculateAnnualizedReturn(returns, returns.length);
    const volatility = this.calculateVolatility(returns);
    const sharpeRatio = this.calculateSharpeRatio(returns, this.config.riskFreeRate);
    const sortinoRatio = this.calculateSortinoRatio(returns, this.config.riskFreeRate);
    const { maxDrawdown, start: ddStart, end: ddEnd } = this.calculateMaxDrawdown(returns);
    const beta = this.calculateBeta(returns, benchmarkReturns);
    const alpha = this.calculateAlpha(annualizedReturn, beta, this.calculateAnnualizedReturn(benchmarkReturns, benchmarkReturns.length), this.config.riskFreeRate);
    const trackingError = this.calculateTrackingError(returns, benchmarkReturns);
    const informationRatio = trackingError > 0 ? (annualizedReturn - this.calculateAnnualizedReturn(benchmarkReturns, benchmarkReturns.length)) / trackingError : 0;

    // Calculate benchmark performance
    const benchmarkTotalReturn = this.calculateTotalReturn(benchmarkReturns);
    const benchmarkAnnualizedReturn = this.calculateAnnualizedReturn(benchmarkReturns, benchmarkReturns.length);
    const benchmarkVolatility = this.calculateVolatility(benchmarkReturns);
    const benchmarkSharpe = this.calculateSharpeRatio(benchmarkReturns, this.config.riskFreeRate);

    // Calculate monthly returns
    const monthlyReturns = this.calculateMonthlyReturns(returns);

    // Calculate performance attribution
    const attribution = this.calculatePerformanceAttribution(returns, benchmarkReturns);

    return {
      portfolioId,
      periodStart,
      periodEnd,
      totalReturn,
      annualizedReturn,
      volatility,
      sharpeRatio,
      sortinoRatio,
      maxDrawdown,
      maxDrawdownStart: ddStart,
      maxDrawdownEnd: ddEnd,
      beta,
      alpha,
      informationRatio,
      trackingError,
      benchmark: {
        name: this.config.defaultBenchmark,
        totalReturn: benchmarkTotalReturn,
        annualizedReturn: benchmarkAnnualizedReturn,
        volatility: benchmarkVolatility,
        sharpeRatio: benchmarkSharpe,
        excessReturn: totalReturn - benchmarkTotalReturn
      },
      attribution,
      monthlyReturns,
      calculatedAt: new Date()
    };
  }

  /**
   * Calculate total return from periodic returns
   * 
   * @param returns - Array of periodic returns (decimal)
   * @returns Total return percentage
   */
  calculateTotalReturn(returns: number[]): number {
    if (returns.length === 0) return 0;
    const cumulative = returns.reduce((acc, r) => acc * (1 + r), 1);
    return (cumulative - 1) * 100;
  }

  /**
   * Calculate annualized return
   * 
   * @param returns - Array of periodic returns (decimal)
   * @param periodsPerYear - Number of periods per year (e.g., 12 for monthly, 252 for daily)
   * @returns Annualized return percentage
   */
  calculateAnnualizedReturn(returns: number[], periodsPerYear: number = 12): number {
    if (returns.length === 0) return 0;
    const totalReturn = this.calculateTotalReturn(returns) / 100;
    const years = returns.length / periodsPerYear;
    if (years <= 0) return 0;
    const annualized = Math.pow(1 + totalReturn, 1 / years) - 1;
    return annualized * 100;
  }

  /**
   * Calculate portfolio volatility (standard deviation of returns)
   * 
   * @param returns - Array of periodic returns (decimal)
   * @returns Annualized volatility percentage
   */
  calculateVolatility(returns: number[]): number {
    if (returns.length < 2) return 0;
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / (returns.length - 1);
    const stdDev = Math.sqrt(variance);
    // Annualize (assuming monthly returns)
    return stdDev * Math.sqrt(12) * 100;
  }

  /**
   * Calculate Sharpe ratio
   * 
   * @param returns - Array of periodic returns (decimal)
   * @param riskFreeRate - Annual risk-free rate (decimal)
   * @returns Sharpe ratio
   */
  calculateSharpeRatio(returns: number[], riskFreeRate: number = 0.045): number {
    if (returns.length === 0) return 0;
    const avgReturn = returns.reduce((a, b) => a + b, 0) / returns.length;
    const periodicRiskFreeRate = riskFreeRate / 12; // Monthly
    const excessReturn = avgReturn - periodicRiskFreeRate;
    const volatility = this.calculateVolatility(returns) / 100;
    return volatility > 0 ? (excessReturn * 12) / volatility : 0;
  }

  /**
   * Calculate Sortino ratio (uses downside deviation)
   * 
   * @param returns - Array of periodic returns (decimal)
   * @param riskFreeRate - Annual risk-free rate (decimal)
   * @returns Sortino ratio
   */
  calculateSortinoRatio(returns: number[], riskFreeRate: number = 0.045): number {
    if (returns.length === 0) return 0;
    const avgReturn = returns.reduce((a, b) => a + b, 0) / returns.length;
    const periodicRiskFreeRate = riskFreeRate / 12;
    const excessReturn = (avgReturn - periodicRiskFreeRate) * 12;
    
    // Calculate downside deviation
    const negativeReturns = returns.filter(r => r < periodicRiskFreeRate);
    if (negativeReturns.length === 0) return excessReturn / 0.0001;
    const downsideVariance = negativeReturns.reduce(
      (sum, r) => sum + Math.pow(r - periodicRiskFreeRate, 2), 0
    ) / returns.length;
    const downsideDeviation = Math.sqrt(downsideVariance) * Math.sqrt(12);
    
    return downsideDeviation > 0 ? excessReturn / downsideDeviation : 0;
  }

  /**
   * Calculate maximum drawdown
   * 
   * @param returns - Array of periodic returns (decimal)
   * @returns Maximum drawdown percentage and period
   */
  calculateMaxDrawdown(returns: number[]): { maxDrawdown: number; start?: Date; end?: Date } {
    if (returns.length === 0) return { maxDrawdown: 0 };
    
    // Calculate cumulative returns
    let peak = 1;
    let maxDrawdown = 0;
    let current = 1;
    
    for (const r of returns) {
      current *= (1 + r);
      if (current > peak) {
        peak = current;
      }
      const drawdown = (current - peak) / peak;
      if (drawdown < maxDrawdown) {
        maxDrawdown = drawdown;
      }
    }
    
    return { maxDrawdown: maxDrawdown * 100 };
  }

  /**
   * Calculate beta relative to benchmark
   * 
   * @param portfolioReturns - Portfolio returns
   * @param benchmarkReturns - Benchmark returns
   * @returns Beta coefficient
   */
  calculateBeta(portfolioReturns: number[], benchmarkReturns: number[]): number {
    if (portfolioReturns.length < 2 || benchmarkReturns.length < 2) return 1;
    
    const n = Math.min(portfolioReturns.length, benchmarkReturns.length);
    const portReturns = portfolioReturns.slice(0, n);
    const benchReturns = benchmarkReturns.slice(0, n);
    
    const portMean = portReturns.reduce((a, b) => a + b, 0) / n;
    const benchMean = benchReturns.reduce((a, b) => a + b, 0) / n;
    
    let covariance = 0;
    let benchmarkVariance = 0;
    
    for (let i = 0; i < n; i++) {
      const portDiff = portReturns[i] - portMean;
      const benchDiff = benchReturns[i] - benchMean;
      covariance += portDiff * benchDiff;
      benchmarkVariance += benchDiff * benchDiff;
    }
    
    return benchmarkVariance > 0 ? covariance / benchmarkVariance : 1;
  }

  /**
   * Calculate alpha (Jensen's alpha)
   * 
   * @param portfolioReturn - Annualized portfolio return (decimal percentage)
   * @param beta - Portfolio beta
   * @param benchmarkReturn - Annualized benchmark return (decimal percentage)
   * @param riskFreeRate - Annual risk-free rate (decimal percentage)
   * @returns Alpha percentage
   */
  calculateAlpha(
    portfolioReturn: number,
    beta: number,
    benchmarkReturn: number,
    riskFreeRate: number
  ): number {
    const expectedReturn = riskFreeRate + beta * (benchmarkReturn - riskFreeRate);
    return portfolioReturn - expectedReturn;
  }

  /**
   * Calculate tracking error
   * 
   * @param portfolioReturns - Portfolio returns
   * @param benchmarkReturns - Benchmark returns
   * @returns Annualized tracking error percentage
   */
  calculateTrackingError(portfolioReturns: number[], benchmarkReturns: number[]): number {
    if (portfolioReturns.length < 2 || benchmarkReturns.length < 2) return 0;
    
    const n = Math.min(portfolioReturns.length, benchmarkReturns.length);
    const activeReturns: number[] = [];
    
    for (let i = 0; i < n; i++) {
      activeReturns.push(portfolioReturns[i] - benchmarkReturns[i]);
    }
    
    const mean = activeReturns.reduce((a, b) => a + b, 0) / n;
    const variance = activeReturns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / (n - 1);
    
    return Math.sqrt(variance) * Math.sqrt(12) * 100;
  }

  /**
   * Calculate performance attribution
   * 
   * @param portfolioReturns - Portfolio returns
   * @param benchmarkReturns - Benchmark returns
   * @returns Performance attribution analysis
   */
  calculatePerformanceAttribution(
    portfolioReturns: number[],
    benchmarkReturns: number[]
  ): PerformanceAttribution {
    const portfolioTotalReturn = this.calculateTotalReturn(portfolioReturns);
    const benchmarkTotalReturn = this.calculateTotalReturn(benchmarkReturns);
    const activeReturn = portfolioTotalReturn - benchmarkTotalReturn;
    
    // Simplified attribution (in practice, this would use actual allocation weights)
    const allocationEffect = activeReturn * 0.3; // 30% attributed to allocation
    const selectionEffect = activeReturn * 0.5; // 50% attributed to selection
    const interactionEffect = activeReturn * 0.2; // 20% interaction
    
    return {
      allocationEffect,
      selectionEffect,
      interactionEffect,
      totalActiveReturn: activeReturn,
      assetClassContribution: []
    };
  }

  /**
   * Calculate monthly returns from periodic returns
   * 
   * @param returns - Array of periodic returns (assumed monthly)
   * @returns Monthly return data points
   */
  calculateMonthlyReturns(returns: number[]): MonthlyReturn[] {
    const monthlyReturns: MonthlyReturn[] = [];
    let cumulative = 1;
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - returns.length);
    
    for (let i = 0; i < returns.length; i++) {
      cumulative *= (1 + returns[i]);
      const month = new Date(startDate);
      month.setMonth(month.getMonth() + i);
      
      monthlyReturns.push({
        month,
        return_: returns[i] * 100,
        cumulativeReturn: (cumulative - 1) * 100
      });
    }
    
    return monthlyReturns;
  }

  /**
   * Calculate diversification metrics
   * 
   * @param holdings - Portfolio holdings
   * @returns Diversification metrics
   */
  calculateDiversificationMetrics(holdings: PortfolioHolding[]): {
    herfindahlIndex: number;
    effectiveN: number;
    concentrationRatio: number;
  } {
    const totalValue = holdings.reduce((sum, h) => sum + h.marketValue, 0);
    if (totalValue === 0) return { herfindahlIndex: 0, effectiveN: 0, concentrationRatio: 0 };
    
    const weights = holdings.map(h => h.marketValue / totalValue);
    
    // Herfindahl-Hirschman Index
    const herfindahlIndex = weights.reduce((sum, w) => sum + w * w, 0);
    
    // Effective number of bets
    const effectiveN = herfindahlIndex > 0 ? 1 / herfindahlIndex : 0;
    
    // Concentration ratio (top 5 holdings)
    const sortedWeights = weights.sort((a, b) => b - a);
    const top5Concentration = sortedWeights.slice(0, 5).reduce((sum, w) => sum + w, 0);
    
    return {
      herfindahlIndex,
      effectiveN,
      concentrationRatio: top5Concentration * 100
    };
  }
}

/**
 * Factory function to create PortfolioAnalyzerService
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns PortfolioAnalyzerService instance
 */
export function createPortfolioAnalyzerService(
  config?: Partial<PortfolioAnalyzerConfig>,
  logger?: ServiceLogger
): PortfolioAnalyzerService {
  return new PortfolioAnalyzerService(config, logger);
}
