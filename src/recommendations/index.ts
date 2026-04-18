/**
 * Local Recommendations Engine
 * 
 * Main entry point for the local recommendations system.
 * Combines weather, events, and restaurant recommendations
 * into a unified personalized recommendation service.
 * 
 * @module @casper/recommendations
 */

// Main engine
export { RecommendationsEngine, createRecommendationsEngine } from './engine';
export type { RecommendationsEngineConfig, RecommendationRequest, RecommendationResult } from './engine';

// Weather module
export { WeatherApiClient, WeatherActivityMatcher, createWeatherApiClient, createWeatherActivityMatcher } from './weather';
export type { WeatherApiClientConfig, ActivityFilter, MatchedActivity } from './weather';

// Events module
export { EventsApiClient, EventsFilter, createEventsApiClient, createEventsFilter } from './events';
export type { EventsApiClientConfig, EventScoringConfig, EventFilterOptions, ScoredEvent } from './events';

// Restaurants module
export { RestaurantsApiClient, RestaurantRecommender, createRestaurantsApiClient, createRestaurantRecommender } from './restaurants';
export type { RestaurantsApiClientConfig, RestaurantScoringConfig, RestaurantFilterOptions, ScoredRestaurant } from './restaurants';

// Types
export {
  Location,
  WeatherData,
  WeatherCondition,
  WeatherForecast,
  WeatherAlert,
  EventCategory,
  LocalEvent,
  CuisineType,
  PriceRange,
  Restaurant,
  LocalBusiness,
  BusinessCategory,
  WeatherActivity,
  Recommendation,
  RecommendationType,
  RelevanceFactor,
  UserPreferences,
  UserInterest,
  DietaryOption,
  BusinessHours,
  WeeklyHours,
  EventSearchParams,
  PaginatedResponse,
  CacheConfig,
  CacheEntry,
  SearchParams,
} from './types';

// Configuration
export {
  apiConfig,
  searchConfig,
  categoryWeights,
  eventCategoryWeights,
  businessCategoryWeights,
  cuisineWeights,
  distanceScoringConfig,
  ratingScoringConfig,
  priceScoringConfig,
  relevanceScoringConfig,
  familyFriendlyConfig,
  weatherActivityConfig,
  cacheTtlConfig,
  rateLimitConfig,
  validateApiKeys,
  validateConfig,
  logConfigStatus,
} from './config';

// Utilities
export {
  calculateDistance,
  calculateDistanceBetweenLocations,
  validateLocation,
  isWithinRadius,
  formatLocation,
  formatPriceRange,
  parsePriceRange,
  estimatePriceRange,
  normalizeWeatherCondition,
  getWeatherDescription,
  isGoodOutdoorWeather,
  generateRecommendationId,
  calculateRecommendationScore,
  generateRecommendationReason,
  sortByScore,
  sortByDistance,
  filterByMinScore,
  filterByMaxDistance,
  filterByType,
  isBusinessOpen,
  getCurrentDayName,
  truncateString,
  capitalize,
  toTitleCase,
  uniqueBy,
  shuffleArray,
  chunkArray,
} from './utils/helpers';
