/**
 * Casper Google Integration - Configuration
 * 
 * Configuration management for Google OAuth 2.0 integration including
 * environment variable handling, validation, and default settings.
 * 
 * @module @casper/integrations/google/config
 */

import { GoogleIntegrationConfig, GoogleScope, AuthStep, GoogleServiceType, DEFAULT_RATE_LIMITER_CONFIGS } from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for Google OAuth configuration
 */
export const GoogleEnvVars = {
  /** OAuth Client ID */
  CLIENT_ID: 'GOOGLE_OAUTH_CLIENT_ID',
  /** OAuth Client Secret */
  CLIENT_SECRET: 'GOOGLE_OAUTH_CLIENT_SECRET',
  /** OAuth Redirect URI */
  REDIRECT_URI: 'GOOGLE_OAUTH_REDIRECT_URI',
  /** KMS Key ID for token encryption */
  TOKEN_ENCRYPTION_KEY_ID: 'GOOGLE_TOKEN_ENCRYPTION_KEY_ID',
  /** Firestore collection name for tokens */
  TOKEN_COLLECTION_NAME: 'GOOGLE_TOKEN_COLLECTION',
  /** State token expiry seconds */
  STATE_EXPIRY_SECONDS: 'GOOGLE_STATE_EXPIRY_SECONDS',
  /** Token refresh threshold seconds */
  TOKEN_REFRESH_THRESHOLD_SECONDS: 'GOOGLE_TOKEN_REFRESH_THRESHOLD_SECONDS',
  /** Enable incremental auth */
  ENABLE_INCREMENTAL_AUTH: 'GOOGLE_ENABLE_INCREMENTAL_AUTH',
  /** Enable PKCE */
  ENABLE_PKCE: 'GOOGLE_ENABLE_PKCE',
  /** Log level */
  LOG_LEVEL: 'GOOGLE_INTEGRATION_LOG_LEVEL'
} as const;

/**
 * Default authorization steps for incremental authorization
 */
export const DEFAULT_AUTH_STEPS: AuthStep[] = [
  {
    id: 'basic_profile',
    name: 'Basic Profile Access',
    description: 'Access your basic Google profile information (name, email)',
    scopes: [GoogleScope.OPENID, GoogleScope.USERINFO_EMAIL, GoogleScope.USERINFO_PROFILE],
    required: true,
    icon: 'person'
  },
  {
    id: 'gmail_read',
    name: 'Email Reading',
    description: 'Read your Gmail emails to provide email analysis and insights',
    scopes: [GoogleScope.GMAIL_READONLY],
    required: false,
    icon: 'mail',
    dependsOn: ['basic_profile']
  },
  {
    id: 'gmail_modify',
    name: 'Email Management',
    description: 'Manage your Gmail labels and organize emails',
    scopes: [GoogleScope.GMAIL_MODIFY, GoogleScope.GMAIL_LABELS],
    required: false,
    icon: 'label',
    dependsOn: ['gmail_read']
  },
  {
    id: 'gmail_send',
    name: 'Send Emails',
    description: 'Send emails on your behalf through Gmail',
    scopes: [GoogleScope.GMAIL_SEND],
    required: false,
    icon: 'send',
    dependsOn: ['gmail_read']
  },
  {
    id: 'calendar_read',
    name: 'Calendar Reading',
    description: 'View your Google Calendar events and schedule',
    scopes: [GoogleScope.CALENDAR_READONLY, GoogleScope.CALENDAR_EVENTS_READONLY],
    required: false,
    icon: 'calendar_today',
    dependsOn: ['basic_profile']
  },
  {
    id: 'calendar_manage',
    name: 'Calendar Management',
    description: 'Create and manage Google Calendar events',
    scopes: [GoogleScope.CALENDAR_EVENTS],
    required: false,
    icon: 'event',
    dependsOn: ['calendar_read']
  }
];

/**
 * Default configuration values
 */
const DEFAULT_CONFIG = {
  stateExpirySeconds: 300, // 5 minutes
  tokenRefreshThresholdSeconds: 300, // 5 minutes before expiry
  enablePkce: true,
  enableIncrementalAuth: true,
  tokenCollectionName: 'google_oauth_tokens',
  logLevel: 'info'
};

/**
 * Get environment variable with fallback
 */
function getEnvVar(name: string, fallback?: string): string | undefined {
  return process.env[name] || fallback;
}

/**
 * Get numeric environment variable
 */
function getEnvNumber(name: string, fallback: number): number {
  const value = process.env[name];
  if (value === undefined) return fallback;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? fallback : parsed;
}

/**
 * Get boolean environment variable
 */
function getEnvBool(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true' || value === '1';
}

/**
 * Build Google integration configuration from environment variables
 */
