/**
 * Casper User Management System - Configuration
 * 
 * Configuration for the user management system including JWT settings,
 * rate limiting, session management, and GDPR compliance.
 * 
 * @module @casper/users/config
 */

import { UserRateLimitConfig } from './types';

/**
 * JWT configuration
 */
export interface JwtConfig {
  /** JWT secret key (stored in Secret Manager) */
  secretName: string;
  /** Access token expiry in seconds */
  accessTokenExpiry: number;
  /** Refresh token expiry in seconds */
  refreshTokenExpiry: number;
  /** JWT issuer */
  issuer: string;
  /** JWT audience */
  audience: string;
  /** JWT algorithm */
  algorithm: 'HS256' | 'HS384' | 'HS512' | 'RS256' | 'RS384' | 'RS512';
}

/**
 * Session configuration
 */
export interface SessionConfig {
  /** Session timeout in milliseconds */
  timeoutMs: number;
  /** Maximum session data size in bytes */
  maxDataSize: number;
  /** Cleanup interval in milliseconds */
  cleanupIntervalMs: number;
  /** Maximum concurrent sessions per user */
  maxSessionsPerUser: number;
  /** Enable sliding session (extend on activity) */
  slidingSession: boolean;
  /** Sliding window threshold in milliseconds */
  slidingWindowMs: number;
}

/**
 * Password policy configuration
 */
export interface PasswordPolicy {
  /** Minimum password length */
  minLength: number;
  /** Maximum password length */
  maxLength: number;
  /** Require uppercase letters */
  requireUppercase: boolean;
  /** Require lowercase letters */
  requireLowercase: boolean;
  /** Require numbers */
  requireNumbers: boolean;
  /** Require special characters */
  requireSpecialChars: boolean;
  /** Maximum failed login attempts before lockout */
  maxFailedAttempts: number;
  /** Account lockout duration in milliseconds */
  lockoutDurationMs: number;
  /** Password history count (prevent reuse) */
  historyCount: number;
  /** Password expiry in days (0 = never) */
  expiryDays: number;
}

/**
 * Email verification configuration
 */
export interface EmailVerificationConfig {
  /** Token expiry in seconds */
  tokenExpirySeconds: number;
  /** Maximum verification attempts */
  maxAttempts: number;
  /** Resend cooldown in seconds */
  resendCooldownSeconds: number;
}

/**
 * Password reset configuration
 */
export interface PasswordResetConfig {
  /** Token expiry in seconds */
  tokenExpirySeconds: number;
  /** Maximum reset attempts */
  maxAttempts: number;
  /** Resend cooldown in seconds */
  resendCooldownSeconds: number;
}

/**
 * MFA configuration
 */
export interface MfaConfig {
  /** Enable MFA support */
  enabled: boolean;
  /** TOTP configuration */
  totp: TotpConfig;
  /** SMS configuration */
  sms: SmsMfaConfig;
  /** Backup codes configuration */
  backupCodes: BackupCodesConfig;
  /** Grace period for MFA setup (days) */
  setupGracePeriodDays: number;
}

/**
 * TOTP configuration
 */
export interface TotpConfig {
  /** Token length */
  digits: 6 | 8;
  /** Token period in seconds */
  period: number;
  /** Algorithm */
  algorithm: 'sha1' | 'sha256' | 'sha512';
  /** Window for token validation (before/after) */
  window: number;
}

/**
 * SMS MFA configuration
 */
export interface SmsMfaConfig {
  /** Enable SMS MFA */
  enabled: boolean;
  /** SMS provider */
  provider: 'twilio' | 'sns' | 'custom';
  /** Template ID for verification message */
  templateId?: string;
  /** Code length */
  codeLength: number;
  /** Code expiry in seconds */
  codeExpirySeconds: number;
  /** Maximum attempts */
  maxAttempts: number;
  /** Resend cooldown in seconds */
  resendCooldownSeconds: number;
}

/**
 * Backup codes configuration
 */
export interface BackupCodesConfig {
  /** Number of backup codes to generate */
  codeCount: number;
  /** Code length */
  codeLength: number;
  /** Code character set */
  charset: string;
}

/**
 * GDPR compliance configuration
 */
