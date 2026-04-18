/**
 * Casper Health Module - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for the health and activity
 * tracking system including activity data, nutrition, metrics, goals,
 * and personalized recommendations.
 * 
 * @module @casper/health/types
 */

/**
 * Health data classification levels
 */
export enum HealthDataClassification {
  /** Non-sensitive health data */
  PUBLIC = 'public',
  /** General health metrics */
  GENERAL = 'general',
  /** Sensitive biometric data */
  SENSITIVE = 'sensitive',
  /** Protected health information (PHI) */
  PHI = 'phi'
}

/**
 * Activity source providers
 */
export enum ActivitySource {
  /** Apple HealthKit */
  APPLE_HEALTH = 'apple_health',
  /** Google Fit */
  GOOGLE_FIT = 'google_fit',
  /** Fitbit */
  FITBIT = 'fitbit',
  /** Garmin Connect */
  GARMIN = 'garmin',
  /** Samsung Health */
  SAMSUNG_HEALTH = 'samsung_health',
  /** Oura Ring */
  OURA = 'oura',
  /** Whoop */
  WHOOP = 'whoop',
  /** Manual entry */
  MANUAL = 'manual',
  /** Custom API */
  CUSTOM = 'custom'
}

/**
 * Activity data types
 */
export enum ActivityDataType {
  /** Step count */
  STEPS = 'steps',
  /** Distance traveled */
  DISTANCE = 'distance',
  /** Calories burned */
  CALORIES_BURNED = 'calories_burned',
  /** Active minutes */
  ACTIVE_MINUTES = 'active_minutes',
  /** Exercise sessions */
  EXERCISE = 'exercise',
  /** Workout data */
  WORKOUT = 'workout',
  /** Sleep data */
  SLEEP = 'sleep',
  /** Heart rate */
  HEART_RATE = 'heart_rate',
  /** Heart rate variability */
  HRV = 'hrv',
  /** Blood oxygen */
  BLOOD_OXYGEN = 'blood_oxygen',
  /** Body temperature */
  BODY_TEMPERATURE = 'body_temperature',
  /** Respiratory rate */
  RESPIRATORY_RATE = 'respiratory_rate',
  /** Blood pressure */
  BLOOD_PRESSURE = 'blood_pressure',
  /** Blood glucose */
  BLOOD_GLUCOSE = 'blood_glucose',
  /** Weight */
  WEIGHT = 'weight',
  /** Body mass index */
  BMI = 'bmi',
  /** Body fat percentage */
  BODY_FAT = 'body_fat',
  /** Water intake */
  WATER_INTAKE = 'water_intake',
  /** Mindfulness/meditation */
  MINDFULNESS = 'mindfulness',
  /** Stand hours */
  STAND_HOURS = 'stand_hours'
}

/**
 * Exercise types
 */
export enum ExerciseType {
  /** Running */
  RUNNING = 'running',
  /** Walking */
  WALKING = 'walking',
  /** Cycling */
  CYCLING = 'cycling',
  /** Swimming */
  SWIMMING = 'swimming',
  /** Strength training */
  STRENGTH_TRAINING = 'strength_training',
  /** Yoga */
  YOGA = 'yoga',
  /** HIIT */
  HIIT = 'hiit',
  /** Pilates */
  PILATES = 'pilates',
  /** Dancing */
  DANCING = 'dancing',
  /** Hiking */
  HIKING = 'hiking',
  /** Rowing */
  ROWING = 'rowing',
  /** Elliptical */
  ELLIPTICAL = 'elliptical',
  /** Stair climbing */
  STAIR_CLIMBING = 'stair_climbing',
  /** Boxing */
  BOXING = 'boxing',
  /** Martial arts */
  MARTIAL_ARTS = 'martial_arts',
  /** Tennis */
  TENNIS = 'tennis',
  /** Basketball */
  BASKETBALL = 'basketball',
  /** Soccer */
  SOCCER = 'soccer',
  /** Golf */
  GOLF = 'golf',
  /** Other */
  OTHER = 'other'
}

/**
 * Sleep stages
 */
export enum SleepStage {
  /** Awake */
  AWAKE = 'awake',
  /** Light sleep */
  LIGHT = 'light',
  /** Deep sleep */
  DEEP = 'deep',
  /** REM sleep */
  REM = 'rem',
  /** Unknown/unclassified */
  UNKNOWN = 'unknown'
}

