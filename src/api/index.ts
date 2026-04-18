/**
 * Casper API Gateway
 * 
 * Main entry point for the API gateway.
 * Re-exports all modules for convenient imports.
 * 
 * @module @casper/api
 * 
 * @example
 * ```typescript
 * import {
 *   ApiGatewayConfig,
 *   RateLimiter,
 *   AuthMiddleware,
 *   CorsMiddleware,
 *   RealtimeRoutes,
 *   AnalyticsRoutes,
 *   HealthRoutes,
 *   createRateLimiter,
 *   createAuthMiddleware,
 *   createCorsMiddleware
 * } from '@casper/api';
 * ```
 */

// Types
export {
  ApiResponse,
  PaginationInfo,
  ApiRequestContext,
  RateLimitConfig,
  RateLimitStatus,
  AuthConfig,
  CorsConfig,
  ApiGatewayConfig,
  HealthCheckResponse,
  DEFAULT_RATE_LIMIT_CONFIG,
  DEFAULT_AUTH_CONFIG,
  DEFAULT_CORS_CONFIG,
  DEFAULT_API_GATEWAY_CONFIG
} from './types';

// Configuration
export {
  buildApiGatewayConfig,
  validateApiGatewayConfig,
  Environment
} from './config';

// Middleware
export {
  RateLimiter,
  createRateLimiter
} from './middleware/rate-limiter';

export {
  AuthMiddleware,
  createAuthMiddleware,
  AuthResult
} from './middleware/auth';

export {
  CorsMiddleware,
  createCorsMiddleware
} from './middleware/cors';

// Routes
export {
  RealtimeRoutes,
  createRealtimeRoutes
} from './routes/realtime';

export {
  AnalyticsRoutes,
  createAnalyticsRoutes
} from './routes/analytics';

export {
  HealthRoutes,
  createHealthRoutes
} from './routes/health';
