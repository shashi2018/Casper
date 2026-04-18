/**
 * Casper Health-Aware Time Management Model - Type Definitions
 * 
 * Comprehensive TypeScript interfaces for the health-aware time management system
 * that optimizes scheduling based on circadian rhythms, energy levels, and health metrics.
 * 
 * @module @casper/ml/models/health-aware-time/types
 */

/**
 * Circadian rhythm phase types
 */
export enum CircadianPhase {
  /** Deep sleep phase (2am-5am) */
  DEEP_SLEEP = 'deep_sleep',
  /** Light sleep phase (5am-7am) */
  LIGHT_SLEEP = 'light_sleep',
  /** Morning rise phase (7am-9am) */
  MORNING_RISE = 'morning_rise',
  /** Peak alertness phase (9am-12pm) */
  PEAK_ALERTNESS = 'peak_alertness',
  /** Post-lunch dip phase (12pm-2pm) */
  POST_LUNCH_DIP = 'post_lunch_dip',
  /** Afternoon recovery phase (2pm-5pm) */
  AFTERNOON_RECOVERY = 'afternoon_recovery',
  /** Evening wind-down phase (5pm-9pm) */
  EVENING_WIND_DOWN = 'evening_wind_down',
  /** Pre-sleep phase (9pm-12am) */
  PRE_SLEEP = 'pre_sleep'
}

/**
 * Energy level classification
 */
export enum EnergyLevel {
  /** Very low energy - rest recommended */
  VERY_LOW = 'very_low',
  /** Low energy - light tasks only */
  LOW = 'low',
  /** Moderate energy - standard tasks */
  MODERATE = 'moderate',
  /** High energy - complex tasks suitable */
  HIGH = 'high',
  /** Peak energy - optimal for demanding work */
  PEAK = 'peak'
}

/**
 * Task complexity levels
 */
export enum TaskComplexity {
  /** Minimal cognitive load */
  MINIMAL = 'minimal',
  /** Low cognitive load */
  LOW = 'low',
  /** Moderate cognitive load */
  MODERATE = 'moderate',
  /** High cognitive load */
  HIGH = 'high',
  /** Very high cognitive load */
  VERY_HIGH = 'very_high'
}

/**
 * Schedule optimization objective
 */
export enum OptimizationObjective {
  /** Maximize productivity */
  MAXIMIZE_PRODUCTIVITY = 'maximize_productivity',
  /** Minimize health impact */
  MINIMIZE_HEALTH_IMPACT = 'minimize_health_impact',
  /** Balance productivity and health */
  BALANCE = 'balance',
  /** Prioritize recovery */
  PRIORITIZE_RECOVERY = 'prioritize_recovery',
  /** Meet deadlines */
  MEET_DEADLINES = 'meet_deadlines'
}

/**
 * Chronotype classification
 */
export enum Chronotype {
  /** Early bird - peak in morning */
  EARLY_BIRD = 'early_bird',
  /** Morning type */
  MORNING = 'morning',
  /** Intermediate type */
  INTERMEDIATE = 'intermediate',
  /** Evening type */
  EVENING = 'evening',
  /** Night owl - peak in evening */
  NIGHT_OWL = 'night_owl'
}

/**
 * Health-aware time slot
 */
export interface HealthAwareTimeSlot {
  /** Unique slot identifier */
  id: string;
  /** Start time */
  startTime: Date;
  /** End time */
  endTime: Date;
  /** Duration in minutes */
  durationMinutes: number;
  /** Predicted energy level */
  predictedEnergy: EnergyLevel;
  /** Energy score (0-100) */
  energyScore: number;
  /** Circadian phase */
  circadianPhase: CircadianPhase;
  /** Focus quality (0-100) */
  focusQuality: number;
  /** Stress impact score (0-100, lower is better) */
  stressImpact: number;
  /** Recommended task types */
  recommendedTaskTypes: TaskType[];
  /** Not recommended task types */
  notRecommendedTaskTypes: TaskType[];
  /** Confidence in prediction (0-1) */
  confidence: number;
}

/**
 * Task type classification
 */
