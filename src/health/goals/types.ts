/**
 * Casper Health Module - Goals Types
 * 
 * TypeScript interfaces for SMART goal framework, progress tracking,
 * achievements, and gamification.
 * 
 * @module @casper/health/goals/types
 */

import { ActivityDataType, HealthMetricType, BadgeLevel } from '../types';
import { MealType } from '../nutrition/types';

/**
 * SMART Goal
 */
export interface SmartGoal {
  /** Goal ID */
  id: string;
  /** User ID */
  userId: string;
  /** Goal title */
  title: string;
  /** Goal description */
  description: string;
  /** SMART criteria */
  smart: SmartCriteria;
  /** Goal category */
  category: GoalCategory;
  /** Related metric type */
  metricType?: ActivityDataType | HealthMetricType;
  /** Start date */
  startDate: Date;
  /** Target date */
  targetDate: Date;
  /** Completion date */
  completedAt?: Date;
  /** Status */
  status: GoalStatus;
  /** Progress */
  progress: GoalProgress;
  /** Milestones */
  milestones: Milestone[];
  /** Reminders */
  reminders: GoalReminder[];
  /** Whether goal is public */
  isPublic: boolean;
  /** Created by */
  createdBy: string;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * SMART criteria
 */
export interface SmartCriteria {
  /** Specific - clearly defined goal */
  specific: string;
  /** Measurable - how progress will be tracked */
  measurable: MeasurableCriteria;
  /** Achievable - realistic and attainable */
  achievable: boolean;
  /** Relevant - aligned with broader objectives */
  relevant: string;
  /** Time-bound - deadline */
  timeBound: Date;
}

/**
 * Measurable criteria
 */
export interface MeasurableCriteria {
  /** Metric to track */
  metric: string;
  /** Starting value */
  startValue: number;
  /** Target value */
  targetValue: number;
  /** Unit */
  unit: string;
  /** Measurement frequency */
  frequency: MeasurementFrequency;
}

/**
 * Measurement frequency
 */
export enum MeasurementFrequency {
  /** Daily */
  DAILY = 'daily',
  /** Weekly */
  WEEKLY = 'weekly',
  /** Monthly */
  MONTHLY = 'monthly',
  /** Per workout */
  PER_WORKOUT = 'per_workout'
}

/**
 * Goal category
 */
export enum GoalCategory {
  /** Weight loss */
  WEIGHT_LOSS = 'weight_loss',
  /** Weight gain */
  WEIGHT_GAIN = 'weight_gain',
  /** Fitness */
  FITNESS = 'fitness',
  /** Nutrition */
  NUTRITION = 'nutrition',
  /** Sleep */
  SLEEP = 'sleep',
  /** Hydration */
  HYDRATION = 'hydration',
  /** Mental health */
  MENTAL_HEALTH = 'mental_health',
  /** Habit building */
  HABIT = 'habit',
  /** Medical */
  MEDICAL = 'medical'
}

/**
 * Goal status
 */
export enum GoalStatus {
  /** Draft */
  DRAFT = 'draft',
  /** Active */
  ACTIVE = 'active',
  /** On hold */
  ON_HOLD = 'on_hold',
  /** Completed */
  COMPLETED = 'completed',
  /** Failed */
  FAILED = 'failed',
  /** Abandoned */
  ABANDONED = 'abandoned'
}

/**
 * Goal progress
 */
export interface GoalProgress {
  /** Current value */
  currentValue: number;
  /** Progress percentage (0-100) */
  percentage: number;
  /** Days elapsed */
  daysElapsed: number;
  /** Days remaining */
  daysRemaining: number;
  /** On track */
  onTrack: boolean;
  /** Expected completion date */
  expectedCompletionDate?: Date;
  /** Rate of progress */
  progressRate: number;
  /** Required rate to meet goal */
  requiredRate: number;
  /** Last updated */
  updatedAt: Date;
}

/**
 * Milestone
 */
export interface Milestone {
  /** Milestone ID */
  id: string;
  /** Milestone name */
  name: string;
  /** Description */
  description: string;
  /** Target value */
  targetValue: number;
  /** Target date */
  targetDate?: Date;
  /** Achieved */
  achieved: boolean;
  /** Achieved at */
  achievedAt?: Date;
  /** Points awarded */
  points: number;
  /** Badge awarded */
  badge?: BadgeLevel;
  /** Order */
  order: number;
}

/**
 * Goal reminder
 */
export interface GoalReminder {
  /** Reminder ID */
  id: string;
  /** Reminder type */
  type: ReminderType;
  /** Frequency */
  frequency: ReminderFrequency;
  /** Time of day */
  time?: string; // HH:MM format
  /** Days of week */
  daysOfWeek?: number[]; // 0-6, Sunday-Saturday
  /** Enabled */
  enabled: boolean;
  /** Last sent */
  lastSentAt?: Date;
}

/**
 * Reminder type
 */
export enum ReminderType {
  /** Progress check */
  PROGRESS_CHECK = 'progress_check',
  /** Log data */
  LOG_DATA = 'log_data',
  /** Motivational */
  MOTIVATIONAL = 'motivational',
  /** Milestone approaching */
  MILESTONE_APPROACHING = 'milestone_approaching',
  /** Goal deadline */
  DEADLINE = 'deadline'
}

/**
 * Reminder frequency
 */
export enum ReminderFrequency {
  /** Once */
  ONCE = 'once',
  /** Daily */
  DAILY = 'daily',
  /** Weekly */
  WEEKLY = 'weekly',
  /** Bi-weekly */
  BIWEEKLY = 'biweekly',
  /** Monthly */
  MONTHLY = 'monthly'
}

/**
 * Progress log entry
 */
export interface ProgressLog {
  /** Log ID */
  id: string;
  /** User ID */
  userId: string;
  /** Goal ID */
  goalId: string;
  /** Value */
  value: number;
  /** Unit */
  unit: string;
  /** Notes */
  notes?: string;
  /** Logged at */
  loggedAt: Date;
  /** Source */
  source: 'manual' | 'auto' | 'device';
}

/**
 * Progress report
 */
export interface ProgressReport {
  /** Report ID */
  id: string;
  /** User ID */
  userId: string;
  /** Report period */
  period: {
    start: Date;
    end: Date;
  };
  /** Goals summary */
  goalsSummary: GoalsSummary;
  /** Progress by category */
  progressByCategory: CategoryProgress[];
  /** Achievements unlocked */
  achievements: AchievementSummary[];
  /** Insights */
  insights: ProgressInsight[];
  /** Generated at */
  generatedAt: Date;
}

/**
 * Goals summary
 */
export interface GoalsSummary {
  /** Total active goals */
  totalActive: number;
  /** Completed goals */
  completed: number;
  /** On track goals */
  onTrack: number;
  /** Behind schedule goals */
  behindSchedule: number;
  /** At risk goals */
  atRisk: number;
  /** Overall progress percentage */
  overallProgress: number;
  /** Streak days */
  currentStreak: number;
  /** Longest streak */
  longestStreak: number;
}

/**
 * Category progress
 */
export interface CategoryProgress {
  /** Category */
  category: GoalCategory;
  /** Active goals */
  activeGoals: number;
  /** Average progress */
  avgProgress: number;
  /** Completed this period */
  completed: number;
}

/**
 * Achievement summary
 */
export interface AchievementSummary {
  /** Achievement ID */
  achievementId: string;
  /** Title */
  title: string;
  /** Description */
  description: string;
  /** Icon */
  icon: string;
  /** Badge level */
  badgeLevel: BadgeLevel;
  /** Points */
  points: number;
  /** Unlocked at */
  unlockedAt?: Date;
  /** Progress towards unlock */
  progressPercent: number;
}

/**
 * Progress insight
 */
export interface ProgressInsight {
  /** Insight ID */
  id: string;
  /** Type */
  type: InsightType;
  /** Title */
  title: string;
  /** Description */
  description: string;
  /** Data supporting insight */
  data: Record<string, unknown>;
  /** Actionable */
  actionable: boolean;
  /** Suggested action */
  suggestedAction?: string;
}

/**
 * Insight type
 */
export enum InsightType {
  /** Trend analysis */
  TREND = 'trend',
  /** Pattern detected */
  PATTERN = 'pattern',
  /** Prediction */
  PREDICTION = 'prediction',
  /** Anomaly */
  ANOMALY = 'anomaly',
  /** Recommendation */
  RECOMMENDATION = 'recommendation',
  /** Milestone */
  MILESTONE = 'milestone'
}

/**
 * User achievements
 */
export interface UserAchievements {
  /** User ID */
  userId: string;
  /** Total points */
  totalPoints: number;
  /** Current level */
  level: number;
  /** Points to next level */
  pointsToNextLevel: number;
  /** Achievements unlocked */
  unlocked: UserAchievement[];
  /** Achievements in progress */
  inProgress: UserAchievement[];
  /** Locked achievements */
  locked: UserAchievement[];
  /** Streaks */
  streaks: UserStreaks;
  /** Statistics */
  statistics: AchievementStatistics;
}

/**
 * User achievement
 */
export interface UserAchievement {
  /** Achievement definition ID */
  id: string;
  /** Title */
  title: string;
  /** Description */
  description: string;
  /** Icon */
  icon: string;
  /** Badge level */
  badgeLevel: BadgeLevel;
  /** Points */
  points: number;
  /** Unlocked at */
  unlockedAt?: Date;
  /** Progress (0-100) */
  progressPercent: number;
  /** Current value */
  currentValue: number;
  /** Target value */
  targetValue: number;
}

/**
 * User streaks
 */
export interface UserStreaks {
  /** Current logging streak (days) */
  loggingStreak: number;
  /** Current exercise streak (days) */
  exerciseStreak: number;
  /** Current meal logging streak */
  mealLoggingStreak: number;
  /** Current goal progress streak */
  goalProgressStreak: number;
  /** Longest logging streak */
  longestLoggingStreak: number;
  /** Longest exercise streak */
  longestExerciseStreak: number;
}

/**
 * Achievement statistics
 */
export interface AchievementStatistics {
  /** Total achievements unlocked */
  totalUnlocked: number;
  /** Total achievements available */
  totalAvailable: number;
  /** Completion percentage */
  completionPercent: number;
  /** Points earned this week */
  pointsThisWeek: number;
  /** Points earned this month */
  pointsThisMonth: number;
  /** Achievements by category */
  byCategory: Record<string, number>;
  /** Achievements by badge level */
  byBadgeLevel: Record<BadgeLevel, number>;
}

/**
 * Challenge
 */
export interface Challenge {
  /** Challenge ID */
  id: string;
  /** Challenge name */
  name: string;
  /** Description */
  description: string;
  /** Type */
  type: ChallengeType;
  /** Category */
  category: GoalCategory;
  /** Start date */
  startDate: Date;
  /** End date */
  endDate: Date;
  /** Duration (days) */
  durationDays: number;
  /** Requirements */
  requirements: ChallengeRequirement[];
  /** Rewards */
  rewards: ChallengeReward[];
  /** Participants count */
  participantsCount: number;
  /** Whether user is participating */
  isParticipating: boolean;
  /** User progress (if participating) */
  userProgress?: ChallengeProgress;
  /** Created at */
  createdAt: Date;
}

/**
 * Challenge type
 */
export enum ChallengeType {
  /** Individual challenge */
  INDIVIDUAL = 'individual',
  /** Group challenge */
  GROUP = 'group',
  /** Community challenge */
  COMMUNITY = 'community',
  /** Time-limited event */
  EVENT = 'event'
}

/**
 * Challenge requirement
 */
export interface ChallengeRequirement {
  /** Description */
  description: string;
  /** Metric */
  metric: string;
  /** Target value */
  targetValue: number;
  /** Unit */
  unit: string;
  /** Frequency */
  frequency: 'daily' | 'weekly' | 'total';
}

/**
 * Challenge reward
 */
export interface ChallengeReward {
  /** Reward type */
  type: 'points' | 'badge' | 'title' | 'unlock';
  /** Value */
  value: number | string;
  /** Description */
  description: string;
}

/**
 * Challenge progress
 */
export interface ChallengeProgress {
  /** User ID */
  userId: string;
  /** Challenge ID */
  challengeId: string;
  /** Started at */
  startedAt: Date;
  /** Current values */
  currentValues: Record<string, number>;
  /** Completed requirements */
  completedRequirements: string[];
  /** Progress percentage */
  progressPercent: number;
  /** Completed */
  completed: boolean;
  /** Completed at */
  completedAt?: Date;
}

/**
 * Habit
 */
export interface Habit {
  /** Habit ID */
  id: string;
  /** User ID */
  userId: string;
  /** Habit name */
  name: string;
  /** Description */
  description: string;
  /** Category */
  category: HabitCategory;
  /** Frequency */
  frequency: HabitFrequency;
  /** Target days */
  targetDays: number[]; // 0-6, Sunday-Saturday
  /** Time of day */
  time?: string; // HH:MM format
  /** Reminder enabled */
  reminderEnabled: boolean;
  /** Current streak */
  currentStreak: number;
  /** Longest streak */
  longestStreak: number;
  /** Total completions */
  totalCompletions: number;
  /** Start date */
  startDate: Date;
  /** Active */
  isActive: boolean;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Habit category
 */
export enum HabitCategory {
  /** Exercise */
  EXERCISE = 'exercise',
  /** Nutrition */
  NUTRITION = 'nutrition',
  /** Sleep */
  SLEEP = 'sleep',
  /** Hydration */
  HYDRATION = 'hydration',
  /** Mindfulness */
  MINDFULNESS = 'mindfulness',
  /** Health tracking */
  TRACKING = 'tracking',
  /** Medication */
  MEDICATION = 'medication'
}

/**
 * Habit frequency
 */
export enum HabitFrequency {
  /** Daily */
  DAILY = 'daily',
  /** Weekdays only */
  WEEKDAYS = 'weekdays',
  /** Weekends only */
  WEEKENDS = 'weekends',
  /** Custom days */
  CUSTOM = 'custom',
  /** Weekly */
  WEEKLY = 'weekly'
}

/**
 * Habit completion log
 */
export interface HabitCompletionLog {
  /** Log ID */
  id: string;
  /** Habit ID */
  habitId: string;
  /** User ID */
  userId: string;
  /** Date completed */
  date: Date;
  /** Completed at */
  completedAt: Date;
  /** Notes */
  notes?: string;
  /** Mood before (1-10) */
  moodBefore?: number;
  /** Mood after (1-10) */
  moodAfter?: number;
}

/**
 * Habit statistics
 */
export interface HabitStatistics {
  /** User ID */
  userId: string;
  /** Total habits */
  totalHabits: number;
  /** Active habits */
  activeHabits: number;
  /** Completion rate (last 7 days) */
  completionRate7d: number;
  /** Completion rate (last 30 days) */
  completionRate30d: number;
  /** Current streaks */
  currentStreaks: number;
  /** Best streaks */
  bestStreaks: number;
  /** By category */
  byCategory: Record<HabitCategory, HabitCategoryStats>;
}

/**
 * Habit category stats
 */
export interface HabitCategoryStats {
  /** Active habits count */
  activeCount: number;
  /** Completion rate */
  completionRate: number;
  /** Average streak */
  avgStreak: number;
}
