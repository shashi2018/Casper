/**
 * Local Recommendations Engine - Configuration Management
 * 
 * Centralized configuration for weather, events, restaurants, and local businesses.
 * Manages API keys, default values, scoring weights, and filter settings.
 */

import {
  EventCategory,
  BusinessCategory,
  RecommendationType,
  CuisineType,
  CacheConfig,
} from '../types';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

// ============================================================================
// Environment Variable Management
// ============================================================================

/**
 * Safely retrieve environment variables with type validation
 */
function getEnvVar(key: string, required = false): string | undefined {
  const value = process.env[key];
  if (required && !value) {
    _logger.warn(`[Config] Required environment variable ${key} is not set`);
    return undefined;
  }
  return value;
}

function getEnvVarOrThrow(key: string): string {
  const value = getEnvVar(key, true);
  if (!value) {
    throw new Error(`Required environment variable ${key} is not set`);
  }
  return value;
}

function getEnvNumber(key: string, defaultValue: number): number {
  const value = process.env[key];
  if (value === undefined) return defaultValue;
  const parsed = parseFloat(value);
  return isNaN(parsed) ? defaultValue : parsed;
}

function getEnvBoolean(key: string, defaultValue: boolean): boolean {
  const value = process.env[key];
  if (value === undefined) return defaultValue;
  return value.toLowerCase() === 'true' || value === '1';
}

// ============================================================================
// API Configuration
// ============================================================================

/**
 * API keys and endpoints configuration
 */
export const apiConfig = {
  // Weather API (OpenWeatherMap or similar)
  weather: {
    apiKey: getEnvVar('WEATHER_API_KEY') || '',
    baseUrl: getEnvVar('WEATHER_API_BASE_URL') || 'https://api.openweathermap.org/data/3.0',
    enabled: getEnvBoolean('WEATHER_API_ENABLED', true),
    timeout: getEnvNumber('WEATHER_API_TIMEOUT', 10000),
    retries: getEnvNumber('WEATHER_API_RETRIES', 3),
  },

  // Google Places API for restaurants and businesses
  googlePlaces: {
    apiKey: getEnvVar('GOOGLE_PLACES_API_KEY') || '',
    baseUrl: getEnvVar('GOOGLE_PLACES_BASE_URL') || 'https://places.googleapis.com/v1',
    enabled: getEnvBoolean('GOOGLE_PLACES_ENABLED', true),
    timeout: getEnvNumber('GOOGLE_PLACES_TIMEOUT', 10000),
    retries: getEnvNumber('GOOGLE_PLACES_RETRIES', 3),
  },

  // Events API (Ticketmaster, Eventbrite, or similar)
  events: {
    apiKey: getEnvVar('EVENTS_API_KEY') || '',
    baseUrl: getEnvVar('EVENTS_API_BASE_URL') || 'https://app.ticketmaster.com/discovery/v2',
    enabled: getEnvBoolean('EVENTS_API_ENABLED', true),
    timeout: getEnvNumber('EVENTS_API_TIMEOUT', 10000),
    retries: getEnvNumber('EVENTS_API_RETRIES', 3),
  },

  // Geocoding API
  geocoding: {
    apiKey: getEnvVar('GEOCODING_API_KEY') || '',
    baseUrl: getEnvVar('GEOCODING_API_BASE_URL') || 'https://maps.googleapis.com/maps/api/geocode',
    enabled: getEnvBoolean('GEOCODING_API_ENABLED', true),
  },
} as const;

// ============================================================================
// Default Search Configuration
// ============================================================================

/**
 * Default radius for local searches (in kilometers)
 */
export const searchConfig = {
  // Default search radius
  defaultRadius: getEnvNumber('DEFAULT_SEARCH_RADIUS', 25),
  
  // Maximum search radius
  maxRadius: getEnvNumber('MAX_SEARCH_RADIUS', 100),
  
  // Minimum search radius
  minRadius: getEnvNumber('MIN_SEARCH_RADIUS', 1),
  
  // Default page size for paginated results
  defaultPageSize: getEnvNumber('DEFAULT_PAGE_SIZE', 20),
  
  // Maximum page size
  maxPageSize: getEnvNumber('MAX_PAGE_SIZE', 50),
  
  // Maximum number of recommendations to return
  maxRecommendations: getEnvNumber('MAX_RECOMMENDATIONS', 10),
  
  // Minimum score threshold for recommendations
  minRecommendationScore: getEnvNumber('MIN_RECOMMENDATION_SCORE', 50),
} as const;

