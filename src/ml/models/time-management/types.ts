/**
 * Casper Time Management Optimization Model - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for the time management
 * optimization system including calendar analysis, meeting optimization,
 * task prioritization, conflict resolution, and productivity insights.
 * 
 * @module @casper/ml/models/time-management/types
 */

import {
  CalendarEvent,
  CalendarEventAttendee,
  CalendarEventDateTime,
  CalendarFreeBusyResponse,
  CalendarEventStatus
} from '../../../integrations/google/types';

// Re-export calendar types for convenient imports
export {
  CalendarEvent,
  CalendarEventAttendee,
  CalendarEventDateTime,
  CalendarFreeBusyResponse,
  CalendarEventStatus
};

/**
 * Time management model types for different analysis approaches
 */
export enum TimeManagementModelType {
  /** Calendar pattern analysis */
  CALENDAR_ANALYSIS = 'calendar-analysis',
  /** Meeting optimization recommendations */
  MEETING_OPTIMIZATION = 'meeting-optimization',
  /** Task prioritization algorithms */
  TASK_PRIORITIZATION = 'task-prioritization',
  /** Schedule conflict resolution */
  CONFLICT_RESOLUTION = 'conflict-resolution',
  /** Productivity insights generation */
  PRODUCTIVITY_INSIGHTS = 'productivity-insights'
}

/**
 * Time granularity for calendar analysis
 */
export enum CalendarGranularity {
  /** Hourly analysis */
  HOURLY = 'hourly',
  /** Daily analysis */
  DAILY = 'daily',
  /** Weekly analysis */
  WEEKLY = 'weekly',
  /** Monthly analysis */
  MONTHLY = 'monthly'
}

/**
 * Productivity level classifications
 */
export enum ProductivityLevel {
  /** Very low productivity */
  VERY_LOW = 'very_low',
  /** Low productivity */
  LOW = 'low',
  /** Moderate productivity */
  MODERATE = 'moderate',
  /** High productivity */
  HIGH = 'high',
  /** Very high productivity */
  VERY_HIGH = 'very_high'
}

/**
 * Energy level classifications based on time patterns
 */
export enum EnergyLevel {
  /** Low energy period */
  LOW = 'low',
  /** Medium energy period */
  MEDIUM = 'medium',
  /** High energy period */
  HIGH = 'high',
  /** Peak energy period */
  PEAK = 'peak'
}

/**
 * Meeting effectiveness rating
 */
export enum MeetingEffectiveness {
  /** Very ineffective meeting */
  VERY_INEFFECTIVE = 'very_ineffective',
  /** Ineffective meeting */
  INEFFECTIVE = 'ineffective',
  /** Neutral meeting */
  NEUTRAL = 'neutral',
  /** Effective meeting */
  EFFECTIVE = 'effective',
  /** Very effective meeting */
  VERY_EFFECTIVE = 'very_effective'
}

/**
 * Meeting optimization suggestion type
 */
export enum MeetingSuggestionType {
  /** Reduce meeting duration */
  REDUCE_DURATION = 'reduce_duration',
  /** Change meeting time */
  CHANGE_TIME = 'change_time',
  /** Cancel unnecessary meeting */
  CANCEL_MEETING = 'cancel_meeting',
  /** Convert to async communication */
  CONVERT_TO_ASYNC = 'convert_to_async',
  /** Consolidate meetings */
  CONSOLIDATE_MEETINGS = 'consolidate_meetings',
  /** Add buffer time */
  ADD_BUFFER = 'add_buffer',
  /** Optimize attendees */
  OPTIMIZE_ATTENDEES = 'optimize_attendees',
  /** Recurring meeting review */
  RECURRING_REVIEW = 'recurring_review'
}

/**
 * Task priority levels
 */
export enum TaskPriority {
  /** Critical priority */
  CRITICAL = 'critical',
  /** High priority */
  HIGH = 'high',
  /** Medium priority */
  MEDIUM = 'medium',
  /** Low priority */
  LOW = 'low'
}

/**
 * Task urgency levels
 */
