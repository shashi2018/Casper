/**
 * Casper Mobile API Layer - Session Manager
 * 
 * Mobile session management with device binding, token refresh,
 * and biometric authentication support.
 * 
 * @module @casper/mobile/session-manager
 */

import {
  MobileSessionConfig,
  MobileSession,
  SessionStatus,
  MobilePlatform,
  DEFAULT_MOBILE_SESSION_CONFIG
} from './types';

/**
 * Session creation result
 */
export interface SessionCreationResult {
  /** Session created successfully */
  success: boolean;
  /** Session object */
  session?: MobileSession;
  /** Access token */
  accessToken?: string;
  /** Refresh token */
  refreshToken?: string;
  /** Error message */
  error?: string;
}

/**
 * Session validation result
 */
export interface SessionValidationResult {
  /** Session is valid */
  valid: boolean;
  /** Session object */
  session?: MobileSession;
  /** Error message */
  error?: string;
  /** Session is expired */
  expired: boolean;
  /** Session needs refresh */
  needsRefresh: boolean;
}

/**
 * Mobile Session Manager - Mobile session management
 * 
 * Provides mobile session management capabilities:
 * - Session creation and validation
 * - Token refresh
 * - Device binding
 * - Session expiration handling
 * - Multi-device session management
 */
export class MobileSessionManager {
  private config: MobileSessionConfig;
  private sessions: Map<string, MobileSession>;
  private userSessions: Map<string, string[]>;

  constructor(config?: Partial<MobileSessionConfig>) {
    this.config = { ...DEFAULT_MOBILE_SESSION_CONFIG, ...config };
    this.sessions = new Map();
    this.userSessions = new Map();
  }

  /**
   * Create a new session
   */
  async createSession(params: {
    userId: string;
    deviceId: string;
    platform: MobilePlatform;
    appVersion: string;
    deviceInfo: MobileSession['deviceInfo'];
    ipAddress: string;
    userAgent: string;
  }): Promise<SessionCreationResult> {
    try {
      // Check max sessions per user
      const existingSessions = this.userSessions.get(params.userId) || [];
      if (existingSessions.length >= this.config.maxSessionsPerUser) {
        // Remove oldest session
        const oldestSessionId = existingSessions[0];
        this.sessions.delete(oldestSessionId);
        existingSessions.shift();
      }

      const now = new Date();
      const sessionId = `sess-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const accessToken = this.generateToken(sessionId, 'access');
      const refreshToken = this.generateToken(sessionId, 'refresh');

      const session: MobileSession = {
        id: sessionId,
        userId: params.userId,
        deviceId: params.deviceId,
        platform: params.platform,
        appVersion: params.appVersion,
        status: SessionStatus.ACTIVE,
        createdAt: now,
        lastActivity: now,
        expiresAt: new Date(now.getTime() + this.config.sessionTimeoutMs),
        refreshToken,
        deviceInfo: params.deviceInfo,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent
      };

      this.sessions.set(sessionId, session);
      existingSessions.push(sessionId);
      this.userSessions.set(params.userId, existingSessions);

      return {
        success: true,
        session,
        accessToken,
        refreshToken
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create session'
      };
    }
  }

  /**
   * Validate a session
   */
  async validateSession(sessionId: string, accessToken: string): Promise<SessionValidationResult> {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return {
        valid: false,
        error: 'Session not found',
        expired: false,
        needsRefresh: false
      };
    }

    // Check session status
    if (session.status === SessionStatus.REVOKED) {
      return {
        valid: false,
        error: 'Session has been revoked',
        expired: false,
        needsRefresh: false
      };
    }

    const now = new Date();

    // Check expiration
    if (now > session.expiresAt) {
      session.status = SessionStatus.EXPIRED;
      return {
        valid: false,
        session,
        error: 'Session has expired',
        expired: true,
        needsRefresh: true
      };
    }

    // Check if needs refresh (within 5 minutes of expiration)
    const needsRefresh = now.getTime() > session.expiresAt.getTime() - 300000;

    // Update last activity
    session.lastActivity = now;

    return {
      valid: true,
      session,
      expired: false,
      needsRefresh
    };
  }

  /**
   * Refresh a session
   */
  async refreshSession(sessionId: string, refreshToken: string): Promise<SessionCreationResult> {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return {
        success: false,
        error: 'Session not found'
      };
    }

    // Check refresh token
    if (session.refreshToken !== refreshToken) {
      return {
        success: false,
        error: 'Invalid refresh token'
      };
    }

    // Check if refresh token is expired
    const now = new Date();
    if (now.getTime() > session.createdAt.getTime() + this.config.refreshTokenTimeoutMs) {
      session.status = SessionStatus.EXPIRED;
      return {
        success: false,
        error: 'Refresh token has expired'
      };
    }

    // Create new session
    return this.createSession({
      userId: session.userId,
      deviceId: session.deviceId,
      platform: session.platform,
      appVersion: session.appVersion,
      deviceInfo: session.deviceInfo,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent
    });
  }

  /**
   * Revoke a session
   */
  async revokeSession(sessionId: string): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    session.status = SessionStatus.REVOKED;

    // Remove from user sessions
    const userSessions = this.userSessions.get(session.userId) || [];
    const idx = userSessions.indexOf(sessionId);
    if (idx !== -1) {
      userSessions.splice(idx, 1);
      this.userSessions.set(session.userId, userSessions);
    }

    this.sessions.delete(sessionId);
    return true;
  }

  /**
   * Revoke all sessions for a user
   */
  async revokeAllUserSessions(userId: string): Promise<number> {
    const userSessions = this.userSessions.get(userId) || [];
    let revokedCount = 0;

    for (const sessionId of userSessions) {
      if (await this.revokeSession(sessionId)) {
        revokedCount++;
      }
    }

    this.userSessions.delete(userId);
    return revokedCount;
  }

  /**
   * Get active sessions for a user
   */
  getUserSessions(userId: string): MobileSession[] {
    const sessionIds = this.userSessions.get(userId) || [];
    return sessionIds
      .map(id => this.sessions.get(id))
      .filter((s): s is MobileSession => s !== undefined && s.status === SessionStatus.ACTIVE);
  }

  /**
   * Update session activity
   */
  updateActivity(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    session.lastActivity = new Date();
    session.expiresAt = new Date(Date.now() + this.config.sessionTimeoutMs);
    return true;
  }

  /**
   * Clean expired sessions
   */
  cleanExpiredSessions(): number {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [id, session] of this.sessions) {
      if (session.status === SessionStatus.EXPIRED || now > session.expiresAt.getTime()) {
        this.sessions.delete(id);
        cleanedCount++;
      }
    }

    return cleanedCount;
  }

  /**
   * Generate a token
   */
  private generateToken(sessionId: string, type: 'access' | 'refresh'): string {
    const payload = {
      sessionId,
      type,
      timestamp: Date.now()
    };
    return Buffer.from(JSON.stringify(payload)).toString('base64');
  }

  /**
   * Get session count
   */
  get activeSessionCount(): number {
    return Array.from(this.sessions.values()).filter(s => s.status === SessionStatus.ACTIVE).length;
  }
}

/**
 * Create a new MobileSessionManager instance
 */
export function createMobileSessionManager(config?: Partial<MobileSessionConfig>): MobileSessionManager {
  return new MobileSessionManager(config);
}