// ============================================================================
// Category Weights for Scoring
// ============================================================================

/**
 * Weights for different recommendation categories in scoring algorithm
 */
export const categoryWeights = {
  // Base weights for recommendation types
  [RecommendationType.WEATHER_ACTIVITY]: getEnvNumber('WEIGHT_WEATHER_ACTIVITY', 0.25),
  [RecommendationType.FAMILY_EVENT]: getEnvNumber('WEIGHT_FAMILY_EVENT', 0.20),
  [RecommendationType.RESTAURANT]: getEnvNumber('WEIGHT_RESTAURANT', 0.25),
  [RecommendationType.ENTERTAINMENT]: getEnvNumber('WEIGHT_ENTERTAINMENT', 0.15),
  [RecommendationType.LOCAL_BUSINESS]: getEnvNumber('WEIGHT_LOCAL_BUSINESS', 0.15),
} as const;

/**
 * Event category weights for scoring
 */
export const eventCategoryWeights: Record<EventCategory, number> = {
  [EventCategory.CONCERT]: getEnvNumber('WEIGHT_EVENT_CONCERT', 0.15),
  [EventCategory.SPORTS]: getEnvNumber('WEIGHT_EVENT_SPORTS', 0.12),
  [EventCategory.THEATER]: getEnvNumber('WEIGHT_EVENT_THEATER', 0.10),
  [EventCategory.FESTIVAL]: getEnvNumber('WEIGHT_EVENT_FESTIVAL', 0.18),
  [EventCategory.FAMILY]: getEnvNumber('WEIGHT_EVENT_FAMILY', 0.20),
  [EventCategory.FOOD]: getEnvNumber('WEIGHT_EVENT_FOOD', 0.10),
  [EventCategory.ART]: getEnvNumber('WEIGHT_EVENT_ART', 0.08),
  [EventCategory.OUTDOOR]: getEnvNumber('WEIGHT_EVENT_OUTDOOR', 0.15),
} as const;

/**
 * Business category weights for scoring
 */
export const businessCategoryWeights: Record<BusinessCategory, number> = {
  [BusinessCategory.RETAIL]: getEnvNumber('WEIGHT_BUSINESS_RETAIL', 0.10),
  [BusinessCategory.SERVICES]: getEnvNumber('WEIGHT_BUSINESS_SERVICES', 0.08),
  [BusinessCategory.HEALTH]: getEnvNumber('WEIGHT_BUSINESS_HEALTH', 0.12),
  [BusinessCategory.FITNESS]: getEnvNumber('WEIGHT_BUSINESS_FITNESS', 0.10),
  [BusinessCategory.EDUCATION]: getEnvNumber('WEIGHT_BUSINESS_EDUCATION', 0.08),
  [BusinessCategory.ENTERTAINMENT]: getEnvNumber('WEIGHT_BUSINESS_ENTERTAINMENT', 0.15),
  [BusinessCategory.GROCERY]: getEnvNumber('WEIGHT_BUSINESS_GROCERY', 0.05),
  [BusinessCategory.PHARMACY]: getEnvNumber('WEIGHT_BUSINESS_PHARMACY', 0.05),
  [BusinessCategory.BANKING]: getEnvNumber('WEIGHT_BUSINESS_BANKING', 0.03),
  [BusinessCategory.AUTOMOTIVE]: getEnvNumber('WEIGHT_BUSINESS_AUTOMOTIVE', 0.04),
  [BusinessCategory.PET_SERVICES]: getEnvNumber('WEIGHT_BUSINESS_PET', 0.06),
  [BusinessCategory.HOME_SERVICES]: getEnvNumber('WEIGHT_BUSINESS_HOME', 0.05),
  [BusinessCategory.OTHER]: getEnvNumber('WEIGHT_BUSINESS_OTHER', 0.02),
} as const;

