/**
 * Casper Health Module - Unit Tests
 * 
 * Comprehensive test suite for the health module.
 */

import {
  ActivityDataPoint,
  ActivitySource,
  ActivityDataType,
  ExerciseSession,
  SleepSession,
  ExerciseType,
  SleepStage,
  HealthMetricType,
  AlertSeverity,
  HealthAlertType,
  DietaryRestriction,
  ActivityLevel,
  HealthGoal,
  UserHealthProfile,
  FitnessLevel,
  UnitsPreference
} from '../../src/health/types';
import { ActivityDataNormalizer } from '../../src/health/activity/processors/normalizer';
import { MealType, FoodSource } from '../../src/health/nutrition/types';
import { NutritionService } from '../../src/health/nutrition/service';
import { MetricsTrackingService } from '../../src/health/metrics/tracking/service';
import { RecommendationsEngine } from '../../src/health/recommendations/engine';

describe('Health Module', () => {
  describe('ActivityDataNormalizer', () => {
    let normalizer: ActivityDataNormalizer;

    beforeEach(() => {
      normalizer = new ActivityDataNormalizer();
    });

    afterEach(() => {
      normalizer.clearCache();
    });

    it('should normalize valid data points', () => {
      const dataPoints: ActivityDataPoint[] = [
        {
          id: '1',
          userId: 'user1',
          dataType: ActivityDataType.STEPS,
          value: 5000,
          unit: 'count',
          source: ActivitySource.FITBIT,
          timestamp: new Date(),
          synced: false,
          createdAt: new Date()
        }
      ];

      const result = normalizer.normalize(dataPoints, [], []);
      
      expect(result.dataPoints).toHaveLength(1);
      expect(result.stats.normalized).toBe(1);
      expect(result.stats.rejected).toBe(0);
    });

    it('should reject invalid heart rate values', () => {
      const dataPoints: ActivityDataPoint[] = [
        {
          id: '1',
          userId: 'user1',
          dataType: ActivityDataType.HEART_RATE,
          value: 300, // Invalid - too high
          unit: 'bpm',
          source: ActivitySource.FITBIT,
          timestamp: new Date(),
          synced: false,
          createdAt: new Date()
        }
      ];

      const result = normalizer.normalize(dataPoints, [], []);
      
      expect(result.dataPoints).toHaveLength(0);
      expect(result.stats.rejected).toBe(1);
      expect(result.rejected[0].reason).toContain('outside valid range');
    });

    it('should deduplicate data points', () => {
      const timestamp = new Date();
      const dataPoints: ActivityDataPoint[] = [
        {
          id: '1',
          userId: 'user1',
          dataType: ActivityDataType.STEPS,
          value: 5000,
          unit: 'count',
          source: ActivitySource.FITBIT,
          timestamp,
          synced: false,
          createdAt: new Date()
        },
        {
          id: '2',
          userId: 'user1',
          dataType: ActivityDataType.STEPS,
          value: 5000,
          unit: 'count',
          source: ActivitySource.FITBIT,
          timestamp,
          synced: false,
          createdAt: new Date()
        }
      ];

      const result = normalizer.normalize(dataPoints, [], []);
      
      expect(result.dataPoints).toHaveLength(1);
      expect(result.stats.duplicates).toBe(1);
    });

    it('should normalize exercise sessions', () => {
      const sessions: ExerciseSession[] = [
        {
          id: '1',
          userId: 'user1',
          exerciseType: ExerciseType.RUNNING,
          durationSeconds: 1800,
          caloriesBurned: 200,
          distanceMeters: 5000,
          source: ActivitySource.FITBIT,
          startTime: new Date(),
          endTime: new Date(),
          createdAt: new Date()
        }
      ];

      const result = normalizer.normalize([], sessions, []);
      
      expect(result.exerciseSessions).toHaveLength(1);
      expect(result.exerciseSessions[0].durationSeconds).toBe(1800);
    });

    it('should normalize sleep sessions', () => {
      const sessions: SleepSession[] = [
        {
          id: '1',
          userId: 'user1',
          startTime: new Date(),
          endTime: new Date(),
          totalSleepSeconds: 25200, // 7 hours
          awakeSeconds: 1800,
          lightSleepSeconds: 14400,
          deepSleepSeconds: 7200,
          remSleepSeconds: 3600,
          efficiency: 93,
          source: ActivitySource.FITBIT,
          createdAt: new Date()
        }
      ];

      const result = normalizer.normalize([], [], sessions);
      
      expect(result.sleepSessions).toHaveLength(1);
      expect(result.sleepSessions[0].efficiency).toBe(93);
    });
  });

  describe('NutritionService', () => {
    let service: NutritionService;

    beforeEach(() => {
      service = new NutritionService();
    });

    it('should log a meal successfully', async () => {
      const meal = await service.logMeal('user1', MealType.LUNCH, [
        { foodId: 'food_001', quantity: 150, unit: 'g' }
      ]);

      expect(meal).toBeDefined();
      expect(meal.userId).toBe('user1');
      expect(meal.mealType).toBe(MealType.LUNCH);
      expect(meal.items).toHaveLength(1);
    });

    it('should throw error for invalid food ID', async () => {
      await expect(
        service.logMeal('user1', MealType.LUNCH, [
          { foodId: 'invalid', quantity: 100, unit: 'g' }
        ])
      ).rejects.toThrow('Food item not found');
    });

    it('should get daily summary', () => {
      const today = new Date();
      const summary = service.getDailySummary('user1', today);

      expect(summary).toBeDefined();
      expect(summary.userId).toBe('user1');
      expect(summary.date.toDateString()).toBe(today.toDateString());
      expect(summary.targets).toBeDefined();
    });

    it('should log water intake', async () => {
      const log = await service.logWaterIntake('user1', 500);

      expect(log).toBeDefined();
      expect(log.userId).toBe('user1');
      expect(log.amountMl).toBe(500);
    });

    it('should search food', () => {
      const results = service.searchFood('Chicken');

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].name).toContain('Chicken');
    });

    it('should get recipe recommendations', () => {
      const recommendations = service.getRecipeRecommendations(
        'user1',
        [DietaryRestriction.GLUTEN_FREE]
      );

      expect(recommendations).toBeDefined();
      expect(Array.isArray(recommendations)).toBe(true);
    });
  });

  describe('MetricsTrackingService', () => {
    let service: MetricsTrackingService;

    beforeEach(() => {
      service = new MetricsTrackingService();
    });

    it('should log a health metric', async () => {
      const metric = await service.logMetric(
        'user1',
        HealthMetricType.HEART_RATE,
        72,
        'bpm'
      );

      expect(metric).toBeDefined();
      expect(metric.userId).toBe('user1');
      expect(metric.metricType).toBe(HealthMetricType.HEART_RATE);
      expect(metric.value).toBe(72);
    });

    it('should get metric history', async () => {
      const startDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
      
      await service.logMetric('user1', HealthMetricType.HEART_RATE, 72, 'bpm');
      await service.logMetric('user1', HealthMetricType.HEART_RATE, 75, 'bpm');

      const history = service.getMetricHistory(
        'user1',
        HealthMetricType.HEART_RATE,
        startDate,
        new Date()
      );

      expect(history).toHaveLength(2);
    });

    it('should get latest metric', async () => {
      await service.logMetric('user1', HealthMetricType.HEART_RATE, 72, 'bpm');
      await service.logMetric('user1', HealthMetricType.HEART_RATE, 75, 'bpm');

      const latest = service.getLatestMetric('user1', HealthMetricType.HEART_RATE);

      expect(latest).toBeDefined();
      expect(latest?.value).toBe(75);
    });

    it('should generate alerts for out-of-range values', async () => {
      await service.logMetric('user1', HealthMetricType.HEART_RATE, 150, 'bpm');

      const alerts = service.getAlerts('user1');

      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts[0].type).toBe(HealthAlertType.ABOVE_RANGE);
    });

    it('should acknowledge alert', async () => {
      await service.logMetric('user1', HealthMetricType.HEART_RATE, 150, 'bpm');
      const alerts = service.getAlerts('user1');

      service.acknowledgeAlert('user1', alerts[0].id);
      const updatedAlerts = service.getAlerts('user1');

      expect(updatedAlerts[0].acknowledged).toBe(true);
    });

    it('should resolve alert', async () => {
      await service.logMetric('user1', HealthMetricType.HEART_RATE, 150, 'bpm');
      const alerts = service.getAlerts('user1');

      service.resolveAlert('user1', alerts[0].id);
      const activeAlerts = service.getAlerts('user1');

      expect(activeAlerts).toHaveLength(0);
    });
  });

  describe('RecommendationsEngine', () => {
    let engine: RecommendationsEngine;

    beforeEach(() => {
      engine = new RecommendationsEngine();
    });

    it('should generate recommendations for sedentary user', () => {
      const profile: UserHealthProfile = {
        userId: 'user1',
        activityLevel: ActivityLevel.SEDENTARY,
        healthGoals: [HealthGoal.GENERAL_FITNESS],
        dietaryRestrictions: [],
        fitnessLevel: FitnessLevel.BEGINNER,
        unitsPreference: {
          distance: 'metric',
          weight: 'metric',
          temperature: 'celsius'
        },
        connectedSources: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const recommendations = engine.generateRecommendations(profile);

      expect(recommendations.length).toBeGreaterThan(0);
    });

    it('should generate recommendations for poor sleep', () => {
      const profile: UserHealthProfile = {
        userId: 'user1',
        activityLevel: ActivityLevel.MODERATELY_ACTIVE,
        healthGoals: [HealthGoal.IMPROVE_SLEEP],
        dietaryRestrictions: [],
        fitnessLevel: FitnessLevel.INTERMEDIATE,
        unitsPreference: {
          distance: 'metric',
          weight: 'metric',
          temperature: 'celsius'
        },
        connectedSources: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const sleepSummary = {
        avgSleepSeconds: 18000, // 5 hours
        avgEfficiency: 70,
        avgDeepSleepPercent: 10,
        avgRemSleepPercent: 15,
        sessionCount: 1,
        consistencyScore: 50
      };

      const recommendations = engine.generateRecommendations(profile, undefined, sleepSummary);

      expect(recommendations.length).toBeGreaterThan(0);
    });

    it('should accept recommendation', () => {
      const profile: UserHealthProfile = {
        userId: 'user1',
        activityLevel: ActivityLevel.SEDENTARY,
        healthGoals: [],
        dietaryRestrictions: [],
        fitnessLevel: FitnessLevel.BEGINNER,
        unitsPreference: {
          distance: 'metric',
          weight: 'metric',
          temperature: 'celsius'
        },
        connectedSources: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const recommendations = engine.generateRecommendations(profile);
      
      if (recommendations.length > 0) {
        engine.acceptRecommendation('user1', recommendations[0].id);
        const recs = engine.getRecommendations('user1');
        expect(recs[0].accepted).toBe(true);
      }
    });

    it('should dismiss recommendation', () => {
      const profile: UserHealthProfile = {
        userId: 'user1',
        activityLevel: ActivityLevel.SEDENTARY,
        healthGoals: [],
        dietaryRestrictions: [],
        fitnessLevel: FitnessLevel.BEGINNER,
        unitsPreference: {
          distance: 'metric',
          weight: 'metric',
          temperature: 'celsius'
        },
        connectedSources: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const recommendations = engine.generateRecommendations(profile);
      
      if (recommendations.length > 0) {
        engine.dismissRecommendation('user1', recommendations[0].id);
        const recs = engine.getRecommendations('user1');
        expect(recs.find(r => r.id === recommendations[0].id)).toBeUndefined();
      }
    });
  });
});
