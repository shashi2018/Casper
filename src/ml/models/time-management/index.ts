/**
 * Casper Time Management Optimization Model
 * 
 * Main entry point for the time management optimization system.
 * Re-exports all modules for convenient imports.
 * 
 * @module @casper/ml/models/time-management
 * 
 * @example
 * ```typescript
 * import { 
 *   TimeManagementOptimizationService,
 *   TimeManagementModelType,
 *   CalendarGranularity,
 *   createTimeManagementOptimizationService
 * } from '@casper/ml/models/time-management';
 * 
 * const service = createTimeManagementOptimizationService();
 * 
 * const result = await service.analyzeTimeManagement({
 *   userId: 'user-123',
 *   startDate: new Date('2024-01-01'),
 *   endDate: new Date('2024-12-31'),
 *   events: calendarEvents,
 *   tasks: userTasks,
 *   analysisTypes: [
 *     TimeManagementModelType.CALENDAR_ANALYSIS,
 *     TimeManagementModelType.MEETING_OPTIMIZATION,
 *     TimeManagementModelType.TASK_PRIORITIZATION,
 *     TimeManagementModelType.CONFLICT_RESOLUTION,
 *     TimeManagementModelType.PRODUCTIVITY_INSIGHTS
 *   ],
 *   includeMeetingOptimization: true,
 *   includeTaskPrioritization: true,
 *   includeConflictResolution: true,
 *   includeProductivityInsights: true
 * });
 * ```
 */

// Types
export {
  TimeManagementModelType,
  CalendarGranularity,
  ProductivityLevel,
  EnergyLevel,
  MeetingEffectiveness,
  MeetingSuggestionType,
  TaskPriority,
  TaskUrgency,
  ConflictSeverity,
  ConflictType,
  ProductivityInsightType,
  TimeBlockType,
  CalendarTimeBlock,
  ProductivityPattern,
  CalendarAnalysisSummary,
  MeetingSuggestion,
  MeetingEffectivenessAnalysis,
  Task,
  TaskPrioritizationResult,
  ScheduleConflict,
  ConflictResolution,
  ProductivityInsight,
  ProductivityMetrics,
  TimeManagementAnalysisRequest,
  TimeManagementAnalysisResponse,
  OptimalTimeSlot,
  MeetingOptimizationConfig,
  TaskPrioritizationConfig,
  ConflictResolutionConfig,
  ProductivityInsightsConfig,
  TimeManagementModelConfig,
  DEFAULT_TIME_MANAGEMENT_CONFIG,
  TimeManagementTrainingData,
  TimeManagementModelMetrics,
  VertexAIIntegrationConfig,
  // Re-exported from Google integration
  CalendarEvent,
  CalendarEventAttendee,
  CalendarEventDateTime,
  CalendarFreeBusyResponse
} from './types';

// Configuration
export {
  buildTimeManagementModelConfig,
  validateTimeManagementModelConfig,
  createConservativePreset,
  createAggressivePreset,
  createBalancedPreset,
  createMeetingFocusedPreset,
  createFocusTimePreset
} from './config';

// Calendar Analysis
export {
  CalendarAnalysisService,
  createCalendarAnalysisService
} from './calendar-analysis';

// Meeting Optimization
export {
  MeetingOptimizationService,
  createMeetingOptimizationService
} from './meeting-optimization';

// Task Prioritization
export {
  TaskPrioritizationService,
  createTaskPrioritizationService
} from './task-prioritization';

// Conflict Resolution
export {
  ConflictResolutionService,
  createConflictResolutionService
} from './conflict-resolution';

// Productivity Insights
export {
  ProductivityInsightsService,
  createProductivityInsightsService
} from './productivity-insights';

// Main service
export {
  TimeManagementOptimizationService,
  createTimeManagementOptimizationService
} from './service';
