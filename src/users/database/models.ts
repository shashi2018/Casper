/**
 * Casper User Management System - Database Models
 * 
 * Firestore document models and collection definitions for the user management system.
 * 
 * @module @casper/users/database/models
 */

import { Timestamp } from '@google-cloud/firestore';
import {
  UserDocument,
  AuditLogEntry,
  DataExportRequest,
  UserSession,
  SubscriptionDetails,
  UserPreferences,
  UserIntegrations,
  UserConsent,
  SubscriptionTier,
  UserStatus,
  UserRole,
  IntegrationStatus,
  DataExportStatus,
  DataExportFormat,
  NotificationCategory,
  ThemePreference
} from '../types';

/**
 * Collection names for the user management system
 */
export const UserCollections = {
  /** Main users collection */
  USERS: 'users',
  /** User sessions collection (subcollection) */
  SESSIONS: 'sessions',
  /** Audit logs collection */
  AUDIT_LOGS: 'audit_logs',
  /** Data export requests collection (subcollection) */
  DATA_EXPORTS: 'data_exports',
  /** Subscriptions collection (subcollection) */
  SUBSCRIPTIONS: 'subscriptions',
  /** Password reset tokens collection */
  PASSWORD_RESETS: 'password_resets',
  /** Email verification tokens collection */
  EMAIL_VERIFICATIONS: 'email_verifications',
  /** MFA secrets collection (encrypted) */
  MFA_SECRETS: 'mfa_secrets',
  /** Integration tokens collection (encrypted) */
  INTEGRATION_TOKENS: 'integration_tokens',
  /** Consent records collection (subcollection) */
  CONSENTS: 'consents'
} as const;

/**
 * Get collection name with optional prefix
 */
export function getCollectionName(baseName: string, prefix?: string): string {
  return prefix ? `${prefix}_${baseName}` : baseName;
}

/**
 * Convert UserDocument to Firestore-compatible format
 */
export function userToFirestore(user: UserDocument): Record<string, unknown> {
  return {
    telegramId: user.telegramId,
    firstName: user.firstName,
    lastName: user.lastName || null,
    username: user.username || null,
    languageCode: user.languageCode || 'en',
    timezone: user.timezone || 'UTC',
    email: user.email || null,
    phone: user.phone || null,
    passwordHash: user.passwordHash || null,
    passwordSalt: user.passwordSalt || null,
    createdAt: Timestamp.fromDate(user.createdAt),
    updatedAt: Timestamp.fromDate(user.updatedAt),
    lastActivity: Timestamp.fromDate(user.lastActivity),
    isBlocked: user.isBlocked,
    status: user.status,
    role: user.role,
    subscriptionTier: user.subscriptionTier,
    preferences: user.preferences || getDefaultPreferences(),
    integrations: user.integrations || {},
    mfa: user.mfa || null,
    metadata: user.metadata || { source: 'email', tags: [] },
    emailVerified: user.emailVerified,
    emailVerificationToken: user.emailVerificationToken || null,
    emailVerificationTokenExpiry: user.emailVerificationTokenExpiry 
      ? Timestamp.fromDate(user.emailVerificationTokenExpiry) 
      : null,
    passwordResetToken: user.passwordResetToken || null,
    passwordResetTokenExpiry: user.passwordResetTokenExpiry 
      ? Timestamp.fromDate(user.passwordResetTokenExpiry) 
      : null,
    failedLoginAttempts: user.failedLoginAttempts || 0,
    lockoutExpiry: user.lockoutExpiry ? Timestamp.fromDate(user.lockoutExpiry) : null,
    lastLoginAt: user.lastLoginAt ? Timestamp.fromDate(user.lastLoginAt) : null,
    lastLoginIp: user.lastLoginIp || null,
    consents: user.consents || [],
    deletionRequestedAt: user.deletionRequestedAt 
      ? Timestamp.fromDate(user.deletionRequestedAt) 
      : null,
    deletionScheduledAt: user.deletionScheduledAt 
      ? Timestamp.fromDate(user.deletionScheduledAt) 
      : null
  };
}

/**
 * Convert Firestore document to UserDocument
 */
