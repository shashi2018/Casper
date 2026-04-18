/**
 * Casper Health Module - Recommendations Engine
 * 
 * ML-based health recommendation engine with personalized suggestions.
 * 
 * @module @casper/health/recommendations/engine
 */

import {
  HealthRecommendation,
  RecommendationType,
  RecommendationCategory,
  ActionItem,
  ActionType,
  ActivityDataType,
  HealthMetricType,
  ActivityLevel,
  DietaryRestriction,
  HealthGoal,
  UserHealthProfile,
  HealthError,
  HealthErrorType
} from '../../types';
import { ActivitySummary, SleepSummary } from '../../types';
import { DailyNutritionSummary } from '../../nutrition/types';

/**
 * Recommendation rule
 */
interface RecommendationRule {
  /** Rule ID */
  id: string;
  /** Rule name */
  name: string;
  /** Condition evaluator */
  condition: (context: RecommendationContext) => boolean;
  /** Recommendation generator */
  generate: (context: RecommendationContext) => HealthRecommendation;
  /** Priority (higher = more important) */
  priority: number;
}

/**
 * Recommendation context
 */
interface RecommendationContext {
  /** User profile */
  profile: UserHealthProfile;
  /** Activity summary */
  activitySummary?: ActivitySummary;
  /** Sleep summary */
  sleepSummary?: SleepSummary;
  /** Nutrition summary */
  nutritionSummary?: DailyNutritionSummary;
  /** Current recommendations */
  currentRecommendations: HealthRecommendation[];
}

/**
 * Health recommendations engine
 */
export class RecommendationsEngine {
  /** Recommendation rules */
  private rules: RecommendationRule[] = [];
  
  /** Generated recommendations by user */
  private recommendations: Map<string, HealthRecommendation[]> = new Map();
  
  /** Logger */
  private logger?: (message: string, context?: Record<string, unknown>) => void;
  
  /**
   * Constructor
   * @param logger - Optional logger
   */
  constructor(logger?: (message: string, context?: Record<string, unknown>) => void) {
    this.logger = logger;
    this.initializeRules();
  }
  
