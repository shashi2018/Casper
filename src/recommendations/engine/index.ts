/**
 * Local Recommendations Engine
 * 
 * Main orchestrator that combines weather, events, and restaurant
 * recommendations into a unified personalized recommendation system.
 * 
 * @module @casper/recommendations/engine
 */

import {
  UserPreferences,
  Recommendation,
  RecommendationType,
  Location,
  WeatherData,
  LocalEvent,
  Restaurant,
  WeatherActivity,
} from '../types';
import { WeatherApiClient, WeatherActivityMatcher, createWeatherApiClient, createWeatherActivityMatcher } from '../weather';
import { EventsApiClient, EventsFilter, createEventsApiClient, createEventsFilter } from '../events';
import { RestaurantsApiClient, RestaurantRecommender, createRestaurantsApiClient, createRestaurantRecommender } from '../restaurants';
import { sortByScore, filterByMinScore } from '../utils/helpers';
import { categoryWeights, searchConfig } from '../config';

/**
 * Engine configuration
 */
export interface RecommendationsEngineConfig {
  /** Maximum number of recommendations to return */
  maxRecommendations: number;
  /** Minimum score threshold */
  minScore: number;
  /** Enable weather-based recommendations */
  enableWeather: boolean;
  /** Enable event-based recommendations */
  enableEvents: boolean;
  /** Enable restaurant recommendations */
  enableRestaurants: boolean;
  /** Family mode */
  familyMode: boolean;
}

/**
 * Default engine configuration
 */
export const DEFAULT_ENGINE_CONFIG: RecommendationsEngineConfig = {
  maxRecommendations: searchConfig.maxRecommendations,
  minScore: searchConfig.minRecommendationScore,
  enableWeather: true,
  enableEvents: true,
  enableRestaurants: true,
  familyMode: false,
};

/**
 * Recommendation request
 */
export interface RecommendationRequest {
  /** User location */
  location: Location;
  /** User preferences */
  preferences?: Partial<UserPreferences>;
  /** Current weather data (optional, will be fetched if not provided) */
  weather?: WeatherData;
  /** Request specific recommendation types */
  types?: RecommendationType[];
  /** Override max recommendations */
  maxResults?: number;
}

/**
 * Recommendation result
 */
export interface RecommendationResult {
  /** All recommendations */
  recommendations: Recommendation<any>[];
  /** Weather-based recommendations */
  weather: Recommendation<WeatherActivity>[];
  /** Event recommendations */
  events: Recommendation<LocalEvent>[];
  /** Restaurant recommendations */
  restaurants: Recommendation<Restaurant>[];
  /** Total number of recommendations */
  total: number;
  /** Generation timestamp */
  generatedAt: Date;
}

/**
 * Local Recommendations Engine
 * 
 * Orchestrates weather, events, and restaurant recommendation
 * services to provide personalized local recommendations.
 */
export class RecommendationsEngine {
  private config: RecommendationsEngineConfig;
  private weatherApi: WeatherApiClient;
  private weatherMatcher: WeatherActivityMatcher;
  private eventsApi: EventsApiClient;
  private eventsFilter: EventsFilter;
  private restaurantsApi: RestaurantsApiClient;
  private restaurantRecommender: RestaurantRecommender;

  constructor(config?: Partial<RecommendationsEngineConfig>) {
    this.config = { ...DEFAULT_ENGINE_CONFIG, ...(config ?? {}) };
    this.weatherApi = createWeatherApiClient();
    this.weatherMatcher = createWeatherActivityMatcher(new (require('../weather/activity-db').ActivityDatabase)());
    this.eventsApi = createEventsApiClient();
    this.eventsFilter = createEventsFilter();
    this.restaurantsApi = createRestaurantsApiClient();
    this.restaurantRecommender = createRestaurantRecommender();
  }

