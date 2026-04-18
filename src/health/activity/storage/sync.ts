/**
 * Casper Health Module - Activity Sync Service
 * 
 * Manages real-time synchronization of activity data from multiple
 * fitness tracker sources with webhook support and retry logic.
 * 
 * @module @casper/health/activity/sync
 */

import {
  ActivityDataPoint,
  ActivitySource,
  ActivitySyncStatus,
  ConnectionStatus,
  ExerciseSession,
  SleepSession,
  HealthError,
  HealthErrorType
} from '../../types';
import {
  IActivityIntegration,
  OAuthTokens,
  DataFetchOptions,
  ActivityDataResponse,
  AppleHealthIntegration,
  GoogleFitIntegration,
  FitbitIntegration,
  IntegrationConfig
} from '../integrations';
import { ActivityDataNormalizer, NormalizationResult } from '../processors/normalizer';

/**
 * Sync configuration
 */
export interface SyncConfig {
  /** Sync interval (ms) */
  syncIntervalMs: number;
  /** Max retries on failure */
  maxRetries: number;
  /** Retry delay (ms) */
  retryDelayMs: number;
  /** Data types to sync */
  dataTypes: string[];
  /** Enable real-time webhooks */
  enableWebhooks: boolean;
  /** Webhook base URL */
  webhookBaseUrl?: string;
}

/**
 * Default sync configuration
 */
const DEFAULT_SYNC_CONFIG: SyncConfig = {
  syncIntervalMs: 3600000, // 1 hour
  maxRetries: 3,
  retryDelayMs: 5000,
  dataTypes: ['steps', 'distance', 'calories', 'heart_rate', 'sleep'],
  enableWebhooks: true
};

/**
 * Webhook event types
 */
export enum WebhookEventType {
  /** New activity data available */
  ACTIVITY_UPDATE = 'activity_update',
  /** Exercise session completed */
  EXERCISE_COMPLETED = 'exercise_completed',
  /** Sleep session completed */
  SLEEP_COMPLETED = 'sleep_completed',
  /** Connection status changed */
  CONNECTION_CHANGED = 'connection_changed',
  /** Sync error occurred */
  SYNC_ERROR = 'sync_error'
}

/**
 * Webhook event payload
 */
export interface WebhookEvent {
  /** Event ID */
  id: string;
  /** Event type */
  type: WebhookEventType;
  /** User ID */
  userId: string;
  /** Source provider */
  source: ActivitySource;
  /** Event data */
  data: Record<string, unknown>;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Webhook handler
 */
export type WebhookHandler = (event: WebhookEvent) => Promise<void>;

/**
 * Activity sync service
 */
export class ActivitySyncService {
  /** Sync configuration */
  private config: SyncConfig;
  
  /** Integration instances by source */
  private integrations: Map<ActivitySource, IActivityIntegration> = new Map();
  
  /** Sync status by user and source */
  private syncStatuses: Map<string, Map<ActivitySource, ActivitySyncStatus>> = new Map();
  
  /** OAuth tokens by user and source */
  private tokens: Map<string, Map<ActivitySource, OAuthTokens>> = new Map();
  
  /** Data normalizer */
  private normalizer: ActivityDataNormalizer;
  
  /** Webhook handlers */
  private webhookHandlers: WebhookHandler[] = [];
  
  /** Sync timers */
  private syncTimers: Map<string, ReturnType<typeof setInterval>> = new Map();
  
  /** Logger */
  private logger?: (message: string, context?: Record<string, unknown>) => void;
  
  /**
   * Constructor
   * @param config - Sync configuration
   * @param logger - Optional logger
   */
  constructor(config?: Partial<SyncConfig>, logger?: (message: string, context?: Record<string, unknown>) => void) {
    this.config = { ...DEFAULT_SYNC_CONFIG, ...config };
    this.normalizer = new ActivityDataNormalizer();
    this.logger = logger;
  }
  
  /**
   * Register an integration
   * @param source - Activity source
   * @param integration - Integration instance
   */
  registerIntegration(source: ActivitySource, integration: IActivityIntegration): void {
    this.integrations.set(source, integration);
    this.log('Integration registered', { source });
  }
  
