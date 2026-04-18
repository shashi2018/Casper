/**
 * Investment Strategy - Portfolio Analyzer Tests
 * 
 * Unit tests for the portfolio performance analysis module.
 */

import {
  PortfolioAnalyzerService,
  createPortfolioAnalyzerService
} from '../../../src/ml/models/investment/portfolio-analyzer';
import { PortfolioHolding, AssetClass } from '../../../src/ml/models/investment/types';

describe('PortfolioAnalyzerService', () => {
  let service: PortfolioAnalyzerService;

  beforeEach(() => {
    service = createPortfolioAnalyzerService();
  });

  describe('calculatePortfolioSummary', () => {
    const mockHoldings: PortfolioHolding[] = [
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
        weight: 35,
        sector: 'Technology'
      },
      {
        assetId: 'BND',
        assetName: 'Vanguard Total Bond Market',
        assetClass: AssetClass.CORPORATE_BOND,
        quantity: 200,
        averageCost: 80,
        currentPrice: 82,
        marketValue: 16400,
        unrealizedGainLoss: 400,
        unrealizedGainLossPercent: 2.5,
        weight: 32.8
      }
    ];

    it('should calculate correct portfolio summary', () => {
      const summary = service.calculatePortfolioSummary(mockHoldings, 5000);
      
      expect(summary.totalValue).toBe(38900); // 17500 + 16400 + 5000
      expect(summary.totalCostBasis).toBe(31000); // 150*100 + 80*200
      expect(summary.holdingCount).toBe(2);
      expect(summary.cashBalance).toBe(5000);
      expect(summary.cashPercentage).toBeCloseTo(12.85, 1);
    });

    it('should calculate asset allocation correctly', () => {
      const summary = service.calculatePortfolioSummary(mockHoldings, 0);
      
      expect(summary.assetAllocation).toHaveLength(2);
      const equityAlloc = summary.assetAllocation.find(a => a.assetClass === AssetClass.DOMESTIC_EQUITY);
      expect(equityAlloc).toBeDefined();
      expect(equityAlloc?.marketValue).toBe(17500);
    });

    it('should handle empty holdings', () => {
      const summary = service.calculatePortfolioSummary([], 10000);
      
      expect(summary.totalValue).toBe(10000);
      expect(summary.holdingCount).toBe(0);
      expect(summary.cashPercentage).toBe(100);
    });
  });

  describe('calculatePerformance', () => {
    it('should calculate performance metrics correctly', () => {
      const returns = [0.01, 0.02, -0.01, 0.015, 0.005, 0.02, -0.005, 0.01, 0.015, 0.01, 0.005, 0.02];
      const benchmarkReturns = [0.008, 0.015, -0.008, 0.012, 0.004, 0.018, -0.003, 0.008, 0.012, 0.008, 0.004, 0.015];
      
      const performance = service.calculatePerformance(
        'test-portfolio',
        returns,
        benchmarkReturns,
        new Date('2024-01-01'),
        new Date('2024-12-31')
      );

      expect(performance.portfolioId).toBe('test-portfolio');
      expect(performance.totalReturn).toBeGreaterThan(0);
      expect(performance.sharpeRatio).toBeDefined();
      expect(performance.benchmark).toBeDefined();
    });

    it('should handle insufficient data points', () => {
      const returns = [0.01, 0.02];
      const benchmarkReturns = [0.008, 0.015];
      
      const performance = service.calculatePerformance(
        'test-portfolio',
        returns,
        benchmarkReturns,
        new Date('2024-01-01'),
        new Date('2024-12-31')
      );

      expect(performance).toBeDefined();
    });
  });

  describe('calculateTotalReturn', () => {
    it('should calculate total return correctly', () => {
      const returns = [0.1, 0.1, 0.1];
      const totalReturn = service.calculateTotalReturn(returns);
      expect(totalReturn).toBeCloseTo(33.1, 1); // (1.1^3 - 1) * 100
    });

    it('should handle empty returns', () => {
      expect(service.calculateTotalReturn([])).toBe(0);
    });

    it('should handle negative returns', () => {
      const returns = [-0.1, -0.1, -0.1];
      const totalReturn = service.calculateTotalReturn(returns);
      expect(totalReturn).toBeLessThan(0);
    });
  });

  describe('calculateVolatility', () => {
    it('should calculate volatility correctly', () => {
      const returns = [0.01, -0.01, 0.02, -0.02, 0.015];
      const volatility = service.calculateVolatility(returns);
      expect(volatility).toBeGreaterThan(0);
    });

    it('should return 0 for single data point', () => {
      expect(service.calculateVolatility([0.01])).toBe(0);
    });
  });

  describe('calculateSharpeRatio', () => {
    it('should calculate Sharpe ratio correctly', () => {
      const returns = [0.015, 0.012, 0.018, 0.01, 0.014];
      const sharpe = service.calculateSharpeRatio(returns, 0.045);
      expect(sharpe).toBeDefined();
    });

    it('should handle zero volatility', () => {
      const returns = [0.01, 0.01, 0.01];
      const sharpe = service.calculateSharpeRatio(returns, 0.045);
      expect(sharpe).toBeDefined();
    });
  });

  describe('calculateBeta', () => {
    it('should calculate beta correctly', () => {
      const portfolioReturns = [0.02, 0.015, -0.01, 0.025, 0.01];
      const benchmarkReturns = [0.015, 0.01, -0.008, 0.02, 0.008];
      const beta = service.calculateBeta(portfolioReturns, benchmarkReturns);
      expect(beta).toBeGreaterThan(0);
    });

    it('should return 1 for insufficient data', () => {
      expect(service.calculateBeta([0.01], [0.01])).toBe(1);
    });
  });

  describe('calculateDiversificationMetrics', () => {
    it('should calculate diversification metrics', () => {
      const holdings: PortfolioHolding[] = [
        { assetId: 'A', assetName: 'A', assetClass: AssetClass.DOMESTIC_EQUITY, quantity: 100, averageCost: 100, currentPrice: 110, marketValue: 11000, unrealizedGainLoss: 1000, unrealizedGainLossPercent: 10, weight: 50 },
        { assetId: 'B', assetName: 'B', assetClass: AssetClass.INTERNATIONAL_EQUITY, quantity: 100, averageCost: 90, currentPrice: 95, marketValue: 9500, unrealizedGainLoss: 500, unrealizedGainLossPercent: 5.56, weight: 50 }
      ];
      
      const metrics = service.calculateDiversificationMetrics(holdings);
      expect(metrics.herfindahlIndex).toBeGreaterThan(0);
      expect(metrics.effectiveN).toBeGreaterThan(0);
      expect(metrics.concentrationRatio).toBeGreaterThan(0);
    });
  });
});
