/**
 * Casper API Gateway - CORS Middleware
 * 
 * CORS configuration middleware for handling cross-origin requests.
 * 
 * @module @casper/api/middleware/cors
 */

import { CorsConfig, DEFAULT_CORS_CONFIG } from '../../api/types';
import { getLogger } from '../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * CORS Middleware
 */
export class CorsMiddleware {
  private readonly config: CorsConfig;
  private readonly logger: ServiceLogger;

  constructor(config?: Partial<CorsConfig>, logger?: ServiceLogger) {
    const merged = { ...DEFAULT_CORS_CONFIG, ...config };
    if (merged.credentials && merged.origins.includes('*')) {
      throw new Error(
        'CORS misconfiguration: wildcard origin (*) cannot be combined with credentials: true. ' +
        'Set explicit origins in CORS_ALLOWED_ORIGINS.'
      );
    }
    this.config = merged;
    this.logger = logger || defaultLogger;
  }

  /**
   * Get CORS headers for a request
   * 
   * @param origin - Request origin
   * @returns CORS headers
   */
  getHeaders(origin?: string): Record<string, string> {
    if (!this.config.enabled) {
      return {};
    }

    const headers: Record<string, string> = {};

    // Check if origin is allowed
    if (this.isOriginAllowed(origin)) {
      headers['Access-Control-Allow-Origin'] = origin || '*';
    }

    if (this.config.methods.length > 0) {
      headers['Access-Control-Allow-Methods'] = this.config.methods.join(', ');
    }

    if (this.config.allowedHeaders.length > 0) {
      headers['Access-Control-Allow-Headers'] = this.config.allowedHeaders.join(', ');
    }

    if (this.config.exposedHeaders.length > 0) {
      headers['Access-Control-Expose-Headers'] = this.config.exposedHeaders.join(', ');
    }

    if (this.config.credentials) {
      headers['Access-Control-Allow-Credentials'] = 'true';
    }

    if (this.config.maxAge > 0) {
      headers['Access-Control-Max-Age'] = this.config.maxAge.toString();
    }

    return headers;
  }

  /**
   * Check if origin is allowed
   */
  private isOriginAllowed(origin?: string): boolean {
    if (!origin) return true;
    if (this.config.origins.includes('*')) return true;
    return this.config.origins.includes(origin);
  }

  /**
   * Check if request is a preflight request
   * 
   * @param method - HTTP method
   */
  isPreflight(method: string): boolean {
    return method.toUpperCase() === 'OPTIONS';
  }
}

/**
 * Factory function to create CORS middleware
 * 
 * @param config - CORS configuration
 * @param logger - Optional logger
 * @returns CORS middleware instance
 */
export function createCorsMiddleware(config?: Partial<CorsConfig>, logger?: ServiceLogger): CorsMiddleware {
  return new CorsMiddleware(config, logger);
}

export default CorsMiddleware;
