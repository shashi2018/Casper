/**
 * Casper Financial Analytics Dashboard - Configuration
 * 
 * Configuration settings for the financial analytics dashboard including
 * period definitions, alert thresholds, and display settings.
 * 
 * @module @casper/financial/dashboard/config
 */

import { DashboardConfig, DashboardPeriod, DEFAULT_DASHBOARD_CONFIG } from './types';

/**
 * Get the default dashboard configuration
 */
export function getDashboardConfig(overrides?: Partial<DashboardConfig>): DashboardConfig {
  return {
    ...DEFAULT_DASHBOARD_CONFIG,
    ...overrides
  };
}

/**
 * Period duration in days
 */
export const PERIOD_DURATION_DAYS: Record<DashboardPeriod, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
  yearly: 365,
  custom: 0
};

/**
 * Period labels for display
 */
export const PERIOD_LABELS: Record<DashboardPeriod, string> = {
  daily: 'Today',
  weekly: 'This Week',
  monthly: 'This Month',
  yearly: 'This Year',
  custom: 'Custom Period'
};

/**
 * Previous period labels for comparison
 */
export const PREVIOUS_PERIOD_LABELS: Record<DashboardPeriod, string> = {
  daily: 'Yesterday',
  weekly: 'Last Week',
  monthly: 'Last Month',
  yearly: 'Last Year',
  custom: 'Previous Period'
};

/**
 * Budget alert threshold labels
 */
export const ALERT_THRESHOLD_LABELS: Record<number, string> = {
  50: 'Halfway',
  75: 'Three Quarters',
  90: 'Almost There',
  100: 'Budget Exceeded'
};

/**
 * Get alert level based on usage percentage
 */
export function getAlertLevel(usagePercent: number): 'info' | 'warning' | 'critical' | 'exceeded' {
  if (usagePercent >= 100) return 'exceeded';
  if (usagePercent >= 90) return 'critical';
  if (usagePercent >= 75) return 'warning';
  return 'info';
}

/**
 * Get alert message for a budget threshold
 */
export function getAlertMessage(
  categoryName: string,
  usagePercent: number,
  spentAmount: number,
  budgetAmount: number,
  daysRemaining?: number
): string {
  const currency = '$';
  const spent = `${currency}${spentAmount.toFixed(2)}`;
  const budget = `${currency}${budgetAmount.toFixed(2)}`;
  
  if (usagePercent >= 100) {
    const over = `${currency}${(spentAmount - budgetAmount).toFixed(2)}`;
    return `🚨 *Budget Exceeded!* ${categoryName}: You've spent ${spent} of your ${budget} budget (over by ${over})`;
  }
  
  if (usagePercent >= 90) {
    return `⚠️ *Critical:* ${categoryName} budget is at ${usagePercent.toFixed(0)}%. ${spent} of ${budget} used.`;
  }
  
  if (usagePercent >= 75) {
    return `📊 *Warning:* ${categoryName} budget is at ${usagePercent.toFixed(0)}%. ${spent} of ${budget} used.`;
  }
  
  if (usagePercent >= 50) {
    return `ℹ️ ${categoryName}: ${spent} of ${budget} used (${usagePercent.toFixed(0)}%)`;
  }
  
  return `✅ ${categoryName}: On track. ${spent} of ${budget} used.`;
}

/**
 * Emoji indicators for common spending categories
 */
export const CATEGORY_EMOJIS: Record<string, string> = {
  'INCOME': '💰',
  'TRANSFER_IN': '📥',
  'TRANSFER_OUT': '📤',
  'FOOD_AND_DRINK': '🍔',
  'GROCERIES': '🛒',
  'RESTAURANT': '🍽️',
  'TRANSPORTATION': '🚗',
  'ENTERTAINMENT': '🎬',
  'SHOPPING': '🛍️',
  'HEALTHCARE': '🏥',
  'EDUCATION': '📚',
  'TRAVEL': '✈️',
  'HOUSING': '🏠',
  'UTILITIES': '💡',
  'INSURANCE': '🛡️',
  'INVESTMENT': '📈',
  'TAX': '🏛️',
  'GOVERNMENT': '🏛️',
  'PERSONAL_CARE': '💅',
  'GENERAL_MERCHANDISE': '🏪',
  'RENT_AND_UTILITIES': '🏠',
  'HOME_IMPROVEMENT': '🔨',
  'ELECTRONICS': '💻',
  'CLOTHING': '👕',
  'SUBSCRIPTION': '📱',
  'GIFT': '🎁',
  'DONATION': '❤️',
  'BANK_FEE': '🏦',
  'LOAN_PAYMENT': '💳',
  'MORTGAGE': '🏡',
  'GAMBLING': '🎰',
  'RECREATION': '⛳',
  'FITNESS': '🏋️',
  'PETS': '🐾',
  'CHILD_CARE': '👶',
  'TOBACCO': '🚬',
  'ALCOHOL': '🍷',
  'COFFEE': '☕',
  'FAST_FOOD': '🍟',
  'GAS': '⛽',
  'PARKING': '🅿️',
  'PUBLIC_TRANSIT': '🚌',
  'TAXI': '🚕',
  'FLIGHT': '✈️',
  'HOTEL': '🏨'
};

