/**
 * Casper Plaid Integration - Configuration
 * 
 * Configuration management for Plaid API integration including
 * environment variable handling, validation, and default settings.
 * 
 * @module @casper/integrations/plaid/config
 */

import { 
  PlaidIntegrationConfig, 
  PlaidEnvironment, 
  PlaidProduct, 
  PlaidRateLimiterConfig,
  DEFAULT_PLAID_RATE_LIMITER_CONFIG 
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for Plaid configuration
 */
export const PlaidEnvVars = {
  /** Plaid Client ID */
  CLIENT_ID: 'PLAID_CLIENT_ID',
  /** Plaid Secret */
  SECRET: 'PLAID_SECRET',
  /** Plaid Environment (sandbox, development, production) */
  ENVIRONMENT: 'PLAID_ENVIRONMENT',
  /** Plaid Webhook Secret for signature verification */
  WEBHOOK_SECRET: 'PLAID_WEBHOOK_SECRET',
  /** Webhook base URL */
  WEBHOOK_BASE_URL: 'PLAID_WEBHOOK_BASE_URL',
  /** KMS Key ID for data encryption */
  ENCRYPTION_KEY_ID: 'PLAID_ENCRYPTION_KEY_ID',
  /** Firestore collection name for tokens */
  TOKEN_COLLECTION_NAME: 'PLAID_TOKEN_COLLECTION',
  /** Default country codes */
  DEFAULT_COUNTRY_CODES: 'PLAID_DEFAULT_COUNTRY_CODES',
  /** Default language */
  DEFAULT_LANGUAGE: 'PLAID_DEFAULT_LANGUAGE',
  /** Client name for Link */
  CLIENT_NAME: 'PLAID_CLIENT_NAME',
  /** Transaction sync batch size */
  TRANSACTION_SYNC_BATCH_SIZE: 'PLAID_TRANSACTION_SYNC_BATCH_SIZE',
  /** Token refresh threshold seconds */
  TOKEN_REFRESH_THRESHOLD_SECONDS: 'PLAID_TOKEN_REFRESH_THRESHOLD_SECONDS',
  /** Maximum retry attempts */
  MAX_RETRIES: 'PLAID_MAX_RETRIES',
  /** Base retry delay ms */
  RETRY_BASE_DELAY_MS: 'PLAID_RETRY_BASE_DELAY_MS',
  /** Maximum retry delay ms */
  RETRY_MAX_DELAY_MS: 'PLAID_RETRY_MAX_DELAY_MS',
  /** Log level */
  LOG_LEVEL: 'PLAID_INTEGRATION_LOG_LEVEL'
} as const;

/**
 * Default configuration values
 */
const DEFAULT_CONFIG = {
  environment: PlaidEnvironment.SANDBOX,
  defaultProducts: [PlaidProduct.TRANSACTIONS, PlaidProduct.AUTH, PlaidProduct.BALANCE],
  defaultCountryCodes: ['US'],
  defaultLanguage: 'en',
  clientName: 'Casper',
  tokenRefreshThresholdSeconds: 300, // 5 minutes before expiry
  transactionSyncBatchSize: 100,
  maxRetries: 5,
  retryBaseDelayMs: 1000,
  retryMaxDelayMs: 60000,
  tokenCollectionName: 'plaid_tokens',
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
 * Parse Plaid environment from string
 */
function parsePlaidEnvironment(value: string): PlaidEnvironment {
  switch (value.toLowerCase()) {
    case 'sandbox':
      return PlaidEnvironment.SANDBOX;
    case 'development':
    case 'dev':
      return PlaidEnvironment.DEVELOPMENT;
    case 'production':
    case 'prod':
      return PlaidEnvironment.PRODUCTION;
    default:
      return PlaidEnvironment.SANDBOX;
  }
}

/**
 * Build Plaid integration configuration from environment variables
 */
export function buildPlaidConfig(): PlaidIntegrationConfig {
  const clientId = getEnvVar(PlaidEnvVars.CLIENT_ID);
  const secret = getEnvVar(PlaidEnvVars.SECRET);

  if (!clientId || !secret) {
    throw new Error(
      'Missing required Plaid API configuration. ' +
      `Please set ${PlaidEnvVars.CLIENT_ID} and ${PlaidEnvVars.SECRET}`
    );
  }

  const environment = parsePlaidEnvironment(
    getEnvVar(PlaidEnvVars.ENVIRONMENT, DEFAULT_CONFIG.environment) || DEFAULT_CONFIG.environment
  );

  const countryCodesStr = getEnvVar(PlaidEnvVars.DEFAULT_COUNTRY_CODES);
  const defaultCountryCodes = countryCodesStr 
    ? countryCodesStr.split(',').map(c => c.trim())
    : DEFAULT_CONFIG.defaultCountryCodes;

  return {
    clientId,
    encryptedSecret: secret, // Will be decrypted by the client
    environment,
    defaultProducts: DEFAULT_CONFIG.defaultProducts,
    defaultCountryCodes,
    defaultLanguage: getEnvVar(PlaidEnvVars.DEFAULT_LANGUAGE, DEFAULT_CONFIG.defaultLanguage)!,
    clientName: getEnvVar(PlaidEnvVars.CLIENT_NAME, DEFAULT_CONFIG.clientName)!,
    webhookBaseUrl: getEnvVar(PlaidEnvVars.WEBHOOK_BASE_URL),
    webhookSecret: getEnvVar(PlaidEnvVars.WEBHOOK_SECRET),
    webhookPath: '/webhooks/plaid',
    tokenRefreshThresholdSeconds: getEnvNumber(
      PlaidEnvVars.TOKEN_REFRESH_THRESHOLD_SECONDS, 
      DEFAULT_CONFIG.tokenRefreshThresholdSeconds
    ),
    transactionSyncBatchSize: getEnvNumber(
      PlaidEnvVars.TRANSACTION_SYNC_BATCH_SIZE, 
      DEFAULT_CONFIG.transactionSyncBatchSize
    ),
    maxRetries: getEnvNumber(PlaidEnvVars.MAX_RETRIES, DEFAULT_CONFIG.maxRetries),
    retryBaseDelayMs: getEnvNumber(PlaidEnvVars.RETRY_BASE_DELAY_MS, DEFAULT_CONFIG.retryBaseDelayMs),
    retryMaxDelayMs: getEnvNumber(PlaidEnvVars.RETRY_MAX_DELAY_MS, DEFAULT_CONFIG.retryMaxDelayMs)
  };
}

/**
 * Validate Plaid integration configuration
 */
export function validatePlaidConfig(config: PlaidIntegrationConfig): void {
  const errors: string[] = [];

  if (!config.clientId) {
    errors.push('clientId is required');
  }

  if (!config.encryptedSecret) {
    errors.push('encryptedSecret is required');
  }

  if (!config.environment) {
    errors.push('environment is required');
  }

  if (!config.defaultProducts || config.defaultProducts.length === 0) {
    errors.push('defaultProducts must contain at least one product');
  }

  if (!config.defaultCountryCodes || config.defaultCountryCodes.length === 0) {
    errors.push('defaultCountryCodes must contain at least one country code');
  }

  if (!config.defaultLanguage) {
    errors.push('defaultLanguage is required');
  }

  if (!config.clientName) {
    errors.push('clientName is required');
  }

  if (config.webhookBaseUrl && !config.webhookBaseUrl.startsWith('https://')) {
    errors.push('webhookBaseUrl must use HTTPS');
  }

  if (config.tokenRefreshThresholdSeconds < 60) {
    errors.push('tokenRefreshThresholdSeconds must be at least 60');
  }

  if (config.transactionSyncBatchSize < 1 || config.transactionSyncBatchSize > 500) {
    errors.push('transactionSyncBatchSize must be between 1 and 500');
  }

  if (config.maxRetries < 0) {
    errors.push('maxRetries must be non-negative');
  }

  if (config.retryBaseDelayMs < 100) {
    errors.push('retryBaseDelayMs must be at least 100');
  }

  if (config.retryMaxDelayMs < config.retryBaseDelayMs) {
    errors.push('retryMaxDelayMs must be greater than or equal to retryBaseDelayMs');
  }

  if (errors.length > 0) {
    throw new Error(`Invalid Plaid integration configuration: ${errors.join(', ')}`);
  }
}

/**
 * Get Plaid API base URL for environment
 */
export function getPlaidBaseUrl(environment: PlaidEnvironment): string {
  switch (environment) {
    case PlaidEnvironment.SANDBOX:
      return 'https://sandbox.plaid.com';
    case PlaidEnvironment.DEVELOPMENT:
      return 'https://development.plaid.com';
    case PlaidEnvironment.PRODUCTION:
      return 'https://production.plaid.com';
    default:
      return 'https://sandbox.plaid.com';
  }
}

/**
 * Get Plaid Link URL for environment
 */
export function getPlaidLinkUrl(environment: PlaidEnvironment): string {
  switch (environment) {
    case PlaidEnvironment.SANDBOX:
      return 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
    case PlaidEnvironment.DEVELOPMENT:
      return 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
    case PlaidEnvironment.PRODUCTION:
      return 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
    default:
      return 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
  }
}

/**
 * Get full webhook URL
 */
export function getWebhookUrl(config: PlaidIntegrationConfig): string | null {
  if (!config.webhookBaseUrl || !config.webhookPath) {
    return null;
  }
  return `${config.webhookBaseUrl}${config.webhookPath}`;
}

/**
 * Get rate limiter configuration
 */
export function getRateLimiterConfig(): PlaidRateLimiterConfig {
  return DEFAULT_PLAID_RATE_LIMITER_CONFIG;
}

/**
 * Configuration singleton
 */
let _config: PlaidIntegrationConfig | null = null;

/**
 * Get the Plaid integration configuration (singleton)
 */
export function getPlaidConfig(): PlaidIntegrationConfig {
  if (!_config) {
    _config = buildPlaidConfig();
    validatePlaidConfig(_config);
  }
  return _config;
}

/**
 * Reset configuration (useful for testing)
 */
export function resetPlaidConfig(): void {
  _config = null;
}

/**
 * Set configuration manually (useful for testing)
 */
export function setPlaidConfig(config: PlaidIntegrationConfig): void {
  validatePlaidConfig(config);
  _config = config;
}
