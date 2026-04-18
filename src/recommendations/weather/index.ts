/**
 * Weather Module - Local Recommendations Engine
 * 
 * Weather data integration and activity recommendation services.
 * Provides weather API client, activity database, and weather-activity
 * matching algorithm for personalized local recommendations.
 * 
 * @module weather
 */

// ============================================================================
// Weather API Client
// ============================================================================

export {
  WeatherApiClient,
  createWeatherApiClient,
  celsiusToFahrenheit,
  fahrenheitToCelsius,
} from './api-client';

// ============================================================================
// Activity Database
// ============================================================================

export {
  ActivityDatabase,
  createActivityDatabase,
  getCurrentSeason,
  isActivityAgeAppropriate,
  getActivityCostString,
} from './activity-db';

// ============================================================================
// Weather-Activity Matcher
// ============================================================================

export {
  WeatherActivityMatcher,
  createWeatherActivityMatcher,
  matchActivitiesToWeather,
} from './matcher';

// ============================================================================
// Weather Module Types
// ============================================================================

export type {
  // Weather API Types
  OpenWeatherCurrentResponse,
  OpenWeatherForecastResponse,
  OpenWeatherAlertResponse,
  WeatherApiRequest,
  WeatherApiClientConfig,
  WeatherCacheEntry,
  WeatherCacheStore,

  // Activity Database Types
  ActivityDifficulty,
  Season,
  ExtendedWeatherActivity,
  ActivityFilter,
  ActivitySearchResult,

  // Matcher Types
  WeatherSuitabilityScore,
  MatchedActivity,
  MatchingConfig,
  TemperatureComfortThresholds,
  ConditionSuitability,
} from './types';

// ============================================================================
// Weather Module Constants
// ============================================================================

export {
  DEFAULT_MATCHING_CONFIG,
  DEFAULT_TEMPERATURE_THRESHOLDS,
} from './types';

// ============================================================================
// Re-export core types from main types module for convenience
// ============================================================================

export type {
  WeatherCondition,
  WeatherData,
  WeatherForecast,
  WeatherAlert,
  Location,
  WeatherActivity,
} from '../types';