/**
 * Heart rate zones
 */
export enum HeartRateZone {
  /** Resting zone */
  RESTING = 'resting',
  /** Fat burn zone (50-69% max HR) */
  FAT_BURN = 'fat_burn',
  /** Cardio zone (70-84% max HR) */
  CARDIO = 'cardio',
  /** Peak zone (85-100% max HR) */
  PEAK = 'peak'
}

/**
 * Activity data point
 */
export interface ActivityDataPoint {
  /** Unique data point ID */
  id: string;
  /** User ID */
  userId: string;
  /** Data type */
  dataType: ActivityDataType;
  /** Value */
  value: number;
  /** Unit of measurement */
  unit: string;
  /** Source provider */
  source: ActivitySource;
  /** Timestamp of the data point */
  timestamp: Date;
  /** End timestamp (for duration-based activities) */
  endTimestamp?: Date;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
  /** Data quality score (0-1) */
  quality?: number;
  /** Whether data has been synced to Bigtable */
  synced: boolean;
  /** Created at timestamp */
  createdAt: Date;
}

/**
 * Exercise session data
 */
export interface ExerciseSession {
  /** Session ID */
  id: string;
  /** User ID */
  userId: string;
  /** Exercise type */
  exerciseType: ExerciseType;
  /** Duration in seconds */
  durationSeconds: number;
  /** Calories burned */
  caloriesBurned?: number;
  /** Distance in meters */
  distanceMeters?: number;
  /** Average heart rate */
  avgHeartRate?: number;
  /** Max heart rate */
  maxHeartRate?: number;
  /** Heart rate zones data */
  heartRateZones?: HeartRateZoneData[];
  /** Source provider */
  source: ActivitySource;
  /** Start timestamp */
  startTime: Date;
  /** End timestamp */
  endTime: Date;
  /** GPS route data (if available) */
  route?: RouteData;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
  /** Created at timestamp */
  createdAt: Date;
}

/**
 * Heart rate zone data
 */
export interface HeartRateZoneData {
  /** Zone name */
  zone: HeartRateZone;
  /** Minimum heart rate */
  minBpm: number;
  /** Maximum heart rate */
  maxBpm: number;
  /** Time spent in zone (seconds) */
  durationSeconds: number;
  /** Percentage of total time */
  percentage: number;
}

/**
 * Sleep session data
 */
export interface SleepSession {
  /** Session ID */
  id: string;
  /** User ID */
  userId: string;
  /** Sleep start time */
  startTime: Date;
  /** Sleep end time */
  endTime: Date;
  /** Total sleep duration (seconds) */
  totalSleepSeconds: number;
  /** Time awake (seconds) */
  awakeSeconds: number;
  /** Light sleep duration (seconds) */
  lightSleepSeconds: number;
  /** Deep sleep duration (seconds) */
  deepSleepSeconds: number;
  /** REM sleep duration (seconds) */
  remSleepSeconds: number;
  /** Sleep efficiency (0-100) */
  efficiency?: number;
  /** Sleep score (if available) */
  score?: number;
  /** Sleep stages timeline */
  stages?: SleepStageData[];
  /** Source provider */
  source: ActivitySource;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
  /** Created at timestamp */
  createdAt: Date;
}

/**
 * Sleep stage data point
 */
export interface SleepStageData {
  /** Stage */
  stage: SleepStage;
  /** Start timestamp */
  startTime: Date;
  /** End timestamp */
  endTime: Date;
  /** Duration (seconds) */
  durationSeconds: number;
}

/**
 * Route data for GPS-tracked activities
 */
export interface RouteData {
  /** Route points */
  points: RoutePoint[];
  /** Total distance (meters) */
  totalDistance: number;
  /** Total elevation gain (meters) */
  elevationGain: number;
  /** Average speed (m/s) */
  avgSpeed: number;
  /** Max speed (m/s) */
  maxSpeed: number;
}

/**
 * GPS route point
 */
export interface RoutePoint {
  /** Latitude */
  latitude: number;
  /** Longitude */
  longitude: number;
  /** Altitude (meters) */
  altitude?: number;
  /** Timestamp */
  timestamp: Date;
  /** Speed (m/s) */
  speed?: number;
  /** Heart rate */
  heartRate?: number;
}

/**
 * Activity summary for a time period
 */
