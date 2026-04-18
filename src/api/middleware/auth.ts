/**
 * Casper API Gateway - Authentication Middleware
 * 
 * Authentication middleware for JWT and API key validation.
 * 
 * @module @casper/api/middleware/auth
 */

import { AuthConfig, DEFAULT_AUTH_CONFIG, ApiRequestContext } from '../../api/types';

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
  info: (msg: string, meta?: Record<string, unknown>) => console.log(`[AuthMiddleware INFO] ${msg}`, meta || ''),
  warn: (msg: string, meta?: Record<string, unknown>) => console.warn(`[AuthMiddleware WARN] ${msg}`, meta || ''),
  error: (msg: string, meta?: Record<string, unknown>) => console.error(`[AuthMiddleware ERROR] ${msg}`, meta || ''),
  debug: (msg: string, meta?: Record<string, unknown>) => console.debug(`[AuthMiddleware DEBUG] ${msg}`, meta || '')
};

/**
 * Authentication result
 */
export interface AuthResult {
  /** Authentication successful */
  authenticated: boolean;
  /** User ID */
  userId?: string;
  /** User roles */
  roles?: string[];
  /** API key */
  apiKey?: string;
  /** Error message */
  error?: string;
}

/**
 * Authentication Middleware
 */
export class AuthMiddleware {
  private readonly config: AuthConfig;
  private readonly logger: ServiceLogger;
  private readonly validApiKeys: Set<string> = new Set();

  constructor(config?: Partial<AuthConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_AUTH_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the auth middleware
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing auth middleware');
  }

  /**
   * Register a valid API key
   * 
   * @param apiKey - API key
   * @param userId - Associated user ID
   */
  registerApiKey(apiKey: string, userId?: string): void {
    this.validApiKeys.add(apiKey);
    this.logger.debug('API key registered', { userId });
  }

  /**
   * Authenticate a request
   * 
   * @param path - Request path
   * @param headers - Request headers
   */
  authenticate(path: string, headers: Record<string, string | undefined>): AuthResult {
    if (!this.config.enabled) {
      return { authenticated: true };
    }

    // Check if route is public
    if (this.isPublicRoute(path)) {
      return { authenticated: true };
    }

    // Try API key authentication
    const apiKey = headers[this.config.apiKeyHeader.toLowerCase()] || headers[this.config.apiKeyHeader];
    if (apiKey && this.validApiKeys.has(apiKey)) {
      return { authenticated: true, apiKey };
    }

    // Try JWT authentication
    const authHeader = headers['authorization'];
    if (authHeader) {
      return this.validateJwt(authHeader);
    }

    return { authenticated: false, error: 'Authentication required' };
  }

  /**
   * Check if route is public
   */
  private isPublicRoute(path: string): boolean {
    return this.config.publicRoutes.some(route => path.startsWith(route));
  }

  /**
   * Check if route is admin
   */
  isAdminRoute(path: string): boolean {
    return this.config.adminRoutes.some(route => path.startsWith(route));
  }

  /**
   * Validate JWT token
   */
  private validateJwt(authHeader: string): AuthResult {
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;

    try {
      // In a real implementation, this would verify the JWT signature
      // const decoded = jwt.verify(token, this.config.jwtSecret);
      
      // Simulated decoded token
      const decoded: { userId: string; roles: string[] } = {
        userId: 'user-123',
        roles: ['user']
      };

      return {
        authenticated: true,
        userId: decoded.userId,
        roles: decoded.roles
      };
    } catch (error) {
      return {
        authenticated: false,
        error: 'Invalid or expired token'
      };
    }
  }

  /**
   * Build request context from auth result
   */
  buildRequestContext(authResult: AuthResult, clientIp?: string, userAgent?: string): ApiRequestContext {
    return {
      requestId: `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId: authResult.userId,
      roles: authResult.roles,
      apiKey: authResult.apiKey,
      timestamp: new Date(),
      clientIp,
      userAgent
    };
  }
}

/**
 * Factory function to create auth middleware
 * 
 * @param config - Auth configuration
 * @param logger - Optional logger
 * @returns Auth middleware instance
 */
export function createAuthMiddleware(config?: Partial<AuthConfig>, logger?: ServiceLogger): AuthMiddleware {
  return new AuthMiddleware(config, logger);
}

export default AuthMiddleware;
