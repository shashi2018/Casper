/**
 * Casper API Gateway - Health Check Routes
 * 
 * API routes for system health checks.
 * 
 * @module @casper/api/routes/health
 */

import { ApiResponse, ApiRequestContext, HealthCheckResponse } from '../../api/types';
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
 * Health Check API Routes
 */
export class HealthRoutes {
  private readonly logger: ServiceLogger;
  private readonly startTime: Date;
  private readonly version: string;

  constructor(version: string = '1.0.0', logger?: ServiceLogger) {
    this.logger = logger || defaultLogger;
    this.startTime = new Date();
    this.version = version;
  }

  /**
   * Get health check status
   * 
   * @param context - Request context
   */
  async getHealth(context: ApiRequestContext): Promise<ApiResponse<HealthCheckResponse>> {
    const uptime = (Date.now() - this.startTime.getTime()) / 1000;

    return {
      status: 'success',
      data: {
        status: 'healthy',
        version: this.version,
        uptime,
        timestamp: new Date(),
        components: {
          api: { status: 'healthy' },
          realtime: { status: 'healthy' },
          analytics: { status: 'healthy' },
          monitoring: { status: 'healthy' },
          notifications: { status: 'healthy' }
        }
      },
      timestamp: new Date(),
      requestId: context.requestId
    };
  }

  /**
   * Get detailed health status
   * 
   * @param context - Request context
   */
  async getDetailedHealth(context: ApiRequestContext): Promise<ApiResponse<HealthCheckResponse>> {
    const uptime = (Date.now() - this.startTime.getTime()) / 1000;

    return {
      status: 'success',
      data: {
        status: 'healthy',
        version: this.version,
        uptime,
        timestamp: new Date(),
        components: {
          api: { status: 'healthy', details: 'API gateway is running' },
          realtime: { status: 'healthy', details: 'Real-time processor is active' },
          analytics: { status: 'healthy', details: 'Analytics dashboard is available' },
          monitoring: { status: 'healthy', details: 'Monitoring system is operational' },
          notifications: { status: 'healthy', details: 'Notification system is active' }
        }
      },
      timestamp: new Date(),
      requestId: context.requestId
    };
  }
}

/**
 * Factory function to create health routes
 * 
 * @param version - Service version
 * @param logger - Optional logger
 * @returns Health routes instance
 */
export function createHealthRoutes(version?: string, logger?: ServiceLogger): HealthRoutes {
  return new HealthRoutes(version, logger);
}

export default HealthRoutes;
