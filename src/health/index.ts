/**
 * Casper Health Module - Main Entry Point
 * 
 * Re-exports all health module components for convenient imports.
 * 
 * @module @casper/health
 * 
 * @example
 * ```typescript
 * import { 
 *   ActivitySyncService,
 *   NutritionService,
 *   MetricsTrackingService,
 *   RecommendationsEngine
 * } from '@casper/health';
 * 
 * // Initialize services
 * const activitySync = new ActivitySyncService();
 * const nutrition = new NutritionService();
 * const metrics = new MetricsTrackingService();
 * const recommendations = new RecommendationsEngine();
 * ```
 */

// Types
export {
  // Activity types
  ActivitySource,
  ActivityDataType,
  ActivityDataPoint,
  ExerciseSession,
  ExerciseType,
  SleepSession,
  SleepStage,
  HeartRateZone,
  HeartRateZoneData,
  SleepStageData,
  RouteData,
  RoutePoint,
  ActivitySummary,
  SleepSummary,
  ActivitySyncStatus,
  ConnectionStatus,
  ActivityGoal,
  GoalPeriod,
  HealthMetricDataPoint,
  HealthMetricType,
  HealthAlert,
  HealthAlertType,
  AlertSeverity,
  NormalRange,
  AgeSpecificRange,
  GenderSpecificRange,
  HealthTrend,
  TrendDirection,
  TrendDataPoint,
  HealthRecommendation,
  RecommendationType,
  RecommendationCategory,
  ActionItem,
  ActionType,
  Achievement,
  AchievementType,
  BadgeLevel,
  AchievementRequirement,
  UserHealthProfile,
  ActivityLevel,
  HealthGoal,
  DietaryRestriction,
  FitnessLevel,
  SleepPreference,
  UnitsPreference,
  Medication,
  HealthDataClassification,
  HealthError,
  HealthErrorType
} from './types';

// Activity module
export {
  ActivitySyncService,
  ActivityDataNormalizer,
  AppleHealthIntegration,
  GoogleFitIntegration,
  FitbitIntegration,
  BaseActivityIntegration,
  WebhookEvent,
  WebhookEventType
} from './activity';

// Nutrition module
export {
  NutritionService,
  MealType,
  NutritionalInfo,
  MacroBreakdown,
  FoodItem,
  MealEntry,
  Recipe,
  RecipeRecommendation,
  MealPlan,
  WaterIntakeLog,
  FoodSource
} from './nutrition';

// Metrics module
export {
  MetricsTrackingService
} from './metrics';

// Goals module
export {
  SmartGoal,
  GoalCategory,
  GoalStatus,
  Milestone,
  Habit,
  HabitCategory,
  UserAchievements,
  Challenge
} from './goals';

// Recommendations module
export {
  RecommendationsEngine
} from './recommendations';
