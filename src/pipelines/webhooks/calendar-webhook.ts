/**
 * Casper Data Sync Pipeline - Calendar Webhook Handler
 * 
 * Handles Calendar push notifications from Google Pub/Sub.
 * Processes event changes to sync new, modified, or deleted calendar events.
 * 
 * @module @casper/pipelines/webhooks/calendar-webhook
 */

import { Firestore } from '@google-cloud/firestore';
import { CalendarService } from '../../../integrations/google/services/calendar';
import {
  GoogleWebhookPayload,
  WebhookEvent,
  WebhookEventType,
  WebhookProcessingStatus,
  SyncJobConfig,
  SyncJobType
} from '../types';
import { GoogleServiceType } from '../../../integrations/google/types';
import { getLogger } from '../../../bot/utils/logger';
import { createSyncError } from '../sync/retry-handler';

// Shim for crypto when @types/node is not available
declare const require: (name: string) => any;

/**
 * Generate a unique identifier
 */
function generateId(): string {
  try {
    const crypto = require('crypto');
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).substring(2)}`;
  }
}

/**
 * Calendar Webhook Handler
 * 
 * Processes Calendar push notifications from Google Pub/Sub.
 * When a notification is received, it:
 * 1. Validates the notification
 * 2. Fetches changed events from Calendar API
 * 3. Processes each event change
 * 4. Updates local data accordingly
 */
export class CalendarWebhookHandler {
  private calendarService: CalendarService;
  private firestore: Firestore;
  private webhookCollectionName: string;
  
  constructor(
    calendarService: CalendarService,
    firestore: Firestore,
    webhookCollectionName: string = 'webhook_events'
  ) {
    this.calendarService = calendarService;
    this.firestore = firestore;
    this.webhookCollectionName = webhookCollectionName;
  }
  
  /**
   * Process a Calendar webhook notification
   * 
   * @param userId - User ID associated with the webhook
   * @param payload - Webhook payload from Pub/Sub
   * @returns Processing result
   */
  async processWebhook(
    userId: string,
    payload: GoogleWebhookPayload
  ): Promise<WebhookEvent> {
    const eventId = generateId();
    const webhookEvent: WebhookEvent = {
      eventId,
      serviceType: GoogleServiceType.CALENDAR,
      userId,
      eventType: WebhookEventType.UNKNOWN,
      rawPayload: payload,
      receivedAt: new Date(),
      processingStatus: WebhookProcessingStatus.RECEIVED
    };
    
    getLogger().info('Processing Calendar webhook', {
      eventId,
      userId,
      resourceId: payload.resourceId
    });
    
    try {
      // Validate the webhook payload
      this.validateWebhookPayload(payload);
      
      // Update status to processing
      webhookEvent.processingStatus = WebhookProcessingStatus.PROCESSING;
      await this.saveWebhookEvent(webhookEvent);
      
      // Fetch recent events to process changes
      await this.processRecentEvents(userId);
      
      // Mark as completed
      webhookEvent.processingStatus = WebhookProcessingStatus.COMPLETED;
      await this.saveWebhookEvent(webhookEvent);
      
      getLogger().info('Calendar webhook processed successfully', { eventId });
    } catch (error) {
      const syncError = createSyncError(
        error instanceof Error ? error : new Error(String(error)),
        undefined,
        0,
        { eventId, userId }
      );
      
      webhookEvent.processingStatus = WebhookProcessingStatus.FAILED;
      webhookEvent.errors = [syncError];
      await this.saveWebhookEvent(webhookEvent);
      
      getLogger().error('Failed to process Calendar webhook', error instanceof Error ? error : new Error(String(error)), {
        eventId
      });
    }
    
    return webhookEvent;
  }
  
  /**
   * Validate webhook payload
   */
  private validateWebhookPayload(payload: GoogleWebhookPayload): void {
    if (!payload.resourceId) {
      throw new Error('Missing resourceId in webhook payload');
    }
    
    if (!payload.resourceUri) {
      throw new Error('Missing resourceUri in webhook payload');
    }
    
    // Validate resource URI format
    if (!payload.resourceUri.includes('calendar')) {
      throw new Error('Invalid resourceUri for Calendar webhook');
    }
  }
  
  /**
   * Process recent calendar events
   */
  private async processRecentEvents(userId: string): Promise<void> {
    try {
      // Fetch recent events (last 24 hours)
      const timeMin = new Date();
      timeMin.setHours(timeMin.getHours() - 24);
      
      const response = await this.calendarService.listEvents(userId, {
        maxResults: 100,
        timeMin: timeMin.toISOString(),
        showDeleted: true, // Include deleted events
        singleEvents: false,
        orderBy: 'updated'
      });
      
      if (response.events && response.events.length > 0) {
        for (const event of response.events) {
          await this.processCalendarEvent(userId, event);
        }
      }
    } catch (error) {
      getLogger().error('Failed to fetch calendar events', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }
  
  /**
   * Process a single calendar event
   */
  private async processCalendarEvent(
    userId: string,
    event: Record<string, unknown>
  ): Promise<void> {
    const status = event.status as string;
    const eventId = event.id as string;
    
    let eventType: WebhookEventType;
    
    if (status === 'cancelled') {
      eventType = WebhookEventType.CALENDAR_EVENT_DELETED;
      getLogger().info('Calendar event deleted', { eventId, userId });
    } else if (event.created === event.updated) {
      eventType = WebhookEventType.CALENDAR_EVENT_CREATED;
      getLogger().info('Calendar event created', { eventId, userId });
    } else {
      eventType = WebhookEventType.CALENDAR_EVENT_UPDATED;
      getLogger().info('Calendar event updated', { eventId, userId });
    }
    
    // The actual sync would be handled by the sync job
    // Here we just log the event
  }
  
  /**
   * Save webhook event to Firestore
   */
  private async saveWebhookEvent(event: WebhookEvent): Promise<void> {
    const docRef = this.firestore
      .collection(this.webhookCollectionName)
      .doc(event.eventId);
    
    await docRef.set({
      ...event,
      receivedAt: event.receivedAt.toISOString(),
      errors: event.errors?.map(e => ({
        ...e,
        timestamp: e.timestamp.toISOString()
      }))
    });
  }
  
  /**
   * Create a sync job config from webhook event
   */
  createSyncJobFromWebhook(event: WebhookEvent): SyncJobConfig {
    return {
      jobId: `webhook-sync-${event.eventId}`,
      jobType: SyncJobType.WEBHOOK_SYNC,
      serviceType: GoogleServiceType.CALENDAR,
      userId: event.userId,
      batchSize: 50,
      maxRetries: 3,
      initialBackoffMs: 1000,
      maxBackoffMs: 30000,
      backoffMultiplier: 2,
      enableJitter: true,
      timeoutMs: 120000,
      useBigtable: true,
      encryptSensitiveData: true
    };
  }
}

/**
 * Create a Calendar webhook handler instance
 */
export function createCalendarWebhookHandler(
  calendarService: CalendarService,
  firestore: Firestore,
  collectionName?: string
): CalendarWebhookHandler {
  return new CalendarWebhookHandler(calendarService, firestore, collectionName);
}