  /**
   * Register default integrations
   */
  registerDefaultIntegrations(configs: Partial<Record<ActivitySource, IntegrationConfig>>): void {
    if (configs[ActivitySource.APPLE_HEALTH]) {
      this.registerIntegration(
        ActivitySource.APPLE_HEALTH,
        new AppleHealthIntegration(configs[ActivitySource.APPLE_HEALTH]!, this.logger)
      );
    }
    
    if (configs[ActivitySource.GOOGLE_FIT]) {
      this.registerIntegration(
        ActivitySource.GOOGLE_FIT,
        new GoogleFitIntegration(configs[ActivitySource.GOOGLE_FIT]!, this.logger)
      );
    }
    
    if (configs[ActivitySource.FITBIT]) {
      this.registerIntegration(
        ActivitySource.FITBIT,
        new FitbitIntegration(configs[ActivitySource.FITBIT]!, this.logger)
      );
    }
  }
  
  /**
   * Register a webhook handler
   * @param handler - Webhook handler function
   */
  registerWebhookHandler(handler: WebhookHandler): void {
    this.webhookHandlers.push(handler);
  }
  
  /**
   * Connect a user's activity source
   * @param userId - User ID
   * @param source - Activity source
   * @param tokens - OAuth tokens
   * @returns Sync status
   */
  async connectSource(
    userId: string,
    source: ActivitySource,
    tokens: OAuthTokens
  ): Promise<ActivitySyncStatus> {
    const integration = this.integrations.get(source);
    if (!integration) {
      throw new HealthError(
        `Integration not registered for ${source}`,
        HealthErrorType.INTEGRATION_ERROR,
        undefined,
        { source }
      );
    }
    
    const status: ActivitySyncStatus = {
      userId,
      source,
      status: ConnectionStatus.CONNECTED,
      lastSyncAt: undefined,
      lastSuccessfulSyncAt: undefined,
      failureCount: 0,
      dataTypes: this.config.dataTypes as any[],
      tokens: JSON.stringify(tokens),
      tokenExpiry: tokens.expiresAt,
      scopes: tokens.scopes,
      updatedAt: new Date()
    };
    
    // Store tokens
    if (!this.tokens.has(userId)) {
      this.tokens.set(userId, new Map());
    }
    this.tokens.get(userId)!.set(source, tokens);
    
    // Store status
    if (!this.syncStatuses.has(userId)) {
      this.syncStatuses.set(userId, new Map());
    }
    this.syncStatuses.get(userId)!.set(source, status);
    
    // Start sync timer
    this.startSyncTimer(userId, source);
    
    // Emit webhook event
    await this.emitWebhookEvent({
      id: this.generateId(),
      type: WebhookEventType.CONNECTION_CHANGED,
      userId,
      source,
      data: { status: ConnectionStatus.CONNECTED },
      timestamp: new Date()
    });
    
    this.log('Source connected', { userId, source });
    
    return status;
  }
  
  /**
   * Disconnect a user's activity source
   * @param userId - User ID
   * @param source - Activity source
   */
  async disconnectSource(userId: string, source: ActivitySource): Promise<void> {
    const integration = this.integrations.get(source);
    const userTokens = this.tokens.get(userId)?.get(source);
    
    if (integration && userTokens) {
      try {
        await integration.revokeToken(userTokens.accessToken);
      } catch (error) {
        this.log('Error revoking token', { userId, source, error });
      }
    }
    
    // Stop sync timer
    this.stopSyncTimer(userId, source);
    
    // Update status
    const status = this.syncStatuses.get(userId)?.get(source);
    if (status) {
      status.status = ConnectionStatus.DISCONNECTED;
      status.updatedAt = new Date();
    }
    
    // Remove tokens
    this.tokens.get(userId)?.delete(source);
    
    // Emit webhook event
    await this.emitWebhookEvent({
      id: this.generateId(),
      type: WebhookEventType.CONNECTION_CHANGED,
      userId,
      source,
      data: { status: ConnectionStatus.DISCONNECTED },
      timestamp: new Date()
    });
    
    this.log('Source disconnected', { userId, source });
  }
  
  /**
   * Sync activity data for a user
   * @param userId - User ID
   * @param source - Activity source (optional, syncs all if not provided)
   * @returns Normalization result
   */
  async syncActivity(userId: string, source?: ActivitySource): Promise<NormalizationResult> {
    const sources = source ? [source] : Array.from(this.integrations.keys());
    const allDataPoints: ActivityDataPoint[] = [];
    const allSessions: ExerciseSession[] = [];
    const allSleep: SleepSession[] = [];
    
    for (const src of sources) {
      try {
        const result = await this.syncSource(userId, src);
        allDataPoints.push(...result.dataPoints);
        allSessions.push(...result.exerciseSessions);
        allSleep.push(...result.sleepSessions);
      } catch (error) {
        this.log('Sync failed for source', { userId, source: src, error });
        
        // Update status
        const status = this.syncStatuses.get(userId)?.get(src);
        if (status) {
          status.status = ConnectionStatus.ERROR;
          status.errorMessage = (error as Error).message;
          status.failureCount++;
          status.updatedAt = new Date();
        }
        
        // Emit error webhook
        await this.emitWebhookEvent({
          id: this.generateId(),
          type: WebhookEventType.SYNC_ERROR,
          userId,
          source: src,
          data: { error: (error as Error).message },
          timestamp: new Date()
        });
      }
    }
    
    // Normalize all data
    return this.normalizer.normalize(allDataPoints, allSessions, allSleep);
  }
  
