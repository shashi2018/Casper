/**
 * Casper User Management System - Type Definitions
 *
 * Comprehensive TypeScript interfaces and types for the user management system.
 * Covers user registration, authentication, profiles, subscriptions, integrations,
 * GDPR compliance, and audit logging.
 *
 * @module @casper/users/types
 */

/**
 * Rate limit configuration (mirrors bot types for consistency)
 */
export interface UserRateLimitConfig {
  /** Default rate limit for regular users */
  default: RateLimitEntry;
  /** Rate limit for admin users */
  admin: RateLimitEntry;
  /** Rate limit for webhook endpoints */
  webhook: RateLimitEntry;
}

/**
 * Rate limit entry
 */
export interface RateLimitEntry {
  /** Maximum requests per window */
  maxRequests: number;
  /** Window duration in milliseconds */
  windowMs: number;
  /** Message to return when rate limited */
  message?: string;
  /** Status code to return */
  statusCode?: number;
}

/**
 * User roles in the system
 */
export enum UserRole {
  /** Regular user with standard access */
  USER = 'user',
  /** Premium user with enhanced access */
  PREMIUM_USER = 'premium_user',
  /** Enterprise user with full access */
  ENTERPRISE_USER = 'enterprise_user',
  /** Administrator with management access */
  ADMIN = 'admin',
  /** System service account */
  SERVICE = 'service'
}

/**
 * User status in the system
 */
export enum UserStatus {
  /** User is active and can access all features */
  ACTIVE = 'active',
  /** User is pending email verification */
  PENDING_VERIFICATION = 'pending_verification',
  /** User account is suspended */
  SUSPENDED = 'suspended',
  /** User account is deactivated */
  DEACTIVATED = 'deactivated',
  /** User account is deleted (soft delete) */
  DELETED = 'deleted'
}

/**
 * Subscription tier definitions
 */
export enum SubscriptionTier {
  /** Free tier with basic features */
  FREE = 'free',
  /** Premium tier with enhanced features */
  PREMIUM = 'premium',
  /** Enterprise tier with full features */
  ENTERPRISE = 'enterprise'
}

/**
 * Subscription status
 */
export enum SubscriptionStatus {
  /** Subscription is active */
  ACTIVE = 'active',
  /** Subscription is in trial period */
  TRIAL = 'trial',
  /** Subscription is past due */
  PAST_DUE = 'past_due',
  /** Subscription is cancelled */
  CANCELLED = 'cancelled',
  /** Subscription has expired */
  EXPIRED = 'expired'
}

/**
 * Integration status for third-party services
 */
export enum IntegrationStatus {
  /** Integration is connected and working */
  CONNECTED = 'connected',
  /** Integration is disconnected */
  DISCONNECTED = 'disconnected',
  /** Integration has an error */
  ERROR = 'error',
  /** Integration is being configured */
  PENDING = 'pending',
  /** Integration is syncing */
  SYNCING = 'syncing'
}

/**
 * Integration types supported
 */
export enum IntegrationType {
  /** Gmail integration */
  GMAIL = 'gmail',
  /** Calendar integration */
  CALENDAR = 'calendar',
  /** Banking integration via Plaid/Yodlee */
  BANKING = 'banking',
  /** Health data integration */
  HEALTH = 'health',
  /** Slack integration */
  SLACK = 'slack',
  /** Custom API integration */
  CUSTOM = 'custom'
}

/**
 * Audit log event types
 */
