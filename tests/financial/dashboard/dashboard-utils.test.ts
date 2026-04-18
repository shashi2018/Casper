/**
 * Casper Financial Analytics Dashboard - Unit Tests
 *
 * Tests for dashboard utilities, formatters, and period calculators.
 *
 * @module @casper/financial/dashboard/tests
 */

import {
  formatCurrency,
  formatPercent,
  formatDate,
  formatChangePercent,
  generateProgressBar,
  generateBarChart,
  escapeMarkdown
} from '../../../src/financial/dashboard/utils/formatter';
import {
  getDateRangeForPeriod,
  getPreviousPeriodRange,
  getDaysInRange,
  getDaysRemaining,
  calculateDailyAverage,
  projectEndOfPeriodSpending,
  calculateSimpleGrowthRate,
  determineTrend
} from '../../../src/financial/dashboard/utils/period-calculator';
import {
  getAlertLevel,
  getAlertMessage,
  getCategoryEmoji,
  getGoalTypeEmoji,
  getAssetTypeEmoji,
  getMotivationalMessage,
  PERIOD_LABELS,
  ALERT_THRESHOLD_LABELS
} from '../../../src/financial/dashboard/config';

describe('Financial Dashboard - Formatter', () => {
  describe('formatCurrency', () => {
    it('should format USD correctly', () => {
      expect(formatCurrency(1234.56, 'USD')).toBe('$1,234.56');
      expect(formatCurrency(0, 'USD')).toBe('$0.00');
      expect(formatCurrency(-100, 'USD')).toBe('-$100.00');
    });

    it('should format without symbol when showSymbol is false', () => {
      expect(formatCurrency(1234.56, 'USD', 'en-US', false)).toBe('1,234.56');
    });
  });

  describe('formatPercent', () => {
    it('should format percentage correctly', () => {
      expect(formatPercent(50.5)).toBe('50.5%');
      expect(formatPercent(100)).toBe('100.0%');
      expect(formatPercent(0)).toBe('0.0%');
    });

    it('should respect decimal places', () => {
      expect(formatPercent(50.567, 2)).toBe('50.57%');
      expect(formatPercent(50, 0)).toBe('50%');
    });
  });

  describe('formatDate', () => {
    it('should format date correctly', () => {
      const date = new Date('2024-01-15');
      const formatted = formatDate(date);
      expect(formatted).toContain('Jan');
      expect(formatted).toContain('15');
      expect(formatted).toContain('2024');
    });
  });

  describe('formatChangePercent', () => {
    it('should show positive change with up arrow', () => {
      const result = formatChangePercent(10.5);
      expect(result).toContain('📈');
      expect(result).toContain('+10.5%');
    });

    it('should show negative change with down arrow', () => {
      const result = formatChangePercent(-5.2);
      expect(result).toContain('📉');
      expect(result).toContain('-5.2%');
    });
  });

  describe('generateProgressBar', () => {
    it('should generate progress bar with correct percentage', () => {
      const result = generateProgressBar('Test Goal', 50, 100, { width: 10 });
      expect(result).toContain('Test Goal');
      expect(result).toContain('50.0%');
    });

    it('should handle 100% progress', () => {
      const result = generateProgressBar('Complete', 100, 100, { width: 5 });
      expect(result).toContain('100.0%');
    });

    it('should handle 0% progress', () => {
      const result = generateProgressBar('Empty', 0, 100, { width: 5 });
      expect(result).toContain('0.0%');
    });
  });

  describe('generateBarChart', () => {
    it('should generate bar chart with data', () => {
      const data = [
        { label: 'Food', value: 100, indicator: '🍔' },
        { label: 'Transport', value: 50, indicator: '🚗' }
      ];
      const result = generateBarChart('Spending', data, { width: 10 });
      expect(result).toContain('*Spending*');
      expect(result).toContain('Food');
      expect(result).toContain('Transport');
    });
  });

  describe('escapeMarkdown', () => {
    it('should escape special markdown characters', () => {
      const input = 'Hello *world* and _test_';
      const result = escapeMarkdown(input);
      expect(result).toBe('Hello \\*world\\* and \\_test\\_');
    });
  });
});