  /**
   * Initialize recommendation rules
   */
  private initializeRules(): void {
    // Low activity rule
    this.rules.push({
      id: 'low_activity',
      name: 'Low Daily Activity',
      priority: 80,
      condition: (ctx) => {
        if (!ctx.activitySummary) return false;
        return ctx.activitySummary.totalSteps < 5000;
      },
      generate: (ctx) => ({
        id: this.generateId(),
        userId: ctx.profile.userId,
        type: RecommendationType.EXERCISE,
        title: 'Increase Your Daily Steps',
        description: 'Your step count is below the recommended minimum. Try to add more walking to your day.',
        priority: 7,
        category: RecommendationCategory.FITNESS,
        actionItems: [
          { description: 'Take a 15-minute walk after lunch', type: ActionType.EXERCISE, priority: 'high', estimatedMinutes: 15, completed: false },
          { description: 'Use stairs instead of elevator', type: ActionType.EXERCISE, priority: 'medium', completed: false },
          { description: 'Park further from destination', type: ActionType.EXERCISE, priority: 'low', completed: false }
        ],
        expectedImpact: 'Adding 2000-3000 steps daily can improve cardiovascular health',
        accepted: false,
        completed: false,
        dismissed: false,
        createdAt: new Date()
      })
    });
    
    // Poor sleep rule
    this.rules.push({
      id: 'poor_sleep',
      name: 'Poor Sleep Quality',
      priority: 90,
      condition: (ctx) => {
        if (!ctx.sleepSummary) return false;
        return ctx.sleepSummary.avgEfficiency < 80 || ctx.sleepSummary.avgSleepSeconds < 21600; // 6 hours
      },
      generate: (ctx) => ({
        id: this.generateId(),
        userId: ctx.profile.userId,
        type: RecommendationType.SLEEP,
        title: 'Improve Your Sleep Quality',
        description: 'Your sleep efficiency is below optimal. Consider these tips for better rest.',
        priority: 9,
        category: RecommendationCategory.SLEEP_QUALITY,
        actionItems: [
          { description: 'Set a consistent bedtime', type: ActionType.SLEEP_HABIT, priority: 'high', frequency: 'daily', completed: false },
          { description: 'Avoid screens 1 hour before bed', type: ActionType.SLEEP_HABIT, priority: 'high', frequency: 'daily', completed: false },
          { description: 'Keep bedroom cool (65-68°F)', type: ActionType.SLEEP_HABIT, priority: 'medium', completed: false },
          { description: 'Try relaxation techniques', type: ActionType.MINDFULNESS, priority: 'medium', estimatedMinutes: 10, frequency: 'daily', completed: false }
        ],
        expectedImpact: 'Better sleep improves recovery, mood, and cognitive function',
        accepted: false,
        completed: false,
        dismissed: false,
        createdAt: new Date()
      })
    });
    
    // High calories rule
    this.rules.push({
      id: 'high_calories',
      name: 'Excess Calorie Intake',
      priority: 75,
      condition: (ctx) => {
        if (!ctx.nutritionSummary || !ctx.nutritionSummary.targets) return false;
        return ctx.nutritionSummary.totalCalories > ctx.nutritionSummary.targets.calories * 1.1;
      },
      generate: (ctx) => ({
        id: this.generateId(),
        userId: ctx.profile.userId,
        type: RecommendationType.NUTRITION,
        title: 'Review Your Calorie Intake',
        description: 'You\'ve exceeded your daily calorie target. Consider adjusting portion sizes.',
        priority: 6,
        category: RecommendationCategory.NUTRITION,
        actionItems: [
          { description: 'Track meals more carefully', type: ActionType.TRACKING, priority: 'high', completed: false },
          { description: 'Choose lower-calorie alternatives', type: ActionType.DIET, priority: 'medium', completed: false },
          { description: 'Increase water intake before meals', type: ActionType.DIET, priority: 'medium', completed: false }
        ],
        expectedImpact: 'Maintaining calorie balance supports weight management goals',
        accepted: false,
        completed: false,
        dismissed: false,
        createdAt: new Date()
      })
    });
    
    // Low water intake rule
    this.rules.push({
      id: 'low_water',
      name: 'Low Water Intake',
      priority: 70,
      condition: (ctx) => {
        if (!ctx.nutritionSummary || !ctx.nutritionSummary.targets) return false;
        return ctx.nutritionSummary.waterIntakeMl < ctx.nutritionSummary.targets.water * 0.7;
      },
      generate: (ctx) => ({
        id: this.generateId(),
        userId: ctx.profile.userId,
        type: RecommendationType.HYDRATION,
        title: 'Drink More Water',
        description: 'Your water intake is below the recommended amount. Stay hydrated for optimal health.',
        priority: 7,
        category: RecommendationCategory.WELLNESS,
        actionItems: [
          { description: 'Set hourly water reminders', type: ActionType.TRACKING, priority: 'high', frequency: 'daily', completed: false },
          { description: 'Keep water bottle at desk', type: ActionType.TRACKING, priority: 'medium', completed: false },
          { description: 'Drink a glass before each meal', type: ActionType.DIET, priority: 'medium', frequency: 'daily', completed: false }
        ],
        expectedImpact: 'Proper hydration supports metabolism and energy levels',
        accepted: false,
        completed: false,
        dismissed: false,
        createdAt: new Date()
      })
    });
    
    // High resting heart rate rule
    this.rules.push({
      id: 'high_rhr',
      name: 'Elevated Resting Heart Rate',
      priority: 85,
      condition: (ctx) => {
        if (!ctx.activitySummary) return false;
        return (ctx.activitySummary.restingHeartRate || 0) > 80;
      },
      generate: (ctx) => ({
        id: this.generateId(),
        userId: ctx.profile.userId,
        type: RecommendationType.LIFESTYLE,
        title: 'Lower Your Resting Heart Rate',
        description: 'Your resting heart rate is elevated. Regular cardio exercise can help reduce it.',
        priority: 8,
        category: RecommendationCategory.CARDIOVASCULAR,
        metricType: HealthMetricType.RESTING_HEART_RATE,
        actionItems: [
          { description: 'Add 30 min of moderate cardio', type: ActionType.EXERCISE, priority: 'high', estimatedMinutes: 30, frequency: '5x/week', completed: false },
          { description: 'Practice deep breathing exercises', type: ActionType.MINDFULNESS, priority: 'medium', estimatedMinutes: 5, frequency: 'daily', completed: false },
          { description: 'Reduce caffeine intake', type: ActionType.DIET, priority: 'medium', completed: false }
        ],
        expectedImpact: 'Lower resting heart rate indicates improved cardiovascular fitness',
        accepted: false,
        completed: false,
        dismissed: false,
        createdAt: new Date()
      })
    });
    
    // Sedentary lifestyle rule
    this.rules.push({
      id: 'sedentary',
      name: 'Sedentary Lifestyle',
      priority: 75,
      condition: (ctx) => {
        return ctx.profile.activityLevel === ActivityLevel.SEDENTARY;
      },
      generate: (ctx) => ({
        id: this.generateId(),
        userId: ctx.profile.userId,
        type: RecommendationType.EXERCISE,
        title: 'Start Moving More',
        description: 'A sedentary lifestyle increases health risks. Start with small, achievable activity goals.',
        priority: 8,
        category: RecommendationCategory.FITNESS,
        actionItems: [
          { description: 'Start with 10-minute walks', type: ActionType.EXERCISE, priority: 'high', estimatedMinutes: 10, frequency: 'daily', completed: false },
          { description: 'Set hourly stand reminders', type: ActionType.TRACKING, priority: 'medium', frequency: 'daily', completed: false },
          { description: 'Try beginner yoga or stretching', type: ActionType.EXERCISE, priority: 'medium', estimatedMinutes: 15, frequency: '3x/week', completed: false }
        ],
        expectedImpact: 'Even small increases in activity can significantly improve health outcomes',
        accepted: false,
        completed: false,
        dismissed: false,
        createdAt: new Date()
      })
    });
    
    // Stress management rule
    this.rules.push({
      id: 'stress_management',
      name: 'Stress Management',
      priority: 80,
      condition: (ctx) => {
        // Check if user has stress-related health goals
        return ctx.profile.healthGoals.includes(HealthGoal.REDUCE_STRESS);
      },
      generate: (ctx) => ({
        id: this.generateId(),
        userId: ctx.profile.userId,
        type: RecommendationType.STRESS,
        title: 'Practice Stress Management',
        description: 'Based on your goals, incorporating stress reduction techniques can improve your wellbeing.',
        priority: 7,
        category: RecommendationCategory.STRESS_REDUCTION,
        actionItems: [
          { description: 'Try 10 minutes of meditation', type: ActionType.MINDFULNESS, priority: 'high', estimatedMinutes: 10, frequency: 'daily', completed: false },
          { description: 'Practice progressive muscle relaxation', type: ActionType.MINDFULNESS, priority: 'medium', estimatedMinutes: 15, frequency: 'daily', completed: false },
          { description: 'Spend time in nature', type: ActionType.EXERCISE, priority: 'medium', estimatedMinutes: 30, frequency: 'weekly', completed: false }
        ],
        expectedImpact: 'Regular stress management improves mental and physical health',
        accepted: false,
        completed: false,
        dismissed: false,
        createdAt: new Date()
      })
    });
  }
  