/**
 * Cuisine type weights for scoring
 */
export const cuisineWeights: Record<CuisineType, number> = {
  [CuisineType.ITALIAN]: getEnvNumber('WEIGHT_CUISINE_ITALIAN', 0.12),
  [CuisineType.MEXICAN]: getEnvNumber('WEIGHT_CUISINE_MEXICAN', 0.10),
  [CuisineType.CHINESE]: getEnvNumber('WEIGHT_CUISINE_CHINESE', 0.10),
  [CuisineType.JAPANESE]: getEnvNumber('WEIGHT_CUISINE_JAPANESE', 0.10),
  [CuisineType.AMERICAN]: getEnvNumber('WEIGHT_CUISINE_AMERICAN', 0.12),
  [CuisineType.INDIAN]: getEnvNumber('WEIGHT_CUISINE_INDIAN', 0.08),
  [CuisineType.THAI]: getEnvNumber('WEIGHT_CUISINE_THAI', 0.08),
  [CuisineType.MEDITERRANEAN]: getEnvNumber('WEIGHT_CUISINE_MEDITERRANEAN', 0.08),
  [CuisineType.FRENCH]: getEnvNumber('WEIGHT_CUISINE_FRENCH', 0.05),
  [CuisineType.KOREAN]: getEnvNumber('WEIGHT_CUISINE_KOREAN', 0.06),
  [CuisineType.VIETNAMESE]: getEnvNumber('WEIGHT_CUISINE_VIETNAMESE', 0.04),
  [CuisineType.GREEK]: getEnvNumber('WEIGHT_CUISINE_GREEK', 0.03),
  [CuisineType.SPANISH]: getEnvNumber('WEIGHT_CUISINE_SPANISH', 0.02),
  [CuisineType.OTHER]: getEnvNumber('WEIGHT_CUISINE_OTHER', 0.02),
} as const;

// ============================================================================
// Scoring Factors Configuration
// ============================================================================

/**
 * Distance scoring configuration
 */
export const distanceScoringConfig = {
  // Weight of distance in overall score (0-1)
  weight: getEnvNumber('DISTANCE_SCORE_WEIGHT', 0.30),
  
  // Distance at which score starts decreasing (km)
  optimalDistance: getEnvNumber('OPTIMAL_DISTANCE', 5),
  
  // Maximum distance for any score (km)
  maxDistance: getEnvNumber('MAX_DISTANCE_SCORE', 50),
  
  // Decay rate for distance scoring
  decayRate: getEnvNumber('DISTANCE_DECAY_RATE', 0.05),
} as const;

/**
 * Rating scoring configuration
 */
export const ratingScoringConfig = {
  // Weight of rating in overall score (0-1)
  weight: getEnvNumber('RATING_SCORE_WEIGHT', 0.25),
  
  // Minimum rating to consider (0-5)
  minRating: getEnvNumber('MIN_RATING', 3.0),
  
  // Rating threshold for excellent score
  excellentRating: getEnvNumber('EXCELLENT_RATING', 4.5),
} as const;

/**
 * Price scoring configuration
 */
export const priceScoringConfig = {
  // Weight of price match in overall score (0-1)
  weight: getEnvNumber('PRICE_SCORE_WEIGHT', 0.20),
  
  // Price sensitivity (how much price affects score)
  sensitivity: getEnvNumber('PRICE_SENSITIVITY', 0.5),
} as const;

/**
 * Relevance scoring configuration
 */
export const relevanceScoringConfig = {
  // Weight of user preference match (0-1)
  weight: getEnvNumber('RELEVANCE_SCORE_WEIGHT', 0.25),
  
  // Bonus for exact category match
  categoryMatchBonus: getEnvNumber('CATEGORY_MATCH_BONUS', 10),
  
  // Bonus for tag match
  tagMatchBonus: getEnvNumber('TAG_MATCH_BONUS', 5),
} as const;