/**
 * Get emoji for a category
 */
export function getCategoryEmoji(categoryName: string): string {
  // Try exact match first
  if (CATEGORY_EMOJIS[categoryName]) {
    return CATEGORY_EMOJIS[categoryName];
  }
  
  // Try partial match
  const upperName = categoryName.toUpperCase();
  for (const [key, emoji] of Object.entries(CATEGORY_EMOJIS)) {
    if (upperName.includes(key)) {
      return emoji;
    }
  }
  
  return '💵';
}

/**
 * Color palette for charts
 */
export const CHART_COLORS: string[] = [
  '#4CAF50', // Green
  '#2196F3', // Blue
  '#FF9800', // Orange
  '#F44336', // Red
  '#9C27B0', // Purple
  '#00BCD4', // Cyan
  '#FFEB3B', // Yellow
  '#795548', // Brown
  '#607D8B', // Blue Grey
  '#E91E63'  // Pink
];

/**
 * Get color for a category index
 */
export function getCategoryColor(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length];
}

/**
 * Trend indicators
 */
export const TREND_INDICATORS = {
  increasing: '📈',
  decreasing: '📉',
  stable: '➡️'
};

/**
 * Goal type emojis
 */
export const GOAL_TYPE_EMOJIS: Record<string, string> = {
  savings: '🎯',
  debt_reduction: '💳',
  investment: '📈',
  emergency_fund: '🛡️',
  purchase: '🛒',
  custom: '⭐'
};

/**
 * Get emoji for goal type
 */
export function getGoalTypeEmoji(goalType: string): string {
  return GOAL_TYPE_EMOJIS[goalType] || '⭐';
}

/**
 * Asset type emojis
 */
export const ASSET_TYPE_EMOJIS: Record<string, string> = {
  stock: '📊',
  bond: '📜',
  cash: '💵',
  mutual_fund: '🏦',
  etf: '📈',
  crypto: '₿',
  real_estate: '🏠',
  commodity: '🥇',
  other: '💼'
};

/**
 * Get emoji for asset type
 */
export function getAssetTypeEmoji(assetType: string): string {
  return ASSET_TYPE_EMOJIS[assetType.toLowerCase()] || '💼';
}

/**
 * Milestone percentages for goals
 */
export const DEFAULT_MILESTONES = [25, 50, 75, 90, 100];

/**
 * Milestone messages
 */
export const MILESTONE_MESSAGES: Record<number, string> = {
  25: '🎉 Quarter way there! Keep it up!',
  50: '🎊 Halfway to your goal! Amazing progress!',
  75: '🌟 Three quarters done! So close!',
  90: '🔥 Almost there! Just 10% to go!',
  100: '🏆 Congratulations! Goal achieved!'
};

/**
 * Get milestone message
 */
export function getMilestoneMessage(percent: number): string {
  for (const milestone of DEFAULT_MILESTONES.reverse()) {
    if (percent >= milestone && MILESTONE_MESSAGES[milestone]) {
      return MILESTONE_MESSAGES[milestone];
    }
  }
  return '💪 Keep going!';
}

/**
 * Motivational messages for goal progress
 */
export const MOTIVATIONAL_MESSAGES = {
  starting: '🌱 Every journey begins with a single step. You\'ve started!',
  progress: '📈 Great progress! You\'re moving in the right direction.',
  halfway: '🎯 Halfway there! Your dedication is paying off.',
  almost: '🏁 So close! Just a little more to go!',
  achieved: '🎉 Amazing! You\'ve reached your goal!',
  behind: '💡 Don\'t worry, every bit counts. Let\'s get back on track!',
  onTrack: '✅ You\'re right on schedule. Keep it up!'
};

/**
 * Get motivational message based on progress
 */
export function getMotivationalMessage(progressPercent: number, isOnTrack: boolean): string {
  if (progressPercent >= 100) return MOTIVATIONAL_MESSAGES.achieved;
  if (progressPercent >= 90) return MOTIVATIONAL_MESSAGES.almost;
  if (progressPercent >= 50) return MOTIVATIONAL_MESSAGES.halfway;
  if (progressPercent >= 25) return MOTIVATIONAL_MESSAGES.progress;
  if (progressPercent > 0) return MOTIVATIONAL_MESSAGES.starting;
  return isOnTrack ? MOTIVATIONAL_MESSAGES.onTrack : MOTIVATIONAL_MESSAGES.behind;
}
