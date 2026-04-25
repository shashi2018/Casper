/**
 * Investment Strategy - Strategy Generator Tests
 */

import {
  StrategyGeneratorService,
  createStrategyGeneratorService
} from '../../../src/ml/models/investment/strategy-generator';
import {
  RiskTolerance,
  InvestmentGoalType,
  AssetClass
} from '../../../src/ml/models/investment/types';

describe('StrategyGeneratorService', () => {
  let service: StrategyGeneratorService;

  beforeEach(() => {
    service = createStrategyGeneratorService();
  });

  describe('generateStrategy', () => {
    it('should generate strategy for conservative user', () => {
      const profile = {
        userId: 'user-1',
        riskTolerance: RiskTolerance.CONSERVATIVE,
        investmentGoal: {
          goalType: InvestmentGoalType.RETIREMENT,
          goalName: 'Retirement',
          targetAmount: 1000000,
          currentAmount: 100000,
          targetDate: new Date('2045-01-01'),
          monthlyContribution: 1000,
          priority: 5
        },
        timeHorizon: 20,
        monthlyContribution: 1000,
        currentPortfolioValue: 100000,
        incomeLevel: 'medium' as const,
        investmentExperience: 'intermediate' as const
      };

      const strategy = service.generateStrategy(profile);

      expect(strategy.userId).toBe('user-1');
      expect(strategy.riskTolerance).toBe(RiskTolerance.CONSERVATIVE);
      expect(strategy.targetAllocation.length).toBeGreaterThan(0);
      expect(strategy.recommendedInvestments.length).toBeGreaterThan(0);
      expect(strategy.confidenceScore).toBeGreaterThan(0);
    });

    it('should generate strategy for aggressive user', () => {
      const profile = {
        userId: 'user-2',
        riskTolerance: RiskTolerance.AGGRESSIVE,
        investmentGoal: {
          goalType: InvestmentGoalType.WEALTH_ACCUMULATION,
          goalName: 'Wealth Building',
          targetAmount: 2000000,
          currentAmount: 50000,
          targetDate: new Date('2050-01-01'),
          monthlyContribution: 2000,
          priority: 8
        },
        timeHorizon: 25,
        monthlyContribution: 2000,
        currentPortfolioValue: 50000,
        incomeLevel: 'high' as const,
        investmentExperience: 'advanced' as const
      };

      const strategy = service.generateStrategy(profile);

      expect(strategy.riskTolerance).toBe(RiskTolerance.AGGRESSIVE);
      expect(strategy.expectedMetrics.expectedAnnualReturn).toBeGreaterThan(0);
    });
  });

  describe('getBaseAllocation', () => {
    it('should return conservative allocation for very conservative risk', () => {
      const allocation = (service as any).getBaseAllocation(RiskTolerance.VERY_CONSERVATIVE);
      const cashAlloc = allocation.find((a: any) => a.assetClass === AssetClass.CASH);
      expect(cashAlloc.targetPercent).toBe(30);
    });

    it('should return aggressive allocation for aggressive risk', () => {
      const allocation = (service as any).getBaseAllocation(RiskTolerance.AGGRESSIVE);
      const equityAlloc = allocation.filter((a: any) => a.assetClass.toString().toLowerCase().includes('equity'));
      const totalEquity = equityAlloc.reduce((sum: number, a: any) => sum + a.targetPercent, 0);
      expect(totalEquity).toBeGreaterThan(60);
    });
  });
});
