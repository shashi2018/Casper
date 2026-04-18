/**
 * Investment Strategy - Risk Assessor Tests
 * 
 * Unit tests for the risk assessment algorithms module.
 */

import {
  RiskAssessorService,
  createRiskAssessorService
} from '../../../src/ml/models/investment/risk-assessor';
import { PortfolioHolding, AssetClass, RiskTolerance } from '../../../src/ml/models/investment/types';

describe('RiskAssessorService', () => {
  let service: RiskAssessorService;

  beforeEach(() => {
    service = createRiskAssessorService();
  });

  describe('calculateParametricVaR', () => {
    const mockAssetReturns = [
      { assetId: 'AAPL', returns: [], mean: 0.0005, stdDev: 0.02 },
      { assetId: 'BND', returns: [], mean: 0.0002, stdDev: 0.005 }
    ];

    const mockHoldings: PortfolioHolding[] = [
      { assetId: 'AAPL', assetName: 'Apple', assetClass: AssetClass.DOMESTIC_EQUITY, quantity: 100, averageCost: 150, currentPrice: 175, marketValue: 17500, unrealizedGainLoss: 2500, unrealizedGainLossPercent: 16.67, weight: 50 },
      { assetId: 'BND', assetName: 'Bond Fund', assetClass: AssetClass.CORPORATE_BOND, quantity: 200, averageCost: 80, currentPrice: 82, marketValue: 16400, unrealizedGainLoss: 400, unrealizedGainLossPercent: 2.5, weight: 50 }
    ];

    it('should calculate parametric VaR correctly', () => {
      const varResult = service.calculateParametricVaR(mockAssetReturns, mockHoldings, 33900, 0.95, 1);
      expect(varResult.confidenceLevel).toBe(0.95);
      expect(varResult.timeHorizon).toBe(1);
      expect(varResult.varAmount).toBeGreaterThanOrEqual(0);
      expect(varResult.varPercent).toBeGreaterThanOrEqual(0);
    });

    it('should handle empty holdings', () => {
      const varResult = service.calculateParametricVaR([], [], 10000, 0.95, 1);
      expect(varResult.varAmount).toBe(0);
    });
  });

  describe('calculateHistoricalVaR', () => {
    const mockAssetReturns = [
      { assetId: 'AAPL', returns: [0.01, -0.02, 0.015, -0.01, 0.005, -0.025, 0.02, -0.015, 0.01, -0.005], mean: 0, stdDev: 0.015 }
    ];

    it('should calculate historical VaR', () => {
      const holdings: PortfolioHolding[] = [{ assetId: 'AAPL', assetName: 'Apple', assetClass: AssetClass.DOMESTIC_EQUITY, quantity: 100, averageCost: 150, currentPrice: 175, marketValue: 17500, unrealizedGainLoss: 2500, unrealizedGainLossPercent: 16.67, weight: 100 }];
      const varResult = service.calculateHistoricalVaR(mockAssetReturns, holdings, 17500, 0.95, 1);
      expect(varResult.confidenceLevel).toBe(0.95);
      expect(varResult.varPercent).toBeGreaterThanOrEqual(0);
    });
  });

  describe('calculateCorrelationMatrix', () => {
    it('should calculate correlation matrix', () => {
      const assetReturns = [
        { assetId: 'A', returns: [0.01, 0.02, -0.01, 0.015, 0.005], mean: 0.008, stdDev: 0.012 },
        { assetId: 'B', returns: [0.008, 0.015, -0.008, 0.012, 0.004], mean: 0.0062, stdDev: 0.009 }
      ];
      const matrix = service.calculateCorrelationMatrix(assetReturns);
      expect(matrix.assetIds).toHaveLength(2);
      expect(matrix.correlations).toHaveLength(2);
      expect(matrix.correlations[0][0]).toBe(1); // Diagonal should be 1
      expect(matrix.correlations[1][1]).toBe(1);
    });
  });

  describe('runStressTests', () => {
    const mockHoldings: PortfolioHolding[] = [
      { assetId: 'AAPL', assetName: 'Apple', assetClass: AssetClass.DOMESTIC_EQUITY, quantity: 100, averageCost: 150, currentPrice: 175, marketValue: 17500, unrealizedGainLoss: 2500, unrealizedGainLossPercent: 16.67, weight: 50 },
      { assetId: 'BND', assetName: 'Bond Fund', assetClass: AssetClass.GOVERNMENT_BOND, quantity: 200, averageCost: 80, currentPrice: 82, marketValue: 16400, unrealizedGainLoss: 400, unrealizedGainLossPercent: 2.5, weight: 50 }
    ];

    it('should run stress tests', () => {
      const results = service.runStressTests(mockHoldings, 33900);
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].scenarioName).toBeDefined();
      expect(results[0].portfolioImpact).toBeDefined();
    });
  });

  describe('buildRiskToleranceProfile', () => {
    it('should build risk tolerance profile', () => {
      const profile = service.buildRiskToleranceProfile(
        'user-123',
        { q1: 4, q2: 3, q3: 5, q4: 4 },
        {
          annualIncome: 100000,
          netWorth: 500000,
          liquidAssets: 100000,
          timeHorizon: 20,
          incomeStability: 'high'
        }
      );

      expect(profile.userId).toBe('user-123');
      expect(profile.riskLevel).toBeDefined();
      expect(profile.riskScore).toBeGreaterThan(0);
      expect(profile.maxAcceptableDrawdown).toBeLessThan(0);
    });

    it('should classify very conservative users', () => {
      const profile = service.buildRiskToleranceProfile(
        'user-conservative',
        { q1: 1, q2: 1, q3: 1, q4: 1 },
        {
          annualIncome: 40000,
          netWorth: 50000,
          liquidAssets: 10000,
          timeHorizon: 2,
          incomeStability: 'low'
        }
      );

      expect(profile.riskLevel).toBe(RiskTolerance.VERY_CONSERVATIVE);
    });
  });
});
