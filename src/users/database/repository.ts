/**
 * Casper User Management System - Database Repository
 * 
 * Firestore repository for user management operations.
 * Provides CRUD operations for users, sessions, audit logs, and data exports.
 * 
 * @module @casper/users/database/repository
 */

import { 
  Firestore, 
  DocumentReference, 
  QuerySnapshot, 
  WhereFilterOp,
  FieldValue,
  WriteBatch,
  Transaction
} from '@google-cloud/firestore';
import { getLogger, logError, logInfo, logDebug } from '../../bot/utils/logger';
import {
  UserDocument,
  AuditLogEntry,
  DataExportRequest,
  UserSession,
  PaginationParams,
  PaginatedResponse,
  UserError,
  UserErrorType,
  UserStatus,
  SubscriptionTier,
  UserRole
} from '../types';
import {
  UserCollections,
  userToFirestore,
  firestoreToUser,
  auditLogToFirestore,
  firestoreToAuditLog,
  dataExportToFirestore,
  firestoreToDataExport,
  sessionToFirestore,
  firestoreToSession,
  getCollectionName
} from './models';

/**
 * User repository for Firestore operations
 */
export class UserRepository {
  private firestore: Firestore;
  private collectionPrefix: string;
  private logger = getLogger();

  constructor(firestore: Firestore, collectionPrefix: string = '') {
    this.firestore = firestore;
    this.collectionPrefix = collectionPrefix;
  }

  /**
   * Get the users collection reference
   */
  private get usersCollection() {
    return this.firestore.collection(getCollectionName(UserCollections.USERS, this.collectionPrefix));
  }

  /**
   * Get a user document reference
   */
  private getUserRef(userId: string): DocumentReference {
    return this.usersCollection.doc(userId);
  }

  /**
   * Create a new user
   */
  async createUser(userData: Omit<UserDocument, 'id'>): Promise<UserDocument> {
    const userRef = this.usersCollection.doc();
    const userId = userRef.id;
    
    const firestoreData = userToFirestore({ ...userData, id: userId });
    
    await userRef.set(firestoreData);
    
    const user = { ...userData, id: userId };
    
    logInfo('User created', { userId, telegramId: userData.telegramId });
    
    return user;
  }

  /**
   * Get a user by ID
   */
  async getUserById(userId: string): Promise<UserDocument | null> {
    const doc = await this.getUserRef(userId).get();
    
    if (!doc.exists) {
      return null;
    }
    
    return firestoreToUser(doc.data() as Record<string, unknown>, doc.id);
  }

  /**
   * Get a user by Telegram ID
   */
  async getUserByTelegramId(telegramId: string): Promise<UserDocument | null> {
    const snapshot = await this.usersCollection
      .where('telegramId', '==', telegramId)
      .limit(1)
      .get();
    
    if (snapshot.empty) {
      return null;
    }
    
    const doc = snapshot.docs[0];
    return firestoreToUser(doc.data() as Record<string, unknown>, doc.id);
  }

  /**
   * Get a user by email (encrypted email lookup)
   */
  async getUserByEmail(encryptedEmail: string): Promise<UserDocument | null> {
    const snapshot = await this.usersCollection
      .where('email', '==', encryptedEmail)
      .limit(1)
      .get();
    
    if (snapshot.empty) {
      return null;
    }
    
    const doc = snapshot.docs[0];
    return firestoreToUser(doc.data() as Record<string, unknown>, doc.id);
  }

  /**
   * Get a user by email verification token
   */
  async getUserByEmailVerificationToken(token: string): Promise<UserDocument | null> {
    const snapshot = await this.usersCollection
      .where('emailVerificationToken', '==', token)
      .limit(1)
      .get();
    
    if (snapshot.empty) {
      return null;
    }
    
    const doc = snapshot.docs[0];
    return firestoreToUser(doc.data() as Record<string, unknown>, doc.id);
  }

  /**
   * Get a user by password reset token
   */
  async getUserByPasswordResetToken(token: string): Promise<UserDocument | null> {
    const snapshot = await this.usersCollection
      .where('passwordResetToken', '==', token)
      .limit(1)
      .get();
    
    if (snapshot.empty) {
      return null;
    }
    
    const doc = snapshot.docs[0];
    return firestoreToUser(doc.data() as Record<string, unknown>, doc.id);
  }

