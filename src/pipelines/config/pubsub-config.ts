/**
 * Casper Data Sync Pipeline - Pub/Sub Configuration
 * 
 * Defines Pub/Sub topics and subscriptions for the sync pipeline.
 * Used for Cloud Functions deployment and message routing.
 * 
 * @module @casper/pipelines/config/pubsub-config
 */

import { GoogleServiceType } from '../../../integrations/google/types';

// Shim for process when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Pub/Sub topic configuration
 */
export interface PubSubTopicConfig {
  /** Topic name */
  name: string;
  /** Topic description */
  description: string;
  /** Labels for the topic */
  labels?: Record<string, string>;
}

/**
 * Pub/Sub subscription configuration
 */
export interface PubSubSubscriptionConfig {
  /** Subscription name */
  name: string;
  /** Topic name this subscription listens to */
  topic: string;
  /** Push endpoint for Cloud Function */
  pushEndpoint?: string;
  /** Acknowledgement deadline in seconds */
  ackDeadlineSeconds: number;
  /** Message retention duration in seconds */
  messageRetentionDuration: number;
  /** Maximum delivery attempts */
  maxDeliveryAttempts: number;
  /** Dead letter topic name */
  deadLetterTopic?: string;
  /** Labels for the subscription */
  labels?: Record<string, string>;
}

/**
 * Get the project ID from environment
 */
function getProjectId(): string {
  return process.env.GOOGLE_CLOUD_PROJECT || 'casper-project';
}

/**
 * Get the region from environment
 */
function getRegion(): string {
  return process.env.GOOGLE_CLOUD_REGION || 'us-central1';
}

/**
 * Get the full topic name with project prefix
 */
export function getFullTopicName(topicName: string): string {
  return `projects/${getProjectId()}/topics/${topicName}`;
}

/**
 * Get the full subscription name with project prefix
 */
export function getFullSubscriptionName(subscriptionName: string): string {
  return `projects/${getProjectId()}/subscriptions/${subscriptionName}`;
}

/**
 * Pub/Sub topics for the sync pipeline
 */
export const PUBSUB_TOPICS: Record<string, PubSubTopicConfig> = {
  // Gmail sync topics
  GMAIL_FULL_SYNC: {
    name: 'casper-sync-gmail-full',
    description: 'Triggers full Gmail sync for a user',
    labels: { service: 'gmail', syncType: 'full' }
  },
  GMAIL_INCREMENTAL_SYNC: {
    name: 'casper-sync-gmail-incremental',
    description: 'Triggers incremental Gmail sync for a user',
    labels: { service: 'gmail', syncType: 'incremental' }
  },
  GMAIL_WEBHOOK: {
    name: 'casper-sync-gmail-webhook',
    description: 'Re Gmail push notifications',
    labels: { service: 'gmail', type: 'webhook' }
  },
  
  // Calendar sync topics
  CALENDAR_FULL_SYNC: {
    name: 'casper-sync-calendar-full',
    description: 'Triggers full Calendar sync for a user',
    labels: { service: 'calendar', syncType: 'full' }
  },
  CALENDAR_INCREMENTAL_SYNC: {
    name: 'casper-sync-calendar-incremental',
    description: 'Triggers incremental Calendar sync for a user',
    labels: { service: 'calendar', syncType: 'incremental' }
  },
  CALENDAR_WEBHOOK: {
    name: 'casper-sync-calendar-webhook',
    description: 'Receives Calendar push notifications',
    labels: { service: 'calendar', type: 'webhook' }
  },
  
  // Monitoring topics
  HEALTH_CHECK: {
    name: 'casper-sync-health-check',
    description: 'Triggers health check for sync pipeline',
    labels: { type: 'monitoring' }
  },
  METRICS_COLLECTION: {
    name: 'casper-sync-metrics',
    description: 'Triggers metrics collection',
    labels: { type: 'monitoring' }
  }
};

/**
 * Pub/Sub subscriptions for the sync pipeline
 */