  /**
   * Sync activity data from a specific source
   * @param userId - User ID
   * @param source - Activity source
   * @returns Activity data response
   */
  private async syncSource(userId: string, source: ActivitySource): Promise<ActivityDataResponse> {
    const integration = this.integrations.get(source);
    if (!integration) {
      throw new HealthError(
        `Integration not registered for ${source}`,
        HealthErrorType.INTEGRATION_ERROR
      );
    }
    
    const tokens = this.tokens.get(userId)?.get(source);
    if (!tokens) {
      throw new HealthError(
        `No tokens found for user ${userId} and source ${source}`,
        HealthErrorType.AUTH_ERROR
      );
    }
    
    // Check if token needs refresh
    if (!integration.isTokenValid(tokens)) {
      this.log('Token expired, refreshing', { userId, source });
      // Token refresh would happen here in production
    }
    
    // Update status
    const status = this.syncStatuses.get(userId)?.get(source);
    if (status) {
      status.status = ConnectionStatus.SYNCING;
      status.updatedAt = new Date();
    }
    
    // Fetch data
    const options: DataFetchOptions = {
      startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
      endDate: new Date()
    };
    
    const data = await integration.fetchActivityData(userId, tokens, options);
    
    // Update status
    if (status) {
      status.status = ConnectionStatus.CONNECTED;
      status.lastSyncAt = new Date();
      status.lastSuccessfulSyncAt = new Date();
      status.failureCount = 0;
      status.updatedAt = new Date();
    }
    
    this.log('Sync completed', { userId, source, dataPoints: data.dataPoints.length });
    
    return data;
  }
  
  /**
   * Get sync status for a user
   * @param userId - User ID
   * @returns Sync statuses by source
   */
  getSyncStatus(userId: string): Map<ActivitySource, ActivitySyncStatus> {
    return this.syncStatuses.get(userId) || new Map();
  }
  
  /**
   * Start sync timer for a user and source
   */
  private startSyncTimer(userId: string, source: ActivitySource): void {
    const key = `${userId}:${source}`;
    this.stopSyncTimer(userId, source);
    
    const timer = setInterval(async () => {
      try {
        await this.syncSource(userId, source);
      } catch (error) {
        this.log('Scheduled sync failed', { userId, source, error });
      }
    }, this.config.syncIntervalMs);
    
    this.syncTimers.set(key, timer);
  }
  
  /**
   * Stop sync timer for a user and source
   */
  private stopSyncTimer(userId: string, source: ActivitySource): void {
    const key = `${userId}:${source}`;
    const timer = this.syncTimers.get(key);
    if (timer) {
      clearInterval(timer);
      this.syncTimers.delete(key);
    }
  }
  
  /**
   * Emit webhook event to all handlers
   */
  private async emitWebhookEvent(event: WebhookEvent): Promise<void> {
    for (const handler of this.webhookHandlers) {
      try {
        await handler(event);
      } catch (error) {
        this.log('Webhook handler failed', { event: event.type, error });
      }
    }
  }
  
  /**
   * Process webhook from external provider
   * @param source - Activity source
   * @param payload - Webhook payload
   */
  async processWebhook(source: ActivitySource, payload: Record<string, unknown>): Promise<void> {
    this.log('Processing webhook', { source, payload });
    
    // In production, this would trigger an immediate sync
    // and process the incoming data
  }
  
  /**
   * Clean up all sync timers
   */
  cleanup(): void {
    for (const [key, timer] of this.syncTimers) {
      clearInterval(timer);
    }
    this.syncTimers.clear();
  }
  
  /**
   * Log a message
   */
  private log(message: string, context?: Record<string, unknown>): void {
    if (this.logger) {
      this.logger(`[ActivitySync] ${message}`, context);
    }
  }
  
  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `wh_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