export interface GdprConfig {
  /** Enable GDPR compliance */
  enabled: boolean;
  /** Data retention period in days */
  dataRetentionDays: number;
  /** Deletion grace period in days */
  deletionGracePeriodDays: number;
  /** Export timeout in seconds */
  exportTimeoutSeconds: number;
  /** Export download URL expiry in hours */
  exportUrlExpiryHours: number;
  /** Consent version */
  consentVersion: string;
}

/**
 * Audit logging configuration
 */
export interface AuditLogConfig {
  /** Enable audit logging */
  enabled: boolean;
  /** Collection name */
  collectionName: string;
  /** Enable tamper protection */
  tamperProtection: boolean;
  /** Log retention period in days */
  retentionDays: number;
  /** Batch size for log writes */
  batchSize: number;
  /** Flush interval in milliseconds */
  flushIntervalMs: number;
}

/**
 * Subscription tier configuration
 */
export interface SubscriptionTierConfig {
  /** Free tier limits */
  free: TierLimits;
  /** Premium tier limits */
  premium: TierLimits;
  /** Enterprise tier limits */
  enterprise: TierLimits;
}

/**
 * Tier limits definition
 */
export interface TierLimits {
  /** Maximum API calls per month */
  maxApiCallsPerMonth: number;
  /** Maximum storage in bytes */
  maxStorageBytes: number;
  /** Maximum integrations */
  maxIntegrations: number;
  /** Maximum team members */
  maxTeamMembers: number;
  /** Maximum data exports per month */
  maxDataExportsPerMonth: number;
  /** Audit log retention days */
  auditLogRetentionDays: number;
  /** Features enabled */
  features: string[];
  /** Price in cents (USD) */
  priceCents: number;
  /** Trial period in days */
  trialDays: number;
}

/**
 * Integration retry configuration
 */
export interface IntegrationRetryConfig {
  /** Maximum retry attempts */
  maxRetries: number;
  /** Initial retry delay in milliseconds */
  initialDelayMs: number;
  /** Maximum retry delay in milliseconds */
  maxDelayMs: number;
  /** Backoff multiplier */
  backoffMultiplier: number;
  /** Sync timeout in milliseconds */
  syncTimeoutMs: number;
}

/**
 * Complete user management system configuration
 */
export interface UserManagementConfig {
  /** JWT configuration */
  jwt: JwtConfig;
  /** Session configuration */
  session: SessionConfig;
  /** Password policy */
  passwordPolicy: PasswordPolicy;
  /** Email verification configuration */
  emailVerification: EmailVerificationConfig;
  /** Password reset configuration */
  passwordReset: PasswordResetConfig;
  /** MFA configuration */
  mfa: MfaConfig;
  /** GDPR compliance configuration */
  gdpr: GdprConfig;
  /** Audit logging configuration */
  auditLog: AuditLogConfig;
  /** Subscription tier configuration */
  subscriptionTiers: SubscriptionTierConfig;
  /** Integration retry configuration */
  integrationRetry: IntegrationRetryConfig;
  /** Rate limiting configuration */
  rateLimiting: UserRateLimitConfig;
  /** Environment name */
  environment: string;
  /** Enable debug logging */
  debugLogging: boolean;
  /** Firestore collection prefix */
  collectionPrefix: string;
}

/**
 * Default rate limiting configuration
 */
const defaultRateLimits: UserRateLimitConfig = {
  default: {
    maxRequests: 100,
    windowMs: 15 * 60 * 1000, // 15 minutes
    message: 'Too many requests, please try again later.',
    statusCode: 429
  },
  admin: {
    maxRequests: 1000,
    windowMs: 15 * 60 * 1000,
    message: 'Too many requests, please try again later.',
    statusCode: 429
  },
  webhook: {
    maxRequests: 500,
    windowMs: 60 * 1000, // 1 minute
    message: 'Too many webhook requests',
    statusCode: 429
  }
};

/**
 * Default subscription tier limits
 */
