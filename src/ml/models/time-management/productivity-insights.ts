/**
 * Casper Time Management Optimization Model - Productivity Insights
 * 
 * Generates insights from historical calendar and task data, identifies
 * productivity trends and patterns, provides recommendations for schedule
 * optimization, and tracks productivity metrics.
 * 
 * @module @casper/ml/models/time-management/productivity-insights
 */

import {
  CalendarEvent,
  Task,
  ProductivityInsight,
  ProductivityInsightType,
  ProductivityInsightsConfig,
  ProductivityMetrics,
  EnergyLevel,
  CalendarAnalysisSummary,
  MeetingSuggestion,
  TaskPrioritizationResult,
  ScheduleConflict
} from './types';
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
 * Default productivity insights configuration
 */
const DEFAULT_CONFIG: ProductivityInsightsConfig = {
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
};

/**
 * Trend analysis result
 */
interface TrendAnalysisResult {
  metric: string;
  direction: 'increasing' | 'decreasing' | 'stable';
  changePercent: number;
  significance: 'high' | 'medium' | 'low';
}

/**
 * Productivity Insights Service
 * 
 * Provides methods for generating actionable insights from
 * historical calendar and task data.
 */
export class ProductivityInsightsService {
  private config: ProductivityInsightsConfig;
  private logger: ServiceLogger;

  constructor(config?: Partial<ProductivityInsightsConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Generate productivity insights
   * 
   * @param events - Calendar events
   * @param tasks - Tasks
   * @param calendarSummary - Calendar analysis summary
   * @param meetingSuggestions - Meeting optimization suggestions
   * @param taskPrioritization - Task prioritization results
   * @param conflicts - Schedule conflicts
   * @returns Array of productivity insights
   */
  generateInsights(
    events: CalendarEvent[],
    tasks: Task[],
    calendarSummary: CalendarAnalysisSummary,
    meetingSuggestions: MeetingSuggestion[],
    taskPrioritization?: TaskPrioritizationResult,
    conflicts?: ScheduleConflict[]
  ): ProductivityInsight[] {
    this.logger.info('Generating productivity insights', {
      eventCount: events.length,
      taskCount: tasks.length
    });

    const insights: ProductivityInsight[] = [];

    // Generate insights from calendar patterns
    const calendarInsights = this.generateCalendarInsights(events, calendarSummary);
    insights.push(...calendarInsights);

    // Generate insights from meeting optimization
    const meetingInsights = this.generateMeetingInsights(events, meetingSuggestions);
    insights.push(...meetingInsights);

    // Generate insights from task data
    if (tasks.length > 0) {
      const taskInsights = this.generateTaskInsights(tasks, taskPrioritization);
      insights.push(...taskInsights);
    }

    // Generate insights from conflicts
    if (conflicts && conflicts.length > 0) {
      const conflictInsights = this.generateConflictInsights(conflicts);
      insights.push(...conflictInsights);
    }

    // Generate trend insights if historical data is available
    if (this.config.considerHistoricalPatterns) {
      const trendInsights = this.generateTrendInsights(events, tasks);
      insights.push(...trendInsights);
    }

    // Generate work-life balance insights
    const balanceInsights = this.generateWorkLifeBalanceInsights(events);
    insights.push(...balanceInsights);

    // Filter and sort insights
    const filteredInsights = insights
      .filter(i => i.relevanceScore >= this.config.minRelevanceScore)
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, this.config.maxInsights);

    this.logger.info('Productivity insights generated', {
      totalGenerated: insights.length,
      filteredCount: filteredInsights.length
    });

    return filteredInsights;
  }