// ============================================================================
// Family-Friendly Filter Configuration
// ============================================================================

/**
 * Family-friendly filter settings
 */
export const familyFriendlyConfig = {
  // Enable family-friendly filtering by default
  enabledByDefault: getEnvBoolean('FAMILY_FILTER_ENABLED', false),
  
  // Age groups to consider
  ageGroups: {
    infant: { min: 0, max: 2 },
    toddler: { min: 3, max: 5 },
    child: { min: 6, max: 12 },
    teen: { min: 13, max: 17 },
  },
  
  // Minimum rating for family-friendly recommendations
  minFamilyRating: getEnvNumber('MIN_FAMILY_RATING', 3.5),
  
  // Require family-friendly features
  requireFeatures: getEnvBoolean('FAMILY_REQUIRE_FEATURES', false),
  
  // Preferred family-friendly features
  preferredFeatures: [
    'kids_menu',
    'high_chairs',
    'changing_table',
    'play_area',
    'family_restroom',
    'stroller_accessible',
  ],
} as const;

// ============================================================================
// Weather Activity Configuration
// ============================================================================

/**
 * Weather-based activity recommendations
 */
export const weatherActivityConfig = {
  // Temperature thresholds (Celsius)
  temperatureThresholds: {
    veryCold: getEnvNumber('TEMP_VERY_COLD', 0),
    cold: getEnvNumber('TEMP_COLD', 10),
    mild: getEnvNumber('TEMP_MILD', 20),
    warm: getEnvNumber('TEMP_WARM', 28),
    hot: getEnvNumber('TEMP_HOT', 35),
  },
  
  // Activities for each weather condition
  indoorActivities: [
    'museums',
    'indoor_playgrounds',
    'movie_theaters',
    'shopping_malls',
    'libraries',
    'art_galleries',
    'bowling',
    'escape_rooms',
    'indoor_climbing',
    'aquariums',
  ],
  
  outdoorActivities: [
    'parks',
    'hiking_trails',
    'beaches',
    'outdoor_markets',
    'botanical_gardens',
    'zoos',
    'playgrounds',
    'sports_fields',
    'bike_trails',
  ],
} as const;

// ============================================================================
// Cache Configuration
// ============================================================================

/**
 * Cache settings for recommendations data
 */
export const cacheConfig: CacheConfig = {
  enabled: getEnvBoolean('CACHE_ENABLED', true),
  defaultTtl: getEnvNumber('CACHE_DEFAULT_TTL', 3600), // 1 hour
  maxEntries: getEnvNumber('CACHE_MAX_ENTRIES', 1000),
  cleanupInterval: getEnvNumber('CACHE_CLEANUP_INTERVAL', 300), // 5 minutes
};

/**
 * Cache TTL for specific data types (in seconds)
 */
export const cacheTtlConfig = {
  weather: getEnvNumber('CACHE_TTL_WEATHER', 1800), // 30 minutes
  events: getEnvNumber('CACHE_TTL_EVENTS', 3600), // 1 hour
  restaurants: getEnvNumber('CACHE_TTL_RESTAURANTS', 86400), // 24 hours
  businesses: getEnvNumber('CACHE_TTL_BUSINESSES', 86400), // 24 hours
  recommendations: getEnvNumber('CACHE_TTL_RECOMMENDATIONS', 900), // 15 minutes
} as const;

// ============================================================================
// Rate Limiting Configuration
// ============================================================================

/**
 * Rate limiting settings for API calls
 */
export const rateLimitConfig = {
  // Maximum requests per minute
  maxRequestsPerMinute: getEnvNumber('RATE_LIMIT_RPM', 60),
  
  // Maximum requests per day
  maxRequestsPerDay: getEnvNumber('RATE_LIMIT_RPD', 10000),
  
  // Cooldown period after hitting limit (ms)
  cooldownPeriod: getEnvNumber('RATE_LIMIT_COOLDOWN', 60000),
  
  // Enable rate limiting
  enabled: getEnvBoolean('RATE_LIMIT_ENABLED', true),
} as const;

// ============================================================================
// Logging Configuration
// ============================================================================