export enum TaskUrgency {
  /** Immediate action required */
  IMMEDIATE = 'immediate',
  /** Urgent - within hours */
  URGENT = 'urgent',
  /** Soon - within days */
  SOON = 'soon',
  /** Normal - within week */
  NORMAL = 'normal',
  /** Flexible - no strict deadline */
  FLEXIBLE = 'flexible'
}

/**
 * Conflict severity levels
 */
export enum ConflictSeverity {
  /** Minor overlap */
  MINOR = 'minor',
  /** Moderate conflict */
  MODERATE = 'moderate',
  /** Severe conflict */
  SEVERE = 'severe',
  /** Critical conflict requiring immediate attention */
  CRITICAL = 'critical'
}

/**
 * Conflict type classifications
 */
export enum ConflictType {
  /** Direct time overlap */
  TIME_OVERLAP = 'time_overlap',
  /** Travel time conflict */
  TRAVEL_CONFLICT = 'travel_conflict',
  /** Resource conflict */
  RESOURCE_CONFLICT = 'resource_conflict',
  /** Recurring event conflict */
  RECURRING_CONFLICT = 'recurring_conflict',
  /** Preparation time conflict */
  PREPARATION_CONFLICT = 'preparation_conflict'
}

/**
 * Insight type classifications for productivity insights
 */
export enum ProductivityInsightType {
  /** Peak productivity time pattern */
  PEAK_PRODUCTIVITY = 'peak_productivity',
  /** Meeting overload pattern */
  MEETING_OVERLOAD = 'meeting_overload',
  /** Focus time opportunity */
  FOCUS_TIME_OPPORTUNITY = 'focus_time_opportunity',
  /** Schedule optimization suggestion */
  SCHEDULE_OPTIMIZATION = 'schedule_optimization',
  /** Energy pattern observation */
  ENERGY_PATTERN = 'energy_pattern',
  /** Time waste identification */
  TIME_WASTE = 'time_waste',
  /** Work-life balance observation */
  WORK_LIFE_BALANCE = 'work_life_balance',
  /** Recurring pattern observation */
  RECURRING_PATTERN = 'recurring_pattern',
  /** Trend observation */
  TREND_OBSERVATION = 'trend_observation',
  /** Milestone achievement */
  MILESTONE_ACHIEVEMENT = 'milestone_achievement'
}

/**
 * Time block type classifications
 */
export enum TimeBlockType {
  /** Focused work time */
  FOCUS_WORK = 'focus_work',
  /** Meeting time */
  MEETING = 'meeting',
  /** Break time */
  BREAK = 'break',
  /** Administrative tasks */
  ADMIN = 'admin',
  /** Collaboration time */
  COLLABORATION = 'collaboration',
  /** Learning/development */
  LEARNING = 'learning',
  /** Personal time */
  PERSONAL = 'personal',
  /** Buffer/transition time */
  BUFFER = 'buffer',
  /** Free/available time */
  FREE = 'free'
}

/**
 * Calendar time block with type classification
 */
export interface CalendarTimeBlock {
  /** Block start time */
  start: Date;
  /** Block end time */
  end: Date;
  /** Block type */
  type: TimeBlockType;
  /** Associated event ID (if applicable) */
  eventId?: string;
  /** Block title/description */
  title?: string;
  /** Productivity score for this block (0-100) */
  productivityScore?: number;
  /** Energy level during this block */
  energyLevel?: EnergyLevel;
}

/**
 * Productivity pattern analysis result
 */
export interface ProductivityPattern {
  /** Pattern type identifier */
  id: string;
  /** Pattern name */
  name: string;
  /** Pattern description */
  description: string;
  /** Pattern type */
  type: ProductivityInsightType;
  /** Pattern strength (0-1) */
  strength: number;
  /** Confidence in pattern detection */
  confidence: number;
  /** Time periods where pattern is observed */
  timePeriods: {
    /** Day of week (0-6, 0=Sunday) */
    dayOfWeek?: number;
    /** Hour of day (0-23) */
    hourOfDay?: number;
    /** Time range */
    timeRange?: { start: string; end: string };
  }[];
  /** Historical data supporting pattern */
  supportingData: number[];
  /** Detected at timestamp */
  detectedAt: Date;
}

/**
 * Calendar analysis summary
 */