export function firestoreToUser(data: Record<string, unknown>, id: string): UserDocument {
  return {
    id,
    telegramId: data.telegramId as string,
    firstName: data.firstName as string,
    lastName: data.lastName as string | undefined,
    username: data.username as string | undefined,
    languageCode: (data.languageCode as string) || 'en',
    timezone: (data.timezone as string) || 'UTC',
    email: data.email as string | undefined,
    phone: data.phone as string | undefined,
    passwordHash: data.passwordHash as string | undefined,
    passwordSalt: data.passwordSalt as string | undefined,
    createdAt: (data.createdAt as Timestamp)?.toDate() || new Date(),
    updatedAt: (data.updatedAt as Timestamp)?.toDate() || new Date(),
    lastActivity: (data.lastActivity as Timestamp)?.toDate() || new Date(),
    isBlocked: data.isBlocked as boolean,
    status: (data.status as UserStatus) || UserStatus.PENDING_VERIFICATION,
    role: (data.role as UserRole) || UserRole.USER,
    subscriptionTier: (data.subscriptionTier as SubscriptionTier) || SubscriptionTier.FREE,
    preferences: (data.preferences as UserPreferences) || getDefaultPreferences(),
    integrations: (data.integrations as UserIntegrations) || {},
    mfa: data.mfa as UserDocument['mfa'],
    metadata: (data.metadata as UserDocument['metadata']) || { source: 'email', tags: [] },
    emailVerified: data.emailVerified as boolean,
    emailVerificationToken: data.emailVerificationToken as string | undefined,
    emailVerificationTokenExpiry: (data.emailVerificationTokenExpiry as Timestamp)?.toDate(),
    passwordResetToken: data.passwordResetToken as string | undefined,
    passwordResetTokenExpiry: (data.passwordResetTokenExpiry as Timestamp)?.toDate(),
    failedLoginAttempts: (data.failedLoginAttempts as number) || 0,
    lockoutExpiry: (data.lockoutExpiry as Timestamp)?.toDate(),
    lastLoginAt: (data.lastLoginAt as Timestamp)?.toDate(),
    lastLoginIp: data.lastLoginIp as string | undefined,
    consents: (data.consents as UserConsent[]) || [],
    deletionRequestedAt: (data.deletionRequestedAt as Timestamp)?.toDate(),
    deletionScheduledAt: (data.deletionScheduledAt as Timestamp)?.toDate()
  };
}

/**
 * Convert AuditLogEntry to Firestore format
 */
export function auditLogToFirestore(entry: AuditLogEntry): Record<string, unknown> {
  return {
    userId: entry.userId,
    eventType: entry.eventType,
    severity: entry.severity,
    timestamp: Timestamp.fromDate(entry.timestamp),
    description: entry.description,
    ipAddress: entry.ipAddress || null,
    userAgent: entry.userAgent || null,
    resource: entry.resource || null,
    resourceType: entry.resourceType || null,
    action: entry.action,
    result: entry.result,
    errorMessage: entry.errorMessage || null,
    metadata: entry.metadata || null,
    hash: entry.hash,
    previousHash: entry.previousHash,
    sessionId: entry.sessionId || null,
    requestId: entry.requestId || null
  };
}

/**
 * Convert Firestore document to AuditLogEntry
 */
export function firestoreToAuditLog(data: Record<string, unknown>, id: string): AuditLogEntry {
  return {
    id,
    userId: data.userId as string,
    eventType: data.eventType as any,
    severity: data.severity as any,
    timestamp: (data.timestamp as Timestamp).toDate(),
    description: data.description as string,
    ipAddress: data.ipAddress as string | undefined,
    userAgent: data.userAgent as string | undefined,
    resource: data.resource as string | undefined,
    resourceType: data.resourceType as string | undefined,
    action: data.action as string,
    result: data.result as 'success' | 'failure' | 'pending',
    errorMessage: data.errorMessage as string | undefined,
    metadata: data.metadata as Record<string, unknown> | undefined,
    hash: data.hash as string,
    previousHash: data.previousHash as string,
    sessionId: data.sessionId as string | undefined,
    requestId: data.requestId as string | undefined
  };
}

/**
 * Convert DataExportRequest to Firestore format
 */
export function dataExportToFirestore(exportReq: DataExportRequest): Record<string, unknown> {
  return {
    userId: exportReq.userId,
    format: exportReq.format,
    status: exportReq.status,
    requestedAt: Timestamp.fromDate(exportReq.requestedAt),
    completedAt: exportReq.completedAt ? Timestamp.fromDate(exportReq.completedAt) : null,
    expiresAt: exportReq.expiresAt ? Timestamp.fromDate(exportReq.expiresAt) : null,
    downloadUrl: exportReq.downloadUrl || null,
    fileSizeBytes: exportReq.fileSizeBytes || null,
    errorMessage: exportReq.errorMessage || null,
    dataCategories: exportReq.dataCategories,
    consentId: exportReq.consentId || null
  };
}

