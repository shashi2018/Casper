/**
 * Casper Time Management Optimization Model - Main Service
 * 
 * Unified service that orchestrates all time management optimization
 * components including calendar analysis, meeting optimization,
 * task prioritization, conflict resolution, and productivity insights.
 * 
 * @module @casper/ml/models/time-management/service
 */

import {
  TimeManagementModelType,
  TimeManagementAnalysisRequest,
  TimeManagementAnalysisResponse,
  TimeManagementModelConfig,
  CalendarEvent,
  Task,
  CalendarGranularity,
  TimeBlockType,
  EnergyLevel,
  CalendarAnalysisSummary
} from './types';
import {
  buildTimeManagementModelConfig,
  validateTimeManagementModelConfig
} from './config';
import {
  CalendarAnalysisService,
  createCalendarAnalysisService
} from './calendar-analysis';
import {
  MeetingOptimizationService,
  createMeetingOptimizationService
} from './meeting-optimization';
import {
  TaskPrioritizationService,
  createTaskPrioritizationService
} from './task-prioritization';
import {
  ConflictResolutionService,
  createConflictResolutionService
} from './conflict-resolution';
import {
  ProductivityInsightsService,
  createProductivityInsightsService
} from './productivity-insights';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Default logger implementation
 */
const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Time Management Optimization Service
 * 
 * Main service that orchestrates all time management optimization
 * components for comprehensive productivity analysis.
 */
export class TimeManagementOptimizationService {
  private config: TimeManagementModelConfig;
  private logger: ServiceLogger;
  
  // Component services
  private calendarAnalysisService: CalendarAnalysisService;
  private meetingOptimizationService: MeetingOptimizationService;
  private taskPrioritizationService: TaskPrioritizationService;
  private conflictResolutionService: ConflictResolutionService;
  private productivityInsightsService: ProductivityInsightsService;

  constructor(config?: Partial<TimeManagementModelConfig>, logger?: ServiceLogger) {
    this.config = buildTimeManagementModelConfig(config);
    this.logger = logger || defaultLogger;

    // Validate configuration
    const errors = validateTimeManagementModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings', { errors });
    }

    // Initialize component services
    this.calendarAnalysisService = createCalendarAnalysisService({
      patternSensitivity: this.config.calendarAnalysis.patternSensitivity,
      minEventsForAnalysis: this.config.calendarAnalysis.minEventsForAnalysis,
      considerRecurringEvents: this.config.calendarAnalysis.considerRecurringEvents,
      trackProductivityTrends: this.config.calendarAnalysis.trackProductivityTrends,
      trendAnalysisWindow: this.config.calendarAnalysis.trendAnalysisWindow,
      defaultGranularity: this.config.calendarAnalysis.defaultGranularity
    }, this.logger);

    this.meetingOptimizationService = createMeetingOptimizationService(
      this.config.meetingOptimization,
      this.logger
    );

    this.taskPrioritizationService = createTaskPrioritizationService(
      this.config.taskPrioritization,
      this.logger
    );

    this.conflictResolutionService = createConflictResolutionService(
      this.config.conflictResolution,
      this.logger
    );