  /**
   * Get personalized recommendations for a user
   */
  async getRecommendations(request: RecommendationRequest): Promise<RecommendationResult> {
    const startTime = Date.now();
    const { location, preferences, weather, types, maxResults } = request;
    const maxResultsValue = maxResults ?? this.config.maxRecommendations;

    // Determine which recommendation types to include
    const requestedTypes = types ?? [
      RecommendationType.WEATHER_ACTIVITY,
      RecommendationType.FAMILY_EVENT,
      RecommendationType.RESTAURANT,
    ];

    // Fetch data in parallel
    const [weatherData, events, restaurants] = await Promise.all([
      // Weather
      this.config.enableWeather && requestedTypes.includes(RecommendationType.WEATHER_ACTIVITY)
        ? (weather ?? this.weatherApi.getCurrentWeather(location))
        : Promise.resolve(null),
      // Events
      this.config.enableEvents && requestedTypes.includes(RecommendationType.FAMILY_EVENT)
        ? this.eventsApi.searchFamilyFriendlyEvents(location, 50)
        : Promise.resolve([]),
      // Restaurants
      this.config.enableRestaurants && requestedTypes.includes(RecommendationType.RESTAURANT)
        ? this.restaurantsApi.search({ location, radius: 25000 })
        : Promise.resolve([]),
    ]);

    // Generate recommendations from each source
    const allRecommendations: Recommendation<any>[] = [];

    // Weather-based activity recommendations
    let weatherRecommendations: Recommendation<WeatherActivity>[] = [];
    if (weatherData && this.config.enableWeather) {
      weatherRecommendations = this.weatherMatcher.getRecommendations(weatherData, location).map(matched => ({
        id: `weather_${matched.activity.id}_${Date.now()}`,
        type: RecommendationType.WEATHER_ACTIVITY,
        item: matched.activity,
        score: matched.suitabilityScore.totalScore,
        reason: matched.suitabilityScore.reasons.join('. '),
        distance: 0,
        distanceUnit: 'km' as const,
        relevanceFactors: [],
      }));
      allRecommendations.push(...weatherRecommendations);
    }

    // Event recommendations
    let eventRecommendations: Recommendation<LocalEvent>[] = [];
    if (events.length > 0 && this.config.enableEvents) {
      const scoredEvents = this.eventsFilter.scoreAndFilter(
        events,
        { lat: location.lat, lng: location.lng },
        preferences as UserPreferences
      );
      eventRecommendations = this.eventsFilter.toRecommendations(scoredEvents);
      allRecommendations.push(...eventRecommendations);
    }

    // Restaurant recommendations
    let restaurantRecommendations: Recommendation<Restaurant>[] = [];
    if (restaurants.length > 0 && this.config.enableRestaurants) {
      const scoredRestaurants = this.restaurantRecommender.scoreAndRecommend(
        restaurants,
        { lat: location.lat, lng: location.lng },
        preferences as UserPreferences
      );
      restaurantRecommendations = this.restaurantRecommender.toRecommendations(scoredRestaurants);
      allRecommendations.push(...restaurantRecommendations);
    }

    // Filter by minimum score
    const filtered = filterByMinScore(allRecommendations, this.config.minScore);

    // Sort by score descending
    const sorted = sortByScore(filtered);

    // Take top N results
    const topRecommendations = sorted.slice(0, maxResultsValue);

    const result: RecommendationResult = {
      recommendations: topRecommendations,
      weather: weatherRecommendations.filter((r) =>
        topRecommendations.some((tr) => tr.id === r.id)
      ),
      events: eventRecommendations.filter((r) =>
        topRecommendations.some((tr) => tr.id === r.id)
      ),
      restaurants: restaurantRecommendations.filter((r) =>
        topRecommendations.some((tr) => tr.id === r.id)
      ),
      total: topRecommendations.length,
      generatedAt: new Date(),
    };

    return result;
  }

  /**
   * Get only weather-based recommendations
   */
  async getWeatherRecommendations(location: Location, preferences?: Partial<UserPreferences>): Promise<Recommendation<WeatherActivity>[]> {
    const weather = await this.weatherApi.getCurrentWeather(location);
    const matched = this.weatherMatcher.getRecommendations(weather, location);
    return matched.map(m => ({
      id: `weather_${m.activity.id}_${Date.now()}`,
      type: RecommendationType.WEATHER_ACTIVITY,
      item: m.activity,
      score: m.suitabilityScore.totalScore,
      reason: m.suitabilityScore.reasons.join('. '),
      distance: 0,
      distanceUnit: 'km' as const,
      relevanceFactors: [],
    }));
  }

  /**
   * Get only event recommendations
   */
  async getEventRecommendations(
    location: Location,
    preferences?: Partial<UserPreferences>
  ): Promise<Recommendation<LocalEvent>[]> {
    const events = await this.eventsApi.searchFamilyFriendlyEvents(location, 50);
    const scoredEvents = this.eventsFilter.scoreAndFilter(
      events,
      { lat: location.lat, lng: location.lng },
      preferences as UserPreferences
    );
    return this.eventsFilter.toRecommendations(scoredEvents);
  }

  /**
   * Get only restaurant recommendations
   */
  async getRestaurantRecommendations(
    location: Location,
    preferences?: Partial<UserPreferences>
  ): Promise<Recommendation<Restaurant>[]> {
    const restaurants = await this.restaurantsApi.search({ location, radius: 25000 });
    const scoredRestaurants = this.restaurantRecommender.scoreAndRecommend(
      restaurants,
      { lat: location.lat, lng: location.lng },
      preferences as UserPreferences
    );
    return this.restaurantRecommender.toRecommendations(scoredRestaurants);
  }

  /**
   * Update engine configuration
   */
  updateConfig(config: Partial<RecommendationsEngineConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): RecommendationsEngineConfig {
    return { ...this.config };
  }
}

/**
 * Factory function to create a recommendations engine
 */
export function createRecommendationsEngine(
  config?: Partial<RecommendationsEngineConfig>
): RecommendationsEngine {
  return new RecommendationsEngine(config);
}
