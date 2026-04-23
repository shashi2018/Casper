/**
 * Casper Mobile API Layer - API Gateway
 * 
 * Mobile-optimized API gateway that handles request routing,
 * compression, rate limiting, and response caching.
 * 
 * @module @casper/mobile/api-gateway
 */

import {
  MobileApiGatewayConfig,
  MobileApiRequest,
  MobileApiResponse,
  CompressionAlgorithm,
  DEFAULT_MOBILE_API_GATEWAY_CONFIG
} from './types';
import { DataCompressor } from './data-compressor';
import { OfflineSyncManager } from './offline-sync';
import { PushNotificationManager } from './push-notifications';
import { MobileSessionManager } from './session-manager';
import { getLogger } from '../bot/utils/logger';
const _logger = getLogger();

/**
 * Route handler
 */
export type RouteHandler = (
  request: MobileApiRequest,
  context: RequestContext
) => Promise<unknown>;

/**
 * Request context
 */
export interface RequestContext {
  /** Session manager */
  sessionManager: MobileSessionManager;
  /** Data compressor */
  compressor: DataCompressor;
  /** Offline sync manager */
  syncManager: OfflineSyncManager;
  /** Push notification manager */
  pushManager: PushNotificationManager;
  /** Request metadata */
  metadata: Record<string, unknown>;
}

/**
 * Rate limit state
 */
interface RateLimitState {
  requests: number[];
  hourlyRequests: number;
  dailyRequests: number;
  lastHourlyReset: Date;
  lastDailyReset: Date;
}

/**
 * Mobile API Gateway - Mobile-optimized API gateway
 * 
 * Provides mobile API gateway capabilities:
 * - Request routing
 * - Rate limiting
 * - Response caching
 * - Compression
 * - Session validation
 */
export class MobileApiGateway {
  private config: MobileApiGatewayConfig;
  private routes: Map<string, RouteHandler>;
  private sessionManager: MobileSessionManager;
  private compressor: DataCompressor;
  private syncManager: OfflineSyncManager;
  private pushManager: PushNotificationManager;
  private rateLimitState: Map<string, RateLimitState>;
  private responseCache: Map<string, { data: unknown; expiresAt: number; etag: string }>;

  constructor(config?: Partial<MobileApiGatewayConfig>) {
    this.config = { ...DEFAULT_MOBILE_API_GATEWAY_CONFIG, ...config };
    this.routes = new Map();
    this.sessionManager = new MobileSessionManager(this.config.session);
    this.compressor = new DataCompressor(this.config.compression);
    this.syncManager = new OfflineSyncManager(this.config.offlineSync);
    this.pushManager = new PushNotificationManager(this.config.pushNotifications);
    this.rateLimitState = new Map();
    this.responseCache = new Map();
  }

  /**
   * Start the API gateway
   */
  async start(): Promise<void> {
    await this.syncManager.start();
    _logger.info('[MobileApiGateway] Started');
  }

  /**
   * Stop the API gateway
   */
  async stop(): Promise<void> {
    await this.syncManager.stop();
    _logger.info('[MobileApiGateway] Stopped');
  }

  /**
   * Register a route handler
   */
  registerRoute(path: string, handler: RouteHandler): void {
    this.routes.set(path, handler);
  }

