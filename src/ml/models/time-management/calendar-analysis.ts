/**
 * Casper Time Management Optimization Model - Calendar Analysis
 * 
 * Analyzes calendar data to identify productivity patterns, track meeting
 * frequency, duration, and timing, identify optimal work blocks and focus
 * time, and detect productivity trends over time.
 * 
 * @module @casper/ml/models/time-management/calendar-analysis
 */

import {
  CalendarEvent,
  CalendarGranularity,
  CalendarTimeBlock,
  CalendarAnalysisSummary,
  ProductivityPattern,
  ProductivityInsightType,
  TimeBlockType,
  ProductivityLevel,
  EnergyLevel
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
 * Calendar analysis configuration
 */
export interface CalendarAnalysisConfig {
  /** Pattern detection sensitivity (0-1) */
  patternSensitivity: number;
  /** Minimum events required for analysis */
  minEventsForAnalysis: number;
  /** Consider recurring events */
  considerRecurringEvents: boolean;
  /** Track productivity trends */
  trackProductivityTrends: boolean;
  /** Trend analysis window in days */
  trendAnalysisWindow: number;
  /** Default granularity */
  defaultGranularity: CalendarGranularity;
}

/**
 * Default calendar analysis configuration
 */
const DEFAULT_CONFIG: CalendarAnalysisConfig = {
  patternSensitivity: 0.7,
  minEventsForAnalysis: 5,
  considerRecurringEvents: true,
  trackProductivityTrends: true,
  trendAnalysisWindow: 30,
  defaultGranularity: CalendarGranularity.DAILY
};

/**
 * Hourly productivity distribution
 */
interface HourlyDistribution {
  hour: number;
  meetingCount: number;
  focusMinutes: number;
  busyMinutes: number;
  productivityScore: number;
}

/**
 * Daily productivity metrics
 */
interface DailyMetrics {
  date: Date;
  totalMeetings: number;
  totalMeetingMinutes: number;
  totalFocusMinutes: number;
  totalBusyMinutes: number;
  productivityScore: number;
  energyLevel: EnergyLevel;
  productivityLevel: ProductivityLevel;
}

/**
 * Calendar Analysis Service
 * 
 * Provides methods for analyzing calendar data to identify productivity
 * patterns and optimize time management.
 */
export class CalendarAnalysisService {
  private config: CalendarAnalysisConfig;
  private logger: ServiceLogger;

  constructor(config?: Partial<CalendarAnalysisConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Analyze calendar events for productivity patterns
   * 
   * @param userId - User ID
   * @param events - Calendar events to analyze
   * @param startDate - Analysis period start
   * @param endDate - Analysis period end
   * @returns Calendar analysis summary
   */
  analyzeCalendar(
    userId: string,
    events: CalendarEvent[],
    startDate: Date,
    endDate: Date
  ): CalendarAnalysisSummary {
    this.logger.info('Starting calendar analysis', {
      userId,
      eventCount: events.length,
      period: { start: startDate, end: endDate }
    });

    // Filter events within the analysis period
    const filteredEvents = this.filterEventsByPeriod(events, startDate, endDate);

    if (filteredEvents.length < this.config.minEventsForAnalysis) {
      this.logger.warn('Insufficient events for meaningful analysis', {
        eventCount: filteredEvents.length,
        minimum: this.config.minEventsForAnalysis
      });
    }

    // Calculate time blocks
    const timeBlocks = this.calculateTimeBlocks(filteredEvents, startDate, endDate);

    // Calculate metrics
    const totalMeetingMinutes = this.calculateTotalMeetingMinutes(filteredEvents);
    const totalFocusMinutes = this.calculateTotalFocusMinutes(timeBlocks);
    const averageMeetingsPerDay = this.calculateAverageMeetingsPerDay(filteredEvents, startDate, endDate);
    const averageMeetingDuration = this.calculateAverageMeetingDuration(filteredEvents);

    // Detect productivity patterns
    const patterns = this.detectProductivityPatterns(filteredEvents, timeBlocks);

    // Calculate time block distribution
    const timeBlockDistribution = this.calculateTimeBlockDistribution(timeBlocks);

    // Calculate overall productivity score
    const productivityScore = this.calculateProductivityScore(
      filteredEvents,
      timeBlocks,
      startDate,
      endDate
    );

    const summary: CalendarAnalysisSummary = {
      userId,
      period: { start: startDate, end: endDate },
      totalEvents: filteredEvents.length,
      totalMeetingMinutes,
      totalFocusMinutes,
      averageMeetingsPerDay,
      averageMeetingDuration,
      productivityScore,
      patterns,
      timeBlockDistribution,
      analyzedAt: new Date()
    };

    this.logger.info('Calendar analysis completed', {
      totalEvents: filteredEvents.length,
      patternsDetected: patterns.length,
      productivityScore
    });

    return summary;
  }

  /**
   * Filter events by analysis period
   */
  private filterEventsByPeriod(
    events: CalendarEvent[],
    startDate: Date,
    endDate: Date
  ): CalendarEvent[] {
    return events.filter(event => {
      const eventStart = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
      const eventEnd = event.end.dateTime ? new Date(event.end.dateTime) : new Date(event.end.date!);
      return eventStart >= startDate && eventStart <= endDate && event.status !== 'cancelled';
    });
  }

  /**
   * Calculate time blocks from events
   */
  private calculateTimeBlocks(
    events: CalendarEvent[],
    startDate: Date,
    endDate: Date
  ): CalendarTimeBlock[] {
    const blocks: CalendarTimeBlock[] = [];

    // Create meeting blocks from events
    for (const event of events) {
      const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
      const end = event.end.dateTime ? new Date(event.end.dateTime) : new Date(event.end.date!);

      blocks.push({
        start,
        end,
        type: TimeBlockType.MEETING,
        eventId: event.id,
        title: event.summary,
        productivityScore: this.estimateMeetingProductivity(event)
      });
    }

    // Sort blocks by start time
    blocks.sort((a, b) => a.start.getTime() - b.start.getTime());

    // Calculate free/focus blocks between meetings
    const filledBlocks = this.calculateFreeBlocks(blocks, startDate, endDate);

    return filledBlocks;
  }

  /**
   * Calculate free blocks between meetings
   */
  private calculateFreeBlocks(
    meetingBlocks: CalendarTimeBlock[],
    startDate: Date,
    endDate: Date
  ): CalendarTimeBlock[] {
    const allBlocks: CalendarTimeBlock[] = [...meetingBlocks];
    
    // Group blocks by day
    const blocksByDay = this.groupBlocksByDay(meetingBlocks);

    for (const [dateStr, dayBlocks] of Object.entries(blocksByDay)) {
      const dayStart = new Date(dateStr);
      dayStart.setHours(8, 0, 0, 0); // Work day starts at 8 AM
      const dayEnd = new Date(dateStr);
      dayEnd.setHours(18, 0, 0, 0); // Work day ends at 6 PM

      // Sort day blocks
      dayBlocks.sort((a, b) => a.start.getTime() - b.start.getTime());

      // Find gaps between meetings
      let currentTime = dayStart;

      for (const block of dayBlocks) {
        if (block.start > currentTime) {
          const gapMinutes = (block.start.getTime() - currentTime.getTime()) / (1000 * 60);
          
          if (gapMinutes >= 30) {
            allBlocks.push({
              start: new Date(currentTime),
              end: new Date(block.start),
              type: gapMinutes >= 60 ? TimeBlockType.FOCUS_WORK : TimeBlockType.BUFFER,
              productivityScore: this.calculateFocusProductivityScore(currentTime, block.start)
            });
          }
        }
        currentTime = new Date(Math.max(currentTime.getTime(), block.end.getTime()));
      }

      // Add end-of-day free block
      if (currentTime < dayEnd) {
        allBlocks.push({
          start: new Date(currentTime),
          end: new Date(dayEnd),
          type: TimeBlockType.FREE,
          productivityScore: 50
        });
      }
    }

    return allBlocks.sort((a, b) => a.start.getTime() - b.start.getTime());
  }

  /**
   * Group blocks by day
   */
  private groupBlocksByDay(blocks: CalendarTimeBlock[]): Record<string, CalendarTimeBlock[]> {
    const grouped: Record<string, CalendarTimeBlock[]> = {};

    for (const block of blocks) {
      const dateStr = block.start.toISOString().split('T')[0];
      if (!grouped[dateStr]) {
        grouped[dateStr] = [];
      }
      grouped[dateStr].push(block);
    }

    return grouped;
  }

  /**
   * Calculate focus time productivity score
   */
  private calculateFocusProductivityScore(start: Date, end: Date): number {
    const durationMinutes = (end.getTime() - start.getTime()) / (1000 * 60);
    const startHour = start.getHours();

    // Base score on duration
    let score = 50;
    
    // Longer blocks are more productive
    if (durationMinutes >= 90) score += 20;
    else if (durationMinutes >= 60) score += 15;
    else if (durationMinutes >= 45) score += 10;
    else if (durationMinutes >= 30) score += 5;

    // Morning hours (8-11) are typically more productive
    if (startHour >= 8 && startHour < 11) score += 15;
    else if (startHour >= 11 && startHour < 14) score += 5;
    else if (startHour >= 14 && startHour < 16) score += 10;
    else if (startHour >= 16) score -= 5;

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Estimate meeting productivity/effectiveness
   */
  private estimateMeetingProductivity(event: CalendarEvent): number {
    let score = 50;

    const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
    const end = event.end.dateTime ? new Date(event.end.dateTime) : new Date(event.end.date!);
    const durationMinutes = (end.getTime() - start.getTime()) / (1000 * 60);

    // Optimal meeting durations
    if (durationMinutes <= 30) score += 15;
    else if (durationMinutes <= 45) score += 10;
    else if (durationMinutes <= 60) score += 5;
    else if (durationMinutes > 90) score -= 10;
    else if (durationMinutes > 120) score -= 20;

    // Morning meetings tend to be more effective
    const startHour = start.getHours();
    if (startHour >= 9 && startHour < 11) score += 10;
    else if (startHour >= 14 && startHour < 16) score += 5;
    else if (startHour >= 16) score -= 10;

    // Has description/agenda
    if (event.description && event.description.length > 20) score += 10;

    // Fewer attendees often means more focused
    const attendeeCount = event.attendees?.length || 0;
    if (attendeeCount <= 3) score += 10;
    else if (attendeeCount <= 6) score += 5;
    else if (attendeeCount > 10) score -= 5;

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Calculate total meeting minutes
   */
  private calculateTotalMeetingMinutes(events: CalendarEvent[]): number {
    return events.reduce((total, event) => {
      const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
      const end = event.end.dateTime ? new Date(event.end.dateTime) : new Date(event.end.date!);
      return total + (end.getTime() - start.getTime()) / (1000 * 60);
    }, 0);
  }

  /**
   * Calculate total focus minutes
   */
  private calculateTotalFocusMinutes(blocks: CalendarTimeBlock[]): number {
    return blocks
      .filter(block => block.type === TimeBlockType.FOCUS_WORK)
      .reduce((total, block) => {
        return total + (block.end.getTime() - block.start.getTime()) / (1000 * 60);
      }, 0);
  }

  /**
   * Calculate average meetings per day
   */
  private calculateAverageMeetingsPerDay(
    events: CalendarEvent[],
    startDate: Date,
    endDate: Date
  ): number {
    const days = this.getBusinessDays(startDate, endDate);
    if (days.length === 0) return 0;

    // Group events by day
    const eventsByDay = new Map<string, number>();
    for (const event of events) {
      const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
      const dayStr = start.toISOString().split('T')[0];
      eventsByDay.set(dayStr, (eventsByDay.get(dayStr) || 0) + 1);
    }

    return events.length / days.length;
  }

  /**
   * Calculate average meeting duration
   */
  private calculateAverageMeetingDuration(events: CalendarEvent[]): number {
    if (events.length === 0) return 0;
    const totalMinutes = this.calculateTotalMeetingMinutes(events);
    return totalMinutes / events.length;
  }

  /**
   * Get business days between two dates
   */
  private getBusinessDays(startDate: Date, endDate: Date): Date[] {
    const days: Date[] = [];
    const current = new Date(startDate);

    while (current <= endDate) {
      const dayOfWeek = current.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Skip weekends
        days.push(new Date(current));
      }
      current.setDate(current.getDate() + 1);
    }

    return days;
  }

  /**
   * Detect productivity patterns from calendar data
   */
  private detectProductivityPatterns(
    events: CalendarEvent[],
    blocks: CalendarTimeBlock[]
  ): ProductivityPattern[] {
    const patterns: ProductivityPattern[] = [];

    // Detect peak productivity hours
    const peakProductivity = this.detectPeakProductivityHours(blocks);
    if (peakProductivity) patterns.push(peakProductivity);

    // Detect meeting overload patterns
    const meetingOverload = this.detectMeetingOverloadPattern(events);
    if (meetingOverload) patterns.push(meetingOverload);

    // Detect focus time patterns
    const focusTimePattern = this.detectFocusTimePattern(blocks);
    if (focusTimePattern) patterns.push(focusTimePattern);

    // Detect day-of-week patterns
    const dayOfWeekPattern = this.detectDayOfWeekPattern(events, blocks);
    if (dayOfWeekPattern) patterns.push(dayOfWeekPattern);

    // Detect energy patterns
    const energyPattern = this.detectEnergyPattern(blocks);
    if (energyPattern) patterns.push(energyPattern);

    return patterns;
  }

  /**
   * Detect peak productivity hours
   */
  private detectPeakProductivityHours(blocks: CalendarTimeBlock[]): ProductivityPattern | null {
    const hourlyData: HourlyDistribution[] = [];

    for (let hour = 0; hour < 24; hour++) {
      const hourBlocks = blocks.filter(block => block.start.getHours() === hour);
      const totalFocusMinutes = hourBlocks
        .filter(b => b.type === TimeBlockType.FOCUS_WORK)
        .reduce((sum, b) => sum + (b.end.getTime() - b.start.getTime()) / (1000 * 60), 0);
      
      const avgProductivity = hourBlocks.length > 0
        ? hourBlocks.reduce((sum, b) => sum + (b.productivityScore || 50), 0) / hourBlocks.length
        : 50;

      hourlyData.push({
        hour,
        meetingCount: hourBlocks.filter(b => b.type === TimeBlockType.MEETING).length,
        focusMinutes: totalFocusMinutes,
        busyMinutes: hourBlocks.reduce((sum, b) => sum + (b.end.getTime() - b.start.getTime()) / (1000 * 60), 0),
        productivityScore: avgProductivity
      });
    }

    // Find peak hours (top 3 productivity scores)
    const sortedHours = [...hourlyData].sort((a, b) => b.productivityScore - a.productivityScore);
    const peakHours = sortedHours.slice(0, 3).filter(h => h.productivityScore > 60);

    if (peakHours.length === 0) return null;

    return {
      id: `peak-productivity-${Date.now()}`,
      name: 'Peak Productivity Hours',
      description: `Your most productive hours are ${peakHours.map(h => `${h.hour}:00`).join(', ')}`,
      type: ProductivityInsightType.PEAK_PRODUCTIVITY,
      strength: peakHours[0].productivityScore / 100,
      confidence: 0.75,
      timePeriods: peakHours.map(h => ({
        hourOfDay: h.hour,
        timeRange: { start: `${h.hour}:00`, end: `${h.hour + 1}:00` }
      })),
      supportingData: peakHours.map(h => h.productivityScore),
      detectedAt: new Date()
    };
  }

  /**
   * Detect meeting overload pattern
   */
  private detectMeetingOverloadPattern(events: CalendarEvent[]): ProductivityPattern | null {
    if (events.length === 0) return null;

    const totalMeetingMinutes = this.calculateTotalMeetingMinutes(events);
    const totalWorkMinutes = events.length > 0 ? this.estimateTotalWorkMinutes(events) : 0;
    const meetingRatio = totalWorkMinutes > 0 ? totalMeetingMinutes / totalWorkMinutes : 0;

    if (meetingRatio < 0.5) return null;

    return {
      id: `meeting-overload-${Date.now()}`,
      name: 'Meeting Overload Detected',
      description: `Meetings occupy ${Math.round(meetingRatio * 100)}% of your work time`,
      type: ProductivityInsightType.MEETING_OVERLOAD,
      strength: meetingRatio,
      confidence: 0.8,
      timePeriods: [],
      supportingData: [totalMeetingMinutes, totalWorkMinutes, meetingRatio],
      detectedAt: new Date()
    };
  }

  /**
   * Estimate total work minutes from events
   */
  private estimateTotalWorkMinutes(events: CalendarEvent[]): number {
    const days = new Set<string>();
    for (const event of events) {
      const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
      days.add(start.toISOString().split('T')[0]);
    }
    // Assume 8-hour work day
    return days.size * 8 * 60;
  }

  /**
   * Detect focus time pattern
   */
  private detectFocusTimePattern(blocks: CalendarTimeBlock[]): ProductivityPattern | null {
    const focusBlocks = blocks.filter(b => b.type === TimeBlockType.FOCUS_WORK);
    
    if (focusBlocks.length < 3) return null;

    const totalFocusMinutes = focusBlocks.reduce(
      (sum, b) => sum + (b.end.getTime() - b.start.getTime()) / (1000 * 60), 0
    );

    const avgFocusBlockDuration = totalFocusMinutes / focusBlocks.length;

    return {
      id: `focus-time-${Date.now()}`,
      name: 'Focus Time Pattern',
      description: `You have ${Math.round(totalFocusMinutes / 60)} hours of focus time in ${focusBlocks.length} blocks`,
      type: ProductivityInsightType.FOCUS_TIME_OPPORTUNITY,
      strength: Math.min(1, avgFocusBlockDuration / 90), // Normalize to 90 min ideal
      confidence: 0.7,
      timePeriods: focusBlocks.slice(0, 5).map(b => ({
        timeRange: {
          start: `${b.start.getHours()}:${String(b.start.getMinutes()).padStart(2, '0')}`,
          end: `${b.end.getHours()}:${String(b.end.getMinutes()).padStart(2, '0')}`
        }
      })),
      supportingData: focusBlocks.map(b => (b.end.getTime() - b.start.getTime()) / (1000 * 60)),
      detectedAt: new Date()
    };
  }

  /**
   * Detect day-of-week patterns
   */
  private detectDayOfWeekPattern(
    events: CalendarEvent[],
    blocks: CalendarTimeBlock[]
  ): ProductivityPattern | null {
    const dayMetrics: Record<number, { meetings: number; focusMinutes: number; productivity: number[] }> = {
      0: { meetings: 0, focusMinutes: 0, productivity: [] },
      1: { meetings: 0, focusMinutes: 0, productivity: [] },
      2: { meetings: 0, focusMinutes: 0, productivity: [] },
      3: { meetings: 0, focusMinutes: 0, productivity: [] },
      4: { meetings: 0, focusMinutes: 0, productivity: [] },
      5: { meetings: 0, focusMinutes: 0, productivity: [] },
      6: { meetings: 0, focusMinutes: 0, productivity: [] }
    };

    for (const event of events) {
      const start = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
      const dayOfWeek = start.getDay();
      dayMetrics[dayOfWeek].meetings++;
    }

    for (const block of blocks) {
      const dayOfWeek = block.start.getDay();
      if (block.type === TimeBlockType.FOCUS_WORK) {
        dayMetrics[dayOfWeek].focusMinutes += (block.end.getTime() - block.start.getTime()) / (1000 * 60);
      }
      dayMetrics[dayOfWeek].productivity.push(block.productivityScore || 50);
    }

    // Find the most productive day
    let bestDay = 1;
    let bestScore = 0;
    for (const [day, metrics] of Object.entries(dayMetrics)) {
      const avgProductivity = metrics.productivity.length > 0
        ? metrics.productivity.reduce((a, b) => a + b, 0) / metrics.productivity.length
        : 0;
      if (avgProductivity > bestScore && metrics.meetings > 0) {
        bestScore = avgProductivity;
        bestDay = parseInt(day, 10);
      }
    }

    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    return {
      id: `day-pattern-${Date.now()}`,
      name: 'Day-of-Week Productivity Pattern',
      description: `${dayNames[bestDay]} is your most productive day of the week`,
      type: ProductivityInsightType.RECURRING_PATTERN,
      strength: bestScore / 100,
      confidence: 0.65,
      timePeriods: [{ dayOfWeek: bestDay }],
      supportingData: Object.values(dayMetrics).map(m => 
        m.productivity.length > 0 
          ? m.productivity.reduce((a, b) => a + b, 0) / m.productivity.length 
          : 0
      ),
      detectedAt: new Date()
    };
  }

  /**
   * Detect energy patterns from calendar data
   */
  private detectEnergyPattern(blocks: CalendarTimeBlock[]): ProductivityPattern | null {
    const hourlyProductivity: Record<number, number[]> = {};

    for (const block of blocks) {
      const hour = block.start.getHours();
      if (!hourlyProductivity[hour]) hourlyProductivity[hour] = [];
      hourlyProductivity[hour].push(block.productivityScore || 50);
    }

    // Find peak and low energy hours
    const avgByHour: Record<number, number> = {};
    for (const [hour, scores] of Object.entries(hourlyProductivity)) {
      avgByHour[parseInt(hour, 10)] = scores.reduce((a, b) => a + b, 0) / scores.length;
    }

    const sortedHours = Object.entries(avgByHour).sort((a, b) => b[1] - a[1]);
    if (sortedHours.length < 3) return null;

    const peakHour = parseInt(sortedHours[0][0], 10);
    const lowHour = parseInt(sortedHours[sortedHours.length - 1][0], 10);

    return {
      id: `energy-pattern-${Date.now()}`,
      name: 'Energy Level Pattern',
      description: `Your energy peaks at ${peakHour}:00 and dips at ${lowHour}:00`,
      type: ProductivityInsightType.ENERGY_PATTERN,
      strength: (avgByHour[peakHour] - avgByHour[lowHour]) / 100,
      confidence: 0.7,
      timePeriods: [
        { hourOfDay: peakHour, timeRange: { start: `${peakHour}:00`, end: `${peakHour + 1}:00` } },
        { hourOfDay: lowHour, timeRange: { start: `${lowHour}:00`, end: `${lowHour + 1}:00` } }
      ],
      supportingData: sortedHours.map(([h, s]) => s),
      detectedAt: new Date()
    };
  }

  /**
   * Calculate time block distribution
   */
  private calculateTimeBlockDistribution(blocks: CalendarTimeBlock[]): Record<TimeBlockType, number> {
    const distribution: Record<string, number> = {
      [TimeBlockType.FOCUS_WORK]: 0,
      [TimeBlockType.MEETING]: 0,
      [TimeBlockType.BREAK]: 0,
      [TimeBlockType.ADMIN]: 0,
      [TimeBlockType.COLLABORATION]: 0,
      [TimeBlockType.LEARNING]: 0,
      [TimeBlockType.PERSONAL]: 0,
      [TimeBlockType.BUFFER]: 0,
      [TimeBlockType.FREE]: 0
    };

    for (const block of blocks) {
      const minutes = (block.end.getTime() - block.start.getTime()) / (1000 * 60);
      distribution[block.type] = (distribution[block.type] || 0) + minutes;
    }

    return distribution as Record<TimeBlockType, number>;
  }

  /**
   * Calculate overall productivity score
   */
  private calculateProductivityScore(
    events: CalendarEvent[],
    blocks: CalendarTimeBlock[],
    startDate: Date,
    endDate: Date
  ): number {
    const totalMinutes = (endDate.getTime() - startDate.getTime()) / (1000 * 60);
    const workDays = this.getBusinessDays(startDate, endDate).length;
    const totalWorkMinutes = workDays * 8 * 60; // 8 hours per work day

    if (totalWorkMinutes === 0) return 50;

    // Focus time ratio (higher is better)
    const focusMinutes = this.calculateTotalFocusMinutes(blocks);
    const focusRatio = focusMinutes / totalWorkMinutes;

    // Meeting ratio (moderate is optimal)
    const meetingMinutes = this.calculateTotalMeetingMinutes(events);
    const meetingRatio = meetingMinutes / totalWorkMinutes;
    const meetingScore = meetingRatio >= 0.2 && meetingRatio <= 0.4 ? 100 : Math.max(0, 100 - Math.abs(meetingRatio - 0.3) * 200);

    // Average block productivity
    const avgBlockProductivity = blocks.length > 0
      ? blocks.reduce((sum, b) => sum + (b.productivityScore || 50), 0) / blocks.length
      : 50;

    // Weighted score
    const score = (focusRatio * 40 + (meetingScore / 100) * 30 + (avgBlockProductivity / 100) * 30) * 100;

    return Math.min(100, Math.max(0, Math.round(score)));
  }

  /**
   * Get hourly productivity breakdown
   */
  getHourlyProductivityBreakdown(blocks: CalendarTimeBlock[]): HourlyDistribution[] {
    const hourlyData: HourlyDistribution[] = [];

    for (let hour = 0; hour < 24; hour++) {
      const hourBlocks = blocks.filter(block => block.start.getHours() === hour);
      const meetingBlocks = hourBlocks.filter(b => b.type === TimeBlockType.MEETING);
      const focusBlocks = hourBlocks.filter(b => b.type === TimeBlockType.FOCUS_WORK);

      const totalFocusMinutes = focusBlocks.reduce(
        (sum, b) => sum + (b.end.getTime() - b.start.getTime()) / (1000 * 60), 0
      );

      const totalBusyMinutes = hourBlocks.reduce(
        (sum, b) => sum + (b.end.getTime() - b.start.getTime()) / (1000 * 60), 0
      );

      const avgProductivity = hourBlocks.length > 0
        ? hourBlocks.reduce((sum, b) => sum + (b.productivityScore || 50), 0) / hourBlocks.length
        : 50;

      hourlyData.push({
        hour,
        meetingCount: meetingBlocks.length,
        focusMinutes: totalFocusMinutes,
        busyMinutes: totalBusyMinutes,
        productivityScore: avgProductivity
      });
    }

    return hourlyData;
  }

  /**
   * Get daily productivity metrics
   */
  getDailyMetrics(blocks: CalendarTimeBlock[], startDate: Date, endDate: Date): DailyMetrics[] {
    const days = this.getBusinessDays(startDate, endDate);
    const metrics: DailyMetrics[] = [];

    for (const day of days) {
      const dayStr = day.toISOString().split('T')[0];
      const dayBlocks = blocks.filter(block => 
        block.start.toISOString().split('T')[0] === dayStr
      );

      const meetingBlocks = dayBlocks.filter(b => b.type === TimeBlockType.MEETING);
      const focusBlocks = dayBlocks.filter(b => b.type === TimeBlockType.FOCUS_WORK);

      const totalMeetingMinutes = meetingBlocks.reduce(
        (sum, b) => sum + (b.end.getTime() - b.start.getTime()) / (1000 * 60), 0
      );

      const totalFocusMinutes = focusBlocks.reduce(
        (sum, b) => sum + (b.end.getTime() - b.start.getTime()) / (1000 * 60), 0
      );

      const totalBusyMinutes = dayBlocks.reduce(
        (sum, b) => sum + (b.end.getTime() - b.start.getTime()) / (1000 * 60), 0
      );

      const avgProductivity = dayBlocks.length > 0
        ? dayBlocks.reduce((sum, b) => sum + (b.productivityScore || 50), 0) / dayBlocks.length
        : 50;

      metrics.push({
        date: new Date(day),
        totalMeetings: meetingBlocks.length,
        totalMeetingMinutes,
        totalFocusMinutes,
        totalBusyMinutes,
        productivityScore: Math.round(avgProductivity),
        energyLevel: this.mapScoreToEnergyLevel(avgProductivity),
        productivityLevel: this.mapScoreToProductivityLevel(avgProductivity)
      });
    }

    return metrics;
  }

  /**
   * Map score to energy level
   */
  private mapScoreToEnergyLevel(score: number): EnergyLevel {
    if (score >= 85) return EnergyLevel.PEAK;
    if (score >= 70) return EnergyLevel.HIGH;
    if (score >= 50) return EnergyLevel.MEDIUM;
    return EnergyLevel.LOW;
  }

  /**
   * Map score to productivity level
   */
  private mapScoreToProductivityLevel(score: number): ProductivityLevel {
    if (score >= 90) return ProductivityLevel.VERY_HIGH;
    if (score >= 75) return ProductivityLevel.HIGH;
    if (score >= 55) return ProductivityLevel.MODERATE;
    if (score >= 35) return ProductivityLevel.LOW;
    return ProductivityLevel.VERY_LOW;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<CalendarAnalysisConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): CalendarAnalysisConfig {
    return { ...this.config };
  }
}

/**
 * Factory function to create CalendarAnalysisService
 * 
 * @param config - Optional configuration overrides
 * @param logger - Optional logger instance
 * @returns CalendarAnalysisService instance
 */
export function createCalendarAnalysisService(
  config?: Partial<CalendarAnalysisConfig>,
  logger?: ServiceLogger
): CalendarAnalysisService {
  return new CalendarAnalysisService(config, logger);
}
