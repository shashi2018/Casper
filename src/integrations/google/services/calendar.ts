/**
 * Casper Google Integration - Calendar API Service
 * 
 * Implements Google Calendar API integration for schedule management
 * including event reading, creation, modification, and availability checking.
 * 
 * @module @casper/integrations/google/services/calendar
 */

import { BaseGoogleService } from './base';
import { TokenManager } from '../oauth/token-manager';
import {
  CalendarEvent,
  CalendarEventDateTime,
  CalendarEventAttendee,
  CalendarEventStatus,
  CalendarReminders,
  CalendarConferenceData,
  CalendarListParams,
  CalendarCreateEventParams,
  CalendarFreeBusyQuery,
  CalendarFreeBusyResponse,
  CalendarScheduleSummary,
  GoogleServiceType,
  GoogleApiResponse,
  GoogleScope
} from '../types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Calendar API Service
 * 
 * Provides methods for interacting with the Google Calendar API including:
 * - Listing and fetching events
 * - Event creation and modification
 * - Free/busy availability checking
 * - Schedule summary generation
 */
export class CalendarService extends BaseGoogleService {
  constructor(tokenManager: TokenManager) {
    super(GoogleServiceType.CALENDAR, tokenManager);
  }

  /**
   * List calendar events
   */
  async listEvents(
    userId: string,
    params: CalendarListParams = {}
  ): Promise<{ events: CalendarEvent[]; nextPageToken?: string }> {
    const queryParams: Record<string, string> = {};
    
    if (params.maxResults) queryParams.maxResults = params.maxResults.toString();
    if (params.pageToken) queryParams.pageToken = params.pageToken;
    if (params.timeMin) queryParams.timeMin = params.timeMin;
    if (params.timeMax) queryParams.timeMax = params.timeMax;
    if (params.showDeleted !== undefined) queryParams.showDeleted = params.showDeleted.toString();
    if (params.singleEvents !== undefined) queryParams.singleEvents = params.singleEvents.toString();
    if (params.orderBy) queryParams.orderBy = params.orderBy;

    const calendarId = params.calendarId || 'primary';
    
    const response = await this.makeRequest<{ items?: Array<Record<string, unknown>>; nextPageToken?: string }>(`/calendars/${calendarId}/events`, {
      userId,
      queryParams
    });

    const events = (response.data.items || []).map(item => this.parseCalendarEvent(item));
    
    return {
      events,
      nextPageToken: response.data.nextPageToken
    };
  }

  /**
   * Get a specific event by ID
   */
  async getEvent(userId: string, eventId: string, calendarId: string = 'primary'): Promise<CalendarEvent> {
    const response = await this.makeRequest<Record<string, unknown>>(`/calendars/${calendarId}/events/${eventId}`, {
      userId
    });

    return this.parseCalendarEvent(response.data);
  }

  /**
   * Create a new calendar event
   */
  async createEvent(
    userId: string,
    params: CalendarCreateEventParams,
    calendarId: string = 'primary'
  ): Promise<CalendarEvent> {
    const body: Record<string, unknown> = {
      summary: params.summary,
      description: params.description,
      location: params.location,
      start: params.start,
      end: params.end
    };

    if (params.attendees?.length) {
      body.attendees = params.attendees.map(a => ({ email: a.email, displayName: a.displayName }));
    }

    if (params.reminders) {
      body.reminders = params.reminders;
    }

    if (params.conferenceData) {
      body.conferenceData = params.conferenceData;
    }

    if (params.recurrence?.length) {
      body.recurrence = params.recurrence;
    }

    if (params.colorId) {
      body.colorId = params.colorId;
    }

    const response = await this.makeRequest<Record<string, unknown>>(`/calendars/${calendarId}/events`, {
      userId,
      method: 'POST',
      body,
      queryParams: params.sendNotifications !== undefined 
        ? { sendNotifications: params.sendNotifications.toString() } 
        : undefined
    });

    return this.parseCalendarEvent(response.data);
  }

