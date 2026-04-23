/**
 * Casper Time Management Optimization Model - Conflict Resolution
 * 
 * Detects scheduling conflicts automatically, suggests alternative time
 * slots for conflicting events, implements intelligent rescheduling
 * algorithms, and handles recurring event conflicts.
 * 
 * @module @casper/ml/models/time-management/conflict-resolution
 */

import {
  CalendarEvent,
  CalendarEventStatus,
  ScheduleConflict,
  ConflictResolution,
  ConflictResolutionConfig,
  ConflictType,
  ConflictSeverity,
  OptimalTimeSlot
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
 * Default conflict resolution configuration
 */
const DEFAULT_CONFIG: ConflictResolutionConfig = {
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
};

/**
 * Conflict Detection Result
 */
interface ConflictDetectionResult {
  conflicts: ScheduleConflict[];
  totalConflicts: number;
  severeConflicts: number;
  moderateConflicts: number;
  minorConflicts: number;
}

/**
 * Conflict Resolution Service
 * 
 * Provides methods for detecting and resolving scheduling conflicts
 * in calendar events.
 */
export class ConflictResolutionService {
  private config: ConflictResolutionConfig;
  private logger: ServiceLogger;

  constructor(config?: Partial<ConflictResolutionConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Detect all scheduling conflicts in calendar events
   * 
   * @param events - Calendar events to analyze
   * @returns Conflict detection result
   */
  detectConflicts(events: CalendarEvent[]): ConflictDetectionResult {
    this.logger.info('Starting conflict detection', {
      eventCount: events.length
    });

    const conflicts: ScheduleConflict[] = [];

    // Filter out cancelled events
    const activeEvents = events.filter(e => e.status !== 'cancelled');

    // Check all pairs of events for conflicts
    for (let i = 0; i < activeEvents.length; i++) {
      for (let j = i + 1; j < activeEvents.length; j++) {
        const eventA = activeEvents[i];
        const eventB = activeEvents[j];

        const conflict = this.detectConflictBetweenEvents(eventA, eventB);
        if (conflict) {
          conflicts.push(conflict);
        }
      }
    }

    // Check for travel time conflicts if enabled
    if (this.config.considerTravelTime) {
      const travelConflicts = this.detectTravelTimeConflicts(activeEvents);
      conflicts.push(...travelConflicts);
    }

    // Check for preparation time conflicts if enabled
    if (this.config.considerPreparationTime) {
      const prepConflicts = this.detectPreparationTimeConflicts(activeEvents);
      conflicts.push(...prepConflicts);
    }

    // Check for recurring event conflicts
    const recurringConflicts = this.detectRecurringConflicts(activeEvents);
    conflicts.push(...recurringConflicts);

    // Generate resolution suggestions for each conflict
    for (const conflict of conflicts) {
      conflict.suggestedResolutions = this.generateResolutions(conflict, activeEvents);
    }

    // Classify conflicts by severity
    let severeCount = 0;
    let moderateCount = 0;
    let minorCount = 0;

    for (const conflict of conflicts) {
      switch (conflict.severity) {
        case ConflictSeverity.CRITICAL:
        case ConflictSeverity.SEVERE:
          severeCount++;
          break;
        case ConflictSeverity.MODERATE:
          moderateCount++;
          break;
        case ConflictSeverity.MINOR:
          minorCount++;
          break;
      }
    }

    const result: ConflictDetectionResult = {
      conflicts,
      totalConflicts: conflicts.length,
      severeConflicts: severeCount,
      moderateConflicts: moderateCount,
      minorConflicts: minorCount
    };

    this.logger.info('Conflict detection completed', {
      totalConflicts: result.totalConflicts,
      severeConflicts: result.severeConflicts
    });

    return result;
  }

  /**
   * Detect conflict between two events
   */
  private detectConflictBetweenEvents(eventA: CalendarEvent, eventB: CalendarEvent): ScheduleConflict | null {
    const startA = eventA.start.dateTime ? new Date(eventA.start.dateTime) : new Date(eventA.start.date!);
    const endA = eventA.end.dateTime ? new Date(eventA.end.dateTime) : new Date(eventA.end.date!);
    const startB = eventB.start.dateTime ? new Date(eventB.start.dateTime) : new Date(eventB.start.date!);
    const endB = eventB.end.dateTime ? new Date(eventB.end.dateTime) : new Date(eventB.end.date!);

    // Check for time overlap
    const overlapStart = new Date(Math.max(startA.getTime(), startB.getTime()));
    const overlapEnd = new Date(Math.min(endA.getTime(), endB.getTime()));

    if (overlapStart >= overlapEnd) return null;

    const overlapMinutes = (overlapEnd.getTime() - overlapStart.getTime()) / (1000 * 60);

    // Check if overlap meets minimum threshold
    if (overlapMinutes < this.config.minOverlapMinutes) return null;

    // Determine severity based on overlap percentage
    const durationA = (endA.getTime() - startA.getTime()) / (1000 * 60);
    const durationB = (endB.getTime() - startB.getTime()) / (1000 * 60);
    const overlapPercentA = durationA > 0 ? overlapMinutes / durationA : 0;
    const overlapPercentB = durationB > 0 ? overlapMinutes / durationB : 0;
    const maxOverlapPercent = Math.max(overlapPercentA, overlapPercentB);

    let severity: ConflictSeverity;
    if (maxOverlapPercent >= 0.75) severity = ConflictSeverity.CRITICAL;
    else if (maxOverlapPercent >= 0.5) severity = ConflictSeverity.SEVERE;
    else if (maxOverlapPercent >= 0.25) severity = ConflictSeverity.MODERATE;
    else severity = ConflictSeverity.MINOR;

    return {
      id: `conflict-${eventA.id}-${eventB.id}`,
      type: ConflictType.TIME_OVERLAP,
      severity,
      eventIds: [eventA.id, eventB.id],
      description: `Events "${eventA.summary}" and "${eventB.summary}" overlap by ${Math.round(overlapMinutes)} minutes`,
      overlapMinutes,
      affectedTimeRange: {
        start: overlapStart,
        end: overlapEnd
      },
      suggestedResolutions: [],
      detectedAt: new Date()
    };
  }

  /**
   * Detect travel time conflicts between consecutive events
   */
  private detectTravelTimeConflicts(events: CalendarEvent[]): ScheduleConflict[] {
    const conflicts: ScheduleConflict[] = [];

    // Sort events by start time
    const sortedEvents = [...events].sort((a, b) => {
      const startA = a.start.dateTime ? new Date(a.start.dateTime).getTime() : new Date(a.start.date!).getTime();
      const startB = b.start.dateTime ? new Date(b.start.dateTime).getTime() : new Date(b.start.date!).getTime();
      return startA - startB;
    });

    for (let i = 0; i < sortedEvents.length - 1; i++) {
      const eventA = sortedEvents[i];
      const eventB = sortedEvents[i + 1];

      // Skip if different days
      const startA = eventA.start.dateTime ? new Date(eventA.start.dateTime) : new Date(eventA.start.date!);
      const startB = eventB.start.dateTime ? new Date(eventB.start.dateTime) : new Date(eventB.start.date!);
      const endA = eventA.end.dateTime ? new Date(eventA.end.dateTime) : new Date(eventA.end.date!);

      if (startA.toDateString() !== startB.toDateString()) continue;

      // Check if there's enough time for travel
      const gapMinutes = (startB.getTime() - endA.getTime()) / (1000 * 60);
      const travelTime = this.config.defaultTravelTime;

      if (gapMinutes > 0 && gapMinutes < travelTime) {
        conflicts.push({
          id: `travel-${eventA.id}-${eventB.id}`,
          type: ConflictType.TRAVEL_CONFLICT,
          severity: gapMinutes < travelTime / 2 ? ConflictSeverity.SEVERE : ConflictSeverity.MODERATE,
          eventIds: [eventA.id, eventB.id],
          description: `Insufficient travel time between "${eventA.summary}" and "${eventB.summary}" (${Math.round(gapMinutes)} min gap, ${travelTime} min needed)`,
          overlapMinutes: travelTime - gapMinutes,
          affectedTimeRange: {
            start: new Date(endA),
            end: new Date(endA.getTime() + travelTime * 60 * 1000)
          },
          suggestedResolutions: [],
          detectedAt: new Date()
        });
      }
    }

    return conflicts;
  }

  /**
   * Detect preparation time conflicts
   */
  private detectPreparationTimeConflicts(events: CalendarEvent[]): ScheduleConflict[] {
    const conflicts: ScheduleConflict[] = [];

    const sortedEvents = [...events].sort((a, b) => {
      const startA = a.start.dateTime ? new Date(a.start.dateTime).getTime() : new Date(a.start.date!).getTime();
      const startB = b.start.dateTime ? new Date(b.start.dateTime).getTime() : new Date(b.start.date!).getTime();
      return startA - startB;
    });

    for (let i = 0; i < sortedEvents.length - 1; i++) {
      const eventA = sortedEvents[i];
      const eventB = sortedEvents[i + 1];

      const endA = eventA.end.dateTime ? new Date(eventA.end.dateTime) : new Date(eventA.end.date!);
      const startB = eventB.start.dateTime ? new Date(eventB.start.dateTime) : new Date(eventB.start.date!);

      if (endA.toDateString() !== startB.toDateString()) continue;

      const gapMinutes = (startB.getTime() - endA.getTime()) / (1000 * 60);
      const prepTime = this.config.defaultPreparationTime;

      if (gapMinutes > 0 && gapMinutes < prepTime) {
        conflicts.push({
          id: `prep-${eventA.id}-${eventB.id}`,
          type: ConflictType.PREPARATION_CONFLICT,
          severity: gapMinutes < prepTime / 2 ? ConflictSeverity.MODERATE : ConflictSeverity.MINOR,
          eventIds: [eventA.id, eventB.id],
          description: `Limited preparation time between "${eventA.summary}" and "${eventB.summary}"`,
          overlapMinutes: prepTime - gapMinutes,
          affectedTimeRange: {
            start: new Date(endA),
            end: new Date(endA.getTime() + prepTime * 60 * 1000)
          },
          suggestedResolutions: [],
          detectedAt: new Date()
        });
      }
    }

    return conflicts;
  }

  /**
   * Detect recurring event conflicts
   */
  private detectRecurringConflicts(events: CalendarEvent[]): ScheduleConflict[] {
    const conflicts: ScheduleConflict[] = [];

    // Find recurring events
    const recurringEvents = events.filter(e => e.recurrence && e.recurrence.length > 0);

    // Check for conflicts between recurring events
    for (let i = 0; i < recurringEvents.length; i++) {
      for (let j = i + 1; j < recurringEvents.length; j++) {
        const eventA = recurringEvents[i];
        const eventB = recurringEvents[j];

        // Check if recurrence patterns conflict
        if (this.hasRecurringConflict(eventA, eventB)) {
          const startA = eventA.start.dateTime ? new Date(eventA.start.dateTime) : new Date(eventA.start.date!);
          const endA = eventA.end.dateTime ? new Date(eventA.end.dateTime) : new Date(eventA.end.date!);
          const durationMinutes = (endA.getTime() - startA.getTime()) / (1000 * 60);

          conflicts.push({
            id: `recurring-${eventA.id}-${eventB.id}`,
            type: ConflictType.RECURRING_CONFLICT,
            severity: ConflictSeverity.SEVERE,
            eventIds: [eventA.id, eventB.id],
            description: `Recurring events "${eventA.summary}" and "${eventB.summary}" have conflicting schedules`,
            overlapMinutes: durationMinutes,
            affectedTimeRange: {
              start: startA,
              end: endA
            },
            suggestedResolutions: [],
            detectedAt: new Date()
          });
        }
      }
    }

    return conflicts;
  }

  /**
   * Check if two recurring events have conflicting patterns
   */
  private hasRecurringConflict(eventA: CalendarEvent, eventB: CalendarEvent): boolean {
    // Simplified check - in production, would parse RRULE properly
    const recurrenceA = eventA.recurrence?.[0] || '';
    const recurrenceB = eventB.recurrence?.[0] || '';

    // Check if both are weekly on the same day
    const dayMatchA = recurrenceA.match(/BYDAY=(\w+)/);
    const dayMatchB = recurrenceB.match(/BYDAY=(\w+)/);

    if (dayMatchA && dayMatchB && dayMatchA[1] === dayMatchB[1]) {
      // Check time overlap
      const startA = eventA.start.dateTime ? new Date(eventA.start.dateTime) : new Date(eventA.start.date!);
      const endA = eventA.end.dateTime ? new Date(eventA.end.dateTime) : new Date(eventA.end.date!);
      const startB = eventB.start.dateTime ? new Date(eventB.start.dateTime) : new Date(eventB.start.date!);
      const endB = eventB.end.dateTime ? new Date(eventB.end.dateTime) : new Date(eventB.end.date!);

      return startA < endB && endA > startB;
    }

    return false;
  }

  /**
   * Generate resolution suggestions for a conflict
   */
  private generateResolutions(
    conflict: ScheduleConflict,
    events: CalendarEvent[]
  ): ConflictResolution[] {
    const resolutions: ConflictResolution[] = [];

    const eventA = events.find(e => e.id === conflict.eventIds[0]);
    const eventB = events.find(e => e.id === conflict.eventIds[1]);

    if (!eventA || !eventB) return resolutions;

    // Option 1: Reschedule event B
    const rescheduleB = this.generateRescheduleResolution(eventB, eventA, events);
    if (rescheduleB) resolutions.push(rescheduleB);

    // Option 2: Reschedule event A
    const rescheduleA = this.generateRescheduleResolution(eventA, eventB, events);
    if (rescheduleA) resolutions.push(rescheduleA);

    // Option 3: Shorten one of the events
    const shortenResolution = this.generateShortenResolution(conflict, eventA, eventB);
    if (shortenResolution) resolutions.push(shortenResolution);

    // Option 4: Merge events (if they have overlapping attendees/topics)
    const mergeResolution = this.generateMergeResolution(eventA, eventB, events);
    if (mergeResolution) resolutions.push(mergeResolution);

    // Option 5: Cancel lower priority event
    const cancelResolution = this.generateCancelResolution(eventA, eventB);
    if (cancelResolution) resolutions.push(cancelResolution);

    // Sort by feasibility and limit results
    resolutions.sort((a, b) => b.impact.feasibilityScore - a.impact.feasibilityScore);
    return resolutions.slice(0, this.config.maxResolutionsPerConflict);
  }

  /**
   * Generate reschedule resolution
   */
  private generateRescheduleResolution(
    eventToMove: CalendarEvent,
    fixedEvent: CalendarEvent,
    allEvents: CalendarEvent[]
  ): ConflictResolution | null {
    const start = eventToMove.start.dateTime ? new Date(eventToMove.start.dateTime) : new Date(eventToMove.start.date!);
    const end = eventToMove.end.dateTime ? new Date(eventToMove.end.dateTime) : new Date(eventToMove.end.date!);
    const durationMinutes = (end.getTime() - start.getTime()) / (1000 * 60);

    // Find alternative time slots
    const alternatives = this.findAlternativeSlots(eventToMove, fixedEvent, allEvents, durationMinutes);

    if (alternatives.length === 0) return null;

    const bestSlot = alternatives[0];

    return {
      id: `reschedule-${eventToMove.id}-${Date.now()}`,
      type: 'reschedule',
      targetEventId: eventToMove.id,
      proposedTime: {
        start: bestSlot.start,
        end: bestSlot.end
      },
      description: `Move "${eventToMove.summary}" to ${bestSlot.start.toLocaleString()}`,
      impact: {
        affectedAttendees: eventToMove.attendees?.map(a => a.email) || [],
        disruptionLevel: 40,
        feasibilityScore: 70
      },
      confidence: 0.75,
    };
  }

  /**
   * Find alternative time slots for an event
   */
  private findAlternativeSlots(
    eventToMove: CalendarEvent,
    fixedEvent: CalendarEvent,
    allEvents: CalendarEvent[],
    durationMinutes: number
  ): { start: Date; end: Date }[] {
    const alternatives: { start: Date; end: Date }[] = [];

    const originalStart = eventToMove.start.dateTime ? new Date(eventToMove.start.dateTime) : new Date(eventToMove.start.date!);
    const searchStart = new Date(originalStart);
    searchStart.setDate(searchStart.getDate() - 3); // Search 3 days before
    const searchEnd = new Date(originalStart);
    searchEnd.setDate(searchEnd.getDate() + 7); // Search 7 days after

    // Search in 30-minute increments during business hours
    const current = new Date(searchStart);
    current.setHours(8, 0, 0, 0);

    while (current < searchEnd) {
      // Skip weekends
      if (current.getDay() !== 0 && current.getDay() !== 6) {
        const hour = current.getHours();
        if (hour >= 8 && hour <= 17) {
          const slotEnd = new Date(current.getTime() + durationMinutes * 60 * 1000);

          // Check for conflicts with all events except the one we're moving
          const otherEvents = allEvents.filter(e => e.id !== eventToMove.id);
          const hasConflict = otherEvents.some(e => {
            const eStart = e.start.dateTime ? new Date(e.start.dateTime) : new Date(e.start.date!);
            const eEnd = e.end.dateTime ? new Date(e.end.dateTime) : new Date(e.end.date!);
            return current < eEnd && slotEnd > eStart;
          });

          if (!hasConflict) {
            alternatives.push({ start: new Date(current), end: slotEnd });
            if (alternatives.length >= 5) break;
          }
        }
      }

      current.setMinutes(current.getMinutes() + 30);
    }

    return alternatives;
  }

  /**
   * Generate shorten resolution
   */
  private generateShortenResolution(
    conflict: ScheduleConflict,
    eventA: CalendarEvent,
    eventB: CalendarEvent
  ): ConflictResolution | null {
    const startA = eventA.start.dateTime ? new Date(eventA.start.dateTime) : new Date(eventA.start.date!);
    const endA = eventA.end.dateTime ? new Date(eventA.end.dateTime) : new Date(eventA.end.date!);
    const durationA = (endA.getTime() - startA.getTime()) / (1000 * 60);

    // Suggest shortening the longer event
    const eventToShorten = durationA >= conflict.overlapMinutes ? eventA : eventB;
    const newDuration = Math.max(15, durationA - conflict.overlapMinutes);

    return {
      id: `shorten-${eventToShorten.id}-${Date.now()}`,
      type: 'shorten',
      targetEventId: eventToShorten.id,
      proposedDuration: newDuration,
      description: `Shorten "${eventToShorten.summary}" from ${Math.round(durationA)} to ${Math.round(newDuration)} minutes`,
      impact: {
        affectedAttendees: eventToShorten.attendees?.map(a => a.email) || [],
        disruptionLevel: 30,
        feasibilityScore: 60
      },
      confidence: 0.65,
    };
  }

  /**
   * Generate merge resolution
   */
  private generateMergeResolution(
    eventA: CalendarEvent,
    eventB: CalendarEvent,
    allEvents: CalendarEvent[]
  ): ConflictResolution | null {
    // Check for overlapping attendees
    const attendeesA = new Set(eventA.attendees?.map(a => a.email) || []);
    const attendeesB = new Set(eventB.attendees?.map(a => a.email) || []);
    const overlap = [...attendeesA].filter(a => attendeesB.has(a));

    // Only suggest merge if significant attendee overlap
    if (overlap.length < Math.min(attendeesA.size, attendeesB.size) * 0.5) return null;

    const startA = eventA.start.dateTime ? new Date(eventA.start.dateTime) : new Date(eventA.start.date!);
    const endA = eventA.end.dateTime ? new Date(eventA.end.dateTime) : new Date(eventA.end.date!);
    const startB = eventB.start.dateTime ? new Date(eventB.start.dateTime) : new Date(eventB.start.date!);
    const endB = eventB.end.dateTime ? new Date(eventB.end.dateTime) : new Date(eventB.end.date!);

    const mergedStart = new Date(Math.min(startA.getTime(), startB.getTime()));
    const mergedEnd = new Date(Math.max(endA.getTime(), endB.getTime()));
    const mergedDuration = (mergedEnd.getTime() - mergedStart.getTime()) / (1000 * 60);

    // Don't suggest merge if merged duration is too long
    if (mergedDuration > 120) return null;

    return {
      id: `merge-${eventA.id}-${eventB.id}`,
      type: 'merge',
      targetEventId: eventA.id,
      proposedTime: {
        start: mergedStart,
        end: mergedEnd
      },
      description: `Merge "${eventA.summary}" and "${eventB.summary}" into a single meeting`,
      impact: {
        affectedAttendees: [...new Set([...attendeesA, ...attendeesB])],
        disruptionLevel: 50,
        feasibilityScore: 45
      },
      confidence: 0.5,
    };
  }

  /**
   * Generate cancel resolution
   */
  private generateCancelResolution(
    eventA: CalendarEvent,
    eventB: CalendarEvent
  ): ConflictResolution | null {
    // Determine which event to cancel based on attendee count and duration
    const attendeesA = eventA.attendees?.length || 0;
    const attendeesB = eventB.attendees?.length || 0;

    const startA = eventA.start.dateTime ? new Date(eventA.start.dateTime) : new Date(eventA.start.date!);
    const endA = eventA.end.dateTime ? new Date(eventA.end.dateTime) : new Date(eventA.end.date!);
    const startB = eventB.start.dateTime ? new Date(eventB.start.dateTime) : new Date(eventB.start.date!);
    const endB = eventB.end.dateTime ? new Date(eventB.end.dateTime) : new Date(eventB.end.date!);

    const durationA = (endA.getTime() - startA.getTime()) / (1000 * 60);
    const durationB = (endB.getTime() - startB.getTime()) / (1000 * 60);

    // Score each event (lower score = better candidate for cancellation)
    const scoreA = attendeesA * 10 + durationA;
    const scoreB = attendeesB * 10 + durationB;

    const eventToCancel = scoreA <= scoreB ? eventA : eventB;

    return {
      id: `cancel-${eventToCancel.id}-${Date.now()}`,
      type: 'cancel',
      targetEventId: eventToCancel.id,
      description: `Cancel "${eventToCancel.summary}" to resolve conflict`,
      impact: {
        affectedAttendees: eventToCancel.attendees?.map(a => a.email) || [],
        disruptionLevel: 80,
        feasibilityScore: 30
      },
      confidence: 0.4,
    };
  }

  /**
   * Resolve a specific conflict
   * 
   * @param conflict - Conflict to resolve
   * @param events - All calendar events
   * @param resolution - Selected resolution
   * @returns Updated events array
   */
  resolveConflict(
    conflict: ScheduleConflict,
    events: CalendarEvent[],
    resolution: ConflictResolution
  ): CalendarEvent[] {
    this.logger.info('Resolving conflict', {
      conflictId: conflict.id,
      resolutionType: resolution.type
    });

    const updatedEvents = [...events];
    const targetIndex = updatedEvents.findIndex(e => e.id === resolution.targetEventId);

    if (targetIndex === -1) {
      this.logger.warn('Target event not found for resolution', {
        targetEventId: resolution.targetEventId
      });
      return events;
    }

    const targetEvent = { ...updatedEvents[targetIndex] };

    switch (resolution.type) {
      case 'reschedule':
        if (resolution.proposedTime) {
          targetEvent.start = {
            ...targetEvent.start,
            dateTime: resolution.proposedTime.start.toISOString()
          };
          targetEvent.end = {
            ...targetEvent.end,
            dateTime: resolution.proposedTime.end.toISOString()
          };
        }
        break;

      case 'shorten':
        if (resolution.proposedDuration) {
          const start = targetEvent.start.dateTime ? new Date(targetEvent.start.dateTime) : new Date(targetEvent.start.date!);
          const newEnd = new Date(start.getTime() + resolution.proposedDuration * 60 * 1000);
          targetEvent.end = {
            ...targetEvent.end,
            dateTime: newEnd.toISOString()
          };
        }
        break;

      case 'cancel':
        targetEvent.status = CalendarEventStatus.CANCELLED;
        break;

      case 'merge':
        // Merge is handled by creating a new event and cancelling the other
        targetEvent.status = CalendarEventStatus.CANCELLED;
        break;
    }

    updatedEvents[targetIndex] = targetEvent;
    return updatedEvents;
  }

  /**
   * Auto-resolve minor conflicts
   * 
   * @param events - Calendar events
   * @returns Updated events with auto-resolved conflicts
   */
  autoResolveMinorConflicts(events: CalendarEvent[]): CalendarEvent[] {
    if (!this.config.autoResolveMinorConflicts) return events;

    const { conflicts } = this.detectConflicts(events);
    let updatedEvents = [...events];

    for (const conflict of conflicts) {
      if (conflict.severity === ConflictSeverity.MINOR && conflict.suggestedResolutions.length > 0) {
        const bestResolution = conflict.suggestedResolutions[0];
        updatedEvents = this.resolveConflict(conflict, updatedEvents, bestResolution);
      }
    }

    return updatedEvents;
  }

  /**
   * Get conflict summary statistics
   * 
   * @param events - Calendar events
   * @returns Conflict statistics
   */
  getConflictStatistics(events: CalendarEvent[]): {
    totalConflicts: number;
    byType: Record<ConflictType, number>;
    bySeverity: Record<ConflictSeverity, number>;
    averageOverlapMinutes: number;
  } {
    const { conflicts } = this.detectConflicts(events);

    const byType: Record<string, number> = {};
    const bySeverity: Record<string, number> = {};
    let totalOverlap = 0;

    for (const conflict of conflicts) {
      byType[conflict.type] = (byType[conflict.type] || 0) + 1;
      bySeverity[conflict.severity] = (bySeverity[conflict.severity] || 0) + 1;
      totalOverlap += conflict.overlapMinutes;
    }

    return {
      totalConflicts: conflicts.length,
      byType: byType as Record<ConflictType, number>,
      bySeverity: bySeverity as Record<ConflictSeverity, number>,
      averageOverlapMinutes: conflicts.length > 0 ? totalOverlap / conflicts.length : 0
    };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<ConflictResolutionConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): ConflictResolutionConfig {
    return { ...this.config };
  }
}

/**
 * Factory function to create ConflictResolutionService
 * 
 * @param config - Optional configuration overrides
 * @param logger - Optional logger instance
 * @returns ConflictResolutionService instance
 */
export function createConflictResolutionService(
  config?: Partial<ConflictResolutionConfig>,
  logger?: ServiceLogger
): ConflictResolutionService {
  return new ConflictResolutionService(config, logger);
}
