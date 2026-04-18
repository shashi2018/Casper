/**
 * Investment Strategy - Market Analyzer Tests
 */

import {
  MarketAnalyzerService,
  createMarketAnalyzerService,
  PriceDataPoint
} from '../../../src/ml/models/investment/market-analyzer';
import { TrendDirection, TechnicalIndicatorType } from '../../../src/ml/models/investment/types';

describe('MarketAnalyzerService', () => {
  let service: MarketAnalyzerService;

  beforeEach(() => {
    service = createMarketAnalyzerService();
  });

  const generatePriceData = (days: number): PriceDataPoint[] => {
    const prices: PriceDataPoint[] = [];
    let price = 100;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    for (let i = 0; i < days; i++) {
      const dailyReturn = (Math.random() - 0.5) * 0.02;
      price *= (1 + dailyReturn);
      const date = new Date(startDate);
      date.setDate(date.getDate() + i);
      prices.push({
        date,
        open: price * (1 + (Math.random() - 0.5) * 0.005),
        high: price * (1 + Math.random() * 0.01),
        low: price * (1 - Math.random() * 0.01),
        close: price,
        volume: Math.floor(1000000 + Math.random() * 5000000)
      });
    }
    return prices;
  };

  describe('analyzeMarketTrends', () => {
    it('should analyze market trends correctly', () => {
      const priceData = generatePriceData(252);
      const analysis = service.analyzeMarketTrends('SPY', 'S&P 500 ETF', priceData);

      expect(analysis.assetId).toBe('SPY');
      expect(analysis.assetName).toBe('S&P 500 ETF');
      expect(analysis.trendDirection).toBeDefined();
      expect(analysis.trendStrength).toBeGreaterThanOrEqual(0);
      expect(analysis.technicalIndicators.length).toBeGreaterThan(0);
    });

    it('should include sentiment data when provided', () => {
      const priceData = generatePriceData(252);
      const analysis = service.analyzeMarketTrends('SPY', 'S&P 500 ETF', priceData, {
        sentimentScore: 0.6,
        sentimentLabel: 'bullish'
      });

      expect(analysis.marketSentiment).toBeDefined();
      expect(analysis.marketSentiment?.sentimentScore).toBe(0.6);
    });
  });

  describe('calculateSMA', () => {
    it('should calculate simple moving average', () => {
      const data = [10, 20, 30, 40, 50];
      const sma = (service as any).calculateSMA(data, 3);
      expect(sma).toBe(40); // Average of last 3: (30+40+50)/3
    });
  });

  describe('calculateRSI', () => {
    it('should calculate RSI within valid range', () => {
      const closes = generatePriceData(30).map(p => p.close);
      const rsi = (service as any).calculateRSI(closes, 14);
      expect(rsi).toBeGreaterThanOrEqual(0);
      expect(rsi).toBeLessThanOrEqual(100);
    });
  });
});