/**
 * Logging settings
 */
export const loggingConfig = {
  // Enable debug logging
  debug: getEnvBoolean('LOG_DEBUG', false),
  
  // Enable recommendation tracking
  trackRecommendations: getEnvBoolean('LOG_RECOMMENDATIONS', true),
  
  // Enable user interaction tracking
  trackInteractions: getEnvBoolean('LOG_INTERACTIONS', true),
  
  // Log level
  level: getEnvVar('LOG_LEVEL') || 'info',
} as const;

// ============================================================================
// Full Configuration Export
// ============================================================================

/**
 * Complete configuration object
 */
export const config = {
  api: apiConfig,
  search: searchConfig,
  weights: {
    categories: categoryWeights,
    events: eventCategoryWeights,
    businesses: businessCategoryWeights,
    cuisines: cuisineWeights,
  },
  scoring: {
    distance: distanceScoringConfig,
    rating: ratingScoringConfig,
    price: priceScoringConfig,
    relevance: relevanceScoringConfig,
  },
  familyFriendly: familyFriendlyConfig,
  weather: weatherActivityConfig,
  cache: cacheConfig,
  cacheTtl: cacheTtlConfig,
  rateLimit: rateLimitConfig,
  logging: loggingConfig,
} as const;

/**
 * Type for the complete configuration
 */
export type Config = typeof config;

// ============================================================================
// Validation Functions
// ============================================================================

/**
 * Validate that required API keys are set
 */
export function validateApiKeys(): { valid: boolean; missing: string[] } {
  const missing: string[] = [];
  
  if (apiConfig.weather.enabled && !apiConfig.weather.apiKey) {
    missing.push('WEATHER_API_KEY');
  }
  
  if (apiConfig.googlePlaces.enabled && !apiConfig.googlePlaces.apiKey) {
    missing.push('GOOGLE_PLACES_API_KEY');
  }
  
  if (apiConfig.events.enabled && !apiConfig.events.apiKey) {
    missing.push('EVENTS_API_KEY');
  }
  
  return {
    valid: missing.length === 0,
    missing,
  };
}

/**
 * Validate configuration values are within expected ranges
 */
export function validateConfig(): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  // Validate search radius
  if (searchConfig.minRadius > searchConfig.defaultRadius) {
    errors.push('minRadius cannot be greater than defaultRadius');
  }
  if (searchConfig.defaultRadius > searchConfig.maxRadius) {
    errors.push('defaultRadius cannot be greater than maxRadius');
  }
  
  // Validate weights sum to approximately 1
  const categoryWeightSum = Object.values(categoryWeights).reduce((sum, w) => sum + w, 0);
  if (Math.abs(categoryWeightSum - 1) > 0.01) {
    errors.push(`Category weights should sum to 1, got ${categoryWeightSum}`);
  }
  
  // Validate scoring weights
  const scoringWeightSum = 
    distanceScoringConfig.weight + 
    ratingScoringConfig.weight + 
    priceScoringConfig.weight + 
    relevanceScoringConfig.weight;
  if (Math.abs(scoringWeightSum - 1) > 0.01) {
    errors.push(`Scoring weights should sum to 1, got ${scoringWeightSum}`);
  }
  
  // Validate cache TTL
  if (cacheConfig.defaultTtl <= 0) {
    errors.push('Cache TTL must be positive');
  }
  
  // Validate rate limits
  if (rateLimitConfig.maxRequestsPerMinute <= 0) {
    errors.push('Rate limit RPM must be positive');
  }
  
  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Log configuration warnings on startup
 */
export function logConfigStatus(): void {
  const apiValidation = validateApiKeys();
  if (!apiValidation.valid) {
    _logger.warn('[Config] Missing API keys:', apiValidation.missing.join(', '));
  }
  
  const configValidation = validateConfig();
  if (!configValidation.valid) {
    _logger.error('[Config] Configuration errors:', configValidation.errors.join('; '));
  }
  
  if (loggingConfig.debug) {
    _logger.debug('[Config] Configuration loaded:', JSON.stringify(config, null, 2));
  }
}