    this.productivityInsightsService = createProductivityInsightsService(
      this.config.productivityInsights,
      this.logger
    );
  }

  /**
   * Analyze time management
   * 
   * @param request - Analysis request
   * @returns Analysis response with all requested components
   */
  async analyzeTimeManagement(
    request: TimeManagementAnalysisRequest
  ): Promise<TimeManagementAnalysisResponse> {
    const startTime = Date.now();
    this.logger.info('Starting time management analysis', { 
      userId: request.userId, 
      analysisTypes: request.analysisTypes 
    });

    // Calendar analysis
    const calendarSummary = this.config.calendarAnalysis.enabled
      ? this.calendarAnalysisService.analyzeCalendar(
          request.userId,
          request.events,
          request.startDate,
          request.endDate
        )
      : {
          userId: request.userId,
          period: { start: request.startDate, end: request.endDate },
          totalEvents: request.events.length,
          totalMeetingMinutes: 0,
          totalFocusMinutes: 0,
          averageMeetingsPerDay: 0,
          averageMeetingDuration: 0,
          productivityScore: 50,
          patterns: [],
          timeBlockDistribution: {
            [TimeBlockType.FOCUS_WORK]: 0,
            [TimeBlockType.MEETING]: 0,
            [TimeBlockType.BREAK]: 0,
            [TimeBlockType.ADMIN]: 0,
            [TimeBlockType.COLLABORATION]: 0,
            [TimeBlockType.LEARNING]: 0,
            [TimeBlockType.PERSONAL]: 0,
            [TimeBlockType.BUFFER]: 0,
            [TimeBlockType.FREE]: 0
          },
          analyzedAt: new Date()
        } as CalendarAnalysisSummary;

    // Meeting optimization
    const meetingSuggestions = this.config.meetingOptimization.enabled
      ? this.meetingOptimizationService.analyzeMeetings(request.events)
      : [];

    const meetingEffectiveness = this.config.meetingOptimization.enabled
      ? this.meetingOptimizationService.analyzeMeetingEffectiveness(request.events)
      : [];

    // Task prioritization
    const taskPrioritization = request.includeTaskPrioritization && request.tasks && request.tasks.length > 0
      ? this.taskPrioritizationService.prioritizeTasks(request.tasks, request.events)
      : undefined;

    // Conflict resolution
    const conflictResult = this.config.conflictResolution.enabled
      ? this.conflictResolutionService.detectConflicts(request.events)
      : { conflicts: [], totalConflicts: 0, severeConflicts: 0, moderateConflicts: 0, minorConflicts: 0 };

    // Productivity insights
    const insights = this.config.productivityInsights.enabled
      ? this.productivityInsightsService.generateInsights(
          request.events,
          request.tasks || [],
          calendarSummary,
          meetingSuggestions,
          taskPrioritization,
          conflictResult.conflicts
        )
      : [];

    // Calculate productivity metrics
    const metrics = this.config.productivityInsights.enabled
      ? this.productivityInsightsService.calculateMetrics(
          request.events,
          request.tasks || [],
          { start: request.startDate, end: request.endDate }
        )
      : {
          userId: request.userId,
          period: { start: request.startDate, end: request.endDate },
          overallScore: calendarSummary.productivityScore,
          focusTime: { totalMinutes: calendarSummary.totalFocusMinutes, averageDailyMinutes: 0, trendPercent: 0 },
          meetings: { totalMinutes: calendarSummary.totalMeetingMinutes, averageDailyMinutes: 0, count: request.events.length, averageEffectiveness: 0 },
          tasks: { completed: 0, pending: request.tasks?.length || 0, onTimeCompletionRate: 0, estimateAccuracy: 0 },
          energyPattern: { peakHours: [], lowHours: [], averageLevel: EnergyLevel.MEDIUM },
          workLifeBalance: { averageWorkHours: 0, weekendWorkPercent: 0, afterHoursWorkPercent: 0 },
          generatedAt: new Date()
        };

    const analysisDuration = Date.now() - startTime;

    const response: TimeManagementAnalysisResponse = {
      userId: request.userId,
      calendarSummary,
      meetingSuggestions,
      meetingEffectiveness,
      taskPrioritization,
      conflicts: conflictResult.conflicts,
      insights,
      metrics,
      metadata: {
        analysisDurationMs: analysisDuration,
        eventsAnalyzed: request.events.length,
        tasksAnalyzed: request.tasks?.length || 0,
        modelsUsed: this.getModelsUsed(request),
        analyzedAt: new Date()
      }
    };

    this.logger.info('Time management analysis completed', { 
      duration: analysisDuration,
      insightsGenerated: insights.length
    });

    return response;
  }

  /**
   * Get list of models used based on request
   */
  private getModelsUsed(request: TimeManagementAnalysisRequest): string[] {
    const models: string[] = [];
    
    if (this.config.calendarAnalysis.enabled) {
      models.push('calendar-analysis');
    }
    if (this.config.meetingOptimization.enabled) {
      models.push('meeting-optimization');
    }
    if (request.includeTaskPrioritization && this.config.taskPrioritization.enabled) {
      models.push('task-prioritization');
    }
    if (this.config.conflictResolution.enabled) {
      models.push('conflict-resolution');
    }
    if (this.config.productivityInsights.enabled) {
      models.push('productivity-insights');
    }

    return models;
  }

  /**
   * Get calendar analysis service
   */
  getCalendarAnalysisService(): CalendarAnalysisService {
    return this.calendarAnalysisService;
  }

  /**
   * Get meeting optimization service
   */
  getMeetingOptimizationService(): MeetingOptimizationService {
    return this.meetingOptimizationService;
  }

  /**
   * Get task prioritization service
   */
  getTaskPrioritizationService(): TaskPrioritizationService {
    return this.taskPrioritizationService;
  }

  /**
   * Get conflict resolution service
   */
  getConflictResolutionService(): ConflictResolutionService {
    return this.conflictResolutionService;
  }

  /**
   * Get productivity insights service
   */
  getProductivityInsightsService(): ProductivityInsightsService {
    return this.productivityInsightsService;
  }

  /**
   * Get configuration
   */
  getConfig(): TimeManagementModelConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<TimeManagementModelConfig>): void {
    this.config = buildTimeManagementModelConfig(config);
    const errors = validateTimeManagementModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings after update', { errors });
    }
  }
}

/**
 * Factory function to create TimeManagementOptimizationService
 * 
 * @param config - Optional configuration overrides
 * @param logger - Optional logger instance
 * @returns TimeManagementOptimizationService instance
 */
export function createTimeManagementOptimizationService(
  config?: Partial<TimeManagementModelConfig>,
  logger?: ServiceLogger
): TimeManagementOptimizationService {
  return new TimeManagementOptimizationService(config, logger);
}
