/**
 * Casper Investment Strategy - Market Trend Analysis Integration
 * 
 * Implements technical indicator calculations (moving averages, RSI, MACD),
 * market sentiment analysis integration, economic indicator correlation,
 * and trend detection algorithms.
 * 
 * @module @casper/ml/models/investment/market-analyzer
 */

import {
  MarketTrendAnalysis,
  TrendDirection,
  TechnicalIndicatorType,
  TechnicalIndicatorResult,
  SupportResistanceLevels,
  MomentumIndicator,
  VolumeAnalysis,
  MarketSentiment,
  EconomicCorrelation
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
 * Configuration for market analysis
 */
export interface MarketAnalyzerConfig {
  /** Technical indicators to calculate */
  indicators: TechnicalIndicatorType[];
  /** Lookback period for analysis (days) */
  lookbackPeriod: number;
  /** Include sentiment analysis */
  includeSentiment: boolean;
  /** RSI overbought threshold */
  rsiOverbought: number;
  /** RSI oversold threshold */
  rsiOversold: number;
  /** SMA periods */
  smaPeriods: number[];
  /** EMA periods */
  emaPeriods: number[];
}

const DEFAULT_CONFIG: MarketAnalyzerConfig = {
  indicators: [
    TechnicalIndicatorType.SMA,
    TechnicalIndicatorType.EMA,
    TechnicalIndicatorType.RSI,
    TechnicalIndicatorType.MACD,
    TechnicalIndicatorType.BOLLINGER
  ],
  lookbackPeriod: 252,
  includeSentiment: true,
  rsiOverbought: 70,
  rsiOversold: 30,
  smaPeriods: [20, 50, 200],
  emaPeriods: [12, 26]
};

/**
 * Price data point
 */
export interface PriceDataPoint {
  date: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/**
 * Market Analyzer Service
 * 
 * Provides technical analysis, trend detection, and market
 * sentiment integration for investment decisions.
 */
export class MarketAnalyzerService {
  private config: MarketAnalyzerConfig;
  private logger: ServiceLogger;

  constructor(config?: Partial<MarketAnalyzerConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Analyze market trends for an asset
   * 
   * @param assetId - Asset identifier
   * @param assetName - Asset name
   * @param priceData - Historical price data
   * @param sentimentData - Optional sentiment data
   * @param economicData - Optional economic indicator data
   * @returns Market trend analysis
   */
  analyzeMarketTrends(
    assetId: string,
    assetName: string,
    priceData: PriceDataPoint[],
    sentimentData?: Partial<MarketSentiment>,
    economicData?: Record<string, number[]>
  ): MarketTrendAnalysis {
    const lookbackData = priceData.slice(-this.config.lookbackPeriod);
    const currentPrice = lookbackData.length > 0 ? lookbackData[lookbackData.length - 1].close : 0;

    // Calculate technical indicators
    const technicalIndicators = this.calculateTechnicalIndicators(lookbackData);

    // Calculate support and resistance levels
    const supportResistance = this.calculateSupportResistance(lookbackData, currentPrice);

    // Calculate momentum indicators
    const momentumIndicators = this.calculateMomentumIndicators(lookbackData, technicalIndicators);

    // Calculate volume analysis
    const volumeAnalysis = this.analyzeVolume(lookbackData);

    // Determine overall trend direction
    const trendDirection = this.determineTrendDirection(technicalIndicators, momentumIndicators);
    const trendStrength = this.calculateTrendStrength(technicalIndicators);

    // Market sentiment (if available)
    const marketSentiment = sentimentData ? this.buildMarketSentiment(sentimentData) : undefined;

    // Economic correlation (if data available)
    const economicCorrelation = economicData 
      ? this.calculateEconomicCorrelation(lookbackData.map(p => p.close), economicData)
      : undefined;

    const periodStart = lookbackData.length > 0 ? lookbackData[0].date : new Date();
    const periodEnd = lookbackData.length > 0 ? lookbackData[lookbackData.length - 1].date : new Date();

    return {
      assetId,
      assetName,
      period: { start: periodStart, end: periodEnd },
      trendDirection,
      trendStrength,
      technicalIndicators,
      supportResistance,
      momentumIndicators,
      volumeAnalysis,
      marketSentiment,
      economicCorrelation,
      analyzedAt: new Date()
    };
  }

  /**
   * Calculate all configured technical indicators
   */
  private calculateTechnicalIndicators(priceData: PriceDataPoint[]): TechnicalIndicatorResult[] {
    const indicators: TechnicalIndicatorResult[] = [];
    const closes = priceData.map(p => p.close);

    if (this.config.indicators.includes(TechnicalIndicatorType.SMA)) {
      for (const period of this.config.smaPeriods) {
        const sma = this.calculateSMA(closes, period);
        const currentPrice = closes[closes.length - 1];
        indicators.push({
          indicatorType: TechnicalIndicatorType.SMA,
          value: sma,
          signal: currentPrice > sma ? 'buy' : currentPrice < sma ? 'sell' : 'neutral',
          metadata: { period }
        });
      }
    }

    if (this.config.indicators.includes(TechnicalIndicatorType.EMA)) {
      for (const period of this.config.emaPeriods) {
        const ema = this.calculateEMA(closes, period);
        const currentPrice = closes[closes.length - 1];
        indicators.push({
          indicatorType: TechnicalIndicatorType.EMA,
          value: ema,
          signal: currentPrice > ema ? 'buy' : currentPrice < ema ? 'sell' : 'neutral',
          metadata: { period }
        });
      }
    }

    if (this.config.indicators.includes(TechnicalIndicatorType.RSI)) {
      const rsi = this.calculateRSI(closes, 14);
      indicators.push({
        indicatorType: TechnicalIndicatorType.RSI,
        value: rsi,
        signal: rsi > this.config.rsiOverbought ? 'sell' : rsi < this.config.rsiOversold ? 'buy' : 'neutral'
      });
    }

    if (this.config.indicators.includes(TechnicalIndicatorType.MACD)) {
      const macd = this.calculateMACD(closes);
      indicators.push({
        indicatorType: TechnicalIndicatorType.MACD,
        value: macd.line,
        signal: macd.signal > 0 ? 'buy' : macd.signal < 0 ? 'sell' : 'neutral',
        metadata: { signal: macd.signalLine, histogram: macd.histogram }
      });
    }

    if (this.config.indicators.includes(TechnicalIndicatorType.BOLLINGER)) {
      const bb = this.calculateBollingerBands(closes, 20, 2);
      const currentPrice = closes[closes.length - 1];
      const position = (currentPrice - bb.lower) / (bb.upper - bb.lower);
      indicators.push({
        indicatorType: TechnicalIndicatorType.BOLLINGER,
        value: currentPrice,
        signal: position > 0.8 ? 'sell' : position < 0.2 ? 'buy' : 'neutral',
        metadata: { upper: bb.upper, middle: bb.middle, lower: bb.lower, width: bb.width }
      });
    }

    return indicators;
  }

  /**
   * Calculate Simple Moving Average
   */
  private calculateSMA(data: number[], period: number): number {
    if (data.length < period) return data[data.length - 1] || 0;
    const slice = data.slice(-period);
    return slice.reduce((sum, v) => sum + v, 0) / period;
  }

  /**
   * Calculate Exponential Moving Average
   */
  private calculateEMA(data: number[], period: number): number {
    if (data.length < period) return data[data.length - 1] || 0;
    const multiplier = 2 / (period + 1);
    let ema = data.slice(0, period).reduce((sum, v) => sum + v, 0) / period;
    
    for (let i = period; i < data.length; i++) {
      ema = (data[i] - ema) * multiplier + ema;
    }
    return ema;
  }

  /**
   * Calculate Relative Strength Index
   */
  private calculateRSI(data: number[], period: number = 14): number {
    if (data.length < period + 1) return 50;
    
    let gains = 0;
    let losses = 0;
    
    for (let i = data.length - period; i < data.length; i++) {
      const change = data[i] - data[i - 1];
      if (change > 0) gains += change;
      else losses += Math.abs(change);
    }
    
    const avgGain = gains / period;
    const avgLoss = losses / period;
    
    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  /**
   * Calculate MACD (Moving Average Convergence Divergence)
   */
  private calculateMACD(data: number[]): { line: number; signalLine: number; histogram: number; signal: number } {
    const ema12 = this.calculateEMA(data, 12);
    const ema26 = this.calculateEMA(data, 26);
    const macdLine = ema12 - ema26;
    
    // Calculate signal line (9-period EMA of MACD)
    // Simplified: use MACD line as signal for now
    const signalLine = macdLine * 0.9; // Simplified
    const histogram = macdLine - signalLine;
    
    return {
      line: macdLine,
      signalLine,
      histogram,
      signal: histogram > 0 ? 1 : -1
    };
  }

  /**
   * Calculate Bollinger Bands
   */
  private calculateBollingerBands(data: number[], period: number = 20, stdDevMultiplier: number = 2): {
    upper: number;
    middle: number;
    lower: number;
    width: number;
  } {
    const slice = data.slice(-period);
    const middle = slice.reduce((sum, v) => sum + v, 0) / period;
    const variance = slice.reduce((sum, v) => sum + Math.pow(v - middle, 2), 0) / period;
    const stdDev = Math.sqrt(variance);
    
    return {
      upper: middle + stdDev * stdDevMultiplier,
      middle,
      lower: middle - stdDev * stdDevMultiplier,
      width: (2 * stdDev * stdDevMultiplier) / middle
    };
  }

  /**
   * Calculate support and resistance levels
   */
  private calculateSupportResistance(priceData: PriceDataPoint[], currentPrice: number): SupportResistanceLevels {
    const highs = priceData.map(p => p.high);
    const lows = priceData.map(p => p.low);
    
    // Find local maxima and minima using simple peak detection
    const resistanceLevels = this.findPeaks(highs);
    const supportLevels = this.findTroughs(lows);
    
    // Sort and select key levels
    const sortedResistance = resistanceLevels.filter(r => r > currentPrice).sort((a, b) => a - b);
    const sortedSupport = supportLevels.filter(s => s < currentPrice).sort((a, b) => b - a);
    
    return {
      currentPrice,
      strongResistance: sortedResistance[1],
      resistance: sortedResistance[0],
      minorResistance: sortedResistance[2],
      minorSupport: sortedSupport[2],
      support: sortedSupport[0],
      strongSupport: sortedSupport[1]
    };
  }

  /**
   * Find peaks (local maxima) in data
   */
  private findPeaks(data: number[]): number[] {
    const peaks: number[] = [];
    for (let i = 1; i < data.length - 1; i++) {
      if (data[i] > data[i - 1] && data[i] > data[i + 1]) {
        peaks.push(data[i]);
      }
    }
    return peaks.sort((a, b) => b - a).slice(0, 5);
  }

  /**
   * Find troughs (local minima) in data
   */
  private findTroughs(data: number[]): number[] {
    const troughs: number[] = [];
    for (let i = 1; i < data.length - 1; i++) {
      if (data[i] < data[i - 1] && data[i] < data[i + 1]) {
        troughs.push(data[i]);
      }
    }
    return troughs.sort((a, b) => a - b).slice(0, 5);
  }

  /**
   * Calculate momentum indicators
   */
  private calculateMomentumIndicators(
    priceData: PriceDataPoint[],
    technicalIndicators: TechnicalIndicatorResult[]
  ): MomentumIndicator[] {
    const indicators: MomentumIndicator[] = [];
    const closes = priceData.map(p => p.close);
    
    if (closes.length < 10) return indicators;
    
    // Rate of Change
    const rocPeriod = 10;
    const roc = ((closes[closes.length - 1] - closes[closes.length - 1 - rocPeriod]) / closes[closes.length - 1 - rocPeriod]) * 100;
    indicators.push({
      name: 'Rate of Change',
      value: roc,
      signal: roc > 0 ? 'bullish' : roc < 0 ? 'bearish' : 'neutral'
    });

    // MACD momentum
    const macd = technicalIndicators.find(i => i.indicatorType === TechnicalIndicatorType.MACD);
    if (macd) {
      indicators.push({
        name: 'MACD Momentum',
        value: macd.value,
        signal: macd.signal === 'buy' ? 'bullish' : macd.signal === 'sell' ? 'bearish' : 'neutral'
      });
    }

    return indicators;
  }

  /**
   * Analyze volume patterns
   */
  private analyzeVolume(priceData: PriceDataPoint[]): VolumeAnalysis | undefined {
    if (priceData.length < 20) return undefined;
    
    const volumes = priceData.map(p => p.volume);
    const recentVolumes = volumes.slice(-10);
    const olderVolumes = volumes.slice(-20, -10);
    
    const averageVolume = olderVolumes.reduce((sum, v) => sum + v, 0) / olderVolumes.length;
    const currentVolume = volumes[volumes.length - 1];
    
    // Volume trend
    const recentAvg = recentVolumes.reduce((sum, v) => sum + v, 0) / recentVolumes.length;
    const volumeTrend = recentAvg > averageVolume * 1.1 ? 'increasing' : recentAvg < averageVolume * 0.9 ? 'decreasing' : 'stable';
    
    return {
      averageVolume,
      currentVolume,
      volumeTrend,
      obvTrend: 'neutral' // Simplified
    };
  }

  /**
   * Determine overall trend direction
   */
  private determineTrendDirection(
    technicalIndicators: TechnicalIndicatorResult[],
    momentumIndicators: MomentumIndicator[]
  ): TrendDirection {
    let bullishSignals = 0;
    let bearishSignals = 0;
    
    for (const indicator of technicalIndicators) {
      if (indicator.signal === 'buy') bullishSignals++;
      else if (indicator.signal === 'sell') bearishSignals++;
    }
    
    for (const indicator of momentumIndicators) {
      if (indicator.signal === 'bullish') bullishSignals++;
      else if (indicator.signal === 'bearish') bearishSignals++;
    }
    
    const total = bullishSignals + bearishSignals;
    if (total === 0) return TrendDirection.NEUTRAL;
    
    const bullishRatio = bullishSignals / total;
    
    if (bullishRatio > 0.75) return TrendDirection.STRONG_BULLISH;
    if (bullishRatio > 0.6) return TrendDirection.BULLISH;
    if (bullishRatio < 0.25) return TrendDirection.STRONG_BEARISH;
    if (bullishRatio < 0.4) return TrendDirection.BEARISH;
    return TrendDirection.NEUTRAL;
  }

  /**
   * Calculate trend strength (0-1)
   */
  private calculateTrendStrength(technicalIndicators: TechnicalIndicatorResult[]): number {
    if (technicalIndicators.length === 0) return 0;
    
    const alignedSignals = technicalIndicators.filter(i => i.signal !== 'neutral').length;
    const totalSignals = technicalIndicators.length;
    
    return alignedSignals / totalSignals;
  }

  /**
   * Build market sentiment from data
   */
  private buildMarketSentiment(data: Partial<MarketSentiment>): MarketSentiment {
    return {
      sentimentScore: data.sentimentScore || 0,
      sentimentLabel: data.sentimentLabel || 'neutral',
      fearGreedIndex: data.fearGreedIndex,
      putCallRatio: data.putCallRatio,
      vixLevel: data.vixLevel,
      newsSentiment: data.newsSentiment,
      socialSentiment: data.socialSentiment
    };
  }

  /**
   * Calculate correlation with economic indicators
   */
  private calculateEconomicCorrelation(
    assetReturns: number[],
    economicData: Record<string, number[]>
  ): EconomicCorrelation[] {
    const correlations: EconomicCorrelation[] = [];
    
    for (const [indicatorName, indicatorValues] of Object.entries(economicData)) {
      if (indicatorValues.length >= assetReturns.length) {
        const trimmedIndicator = indicatorValues.slice(-assetReturns.length);
        const correlation = this.calculatePearsonCorrelation(assetReturns, trimmedIndicator);
        
        correlations.push({
          indicatorName,
          correlation,
          relationship: Math.abs(correlation) > 0.5 ? 'leading' : 'coincident'
        });
      }
    }
    
    return correlations;
  }

  /**
   * Calculate Pearson correlation coefficient
   */
  private calculatePearsonCorrelation(x: number[], y: number[]): number {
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
}

/**
 * Factory function to create MarketAnalyzerService
 */
export function createMarketAnalyzerService(
  config?: Partial<MarketAnalyzerConfig>,
  logger?: ServiceLogger
): MarketAnalyzerService {
  return new MarketAnalyzerService(config, logger);
}
