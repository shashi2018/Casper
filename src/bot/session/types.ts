/**
 * Casper Telegram Bot - Session Types
 * 
 * Type definitions for session management.
 * 
 * @module @casper/bot/session/types
 */

import { UserSession } from '../types/telegram';

/**
 * Session storage interface
 */
export interface SessionStorage {
  /** Get session data for a user */
  get(userId: string): Promise<UserSession | null>;
  /** Save session data for a user */
  set(userId: string, session: UserSession): Promise<void>;
  /** Delete session for a user */
  delete(userId: string): Promise<void>;
  /** Check if session exists */
  exists(userId: string): Promise<boolean>;
  /** Get all active sessions */
  getAll(): Promise<UserSession[]>;
  /** Delete expired sessions */
  cleanup(): Promise<number>;
}

/**
 * Session manager configuration
 */
export interface SessionManagerConfig {
  /** Session timeout in milliseconds */
  timeoutMs: number;
  /** Maximum session data size in bytes */
  maxDataSize: number;
  /** Cleanup interval in milliseconds */
  cleanupIntervalMs: number;
}

/**
 * Default session configuration
 */
export const defaultSessionConfig: SessionManagerConfig = {
  timeoutMs: 30 * 60 * 1000, // 30 minutes
  maxDataSize: 10 * 1024, // 10KB
  cleanupIntervalMs: 5 * 60 * 1000 // 5 minutes
};

/**
 * Session event types
 */
export enum SessionEventType {
  CREATED = 'session:created',
  UPDATED = 'session:updated',
  EXPIRED = 'session:expired',
  DELETED = 'session:deleted'
}

/**
 * Session event
 */
export interface SessionEvent {
  type: SessionEventType;
  userId: string;
  session?: UserSession;
  timestamp: Date;
}

/**
 * Session event listener
 */
export type SessionEventListener = (event: SessionEvent) => void;
