/**
 * Casper User Management System - Authentication Middleware
 * 
 * Express.js middleware for JWT authentication and authorization.
 * 
 * @module @casper/users/middleware/auth
 */

import { Request, Response, NextFunction } from 'express';
import { verifyJwtToken } from '../services/auth';
import { getUserManagementConfig, UserManagementConfig } from '../config';
import { JwtPayload, UserRole, UserError, UserErrorType } from '../types';
import { getLogger } from '../../bot/utils/logger';

/**
 * Extend Express Request type
 */
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

/**
 * Authentication middleware
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const config = getUserManagementConfig();
  const logger = getLogger();

  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.status(401).json({ error: 'Authorization header required' });
    return;
  }

  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) {
    res.status(401).json({ error: 'Invalid authorization format. Use: Bearer <token>' });
    return;
  }

  verifyJwtToken(token, config).then(payload => {
    req.user = payload;
    logger.debug('User authenticated', { userId: payload.sub, role: payload.role });
    next();
  }).catch((error: unknown) => {
    if (error instanceof UserError) {
      res.status(401).json({ error: error.message, type: error.type });
    } else {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  });
}

/**
 * Optional auth middleware (doesn't fail if no token)
 */
export function optionalAuthMiddleware(req: Request, res: Response, next: NextFunction): void {
  const config = getUserManagementConfig();

  const authHeader = req.headers.authorization;
  if (!authHeader) {
    next();
    return;
  }

  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) {
    next();
    return;
  }

  verifyJwtToken(token, config).then(payload => {
    req.user = payload;
  }).catch(() => {
    // Ignore errors for optional auth
  }).finally(() => next());
}

/**
 * Require specific role(s)
 */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({ 
        error: 'Insufficient permissions',
        required: roles,
        current: req.user.role
      });
      return;
    }

    next();
  };
}

/**
 * Require specific permission(s)
 */
export function requirePermission(...permissions: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    // Admin has all permissions
    if (req.user.role === UserRole.ADMIN) {
      next();
      return;
    }

    // Check if user has any of the required permissions
    const userPermissions = (req.user as any).permissions || [];
    const hasPermission = permissions.some(p => userPermissions.includes(p) || userPermissions.includes('*'));

    if (!hasPermission) {
      res.status(403).json({ 
        error: 'Insufficient permissions',
        required: permissions
      });
      return;
    }

    next();
  };
}

/**
 * Require MFA verification
 */
export function requireMfa(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  if (!(req.user as any).mfa_verified) {
    res.status(403).json({ 
      error: 'MFA verification required',
      mfaRequired: true
    });
    return;
  }

  next();
}

export default {
  authMiddleware,
  optionalAuthMiddleware,
  requireRole,
  requirePermission,
  requireMfa
};
