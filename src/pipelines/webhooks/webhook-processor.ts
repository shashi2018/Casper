/**
 * Casper Data Sync Pipeline - Webhook Processor
 * 
 * Centralized webhook processing system that routes incoming webhook
 * events to the appropriate handlers and manages deduplication.
 * 
 * @module @casper/pipelines/webhooks/webhook-processor
 */

import { Firestore } from '@google-cloud/firestore';
import { GmailService } from '../../../integrations/google/services/gmail';
import { CalendarService } from '../../../integrations/google/services/calendar';
import {
  GoogleWebhookPayload,
  WebhookEvent,
  WebhookEventType,
  WebhookProcessingStatus,
  PubSubMessage
} from '../types';
import { GoogleServiceType } from '../../../integrations/google/types';
import { GmailWebhookHandler } from './gmail-webhook';
import { CalendarWebhookHandler } from './calendar-webhook';
import { getLogger } from '../../../bot/utils/logger';

// Shim for Buffer when @types/node is not available
declare const Buffer: {
  from(data: string, encoding?: string): { toString(encoding: string): string };
};

/**
 * Deduplication window in milliseconds (5 minutes)
 */
const DEDUP_WINDOW_MS = 5 * 60 * 1000;

/**
 * Webhook Processor
 * 
 * Centralized processor that:
 * - Receives webhook events from Pub/Sub
 * - Deduplicates events
 * - Routes to appropriate service handlers
 * - Tracks processing status
 */
export class WebhookProcessor {
  private firestore: Firestore;
  private gmailHandler: GmailWebhookHandler | null = null;
  private calendarHandler: CalendarWebhookHandler | null = null;
  private dedupCollectionName: string;
  
  constructor(
    firestore: Firestore,
    gmailService: GmailService | null,
    calendarService: CalendarService | null,
    dedupCollectionName: string = 'webhook_dedup'
  ) {
    this.firestore = firestore;
    this.dedupCollectionName = dedupCollectionName;
    
    if (gmailService) {
      this.gmailHandler = new GmailWebhookHandler(gmailService, firestore);
    }
    
    if (calendarService) {
      this.calendarHandler = new CalendarWebhookHandler(calendarService, firestore);
    }
  }
  
  /**
   * Process a Pub/Sub message containing webhook notification
   */
  async processPubSubMessage(message: PubSubMessage): Promise<void> {
    try {
      // Decode message data
      const data = JSON.parse(Buffer.from(message.data, 'base64').toString('utf-8'));
      
      getLogger().info('Received webhook Pub/Sub message', {
        messageId: message.messageId,
        attributes: message.attributes
      });
      
      // Extract service type from attributes
      const serviceType = message.attributes.serviceType as GoogleServiceType;
      const userId = message.attributes.userId;
      
      if (!userId) {
        throw new Error('Missing userId in message attributes');
      }
      
      // Check for deduplication
      const isDuplicate = await this.isDuplicate(message.messageId);
      
      if (isDuplicate) {
        getLogger().info('Duplicate webhook message, skipping', {
          messageId: message.messageId
        });
        return;
      }
      
      // Process based on service type
      switch (serviceType) {
        case GoogleServiceType.GMAIL:
          await this.processGmailWebhook(userId, data);
          break;
        case GoogleServiceType.CALENDAR:
          await this.processCalendarWebhook(userId, data);
          break;
        default:
          getLogger().warn('Unknown service type in webhook message', {
            serviceType,
            messageId: message.messageId
          });
      }
      
      // Mark as processed for dedup
      await this.markProcessed(message.messageId);
      
    } catch (error) {
      getLogger().error('Failed to process webhook Pub/Sub message', error instanceof Error ? error : new Error(String(error)), {
        messageId: message.messageId
      });
      throw error;
    }
  }
  
  /**
   * Process a Gmail webhook
   */
  async processGmailWebhook(userId: string, payload: GoogleWebhookPayload): Promise<WebhookEvent | null> {
    if (!this.gmailHandler) {
      getLogger().warn('Gmail webhook handler not initialized');
      return null;
    }
    
    return this.gmailHandler.processWebhook(userId, payload);
  }
  
  /**
   * Process a Calendar webhook
   */
  async processCalendarWebhook(userId: string, payload: GoogleWebhookPayload): Promise<WebhookEvent | null> {
    if (!this.calendarHandler) {
      getLogger().warn('Calendar webhook handler not initialized');
      return null;
    }
    
    return this.calendarHandler.processWebhook(userId, payload);
  }
  
  /**
   * Check if a message is a duplicate
   */
  private async isDuplicate(messageId: string): Promise<boolean> {
    const docRef = this.firestore
      .collection(this.dedupCollectionName)
      .doc(messageId);
    
    const doc = await docRef.get();
    
    if (doc.exists) {
      const data = doc.data();
      const processedAt = new Date(data?.processedAt as string);
      const now = new Date();
      
      // Check if within dedup window
      if (now.getTime() - processedAt.getTime() < DEDUP_WINDOW_MS) {
        return true;
      }
      
      // Clean up old entry
      await docRef.delete();
    }
    
    return false;
  }
  
  /**
   * Mark a message as processed
   */
  private async markProcessed(messageId: string): Promise<void> {
    const docRef = this.firestore
      .collection(this.dedupCollectionName)
      .doc(messageId);
    
    await docRef.set({
      messageId,
      processedAt: new Date().toISOString()
    });
  }
  
  /**
   * Clean up old dedup entries
   */
  async cleanupDedupEntries(): Promise<number> {
    const cutoffDate = new Date(Date.now() - DEDUP_WINDOW_MS);
    
    const snapshot = await this.firestore
      .collection(this.dedupCollectionName)
      .where('processedAt', '<', cutoffDate.toISOString())
      .get();
    
    const batch = this.firestore.batch();
    snapshot.docs.forEach((doc: { ref: { delete: () => Promise<void> } }) => {
      batch.delete(doc.ref);
    });
    
    await batch.commit();
    
    getLogger().info('Cleaned up old dedup entries', { count: snapshot.size });
    
    return snapshot.size;
  }
}

/**
 * Create a webhook processor instance
 */
export function createWebhookProcessor(
  firestore: Firestore,
  gmailService: GmailService | null,
  calendarService: CalendarService | null
): WebhookProcessor {
  return new WebhookProcessor(firestore, gmailService, calendarService);
}