export function buildGoogleConfig(): GoogleIntegrationConfig {
  const clientId = getEnvVar(GoogleEnvVars.CLIENT_ID);
  const clientSecret = getEnvVar(GoogleEnvVars.CLIENT_SECRET);
  const redirectUri = getEnvVar(GoogleEnvVars.REDIRECT_URI);

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      'Missing required Google OAuth configuration. ' +
      `Please set ${GoogleEnvVars.CLIENT_ID}, ${GoogleEnvVars.CLIENT_SECRET}, and ${GoogleEnvVars.REDIRECT_URI}`
    );
  }

  return {
    clientId,
    encryptedClientSecret: clientSecret, // Will be encrypted by token manager
    redirectUri,
    defaultScopes: [GoogleScope.OPENID, GoogleScope.USERINFO_EMAIL],
    enablePkce: getEnvBool(GoogleEnvVars.ENABLE_PKCE, DEFAULT_CONFIG.enablePkce),
    stateExpirySeconds: getEnvNumber(GoogleEnvVars.STATE_EXPIRY_SECONDS, DEFAULT_CONFIG.stateExpirySeconds),
    tokenRefreshThresholdSeconds: getEnvNumber(GoogleEnvVars.TOKEN_REFRESH_THRESHOLD_SECONDS, DEFAULT_CONFIG.tokenRefreshThresholdSeconds),
    enableIncrementalAuth: getEnvBool(GoogleEnvVars.ENABLE_INCREMENTAL_AUTH, DEFAULT_CONFIG.enableIncrementalAuth),
    authSteps: DEFAULT_AUTH_STEPS
  };
}

/**
 * Validate Google integration configuration
 */
export function validateGoogleConfig(config: GoogleIntegrationConfig): void {
  const errors: string[] = [];

  if (!config.clientId) {
    errors.push('clientId is required');
  }

  if (!config.encryptedClientSecret) {
    errors.push('encryptedClientSecret is required');
  }

  if (!config.redirectUri) {
    errors.push('redirectUri is required');
  }

  if (!config.redirectUri.startsWith('https://') && !config.redirectUri.startsWith('http://localhost')) {
    errors.push('redirectUri must use HTTPS or be a localhost URL');
  }

  if (config.stateExpirySeconds < 60) {
    errors.push('stateExpirySeconds must be at least 60');
  }

  if (config.tokenRefreshThresholdSeconds < 60) {
    errors.push('tokenRefreshThresholdSeconds must be at least 60');
  }

  if (config.defaultScopes.length === 0) {
    errors.push('defaultScopes must contain at least one scope');
  }

  if (errors.length > 0) {
    throw new Error(`Invalid Google integration configuration: ${errors.join(', ')}`);
  }
}

/**
 * Get rate limiter configuration for a service
 */
export function getRateLimiterConfig(serviceType: GoogleServiceType) {
  return DEFAULT_RATE_LIMITER_CONFIGS[serviceType];
}

/**
 * Get authorization step by ID
 */
export function getAuthStepById(steps: AuthStep[], id: string): AuthStep | undefined {
  return steps.find(step => step.id === id);
}

/**
 * Get dependent steps for a given step
 */
export function getDependentSteps(steps: AuthStep[], stepId: string): AuthStep[] {
  return steps.filter(step => step.dependsOn?.includes(stepId));
}

/**
 * Check if all dependencies for a step are completed
 */
export function areDependenciesMet(step: AuthStep, completedSteps: string[]): boolean {
  if (!step.dependsOn || step.dependsOn.length === 0) return true;
  return step.dependsOn!.every((dep: string) => completedSteps.includes(dep));
}

/**
 * Get next available authorization step
 */
export function getNextAuthStep(steps: AuthStep[], completedSteps: string[], deniedSteps: string[]): AuthStep | undefined {
  for (const step of steps) {
    if (completedSteps.includes(step.id)) continue;
    if (deniedSteps.includes(step.id)) continue;
    if (areDependenciesMet(step, completedSteps)) {
      return step;
    }
  }
  return undefined;
}

/**
 * Configuration singleton
 */
let _config: GoogleIntegrationConfig | null = null;

/**
 * Get the Google integration configuration (singleton)
 */
export function getGoogleConfig(): GoogleIntegrationConfig {
  if (!_config) {
    _config = buildGoogleConfig();
    validateGoogleConfig(_config);
  }
  return _config;
}

/**
 * Reset configuration (useful for testing)
 */
export function resetGoogleConfig(): void {
  _config = null;
}

/**
 * Set configuration manually (useful for testing)
 */
export function setGoogleConfig(config: GoogleIntegrationConfig): void {
  validateGoogleConfig(config);
  _config = config;
}