const defaultTierLimits: SubscriptionTierConfig = {
  free: {
    maxApiCallsPerMonth: 1000,
    maxStorageBytes: 100 * 1024 * 1024, // 100 MB
    maxIntegrations: 2,
    maxTeamMembers: 1,
    maxDataExportsPerMonth: 2,
    auditLogRetentionDays: 7,
    features: ['basic_bot', 'basic_analytics'],
    priceCents: 0,
    trialDays: 0
  },
  premium: {
    maxApiCallsPerMonth: 50000,
    maxStorageBytes: 5 * 1024 * 1024 * 1024, // 5 GB
    maxIntegrations: 10,
    maxTeamMembers: 5,
    maxDataExportsPerMonth: 10,
    auditLogRetentionDays: 90,
    features: ['basic_bot', 'advanced_analytics', 'priority_support', 'custom_integrations'],
    priceCents: 999, // $9.99
    trialDays: 14
  },
  enterprise: {
    maxApiCallsPerMonth: -1, // unlimited
    maxStorageBytes: -1, // unlimited
    maxIntegrations: -1, // unlimited
    maxTeamMembers: -1, // unlimited
    maxDataExportsPerMonth: -1, // unlimited
    auditLogRetentionDays: 365,
    features: ['basic_bot', 'advanced_analytics', 'priority_support', 'custom_integrations', 'sso', 'dedicated_support', 'sla'],
    priceCents: 9999, // $99.99
    trialDays: 30
  }
};

/**
 * Build user management configuration from environment variables
 */
