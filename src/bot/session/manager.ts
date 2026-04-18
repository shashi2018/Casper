/**
 * Casper Telegram Bot - Session Manager
 * 
 * Manages user sessions with timeout, cleanup, and state management.
 * 
 * @module @casper/bot/session/manager
 */

import { UserSession, SessionHistoryEntry, SessionConfig } from '../types/telegram';
import { SessionStorage, SessionManagerConfig, defaultSessionConfig, SessionEvent, SessionEventType, SessionEventListener } from './types';
import { getLogger, logDebug, logWarn } from '../utils/logger';
import { BotError } from '../utils/errors';

/**
 * Session Manager
 * 
 * Handles session lifecycle including creation, retrieval, update, expiration, and cleanup.
 */
export class SessionManager {
  private storage: SessionStorage;
  private config: SessionManagerConfig;
  private listeners: Map<SessionEventType, SessionEventListener[]> = new Map();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(storage: SessionStorage, config: Partial<SessionManagerConfig> = {}) {
    this.storage = storage;
    this.config = { ...defaultSessionConfig, ...config };
  }

  /**
   * Initialize the session manager and start cleanup interval
   */
  async initialize(): Promise<void> {
    this.startCleanupInterval();
    getLogger().info('Session manager initialized', { config: this.config });
  }

  /**
   * Get or create a session for a user
   */
  async getOrCreateSession(userId: string): Promise<UserSession> {
    let session = await this.storage.get(userId);

    if (!session) {
      session = this.createSession(userId);
      await this.storage.set(userId, session);
      this.emitEvent({
        type: SessionEventType.CREATED,
        userId,
        session,
        timestamp: new Date()
      });
      logDebug(`Created new session for user ${userId}`);
    } else if (this.isSessionExpired(session)) {
      logDebug(`Session expired for user ${userId}, creating new one`);
      session = this.createSession(userId);
      await this.storage.set(userId, session);
      this.emitEvent({
        type: SessionEventType.CREATED,
        userId,
        session,
        timestamp: new Date()
      });
    } else {
      // Update last activity
      session.lastActivity = new Date();
      await this.storage.set(userId, session);
    }

    return session;
  }

  /**
   * Update session data
   */
  async updateSession(userId: string, updates: Partial<Pick<UserSession, 'data' | 'currentState' | 'history'>>): Promise<UserSession> {
    const session = await this.storage.get(userId);
    if (!session) {
      throw BotError.session(`Session not found for user ${userId}`);
    }

    // Validate data size
    if (updates.data) {
      const newData = { ...session.data, ...updates.data };
      const size = new TextEncoder().encode(JSON.stringify(newData)).length;
      if (size > this.config.maxDataSize) {
        throw BotError.session(
          `Session data size (${size} bytes) exceeds maximum (${this.config.maxDataSize} bytes)`
        );
      }
    }

    const updatedSession: UserSession = {
      ...session,
      ...updates,
      lastActivity: new Date(),
      history: updates.history ? updates.history : session.history
    };

    await this.storage.set(userId, updatedSession);
    this.emitEvent({
      type: SessionEventType.UPDATED,
      userId,
      session: updatedSession,
      timestamp: new Date()
    });

    return updatedSession;
  }

  /**
   * Add entry to session history
   */
  async addToHistory(userId: string, entry: Omit<SessionHistoryEntry, 'timestamp'>): Promise<void> {
    const session = await this.storage.get(userId);
    if (!session) {
      return;
    }

    const historyEntry: SessionHistoryEntry = {
      ...entry,
      timestamp: new Date()
    };

    session.history.push(historyEntry);
    session.lastActivity = new Date();

    await this.storage.set(userId, session);
  }

  /**
   * Delete a session
   */
  async deleteSession(userId: string): Promise<void> {
    await this.storage.delete(userId);
    this.emitEvent({
      type: SessionEventType.DELETED,
      userId,
      timestamp: new Date()
    });
    logDebug(`Deleted session for user ${userId}`);
  }

  /**
   * Check if session is expired
   */
  isSessionExpired(session: UserSession): boolean {
    const now = new Date();
    const lastActivity = new Date(session.lastActivity);
    return (now.getTime() - lastActivity.getTime()) > this.config.timeoutMs;
  }

  /**
   * Create a new session
   */
  private createSession(userId: string): UserSession {
    const now = new Date();
    return {
      userId,
      createdAt: now,
      lastActivity: now,
      currentState: 'idle',
      data: {},
      history: []
    };
  }

  /**
   * Start periodic cleanup of expired sessions
   */
  private startCleanupInterval(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }

    this.cleanupInterval = setInterval(async () => {
      try {
        const deletedCount = await this.storage.cleanup();
        if (deletedCount > 0) {
          logWarn(`Cleaned up ${deletedCount} expired sessions`);
        }
      } catch (error) {
        logWarn('Session cleanup failed', { error });
      }
    }, this.config.cleanupIntervalMs);
  }

  /**
   * Stop cleanup interval
   */
  stopCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Register event listener
   */
  on(event: SessionEventType, listener: SessionEventListener): void {
    const listeners = this.listeners.get(event) || [];
    listeners.push(listener);
    this.listeners.set(event, listeners);
  }

  /**
   * Emit event to listeners
   */
  private emitEvent(event: SessionEvent): void {
    const listeners = this.listeners.get(event.type) || [];
    for (const listener of listeners) {
      try {
        listener(event);
      } catch (error) {
        logWarn('Session event listener error', { error });
      }
    }
  }

  /**
   * Get session storage
   */
  getStorage(): SessionStorage {
    return this.storage;
  }
}

export default SessionManager;
