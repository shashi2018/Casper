/**
 * Casper User Management System
 * 
 * Comprehensive user management system with authentication,
 * profile management, subscription tiers, integration tracking,
 * GDPR compliance, and audit logging.
 * 
 * @module @casper/users
 */

// Types
export {
  UserRole,
  UserStatus,
  SubscriptionTier,
  SubscriptionStatus,
  IntegrationStatus,
  IntegrationType,
  AuditEventType,
  AuditSeverity,
  ConsentType,
  ConsentStatus,
  DataExportFormat,
  DataExportStatus,
  MfaMethod,
  NotificationCategory,
  ThemePreference,
  UserErrorType,
  UserError,
  // Interfaces
  UserDocument,
  UserPreferences,
  NotificationPreferences,
  QuietHoursConfig,
  PrivacySettings,
  UserIntegrations,
  IntegrationConfig,
  BankingIntegrationConfig,
  MfaConfig,
  UserMetadata,
  UserConsent,
  SubscriptionDetails,
  UsageLimits,
  UsageCounts,
  AuditLogEntry,
  DataExportRequest,
  RegistrationRequest,
  ConsentRequest,
  LoginRequest,
  LoginResponse,
  JwtPayload,
  RefreshTokenPayload,
  AccessTokenPayload,
  TokenPair,
  UserSession,
  PasswordResetRequest,
  PasswordResetCompletion,
  ProfileUpdateRequest,
  PreferencesUpdateRequest,
  IntegrationConnectionRequest,
  IntegrationSyncRequest,
  SubscriptionChangeRequest,
  UserDataExportRequest,
  AccountDeletionRequest,
  PaginationParams,
  PaginatedResponse,
  UserRateLimitConfig,
  RateLimitEntry
} from './types';

// Configuration
export {
  buildUserManagementConfig,
  getUserManagementConfig,
  resetConfig,
  // Config interfaces
  UserManagementConfig,
  JwtConfig,
  SessionConfig,
  PasswordPolicy,
  EmailVerificationConfig,
  PasswordResetConfig,
  MfaConfig as MfaServiceConfig,
  TotpConfig,
  SmsMfaConfig,
  BackupCodesConfig,
  GdprConfig,
  AuditLogConfig,
  SubscriptionTierConfig,
  TierLimits,
  IntegrationRetryConfig
} from './config';

// Database
export {
  UserRepository,
  createUserRepository
} from './database/repository';

export {
  UserCollections,
  getCollectionName,
  userToFirestore,
  firestoreToUser,
  auditLogToFirestore,
  firestoreToAuditLog,
  dataExportToFirestore,
  firestoreToDataExport,
  sessionToFirestore,
  firestoreToSession,
  getDefaultPreferences,
  getDefaultIntegrations,
  createNewUserDocument
} from './database/models';

// Services
export {
  AuthService,
  createAuthService,
  hashPassword,
  verifyPassword,
  generateToken,
  generateJwtTokens,
  verifyJwtToken
} from './services/auth';

export {
  AuditService,
  createAuditService,
  generateAuditHash,
  generateChainHash
} from './services/audit';

export {
  ProfileService,
  createProfileService
} from './services/profile';

export {
  IntegrationService,
  createIntegrationService,
  IntegrationHealthCheck
} from './services/integration';

export {
  SubscriptionService,
  createSubscriptionService
} from './services/subscription';

export {
  GdprService,
  createGdprService,
  ExportedDataPackage
} from './services/gdpr';