export interface ActivitySummary {
  /** User ID */
  userId: string;
  /** Period start */
  startDate: Date;
  /** Period end */
  endDate: Date;
  /** Total steps */
  totalSteps: number;
  /** Total distance (meters) */
  totalDistance: number;
  /** Total calories burned */
  totalCaloriesBurned: number;
  /** Total active minutes */
  totalActiveMinutes: number;
  /** Total exercise sessions */
  exerciseSessionCount: number;
  /** Total exercise duration (seconds) */
  totalExerciseSeconds: number;
  /** Average daily steps */
  avgDailySteps: number;
  /** Average heart rate */
  avgHeartRate?: number;
  /** Resting heart rate */
  restingHeartRate?: number;
  /** Sleep summary */
  sleepSummary?: SleepSummary;
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Sleep summary for a time period
 */
export interface SleepSummary {
  /** Average sleep duration (seconds) */
  avgSleepSeconds: number;
  /** Average sleep efficiency */
  avgEfficiency: number;
  /** Average deep sleep percentage */
  avgDeepSleepPercent: number;
  /** Average REM sleep percentage */
  avgRemSleepPercent: number;
  /** Total sleep sessions */
  sessionCount: number;
  /** Sleep consistency score (0-100) */
  consistencyScore: number;
}

/**
 * Activity sync status
 */
export interface ActivitySyncStatus {
  /** User ID */
  userId: string;
  /** Source provider */
  source: ActivitySource;
  /** Connection status */
  status: ConnectionStatus;
  /** Last sync timestamp */
  lastSyncAt?: Date;
  /** Next sync scheduled */
  nextSyncAt?: Date;
  /** Last successful sync */
  lastSuccessfulSyncAt?: Date;
  /** Error message */
  errorMessage?: string;
  /** Error code */
  errorCode?: string;
  /** Consecutive failure count */
  failureCount: number;
  /** Data types being synced */
  dataTypes: ActivityDataType[];
  /** OAuth tokens (encrypted) */
  tokens?: string;
  /** Token expiry */
  tokenExpiry?: Date;
  /** Scopes granted */
  scopes?: string[];
  /** Webhook URL for real-time updates */
  webhookUrl?: string;
  /** Webhook subscription ID */
  webhookSubscriptionId?: string;
  /** Updated at timestamp */
  updatedAt: Date;
}

/**
 * Connection status
 */
export enum ConnectionStatus {
  /** Connected and syncing */
  CONNECTED = 'connected',
  /** Disconnected */
  DISCONNECTED = 'disconnected',
  /** Syncing in progress */
  SYNCING = 'syncing',
  /** Error state */
  ERROR = 'error',
  /** Authentication required */
  AUTH_REQUIRED = 'auth_required',
  /** Token expired */
  TOKEN_EXPIRED = 'token_expired'
}

/**
 * Activity goal
 */
export interface ActivityGoal {
  /** Goal ID */
  id: string;
  /** User ID */
  userId: string;
  /** Goal type */
  type: ActivityDataType;
  /** Target value */
  targetValue: number;
  /** Unit */
  unit: string;
  /** Period (daily, weekly, monthly) */
  period: GoalPeriod;
  /** Start date */
  startDate: Date;
  /** End date (optional for ongoing goals) */
  endDate?: Date;
  /** Current progress */
  currentValue: number;
  /** Progress percentage (0-100) */
  progressPercent: number;
  /** Whether goal is completed */
  completed: boolean;
  /** Completion date */
  completedAt?: Date;
  /** Whether goal is active */
  isActive: boolean;
  /** Created at timestamp */
  createdAt: Date;
  /** Updated at timestamp */
  updatedAt: Date;
}

/**
 * Goal period
 */
export enum GoalPeriod {
  /** Daily goal */
  DAILY = 'daily',
  /** Weekly goal */
  WEEKLY = 'weekly',
  /** Monthly goal */
  MONTHLY = 'monthly',
  /** One-time goal */
  ONE_TIME = 'one_time'
}

/**
 * Health metric data point
 */
export interface HealthMetricDataPoint {
  /** Data point ID */
  id: string;
  /** User ID */
  userId: string;
  /** Metric type */
  metricType: HealthMetricType;
  /** Value */
  value: number;
  /** Secondary value (e.g., diastolic for BP) */
  secondaryValue?: number;
  /** Unit */
  unit: string;
  /** Source */
  source: ActivitySource | 'manual';
  /** Timestamp */
  timestamp: Date;
  /** Notes */
  notes?: string;
  /** Metadata */
  metadata?: Record<string, unknown>;
  /** Created at */
  createdAt: Date;
}

/**
 * Health metric types
 */
export enum HealthMetricType {
  /** Heart rate */
  HEART_RATE = 'heart_rate',
  /** Resting heart rate */
  RESTING_HEART_RATE = 'resting_heart_rate',
  /** Heart rate variability */
  HRV = 'hrv',
  /** Blood pressure systolic */
  BP_SYSTOLIC = 'bp_systolic',
  /** Blood pressure diastolic */
  BP_DIASTOLIC = 'bp_diastolic',
  /** Blood oxygen */
  BLOOD_OXYGEN = 'blood_oxygen',
  /** Body temperature */
  BODY_TEMPERATURE = 'body_temperature',
  /** Respiratory rate */
  RESPIRATORY_RATE = 'respiratory_rate',
  /** Blood glucose */
  BLOOD_GLUCOSE = 'blood_glucose',
  /** Weight */
  WEIGHT = 'weight',
  /** BMI */
  BMI = 'bmi',
  /** Body fat percentage */
  BODY_FAT = 'body_fat',
  /** Muscle mass */
  MUSCLE_MASS = 'muscle_mass',
  /** Bone mass */
  BONE_MASS = 'bone_mass',
  /** Water percentage */
  WATER_PERCENTAGE = 'water_percentage',
  /** Visceral fat */
  VISCERAL_FAT = 'visceral_fat',
  /** Cholesterol total */
  CHOLESTEROL_TOTAL = 'cholesterol_total',
  /** HDL cholesterol */
  CHOLESTEROL_HDL = 'cholesterol_hdl',
  /** LDL cholesterol */
  CHOLESTEROL_LDL = 'cholesterol_ldl',
  /** Triglycerides */
  TRIGLYCERIDES = 'triglycerides',
  /** HbA1c */
  HBA1C = 'hba1c'
}

/**
 * Health alert
 */
export interface HealthAlert {
  /** Alert ID */
  id: string;
  /** User ID */
  userId: string;
  /** Alert type */
  type: HealthAlertType;
  /** Severity */
  severity: AlertSeverity;
  /** Metric type */
  metricType: HealthMetricType;
  /** Alert message */
  message: string;
  /** Detailed description */
  description?: string;
  /** Current value that triggered alert */
  currentValue: number;
  /** Normal range min */
  normalRangeMin?: number;
  /** Normal range max */
  normalRangeMax?: number;
  /** Whether alert has been acknowledged */
  acknowledged: boolean;
  /** Acknowledged at */
  acknowledgedAt?: Date;
  /** Whether alert has been resolved */
  resolved: boolean;
  /** Resolved at */
  resolvedAt?: Date;
  /** Created at */
  createdAt: Date;
}

/**
 * Health alert types
 */
export enum HealthAlertType {
  /** Value above normal range */
  ABOVE_RANGE = 'above_range',
  /** Value below normal range */
  BELOW_RANGE = 'below_range',
  /** Sudden change detected */
  SUDDEN_CHANGE = 'sudden_change',
  /** Trend anomaly */
  TREND_ANOMALY = 'trend_anomaly',
  /** Missing data */
  MISSING_DATA = 'missing_data',
  /** Goal milestone */
  GOAL_MILESTONE = 'goal_milestone',
  /** Achievement unlocked */
  ACHIEVEMENT = 'achievement',
  /** Recommendation available */
  RECOMMENDATION = 'recommendation'
}

/**
 * Alert severity levels
 */
export enum AlertSeverity {
  /** Informational */
  INFO = 'info',
  /** Warning */
  WARNING = 'warning',
  /** Critical */
  CRITICAL = 'critical',
  /** Emergency */
  EMERGENCY = 'emergency'
}

/**
 * Normal ranges for health metrics
 */
export interface NormalRange {
  /** Metric type */
  metricType: HealthMetricType;
  /** Unit */
  unit: string;
  /** Minimum normal value */
  min: number;
  /** Maximum normal value */
  max: number;
  /** Optimal value (if applicable) */
  optimal?: number;
  /** Age-specific ranges */
  ageRanges?: AgeSpecificRange[];
  /** Gender-specific ranges */
  genderRanges?: GenderSpecificRange[];
}

/**
 * Age-specific normal range
 */
export interface AgeSpecificRange {
  /** Min age */
  minAge: number;
  /** Max age */
  maxAge: number;
  /** Min value */
  min: number;
  /** Max value */
  max: number;
}

/**
 * Gender-specific normal range
 */
export interface GenderSpecificRange {
  /** Gender */
  gender: 'male' | 'female' | 'other';
  /** Min value */
  min: number;
  /** Max value */
  max: number;
}

/**
 * Health trend data
 */
export interface HealthTrend {
  /** User ID */
  userId: string;
  /** Metric type */
  metricType: HealthMetricType;
  /** Period start */
  startDate: Date;
  /** Period end */
  endDate: Date;
  /** Trend direction */
  direction: TrendDirection;
  /** Trend strength (0-1) */
  strength: number;
  /** Average value */
  average: number;
  /** Min value */
  min: number;
  /** Max value */
  max: number;
  /** Standard deviation */
  stdDev: number;
  /** Data points count */
  dataPoints: number;
  /** Trend line data */
  trendLine: TrendDataPoint[];
  /** Generated at */
  generatedAt: Date;
}

/**
 * Trend direction
 */
export enum TrendDirection {
  /** Increasing */
  INCREASING = 'increasing',
  /** Decreasing */
  DECREASING = 'decreasing',
  /** Stable */
  STABLE = 'stable',
  /** Volatile */
  VOLATILE = 'volatile'
}

/**
 * Trend data point
 */
export interface TrendDataPoint {
  /** Timestamp */
  timestamp: Date;
  /** Value */
  value: number;
  /** Predicted value (if applicable) */
  predicted?: number;
}

/**
 * Health recommendation
 */
export interface HealthRecommendation {
  /** Recommendation ID */
  id: string;
  /** User ID */
  userId: string;
  /** Recommendation type */
  type: RecommendationType;
  /** Title */
  title: string;
  /** Description */
  description: string;
  /** Priority (1-10, higher = more important) */
  priority: number;
  /** Category */
  category: RecommendationCategory;
  /** Related metric type */
  metricType?: HealthMetricType;
  /** Action items */
  actionItems: ActionItem[];
  /** Expected impact */
  expectedImpact?: string;
  /** Supporting data */
  supportingData?: Record<string, unknown>;
  /** Whether recommendation has been accepted */
  accepted: boolean;
  /** Accepted at */
  acceptedAt?: Date;
  /** Whether recommendation has been completed */
  completed: boolean;
  /** Completed at */
  completedAt?: Date;
  /** Dismissed */
  dismissed: boolean;
  /** Dismissed at */
  dismissedAt?: Date;
  /** Created at */
  createdAt: Date;
  /** Expires at */
  expiresAt?: Date;
}

/**
 * Recommendation types
 */
export enum RecommendationType {
  /** Lifestyle change */
  LIFESTYLE = 'lifestyle',
  /** Exercise suggestion */
  EXERCISE = 'exercise',
  /** Nutrition suggestion */
  NUTRITION = 'nutrition',
  /** Sleep improvement */
  SLEEP = 'sleep',
  /** Stress management */
  STRESS = 'stress',
  /** Health checkup reminder */
  CHECKUP = 'checkup',
  /** Medication reminder */
  MEDICATION = 'medication',
  /** Hydration reminder */
  HYDRATION = 'hydration'
}

/**
 * Recommendation categories
 */
export enum RecommendationCategory {
  /** Cardiovascular health */
  CARDIOVASCULAR = 'cardiovascular',
  /** Weight management */
  WEIGHT = 'weight',
  /** Sleep quality */
  SLEEP_QUALITY = 'sleep_quality',
  /** Stress reduction */
  STRESS_REDUCTION = 'stress_reduction',
  /** Fitness improvement */
  FITNESS = 'fitness',
  /** Nutrition balance */
  NUTRITION = 'nutrition',
  /** General wellness */
  WELLNESS = 'wellness'
}

/**
 * Action item
 */
export interface ActionItem {
  /** Action description */
  description: string;
  /** Action type */
  type: ActionType;
  /** Priority */
  priority: 'low' | 'medium' | 'high';
  /** Estimated time (minutes) */
  estimatedMinutes?: number;
  /** Frequency */
  frequency?: string;
  /** Completed */
  completed: boolean;
}

/**
 * Action types
 */
export enum ActionType {
  /** Exercise */
  EXERCISE = 'exercise',
  /** Dietary change */
  DIET = 'diet',
  /** Sleep habit */
  SLEEP_HABIT = 'sleep_habit',
  /** Mindfulness */
  MINDFULNESS = 'mindfulness',
  /** Medical appointment */
  MEDICAL = 'medical',
  /** Tracking */
  TRACKING = 'tracking',
  /** Education */
  EDUCATION = 'education'
}

/**
 * Achievement
 */
export interface Achievement {
  /** Achievement ID */
  id: string;
  /** User ID */
  userId: string;
  /** Achievement type */
  type: AchievementType;
  /** Title */
  title: string;
  /** Description */
  description: string;
  /** Icon */
  icon: string;
  /** Points awarded */
  points: number;
  /** Badge level */
  badgeLevel: BadgeLevel;
  /** Related metric/activity type */
  relatedType?: ActivityDataType | HealthMetricType;
  /** Requirements met */
  requirements: AchievementRequirement[];
  /** Unlocked */
  unlocked: boolean;
  /** Unlocked at */
  unlockedAt?: Date;
  /** Progress towards unlock (0-100) */
  progressPercent: number;
  /** Created at */
  createdAt: Date;
}

/**
 * Achievement types
 */
export enum AchievementType {
  /** First time achievement */
  FIRST_TIME = 'first_time',
  /** Milestone achievement */
  MILESTONE = 'milestone',
  /** Streak achievement */
  STREAK = 'streak',
  /** Consistency achievement */
  CONSISTENCY = 'consistency',
  /** Challenge completion */
  CHALLENGE = 'challenge',
  /** Social achievement */
  SOCIAL = 'social'
}

/**
 * Badge levels
 */
export enum BadgeLevel {
  /** Bronze */
  BRONZE = 'bronze',
  /** Silver */
  SILVER = 'silver',
  /** Gold */
  GOLD = 'gold',
  /** Platinum */
  PLATINUM = 'platinum',
  /** Diamond */
  DIAMOND = 'diamond'
}

/**
 * Achievement requirement
 */
export interface AchievementRequirement {
  /** Requirement description */
  description: string;
  /** Target value */
  targetValue: number;
  /** Current value */
  currentValue: number;
  /** Unit */
  unit: string;
  /** Met */
  met: boolean;
}

/**
 * User health profile
 */
export interface UserHealthProfile {
  /** User ID */
  userId: string;
  /** Date of birth */
  dateOfBirth?: Date;
  /** Gender */
  gender?: 'male' | 'female' | 'other';
  /** Height (cm) */
  heightCm?: number;
  /** Weight (kg) */
  weightKg?: number;
  /** Activity level */
  activityLevel: ActivityLevel;
  /** Health goals */
  healthGoals: HealthGoal[];
  /** Dietary restrictions */
  dietaryRestrictions: DietaryRestriction[];
  /** Allergies */
  allergies?: string[];
  /** Medical conditions */
  medicalConditions?: string[];
  /** Medications */
  medications?: Medication[];
  /** Fitness level */
  fitnessLevel: FitnessLevel;
  /** Sleep preference */
  sleepPreference?: SleepPreference;
  /** Units preference */
  unitsPreference: UnitsPreference;
  /** Connected sources */
  connectedSources: ActivitySource[];
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Activity level
 */
export enum ActivityLevel {
  /** Sedentary */
  SEDENTARY = 'sedentary',
  /** Lightly active */
  LIGHTLY_ACTIVE = 'lightly_active',
  /** Moderately active */
  MODERATELY_ACTIVE = 'moderately_active',
  /** Very active */
  VERY_ACTIVE = 'very_active',
  /** Extra active */
  EXTRA_ACTIVE = 'extra_active'
}

/**
 * Health goals
 */
export enum HealthGoal {
  /** Lose weight */
  LOSE_WEIGHT = 'lose_weight',
  /** Gain weight */
  GAIN_WEIGHT = 'gain_weight',
  /** Maintain weight */
  MAINTAIN_WEIGHT = 'maintain_weight',
  /** Build muscle */
  BUILD_MUSCLE = 'build_muscle',
  /** Improve endurance */
  IMPROVE_ENDURANCE = 'improve_endurance',
  /** Improve flexibility */
  IMPROVE_FLEXIBILITY = 'improve_flexibility',
  /** Reduce stress */
  REDUCE_STRESS = 'reduce_stress',
  /** Improve sleep */
  IMPROVE_SLEEP = 'improve_sleep',
  /** Lower blood pressure */
  LOWER_BP = 'lower_bp',
  /** Lower cholesterol */
  LOWER_CHOLESTEROL = 'lower_cholesterol',
  /** Manage diabetes */
  MANAGE_DIABETES = 'manage_diabetes',
  /** General fitness */
  GENERAL_FITNESS = 'general_fitness'
}

/**
 * Dietary restrictions
 */
export enum DietaryRestriction {
  /** Vegetarian */
  VEGETARIAN = 'vegetarian',
  /** Vegan */
  VEGAN = 'vegan',
  /** Pescatarian */
  PESCATARIAN = 'pescatarian',
  /** Keto */
  KETO = 'keto',
  /** Paleo */
  PALEO = 'paleo',
  /** Gluten-free */
  GLUTEN_FREE = 'gluten_free',
  /** Dairy-free */
  DAIRY_FREE = 'dairy_free',
  /** Nut-free */
  NUT_FREE = 'nut_free',
  /** Low-sodium */
  LOW_SODIUM = 'low_sodium',
  /** Low-carb */
  LOW_CARB = 'low_carb',
  /** Low-fat */
  LOW_FAT = 'low_fat',
  /** Halal */
  HALAL = 'halal',
  /** Kosher */
  KOSHER = 'kosher',
  /** Intermittent fasting */
  INTERMITTENT_FASTING = 'intermittent_fasting'
}

/**
 * Fitness level
 */
export enum FitnessLevel {
  /** Beginner */
  BEGINNER = 'beginner',
  /** Intermediate */
  INTERMEDIATE = 'intermediate',
  /** Advanced */
  ADVANCED = 'advanced',
  /** Athlete */
  ATHLETE = 'athlete'
}

/**
 * Sleep preference
 */
export interface SleepPreference {
  /** Target bedtime */
  targetBedtime?: string; // HH:MM format
  /** Target wake time */
  targetWakeTime?: string; // HH:MM format
  /** Target sleep duration (hours) */
  targetDurationHours?: number;
}

/**
 * Units preference
 */
export interface UnitsPreference {
  /** Distance unit */
  distance: 'metric' | 'imperial';
  /** Weight unit */
  weight: 'metric' | 'imperial';
  /** Temperature unit */
  temperature: 'celsius' | 'fahrenheit';
}

/**
 * Medication
 */
export interface Medication {
  /** Medication ID */
  id: string;
  /** Name */
  name: string;
  /** Dosage */
  dosage: string;
  /** Frequency */
  frequency: string;
  /** Start date */
  startDate: Date;
  /** End date (if applicable) */
  endDate?: Date;
  /** Prescribing doctor */
  prescribedBy?: string;
  /** Notes */
  notes?: string;
}

/**
 * Health error types
 */
export enum HealthErrorType {
  /** Integration connection error */
  INTEGRATION_ERROR = 'INTEGRATION_ERROR',
  /** Authentication error */
  AUTH_ERROR = 'AUTH_ERROR',
  /** Sync error */
  SYNC_ERROR = 'SYNC_ERROR',
  /** Invalid data */
  INVALID_DATA = 'INVALID_DATA',
  /** Rate limit exceeded */
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  /** Storage error */
  STORAGE_ERROR = 'STORAGE_ERROR',
  /** Processing error */
  PROCESSING_ERROR = 'PROCESSING_ERROR',
  /** Permission denied */
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  /** Internal error */
  INTERNAL_ERROR = 'INTERNAL_ERROR'
}

/**
 * Custom error class for health operations
 */
export class HealthError extends Error {
  /** Error type */
  public readonly type: HealthErrorType;
  /** Original error (if wrapped) */
  public readonly cause?: Error;
  /** Additional error context */
  public readonly context?: Record<string, unknown>;
  /** HTTP status code */
  public readonly statusCode: number;
  /** Retryable flag */
  public readonly retryable: boolean;

  constructor(
    message: string,
    type: HealthErrorType,
    cause?: Error,
    context?: Record<string, unknown>,
    statusCode: number = 400,
    retryable: boolean = false
  ) {
    super(message);
    this.name = 'HealthError';
    this.type = type;
    this.cause = cause;
    this.context = context;
    this.statusCode = statusCode;
    this.retryable = retryable;
    
    if ((Error as any).captureStackTrace) {
      (Error as any).captureStackTrace(this, HealthError);
    }
  }
}