export const PUBSUB_SUBSCRIPTIONS: Record<string, PubSubSubscriptionConfig> = {
  // Gmail sync subscriptions
  GMAIL_FULL_SYNC_SUB: {
    name: 'casper-sync-gmail-full-sub',
    topic: 'casper-sync-gmail-full',
    pushEndpoint: `https://${getRegion()}-${getProjectId()}.cloudfunctions.net/gmailFullSync`,
    ackDeadlineSeconds: 300,
    messageRetentionDuration: 604800, // 7 days
    maxDeliveryAttempts: 5,
    deadLetterTopic: 'casper-sync-gmail-full-dlq',
    labels: { service: 'gmail', syncType: 'full' }
  },
  GMAIL_INCREMENTAL_SYNC_SUB: {
    name: 'casper-sync-gmail-incremental-sub',
    topic: 'casper-sync-gmail-incremental',
    pushEndpoint: `https://${getRegion()}-${getProjectId()}.cloudfunctions.net/gmailIncrementalSync`,
    ackDeadlineSeconds: 180,
    messageRetentionDuration: 604800,
    maxDeliveryAttempts: 5,
    deadLetterTopic: 'casper-sync-gmail-incremental-dlq',
    labels: { service: 'gmail', syncType: 'incremental' }
  },
  GMAIL_WEBHOOK_SUB: {
    name: 'casper-sync-gmail-webhook-sub',
    topic: 'casper-sync-gmail-webhook',
    pushEndpoint: `https://${getRegion()}-${getProjectId()}.cloudfunctions.net/webhookProcessor`,
    ackDeadlineSeconds: 60,
    messageRetentionDuration: 604800,
    maxDeliveryAttempts: 3,
    deadLetterTopic: 'casper-sync-gmail-webhook-dlq',
    labels: { service: 'gmail', type: 'webhook' }
  },
  
  // Calendar sync subscriptions
  CALENDAR_FULL_SYNC_SUB: {
    name: 'casper-sync-calendar-full-sub',
    topic: 'casper-sync-calendar-full',
    pushEndpoint: `https://${getRegion()}-${getProjectId()}.cloudfunctions.net/calendarFullSync`,
    ackDeadlineSeconds: 300,
    messageRetentionDuration: 604800,
    maxDeliveryAttempts: 5,
    deadLetterTopic: 'casper-sync-calendar-full-dlq',
    labels: { service: 'calendar', syncType: 'full' }
  },
  CALENDAR_INCREMENTAL_SYNC_SUB: {
    name: 'casper-sync-calendar-incremental-sub',
    topic: 'casper-sync-calendar-incremental',
    pushEndpoint: `https://${getRegion()}-${getProjectId()}.cloudfunctions.net/calendarIncrementalSync`,
    ackDeadlineSeconds: 180,
    messageRetentionDuration: 604800,
    maxDeliveryAttempts: 5,
    deadLetterTopic: 'casper-sync-calendar-incremental-dlq',
    labels: { service: 'calendar', syncType: 'incremental' }
  },
  CALENDAR_WEBHOOK_SUB: {
    name: 'casper-sync-calendar-webhook-sub',
    topic: 'casper-sync-calendar-webhook',
    pushEndpoint: `https://${getRegion()}-${getProjectId()}.cloudfunctions.net/webhookProcessor`,
    ackDeadlineSeconds: 60,
    messageRetentionDuration: 604800,
    maxDeliveryAttempts: 3,
    deadLetterTopic: 'casper-sync-calendar-webhook-dlq',
    labels: { service: 'calendar', type: 'webhook' }
  },
  
  // Monitoring subscriptions
  HEALTH_CHECK_SUB: {
    name: 'casper-sync-health-check-sub',
    topic: 'casper-sync-health-check',
    pushEndpoint: `https://${getRegion()}-${getProjectId()}.cloudfunctions.net/healthCheck`,
    ackDeadlineSeconds: 60,
    messageRetentionDuration: 86400, // 1 day
    maxDeliveryAttempts: 3,
    labels: { type: 'monitoring' }
  },
  METRICS_COLLECTION_SUB: {
    name: 'casper-sync-metrics-sub',
    topic: 'casper-sync-metrics',
    pushEndpoint: `https://${getRegion()}-${getProjectId()}.cloudfunctions.net/metricsCollector`,
    ackDeadlineSeconds: 60,
    messageRetentionDuration: 86400,
    maxDeliveryAttempts: 3,
    labels: { type: 'monitoring' }
  }
};

/**
 * Get topic configuration by service type and sync type
 */
export function getTopicConfig(
  serviceType: GoogleServiceType,
  syncType: 'full' | 'incremental' | 'webhook'
): PubSubTopicConfig | undefined {
  const key = `${serviceType.toUpperCase()}_${syncType.toUpperCase()}`;
  return PUBSUB_TOPICS[key];
}

/**
 * Get all topic names for deployment
 */
export function getAllTopicNames(): string[] {
  return Object.values(PUBSUB_TOPICS).map(t => t.name);
}

/**
 * Get all subscription names for deployment
 */
export function getAllSubscriptionNames(): string[] {
  return Object.values(PUBSUB_SUBSCRIPTIONS).map(s => s.name);
}
