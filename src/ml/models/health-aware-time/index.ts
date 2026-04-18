/**
 * Casper Health-Aware Time Management Model
 *
 * Main entry point for the health-aware time management system.
 * Re-exports all modules for convenient imports.
 *
 * @module @casper/ml/models/health-aware-time
 *
 * @example
 * ```typescript
 * import {
 *   HealthAwareTimeService,
 *   createHealthAwareTimeService,
 *   Chronotype,
 *   EnergyLevel,
 *   OptimizationObjective
 * } from '@casper/ml/models/health-aware-time';
 *
 * const service = createHealthAwareTimeService();
 *
 * // Build user's circadian profile
 * const profile = service.buildCircadianProfile('user-123', healthData);
 *
 * // Predict energy levels
 * const prediction = service.predictEnergy('user-123', {
 *   userId: 'user-123',
 *   startTime: new Date(),
 *   endTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
 *   includeConfidenceIntervals: true,
 *   considerHealthData: true,
 *   considerActivities: true
 * }, healthMetrics);
 *
 * // Optimize schedule
 * const schedule = service.optimizeSchedule('user-123', {
 *   userId: 'user-123',
 *   tasks: tasks,
 *   fixedEvents: meetings,
 *   objective: OptimizationObjective.BALANCE,
 *   date: new Date(),
 *   workDayStart: '09:00',
 *   workDayEnd: '17:00',
 *   maxContinuousWorkMinutes: 120,
 *   minBreakMinutes: 15,
 *   includeBufferTime: true
 * });
 * ```
 */

// Types
export {
  CircadianPhase,
  EnergyLevel,
  TaskComplexity,
  OptimizationObjective,
  Chronotype,
  TaskType,
  HealthAwareTimeSlot,
  HealthAwareTask,
  OptimizedSchedule,
  ScheduledTimeSlot,
  SlotHealthMetrics,
  UnscheduledTask,
  ScheduleRecommendation,
  HealthWarning,
  CircadianProfile,
  HourlyEnergyCurve,
  EnergyPredictionRequest,
  EnergyPredictionResult,
  HourlyEnergyPrediction,
  EnergyFactor,
  EnergyConfidenceInterval,
  ScheduleOptimizationRequest,
  FixedScheduleEvent,
  HealthMetricsInput,
  HealthAwareTimeModelConfig,
  DEFAULT_HEALTH_AWARE_TIME_CONFIG
} from './types';

// Configuration
export {
  buildHealthAwareTimeModelConfig,
  validateHealthAwareTimeModelConfig,
  createProductivityPreset as createHealthAwareProductivityPreset,
  createHealthPreset as createHealthAwareHealthPreset,
  createBalancedPreset as createHealthAwareBalancedPreset
} from './config';

// Circadian Optimizer
export {
  CircadianOptimizer,
  createCircadianOptimizer
} from './circadian-optimizer';

// Energy Predictor
export {
  EnergyPredictor,
  createEnergyPredictor
} from './energy-predictor';

// Schedule Optimizer
export {
  ScheduleOptimizer,
  createScheduleOptimizer
} from './schedule-optimizer';

// Main Service
export {
  HealthAwareTimeService,
  createHealthAwareTimeService
} from './service';
