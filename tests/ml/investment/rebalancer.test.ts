/**
 * Investment Strategy - Rebalancer Tests
 */

import {
  RebalancerService,
  createRebalancerService
} from '../../../src/ml/models/investment/rebalancer';
import { PortfolioHolding, AssetClass, RebalancingTriggerType } from '../../../src/ml/models/investment/types';

describe('RebalancerService', () => {
  let service: RebalancerService;

  beforeEach(() => {
    service = createRebalancerService();
  });

  describe('analyzeAndRecommend', () => {
    const mockHoldings: PortfolioHolding[] = [
      { assetId: 'AAPL', assetName: 'Apple', assetClass: AssetClass.DOMESTIC_EQUITY, quantity: 100, averageCost: 150, currentPrice: 175, marketValue: 17500, unrealizedGainLoss: 2500, unrealizedGainLossPercent: 16.67, weight: 70 },
      { assetId: 'BND', assetName: 'Bond Fund', assetClass: AssetClass.CORPORATE_BOND, quantity: 50, averageCost: 80, currentPrice: 82, marketValue: 4100, unrealizedGainLoss: 100, unrealizedGainLossPercent: 2.5, weight: 16.4 }
    ];

    const targetAllocations = [
      { assetClass: AssetClass.DOMESTIC_EQUITY, targetPercent: 50 },
      { assetClass: AssetClass.CORPORATE_BOND, targetPercent: 40 },
      { assetClass: AssetClass.CASH, targetPercent: 10 }
    ];

    it('should generate rebalancing recommendation when drift exceeds threshold', () => {
      const recommendation = service.analyzeAndRecommend(
        'portfolio-1',
        mockHoldings,
        targetAllocations,
        3400,
        RebalancingTriggerType.THRESHOLD
      );

      expect(recommendation).not.toBeNull();
      expect(recommendation?.portfolioId).toBe('portfolio-1');
      expect(recommendation?.allocationDrift.length).toBeGreaterThan(0);
    });

    it('should return null when no drift exceeds threshold', () => {
      const balancedHoldings: PortfolioHolding[] = [
        { assetId: 'EQ', assetName: 'Equity Fund', assetClass: AssetClass.DOMESTIC_EQUITY, quantity: 100, averageCost: 100, currentPrice: 100, marketValue: 10000, unrealizedGainLoss: 0, unrealizedGainLossPercent: 0, weight: 50 },
        { assetId: 'BND', assetName: 'Bond Fund', assetClass: AssetClass.CORPORATE_BOND, quantity: 100, averageCost: 80, currentPrice: 80, marketValue: 8000, unrealizedGainLoss: 0, unrealizedGainLossPercent: 0, weight: 40 }
      ];

      const recommendation = service.analyzeAndRecommend(
        'portfolio-2',
        balancedHoldings,
        targetAllocations,
        2000,
        RebalancingTriggerType.THRESHOLD
      );

      expect(recommendation).toBeNull();
    });
  });
});
