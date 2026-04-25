/**
 * Casper Financial Analytics Dashboard - Period Calculator
 * 
 * Utilities for calculating date ranges for different periods,
 * comparing periods, and calculating time-based metrics.
 * 
 * @module @casper/financial/dashboard/utils/period-calculator
 */

import { DateRange, DashboardPeriod } from '../types';

/**
 * Get date range for a specific period
 */
export function getDateRangeForPeriod(
  period: DashboardPeriod,
  referenceDate: Date = new Date(),
  customDays?: number
): DateRange {
  const endDate = new Date(referenceDate);
  const startDate = new Date(referenceDate);

  switch (period) {
    case 'daily':
      startDate.setHours(0, 0, 0, 0);
      break;
    case 'weekly':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case 'monthly':
      startDate.setDate(1);
      startDate.setHours(0, 0, 0, 0);
      break;
    case 'yearly':
      startDate.setFullYear(startDate.getFullYear() - 1);
      break;
    case 'custom':
      if (customDays && customDays > 0) {
        startDate.setDate(startDate.getDate() - customDays);
      } else {
        startDate.setDate(startDate.getDate() - 30); // Default to 30 days
      }
      break;
  }

  return {
    startDate,
    endDate,
    period
  };
}

/**
 * Get previous period date range for comparison
 */
export function getPreviousPeriodRange(currentRange: DateRange): DateRange {
  const durationMs = currentRange.endDate.getTime() - currentRange.startDate.getTime();
  const previousEnd = new Date(currentRange.startDate.getTime() - 1); // Day before current start
  const previousStart = new Date(previousEnd.getTime() - durationMs);

  return {
    startDate: previousStart,
    endDate: previousEnd,
    period: currentRange.period
  };
}

/**
 * Calculate number of days in a date range
 */
export function getDaysInRange(range: DateRange): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.ceil((range.endDate.getTime() - range.startDate.getTime()) / msPerDay);
}

/**
 * Calculate number of business days in a date range
 */
export function getBusinessDaysInRange(range: DateRange): number {
  let count = 0;
  const current = new Date(range.startDate);
  const end = new Date(range.endDate);

  while (current <= end) {
    const dayOfWeek = current.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Not weekend
      count++;
    }
    current.setDate(current.getDate() + 1);
  }

  return count;
}

/**
 * Get days remaining in period from a reference date
 */
export function getDaysRemaining(range: DateRange, referenceDate: Date = new Date()): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  const remaining = range.endDate.getTime() - referenceDate.getTime();
  return Math.max(0, Math.ceil(remaining / msPerDay));
}

/**
 * Get days elapsed in period from start
 */
export function getDaysElapsed(range: DateRange, referenceDate: Date = new Date()): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  const elapsed = referenceDate.getTime() - range.startDate.getTime();
  return Math.max(0, Math.ceil(elapsed / msPerDay));
}

/**
 * Calculate daily average from total amount and date range
 */
export function calculateDailyAverage(totalAmount: number, range: DateRange): number {
  const days = getDaysInRange(range);
  return days > 0 ? totalAmount / days : 0;
}

/**
 * Project end-of-period spending based on current spending and days remaining
 */
export function projectEndOfPeriodSpending(
  currentSpending: number,
  range: DateRange,
  referenceDate: Date = new Date()
): number {
  const daysElapsed = getDaysElapsed(range, referenceDate);
  const daysTotal = getDaysInRange(range);

  if (daysElapsed <= 0 || daysTotal <= 0) {
    return currentSpending;
  }

  const dailyAverage = currentSpending / daysElapsed;
  return dailyAverage * daysTotal;
}

/**
 * Split date range into monthly periods
 */
export function splitIntoMonths(range: DateRange): DateRange[] {
  const months: DateRange[] = [];
  const current = new Date(range.startDate);

  while (current < range.endDate) {
    const monthStart = new Date(current);
    const monthEnd = new Date(current.getFullYear(), current.getMonth() + 1, 0);
    
    // Cap at range end
    const actualEnd = monthEnd > range.endDate ? range.endDate : monthEnd;

    months.push({
      startDate: monthStart,
      endDate: actualEnd,
      period: 'monthly'
    });

    current.setMonth(current.getMonth() + 1);
    current.setDate(1);
  }

  return months;
}

/**
 * Split date range into weekly periods
 */
export function splitIntoWeeks(range: DateRange): DateRange[] {
  const weeks: DateRange[] = [];
  const current = new Date(range.startDate);

  while (current < range.endDate) {
    const weekStart = new Date(current);
    const weekEnd = new Date(current);
    weekEnd.setDate(weekEnd.getDate() + 6);

    // Cap at range end
    const actualEnd = weekEnd > range.endDate ? range.endDate : weekEnd;

    weeks.push({
      startDate: weekStart,
      endDate: actualEnd,
      period: 'weekly'
    });

    current.setDate(current.getDate() + 7);
  }

  return weeks;
}

/**
 * Get month name for a date
 */
export function getMonthName(date: Date): string {
  return date.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

/**
 * Get week label for a date range
 */
export function getWeekLabel(range: DateRange): string {
  const start = range.startDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const end = range.endDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${start} - ${end}`;
}

/**
 * Calculate compound growth rate
 */
export function calculateCompoundGrowthRate(
  startValue: number,
  endValue: number,
  periods: number
): number {
  if (startValue <= 0 || periods <= 0) {
    return 0;
  }
  return Math.pow(endValue / startValue, 1 / periods) - 1;
}

/**
 * Calculate simple growth rate
 */
export function calculateSimpleGrowthRate(startValue: number, endValue: number): number {
  if (startValue === 0) {
    return endValue > 0 ? 100 : 0;
  }
  return ((endValue - startValue) / Math.abs(startValue)) * 100;
}

/**
 * Determine trend direction based on change percentage
 */
export function determineTrend(changePercent: number, threshold: number = 5): 'increasing' | 'decreasing' | 'stable' {
  if (changePercent > threshold) return 'increasing';
  if (changePercent < -threshold) return 'decreasing';
  return 'stable';
}

/**
 * Calculate moving average for time series data
 */
export function calculateMovingAverage(
  data: number[],
  windowSize: number
): number[] {
  if (data.length === 0 || windowSize <= 0) return [];

  const result: number[] = [];
  for (let i = 0; i < data.length; i++) {
    const start = Math.max(0, i - windowSize + 1);
    const window = data.slice(start, i + 1);
    const avg = window.reduce((sum, val) => sum + val, 0) / window.length;
    result.push(avg);
  }

  return result;
}

/**
 * Calculate exponential moving average
 */
export function calculateEMA(
  data: number[],
  period: number
): number[] {
  if (data.length === 0 || period <= 0) return [];

  const multiplier = 2 / (period + 1);
  const result: number[] = [data[0]];

  for (let i = 1; i < data.length; i++) {
    const ema = (data[i] - result[i - 1]) * multiplier + result[i - 1];
    result.push(ema);
  }

  return result;
}
