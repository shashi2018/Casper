/**
 * Casper Health Module - Activity
 * 
 * Activity data integration, normalization, and synchronization.
 * 
 * @module @casper/health/activity
 */

export * from './integrations';
export { ActivityDataNormalizer, NormalizationResult, RejectedDataPoint, NormalizationStats } from './processors/normalizer';
export { ActivitySyncService, SyncConfig, WebhookEvent, WebhookEventType, WebhookHandler } from './storage/sync';
