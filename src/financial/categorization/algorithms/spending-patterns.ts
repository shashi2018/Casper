/**
 * Casper Transaction Categorization Engine - Spending Patterns Algorithm
 * 
 * Algorithms to analyze spending patterns across categories.
 * Detects recurring transactions, seasonal patterns, and spending habits.
 * 
 * @module @casper/financial/categorization/algorithms/spending-patterns
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import { SpendingPattern } from '../types';

/**
 * Spending pattern analysis options
 */
export interface SpendingPatternOptions {
  /** Minimum transactions to detect pattern */
  minTransactions: number;
  /** Minimum days between recurring transactions */
  minRecurringDays: number;
  /** Maximum days between recurring transactions */
  maxRecurringDays: number;
  /** Minimum data points for analysis */
  minDataPoints: number;
}

/**
 * Default spending pattern options
 */
export const DEFAULT_SPENDING_PATTERN_OPTIONS: SpendingPatternOptions = {
  minTransactions: 3,
  minRecurringDays: 20,
  maxRecurringDays: 40,
  minDataPoints: 10
};

/**
 * Analyze spending patterns in transactions
 * 
 * @param transactions - Array of transactions
 * @param categoryMap - Category lookup
 * @param options - Analysis options
 * @returns Array of detected spending patterns
 */
export function analyzeSpendingPatterns(
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>,
  options: Partial<SpendingPatternOptions> = {}
): SpendingPattern[] {
  const opts = { ...DEFAULT_SPENDING_PATTERN_OPTIONS, ...options };
  const patterns: SpendingPattern[] = [];

  // Group transactions by merchant/category
  const groupedTransactions = groupTransactionsByMerchant(transactions);

  // Detect recurring transactions
  for (const [merchant, txs] of groupedTransactions.entries()) {
    if (txs.length < opts.minTransactions) continue;

    const recurringPattern = detectRecurringTransactions(merchant, txs, categoryMap, opts);
    if (recurringPattern) {
      patterns.push(recurringPattern);
    }
  }

  // Detect seasonal patterns
  const seasonalPatterns = detectSeasonalPatterns(transactions, categoryMap);
  patterns.push(...seasonalPatterns);

  // Detect spending habit patterns
  const habitPatterns = detectSpendingHabits(transactions, categoryMap);
  patterns.push(...habitPatterns);

  return patterns;
}

/**
 * Group transactions by merchant name
 */
function groupTransactionsByMerchant(
  transactions: PlaidTransaction[]
): Map<string, PlaidTransaction[]> {
  const groups = new Map<string, PlaidTransaction[]>();

  for (const tx of transactions) {
    const merchant = tx.merchant_name || tx.name || 'unknown';
    const normalizedMerchant = merchant.toLowerCase().trim();
    
    if (!groups.has(normalizedMerchant)) {
      groups.set(normalizedMerchant, []);
    }
    groups.get(normalizedMerchant)!.push(tx);
  }

  return groups;
}

/**
 * Detect recurring transactions from a merchant
 */
function detectRecurringTransactions(
  merchant: string,
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>,
  options: SpendingPatternOptions
): SpendingPattern | null {
  // Sort by date
  const sorted = [...transactions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  if (sorted.length < options.minTransactions) {
    return null;
  }

  // Calculate intervals between transactions
  const intervals: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const daysDiff = (new Date(sorted[i].date).getTime() - new Date(sorted[i - 1].date).getTime()) / (1000 * 60 * 60 * 24);
    if (daysDiff >= options.minRecurringDays && daysDiff <= options.maxRecurringDays) {
      intervals.push(daysDiff);
    }
  }

  if (intervals.length < 2) {
    return null;
  }

  // Calculate average interval
  const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const stdDev = calculateStandardDeviation(intervals);
  const consistency = 1 - (stdDev / avgInterval);

  // Determine recurrence type
  let recurrenceType: string;
  if (avgInterval >= 25 && avgInterval <= 35) {
    recurrenceType = 'monthly';
  } else if (avgInterval >= 12 && avgInterval <= 16) {
    recurrenceType = 'biweekly';
  } else if (avgInterval >= 6 && avgInterval <= 8) {
    recurrenceType = 'weekly';
  } else if (avgInterval >= 85 && avgInterval <= 95) {
    recurrenceType = 'quarterly';
  } else if (avgInterval >= 350 && avgInterval <= 380) {
    recurrenceType = 'yearly';
  } else {
    recurrenceType = `every_${Math.round(avgInterval)}_days`;
  }

  const categoryId = sorted[0].personal_finance_category?.detailed?.toLowerCase() || 'uncategorized';
  const totalAmount = sorted.reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
  const avgAmount = totalAmount / sorted.length;

  return {
    id: `recurring_${merchant}`,
    type: 'recurring',
    categoryId,
    categoryName: categoryMap.get(categoryId)?.name || categoryId,
    description: `Recurring ${recurrenceType} payment to ${merchant} (avg $${avgAmount.toFixed(2)})`,
    confidence: Math.min(1, consistency),
    data: {
      merchant,
      recurrenceType,
      averageInterval: avgInterval,
      intervalConsistency: consistency,
      transactionCount: sorted.length,
      averageAmount: avgAmount,
      totalAmount,
      firstTransaction: sorted[0].date,
      lastTransaction: sorted[sorted.length - 1].date
    },
    period: {
      start: new Date(sorted[0].date),
      end: new Date(sorted[sorted.length - 1].date)
    },
    detectedAt: new Date()
  };
}

