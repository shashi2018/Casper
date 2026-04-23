/**
 * Casper Time Management Optimization Model - Meeting Optimization
 * 
 * Analyzes meeting effectiveness and suggests improvements, recommends
 * optimal meeting times, suggests duration optimizations, and identifies
 * unnecessary or redundant meetings.
 * 
 * @module @casper/ml/models/time-management/meeting-optimization
 */

import {
  CalendarEvent,
  CalendarEventAttendee,
  MeetingSuggestion,
  MeetingSuggestionType,
  MeetingEffectiveness,
  MeetingEffectivenessAnalysis,
  MeetingOptimizationConfig,
  OptimalTimeSlot,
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
 * Default meeting optimization configuration
 */
const DEFAULT_CONFIG: MeetingOptimizationConfig = {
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
};

/**
 * Meeting analysis result
 */
interface MeetingAnalysisResult {
  meeting: CalendarEvent;
  effectivenessScore: number;
  effectiveness: MeetingEffectiveness;
  factors: MeetingEffectivenessAnalysis['factors'];
  improvementSuggestions: string[];
}

/**
 * Meeting Optimization Service
 * 
 * Provides methods for analyzing and optimizing meetings to improve
 * productivity and reduce time waste.
 */
export class MeetingOptimizationService {
  private config: MeetingOptimizationConfig;
  private logger: ServiceLogger;

  constructor(config?: Partial<MeetingOptimizationConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Analyze all meetings and generate optimization suggestions
   * 
   * @param events - Calendar events to analyze
   * @returns Array of meeting optimization suggestions
   */
  analyzeMeetings(events: CalendarEvent[]): MeetingSuggestion[] {
    this.logger.info('Starting meeting optimization analysis', {
      eventCount: events.length
    });

    // Filter to only meetings
    const meetings = this.filterMeetings(events);
    
    if (meetings.length === 0) {
      this.logger.info('No meetings found for optimization');
      return [];
    }

    // Analyze each meeting
    const analyses = meetings.map(meeting => this.analyzeSingleMeeting(meeting));

    // Generate suggestions based on analyses
    const suggestions: MeetingSuggestion[] = [];

    for (const analysis of analyses) {
      // Check for duration optimization
      const durationSuggestion = this.suggestDurationOptimization(analysis);
      if (durationSuggestion) suggestions.push(durationSuggestion);

      // Check for time optimization
      const timeSuggestion = this.suggestTimeOptimization(analysis);
      if (timeSuggestion) suggestions.push(timeSuggestion);

      // Check for async conversion
      const asyncSuggestion = this.suggestAsyncConversion(analysis);
      if (asyncSuggestion) suggestions.push(asyncSuggestion);

      // Check for attendee optimization
      const attendeeSuggestion = this.suggestAttendeeOptimization(analysis);
      if (attendeeSuggestion) suggestions.push(attendeeSuggestion);

      // Check for buffer time
      const bufferSuggestion = this.suggestBufferTime(analysis, meetings);
      if (bufferSuggestion) suggestions.push(bufferSuggestion);
    }

    // Check for meeting consolidation opportunities
    const consolidationSuggestions = this.suggestMeetingConsolidation(meetings, analyses);
    suggestions.push(...consolidationSuggestions);

    // Check for recurring meeting review
    if (this.config.analyzeRecurringMeetings) {
      const recurringSuggestions = this.suggestRecurringMeetingReview(meetings);
      suggestions.push(...recurringSuggestions);
    }

    // Sort by impact (highest first)
    suggestions.sort((a, b) => b.productivityImpact - a.productivityImpact);

    this.logger.info('Meeting optimization analysis completed', {
      suggestionsGenerated: suggestions.length,
      totalPotentialSavings: suggestions.reduce((sum, s) => sum + s.timeSavingsMinutes, 0)
    });

    return suggestions;
  }

  /**
   * Analyze meeting effectiveness for all meetings
   * 
   * @param events - Calendar events to analyze
   * @returns Array of meeting effectiveness analyses
   */
  analyzeMeetingEffectiveness(events: CalendarEvent[]): MeetingEffectivenessAnalysis[] {
    const meetings = this.filterMeetings(events);
    return meetings.map(meeting => this.analyzeSingleMeetingEffectiveness(meeting));
  }

  /**
   * Filter events to only include meetings
   */
  private filterMeetings(events: CalendarEvent[]): CalendarEvent[] {
    return events.filter(event => {
      const attendeeCount = event.attendees?.length || 0;
      return attendeeCount >= 1 && event.status !== 'cancelled';
    });
  }

  /**
   * Analyze a single meeting
   */
  private analyzeSingleMeeting(meeting: CalendarEvent): MeetingAnalysisResult {
    const start = meeting.start.dateTime ? new Date(meeting.start.dateTime) : new Date(meeting.start.date!);
    const end = meeting.end.dateTime ? new Date(meeting.end.dateTime) : new Date(meeting.end.date!);
    const durationMinutes = (end.getTime() - start.getTime()) / (1000 * 60);

    // Calculate effectiveness factors
    const factors = this.calculateEffectivenessFactors(meeting, durationMinutes);

    // Calculate weighted effectiveness score
    const weights = this.config.effectivenessWeights;
    const durationScore = this.calculateDurationScore(durationMinutes);
    const timingScore = this.calculateTimingScore(start);
    const attendeeScore = this.calculateAttendeeScore(meeting);
    const agendaScore = this.calculateAgendaScore(meeting);

    const effectivenessScore = Math.round(
      durationScore * weights.durationWeight +
      timingScore * weights.timingWeight +
      attendeeScore * weights.attendeeWeight +
      agendaScore * weights.agendaWeight
    );

    const effectiveness = this.mapScoreToEffectiveness(effectivenessScore);

    // Generate improvement suggestions
    const improvementSuggestions = this.generateImprovementSuggestions(
      meeting,
      durationMinutes,
      factors,
      effectivenessScore
    );

    return {
      meeting,
      effectivenessScore,
      effectiveness,
      factors,
      improvementSuggestions
    };
  }

  /**
   * Analyze single meeting effectiveness
   */
  private analyzeSingleMeetingEffectiveness(meeting: CalendarEvent): MeetingEffectivenessAnalysis {
    const start = meeting.start.dateTime ? new Date(meeting.start.dateTime) : new Date(meeting.start.date!);
    const end = meeting.end.dateTime ? new Date(meeting.end.dateTime) : new Date(meeting.end.date!);
    const durationMinutes = (end.getTime() - start.getTime()) / (1000 * 60);

    const factors = this.calculateEffectivenessFactors(meeting, durationMinutes);
    
    const weights = this.config.effectivenessWeights;
    const durationScore = this.calculateDurationScore(durationMinutes);
    const timingScore = this.calculateTimingScore(start);
    const attendeeScore = this.calculateAttendeeScore(meeting);
    const agendaScore = this.calculateAgendaScore(meeting);

    const effectivenessScore = Math.round(
      durationScore * weights.durationWeight +
      timingScore * weights.timingWeight +
      attendeeScore * weights.attendeeWeight +
      agendaScore * weights.agendaWeight
    );

    const effectiveness = this.mapScoreToEffectiveness(effectivenessScore);

    const improvementSuggestions = this.generateImprovementSuggestions(
      meeting,
      durationMinutes,
      factors,
      effectivenessScore
    );

    return {
      meetingId: meeting.id,
      title: meeting.summary,
      date: start,
      durationMinutes,
      attendeeCount: meeting.attendees?.length || 0,
      effectiveness,
      effectivenessScore,
      factors,
      improvementSuggestions,
      analyzedAt: new Date()
    };
  }

  /**
   * Calculate effectiveness factors
   */
  private calculateEffectivenessFactors(
    meeting: CalendarEvent,
    durationMinutes: number
  ): MeetingEffectivenessAnalysis['factors'] {
    const start = meeting.start.dateTime ? new Date(meeting.start.dateTime) : new Date(meeting.start.date!);

    return {
      appropriateDuration: durationMinutes >= 15 && durationMinutes <= this.config.maxRecommendedDuration,
      hasAgenda: !!(meeting.description && meeting.description.length > 20),
      optimalTiming: this.isOptimalMeetingTime(start),
      rightAttendees: this.hasAppropriateAttendeeCount(meeting),
      hasFollowUp: this.detectFollowUpActions(meeting)
    };
  }

  /**
   * Calculate duration score (0-100)
   */
  private calculateDurationScore(durationMinutes: number): number {
    // Optimal meeting durations: 15-30 min for quick syncs, 45-60 min for discussions
    if (durationMinutes >= 15 && durationMinutes <= 30) return 95;
    if (durationMinutes > 30 && durationMinutes <= 45) return 85;
    if (durationMinutes > 45 && durationMinutes <= 60) return 75;
    if (durationMinutes > 60 && durationMinutes <= 90) return 50;
    if (durationMinutes > 90) return 30;
    return 40; // Less than 15 minutes
  }

  /**
   * Calculate timing score (0-100)
   */
  private calculateTimingScore(startTime: Date): number {
    const hour = startTime.getHours();
    
    // Optimal meeting times: 9-11 AM, 2-4 PM
    if (hour >= 9 && hour < 11) return 95;
    if (hour >= 14 && hour < 16) return 85;
    if (hour >= 11 && hour < 12) return 70;
    if (hour >= 16 && hour < 17) return 55;
    if (hour >= 8 && hour < 9) return 60;
    if (hour >= 12 && hour < 14) return 50; // Lunch time
    if (hour >= 17) return 30; // After hours
    return 40; // Early morning
  }

  /**
   * Calculate attendee score (0-100)
   */
  private calculateAttendeeScore(meeting: CalendarEvent): number {
    const attendeeCount = meeting.attendees?.length || 0;
    
    if (!this.config.considerAttendeeCount) return 75;

    // Smaller meetings are generally more effective
    if (attendeeCount >= 2 && attendeeCount <= 4) return 95;
    if (attendeeCount >= 5 && attendeeCount <= 7) return 80;
    if (attendeeCount >= 8 && attendeeCount <= 10) return 65;
    if (attendeeCount > 10 && attendeeCount <= 15) return 50;
    if (attendeeCount > 15) return 35;
    return 50; // Single person (could be a task, not a meeting)
  }

  /**
   * Calculate agenda score (0-100)
   */
  private calculateAgendaScore(meeting: CalendarEvent): number {
    if (!meeting.description) return 20;
    if (meeting.description.length < 20) return 40;
    if (meeting.description.length < 50) return 60;
    if (meeting.description.length < 100) return 80;
    if (meeting.description.length < 200) return 90;
    return 95;
  }

  /**
   * Check if meeting time is optimal
   */
  private isOptimalMeetingTime(startTime: Date): boolean {
    const hour = startTime.getHours();
    return (hour >= 9 && hour < 11) || (hour >= 14 && hour < 16);
  }

  /**
   * Check if meeting has appropriate attendee count
   */
  private hasAppropriateAttendeeCount(meeting: CalendarEvent): boolean {
    const attendeeCount = meeting.attendees?.length || 0;
    return attendeeCount >= 1 && attendeeCount <= 10;
  }

  /**
   * Detect follow-up actions in meeting description
   */
  private detectFollowUpActions(meeting: CalendarEvent): boolean {
    if (!meeting.description) return false;
    const followUpKeywords = ['action item', 'follow up', 'next steps', 'todo', 'action', 'deliverable'];
    const description = meeting.description.toLowerCase();
    return followUpKeywords.some(keyword => description.includes(keyword));
  }

  /**
   * Map score to effectiveness enum
   */
  private mapScoreToEffectiveness(score: number): MeetingEffectiveness {
    if (score >= 85) return MeetingEffectiveness.VERY_EFFECTIVE;
    if (score >= 70) return MeetingEffectiveness.EFFECTIVE;
    if (score >= 50) return MeetingEffectiveness.NEUTRAL;
    if (score >= 35) return MeetingEffectiveness.INEFFECTIVE;
    return MeetingEffectiveness.VERY_INEFFECTIVE;
  }

  /**
   * Generate improvement suggestions for a meeting
   */
  private generateImprovementSuggestions(
    meeting: CalendarEvent,
    durationMinutes: number,
    factors: MeetingEffectivenessAnalysis['factors'],
    effectivenessScore: number
  ): string[] {
    const suggestions: string[] = [];

    if (!factors.appropriateDuration) {
      if (durationMinutes > this.config.maxRecommendedDuration) {
        suggestions.push(`Consider reducing meeting duration from ${Math.round(durationMinutes)} minutes to ${this.config.maxRecommendedDuration} minutes or less`);
      } else if (durationMinutes < 15) {
        suggestions.push('Meeting may be too short to be effective');
      }
    }

    if (!factors.hasAgenda) {
      suggestions.push('Add a clear agenda to improve meeting focus');
    }

    if (!factors.optimalTiming) {
      suggestions.push('Consider scheduling during peak productivity hours (9-11 AM or 2-4 PM)');
    }

    if (!factors.rightAttendees) {
      const attendeeCount = meeting.attendees?.length || 0;
      if (attendeeCount > 10) {
        suggestions.push('Large meeting detected - consider if all attendees are necessary');
      }
    }

    if (!factors.hasFollowUp) {
      suggestions.push('Include action items and next steps in meeting notes');
    }

    return suggestions;
  }

  /**
   * Suggest duration optimization
   */
  private suggestDurationOptimization(analysis: MeetingAnalysisResult): MeetingSuggestion | null {
    const start = analysis.meeting.start.dateTime ? new Date(analysis.meeting.start.dateTime) : new Date(analysis.meeting.start.date!);
    const end = analysis.meeting.end.dateTime ? new Date(analysis.meeting.end.dateTime) : new Date(analysis.meeting.end.date!);
    const durationMinutes = (end.getTime() - start.getTime()) / (1000 * 60);

    if (durationMinutes <= this.config.maxRecommendedDuration) return null;
    if (analysis.effectivenessScore >= 80) return null; // Already effective

    const timeSavings = durationMinutes - this.config.maxRecommendedDuration;
    const suggestedDuration = Math.min(this.config.maxRecommendedDuration, Math.ceil(durationMinutes / 2));

    return {
      id: `duration-opt-${analysis.meeting.id}-${Date.now()}`,
      type: MeetingSuggestionType.REDUCE_DURATION,
      meetingIds: [analysis.meeting.id],
      title: `Shorten "${analysis.meeting.summary}"`,
      description: `Reduce meeting duration from ${Math.round(durationMinutes)} minutes to ${suggestedDuration} minutes`,
      timeSavingsMinutes: durationMinutes - suggestedDuration,
      productivityImpact: Math.min(100, timeSavings * 2),
      confidence: 0.75,
      difficulty: 'easy',
      actionSteps: [
        `Review agenda and identify items that can be covered in ${suggestedDuration} minutes`,
        'Set a timer to keep the meeting on track',
        'Send follow-up items via email if needed'
      ],
      supportingData: {
        currentDuration: durationMinutes,
        suggestedDuration,
        effectivenessScore: analysis.effectivenessScore
      },
      generatedAt: new Date()
    };
  }

  /**
   * Suggest time optimization
   */
  private suggestTimeOptimization(analysis: MeetingAnalysisResult): MeetingSuggestion | null {
    const start = analysis.meeting.start.dateTime ? new Date(analysis.meeting.start.dateTime) : new Date(analysis.meeting.start.date!);
    const hour = start.getHours();

    // Suggest moving meetings from suboptimal times
    if (hour >= 12 && hour < 13) {
      return {
        id: `time-opt-${analysis.meeting.id}-${Date.now()}`,
        type: MeetingSuggestionType.CHANGE_TIME,
        meetingIds: [analysis.meeting.id],
        title: `Reschedule "${analysis.meeting.summary}" from lunch time`,
        description: 'Move meeting from lunch hour (12-1 PM) to a more productive time slot',
        timeSavingsMinutes: 15,
        productivityImpact: 40,
        confidence: 0.65,
        difficulty: 'medium',
        actionSteps: [
          'Check participant availability for alternative times',
          'Suggest 9-11 AM or 2-4 PM time slots',
          'Send updated calendar invitation'
        ],
        supportingData: {
          currentTime: start.toISOString(),
          suggestedTimeSlots: ['9:00-10:00', '10:00-11:00', '14:00-15:00', '15:00-16:00']
        },
        generatedAt: new Date()
      };
    }

    if (hour >= 17) {
      return {
        id: `time-opt-${analysis.meeting.id}-${Date.now()}`,
        type: MeetingSuggestionType.CHANGE_TIME,
        meetingIds: [analysis.meeting.id],
        title: `Reschedule "${analysis.meeting.summary}" from after hours`,
        description: 'Move meeting from after-hours to regular work time',
        timeSavingsMinutes: 30,
        productivityImpact: 60,
        confidence: 0.7,
        difficulty: 'medium',
        actionSteps: [
          'Check participant availability for next business day',
          'Suggest morning time slots',
          'Consider if meeting can be async instead'
        ],
        supportingData: {
          currentTime: start.toISOString(),
          reason: 'after_hours'
        },
        generatedAt: new Date()
      };
    }

    return null;
  }

  /**
   * Suggest async conversion
   */
  private suggestAsyncConversion(analysis: MeetingAnalysisResult): MeetingSuggestion | null {
    const start = analysis.meeting.start.dateTime ? new Date(analysis.meeting.start.dateTime) : new Date(analysis.meeting.start.date!);
    const end = analysis.meeting.end.dateTime ? new Date(analysis.meeting.end.dateTime) : new Date(analysis.meeting.end.date!);
    const durationMinutes = (end.getTime() - start.getTime()) / (1000 * 60);

    if (durationMinutes > this.config.asyncConversionThresholdMinutes) return null;
    if (analysis.meeting.attendees?.length || 0 > 3) return null;

    // Check if meeting has low effectiveness
    if (analysis.effectivenessScore > 60) return null;

    return {
      id: `async-opt-${analysis.meeting.id}-${Date.now()}`,
      type: MeetingSuggestionType.CONVERT_TO_ASYNC,
      meetingIds: [analysis.meeting.id],
      title: `Convert "${analysis.meeting.summary}" to async communication`,
      description: `This ${Math.round(durationMinutes)}-minute meeting could be replaced with an email or message`,
      timeSavingsMinutes: durationMinutes,
      productivityImpact: 70,
      confidence: 0.6,
      difficulty: 'easy',
      actionSteps: [
        'Send a detailed email or message with the information',
        'Request responses by a specific deadline',
        'Cancel the meeting if no discussion is needed'
      ],
      supportingData: {
        duration: durationMinutes,
        attendeeCount: analysis.meeting.attendees?.length || 0,
        effectivenessScore: analysis.effectivenessScore,
        hasAgenda: !!analysis.meeting.description
      },
      generatedAt: new Date()
    };
  }

  /**
   * Suggest attendee optimization
   */
  private suggestAttendeeOptimization(analysis: MeetingAnalysisResult): MeetingSuggestion | null {
    const attendeeCount = analysis.meeting.attendees?.length || 0;
    if (attendeeCount <= 8) return null;

    return {
      id: `attendee-opt-${analysis.meeting.id}-${Date.now()}`,
      type: MeetingSuggestionType.OPTIMIZE_ATTENDEES,
      meetingIds: [analysis.meeting.id],
      title: `Optimize attendees for "${analysis.meeting.summary}"`,
      description: `Meeting has ${attendeeCount} attendees - consider if all are necessary`,
      timeSavingsMinutes: Math.round(attendeeCount * 2), // Estimated time saved per person
      productivityImpact: Math.min(80, attendeeCount * 5),
      confidence: 0.55,
      difficulty: 'medium',
      actionSteps: [
        'Review attendee list and identify optional participants',
        'Mark non-essential attendees as optional',
        'Send meeting notes to those who don\'t need to attend'
      ],
      supportingData: {
        currentAttendees: attendeeCount,
        suggestedAttendees: Math.max(3, Math.ceil(attendeeCount / 2))
      },
      generatedAt: new Date()
    };
  }

  /**
   * Suggest buffer time between meetings
   */
  private suggestBufferTime(
    analysis: MeetingAnalysisResult,
    allMeetings: CalendarEvent[]
  ): MeetingSuggestion | null {
    const start = analysis.meeting.start.dateTime ? new Date(analysis.meeting.start.dateTime) : new Date(analysis.meeting.start.date!);
    const end = analysis.meeting.end.dateTime ? new Date(analysis.meeting.end.dateTime) : new Date(analysis.meeting.end.date!);

    // Find meetings that immediately follow this one
    const followingMeetings = allMeetings.filter(m => {
      const mStart = m.start.dateTime ? new Date(m.start.dateTime) : new Date(m.start.date!);
      const gapMinutes = (mStart.getTime() - end.getTime()) / (1000 * 60);
      return gapMinutes >= 0 && gapMinutes < this.config.recommendedBufferMinutes;
    });

    if (followingMeetings.length === 0) return null;

    return {
      id: `buffer-opt-${analysis.meeting.id}-${Date.now()}`,
      type: MeetingSuggestionType.ADD_BUFFER,
      meetingIds: [analysis.meeting.id, ...followingMeetings.map(m => m.id)],
      title: `Add buffer time after "${analysis.meeting.summary}"`,
      description: `Add ${this.config.recommendedBufferMinutes} minutes between meetings for transition and preparation`,
      timeSavingsMinutes: this.config.recommendedBufferMinutes,
      productivityImpact: 35,
      confidence: 0.7,
      difficulty: 'easy',
      actionSteps: [
        `End meeting ${this.config.recommendedBufferMinutes} minutes early`,
        'Use buffer time for notes and preparation',
        'Communicate the adjusted end time to attendees'
      ],
      supportingData: {
        currentEndTime: end.toISOString(),
        nextMeetingStart: followingMeetings[0]?.start.dateTime || followingMeetings[0]?.start.date,
        recommendedBuffer: this.config.recommendedBufferMinutes
      },
      generatedAt: new Date()
    };
  }

  /**
   * Suggest meeting consolidation
   */
  private suggestMeetingConsolidation(
    meetings: CalendarEvent[],
    analyses: MeetingAnalysisResult[]
  ): MeetingSuggestion[] {
    const suggestions: MeetingSuggestion[] = [];

    // Group meetings by day
    const meetingsByDay = new Map<string, CalendarEvent[]>();
    for (const meeting of meetings) {
      const start = meeting.start.dateTime ? new Date(meeting.start.dateTime) : new Date(meeting.start.date!);
      const dayStr = start.toISOString().split('T')[0];
      if (!meetingsByDay.has(dayStr)) meetingsByDay.set(dayStr, []);
      meetingsByDay.get(dayStr)!.push(meeting);
    }

    // Check for meetings that could be consolidated
    for (const [dayStr, dayMeetings] of meetingsByDay.entries()) {
      if (dayMeetings.length < 3) continue;

      // Find short meetings on the same day with similar topics
      const shortMeetings = dayMeetings.filter(m => {
        const start = m.start.dateTime ? new Date(m.start.dateTime) : new Date(m.start.date!);
        const end = m.end.dateTime ? new Date(m.end.dateTime) : new Date(m.end.date!);
        return (end.getTime() - start.getTime()) / (1000 * 60) <= 30;
      });

      if (shortMeetings.length >= 2) {
        const totalDuration = shortMeetings.reduce((sum, m) => {
          const start = m.start.dateTime ? new Date(m.start.dateTime) : new Date(m.start.date!);
          const end = m.end.dateTime ? new Date(m.end.dateTime) : new Date(m.end.date!);
          return sum + (end.getTime() - start.getTime()) / (1000 * 60);
        }, 0);

        suggestions.push({
          id: `consolidate-${dayStr}-${Date.now()}`,
          type: MeetingSuggestionType.CONSOLIDATE_MEETINGS,
          meetingIds: shortMeetings.map(m => m.id),
          title: `Consolidate ${shortMeetings.length} short meetings on ${dayStr}`,
          description: `Combine ${shortMeetings.length} short meetings into a single ${Math.round(totalDuration * 0.7)}-minute meeting`,
          timeSavingsMinutes: Math.round(totalDuration * 0.3),
          productivityImpact: 50,
          confidence: 0.5,
          difficulty: 'hard',
          actionSteps: [
            'Review meeting topics and identify overlaps',
            'Create a combined agenda',
            'Invite all relevant participants',
            'Cancel individual meetings'
          ],
          supportingData: {
            meetingCount: shortMeetings.length,
            totalCurrentDuration: totalDuration,
            suggestedDuration: Math.round(totalDuration * 0.7)
          },
          generatedAt: new Date()
        });
      }
    }

    return suggestions;
  }

  /**
   * Suggest recurring meeting review
   */
  private suggestRecurringMeetingReview(meetings: CalendarEvent[]): MeetingSuggestion[] {
    const suggestions: MeetingSuggestion[] = [];

    // Find recurring meetings
    const recurringMeetings = meetings.filter(m => m.recurrence && m.recurrence.length > 0);

    for (const meeting of recurringMeetings) {
      const start = meeting.start.dateTime ? new Date(meeting.start.dateTime) : new Date(meeting.start.date!);
      const end = meeting.end.dateTime ? new Date(meeting.end.dateTime) : new Date(meeting.end.date!);
      const durationMinutes = (end.getTime() - start.getTime()) / (1000 * 60);

      // Suggest reviewing recurring meetings monthly
      suggestions.push({
        id: `recurring-review-${meeting.id}-${Date.now()}`,
        type: MeetingSuggestionType.RECURRING_REVIEW,
        meetingIds: [meeting.id],
        title: `Review recurring meeting "${meeting.summary}"`,
        description: 'Consider if this recurring meeting is still necessary and effective',
        timeSavingsMinutes: durationMinutes,
        productivityImpact: 45,
        confidence: 0.6,
        difficulty: 'medium',
        actionSteps: [
          'Evaluate if the meeting still serves its purpose',
          'Check if attendance has declined over time',
          'Consider reducing frequency or duration',
          'Cancel if no longer valuable'
        ],
        supportingData: {
          recurrence: meeting.recurrence,
          duration: durationMinutes,
          attendeeCount: meeting.attendees?.length || 0
        },
        generatedAt: new Date()
      });
    }

    return suggestions;
  }

  /**
   * Find optimal time slots for a meeting
   * 
   * @param durationMinutes - Meeting duration in minutes
   * @param attendees - Meeting attendees
   * @param existingMeetings - Existing meetings to avoid conflicts
   * @param preferredDates - Preferred date range
   * @returns Array of optimal time slots
   */
  findOptimalTimeSlots(
    durationMinutes: number,
    attendees: CalendarEventAttendee[],
    existingMeetings: CalendarEvent[],
    preferredDates: { start: Date; end: Date }
  ): OptimalTimeSlot[] {
    const slots: OptimalTimeSlot[] = [];
    const current = new Date(preferredDates.start);
    const end = new Date(preferredDates.end);

    while (current < end) {
      // Skip weekends
      if (current.getDay() !== 0 && current.getDay() !== 6) {
        // Check business hours
        const hour = current.getHours();
        if (hour >= 8 && hour <= 17) {
          const slotEnd = new Date(current.getTime() + durationMinutes * 60 * 1000);
          
          // Check for conflicts
          const hasConflict = existingMeetings.some(m => {
            const mStart = m.start.dateTime ? new Date(m.start.dateTime) : new Date(m.start.date!);
            const mEnd = m.end.dateTime ? new Date(m.end.dateTime) : new Date(m.end.date!);
            return current < mEnd && slotEnd > mStart;
          });

          if (!hasConflict) {
            const suitabilityScore = this.calculateSlotSuitability(current, durationMinutes, attendees);
            
            if (suitabilityScore >= 50) {
              slots.push({
                start: new Date(current),
                end: slotEnd,
                suitabilityScore,
                factors: {
                  participantAvailability: this.estimateParticipantAvailability(attendees, current, slotEnd),
                  energyLevelMatch: this.calculateEnergyLevelMatch(current),
                  focusTimePreservation: this.calculateFocusTimePreservation(current, slotEnd, existingMeetings),
                  meetingPatternAlignment: this.calculateMeetingPatternAlignment(current)
                },
                recommendedFor: attendees.map(a => a.email)
              });
            }
          }
        }
      }

      // Move to next 30-minute slot
      current.setMinutes(current.getMinutes() + 30);
    }

    // Sort by suitability score and return top 5
    return slots.sort((a, b) => b.suitabilityScore - a.suitabilityScore).slice(0, 5);
  }

  /**
   * Calculate slot suitability score
   */
  private calculateSlotSuitability(
    startTime: Date,
    durationMinutes: number,
    attendees: CalendarEventAttendee[]
  ): number {
    const hour = startTime.getHours();
    let score = 50;

    // Time of day scoring
    if (hour >= 9 && hour < 11) score += 25;
    else if (hour >= 14 && hour < 16) score += 20;
    else if (hour >= 11 && hour < 12) score += 10;
    else if (hour >= 16 && hour < 17) score += 5;
    else if (hour >= 12 && hour < 13) score -= 10;
    else if (hour >= 17) score -= 20;
    else if (hour < 9) score -= 15;

    // Duration appropriateness
    if (durationMinutes <= 30) score += 10;
    else if (durationMinutes <= 60) score += 5;
    else if (durationMinutes > 90) score -= 10;

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Estimate participant availability
   */
  private estimateParticipantAvailability(
    attendees: CalendarEventAttendee[],
    start: Date,
    end: Date
  ): number {
    // Simplified estimation - in production, this would check actual calendars
    const hour = start.getHours();
    let baseAvailability = 80;

    // Reduce availability during lunch and after hours
    if (hour >= 12 && hour < 13) baseAvailability -= 20;
    if (hour >= 17) baseAvailability -= 30;
    if (hour < 9) baseAvailability -= 25;

    return Math.min(100, Math.max(0, baseAvailability));
  }

  /**
   * Calculate energy level match for time slot
   */
  private calculateEnergyLevelMatch(startTime: Date): number {
    const hour = startTime.getHours();
    
    // Map hours to energy levels
    if (hour >= 9 && hour < 11) return 95; // Peak energy
    if (hour >= 14 && hour < 16) return 85; // High energy
    if (hour >= 11 && hour < 12) return 70; // Medium energy
    if (hour >= 16 && hour < 17) return 60; // Medium-low energy
    if (hour >= 8 && hour < 9) return 65; // Warming up
    if (hour >= 12 && hour < 14) return 50; // Post-lunch dip
    return 40; // Low energy
  }

  /**
   * Calculate focus time preservation
   */
  private calculateFocusTimePreservation(
    startTime: Date,
    endTime: Date,
    existingMeetings: CalendarEvent[]
  ): number {
    // Check if this slot would break up focus time blocks
    const hour = startTime.getHours();
    let score = 70;

    // Morning focus time is valuable
    if (hour >= 8 && hour < 10) score -= 15;
    if (hour >= 10 && hour < 12) score -= 5;
    
    // Afternoon is better for meetings
    if (hour >= 13 && hour < 16) score += 10;

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Calculate meeting pattern alignment
   */
  private calculateMeetingPatternAlignment(startTime: Date): number {
    const hour = startTime.getHours();
    const dayOfWeek = startTime.getDay();

    // Avoid Monday mornings and Friday afternoons
    if (dayOfWeek === 1 && hour < 10) return 40;
    if (dayOfWeek === 5 && hour >= 15) return 35;

    // Mid-week, mid-day is best
    if (dayOfWeek >= 2 && dayOfWeek <= 4 && hour >= 10 && hour < 15) return 90;

    return 60;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<MeetingOptimizationConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): MeetingOptimizationConfig {
    return { ...this.config };
  }
}

/**
 * Factory function to create MeetingOptimizationService
 * 
 * @param config - Optional configuration overrides
 * @param logger - Optional logger instance
 * @returns MeetingOptimizationService instance
 */
export function createMeetingOptimizationService(
  config?: Partial<MeetingOptimizationConfig>,
  logger?: ServiceLogger
): MeetingOptimizationService {
  return new MeetingOptimizationService(config, logger);
}