export enum AuditEventType {
  /** User registered */
  USER_REGISTERED = 'user_registered',
  /** User logged in */
  USER_LOGIN = 'user_login',
  /** User logged out */
  USER_LOGOUT = 'user_logout',
  /** User profile updated */
  PROFILE_UPDATED = 'profile_updated',
  /** User preferences updated */
  PREFERENCES_UPDATED = 'preferences_updated',
  /** Password changed */
  PASSWORD_CHANGED = 'password_changed',
  /** Password reset requested */
  PASSWORD_RESET_REQUESTED = 'password_reset_requested',
  /** Password reset completed */
  PASSWORD_RESET_COMPLETED = 'password_reset_completed',
  /** MFA enabled */
  MFA_ENABLED = 'mfa_enabled',
  /** MFA disabled */
  MFA_DISABLED = 'mfa_disabled',
  /** MFA verification failed */
  MFA_VERIFICATION_FAILED = 'mfa_verification_failed',
  /** Email verification sent */
  EMAIL_VERIFICATION_SENT = 'email_verification_sent',
  /** Email verified */
  EMAIL_VERIFIED = 'email_verified',
  /** Integration connected */
  INTEGRATION_CONNECTED = 'integration_connected',
  /** Integration disconnected */
  INTEGRATION_DISCONNECTED = 'integration_disconnected',
  /** Integration sync completed */
  INTEGRATION_SYNC_COMPLETED = 'integration_sync_completed',
  /** Integration sync failed */
  INTEGRATION_SYNC_FAILED = 'integration_sync_failed',
  /** Subscription upgraded */
  SUBSCRIPTION_UPGRADED = 'subscription_upgraded',
  /** Subscription downgraded */
  SUBSCRIPTION_DOWNGRADED = 'subscription_downgraded',
  /** Subscription cancelled */
  SUBSCRIPTION_CANCELLED = 'subscription_cancelled',
  /** Data export requested */
  DATA_EXPORT_REQUESTED = 'data_export_requested',
  /** Data export completed */
  DATA_EXPORT_COMPLETED = 'data_export_completed',
  /** Account deletion requested */
  ACCOUNT_DELETION_REQUESTED = 'account_deletion_requested',
  /** Account deleted */
  ACCOUNT_DELETED = 'account_deleted',
  /** Consent given */
  CONSENT_GIVEN = 'consent_given',
  /** Consent withdrawn */
  CONSENT_WITHDRAWN = 'consent_withdrawn',
  /** Admin action performed */
  ADMIN_ACTION = 'admin_action',
  /** Security event detected */
  SECURITY_EVENT = 'security_event'
}

/**
 * Audit log severity levels
 */
export enum AuditSeverity {
  /** Informational event */
  INFO = 'info',
  /** Warning event */
  WARNING = 'warning',
  /** Error event */
  ERROR = 'error',
  /** Critical security event */
  CRITICAL = 'critical'
}

/**
 * Consent types for GDPR compliance
 */
export enum ConsentType {
  /** Consent for data processing */
  DATA_PROCESSING = 'data_processing',
  /** Consent for marketing communications */
  MARKETING = 'marketing',
  /** Consent for analytics */
  ANALYTICS = 'analytics',
  /** Consent for third-party data sharing */
  THIRD_PARTY_SHARING = 'third_party_sharing',
  /** Consent for data retention beyond required period */
  EXTENDED_RETENTION = 'extended_retention'
}

/**
 * Consent status
 */
export enum ConsentStatus {
  /** Consent has been given */
  GRANTED = 'granted',
  /** Consent has been withdrawn */
  WITHDRAWN = 'withdrawn',
  /** Consent is pending */
  PENDING = 'pending',
  /** Consent has expired */
  EXPIRED = 'expired'
}

/**
 * Data export format
 */
export enum DataExportFormat {
  /** JSON format */
  JSON = 'json',
  /** CSV format */
  CSV = 'csv',
  /** PDF format */
  PDF = 'pdf'
}

/**
 * Data export status
 */
export enum DataExportStatus {
  /** Export is being prepared */
  PENDING = 'pending',
  /** Export is in progress */
  IN_PROGRESS = 'in_progress',
  /** Export is completed */
  COMPLETED = 'completed',
  /** Export failed */
  FAILED = 'failed',
  /** Export has expired */
  EXPIRED = 'expired'
}

/**
 * MFA method types
 */
export enum MfaMethod {
  /** Time-based One-Time Password (TOTP) */
  TOTP = 'totp',
  /** SMS verification */
  SMS = 'sms',
  /** Email verification */
  EMAIL = 'email',
  /** Hardware security key */
  SECURITY_KEY = 'security_key',
  /** Backup codes */
  BACKUP_CODE = 'backup_code'
}

/**
 * Notification category types
 */
