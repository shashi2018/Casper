/**
 * Casper API Gateway - Authentication Middleware
 *
 * Authentication middleware for JWT and API key validation.
 *
 * @module @casper/api/middleware/auth
 */

import * as jwt from 'jsonwebtoken';
import { AuthConfig, DEFAULT_AUTH_CONFIG, ApiRequestContext } from '../../api/types';
import { loadSecret } from '../../utils/secrets/load-secret';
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
  private jwtSecret: string;

  constructor(config?: Partial<AuthConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_AUTH_CONFIG, ...config };
    this.jwtSecret = this.config.jwtSecret;
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the auth middleware — loads JWT secret if not provided in config.
   * Must be called before the first authenticate() call in production.
   */
  async initialize(): Promise<void> {
    if (!this.jwtSecret) {
      this.jwtSecret = await loadSecret('JWT_SECRET');
    }
    this.logger.info('Auth middleware initialized');
  }

  /**
   * Register a valid API key
   */
  registerApiKey(apiKey: string, userId?: string): void {
    this.validApiKeys.add(apiKey);
    this.logger.debug('API key registered', { userId });
  }

  /**
   * Authenticate a request
   */
  authenticate(path: string, headers: Record<string, string | undefined>): AuthResult {
    if (!this.config.enabled) {
      return { authenticated: true };
    }

    if (this.isPublicRoute(path)) {
      return { authenticated: true };
    }

    const apiKey = headers[this.config.apiKeyHeader.toLowerCase()] || headers[this.config.apiKeyHeader];
    if (apiKey && this.validApiKeys.has(apiKey)) {
      return { authenticated: true, apiKey };
    }

    const authHeader = headers['authorization'];
    if (authHeader) {
      return this.validateJwt(authHeader);
    }

    return { authenticated: false, error: 'Authentication required' };
  }

  private isPublicRoute(path: string): boolean {
    return this.config.publicRoutes.some(route => path.startsWith(route));
  }

  isAdminRoute(path: string): boolean {
    return this.config.adminRoutes.some(route => path.startsWith(route));
  }

  private validateJwt(authHeader: string): AuthResult {
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;

    if (!token) {
      return { authenticated: false, error: 'Authentication required' };
    }

    if (!this.jwtSecret) {
      this.logger.error('JWT secret not loaded — call initialize() before authenticate()');
      return { authenticated: false, error: 'Authentication required' };
    }

    try {
      const decoded = jwt.verify(token, this.jwtSecret, {
        algorithms: ['HS256']
      }) as jwt.JwtPayload;

      const userId = typeof decoded.sub === 'string' ? decoded.sub : undefined;
      const role = typeof decoded.role === 'string' ? decoded.role : undefined;
      const roles = role ? [role] : (Array.isArray(decoded.roles) ? decoded.roles : []);

      return { authenticated: true, userId, roles };
    } catch {
      // Generic error — do not distinguish expired vs malformed to prevent info leakage
      return { authenticated: false, error: 'Invalid or expired token' };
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
 */
export function createAuthMiddleware(config?: Partial<AuthConfig>, logger?: ServiceLogger): AuthMiddleware {
  return new AuthMiddleware(config, logger);
}

export default AuthMiddleware;