export enum TaskType {
  /** Deep focus work */
  DEEP_WORK = 'deep_work',
  /** Creative work */
  CREATIVE = 'creative',
  /** Analytical work */
  ANALYTICAL = 'analytical',
  /** Meetings */
  MEETINGS = 'meetings',
  /** Administrative tasks */
  ADMINISTRATIVE = 'administrative',
  /** Learning */
  LEARNING = 'learning',
  /** Communication */
  COMMUNICATION = 'communication',
  /** Physical activity */
  PHYSICAL = 'physical',
  /** Rest and recovery */
  REST = 'rest',
  /** Social interaction */
  SOCIAL = 'social'
}

/**
 * Task with health requirements
 */
export interface HealthAwareTask {
  /** Task identifier */
  id: string;
  /** Task title */
  title: string;
  /** Task description */
  description?: string;
  /** Task type */
  taskType: TaskType;
  /** Required complexity level */
  complexity: TaskComplexity;
  /** Estimated duration in minutes */
  estimatedDurationMinutes: number;
  /** Minimum energy level required */
  minEnergyLevel: EnergyLevel;
  /** Deadline (if applicable) */
  deadline?: Date;
  /** Priority (1-10) */
  priority: number;
  /** Cognitive load score (0-100) */
  cognitiveLoad: number;
  /** Can be split into smaller tasks */
  isSplittable: boolean;
  /** Requires uninterrupted focus */
  requiresFocus: boolean;
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Optimized schedule result
 */
export interface OptimizedSchedule {
  /** Schedule identifier */
  id: string;
  /** User identifier */
  userId: string;
  /** Schedule date */
  date: Date;
  /** Optimization objective used */
  objective: OptimizationObjective;
  /** Overall schedule health score (0-100) */
  healthScore: number;
  /** Predicted productivity score (0-100) */
  productivityScore: number;
  /** Predicted stress score (0-100) */
  stressScore: number;
  /** Scheduled time slots */
  timeSlots: ScheduledTimeSlot[];
  /** Unscheduled tasks */
  unscheduledTasks: UnscheduledTask[];
  /** Schedule recommendations */
  recommendations: ScheduleRecommendation[];
  /** Health warnings */
  healthWarnings: HealthWarning[];
  /** Generated at timestamp */
  generatedAt: Date;
  /** Model version */
  modelVersion: string;
}

/**
 * Scheduled time slot with task assignment
 */
export interface ScheduledTimeSlot {
  /** Slot identifier */
  id: string;
  /** Start time */
  startTime: Date;
  /** End time */
  endTime: Date;
  /** Assigned task (if any) */
  task?: HealthAwareTask;
  /** Slot type */
  slotType: 'work' | 'break' | 'meeting' | 'rest' | 'buffer';
  /** Health metrics for this slot */
  healthMetrics: SlotHealthMetrics;
  /** Optimization score (0-100) */
  optimizationScore: number;
}

/**
 * Health metrics for a time slot
 */
export interface SlotHealthMetrics {
  /** Expected energy level (0-100) */
  expectedEnergy: number;
  /** Expected focus level (0-100) */
  expectedFocus: number;
  /** Expected stress contribution (0-100) */
  expectedStress: number;
  /** Recovery potential (0-100) */
  recoveryPotential: number;
  /** Circadian alignment score (0-100) */
  circadianAlignment: number;
}

/**
 * Unscheduled task with reason
 */
export interface UnscheduledTask {
  /** Task that couldn't be scheduled */
  task: HealthAwareTask;
  /** Reason for not scheduling */
  reason: string;
  /** Suggested alternative */
  suggestion?: string;
}

/**
 * Schedule recommendation
 */
export interface ScheduleRecommendation {
  /** Recommendation identifier */
  id: string;
  /** Recommendation type */
  type: 'reschedule' | 'break' | 'task_split' | 'energy_boost' | 'health_alert';
  /** Title */
  title: string;
  /** Description */
  description: string;
  /** Expected impact (0-100) */
  expectedImpact: number;
  /** Affected time slot IDs */
  affectedSlotIds: string[];
  /** Action to take */
  action?: string;
}

/**
 * Health warning
 */
export interface HealthWarning {
  /** Warning identifier */
  id: string;
  /** Severity level */
  severity: 'info' | 'warning' | 'critical';
  /** Warning type */
  type: 'overwork' | 'insufficient_rest' | 'high_stress' | 'circadian_misalignment' | 'energy_depletion';
  /** Warning message */
  message: string;
  /** Recommended action */
  recommendation: string;
  /** Affected time range */
  affectedTimeRange?: {
    start: Date;
    end: Date;
  };
}

/**
 * Circadian rhythm profile for a user
 */
export interface CircadianProfile {
  /** User identifier */
  userId: string;
  /** Chronotype */
  chronotype: Chronotype;
  /** Peak alertness hour (0-23) */
  peakAlertnessHour: number;
  /** Lowest energy hour (0-23) */
  lowestEnergyHour: number;
  /** Optimal sleep time */
  optimalSleepTime: string; // HH:MM
  /** Optimal wake time */
  optimalWakeTime: string; // HH:MM
  /** Circadian rhythm curve (hour -> energy score) */
  rhythmCurve: HourlyEnergyCurve;
  /** Confidence in profile (0-1) */
  confidence: number;
  /** Last updated */
  updatedAt: Date;
  /** Data points used for profile */
  dataPointCount: number;
}

/**
 * Hourly energy curve
 */
export interface HourlyEnergyCurve {
  /** Hour (0-23) -> Energy score (0-100) */
  [hour: number]: number;
}

/**
 * Energy prediction request
 */
export interface EnergyPredictionRequest {
  /** User identifier */
  userId: string;
  /** Prediction start time */
  startTime: Date;
  /** Prediction end time */
  endTime: Date;
  /** Include confidence intervals */
  includeConfidenceIntervals: boolean;
  /** Consider recent health data */
  considerHealthData: boolean;
  /** Consider scheduled activities */
  considerActivities: boolean;
}

/**
 * Energy prediction result
 */
export interface EnergyPredictionResult {
  /** User identifier */
  userId: string;
  /** Prediction period */
  period: {
    start: Date;
    end: Date;
  };
  /** Hourly energy predictions */
  hourlyPredictions: HourlyEnergyPrediction[];
  /** Overall energy trend */
  trend: 'increasing' | 'stable' | 'decreasing';
  /** Average predicted energy */
  averageEnergy: number;
  /** Peak energy time */
  peakEnergyTime: Date;
  /** Lowest energy time */
  lowestEnergyTime: Date;
  /** Confidence intervals (if requested) */
  confidenceIntervals?: EnergyConfidenceInterval[];
  /** Generated at */
  generatedAt: Date;
  /** Model version */
  modelVersion: string;
}

/**
 * Hourly energy prediction
 */
export interface HourlyEnergyPrediction {
  /** Hour timestamp */
  hour: Date;
  /** Predicted energy score (0-100) */
  energyScore: number;
  /** Energy level classification */
  energyLevel: EnergyLevel;
  /** Circadian phase */
  circadianPhase: CircadianPhase;
  /** Contributing factors */
  factors: EnergyFactor[];
}

/**
 * Energy contributing factor
 */
export interface EnergyFactor {
  /** Factor name */
  name: string;
  /** Factor type */
  type: 'sleep' | 'nutrition' | 'activity' | 'stress' | 'circadian' | 'environment';
  /** Impact score (-100 to 100) */
  impact: number;
  /** Description */
  description: string;
}

/**
 * Energy confidence interval
 */
export interface EnergyConfidenceInterval {
  /** Hour timestamp */
  hour: Date;
  /** Lower bound (5th percentile) */
  lowerBound: number;
  /** Predicted value (50th percentile) */
  predicted: number;
  /** Upper bound (95th percentile) */
  upperBound: number;
}

/**
 * Schedule optimization request
 */
export interface ScheduleOptimizationRequest {
  /** User identifier */
  userId: string;
  /** Tasks to schedule */
  tasks: HealthAwareTask[];
  /** Existing schedule (fixed events) */
  fixedEvents: FixedScheduleEvent[];
  /** Optimization objective */
  objective: OptimizationObjective;
  /** Schedule date */
  date: Date;
  /** Work day start time */
  workDayStart: string; // HH:MM
  /** Work day end time */
  workDayEnd: string; // HH:MM
  /** Maximum continuous work minutes */
  maxContinuousWorkMinutes: number;
  /** Minimum break minutes */
  minBreakMinutes: number;
  /** Include buffer time between tasks */
  includeBufferTime: boolean;
}

/**
 * Fixed schedule event
 */
export interface FixedScheduleEvent {
  /** Event identifier */
  id: string;
  /** Event title */
  title: string;
  /** Start time */
  startTime: Date;
  /** End time */
  endTime: Date;
  /** Event type */
  type: 'meeting' | 'appointment' | 'commitment' | 'other';
  /** Is immovable */
  isImmovable: boolean;
}

/**
 * Health metrics input for predictions
 */
export interface HealthMetricsInput {
  /** Sleep quality (0-100) */
  sleepQuality?: number;
  /** Sleep duration (hours) */
  sleepDuration?: number;
  /** Resting heart rate */
  restingHeartRate?: number;
  /** Heart rate variability */
  hrv?: number;
  /** Stress level (0-100) */
  stressLevel?: number;
  /** Energy level (0-100) */
  currentEnergy?: number;
  /** Activity level (steps) */
  activityLevel?: number;
  /** Nutrition score (0-100) */
  nutritionScore?: number;
  /** Mood score (0-100) */
  moodScore?: number;
  /** Recent illness indicator */
  recentIllness?: boolean;
  /** Caffeine intake (mg) */
  caffeineIntake?: number;
  /** Hydration level (0-100) */
  hydrationLevel?: number;
}

/**
 * Model configuration
 */
export interface HealthAwareTimeModelConfig {
  /** Circadian rhythm configuration */
  circadian: {
    /** Enable circadian optimization */
    enabled: boolean;
    /** Default chronotype if unknown */
    defaultChronotype: Chronotype;
    /** Hours of data needed for profile */
    minDataHours: number;
    /** Profile update interval (ms) */
    profileUpdateIntervalMs: number;
  };
  /** Energy prediction configuration */
  energyPrediction: {
    /** Enable energy prediction */
    enabled: boolean;
    /** Prediction horizon (hours) */
    predictionHorizonHours: number;
    /** Minimum confidence threshold */
    minConfidenceThreshold: number;
    /** Decay factor for historical data */
    historicalDataDecay: number;
  };
  /** Schedule optimization configuration */
  scheduleOptimization: {
    /** Enable schedule optimization */
    enabled: boolean;
    /** Maximum iterations */
    maxIterations: number;
    /** Convergence threshold */
    convergenceThreshold: number;
    /** Default optimization objective */
    defaultObjective: OptimizationObjective;
  };
  /** Health thresholds */
  healthThresholds: {
    /** Minimum sleep quality for optimal scheduling */
    minSleepQuality: number;
    /** Maximum stress level threshold */
    maxStressLevel: number;
    /** Minimum energy level for high-complexity tasks */
    minEnergyForComplexTasks: number;
    /** Maximum continuous work hours */
    maxContinuousWorkHours: number;
    /** Minimum daily rest hours */
    minRestHours: number;
  };
}

/**
 * Default health-aware time model configuration
 */
export const DEFAULT_HEALTH_AWARE_TIME_CONFIG: HealthAwareTimeModelConfig = {
  circadian: {
    enabled: true,
    defaultChronotype: Chronotype.INTERMEDIATE,
    minDataHours: 168, // 1 week
    profileUpdateIntervalMs: 24 * 60 * 60 * 1000 // 24 hours
  },
  energyPrediction: {
    enabled: true,
    predictionHorizonHours: 24,
    minConfidenceThreshold: 0.6,
    historicalDataDecay: 0.95
  },
  scheduleOptimization: {
    enabled: true,
    maxIterations: 1000,
    convergenceThreshold: 0.01,
    defaultObjective: OptimizationObjective.BALANCE
  },
  healthThresholds: {
    minSleepQuality: 60,
    maxStressLevel: 70,
    minEnergyForComplexTasks: 60,
    maxContinuousWorkHours: 4,
    minRestHours: 8
  }
};
