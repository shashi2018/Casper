/**
 * Weather Module - Additional Type Definitions
 * 
 * Extended types for weather API integration, activity database,
 * and weather-activity matching algorithm.
 */

import {
  WeatherCondition,
  WeatherData,
  WeatherForecast,
  WeatherAlert,
  Location,
  WeatherActivity,
} from '../types';

// ============================================================================
// Weather API Types
// ============================================================================

/**
 * OpenWeatherMap API response structure for current weather
 */
export interface OpenWeatherCurrentResponse {
  coord: { lon: number; lat: number };
  weather: Array<{
    id: number;
    main: string;
    description: string;
    icon: string;
  }>;
  base: string;
  main: {
    temp: number;
    feels_like: number;
    temp_min: number;
    temp_max: number;
    pressure: number;
    humidity: number;
    sea_level?: number;
    grnd_level?: number;
  };
  visibility: number;
  wind: {
    speed: number;
    deg: number;
    gust?: number;
  };
  clouds?: { all: number };
  rain?: { '1h'?: number; '3h'?: number };
  snow?: { '1h'?: number; '3h'?: number };
  dt: number;
  sys: {
    type?: number;
    id?: number;
    country: string;
    sunrise: number;
    sunset: number;
  };
  timezone: number;
  id: number;
  name: string;
  cod: number;
}

/**
 * OpenWeatherMap API response structure for forecast
 */
export interface OpenWeatherForecastResponse {
  cod: string;
  message: number;
  cnt: number;
  list: Array<{
    dt: number;
    main: {
      temp: number;
      feels_like: number;
      temp_min: number;
      temp_max: number;
      pressure: number;
      sea_level: number;
      grnd_level: number;
      humidity: number;
      temp_kf: number;
    };
    weather: Array<{
      id: number;
      main: string;
      description: string;
      icon: string;
    }>;
    clouds: { all: number };
    wind: { speed: number; deg: number; gust: number };
    visibility: number;
    pop: number; // Probability of precipitation
    rain?: { '3h': number };
    snow?: { '3h': number };
    sys: { pod: string };
    dt_txt: string;
  }>;
  city: {
    id: number;
    name: string;
    coord: { lat: number; lon: number };
    country: string;
    population: number;
    timezone: number;
    sunrise: number;
    sunset: number;
  };
}

/**
 * Weather API alert response
 */
export interface OpenWeatherAlertResponse {
  lat: number;
  lon: number;
  timezone: string;
  alerts?: Array<{
    sender_name: string;
    event: string;
    start: number;
    end: number;
    description: string;
    tags: string[];
  }>;
}

/**
 * Normalized weather API request parameters
 */
export interface WeatherApiRequest {
  location: Location;
  units?: 'metric' | 'imperial' | 'standard';
  language?: string;
}

/**
 * Weather API client configuration
 */
export interface WeatherApiClientConfig {
  apiKey: string;
  baseUrl: string;
  timeout: number;
  retries: number;
  cacheTtl: number; // Cache time-to-live in seconds
}

// ============================================================================
// Cache Types
// ============================================================================

/**
 * Weather cache entry with location-based key
 */
export interface WeatherCacheEntry {
  key: string;
  data: WeatherData;
  timestamp: number;
  ttl: number;
}

/**
 * In-memory cache store
 */
export interface WeatherCacheStore {
  [key: string]: WeatherCacheEntry;
}

// ============================================================================
// Activity Database Types
// ============================================================================

/**
 * Activity difficulty levels
 */
export type ActivityDifficulty = 'easy' | 'moderate' | 'challenging' | 'expert';

/**
 * Season definitions for seasonal activity variations
 */
export type Season = 'spring' | 'summer' | 'fall' | 'winter' | 'year-round';

/**
 * Extended activity with full metadata
 */
export interface ExtendedWeatherActivity extends WeatherActivity {
  difficulty: ActivityDifficulty;
  seasons: Season[];
  minAge?: number;
  maxAge?: number;
  durationMinutes?: number;
  requiresReservation: boolean;
  accessibilityFeatures: string[];
  popularity: number; // 0-100 popularity score
  lastUpdated: Date;
}

/**
 * Activity filter criteria
 */
export interface ActivityFilter {
  indoor?: boolean;
  outdoor?: boolean;
  familyFriendly?: boolean;
  categories?: string[];
  maxCost?: number;
  minDuration?: number;
  maxDuration?: number;
  difficulty?: ActivityDifficulty[];
  seasons?: Season[];
  minAge?: number;
  maxAge?: number;
  tags?: string[];
}

/**
 * Activity search result
 */
export interface ActivitySearchResult {
  activities: ExtendedWeatherActivity[];
  total: number;
  filters: ActivityFilter;
}

// ============================================================================
// Weather-Activity Matching Types
// ============================================================================

/**
 * Weather suitability score with breakdown
 */
export interface WeatherSuitabilityScore {
  activityId: string;
  totalScore: number; // 0-100
  breakdown: {
    temperatureScore: number;
    precipitationScore: number;
    windScore: number;
    conditionScore: number;
    alertPenalty: number;
  };
  reasons: string[];
  warnings: string[];
}

/**
 * Matched activity recommendation
 */
export interface MatchedActivity {
  activity: ExtendedWeatherActivity;
  suitabilityScore: WeatherSuitabilityScore;
  weatherContext: {
    currentCondition: WeatherCondition;
    temperature: number;
    precipitation: boolean;
    windSpeed: number;
    hasAlerts: boolean;
  };
  alternativeSuggestions?: string[];
}

/**
 * Weather-activity matching configuration
 */
export interface MatchingConfig {
  topN: number;
  minScore: number;
  includeIndoorAlternatives: boolean;
  considerForecast: boolean;
  considerAlerts: boolean;
  familyMode: boolean;
}

/**
 * Temperature comfort thresholds
 */
export interface TemperatureComfortThresholds {
  veryCold: number;
  cold: number;
  cool: number;
  comfortable: number;
  warm: number;
  hot: number;
  veryHot: number;
}

/**
 * Weather condition suitability mapping
 */
export interface ConditionSuitability {
  condition: WeatherCondition;
  outdoorScore: number; // 0-100
  indoorScore: number; // 0-100
  description: string;
  recommendedActivities: string[];
  activitiesToAvoid: string[];
}

/**
 * Default matching configuration
 */
export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  topN: 10,
  minScore: 40,
  includeIndoorAlternatives: true,
  considerForecast: true,
  considerAlerts: true,
  familyMode: false,
};

/**
 * Default temperature comfort thresholds (Celsius)
 */
export const DEFAULT_TEMPERATURE_THRESHOLDS: TemperatureComfortThresholds = {
  veryCold: 0,
  cold: 10,
  cool: 15,
  comfortable: 20,
  warm: 25,
  hot: 30,
  veryHot: 35,
};