  /**
   * Update an existing event
   */
  async updateEvent(
    userId: string,
    eventId: string,
    updates: Partial<CalendarCreateEventParams>,
    calendarId: string = 'primary'
  ): Promise<CalendarEvent> {
    const body: Record<string, unknown> = {};

    if (updates.summary !== undefined) body.summary = updates.summary;
    if (updates.description !== undefined) body.description = updates.description;
    if (updates.location !== undefined) body.location = updates.location;
    if (updates.start) body.start = updates.start;
    if (updates.end) body.end = updates.end;
    if (updates.attendees) body.attendees = updates.attendees;
    if (updates.reminders) body.reminders = updates.reminders;
    if (updates.conferenceData) body.conferenceData = updates.conferenceData;
    if (updates.recurrence) body.recurrence = updates.recurrence;
    if (updates.colorId) body.colorId = updates.colorId;

    const response = await this.makeRequest<Record<string, unknown>>(`/calendars/${calendarId}/events/${eventId}`, {
      userId,
      method: 'PATCH',
      body
    });

    return this.parseCalendarEvent(response.data);
  }

  /**
   * Delete an event
   */
  async deleteEvent(userId: string, eventId: string, calendarId: string = 'primary'): Promise<void> {
    await this.makeRequest(`/calendars/${calendarId}/events/${eventId}`, {
      userId,
      method: 'DELETE'
    });
  }

  /**
   * Query free/busy availability
   */
  async queryFreeBusy(
    userId: string,
    query: CalendarFreeBusyQuery
  ): Promise<CalendarFreeBusyResponse> {
    const response = await this.makeRequest<CalendarFreeBusyResponse>('/freeBusy', {
      userId,
      method: 'POST',
      body: query as unknown as Record<string, unknown>
    });

    return response.data;
  }

  /**
   * Get schedule summary for a time range
   */
  async getScheduleSummary(
    userId: string,
    timeMin: Date,
    timeMax: Date,
    calendarId: string = 'primary'
  ): Promise<CalendarScheduleSummary> {
    const { events } = await this.listEvents(userId, {
      calendarId,
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      singleEvents: true,
      orderBy: 'startTime'
    });

    // Calculate busy and free periods
    const busyPeriods: { start: Date; end: Date }[] = [];
    let totalBusyMinutes = 0;

    for (const event of events) {
      if (event.status === CalendarEventStatus.CANCELLED) continue;
      if (event.transparency === 'transparent') continue;

      const start = event.start.dateTime ? new Date(event.start.dateTime) : null;
      const end = event.end.dateTime ? new Date(event.end.dateTime) : null;

      if (start && end) {
        busyPeriods.push({ start, end });
        totalBusyMinutes += (end.getTime() - start.getTime()) / (1000 * 60);
      }
    }

    // Calculate free periods
    const freePeriods: { start: Date; end: Date }[] = [];
    let currentTime = timeMin;

    for (const busy of busyPeriods) {
      if (busy.start > currentTime) {
        freePeriods.push({ start: currentTime, end: busy.start });
      }
      if (busy.end > currentTime) {
        currentTime = busy.end;
      }
    }

    // Add remaining time as free
    if (currentTime < timeMax) {
      freePeriods.push({ start: currentTime, end: timeMax });
    }

    const totalMinutes = (timeMax.getTime() - timeMin.getTime()) / (1000 * 60);
    const totalFreeMinutes = totalMinutes - totalBusyMinutes;

    return {
      calendarId,
      timeMin,
      timeMax,
      events,
      busyPeriods,
      freePeriods,
      totalBusyMinutes: Math.round(totalBusyMinutes),
      totalFreeMinutes: Math.round(totalFreeMinutes)
    };
  }

  /**
   * Find available time slots
   */
  async findAvailableSlots(
    userId: string,
    timeMin: Date,
    timeMax: Date,
    durationMinutes: number,
    calendarId: string = 'primary'
  ): Promise<{ start: Date; end: Date }[]> {
    const summary = await this.getScheduleSummary(userId, timeMin, timeMax, calendarId);
    const durationMs = durationMinutes * 60 * 1000;

    return summary.freePeriods
      .filter(period => (period.end.getTime() - period.start.getTime()) >= durationMs)
      .map(period => ({
        start: period.start,
        end: new Date(period.start.getTime() + durationMs)
      }));
  }