/**
 * Convert Firestore document to DataExportRequest
 */
export function firestoreToDataExport(data: Record<string, unknown>, id: string): DataExportRequest {
  return {
    id,
    userId: data.userId as string,
    format: data.format as DataExportFormat,
    status: data.status as DataExportStatus,
    requestedAt: (data.requestedAt as Timestamp).toDate(),
    completedAt: (data.completedAt as Timestamp)?.toDate(),
    expiresAt: (data.expiresAt as Timestamp)?.toDate(),
    downloadUrl: data.downloadUrl as string | undefined,
    fileSizeBytes: data.fileSizeBytes as number | undefined,
    errorMessage: data.errorMessage as string | undefined,
    dataCategories: data.dataCategories as string[],
    consentId: data.consentId as string | undefined
  };
}

/**
 * Convert UserSession to Firestore format
 */
export function sessionToFirestore(session: UserSession): Record<string, unknown> {
  return {
    userId: session.userId,
    createdAt: Timestamp.fromDate(session.createdAt),
    expiresAt: Timestamp.fromDate(session.expiresAt),
    lastActivity: Timestamp.fromDate(session.lastActivity),
    ipAddress: session.ipAddress,
    userAgent: session.userAgent,
    deviceInfo: session.deviceInfo || null,
    isActive: session.isActive,
    mfaVerified: session.mfaVerified,
    metadata: session.metadata || null
  };
}

/**
 * Convert Firestore document to UserSession
 */
export function firestoreToSession(data: Record<string, unknown>, id: string): UserSession {
  return {
    id,
    userId: data.userId as string,
    createdAt: (data.createdAt as Timestamp).toDate(),
    expiresAt: (data.expiresAt as Timestamp).toDate(),
    lastActivity: (data.lastActivity as Timestamp).toDate(),
    ipAddress: data.ipAddress as string,
    userAgent: data.userAgent as string,
    deviceInfo: data.deviceInfo as Record<string, unknown> | undefined,
    isActive: data.isActive as boolean,
    mfaVerified: data.mfaVerified as boolean,
    metadata: data.metadata as Record<string, unknown> | undefined
  };
}

/**
 * Get default preferences for new users
 */
export function getDefaultPreferences(): UserPreferences {
  return {
    notifications: {
      enabled: true,
      quietHours: undefined,
      categories: [
        NotificationCategory.FINANCIAL,
        NotificationCategory.HEALTH,
        NotificationCategory.TRAVEL,
        NotificationCategory.NEWS
      ],
      emailNotifications: true,
      pushNotifications: true,
      smsNotifications: false
    },
    currency: 'USD',
    language: 'en',
    theme: ThemePreference.AUTO,
    privacy: {
      profileVisibility: 'private',
      showOnlineStatus: true,
      allowThirdPartySharing: false,
      allowAnalytics: false
    }
  };
}

/**
 * Get default integrations structure
 */
export function getDefaultIntegrations(): UserIntegrations {
  return {};
}

/**
 * Create a new user document with default values
 */
export function createNewUserDocument(
  telegramId: string,
  firstName: string,
  options?: {
    lastName?: string;
    username?: string;
    email?: string;
    phone?: string;
    languageCode?: string;
    timezone?: string;
    source?: string;
    referralCode?: string;
  }
): Omit<UserDocument, 'id'> {
  const now = new Date();
  
  return {
    telegramId,
    firstName,
    lastName: options?.lastName,
    username: options?.username,
    languageCode: options?.languageCode || 'en',
    timezone: options?.timezone || 'UTC',
    email: options?.email,
    phone: options?.phone,
    createdAt: now,
    updatedAt: now,
    lastActivity: now,
    isBlocked: false,
    status: UserStatus.PENDING_VERIFICATION,
    role: UserRole.USER,
    subscriptionTier: SubscriptionTier.FREE,
    preferences: getDefaultPreferences(),
    integrations: getDefaultIntegrations(),
    metadata: {
      source: (options?.source as any) || 'email',
      referralCode: options?.referralCode,
      tags: []
    },
    emailVerified: false,
    failedLoginAttempts: 0,
    consents: []
  };
}