export enum NotificationCategory {
  /** Financial notifications */
  FINANCIAL = 'financial',
  /** Health notifications */
  HEALTH = 'health',
  /** Travel notifications */
  TRAVEL = 'travel',
  /** News notifications */
  NEWS = 'news',
  /** Security notifications */
  SECURITY = 'security',
  /** System notifications */
  SYSTEM = 'system',
  /** Marketing notifications */
  MARKETING = 'marketing'
}

/**
 * Theme preference
 */
export enum ThemePreference {
  /** Light theme */
  LIGHT = 'light',
  /** Dark theme */
  DARK = 'dark',
  /** Auto-detect based on system preference */
  AUTO = 'auto'
}

/**
 * Base user document interface matching Firestore schema
 */
export interface UserDocument {
  /** Unique user ID (UUID) */
  id: string;
  /** Telegram user ID */
  telegramId: string;
  /** User's first name */
  firstName: string;
  /** User's last name (optional) */
  lastName?: string;
  /** Telegram username (optional) */
  username?: string;
  /** User's preferred language code (ISO 639-1) */
  languageCode: string;
  /** User's timezone (IANA timezone format) */
  timezone: string;
  /** User's email address (encrypted) */
  email?: string;
  /** User's phone number (encrypted) */
  phone?: string;
  /** Hashed password (if using email/password auth) */
  passwordHash?: string;
  /** Password salt */
  passwordSalt?: string;
  /** Account creation timestamp */
  createdAt: Date;
  /** Last update timestamp */
  updatedAt: Date;
  /** Last user activity timestamp */
  lastActivity: Date;
  /** Whether the user is blocked */
  isBlocked: boolean;
  /** User status */
  status: UserStatus;
  /** User role */
  role: UserRole;
  /** User's subscription tier */
  subscriptionTier: SubscriptionTier;
  /** User preferences and settings */
  preferences: UserPreferences;
  /** Third-party integration status */
  integrations: UserIntegrations;
  /** MFA configuration */
  mfa?: MfaConfig;
  /** Additional metadata */
  metadata: UserMetadata;
  /** Email verification status */
  emailVerified: boolean;
  /** Email verification token */
  emailVerificationToken?: string;
  /** Email verification token expiry */
  emailVerificationTokenExpiry?: Date;
  /** Password reset token */
  passwordResetToken?: string;
  /** Password reset token expiry */
  passwordResetTokenExpiry?: Date;
  /** Failed login attempts count */
  failedLoginAttempts: number;
  /** Account lockout expiry */
  lockoutExpiry?: Date;
  /** Last login timestamp */
  lastLoginAt?: Date;
  /** Last login IP address */
  lastLoginIp?: string;
  /** Consent records */
  consents: UserConsent[];
  /** Deletion request timestamp (for GDPR) */
  deletionRequestedAt?: Date;
  /** Deletion scheduled timestamp */
  deletionScheduledAt?: Date;
}

/**
 * User preferences and settings
 */
export interface UserPreferences {
  /** Notification preferences */
  notifications: NotificationPreferences;
  /** Preferred currency code (ISO 4217) */
  currency: string;
  /** Preferred language for responses */
  language: string;
  /** Theme preference */
  theme: ThemePreference;
  /** Privacy settings */
  privacy: PrivacySettings;
  /** Additional custom preferences */
  custom?: Record<string, unknown>;
}

/**
 * Notification preferences
 */
export interface NotificationPreferences {
  /** Whether notifications are enabled */
  enabled: boolean;
  /** Quiet hours configuration */
  quietHours?: QuietHoursConfig;
  /** Notification categories enabled */
  categories: NotificationCategory[];
  /** Email notifications enabled */
  emailNotifications: boolean;
  /** Push notifications enabled */
  pushNotifications: boolean;
  /** SMS notifications enabled */
  smsNotifications: boolean;
}

/**
 * Quiet hours configuration
 */
export interface QuietHoursConfig {
  /** Start time (HH:MM format) */
  start: string;
  /** End time (HH:MM format) */
  end: string;
  /** Timezone for quiet hours */
  timezone?: string;
}

/**
 * Privacy settings
 */