/**
 * Detect seasonal spending patterns
 */
function detectSeasonalPatterns(
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>
): SpendingPattern[] {
  const patterns: SpendingPattern[] = [];
  
  // Group by category and month
  const categoryMonthlySpending = new Map<string, Map<number, number>>();

  for (const tx of transactions) {
    if (tx.amount <= 0) continue;
    
    const categoryId = tx.personal_finance_category?.detailed?.toLowerCase() || 'uncategorized';
    const month = new Date(tx.date).getMonth();
    
    if (!categoryMonthlySpending.has(categoryId)) {
      categoryMonthlySpending.set(categoryId, new Map());
    }
    
    const monthMap = categoryMonthlySpending.get(categoryId)!;
    monthMap.set(month, (monthMap.get(month) || 0) + tx.amount);
  }

  // Analyze each category for seasonal patterns
  for (const [categoryId, monthMap] of categoryMonthlySpending.entries()) {
    if (monthMap.size < 6) continue; // Need at least 6 months of data

    const months = Array.from(monthMap.keys());
    const amounts = Array.from(monthMap.values());
    const avgAmount = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    
    // Find peak months
    const peakMonths = months.filter(m => monthMap.get(m)! > avgAmount * 1.3);
    const lowMonths = months.filter(m => monthMap.get(m)! < avgAmount * 0.7);

    if (peakMonths.length > 0 || lowMonths.length > 0) {
      const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 
                         'July', 'August', 'September', 'October', 'November', 'December'];
      
      let description = `Seasonal spending pattern for ${categoryMap.get(categoryId)?.name || categoryId}`;
      if (peakMonths.length > 0) {
        description += `. Peak months: ${peakMonths.map(m => monthNames[m]).join(', ')}`;
      }
      if (lowMonths.length > 0) {
        description += `. Low months: ${lowMonths.map(m => monthNames[m]).join(', ')}`;
      }

      patterns.push({
        id: `seasonal_${categoryId}`,
        type: 'seasonal',
        categoryId,
        categoryName: categoryMap.get(categoryId)?.name || categoryId,
        description,
        confidence: Math.min(1, (peakMonths.length + lowMonths.length) / 12),
        data: {
          peakMonths: peakMonths.map(m => monthNames[m]),
          lowMonths: lowMonths.map(m => monthNames[m]),
          averageMonthlySpending: avgAmount,
          peakMultiplier: peakMonths.length > 0 ? Math.max(...peakMonths.map(m => monthMap.get(m)!)) / avgAmount : 1,
          lowMultiplier: lowMonths.length > 0 ? Math.min(...lowMonths.map(m => monthMap.get(m)!)) / avgAmount : 1
        },
        period: {
          start: new Date(new Date().getFullYear(), 0, 1),
          end: new Date(new Date().getFullYear(), 11, 31)
        },
        detectedAt: new Date()
      });
    }
  }

  return patterns;
}

/**
 * Detect spending habits (day of week, time of month patterns)
 */
function detectSpendingHabits(
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>
): SpendingPattern[] {
  const patterns: SpendingPattern[] = [];

  // Analyze day-of-week patterns
  const dayOfWeekSpending = new Map<number, { count: number; total: number }>();
  
  for (const tx of transactions) {
    if (tx.amount <= 0) continue;
    const dayOfWeek = new Date(tx.date).getDay();
    const existing = dayOfWeekSpending.get(dayOfWeek) || { count: 0, total: 0 };
    existing.count++;
    existing.total += tx.amount;
    dayOfWeekSpending.set(dayOfWeek, existing);
  }

  // Find preferred spending days
  if (dayOfWeekSpending.size > 0) {
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const mostActiveDay = Array.from(dayOfWeekSpending.entries())
      .sort((a, b) => b[1].count - a[1].count)[0];

    if (mostActiveDay && mostActiveDay[1].count > transactions.length * 0.25) {
      const dayName = dayNames[mostActiveDay[0]];
      patterns.push({
        id: 'habit_day_of_week',
        type: 'recurring',
        categoryId: 'all',
        categoryName: 'All Categories',
        description: `Most active spending day is ${dayName} (${mostActiveDay[1].count} transactions)`,
        confidence: mostActiveDay[1].count / transactions.length,
        data: {
          preferredDay: dayName,
          transactionCount: mostActiveDay[1].count,
          totalTransactions: transactions.length
        },
        period: {
          start: new Date(),
          end: new Date()
        },
        detectedAt: new Date()
      });
    }
  }

  return patterns;
}

/**
 * Calculate standard deviation
 */
function calculateStandardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
  const variance = squaredDiffs.reduce((a, b) => a + b, 0) / (values.length - 1);
  return Math.sqrt(variance);
}