export function buildUserManagementConfig(): UserManagementConfig {
  const environment = process.env.NODE_ENV || 'development';
  
  return {
    jwt: {
      secretName: process.env.JWT_SECRET_NAME || 'casper-jwt-secret',
      accessTokenExpiry: parseInt(process.env.JWT_ACCESS_TOKEN_EXPIRY || '3600', 10), // 1 hour
      refreshTokenExpiry: parseInt(process.env.JWT_REFRESH_TOKEN_EXPIRY || '604800', 10), // 7 days
      issuer: process.env.JWT_ISSUER || 'casper-user-management',
      audience: process.env.JWT_AUDIENCE || 'casper-api',
      algorithm: (process.env.JWT_ALGORITHM || 'HS256') as JwtConfig['algorithm']
    },
    session: {
      timeoutMs: parseInt(process.env.SESSION_TIMEOUT_MS || '86400000', 10), // 24 hours
      maxDataSize: parseInt(process.env.SESSION_MAX_DATA_SIZE || '1048576', 10), // 1 MB
      cleanupIntervalMs: parseInt(process.env.SESSION_CLEANUP_INTERVAL_MS || '3600000', 10), // 1 hour
      maxSessionsPerUser: parseInt(process.env.MAX_SESSIONS_PER_USER || '5', 10),
      slidingSession: process.env.SESSION_SLIDING === 'true' || true,
      slidingWindowMs: parseInt(process.env.SESSION_SLIDING_WINDOW_MS || '3600000', 10) // 1 hour
    },
    passwordPolicy: {
      minLength: parseInt(process.env.PASSWORD_MIN_LENGTH || '12', 10),
      maxLength: parseInt(process.env.PASSWORD_MAX_LENGTH || '128', 10),
      requireUppercase: process.env.PASSWORD_REQUIRE_UPPERCASE !== 'false',
      requireLowercase: process.env.PASSWORD_REQUIRE_LOWERCASE !== 'false',
      requireNumbers: process.env.PASSWORD_REQUIRE_NUMBERS !== 'false',
      requireSpecialChars: process.env.PASSWORD_REQUIRE_SPECIAL_CHARS !== 'false',
      maxFailedAttempts: parseInt(process.env.PASSWORD_MAX_FAILED_ATTEMPTS || '5', 10),
      lockoutDurationMs: parseInt(process.env.PASSWORD_LOCKOUT_DURATION_MS || '900000', 10), // 15 minutes
      historyCount: parseInt(process.env.PASSWORD_HISTORY_COUNT || '5', 10),
      expiryDays: parseInt(process.env.PASSWORD_EXPIRY_DAYS || '0', 10) // 0 = never
    },
    emailVerification: {
      tokenExpirySeconds: parseInt(process.env.EMAIL_VERIFICATION_TOKEN_EXPIRY || '86400', 10), // 24 hours
      maxAttempts: parseInt(process.env.EMAIL_VERIFICATION_MAX_ATTEMPTS || '5', 10),
      resendCooldownSeconds: parseInt(process.env.EMAIL_VERIFICATION_RESEND_COOLDOWN || '60', 10) // 1 minute
    },
    passwordReset: {
      tokenExpirySeconds: parseInt(process.env.PASSWORD_RESET_TOKEN_EXPIRY || '3600', 10), // 1 hour
      maxAttempts: parseInt(process.env.PASSWORD_RESET_MAX_ATTEMPTS || '3', 10),
      resendCooldownSeconds: parseInt(process.env.PASSWORD_RESET_RESEND_COOLDOWN || '60', 10) // 1 minute
    },
    mfa: {
      enabled: process.env.MFA_ENABLED === 'true' || true,
      totp: {
        digits: 6,
        period: 30,
        algorithm: 'sha256',
        window: 1
      },
      sms: {
        enabled: process.env.MFA_SMS_ENABLED === 'true' || false,
        provider: (process.env.MFA_SMS_PROVIDER || 'sns') as SmsMfaConfig['provider'],
        codeLength: 6,
        codeExpirySeconds: 300,
        maxAttempts: 5,
        resendCooldownSeconds: 60
      },
      backupCodes: {
        codeCount: 10,
        codeLength: 8,
        charset: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
      },
      setupGracePeriodDays: parseInt(process.env.MFA_SETUP_GRACE_PERIOD_DAYS || '7', 10)
    },
    gdpr: {
      enabled: process.env.GDPR_ENABLED === 'true' || true,
      dataRetentionDays: parseInt(process.env.GDPR_DATA_RETENTION_DAYS || '2555', 10), // 7 years
      deletionGracePeriodDays: parseInt(process.env.GDPR_DELETION_GRACE_PERIOD_DAYS || '30', 10),
      exportTimeoutSeconds: parseInt(process.env.GDPR_EXPORT_TIMEOUT_SECONDS || '300', 10), // 5 minutes
      exportUrlExpiryHours: parseInt(process.env.GDPR_EXPORT_URL_EXPIRY_HOURS || '24', 10),
      consentVersion: process.env.GDPR_CONSENT_VERSION || '2.0'
    },
    auditLog: {
      enabled: process.env.AUDIT_LOG_ENABLED === 'true' || true,
      collectionName: process.env.AUDIT_LOG_COLLECTION || 'audit_logs',
      tamperProtection: process.env.AUDIT_LOG_TAMPER_PROTECTION !== 'false',
      retentionDays: parseInt(process.env.AUDIT_LOG_RETENTION_DAYS || '365', 10),
      batchSize: parseInt(process.env.AUDIT_LOG_BATCH_SIZE || '10', 10),
      flushIntervalMs: parseInt(process.env.AUDIT_LOG_FLUSH_INTERVAL_MS || '5000', 10) // 5 seconds
    },
    subscriptionTiers: defaultTierLimits,
    integrationRetry: {
      maxRetries: parseInt(process.env.INTEGRATION_MAX_RETRIES || '3', 10),
      initialDelayMs: parseInt(process.env.INTEGRATION_INITIAL_DELAY_MS || '1000', 10),
      maxDelayMs: parseInt(process.env.INTEGRATION_MAX_DELAY_MS || '30000', 10),
      backoffMultiplier: parseFloat(process.env.INTEGRATION_BACKOFF_MULTIPLIER || '2'),
      syncTimeoutMs: parseInt(process.env.INTEGRATION_SYNC_TIMEOUT_MS || '60000', 10)
    },
    rateLimiting: defaultRateLimits,
    environment,
    debugLogging: process.env.USER_MGMT_DEBUG_LOGGING === 'true' || environment === 'development',
    collectionPrefix: process.env.USER_MGMT_COLLECTION_PREFIX || ''
  };
}

/**
 * Global configuration instance
 */
let configInstance: UserManagementConfig | null = null;

/**
 * Get the user management configuration
 */
export function getUserManagementConfig(): UserManagementConfig {
  if (!configInstance) {
    configInstance = buildUserManagementConfig();
  }
  return configInstance;
}

/**
 * Reset configuration (useful for testing)
 */
export function resetConfig(): void {
  configInstance = null;
}

export default {
  buildUserManagementConfig,
  getUserManagementConfig,
  resetConfig
};