  /**
   * Generate recommendations for a user
   * @param profile - User health profile
   * @param activitySummary - Activity summary
   * @param sleepSummary - Sleep summary
   * @param nutritionSummary - Nutrition summary
   * @returns Generated recommendations
   */
  generateRecommendations(
    profile: UserHealthProfile,
    activitySummary?: ActivitySummary,
    sleepSummary?: SleepSummary,
    nutritionSummary?: DailyNutritionSummary
  ): HealthRecommendation[] {
    const context: RecommendationContext = {
      profile,
      activitySummary,
      sleepSummary,
      nutritionSummary,
      currentRecommendations: this.recommendations.get(profile.userId) || []
    };
    
    const recommendations: HealthRecommendation[] = [];
    
    // Evaluate rules by priority
    const sortedRules = [...this.rules].sort((a, b) => b.priority - a.priority);
    
    for (const rule of sortedRules) {
      try {
        if (rule.condition(context)) {
          const recommendation = rule.generate(context);
          recommendations.push(recommendation);
        }
      } catch (error) {
        this.log('Rule evaluation error', { rule: rule.name, error });
      }
    }
    
    // Store recommendations
    this.recommendations.set(profile.userId, recommendations);
    
    this.log('Recommendations generated', { userId: profile.userId, count: recommendations.length });
    
    return recommendations;
  }
  
  /**
   * Get recommendations for a user
   * @param userId - User ID
   * @param category - Optional category filter
   * @returns Recommendations
   */
  getRecommendations(userId: string, category?: RecommendationCategory): HealthRecommendation[] {
    const recs = this.recommendations.get(userId) || [];
    
    if (category) {
      return recs.filter(r => r.category === category && !r.dismissed);
    }
    
    return recs.filter(r => !r.dismissed);
  }
  
  /**
   * Accept a recommendation
   * @param userId - User ID
   * @param recommendationId - Recommendation ID
   */
  acceptRecommendation(userId: string, recommendationId: string): void {
    const recs = this.recommendations.get(userId) || [];
    const rec = recs.find(r => r.id === recommendationId);
    
    if (rec) {
      rec.accepted = true;
      rec.acceptedAt = new Date();
    }
  }
  
  /**
   * Complete a recommendation
   * @param userId - User ID
   * @param recommendationId - Recommendation ID
   */
  completeRecommendation(userId: string, recommendationId: string): void {
    const recs = this.recommendations.get(userId) || [];
    const rec = recs.find(r => r.id === recommendationId);
    
    if (rec) {
      rec.completed = true;
      rec.completedAt = new Date();
    }
  }
  
  /**
   * Dismiss a recommendation
   * @param userId - User ID
   * @param recommendationId - Recommendation ID
   */
  dismissRecommendation(userId: string, recommendationId: string): void {
    const recs = this.recommendations.get(userId) || [];
    const rec = recs.find(r => r.id === recommendationId);
    
    if (rec) {
      rec.dismissed = true;
      rec.dismissedAt = new Date();
    }
  }
  
  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `rec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  
  /**
   * Log a message
   */
  private log(message: string, context?: Record<string, unknown>): void {
    if (this.logger) {
      this.logger(`[Recommendations] ${message}`, context);
    }
  }
}
