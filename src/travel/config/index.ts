/**
 * Casper Travel & Immigration Intelligence System - Configuration
 * 
 * Configuration settings for the travel and immigration intelligence system.
 * 
 * @module @casper/travel/config
 */

import { TravelAPIConfig, RateLimitConfig, RetryConfig } from '../types';

/**
 * Default rate limiting configuration
 */
const defaultRateLimitConfig: RateLimitConfig = {
  requestsPerMinute: 30,
  requestsPerHour: 500,
  requestsPerDay: 5000,
  backoffMultiplier: 2,
  maxBackoffMs: 30000,
  initialDelayMs: 1000
};

/**
 * Default retry configuration
 */
const defaultRetryConfig: RetryConfig = {
  maxRetries: 3,
  initialDelayMs: 1000,
  maxDelayMs: 10000,
  retryableStatusCodes: [429, 500, 502, 503, 504]
};

/**
 * Default API configuration
 */
const defaultAPIConfig: TravelAPIConfig = {
  governmentAPIs: {
    // US State Department
    'US': 'https://travel.state.gov',
    // UK Foreign Office
    'UK': 'https://www.gov.uk/foreign-travel-advice',
    // Canadian Government
    'CA': 'https://travel.gc.ca',
    // Australian Government
    'AU': 'https://www.smartraveller.gov.au',
    // EU Immigration Portal
    'EU': 'https://ec.europa.eu/immigration'
  },
  rateLimiting: defaultRateLimitConfig,
  retryConfig: defaultRetryConfig
};

/**
 * Build travel API configuration from environment variables
 */
export function buildTravelConfig(): TravelAPIConfig {
  return {
    numbeoApiKey: process.env.NUMBEO_API_KEY,
    expatistanApiKey: process.env.EXPATISTAN_API_KEY,
    exchangeRateApiKey: process.env.EXCHANGE_RATE_API_KEY,
    iataApiKey: process.env.IATA_API_KEY,
    governmentAPIs: {
      ...defaultAPIConfig.governmentAPIs,
      ...(process.env.CUSTOM_GOVERNMENT_APIS ? JSON.parse(process.env.CUSTOM_GOVERNMENT_APIS) : {})
    },
    rateLimiting: {
      ...defaultRateLimitConfig,
      requestsPerMinute: parseInt(process.env.TRAVEL_API_RPM || '30', 10),
      requestsPerHour: parseInt(process.env.TRAVEL_API_RPH || '500', 10),
      requestsPerDay: parseInt(process.env.TRAVEL_API_RPD || '5000', 10)
    },
    retryConfig: {
      ...defaultRetryConfig,
      maxRetries: parseInt(process.env.TRAVEL_API_MAX_RETRIES || '3', 10),
      initialDelayMs: parseInt(process.env.TRAVEL_API_INITIAL_DELAY || '1000', 10),
      maxDelayMs: parseInt(process.env.TRAVEL_API_MAX_DELAY || '10000', 10)
    }
  };
}

/**
 * Validate travel API configuration
 */
export function validateTravelConfig(config: TravelAPIConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!config.governmentAPIs || Object.keys(config.governmentAPIs).length === 0) {
    errors.push('At least one government API endpoint is required');
  }

  if (config.rateLimiting.requestsPerMinute <= 0) {
    errors.push('requestsPerMinute must be positive');
  }

  if (config.rateLimiting.requestsPerHour <= config.rateLimiting.requestsPerMinute) {
    errors.push('requestsPerHour must be greater than requestsPerMinute');
  }

  if (config.retryConfig.maxRetries < 0) {
    errors.push('maxRetries must be non-negative');
  }

  if (config.retryConfig.initialDelayMs <= 0) {
    errors.push('initialDelayMs must be positive');
  }

  if (config.retryConfig.maxDelayMs < config.retryConfig.initialDelayMs) {
    errors.push('maxDelayMs must be >= initialDelayMs');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Get Firestore collection paths for travel module
 */
export const FIRESTORE_PATHS = {
  policies: 'travel/policies',
  policyChanges: 'travel/policyChanges',
  visaRequirements: 'travel/visaRequirements',
  visaApplications: 'travel/visaApplications',
  userPreferences: 'travel/userPreferences',
  recommendations: 'travel/recommendations',
  comparisons: 'travel/comparisons',
  auditLogs: 'travel/auditLogs'
} as const;

/**
 * Get Bigtable table configuration for travel module
 */
export const BIGTABLE_CONFIG = {
  tableName: 'casper-travel-metrics',
  columnFamilies: {
    policyHistory: 'ph',
    costTrends: 'ct',
    qolTrends: 'qt',
    accessLogs: 'al'
  }
} as const;

/**
 * Default user quality of life priorities weights
 */
export const DEFAULT_QL_PRIORITIES = {
  healthcare: 0.15,
  safety: 0.15,
  costOfLiving: 0.15,
  climate: 0.10,
  education: 0.10,
  environment: 0.10,
  careerOpportunities: 0.10,
  socialLife: 0.05,
  englishProficiency: 0.05,
  internetQuality: 0.05
} as const;

/**
 * Default lifestyle priorities weights
 */
export const DEFAULT_LIFESTYLE_PRIORITIES = {
  careerGrowth: 5,
  workLifeBalance: 7,
  socialActivities: 5,
  outdoorActivities: 5,
  culturalExperiences: 5,
  nightlife: 3,
  natureAccess: 5,
  urbanLiving: 5,
  quietLiving: 5
} as const;

/**
 * Supported currencies for cost of living comparisons
 */
export const SUPPORTED_CURRENCIES = [
  'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'CNY', 'INR', 'SGD',
  'HKD', 'NZD', 'SEK', 'NOK', 'DKK', 'KRW', 'MXN', 'BRL', 'ZAR', 'RUB',
  'TRY', 'THB', 'MYR', 'IDR', 'PHP', 'PLN', 'CZK', 'HUF', 'ILS', 'AED',
  'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'EGP', 'NGN', 'KES', 'GHS', 'CLP',
  'COP', 'PEN', 'ARS', 'UYU', 'TWD', 'VND'
] as const;

/**
 * Default configuration export
 */
export const config = {
  api: buildTravelConfig(),
  firestore: FIRESTORE_PATHS,
  bigtable: BIGTABLE_CONFIG,
  defaultQLPriorities: DEFAULT_QL_PRIORITIES,
  defaultLifestylePriorities: DEFAULT_LIFESTYLE_PRIORITIES,
  supportedCurrencies: SUPPORTED_CURRENCIES
};

export default config;
