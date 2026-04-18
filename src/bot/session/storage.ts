/**
 * Casper Telegram Bot - Firestore Session Storage
 * 
 * Implements session persistence using Google Cloud Firestore.
 * 
 * @module @casper/bot/session/storage
 */

import { Firestore, DocumentData } from '@google-cloud/firestore';
import { SessionStorage } from './types';
import { UserSession, SessionHistoryEntry } from '../types/telegram';
import { BotError } from '../utils/errors';
import { getLogger } from '../utils/logger';

/**
 * Firestore collection name for sessions
 */
const SESSIONS_COLLECTION = 'bot_sessions';

/**
 * Firestore session storage implementation
 */
export class FirestoreSessionStorage implements SessionStorage {
  private firestore: Firestore;
  private collectionName: string;

  constructor(firestore: Firestore, collectionName: string = SESSIONS_COLLECTION) {
    this.firestore = firestore;
    this.collectionName = collectionName;
  }

  /**
   * Get session data for a user
   */
  async get(userId: string): Promise<UserSession | null> {
    try {
      const docRef = this.firestore.collection(this.collectionName).doc(userId);
      const docSnap = await docRef.get();

      if (!docSnap.exists) {
        return null;
      }

      const data = docSnap.data() as DocumentData;
      return this.deserializeSession(data);
    } catch (error) {
      getLogger().error(`Failed to get session for user ${userId}`, error as Error);
      throw BotError.database(
        `Failed to retrieve session for user ${userId}`,
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Save session data for a user
   */
  async set(userId: string, session: UserSession): Promise<void> {
    try {
      const docRef = this.firestore.collection(this.collectionName).doc(userId);
      const data = this.serializeSession(session);

      await docRef.set(data, { merge: true });
    } catch (error) {
      getLogger().error(`Failed to save session for user ${userId}`, error as Error);
      throw BotError.database(
        `Failed to save session for user ${userId}`,
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Delete session for a user
   */
  async delete(userId: string): Promise<void> {
    try {
      const docRef = this.firestore.collection(this.collectionName).doc(userId);
      await docRef.delete();
    } catch (error) {
      getLogger().error(`Failed to delete session for user ${userId}`, error as Error);
      throw BotError.database(
        `Failed to delete session for user ${userId}`,
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Check if session exists
   */
  async exists(userId: string): Promise<boolean> {
    try {
      const docRef = this.firestore.collection(this.collectionName).doc(userId);
      const docSnap = await docRef.get();
      return docSnap.exists;
    } catch (error) {
      getLogger().error(`Failed to check session existence for user ${userId}`, error as Error);
      return false;
    }
  }

  /**
   * Get all active sessions
   */
  async getAll(): Promise<UserSession[]> {
    try {
      const snapshot = await this.firestore.collection(this.collectionName).get();
      return snapshot.docs
        .map(doc => this.deserializeSession(doc.data()))
        .filter(session => session !== null) as UserSession[];
    } catch (error) {
      getLogger().error('Failed to get all sessions', error as Error);
      throw BotError.database(
        'Failed to retrieve all sessions',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Delete expired sessions
   */
  async cleanup(): Promise<number> {
    try {
      const now = new Date();
      const snapshot = await this.firestore.collection(this.collectionName).get();
      
      let deletedCount = 0;
      const batch = this.firestore.batch();

      for (const doc of snapshot.docs) {
        const data = doc.data();
        const lastActivity = data.lastActivity?.toDate?.() || new Date(data.lastActivity);
        
        if (lastActivity < now) {
          batch.delete(doc.ref);
          deletedCount++;
        }
      }

      if (deletedCount > 0) {
        await batch.commit();
      }

      return deletedCount;
    } catch (error) {
      getLogger().error('Failed to cleanup expired sessions', error as Error);
      throw BotError.database(
        'Failed to cleanup expired sessions',
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Serialize session for Firestore storage
   */
  private serializeSession(session: UserSession): DocumentData {
    return {
      userId: session.userId,
      createdAt: session.createdAt,
      lastActivity: session.lastActivity,
      currentState: session.currentState,
      data: session.data,
      history: session.history.map(entry => ({
        ...entry,
        timestamp: entry.timestamp
      }))
    };
  }

  /**
   * Deserialize session from Firestore data
   */
  private deserializeSession(data: DocumentData): UserSession | null {
    if (!data) return null;

    return {
      userId: data.userId,
      createdAt: data.createdAt?.toDate?.() || new Date(data.createdAt),
      lastActivity: data.lastActivity?.toDate?.() || new Date(data.lastActivity),
      currentState: data.currentState || 'idle',
      data: data.data || {},
      history: (data.history || []).map((entry: any) => ({
        ...entry,
        timestamp: entry.timestamp?.toDate?.() || new Date(entry.timestamp)
      }))
    };
  }
}

export default FirestoreSessionStorage;