export interface PrivacySettings {
  /** Profile visibility */
  profileVisibility: 'public' | 'private' | 'contacts';
  /** Show online status */
  showOnlineStatus: boolean;
  /** Allow data sharing with third parties */
  allowThirdPartySharing: boolean;
  /** Allow analytics tracking */
  allowAnalytics: boolean;
}

/**
 * User integrations configuration
 */
export interface UserIntegrations {
  /** Gmail integration */
  gmail?: IntegrationConfig;
  /** Calendar integration */
  calendar?: IntegrationConfig;
  /** Banking integration */
  banking?: BankingIntegrationConfig;
  /** Health integration */
  health?: IntegrationConfig;
  /** Slack integration */
  slack?: IntegrationConfig;
  /** Custom integrations */
  custom?: Record<string, IntegrationConfig>;
}

/**
 * Base integration configuration
 */
export interface IntegrationConfig {
  /** Integration status */
  status: IntegrationStatus;
  /** Last sync timestamp */
  lastSync?: Date;
  /** Next sync scheduled timestamp */
  nextSync?: Date;
  /** Integration error message */
  errorMessage?: string;
  /** Integration error code */
  errorCode?: string;
  /** Number of consecutive failures */
  failureCount: number;
  /** Last successful sync timestamp */
  lastSuccessfulSync?: Date;
  /** Integration configuration data (encrypted) */
  configData?: string;
  /** OAuth tokens (encrypted) */
  tokens?: string;
  /** Token expiry */
  tokenExpiry?: Date;
  /** Scopes granted */
  scopes?: string[];
  /** Connected email (for email-based integrations) */
  email?: string;
  /** Webhook URL for callbacks */
  webhookUrl?: string;
  /** Custom metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Banking integration configuration
 */
export interface BankingIntegrationConfig extends IntegrationConfig {
  /** Banking provider */
  provider: 'plaid' | 'yodlee' | 'teller';
  /** Plaid/Yodlee item IDs */
  itemIds: string[];
  /** Institution name */
  institutionName?: string;
  /** Account types connected */
  accountTypes: string[];
}

/**
 * Health integration configuration
 */
export interface HealthIntegrationConfig extends IntegrationConfig {
  /** Health provider */
  provider: string;
  /** Data types connected */
  dataTypes: string[];
}

/**
 * MFA configuration
 */
export interface MfaConfig {
  /** Whether MFA is enabled */
  enabled: boolean;
  /** Primary MFA method */
  primaryMethod: MfaMethod;
  /** Available MFA methods */
  availableMethods: MfaMethod[];
  /** TOTP secret (encrypted) */
  totpSecret?: string;
  /** TOTP backup codes (encrypted) */
  backupCodes?: string[];
  /** Phone number for SMS (encrypted) */
  phoneNumber?: string;
  /** MFA setup completed timestamp */
  setupCompletedAt?: Date;
  /** Last MFA verification timestamp */
  lastVerifiedAt?: Date;
}

/**
 * User metadata
 */
export interface UserMetadata {
  /** Account source */
  source: 'telegram' | 'email' | 'oauth' | 'api';
  /** Referral code used during signup */
  referralCode?: string;
  /** User tags */
  tags: string[];
  /** Custom metadata */
  custom?: Record<string, unknown>;
  /** User agent from last registration */
  userAgent?: string;
  /** IP address from registration */
  registrationIp?: string;
}

/**
 * User consent record
 */
export interface UserConsent {
  /** Consent type */
  type: ConsentType;
  /** Consent status */
  status: ConsentStatus;
  /** Consent given timestamp */
  grantedAt?: Date;
  /** Consent withdrawn timestamp */
  withdrawnAt?: Date;
  /** Consent expiry timestamp */
  expiresAt?: Date;
  /** Consent version */
  version: string;
  /** IP address when consent was given */
  ipAddress?: string;
  /** User agent when consent was given */
  userAgent?: string;
}

/**
 * Subscription details
 */
export interface SubscriptionDetails {
  /** Current tier */
  tier: SubscriptionTier;
  /** Subscription status */
  status: SubscriptionStatus;
  /** Subscription start timestamp */
  startedAt: Date;
  /** Current period start timestamp */
  currentPeriodStart: Date;
  /** Current period end timestamp */
  currentPeriodEnd: Date;
  /** Cancel at period end */
  cancelAtPeriodEnd: boolean;
  /** Cancellation timestamp */
  cancelledAt?: Date;
  /** Cancellation reason */
  cancellationReason?: string;
  /** Trial end timestamp */
  trialEndsAt?: Date;
  /** Payment method ID */
  paymentMethodId?: string;
  /** External subscription ID (Stripe, etc.) */
  externalId?: string;
  /** Features enabled for this subscription */
  features: string[];
  /** Usage limits */
  usageLimits: UsageLimits;
  /** Current usage */
  currentUsage: UsageCounts;
}

/**
 * Usage limits per tier
 */
export interface UsageLimits {
  /** Maximum API calls per month */
  maxApiCallsPerMonth: number;
  /** Maximum storage in bytes */
  maxStorageBytes: number;
  /** Maximum integrations */
  maxIntegrations: number;
  /** Maximum team members (for enterprise) */
  maxTeamMembers: number;
  /** Maximum data exports per month */
  maxDataExportsPerMonth: number;
  /** Maximum audit log retention days */
  auditLogRetentionDays: number;
}

/**
 * Current usage counts
 */
export interface UsageCounts {
  /** API calls this month */
  apiCallsThisMonth: number;
  /** Storage used in bytes */
  storageBytesUsed: number;
  /** Active integrations */
  activeIntegrations: number;
  /** Team members */
  teamMembers: number;
  /** Data exports this month */
  dataExportsThisMonth: number;
}

/**
 * Audit log entry
 */
export interface AuditLogEntry {
  /** Unique log ID (UUID) */
  id: string;
  /** User ID */
  userId: string;
  /** Event type */
  eventType: AuditEventType;
  /** Severity level */
  severity: AuditSeverity;
  /** Event timestamp */
  timestamp: Date;
  /** Event description */
  description: string;
  /** IP address */
  ipAddress?: string;
  /** User agent */
  userAgent?: string;
  /** Resource affected */
  resource?: string;
  /** Resource type */
  resourceType?: string;
  /** Action performed */
  action: string;
  /** Event result */
  result: 'success' | 'failure' | 'pending';
  /** Error message if failed */
  errorMessage?: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
  /** Tamper protection hash */
  hash: string;
  /** Previous entry hash (for chain integrity) */
  previousHash: string;
  /** Session ID */
  sessionId?: string;
  /** Request ID for tracing */
  requestId?: string;
}

/**
 * Data export request
 */
export interface DataExportRequest {
  /** Unique request ID (UUID) */
  id: string;
  /** User ID */
  userId: string;
  /** Export format */
  format: DataExportFormat;
  /** Export status */
  status: DataExportStatus;
  /** Request timestamp */
  requestedAt: Date;
  /** Completed timestamp */
  completedAt?: Date;
  /** Expiry timestamp */
  expiresAt?: Date;
  /** Download URL (signed) */
  downloadUrl?: string;
  /** File size in bytes */
  fileSizeBytes?: number;
  /** Error message if failed */
  errorMessage?: string;
  /** Data categories included */
  dataCategories: string[];
  /** Consent ID for this export */
  consentId?: string;
}

/**
 * Registration request payload
 */
export interface RegistrationRequest {
  /** Telegram user ID or email */
  identifier: string;
  /** User's first name */
  firstName: string;
  /** User's last name */
  lastName?: string;
  /** Username */
  username?: string;
  /** Email address */
  email?: string;
  /** Password (will be hashed) */
  password?: string;
  /** Phone number */
  phone?: string;
  /** Language code */
  languageCode?: string;
  /** Timezone */
  timezone?: string;
  /** Referral code */
  referralCode?: string;
  /** Consent records */
  consents: ConsentRequest[];
  /** Registration source */
  source: 'telegram' | 'email' | 'oauth' | 'api';
}

/**
 * Consent request
 */
export interface ConsentRequest {
  /** Consent type */
  type: ConsentType;
  /** Whether consent is granted */
  granted: boolean;
  /** Consent version accepted */
  version: string;
}

/**
 * Login request payload
 */
export interface LoginRequest {
  /** Email or username */
  identifier: string;
  /** Password */
  password: string;
  /** MFA code (if MFA is enabled) */
  mfaCode?: string;
  /** MFA method */
  mfaMethod?: MfaMethod;
  /** Remember me flag */
  rememberMe?: boolean;
}

/**
 * Login response
 */
export interface LoginResponse {
  /** Access token (JWT) */
  accessToken: string;
  /** Refresh token */
  refreshToken: string;
  /** Token type */
  tokenType: 'Bearer';
  /** Token expiry in seconds */
  expiresIn: number;
  /** User ID */
  userId: string;
  /** Whether MFA is required */
  mfaRequired: boolean;
  /** MFA methods available */
  mfaMethods?: MfaMethod[];
  /** User role */
  role: UserRole;
}

/**
 * JWT payload
 */
export interface JwtPayload {
  /** Subject (user ID) */
  sub: string;
  /** Issuer */
  iss: string;
  /** Audience */
  aud: string;
  /** Issued at timestamp */
  iat: number;
  /** Expiration timestamp */
  exp: number;
  /** JWT ID */
  jti: string;
  /** User role */
  role: UserRole;
  /** Session ID */
  sid?: string;
  /** MFA verified flag */
  mfa_verified?: boolean;
}

/**
 * Refresh token payload
 */
export interface RefreshTokenPayload extends JwtPayload {
  /** Token type */
  type: 'refresh';
}

/**
 * Access token payload
 */
export interface AccessTokenPayload extends JwtPayload {
  /** Token type */
  type: 'access';
  /** Permissions */
  permissions: string[];
}

/**
 * Token pair
 */
export interface TokenPair {
  /** Access token */
  accessToken: string;
  /** Refresh token */
  refreshToken: string;
  /** Access token expiry */
  expiresIn: number;
}

/**
 * Session data
 */
export interface UserSession {
  /** Session ID */
  id: string;
  /** User ID */
  userId: string;
  /** Session creation timestamp */
  createdAt: Date;
  /** Session expiry timestamp */
  expiresAt: Date;
  /** Last activity timestamp */
  lastActivity: Date;
  /** IP address */
  ipAddress: string;
  /** User agent */
  userAgent: string;
  /** Device information */
  deviceInfo?: Record<string, unknown>;
  /** Whether session is active */
  isActive: boolean;
  /** MFA verified */
  mfaVerified: boolean;
  /** Session metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Password reset request
 */
export interface PasswordResetRequest {
  /** Email address */
  email: string;
}

/**
 * Password reset completion
 */
export interface PasswordResetCompletion {
  /** Reset token */
  token: string;
  /** New password */
  newPassword: string;
}

/**
 * Profile update request
 */
export interface ProfileUpdateRequest {
  /** First name */
  firstName?: string;
  /** Last name */
  lastName?: string;
  /** Username */
  username?: string;
  /** Email */
  email?: string;
  /** Phone */
  phone?: string;
  /** Language code */
  languageCode?: string;
  /** Timezone */
  timezone?: string;
  /** Profile picture URL */
  profilePictureUrl?: string;
}

/**
 * Preferences update request
 */
export interface PreferencesUpdateRequest {
  /** Notification preferences */
  notifications?: Partial<NotificationPreferences>;
  /** Currency */
  currency?: string;
  /** Language */
  language?: string;
  /** Theme */
  theme?: ThemePreference;
  /** Privacy settings */
  privacy?: Partial<PrivacySettings>;
  /** Custom preferences */
  custom?: Record<string, unknown>;
}

/**
 * Integration connection request
 */
export interface IntegrationConnectionRequest {
  /** Integration type */
  type: IntegrationType;
  /** OAuth code or credentials */
  credentials: Record<string, string>;
  /** Configuration options */
  config?: Record<string, unknown>;
}

/**
 * Integration sync request
 */
export interface IntegrationSyncRequest {
  /** Integration type */
  type: IntegrationType;
  /** Force full sync */
  forceFullSync?: boolean;
}

/**
 * Subscription change request
 */
export interface SubscriptionChangeRequest {
  /** Target tier */
  targetTier: SubscriptionTier;
  /** Payment method ID */
  paymentMethodId?: string;
  /** Cancel at period end */
  cancelAtPeriodEnd?: boolean;
}

/**
 * Data export request
 */
export interface UserDataExportRequest {
  /** Export format */
  format: DataExportFormat;
  /** Data categories to include */
  dataCategories: string[];
}

/**
 * Account deletion request
 */
export interface AccountDeletionRequest {
  /** User ID */
  userId: string;
  /** Confirmation password */
  password: string;
  /** Reason for deletion */
  reason?: string;
  /** Immediate deletion flag */
  immediate: boolean;
}

/**
 * Pagination parameters
 */
export interface PaginationParams {
  /** Page number */
  page: number;
  /** Items per page */
  limit: number;
  /** Sort field */
  sortBy: string;
  /** Sort order */
  sortOrder: 'asc' | 'desc';
  /** Cursor for cursor-based pagination */
  cursor?: string;
}

/**
 * Paginated response
 */
export interface PaginatedResponse<T> {
  /** Items in current page */
  items: T[];
  /** Total count */
  total: number;
  /** Has next page */
  hasNext: boolean;
  /** Has previous page */
  hasPrev: boolean;
  /** Next cursor */
  nextCursor?: string;
  /** Previous cursor */
  prevCursor?: string;
}

/**
 * User service error types
 */
export enum UserErrorType {
  /** User not found */
  USER_NOT_FOUND = 'USER_NOT_FOUND',
  /** User already exists */
  USER_ALREADY_EXISTS = 'USER_ALREADY_EXISTS',
  /** Invalid credentials */
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  /** Email already in use */
  EMAIL_ALREADY_IN_USE = 'EMAIL_ALREADY_IN_USE',
  /** Email not verified */
  EMAIL_NOT_VERIFIED = 'EMAIL_NOT_VERIFIED',
  /** Invalid token */
  INVALID_TOKEN = 'INVALID_TOKEN',
  /** Token expired */
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  /** Account locked */
  ACCOUNT_LOCKED = 'ACCOUNT_LOCKED',
  /** Account suspended */
  ACCOUNT_SUSPENDED = 'ACCOUNT_SUSPENDED',
  /** MFA required */
  MFA_REQUIRED = 'MFA_REQUIRED',
  /** MFA verification failed */
  MFA_VERIFICATION_FAILED = 'MFA_VERIFICATION_FAILED',
  /** Insufficient permissions */
  INSUFFICIENT_PERMISSIONS = 'INSUFFICIENT_PERMISSIONS',
  /** Invalid input */
  INVALID_INPUT = 'INVALID_INPUT',
  /** Integration error */
  INTEGRATION_ERROR = 'INTEGRATION_ERROR',
  /** Subscription error */
  SUBSCRIPTION_ERROR = 'SUBSCRIPTION_ERROR',
  /** Export error */
  EXPORT_ERROR = 'EXPORT_ERROR',
  /** Rate limit exceeded */
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  /** Internal error */
  INTERNAL_ERROR = 'INTERNAL_ERROR'
}

/**
 * Custom error class for user management operations
 */
export class UserError extends Error {
  /** Error type */
  public readonly type: UserErrorType;
  /** Original error (if wrapped) */
  public readonly cause?: Error;
  /** Additional error context */
  public readonly context?: Record<string, unknown>;
  /** HTTP status code */
  public readonly statusCode: number;
  /** Retryable flag */
  public readonly retryable: boolean;

  constructor(
    message: string,
    type: UserErrorType,
    cause?: Error,
    context?: Record<string, unknown>,
    statusCode: number = 400,
    retryable: boolean = false
  ) {
    super(message);
    this.name = 'UserError';
    this.type = type;
    this.cause = cause;
    this.context = context;
    this.statusCode = statusCode;
    this.retryable = retryable;
    
    if ((Error as any).captureStackTrace) {
      (Error as any).captureStackTrace(this, UserError);
    }
  }
}