  /**
   * Update a user
   */
  async updateUser(userId: string, updates: Partial<UserDocument>): Promise<UserDocument> {
    const userRef = this.getUserRef(userId);
    
    // Check if user exists
    const doc = await userRef.get();
    if (!doc.exists) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }
    
    // Convert updates to Firestore format
    const firestoreUpdates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value instanceof Date) {
        firestoreUpdates[key] = require('@google-cloud/firestore').Timestamp.fromDate(value);
      } else if (value === undefined) {
        firestoreUpdates[key] = FieldValue.delete();
      } else {
        firestoreUpdates[key] = value;
      }
    }
    
    // Always update the updatedAt timestamp
    firestoreUpdates.updatedAt = FieldValue.serverTimestamp();
    
    await userRef.update(firestoreUpdates);
    
    // Fetch and return updated user
    const updatedUser = await this.getUserById(userId);
    if (!updatedUser) {
      throw new UserError('User not found after update', UserErrorType.USER_NOT_FOUND);
    }
    
    logInfo('User updated', { userId, fields: Object.keys(updates) });
    
    return updatedUser;
  }

  /**
   * Update user last activity
   */
  async updateLastActivity(userId: string): Promise<void> {
    await this.getUserRef(userId).update({
      lastActivity: FieldValue.serverTimestamp()
    });
  }

  /**
   * Increment failed login attempts
   */
  async incrementFailedLoginAttempts(userId: string): Promise<number> {
    const userRef = this.getUserRef(userId);
    
    const doc = await userRef.get();
    if (!doc.exists) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }
    
    const currentAttempts = (doc.data() as any).failedLoginAttempts || 0;
    const newAttempts = currentAttempts + 1;
    
    await userRef.update({
      failedLoginAttempts: newAttempts
    });
    
    return newAttempts;
  }

  /**
   * Reset failed login attempts
   */
  async resetFailedLoginAttempts(userId: string): Promise<void> {
    await this.getUserRef(userId).update({
      failedLoginAttempts: 0,
      lockoutExpiry: FieldValue.delete()
    });
  }

  /**
   * Soft delete a user
   */
  async softDeleteUser(userId: string): Promise<void> {
    await this.updateUser(userId, {
      status: UserStatus.DELETED,
      deletionScheduledAt: new Date()
    });
    
    logInfo('User soft deleted', { userId });
  }

  /**
   * Hard delete a user and all associated data
   */
  async hardDeleteUser(userId: string): Promise<void> {
    const batch = this.firestore.batch();
    
    // Delete user document
    batch.delete(this.getUserRef(userId));
    
    // Delete user sessions
    const sessionsSnapshot = await this.getUserSessionsCollection(userId).get();
    sessionsSnapshot.docs.forEach(doc => {
      batch.delete(doc.ref);
    });
    
    // Delete user data exports
    const exportsSnapshot = await this.getUserExportsCollection(userId).get();
    exportsSnapshot.docs.forEach(doc => {
      batch.delete(doc.ref);
    });
    
    // Delete user consents
    const consentsSnapshot = await this.getUserConsentsCollection(userId).get();
    consentsSnapshot.docs.forEach(doc => {
      batch.delete(doc.ref);
    });
    
    await batch.commit();
    
    logInfo('User hard deleted', { userId });
  }

  /**
   * List users with pagination
   */
  async listUsers(params: PaginationParams & {
    status?: UserStatus;
    tier?: SubscriptionTier;
    role?: UserRole;
    searchQuery?: string;
  }): Promise<PaginatedResponse<UserDocument>> {
    let query = this.usersCollection;
    
    // Apply filters
    if (params.status) {
      query = query.where('status', '==', params.status);
    }
    if (params.tier) {
      query = query.where('subscriptionTier', '==', params.tier);
    }
    if (params.role) {
      query = query.where('role', '==', params.role);
    }
    
    // Apply sorting
    query = query.orderBy(params.sortBy || 'createdAt', params.sortOrder || 'desc');
    
    // Apply pagination
    if (params.cursor) {
      // Cursor-based pagination would require a document snapshot
      // For simplicity, using offset/limit here
    }
    
    query = query.limit(params.limit);
    if (params.page > 1) {
      query = query.offset((params.page - 1) * params.limit);
    }
    
    const snapshot = await query.get();
    
    const users = snapshot.docs.map(doc => 
      firestoreToUser(doc.data() as Record<string, unknown>, doc.id)
    );
    
    // Get total count (expensive operation, consider caching)
    const countQuery = this.usersCollection;
    // Note: Firestore doesn't support COUNT() natively, so we estimate
    
    return {
      items: users,
      total: users.length, // Approximate
      hasNext: users.length === params.limit,
      hasPrev: params.page > 1,
      nextCursor: users.length === params.limit ? users[users.length - 1].id : undefined
    };
  }

  /**
   * Get user sessions subcollection reference
   */
  private getUserSessionsCollection(userId: string) {
    return this.getUserRef(userId).collection(UserCollections.SESSIONS);
  }

  /**
   * Get user data exports subcollection reference
   */
  private getUserExportsCollection(userId: string) {
    return this.getUserRef(userId).collection(UserCollections.DATA_EXPORTS);
  }

  /**
   * Get user consents subcollection reference
   */
  private getUserConsentsCollection(userId: string) {
    return this.getUserRef(userId).collection(UserCollections.CONSENTS);
  }

  // ==================== Session Operations ====================

  /**
   * Create a user session
   */
  async createSession(userId: string, sessionData: Omit<UserSession, 'id'>): Promise<UserSession> {
    const sessionRef = this.getUserSessionsCollection(userId).doc();
    const sessionId = sessionRef.id;
    
    const firestoreData = sessionToFirestore({ ...sessionData, id: sessionId });
    await sessionRef.set(firestoreData);
    
    logDebug('Session created', { userId, sessionId });
    
    return { ...sessionData, id: sessionId };
  }

  /**
   * Get a session by ID
   */
  async getSession(userId: string, sessionId: string): Promise<UserSession | null> {
    const doc = await this.getUserSessionsCollection(userId).doc(sessionId).get();
    
    if (!doc.exists) {
      return null;
    }
    
    return firestoreToSession(doc.data() as Record<string, unknown>, doc.id);
  }

  /**
   * Update a session
   */
  async updateSession(userId: string, sessionId: string, updates: Partial<UserSession>): Promise<UserSession> {
    const sessionRef = this.getUserSessionsCollection(userId).doc(sessionId);
    
    const firestoreUpdates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value instanceof Date) {
        firestoreUpdates[key] = require('@google-cloud/firestore').Timestamp.fromDate(value);
      } else if (value === undefined) {
        firestoreUpdates[key] = FieldValue.delete();
      } else {
        firestoreUpdates[key] = value;
      }
    }
    
    await sessionRef.update(firestoreUpdates);
    
    const updatedSession = await this.getSession(userId, sessionId);
    if (!updatedSession) {
      throw new UserError('Session not found', UserErrorType.USER_NOT_FOUND);
    }
    
    return updatedSession;
  }

  /**
   * Delete a session
   */
  async deleteSession(userId: string, sessionId: string): Promise<void> {
    await this.getUserSessionsCollection(userId).doc(sessionId).delete();
    logDebug('Session deleted', { userId, sessionId });
  }

  /**
   * Delete all sessions for a user
   */
  async deleteAllSessions(userId: string): Promise<void> {
    const batch = this.firestore.batch();
    const snapshot = await this.getUserSessionsCollection(userId).get();
    
    snapshot.docs.forEach(doc => {
      batch.delete(doc.ref);
    });
    
    await batch.commit();
    logInfo('All sessions deleted', { userId });
  }

  /**
   * Get active sessions for a user
   */
  async getActiveSessions(userId: string): Promise<UserSession[]> {
    const snapshot = await this.getUserSessionsCollection(userId)
      .where('isActive', '==', true)
      .get();
    
    return snapshot.docs.map(doc => 
      firestoreToSession(doc.data() as Record<string, unknown>, doc.id)
    );
  }

  // ==================== Audit Log Operations ====================

  /**
   * Get audit logs collection reference
   */
  private get auditLogsCollection() {
    return this.firestore.collection(getCollectionName(UserCollections.AUDIT_LOGS, this.collectionPrefix));
  }

  /**
   * Create an audit log entry
   */
  async createAuditLog(entry: Omit<AuditLogEntry, 'id'>): Promise<AuditLogEntry> {
    const logRef = this.auditLogsCollection.doc();
    const logId = logRef.id;
    
    const firestoreData = auditLogToFirestore({ ...entry, id: logId });
    await logRef.set(firestoreData);
    
    return { ...entry, id: logId };
  }

  /**
   * Get audit logs for a user
   */
  async getUserAuditLogs(
    userId: string, 
    params: PaginationParams
  ): Promise<PaginatedResponse<AuditLogEntry>> {
    let query = this.auditLogsCollection
      .where('userId', '==', userId)
      .orderBy('timestamp', 'desc')
      .limit(params.limit);
    
    if (params.page > 1) {
      query = query.offset((params.page - 1) * params.limit);
    }
    
    const snapshot = await query.get();
    
    const logs = snapshot.docs.map(doc => 
      firestoreToAuditLog(doc.data() as Record<string, unknown>, doc.id)
    );
    
    return {
      items: logs,
      total: logs.length,
      hasNext: logs.length === params.limit,
      hasPrev: params.page > 1
    };
  }

  // ==================== Data Export Operations ====================

  /**
   * Create a data export request
   */
  async createDataExport(
    userId: string, 
    exportData: Omit<DataExportRequest, 'id' | 'userId'>
  ): Promise<DataExportRequest> {
    const exportRef = this.getUserExportsCollection(userId).doc();
    const exportId = exportRef.id;
    
    const firestoreData = dataExportToFirestore({ ...exportData, id: exportId, userId });
    await exportRef.set(firestoreData);
    
    logInfo('Data export created', { userId, exportId, format: exportData.format });
    
    return { ...exportData, id: exportId, userId };
  }

  /**
   * Get a data export request
   */
  async getDataExport(userId: string, exportId: string): Promise<DataExportRequest | null> {
    const doc = await this.getUserExportsCollection(userId).doc(exportId).get();
    
    if (!doc.exists) {
      return null;
    }
    
    return firestoreToDataExport(doc.data() as Record<string, unknown>, doc.id);
  }

  /**
   * Update a data export request
   */
  async updateDataExport(
    userId: string, 
    exportId: string, 
    updates: Partial<DataExportRequest>
  ): Promise<DataExportRequest> {
    const exportRef = this.getUserExportsCollection(userId).doc(exportId);
    
    const firestoreUpdates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value instanceof Date) {
        firestoreUpdates[key] = require('@google-cloud/firestore').Timestamp.fromDate(value);
      } else if (value === undefined) {
        firestoreUpdates[key] = FieldValue.delete();
      } else {
        firestoreUpdates[key] = value;
      }
    }
    
    await exportRef.update(firestoreUpdates);
    
    const updatedExport = await this.getDataExport(userId, exportId);
    if (!updatedExport) {
      throw new UserError('Data export not found', UserErrorType.EXPORT_ERROR);
    }
    
    return updatedExport;
  }

  /**
   * Get all data export requests for a user
   */
  async getUserDataExports(userId: string, params: PaginationParams): Promise<PaginatedResponse<DataExportRequest>> {
    let query = this.getUserExportsCollection(userId)
      .orderBy('requestedAt', 'desc')
      .limit(params.limit);
    
    if (params.page > 1) {
      query = query.offset((params.page - 1) * params.limit);
    }
    
    const snapshot = await query.get();
    
    const exports = snapshot.docs.map(doc => 
      firestoreToDataExport(doc.data() as Record<string, unknown>, doc.id)
    );
    
    return {
      items: exports,
      total: exports.length,
      hasNext: exports.length === params.limit,
      hasPrev: params.page > 1
    };
  }

  // ==================== Batch Operations ====================

  /**
   * Create a new write batch
   */
  createBatch(): WriteBatch {
    return this.firestore.batch();
  }

  /**
   * Run a transaction
   */
  async runTransaction<T>(
    updateFunction: (transaction: Transaction) => Promise<T>
  ): Promise<T> {
    return this.firestore.runTransaction(updateFunction);
  }
}

/**
 * Create a user repository instance
 */
export function createUserRepository(
  firestore: Firestore,
  collectionPrefix: string = ''
): UserRepository {
  return new UserRepository(firestore, collectionPrefix);
}

export default {
  UserRepository,
  createUserRepository
};