  /**
   * Generate insights from calendar data
   */
  private generateCalendarInsights(
    events: CalendarEvent[],
    summary: CalendarAnalysisSummary
  ): ProductivityInsight[] {
    const insights: ProductivityInsight[] = [];

    // Peak productivity insight
    if (summary.patterns.length > 0) {
      const peakPattern = summary.patterns.find(p => p.type === ProductivityInsightType.PEAK_PRODUCTIVITY);
      if (peakPattern) {
        insights.push({
          id: `insight-peak-${Date.now()}`,
          type: ProductivityInsightType.PEAK_PRODUCTIVITY,
          title: 'Your Peak Productivity Hours',
          description: peakPattern.description,
          details: `Analysis of your calendar shows you're most productive during specific hours. Consider scheduling important work during these times.`,
          supportingData: {
            patterns: peakPattern.timePeriods,
            strength: peakPattern.strength,
            confidence: peakPattern.confidence
          },
          recommendations: [
            'Schedule deep work during your peak hours',
            'Avoid scheduling meetings during peak productivity times',
            'Use lower energy periods for administrative tasks'
          ],
          relevanceScore: peakPattern.strength,
          priority: peakPattern.strength > 0.7 ? 'high' : 'medium',
          period: summary.period,
          viewed: false,
          actedUpon: false,
          generatedAt: new Date()
        });
      }
    }

    // Focus time opportunity
    if (summary.totalFocusMinutes < summary.totalMeetingMinutes * 0.5) {
      const focusRatio = summary.totalMeetingMinutes > 0 
        ? summary.totalFocusMinutes / summary.totalMeetingMinutes 
        : 0;
      
      insights.push({
        id: `insight-focus-${Date.now()}`,
        type: ProductivityInsightType.FOCUS_TIME_OPPORTUNITY,
        title: 'Increase Your Focus Time',
        description: `Your focus time (${Math.round(summary.totalFocusMinutes / 60)}h) is less than half your meeting time (${Math.round(summary.totalMeetingMinutes / 60)}h)`,
        details: `Research shows that focused work blocks of 60-90 minutes significantly improve productivity. Your current ratio of focus time to meeting time is ${focusRatio.toFixed(2)}.`,
        supportingData: {
          focusMinutes: summary.totalFocusMinutes,
          meetingMinutes: summary.totalMeetingMinutes,
          ratio: focusRatio
        },
        recommendations: [
          'Block 2-3 hours of focus time daily',
          'Use calendar blocking for deep work',
          'Turn off notifications during focus blocks',
          'Communicate focus time to your team'
        ],
        relevanceScore: 0.85,
        priority: 'high',
        period: summary.period,
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    // Schedule optimization
    if (summary.averageMeetingsPerDay > 4) {
      insights.push({
        id: `insight-schedule-${Date.now()}`,
        type: ProductivityInsightType.SCHEDULE_OPTIMIZATION,
        title: 'Optimize Your Daily Schedule',
        description: `You average ${summary.averageMeetingsPerDay.toFixed(1)} meetings per day`,
        details: `With ${summary.averageMeetingsPerDay.toFixed(1)} meetings per day, you have limited time for focused work. Consider consolidating meetings and implementing meeting-free blocks.`,
        supportingData: {
          averageMeetingsPerDay: summary.averageMeetingsPerDay,
          averageMeetingDuration: summary.averageMeetingDuration,
          totalEvents: summary.totalEvents
        },
        recommendations: [
          'Implement meeting-free mornings or afternoons',
          'Consolidate status updates into async communication',
          'Set specific office hours for ad-hoc discussions',
          'Review recurring meetings for necessity'
        ],
        relevanceScore: 0.75,
        priority: 'high',
        period: summary.period,
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    return insights;
  }

  /**
   * Generate insights from meeting data
   */
  private generateMeetingInsights(
    events: CalendarEvent[],
    suggestions: MeetingSuggestion[]
  ): ProductivityInsight[] {
    const insights: ProductivityInsight[] = [];

    // Meeting overload insight
    const totalMeetingMinutes = events.reduce((sum, e) => {
      const start = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date!);
      const end = e.end.dateTime ? new Date(e.end.dateTime) : new Date(e.end.date!);
      return sum + (end.getTime() - start.getTime()) / (1000 * 60);
    }, 0);

    const workDays = new Set(events.map(e => {
      const start = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date!);
      return start.toISOString().split('T')[0];
    })).size;

    const avgDailyMeetingMinutes = workDays > 0 ? totalMeetingMinutes / workDays : 0;

    if (avgDailyMeetingMinutes > 180) { // More than 3 hours per day
      insights.push({
        id: `insight-meeting-overload-${Date.now()}`,
        type: ProductivityInsightType.MEETING_OVERLOAD,
        title: 'Meeting Overload Detected',
        description: `You spend an average of ${Math.round(avgDailyMeetingMinutes / 60)} hours per day in meetings`,
        details: `Your meeting load is significantly above the recommended maximum of 2 hours per day. This leaves limited time for focused work and can lead to meeting fatigue.`,
        supportingData: {
          avgDailyMeetingMinutes,
          totalMeetingMinutes,
          workDays,
          meetingCount: events.length
        },
        recommendations: [
          'Implement a "no-meeting Wednesday" policy',
          'Convert status updates to written reports',
          'Use async communication for information sharing',
          'Decline meetings where your presence is not essential'
        ],
        relevanceScore: 0.9,
        priority: 'urgent',
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    // Meeting optimization potential
    if (suggestions.length > 0) {
      const totalPotentialSavings = suggestions.reduce((sum, s) => sum + s.timeSavingsMinutes, 0);
      
      insights.push({
        id: `insight-meeting-opt-${Date.now()}`,
        type: ProductivityInsightType.SCHEDULE_OPTIMIZATION,
        title: 'Meeting Optimization Opportunities',
        description: `You could save ${Math.round(totalPotentialSavings / 60)} hours per week by optimizing meetings`,
        details: `Analysis of your meetings reveals ${suggestions.length} optimization opportunities including shorter meetings, async conversions, and better scheduling.`,
        supportingData: {
          suggestionCount: suggestions.length,
          totalPotentialSavings,
          topSuggestions: suggestions.slice(0, 3).map(s => ({
            title: s.title,
            savings: s.timeSavingsMinutes
          }))
        },
        recommendations: suggestions.slice(0, 3).map(s => s.description),
        relevanceScore: Math.min(1, totalPotentialSavings / 300),
        priority: totalPotentialSavings > 120 ? 'high' : 'medium',
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    return insights;
  }

  /**
   * Generate insights from task data
   */
  private generateTaskInsights(
    tasks: Task[],
    taskPrioritization?: TaskPrioritizationResult
  ): ProductivityInsight[] {
    const insights: ProductivityInsight[] = [];

    const pendingTasks = tasks.filter(t => t.status === 'pending');
    const completedTasks = tasks.filter(t => t.status === 'completed');
    const overdueTasks = pendingTasks.filter(t => t.deadline && t.deadline < new Date());

    // Task completion rate
    if (completedTasks.length > 0 || pendingTasks.length > 0) {
      const totalTasks = completedTasks.length + pendingTasks.length;
      const completionRate = totalTasks > 0 ? completedTasks.length / totalTasks : 0;

      insights.push({
        id: `insight-task-completion-${Date.now()}`,
        type: ProductivityInsightType.TREND_OBSERVATION,
        title: 'Task Completion Rate',
        description: `You've completed ${completedTasks.length} of ${totalTasks} tasks (${Math.round(completionRate * 100)}%)`,
        details: completionRate >= 0.8 
          ? 'Great job staying on top of your tasks!'
          : completionRate >= 0.6
            ? 'Consider improving your task management workflow.'
            : 'Your task completion rate is below optimal. Review your workload and priorities.',
        supportingData: {
          completed: completedTasks.length,
          pending: pendingTasks.length,
          overdue: overdueTasks.length,
          completionRate
        },
        recommendations: completionRate < 0.7 ? [
          'Review and reprioritize your task list',
          'Break large tasks into smaller, manageable chunks',
          'Set realistic deadlines',
          'Consider delegating or deferring low-priority tasks'
        ] : [
          'Maintain your current task management approach',
          'Consider taking on additional responsibilities'
        ],
        relevanceScore: 0.7,
        priority: completionRate < 0.5 ? 'high' : 'medium',
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    // Overdue tasks insight
    if (overdueTasks.length > 0) {
      insights.push({
        id: `insight-overdue-${Date.now()}`,
        type: ProductivityInsightType.TIME_WASTE,
        title: 'Overdue Tasks Need Attention',
        description: `You have ${overdueTasks.length} overdue task(s)`,
        details: `Overdue tasks can create stress and impact your productivity. Review these tasks and either complete them, reschedule, or cancel if no longer relevant.`,
        supportingData: {
          overdueCount: overdueTasks.length,
          overdueTasks: overdueTasks.slice(0, 5).map(t => ({
            title: t.title,
            deadline: t.deadline?.toISOString(),
            priority: t.priority
          }))
        },
        recommendations: [
          'Review overdue tasks and update their status',
          'Reschedule tasks with realistic deadlines',
          'Cancel tasks that are no longer relevant',
          'Break large overdue tasks into smaller steps'
        ],
        relevanceScore: 0.85,
        priority: overdueTasks.length > 3 ? 'urgent' : 'high',
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    return insights;
  }

  /**
   * Generate insights from conflicts
   */
  private generateConflictInsights(conflicts: ScheduleConflict[]): ProductivityInsight[] {
    const insights: ProductivityInsight[] = [];

    if (conflicts.length > 0) {
      const severeConflicts = conflicts.filter(c => c.severity === 'severe' || c.severity === 'critical');
      
      insights.push({
        id: `insight-conflicts-${Date.now()}`,
        type: ProductivityInsightType.SCHEDULE_OPTIMIZATION,
        title: 'Schedule Conflicts Detected',
        description: `You have ${conflicts.length} scheduling conflict(s), ${severeConflicts.length} of which are severe`,
        details: `Scheduling conflicts can cause stress and reduce productivity. Review and resolve these conflicts to maintain a smooth schedule.`,
        supportingData: {
          totalConflicts: conflicts.length,
          severeConflicts: severeConflicts.length,
          conflicts: conflicts.slice(0, 3).map(c => ({
            description: c.description,
            severity: c.severity
          }))
        },
        recommendations: [
          'Review and resolve scheduling conflicts promptly',
          'Set up buffer time between meetings',
          'Use calendar tools to check availability before scheduling',
          'Consider auto-resolving minor conflicts'
        ],
        relevanceScore: 0.8,
        priority: severeConflicts.length > 0 ? 'high' : 'medium',
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    return insights;
  }

  /**
   * Generate trend insights
   */
  private generateTrendInsights(events: CalendarEvent[], tasks: Task[]): ProductivityInsight[] {
    const insights: ProductivityInsight[] = [];

    // Analyze meeting trend
    const eventsByWeek = this.groupEventsByWeek(events);
    if (eventsByWeek.length >= 2) {
      const firstHalf = eventsByWeek.slice(0, Math.floor(eventsByWeek.length / 2));
      const secondHalf = eventsByWeek.slice(Math.floor(eventsByWeek.length / 2));

      const firstHalfAvg = firstHalf.reduce((sum, w) => sum + w.count, 0) / firstHalf.length;
      const secondHalfAvg = secondHalf.reduce((sum, w) => sum + w.count, 0) / secondHalf.length;

      const changePercent = firstHalfAvg > 0 ? ((secondHalfAvg - firstHalfAvg) / firstHalfAvg) * 100 : 0;

      if (Math.abs(changePercent) > 10) {
        insights.push({
          id: `insight-trend-${Date.now()}`,
          type: ProductivityInsightType.TREND_OBSERVATION,
          title: changePercent > 0 ? 'Increasing Meeting Load' : 'Decreasing Meeting Load',
          description: `Your meeting volume has ${changePercent > 0 ? 'increased' : 'decreased'} by ${Math.abs(Math.round(changePercent))}%`,
          details: changePercent > 0 
            ? 'Your meeting load is trending upward. Consider implementing meeting guidelines to prevent overload.'
            : 'Your meeting load is decreasing, which may indicate more focus time available.',
          supportingData: {
            changePercent,
            firstHalfAvg,
            secondHalfAvg
          },
          recommendations: changePercent > 0 ? [
            'Review new meeting requests carefully',
            'Implement meeting-free days',
            'Consider declining non-essential meetings'
          ] : [
            'Use the additional time for focused work',
            'Review task backlog for items to tackle'
          ],
          relevanceScore: Math.min(1, Math.abs(changePercent) / 50),
          priority: changePercent > 20 ? 'high' : 'medium',
          viewed: false,
          actedUpon: false,
          generatedAt: new Date()
        });
      }
    }

    return insights;
  }

  /**
   * Group events by week
   */
  private groupEventsByWeek(events: CalendarEvent[]): { week: string; count: number; minutes: number }[] {
    const weeks = new Map<string, { count: number; minutes: number }>();

    for (const event of events) {
      const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
      const weekStart = new Date(start);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      const weekKey = weekStart.toISOString().split('T')[0];

      if (!weeks.has(weekKey)) {
        weeks.set(weekKey, { count: 0, minutes: 0 });
      }

      const weekData = weeks.get(weekKey)!;
      weekData.count++;

      const end = event.end.dateTime ? new Date(event.end.dateTime) : new Date(event.end.date!);
      weekData.minutes += (end.getTime() - start.getTime()) / (1000 * 60);
    }

    return Array.from(weeks.entries())
      .map(([week, data]) => ({ week, count: data.count, minutes: data.minutes }))
      .sort((a, b) => a.week.localeCompare(b.week));
  }

  /**
   * Generate work-life balance insights
   */
  private generateWorkLifeBalanceInsights(events: CalendarEvent[]): ProductivityInsight[] {
    const insights: ProductivityInsight[] = [];

    // Check for after-hours work
    const afterHoursEvents = events.filter(e => {
      const start = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date!);
      const hour = start.getHours();
      return hour < 8 || hour >= 18;
    });

    if (afterHoursEvents.length > events.length * 0.2) {
      const afterHoursPercent = (afterHoursEvents.length / events.length) * 100;
      
      insights.push({
        id: `insight-afterhours-${Date.now()}`,
        type: ProductivityInsightType.WORK_LIFE_BALANCE,
        title: 'After-Hours Work Detected',
        description: `${Math.round(afterHoursPercent)}% of your events are outside regular work hours`,
        details: `Working outside of regular hours can lead to burnout. Consider setting boundaries and protecting your personal time.`,
        supportingData: {
          afterHoursCount: afterHoursEvents.length,
          totalCount: events.length,
          afterHoursPercent
        },
        recommendations: [
          'Set clear work hours and communicate them to your team',
          'Avoid scheduling meetings before 8 AM or after 6 PM',
          'Use "do not disturb" mode outside work hours',
          'Take regular breaks and use your vacation time'
        ],
        relevanceScore: 0.8,
        priority: afterHoursPercent > 30 ? 'high' : 'medium',
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    // Check for weekend work
    const weekendEvents = events.filter(e => {
      const start = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date!);
      return start.getDay() === 0 || start.getDay() === 6;
    });

    if (weekendEvents.length > 0) {
      insights.push({
        id: `insight-weekend-${Date.now()}`,
        type: ProductivityInsightType.WORK_LIFE_BALANCE,
        title: 'Weekend Work Detected',
        description: `You have ${weekendEvents.length} event(s) scheduled on weekends`,
        details: `Regular weekend work can impact work-life balance and lead to burnout. Consider whether these events are truly necessary.`,
        supportingData: {
          weekendCount: weekendEvents.length,
          weekendEvents: weekendEvents.slice(0, 3).map(e => ({
            summary: e.summary,
            date: e.start.dateTime || e.start.date
          }))
        },
        recommendations: [
          'Respect your weekends as personal time',
          'Move non-urgent weekend events to weekdays',
          'If weekend work is necessary, ensure adequate rest',
          'Consider if weekend events can be async'
        ],
        relevanceScore: 0.7,
        priority: weekendEvents.length > 2 ? 'high' : 'medium',
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    return insights;
  }

  /**
   * Calculate productivity metrics
   * 
   * @param events - Calendar events
   * @param tasks - Tasks
   * @param period - Measurement period
   * @returns Productivity metrics
   */
  calculateMetrics(
    events: CalendarEvent[],
    tasks: Task[],
    period: { start: Date; end: Date }
  ): ProductivityMetrics {
    const totalMinutes = (period.end.getTime() - period.start.getTime()) / (1000 * 60);
    const workDays = this.getBusinessDays(period.start, period.end).length;

    // Calculate meeting metrics
    const meetingEvents = events.filter(e => e.attendees && e.attendees.length > 0);
    const totalMeetingMinutes = meetingEvents.reduce((sum, e) => {
      const start = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date!);
      const end = e.end.dateTime ? new Date(e.end.dateTime) : new Date(e.end.date!);
      return sum + (end.getTime() - start.getTime()) / (1000 * 60);
    }, 0);

    // Calculate focus time
    const focusTimeMinutes = Math.max(0, totalMinutes * 0.6 - totalMeetingMinutes); // Estimate

    // Calculate task metrics
    const completedTasks = tasks.filter(t => t.status === 'completed');
    const pendingTasks = tasks.filter(t => t.status === 'pending');

    // Calculate energy pattern (simplified)
    const hourlyProductivity = this.calculateHourlyProductivity(events);
    const peakHours = hourlyProductivity
      .filter(h => h.score > 70)
      .map(h => h.hour);
    const lowHours = hourlyProductivity
      .filter(h => h.score < 40)
      .map(h => h.hour);

    // Calculate work-life balance
    const afterHoursEvents = events.filter(e => {
      const start = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date!);
      return start.getHours() < 8 || start.getHours() >= 18;
    });

    const weekendEvents = events.filter(e => {
      const start = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date!);
      return start.getDay() === 0 || start.getDay() === 6;
    });

    const metrics: ProductivityMetrics = {
      userId: '',
      period,
      overallScore: this.calculateOverallScore(events, tasks),
      focusTime: {
        totalMinutes: focusTimeMinutes,
        averageDailyMinutes: workDays > 0 ? focusTimeMinutes / workDays : 0,
        trendPercent: 0 // Would need historical comparison
      },
      meetings: {
        totalMinutes: totalMeetingMinutes,
        averageDailyMinutes: workDays > 0 ? totalMeetingMinutes / workDays : 0,
        count: meetingEvents.length,
        averageEffectiveness: 65 // Simplified
      },
      tasks: {
        completed: completedTasks.length,
        pending: pendingTasks.length,
        onTimeCompletionRate: this.calculateOnTimeRate(tasks),
        estimateAccuracy: 0.8 // Simplified
      },
      energyPattern: {
        peakHours,
        lowHours,
        averageLevel: this.calculateAverageEnergyLevel(hourlyProductivity)
      },
      workLifeBalance: {
        averageWorkHours: workDays > 0 ? totalMinutes / workDays / 60 : 0,
        weekendWorkPercent: events.length > 0 ? (weekendEvents.length / events.length) * 100 : 0,
        afterHoursWorkPercent: events.length > 0 ? (afterHoursEvents.length / events.length) * 100 : 0
      },
      generatedAt: new Date()
    };

    return metrics;
  }

  /**
   * Calculate hourly productivity
   */
  private calculateHourlyProductivity(events: CalendarEvent[]): { hour: number; score: number }[] {
    const hourlyData: Record<number, number[]> = {};

    for (const event of events) {
      const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
      const hour = start.getHours();
      if (!hourlyData[hour]) hourlyData[hour] = [];
      
      // Score based on meeting effectiveness factors
      let score = 50;
      if (event.description && event.description.length > 20) score += 10;
      if (event.attendees && event.attendees.length <= 5) score += 10;
      hourlyData[hour].push(score);
    }

    return Object.entries(hourlyData).map(([hour, scores]) => ({
      hour: parseInt(hour, 10),
      score: scores.reduce((a, b) => a + b, 0) / scores.length
    }));
  }

  /**
   * Calculate average energy level
   */
  private calculateAverageEnergyLevel(hourlyData: { hour: number; score: number }[]): EnergyLevel {
    if (hourlyData.length === 0) return EnergyLevel.MEDIUM;
    
    const avgScore = hourlyData.reduce((sum, h) => sum + h.score, 0) / hourlyData.length;
    
    if (avgScore >= 75) return EnergyLevel.HIGH;
    if (avgScore >= 55) return EnergyLevel.MEDIUM;
    return EnergyLevel.LOW;
  }

  /**
   * Calculate on-time completion rate
   */
  private calculateOnTimeRate(tasks: Task[]): number {
    const completedWithDeadline = tasks.filter(t => t.status === 'completed' && t.deadline);
    if (completedWithDeadline.length === 0) return 0;

    const onTime = completedWithDeadline.filter(t => {
      // Simplified - would need actual completion date
      return true;
    }).length;

    return onTime / completedWithDeadline.length;
  }

  /**
   * Calculate overall productivity score
   */
  private calculateOverallScore(events: CalendarEvent[], tasks: Task[]): number {
    let score = 50;

    // Meeting ratio factor
    const totalMeetingMinutes = events.reduce((sum, e) => {
      const start = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date!);
      const end = e.end.dateTime ? new Date(e.end.dateTime) : new Date(e.end.date!);
      return sum + (end.getTime() - start.getTime()) / (1000 * 60);
    }, 0);

    const workDays = new Set(events.map(e => {
      const start = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date!);
      return start.toISOString().split('T')[0];
    })).size;

    const dailyMeetingMinutes = workDays > 0 ? totalMeetingMinutes / workDays : 0;
    if (dailyMeetingMinutes < 120) score += 15;
    else if (dailyMeetingMinutes < 180) score += 5;
    else if (dailyMeetingMinutes < 240) score -= 5;
    else score -= 15;

    // Task completion factor
    const completedTasks = tasks.filter(t => t.status === 'completed').length;
    const totalTasks = tasks.length;
    if (totalTasks > 0) {
      const completionRate = completedTasks / totalTasks;
      score += completionRate * 20;
    }

    return Math.min(100, Math.max(0, Math.round(score)));
  }

  /**
   * Get business days between two dates
   */
  private getBusinessDays(startDate: Date, endDate: Date): Date[] {
    const days: Date[] = [];
    const current = new Date(startDate);

    while (current <= endDate) {
      const dayOfWeek = current.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        days.push(new Date(current));
      }
      current.setDate(current.getDate() + 1);
    }

    return days;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<ProductivityInsightsConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): ProductivityInsightsConfig {
    return { ...this.config };
  }
}

/**
 * Factory function to create ProductivityInsightsService
 * 
 * @param config - Optional configuration overrides
 * @param logger - Optional logger instance
 * @returns ProductivityInsightsService instance
 */
export function createProductivityInsightsService(
  config?: Partial<ProductivityInsightsConfig>,
  logger?: ServiceLogger
): ProductivityInsightsService {
  return new ProductivityInsightsService(config, logger);
}