describe('Financial Dashboard - Period Calculator', () => {
  describe('getDateRangeForPeriod', () => {
    it('should return correct range for daily period', () => {
      const now = new Date('2024-01-15T12:00:00');
      const range = getDateRangeForPeriod('daily', now);
      expect(range.startDate.getHours()).toBe(0);
      expect(range.startDate.getMinutes()).toBe(0);
    });

    it('should return correct range for weekly period', () => {
      const now = new Date('2024-01-15');
      const range = getDateRangeForPeriod('weekly', now);
      const daysDiff = (now.getTime() - range.startDate.getTime()) / (1000 * 60 * 60 * 24);
      expect(daysDiff).toBeCloseTo(7, 0);
    });

    it('should return correct range for monthly period', () => {
      const now = new Date('2024-01-15');
      const range = getDateRangeForPeriod('monthly', now);
      expect(range.startDate.getMonth()).toBe(0); // December
    });

    it('should handle custom period with customDays', () => {
      const now = new Date('2024-01-15');
      const range = getDateRangeForPeriod('custom', now, 14);
      const daysDiff = (now.getTime() - range.startDate.getTime()) / (1000 * 60 * 60 * 24);
      expect(daysDiff).toBeCloseTo(14, 0);
    });
  });

  describe('getPreviousPeriodRange', () => {
    it('should return previous period with same duration', () => {
      const current = {
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-31'),
        period: 'monthly' as const
      };
      const previous = getPreviousPeriodRange(current);
      const currentDuration = current.endDate.getTime() - current.startDate.getTime();
      const previousDuration = previous.endDate.getTime() - previous.startDate.getTime();
      expect(previousDuration).toBeCloseTo(currentDuration, 0);
    });
  });

  describe('getDaysInRange', () => {
    it('should calculate days correctly', () => {
      const range = {
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-08'),
        period: 'weekly' as const
      };
      expect(getDaysInRange(range)).toBe(7);
    });
  });

  describe('calculateDailyAverage', () => {
    it('should calculate daily average correctly', () => {
      const range = {
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-11'),
        period: 'custom' as const
      };
      const avg = calculateDailyAverage(1000, range);
      expect(avg).toBeCloseTo(100, 0); // 1000 / 10 days
    });
  });

  describe('projectEndOfPeriodSpending', () => {
    it('should project spending correctly', () => {
      const range = {
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-31'),
        period: 'monthly' as const
      };
      const referenceDate = new Date('2024-01-16'); // Day 15
      const projected = projectEndOfPeriodSpending(500, range, referenceDate);
      // 500 spent in 15 days, projecting to 30 days
      expect(projected).toBeCloseTo(1000, 0);
    });
  });

  describe('calculateSimpleGrowthRate', () => {
    it('should calculate growth rate correctly', () => {
      expect(calculateSimpleGrowthRate(100, 120)).toBe(20);
      expect(calculateSimpleGrowthRate(100, 80)).toBe(-20);
      expect(calculateSimpleGrowthRate(0, 100)).toBe(100);
    });
  });

  describe('determineTrend', () => {
    it('should determine increasing trend', () => {
      expect(determineTrend(10)).toBe('increasing');
    });

    it('should determine decreasing trend', () => {
      expect(determineTrend(-10)).toBe('decreasing');
    });

    it('should determine stable trend', () => {
      expect(determineTrend(2)).toBe('stable');
    });
  });
});

describe('Financial Dashboard - Config', () => {
  describe('getAlertLevel', () => {
    it('should return exceeded for 100%+', () => {
      expect(getAlertLevel(100)).toBe('exceeded');
      expect(getAlertLevel(150)).toBe('exceeded');
    });

    it('should return critical for 90%+', () => {
      expect(getAlertLevel(95)).toBe('critical');
    });

    it('should return warning for 75%+', () => {
      expect(getAlertLevel(80)).toBe('warning');
    });

    it('should return info for below 75%', () => {
      expect(getAlertLevel(50)).toBe('info');
    });
  });

  describe('getAlertMessage', () => {
    it('should generate exceeded message', () => {
      const msg = getAlertMessage('Food', 110, 110, 100);
      expect(msg).toContain('Budget Exceeded');
    });

    it('should generate critical message', () => {
      const msg = getAlertMessage('Food', 95, 95, 100);
      expect(msg).toContain('Critical');
    });
  });

  describe('getCategoryEmoji', () => {
    it('should return emoji for known category', () => {
      expect(getCategoryEmoji('FOOD_AND_DRINK')).toBe('🍔');
    });

    it('should return default emoji for unknown category', () => {
      expect(getCategoryEmoji('Unknown')).toBe('💵');
    });
  });

  describe('getGoalTypeEmoji', () => {
    it('should return emoji for known goal type', () => {
      expect(getGoalTypeEmoji('savings')).toBe('🎯');
    });
  });

  describe('getAssetTypeEmoji', () => {
    it('should return emoji for known asset type', () => {
      expect(getAssetTypeEmoji('stock')).toBe('📊');
    });
  });

  describe('getMotivationalMessage', () => {
    it('should return achieved message for 100%', () => {
      expect(getMotivationalMessage(100, true)).toContain('Amazing');
    });

    it('should return halfway message for 50%', () => {
      expect(getMotivationalMessage(50, true)).toContain('Halfway');
    });

    it('should return starting message for low progress', () => {
      expect(getMotivationalMessage(10, true)).toContain('journey');
    });
  });

  describe('PERIOD_LABELS', () => {
    it('should have labels for all periods', () => {
      expect(PERIOD_LABELS['daily']).toBeDefined();
      expect(PERIOD_LABELS['weekly']).toBeDefined();
      expect(PERIOD_LABELS['monthly']).toBeDefined();
      expect(PERIOD_LABELS['yearly']).toBeDefined();
    });
  });
});