  /**
   * Handle a mobile API request
   */
  async handleRequest(request: MobileApiRequest): Promise<MobileApiResponse> {
    const startTime = Date.now();
    const responseId = `resp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    try {
      // Check rate limit
      const rateLimitResult = this.checkRateLimit(request.deviceId);
      if (!rateLimitResult.allowed) {
        return {
          responseId,
          requestId: request.requestId,
          timestamp: new Date(),
          status: 'error',
          errorCode: 'RATE_LIMIT_EXCEEDED',
          error: 'Rate limit exceeded'
        };
      }

      // Validate session
      if (request.sessionToken) {
        const validation = await this.sessionManager.validateSession(
          request.sessionToken,
          request.sessionToken
        );
        if (!validation.valid && !validation.needsRefresh) {
          return {
            responseId,
            requestId: request.requestId,
            timestamp: new Date(),
            status: 'error',
            errorCode: 'INVALID_SESSION',
            error: validation.error
          };
        }
      }

      // Check response cache
      const cacheKey = this.getCacheKey(request);
      const cached = this.responseCache.get(cacheKey);
      if (cached && Date.now() < cached.expiresAt) {
        return {
          responseId,
          requestId: request.requestId,
          timestamp: new Date(),
          status: 'success',
          data: cached.data,
          cacheControl: {
            maxAge: this.config.responseCache.defaultTtl,
            etag: cached.etag
          }
        };
      }

      // Find route handler
      const payload = request.payload as Record<string, unknown> | undefined;
      const handler = this.routes.get(payload?.endpoint as string);
      if (!handler) {
        return {
          responseId,
          requestId: request.requestId,
          timestamp: new Date(),
          status: 'error',
          errorCode: 'ROUTE_NOT_FOUND',
          error: `Route not found: ${payload?.endpoint}`
        };
      }

      // Execute handler
      const context: RequestContext = {
        sessionManager: this.sessionManager,
        compressor: this.compressor,
        syncManager: this.syncManager,
        pushManager: this.pushManager,
        metadata: {}
      };

      const result = await handler(request, context);

      // Build response
      const response: MobileApiResponse = {
        responseId,
        requestId: request.requestId,
        timestamp: new Date(),
        status: 'success',
        data: result
      };

      // Apply compression if needed
      if (this.config.compression.responseCompression && result) {
        const compressed = await this.compressor.compress(JSON.stringify(result));
        if (compressed.success && compressed.algorithm !== CompressionAlgorithm.NONE) {
          response.compression = compressed.algorithm;
          response.originalSize = compressed.originalSize;
          response.compressedSize = compressed.compressedSize;
        }
      }

      // Cache response
      if (this.config.responseCache.enabled) {
        this.responseCache.set(cacheKey, {
          data: result,
          expiresAt: Date.now() + this.config.responseCache.defaultTtl * 1000,
          etag: `etag-${Date.now()}`
        });
      }

      return response;
    } catch (error) {
      return {
        responseId,
        requestId: request.requestId,
        timestamp: new Date(),
        status: 'error',
        errorCode: 'INTERNAL_ERROR',
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Get session manager
   */
  getSessionManager(): MobileSessionManager {
    return this.sessionManager;
  }

  /**
   * Get sync manager
   */
  getSyncManager(): OfflineSyncManager {
    return this.syncManager;
  }

  /**
   * Get push notification manager
   */
  getPushManager(): PushNotificationManager {
    return this.pushManager;
  }

  /**
   * Get compressor
   */
  getCompressor(): DataCompressor {
    return this.compressor;
  }

  /**
   * Check rate limit for device
   */
  private checkRateLimit(deviceId: string): { allowed: boolean; remaining: number } {
    let state = this.rateLimitState.get(deviceId);
    const now = new Date();

    if (!state) {
      state = {
        requests: [],
        hourlyRequests: 0,
        dailyRequests: 0,
        lastHourlyReset: now,
        lastDailyReset: now
      };
      this.rateLimitState.set(deviceId, state);
    }

    // Reset hourly counter
    if (now.getTime() - state.lastHourlyReset.getTime() >= 3600000) {
      state.hourlyRequests = 0;
      state.lastHourlyReset = now;
    }

    // Reset daily counter
    if (now.getTime() - state.lastDailyReset.getTime() >= 86400000) {
      state.dailyRequests = 0;
      state.lastDailyReset = now;
    }

    // Clean old requests (last minute)
    const oneMinuteAgo = Date.now() - 60000;
    state.requests = state.requests.filter(t => t > oneMinuteAgo);

    // Check limits
    if (state.requests.length >= this.config.rateLimit.requestsPerMinute) {
      return { allowed: false, remaining: 0 };
    }
    if (state.hourlyRequests >= this.config.rateLimit.requestsPerHour) {
      return { allowed: false, remaining: 0 };
    }

    // Add request
    state.requests.push(Date.now());
    state.hourlyRequests++;
    state.dailyRequests++;

    return {
      allowed: true,
      remaining: this.config.rateLimit.requestsPerMinute - state.requests.length
    };
  }

  /**
   * Get cache key for request
   */
  private getCacheKey(request: MobileApiRequest): string {
    return `${(request.payload as Record<string, unknown>)?.endpoint}:${JSON.stringify(request.payload)}`;
  }

  /**
   * Clear response cache
   */
  clearCache(): void {
    this.responseCache.clear();
  }
}

/**
 * Create a new MobileApiGateway instance
 */
export function createMobileApiGateway(config?: Partial<MobileApiGatewayConfig>): MobileApiGateway {
  return new MobileApiGateway(config);
}