  /**
   * Get calendar list
   */
  async getCalendarList(userId: string): Promise<{ id: string; summary: string; description?: string; timeZone?: string; primary?: boolean }[]> {
    const response = await this.makeRequest<{ items?: Array<Record<string, unknown>> }>('/users/me/calendarList', {
      userId
    });

    return (response.data.items || []).map(item => ({
      id: item.id as string,
      summary: item.summary as string,
      description: item.description as string | undefined,
      timeZone: item.timeZone as string | undefined,
      primary: item.primary as boolean | undefined
    }));
  }

  /**
   * Get primary calendar ID
   */
  async getPrimaryCalendarId(userId: string): Promise<string> {
    const profile = await this.makeRequest<{ id: string }>('/users/me/calendarList/primary', {
      userId
    });

    return profile.data.id;
  }

  /**
   * Parse Calendar API response into CalendarEvent
   */
  private parseCalendarEvent(data: Record<string, unknown>): CalendarEvent {
    const start = data.start as Record<string, string> | undefined;
    const end = data.end as Record<string, string> | undefined;

    const event: CalendarEvent = {
      id: data.id as string,
      summary: data.summary as string || '',
      description: data.description as string | undefined,
      location: data.location as string | undefined,
      start: start ? {
        dateTime: start.dateTime,
        date: start.date,
        timeZone: start.timeZone
      } : { dateTime: undefined, date: undefined },
      end: end ? {
        dateTime: end.dateTime,
        date: end.date,
        timeZone: end.timeZone
      } : { dateTime: undefined, date: undefined },
      status: (data.status as CalendarEventStatus) || CalendarEventStatus.CONFIRMED,
      visibility: data.visibility as CalendarEvent['visibility'],
      transparency: data.transparency as CalendarEvent['transparency'],
      created: data.created ? new Date(data.created as string) : new Date(),
      updated: data.updated ? new Date(data.updated as string) : new Date(),
      htmlLink: data.htmlLink as string | undefined,
      colorId: data.colorId as string | undefined
    };

    // Parse creator
    if (data.creator) {
      const creator = data.creator as Record<string, string>;
      event.creator = {
        email: creator.email || '',
        displayName: creator.displayName,
        self: Boolean(creator.self)
      };
    }

    // Parse organizer
    if (data.organizer) {
      const organizer = data.organizer as Record<string, string>;
      event.organizer = {
        email: organizer.email || '',
        displayName: organizer.displayName,
        organizer: true,
        self: Boolean(organizer.self)
      };
    }

    // Parse attendees
    if (data.attendees) {
      event.attendees = (data.attendees as Array<Record<string, string>>).map(a => ({
        email: a.email || '',
        displayName: a.displayName,
        responseStatus: a.responseStatus as CalendarEventAttendee['responseStatus'],
        optional: Boolean(a.optional),
        organizer: Boolean(a.organizer),
        self: Boolean(a.self)
      }));
    }

    // Parse reminders
    if (data.reminders) {
      const reminders = data.reminders as Record<string, unknown>;
      event.reminders = {
        useDefault: (reminders.useDefault as boolean) ?? true,
        overrides: (reminders.overrides as Array<Record<string, unknown>>)?.map(o => ({
          method: o.method as 'email' | 'popup',
          minutes: o.minutes as number
        }))
      };
    }

    // Parse recurrence
    if (data.recurrence) {
      event.recurrence = data.recurrence as string[];
    }

    // Parse conference data
    if (data.conferenceData) {
      event.conferenceData = data.conferenceData as CalendarConferenceData;
    }

    return event;
  }

  /**
   * Check if user has required Calendar scopes
   */
  async checkRequiredScopes(userId: string): Promise<{ hasRequiredScopes: boolean; missingScopes: GoogleScope[] }> {
    const metadata = await this.tokenManager.getTokenMetadata(userId, GoogleServiceType.CALENDAR);
    
    if (!metadata) {
      return { hasRequiredScopes: false, missingScopes: [GoogleScope.CALENDAR_READONLY] };
    }

    const requiredScopes = [GoogleScope.CALENDAR_READONLY, GoogleScope.CALENDAR_EVENTS_READONLY];
    const missingScopes = requiredScopes.filter(scope => !metadata.scopes?.includes(scope));

    return {
      hasRequiredScopes: missingScopes.length === 0,
      missingScopes
    };
  }
}