export interface CalendarAnalysisSummary {
  /** User ID */
  userId: string;
  /** Analysis period */
  period: {
    start: Date;
    end: Date;
  };
  /** Total events analyzed */
  totalEvents: number;
  /** Total meeting time in minutes */
  totalMeetingMinutes: number;
  /** Total focus time in minutes */
  totalFocusMinutes: number;
  /** Average meetings per day */
  averageMeetingsPerDay: number;
  /** Average meeting duration in minutes */
  averageMeetingDuration: number;
  /** Productivity score (0-100) */
  productivityScore: number;
  /** Detected patterns */
  patterns: ProductivityPattern[];
  /** Time block distribution */
  timeBlockDistribution: Record<TimeBlockType, number>;
  /** Analysis timestamp */
  analyzedAt: Date;
}

/**
 * Meeting optimization suggestion
 */
export interface MeetingSuggestion {
  /** Suggestion ID */
  id: string;
  /** Suggestion type */
  type: MeetingSuggestionType;
  /** Target meeting ID(s) */
  meetingIds: string[];
  /** Suggestion title */
  title: string;
  /** Suggestion description */
  description: string;
  /** Expected time savings in minutes */
  timeSavingsMinutes: number;
  /** Expected productivity impact (0-100) */
  productivityImpact: number;
  /** Confidence in suggestion (0-1) */
  confidence: number;
  /** Implementation difficulty */
  difficulty: 'easy' | 'medium' | 'hard';
  /** Recommended action steps */
  actionSteps: string[];
  /** Supporting data */
  supportingData: Record<string, unknown>;
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Meeting effectiveness analysis
 */
export interface MeetingEffectivenessAnalysis {
  /** Meeting ID */
  meetingId: string;
  /** Meeting title */
  title: string;
  /** Meeting date */
  date: Date;
  /** Meeting duration in minutes */
  durationMinutes: number;
  /** Number of attendees */
  attendeeCount: number;
  /** Effectiveness rating */
  effectiveness: MeetingEffectiveness;
  /** Effectiveness score (0-100) */
  effectivenessScore: number;
  /** Factors affecting effectiveness */
  factors: {
    /** Appropriate duration */
    appropriateDuration: boolean;
    /** Clear agenda detected */
    hasAgenda: boolean;
    /** Optimal timing */
    optimalTiming: boolean;
    /** Right attendees */
    rightAttendees: boolean;
    /** Follow-up actions */
    hasFollowUp: boolean;
  };
  /** Improvement suggestions */
  improvementSuggestions: string[];
  /** Analyzed at timestamp */
  analyzedAt: Date;
}

/**
 * Task definition for prioritization
 */
export interface Task {
  /** Task ID */
  id: string;
  /** Task title */
  title: string;
  /** Task description */
  description?: string;
  /** Task priority level */
  priority: TaskPriority;
  /** Task urgency level */
  urgency: TaskUrgency;
  /** Task deadline */
  deadline?: Date;
  /** Estimated duration in minutes */
  estimatedDuration: number;
  /** Task dependencies (IDs of tasks that must be completed first) */
  dependencies: string[];
  /** Task category/type */
  category?: string;
  /** Required energy level */
  requiredEnergy?: EnergyLevel;
  /** Required focus level (0-100) */
  requiredFocus?: number;
  /** Task status */
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  /** Created at timestamp */
  createdAt: Date;
  /** Updated at timestamp */
  updatedAt: Date;
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Task prioritization result
 */
export interface TaskPrioritizationResult {
  /** User ID */
  userId: string;
  /** Prioritized task list */
  prioritizedTasks: {
    /** Task */
    task: Task;
    /** Priority score (0-100) */
    priorityScore: number;
    /** Recommended time slot */
    recommendedTimeSlot?: {
      start: Date;
      end: Date;
    };
    /** Reasoning for priority */
    reasoning: string[];
    /** Urgency factors */
    urgencyFactors: {
      /** Days until deadline */
      daysUntilDeadline?: number;
      /** Has dependencies waiting */
      hasBlockingDependencies: boolean;
      /** Is blocking other tasks */
      isBlockingOthers: boolean;
    };
  }[];
  /** Schedule conflicts detected */
  conflicts: ScheduleConflict[];
  /** Optimization suggestions */
  suggestions: string[];
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Schedule conflict definition
 */
export interface ScheduleConflict {
  /** Conflict ID */
  id: string;
  /** Conflict type */
  type: ConflictType;
  /** Severity level */
  severity: ConflictSeverity;
  /** Conflicting event IDs */
  eventIds: string[];
  /** Conflict description */
  description: string;
  /** Overlap duration in minutes */
  overlapMinutes: number;
  /** Affected time range */
  affectedTimeRange: {
    start: Date;
    end: Date;
  };
  /** Suggested resolutions */
  suggestedResolutions: ConflictResolution[];
  /** Detected at timestamp */
  detectedAt: Date;
}

/**
 * Conflict resolution suggestion
 */
export interface ConflictResolution {
  /** Resolution ID */
  id: string;
  /** Resolution type */
  type: 'reschedule' | 'shorten' | 'cancel' | 'delegate' | 'merge';
  /** Target event ID to modify */
  targetEventId: string;
  /** Proposed new time (for reschedule) */
  proposedTime?: {
    start: Date;
    end: Date;
  };
  /** Proposed new duration (for shorten) */
  proposedDuration?: number;
  /** Resolution description */
  description: string;
  /** Impact assessment */
  impact: {
    /** Affected attendees */
    affectedAttendees: string[];
    /** Disruption level (0-100) */
    disruptionLevel: number;
    /** Feasibility score (0-100) */
    feasibilityScore: number;
  };
  /** Confidence in resolution (0-1) */
  confidence: number;
}

/**
 * Productivity insight
 */
export interface ProductivityInsight {
  /** Insight ID */
  id: string;
  /** Insight type */
  type: ProductivityInsightType;
  /** Insight title */
  title: string;
  /** Insight description */
  description: string;
  /** Detailed explanation */
  details: string;
  /** Supporting data */
  supportingData: Record<string, unknown>;
  /** Actionable recommendations */
  recommendations: string[];
  /** Relevance score (0-1) */
  relevanceScore: number;
  /** Priority level */
  priority: 'low' | 'medium' | 'high' | 'urgent';
  /** Time period the insight covers */
  period?: {
    start: Date;
    end: Date;
  };
  /** Whether insight has been viewed */
  viewed: boolean;
  /** Whether insight has been acted upon */
  actedUpon: boolean;
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Productivity metrics summary
 */
export interface ProductivityMetrics {
  /** User ID */
  userId: string;
  /** Measurement period */
  period: {
    start: Date;
    end: Date;
  };
  /** Overall productivity score (0-100) */
  overallScore: number;
  /** Focus time metrics */
  focusTime: {
    /** Total focus time in minutes */
    totalMinutes: number;
    /** Average daily focus time */
    averageDailyMinutes: number;
    /** Trend compared to previous period */
    trendPercent: number;
  };
  /** Meeting metrics */
  meetings: {
    /** Total meeting time in minutes */
    totalMinutes: number;
    /** Average daily meeting time */
    averageDailyMinutes: number;
    /** Meeting count */
    count: number;
    /** Average effectiveness score */
    averageEffectiveness: number;
  };
  /** Task completion metrics */
  tasks: {
    /** Completed task count */
    completed: number;
    /** Pending task count */
    pending: number;
    /** On-time completion rate */
    onTimeCompletionRate: number;
    /** Average completion time vs estimate */
    estimateAccuracy: number;
  };
  /** Energy pattern */
  energyPattern: {
    /** Peak energy hours */
    peakHours: number[];
    /** Low energy hours */
    lowHours: number[];
    /** Average energy level */
    averageLevel: EnergyLevel;
  };
  /** Work-life balance metrics */
  workLifeBalance: {
    /** Average work hours per day */
    averageWorkHours: number;
    /** Weekend work percentage */
    weekendWorkPercent: number;
    /** After-hours work percentage */
    afterHoursWorkPercent: number;
  };
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Time management analysis request
 */
export interface TimeManagementAnalysisRequest {
  /** User ID */
  userId: string;
  /** Analysis period start date */
  startDate: Date;
  /** Analysis period end date */
  endDate: Date;
  /** Calendar events to analyze */
  events: CalendarEvent[];
  /** Tasks to consider */
  tasks?: Task[];
  /** Analysis types to perform */
  analysisTypes: TimeManagementModelType[];
  /** Include meeting optimization */
  includeMeetingOptimization: boolean;
  /** Include task prioritization */
  includeTaskPrioritization: boolean;
  /** Include conflict resolution */
  includeConflictResolution: boolean;
  /** Include productivity insights */
  includeProductivityInsights: boolean;
  /** Analysis granularity */
  granularity?: CalendarGranularity;
  /** Timezone for analysis */
  timezone?: string;
}

/**
 * Time management analysis response
 */
export interface TimeManagementAnalysisResponse {
  /** User ID */
  userId: string;
  /** Calendar analysis summary */
  calendarSummary: CalendarAnalysisSummary;
  /** Meeting optimization suggestions */
  meetingSuggestions: MeetingSuggestion[];
  /** Meeting effectiveness analyses */
  meetingEffectiveness: MeetingEffectivenessAnalysis[];
  /** Task prioritization results */
  taskPrioritization?: TaskPrioritizationResult;
  /** Schedule conflicts detected */
  conflicts: ScheduleConflict[];
  /** Productivity insights */
  insights: ProductivityInsight[];
  /** Productivity metrics */
  metrics: ProductivityMetrics;
  /** Analysis metadata */
  metadata: {
    /** Analysis duration in milliseconds */
    analysisDurationMs: number;
    /** Events analyzed */
    eventsAnalyzed: number;
    /** Tasks analyzed */
    tasksAnalyzed: number;
    /** Models used */
    modelsUsed: string[];
    /** Analysis timestamp */
    analyzedAt: Date;
  };
}

/**
 * Optimal time slot suggestion
 */
export interface OptimalTimeSlot {
  /** Slot start time */
  start: Date;
  /** Slot end time */
  end: Date;
  /** Suitability score (0-100) */
  suitabilityScore: number;
  /** Factors affecting suitability */
  factors: {
    /** Participant availability */
    participantAvailability: number;
    /** Energy level match */
    energyLevelMatch: number;
    /** Focus time preservation */
    focusTimePreservation: number;
    /** Meeting pattern alignment */
    meetingPatternAlignment: number;
  };
  /** Recommended for */
  recommendedFor: string[];
}

/**
 * Meeting optimization configuration
 */
export interface MeetingOptimizationConfig {
  /** Enable meeting optimization */
  enabled: boolean;
  /** Minimum meeting duration for analysis (minutes) */
  minDurationMinutes: number;
  /** Maximum meeting duration recommendation (minutes) */
  maxRecommendedDuration: number;
  /** Consider attendee count in optimization */
  considerAttendeeCount: boolean;
  /** Minimum attendees for optimization */
  minAttendeesForOptimization: number;
  /** Suggest async conversion for meetings under this duration */
  asyncConversionThresholdMinutes: number;
  /** Buffer time between meetings (minutes) */
  recommendedBufferMinutes: number;
  /** Analyze recurring meetings */
  analyzeRecurringMeetings: boolean;
  /** Effectiveness scoring weights */
  effectivenessWeights: {
    /** Weight for duration appropriateness */
    durationWeight: number;
    /** Weight for timing optimality */
    timingWeight: number;
    /** Weight for attendee relevance */
    attendeeWeight: number;
    /** Weight for agenda presence */
    agendaWeight: number;
  };
}

/**
 * Task prioritization configuration
 */
export interface TaskPrioritizationConfig {
  /** Enable task prioritization */
  enabled: boolean;
  /** Priority level weights */
  priorityWeights: {
    /** Weight for task priority level */
    priorityWeight: number;
    /** Weight for urgency */
    urgencyWeight: number;
    /** Weight for deadline proximity */
    deadlineWeight: number;
    /** Weight for dependencies */
    dependencyWeight: number;
    /** Weight for estimated effort */
    effortWeight: number;
  };
  /** Consider user energy patterns */
  considerEnergyPatterns: boolean;
  /** Consider calendar availability */
  considerCalendarAvailability: boolean;
  /** Maximum tasks to schedule per day */
  maxTasksPerDay: number;
  /** Minimum task duration (minutes) */
  minTaskDuration: number;
  /** Default task duration when not specified (minutes) */
  defaultTaskDuration: number;
  /** Enable dynamic re-prioritization */
  enableDynamicReprioritization: boolean;
  /** Re-prioritization interval (minutes) */
  reprioritizationInterval: number;
}

/**
 * Conflict resolution configuration
 */
export interface ConflictResolutionConfig {
  /** Enable conflict resolution */
  enabled: boolean;
  /** Conflict detection sensitivity (0-1) */
  detectionSensitivity: number;
  /** Minimum overlap to detect (minutes) */
  minOverlapMinutes: number;
  /** Consider travel time */
  considerTravelTime: boolean;
  /** Default travel time (minutes) */
  defaultTravelTime: number;
  /** Consider preparation time */
  considerPreparationTime: boolean;
  /** Default preparation time (minutes) */
  defaultPreparationTime: number;
  /** Maximum resolution suggestions per conflict */
  maxResolutionsPerConflict: number;
  /** Auto-resolve minor conflicts */
  autoResolveMinorConflicts: boolean;
  /** Resolution scoring weights */
  resolutionWeights: {
    /** Weight for minimal disruption */
    disruptionWeight: number;
    /** Weight for attendee convenience */
    attendeeWeight: number;
    /** Weight for time preference */
    timePreferenceWeight: number;
    /** Weight for priority preservation */
    priorityWeight: number;
  };
}

/**
 * Productivity insights configuration
 */
export interface ProductivityInsightsConfig {
  /** Enable insights generation */
  enabled: boolean;
  /** Maximum insights to generate */
  maxInsights: number;
  /** Minimum relevance score */
  minRelevanceScore: number;
  /** Insight types to generate */
  insightTypes: ProductivityInsightType[];
  /** Consider historical patterns */
  considerHistoricalPatterns: boolean;
  /** Minimum data points for pattern detection */
  minDataPointsForPatterns: number;
  /** Personalization factors */
  personalizationFactors: {
    /** Consider work habits */
    considerWorkHabits: boolean;
    /** Consider meeting preferences */
    considerMeetingPreferences: boolean;
    /** Consider energy patterns */
    considerEnergyPatterns: boolean;
    /** Consider task completion patterns */
    considerTaskPatterns: boolean;
  };
}

/**
 * Time management model configuration
 */
export interface TimeManagementModelConfig {
  /** Calendar analysis configuration */
  calendarAnalysis: {
    /** Enable calendar analysis */
    enabled: boolean;
    /** Default granularity */
    defaultGranularity: CalendarGranularity;
    /** Minimum events for analysis */
    minEventsForAnalysis: number;
    /** Pattern detection sensitivity (0-1) */
    patternSensitivity: number;
    /** Consider recurring events */
    considerRecurringEvents: boolean;
    /** Track productivity trends */
    trackProductivityTrends: boolean;
    /** Trend analysis window (days) */
    trendAnalysisWindow: number;
  };
  /** Meeting optimization configuration */
  meetingOptimization: MeetingOptimizationConfig;
  /** Task prioritization configuration */
  taskPrioritization: TaskPrioritizationConfig;
  /** Conflict resolution configuration */
  conflictResolution: ConflictResolutionConfig;
  /** Productivity insights configuration */
  productivityInsights: ProductivityInsightsConfig;
}

/**
 * Default time management model configuration
 */
export const DEFAULT_TIME_MANAGEMENT_CONFIG: TimeManagementModelConfig = {
  calendarAnalysis: {
    enabled: true,
    defaultGranularity: CalendarGranularity.DAILY,
    minEventsForAnalysis: 5,
    patternSensitivity: 0.7,
    considerRecurringEvents: true,
    trackProductivityTrends: true,
    trendAnalysisWindow: 30
  },
  meetingOptimization: {
    enabled: true,
    minDurationMinutes: 15,
    maxRecommendedDuration: 60,
    considerAttendeeCount: true,
    minAttendeesForOptimization: 2,
    asyncConversionThresholdMinutes: 15,
    recommendedBufferMinutes: 5,
    analyzeRecurringMeetings: true,
    effectivenessWeights: {
      durationWeight: 0.25,
      timingWeight: 0.25,
      attendeeWeight: 0.25,
      agendaWeight: 0.25
    }
  },
  taskPrioritization: {
    enabled: true,
    priorityWeights: {
      priorityWeight: 0.25,
      urgencyWeight: 0.25,
      deadlineWeight: 0.2,
      dependencyWeight: 0.15,
      effortWeight: 0.15
    },
    considerEnergyPatterns: true,
    considerCalendarAvailability: true,
    maxTasksPerDay: 5,
    minTaskDuration: 15,
    defaultTaskDuration: 30,
    enableDynamicReprioritization: true,
    reprioritizationInterval: 60
  },
  conflictResolution: {
    enabled: true,
    detectionSensitivity: 0.8,
    minOverlapMinutes: 5,
    considerTravelTime: false,
    defaultTravelTime: 15,
    considerPreparationTime: false,
    defaultPreparationTime: 10,
    maxResolutionsPerConflict: 3,
    autoResolveMinorConflicts: true,
    resolutionWeights: {
      disruptionWeight: 0.3,
      attendeeWeight: 0.25,
      timePreferenceWeight: 0.2,
      priorityWeight: 0.25
    }
  },
  productivityInsights: {
    enabled: true,
    maxInsights: 10,
    minRelevanceScore: 0.6,
    insightTypes: [
      ProductivityInsightType.PEAK_PRODUCTIVITY,
      ProductivityInsightType.MEETING_OVERLOAD,
      ProductivityInsightType.FOCUS_TIME_OPPORTUNITY,
      ProductivityInsightType.SCHEDULE_OPTIMIZATION,
      ProductivityInsightType.ENERGY_PATTERN,
      ProductivityInsightType.TIME_WASTE
    ],
    considerHistoricalPatterns: true,
    minDataPointsForPatterns: 7,
    personalizationFactors: {
      considerWorkHabits: true,
      considerMeetingPreferences: true,
      considerEnergyPatterns: true,
      considerTaskPatterns: true
    }
  }
};

/**
 * Time management model training data
 */
export interface TimeManagementTrainingData {
  /** User ID */
  userId: string;
  /** Historical calendar events */
  events: CalendarEvent[];
  /** Historical tasks */
  tasks: Task[];
  /** Historical productivity metrics */
  metrics: ProductivityMetrics[];
  /** Data period */
  period: {
    start: Date;
    end: Date;
  };
}

/**
 * Model performance metrics
 */
export interface TimeManagementModelMetrics {
  /** Model type */
  modelType: TimeManagementModelType;
  /** Model version */
  version: string;
  /** Accuracy metrics */
  accuracy: {
    /** Prediction accuracy */
    predictionAccuracy: number;
    /** Recommendation acceptance rate */
    recommendationAcceptanceRate: number;
    /** Conflict detection precision */
    conflictDetectionPrecision: number;
    /** Conflict detection recall */
    conflictDetectionRecall: number;
  };
  /** Performance metrics */
  performance: {
    /** Average analysis time (ms) */
    averageAnalysisTimeMs: number;
    /** Average suggestion generation time (ms) */
    averageSuggestionTimeMs: number;
  };
  /** Training data size */
  trainingDataSize: number;
  /** Training duration in seconds */
  trainingDurationSeconds: number;
  /** Last trained at */
  lastTrainedAt: Date;
  /** Model status */
  status: 'training' | 'ready' | 'degraded' | 'retraining';
}

/**
 * Vertex AI integration configuration
 */
export interface VertexAIIntegrationConfig {
  /** Enable Vertex AI integration */
  enabled: boolean;
  /** Vertex AI project ID */
  projectId: string;
  /** Vertex AI region */
  region: string;
  /** Feature store ID */
  featureStoreId?: string;
  /** Model endpoint for predictions */
  modelEndpoint?: string;
  /** Authentication method */
  authMethod: 'service_account' | 'application_default';
  /** Service account key path */
  serviceAccountKeyPath?: string;
  /** Request timeout (ms) */
  requestTimeoutMs: number;
  /** Enable caching */
  enableCaching: boolean;
  /** Cache TTL (seconds) */
  cacheTtlSeconds: number;
}
