/**
 * Activity Database
 * 
 * Pre-defined activity catalog with weather conditions, indoor/outdoor
 * classification, seasonal variations, family-friendly indicators,
 * and location-based filtering.
 */

import {
  WeatherCondition,
  Location,
  WeatherActivity,
} from '../types';
import { weatherActivityConfig } from '../config';
import { calculateDistanceBetweenLocations } from '../utils/helpers';
import {
  ExtendedWeatherActivity,
  ActivityFilter,
  ActivitySearchResult,
  ActivityDifficulty,
  Season,
} from './types';

// ============================================================================
// Activity Database Class
// ============================================================================

/**
 * Activity database with weather mappings and filtering
 */
export class ActivityDatabase {
  private activities: ExtendedWeatherActivity[] = [];
  private locationCache = new Map<string, ExtendedWeatherActivity[]>();

  /**
   * Create and populate the activity database
   */
  constructor() {
    this.initializeActivities();
  }

  // ============================================================================
  // Public API Methods
  // ============================================================================

  /**
   * Get all activities in the database
   */
  getAllActivities(): ExtendedWeatherActivity[] {
    return [...this.activities];
  }

  /**
   * Get activity by ID
   */
  getActivityById(id: string): ExtendedWeatherActivity | undefined {
    return this.activities.find(a => a.id === id);
  }

  /**
   * Search activities with filters
   */
  searchActivities(filters: ActivityFilter): ActivitySearchResult {
    let results = [...this.activities];

    // Filter by indoor/outdoor
    if (filters.indoor === true) {
      results = results.filter(a => a.indoor);
    }
    if (filters.outdoor === true) {
      results = results.filter(a => !a.indoor);
    }

    // Filter by family-friendly
    if (filters.familyFriendly === true) {
      results = results.filter(a => a.familyFriendly);
    }

    // Filter by categories
    if (filters.categories && filters.categories.length > 0) {
      results = results.filter(a => filters.categories!.includes(a.category));
    }

    // Filter by cost
    if (filters.maxCost !== undefined) {
      results = results.filter(a => !a.cost || a.cost.max <= filters.maxCost!);
    }

    // Filter by duration
    if (filters.minDuration !== undefined) {
      results = results.filter(a => !a.durationMinutes || a.durationMinutes >= filters.minDuration!);
    }
    if (filters.maxDuration !== undefined) {
      results = results.filter(a => !a.durationMinutes || a.durationMinutes <= filters.maxDuration!);
    }

    // Filter by difficulty
    if (filters.difficulty && filters.difficulty.length > 0) {
      results = results.filter(a => filters.difficulty!.includes(a.difficulty));
    }

    // Filter by season
    if (filters.seasons && filters.seasons.length > 0) {
      results = results.filter(a =>
        a.seasons.includes('year-round') ||
        a.seasons.some(s => filters.seasons!.includes(s))
      );
    }

    // Filter by age range
    if (filters.minAge !== undefined) {
      results = results.filter(a => !a.maxAge || a.maxAge >= filters.minAge!);
    }
    if (filters.maxAge !== undefined) {
      results = results.filter(a => !a.minAge || a.minAge <= filters.maxAge!);
    }

    // Filter by tags
    if (filters.tags && filters.tags.length > 0) {
      results = results.filter(a =>
        a.tags?.some(tag => filters.tags!.includes(tag))
      );
    }

    return {
      activities: results,
      total: results.length,
      filters,
    };
  }

  /**
   * Get activities suitable for current weather conditions
   */
  getActivitiesForWeather(
    conditions: WeatherCondition,
    temperature: number,
    temperatureUnit: 'celsius' | 'fahrenheit' = 'celsius',
    isRaining = false,
    isWindy = false,
    filters?: ActivityFilter
  ): ExtendedWeatherActivity[] {
    let activities = [...this.activities];

    // Filter by weather suitability
    activities = activities.filter(activity => {
      // Check if activity supports current weather condition
      if (!activity.weatherCondition.includes(conditions)) {
        // Check for mild condition as fallback
        if (!activity.weatherCondition.includes('mild')) {
          return false;
        }
      }

      // Indoor activities are always suitable
      if (activity.indoor) return true;

      // Outdoor activities need good weather
      if (isRaining && !activity.weatherCondition.includes('rainy')) {
        return false;
      }
      if (isWindy && !activity.weatherCondition.includes('windy')) {
        return false;
      }

      // Temperature-based filtering
      const temp = temperatureUnit === 'fahrenheit'
        ? ((temperature - 32) * 5) / 9
        : temperature;

      const thresholds = weatherActivityConfig.temperatureThresholds;
      
      if (temp < thresholds.veryCold && !activity.weatherCondition.includes('cold')) {
        return false;
      }
      if (temp > thresholds.hot && !activity.weatherCondition.includes('hot')) {
        return false;
      }

      return true;
    });

    // Apply additional filters
    if (filters) {
      const searchResult = this.searchActivities({
        ...filters,
        indoor: filters.indoor,
        outdoor: filters.outdoor,
      });
      
      // Intersect with weather-suitable activities
      const suitableIds = new Set(activities.map(a => a.id));
      activities = searchResult.activities.filter(a => suitableIds.has(a.id));
    }

    // Sort by popularity
    activities.sort((a, b) => b.popularity - a.popularity);

    return activities;
  }

  /**
   * Get indoor alternative activities
   */
  getIndoorAlternatives(filters?: ActivityFilter): ExtendedWeatherActivity[] {
    return this.searchActivities({
      indoor: true,
      ...filters,
    }).activities;
  }

  /**
   * Get outdoor activities for good weather
   */
  getOutdoorActivities(filters?: ActivityFilter): ExtendedWeatherActivity[] {
    return this.searchActivities({
      outdoor: true,
      ...filters,
    }).activities;
  }

  /**
   * Get family-friendly activities
   */
  getFamilyActivities(filters?: ActivityFilter): ExtendedWeatherActivity[] {
    return this.searchActivities({
      familyFriendly: true,
      ...filters,
    }).activities;
  }

  /**
   * Get activities by category
   */
  getActivitiesByCategory(category: string): ExtendedWeatherActivity[] {
    return this.activities.filter(a => a.category === category);
  }

  /**
   * Get activities by location proximity
   */
  getActivitiesByLocation(
    userLocation: Location,
    radiusKm: number,
    filters?: ActivityFilter
  ): ExtendedWeatherActivity[] {
    const cacheKey = `${userLocation.lat.toFixed(2)},${userLocation.lng.toFixed(2)}-${radiusKm}`;
    
    // Check cache
    if (this.locationCache.has(cacheKey) && !filters) {
      return this.locationCache.get(cacheKey)!;
    }

    let activities = this.activities.filter(activity => {
      if (!activity.location) return true; // Activities without location are always available
      const distance = calculateDistanceBetweenLocations(
        userLocation,
        activity.location
      );
      return distance <= radiusKm;
    });

    // Apply filters
    if (filters) {
      const searchResult = this.searchActivities(filters);
      const filteredIds = new Set(searchResult.activities.map(a => a.id));
      activities = activities.filter(a => filteredIds.has(a.id));
    }

    // Sort by distance
    activities.sort((a, b) => {
      if (!a.location && !b.location) return 0;
      if (!a.location) return 1;
      if (!b.location) return -1;
      
      const distA = calculateDistanceBetweenLocations(userLocation, a.location);
      const distB = calculateDistanceBetweenLocations(userLocation, b.location);
      return distA - distB;
    });

    // Cache result
    if (!filters) {
      this.locationCache.set(cacheKey, activities);
    }

    return activities;
  }

  /**
   * Get activities by season
   */
  getActivitiesBySeason(season: Season): ExtendedWeatherActivity[] {
    return this.activities.filter(a =>
      a.seasons.includes(season) || a.seasons.includes('year-round')
    );
  }

  /**
   * Get activity categories
   */
  getCategories(): string[] {
    const categories = new Set(this.activities.map(a => a.category));
    return Array.from(categories).sort();
  }

  /**
   * Get activity tags
   */
  getAllTags(): string[] {
    const tags = new Set<string>();
    for (const activity of this.activities) {
      if (activity.tags) {
        for (const tag of activity.tags) {
          tags.add(tag);
        }
      }
    }
    return Array.from(tags).sort();
  }

  // ============================================================================
  // Activity Initialization
  // ============================================================================

  /**
   * Initialize the activity database with pre-defined activities
   */
  private initializeActivities(): void {
    this.activities = [
      // ========================================================================
      // Outdoor Activities - Good Weather
      // ========================================================================
      
      {
        id: 'outdoor-hiking',
        activity: 'Hiking',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Explore local hiking trails and enjoy nature',
        indoor: false,
        category: 'outdoor',
        duration: '2-4 hours',
        durationMinutes: 180,
        cost: { min: 0, max: 20, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'moderate',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 5,
        tags: ['nature', 'exercise', 'trails', 'scenic'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 85,
        lastUpdated: new Date(),
      },
      {
        id: 'outdoor-biking',
        activity: 'Biking',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Ride bikes on scenic trails and bike paths',
        indoor: false,
        category: 'outdoor',
        duration: '1-3 hours',
        durationMinutes: 120,
        cost: { min: 0, max: 30, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 6,
        tags: ['exercise', 'trails', 'scenic', 'family'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 80,
        lastUpdated: new Date(),
      },
      {
        id: 'outdoor-beach',
        activity: 'Beach Day',
        weatherCondition: ['sunny', 'hot'],
        description: 'Enjoy sun, sand, and water at the beach',
        indoor: false,
        category: 'outdoor',
        duration: '4-8 hours',
        durationMinutes: 360,
        cost: { min: 0, max: 50, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['summer'],
        minAge: 0,
        tags: ['water', 'sun', 'swimming', 'family', 'relaxation'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible_paths'],
        popularity: 90,
        lastUpdated: new Date(),
      },
      {
        id: 'outdoor-park',
        activity: 'Park Visit',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Relax and play at local parks',
        indoor: false,
        category: 'outdoor',
        duration: '1-3 hours',
        durationMinutes: 120,
        cost: { min: 0, max: 10, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 0,
        tags: ['family', 'playground', 'picnic', 'relaxation'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible', 'accessible_restrooms'],
        popularity: 88,
        lastUpdated: new Date(),
      },
      {
        id: 'outdoor-botanical',
        activity: 'Botanical Garden Visit',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Explore beautiful gardens and plant collections',
        indoor: false,
        category: 'outdoor',
        duration: '2-3 hours',
        durationMinutes: 150,
        cost: { min: 10, max: 25, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 0,
        tags: ['nature', 'gardens', 'educational', 'photography'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible', 'guided_tours'],
        popularity: 75,
        lastUpdated: new Date(),
      },
      {
        id: 'outdoor-zoo',
        activity: 'Zoo Visit',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'See animals from around the world',
        indoor: false,
        category: 'outdoor',
        duration: '3-5 hours',
        durationMinutes: 240,
        cost: { min: 15, max: 40, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 0,
        tags: ['animals', 'family', 'educational', 'entertainment'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible', 'stroller_friendly', 'accessible_restrooms'],
        popularity: 92,
        lastUpdated: new Date(),
      },
      {
        id: 'outdoor-sports',
        activity: 'Outdoor Sports',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Play soccer, basketball, tennis, or other outdoor sports',
        indoor: false,
        category: 'outdoor',
        duration: '1-2 hours',
        durationMinutes: 90,
        cost: { min: 0, max: 20, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'moderate',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 8,
        tags: ['sports', 'exercise', 'team', 'competitive'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 70,
        lastUpdated: new Date(),
      },
      {
        id: 'outdoor-picnic',
        activity: 'Picnic',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Enjoy a meal outdoors in a scenic location',
        indoor: false,
        category: 'outdoor',
        duration: '1-3 hours',
        durationMinutes: 120,
        cost: { min: 0, max: 30, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 0,
        tags: ['food', 'family', 'relaxation', 'scenic'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 78,
        lastUpdated: new Date(),
      },
      {
        id: 'outdoor-fishing',
        activity: 'Fishing',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild', 'cloudy'],
        description: 'Cast a line at local lakes, rivers, or piers',
        indoor: false,
        category: 'outdoor',
        duration: '2-4 hours',
        durationMinutes: 180,
        cost: { min: 5, max: 50, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 5,
        tags: ['water', 'relaxation', 'nature', 'patience'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 60,
        lastUpdated: new Date(),
      },
      {
        id: 'outdoor-kayaking',
        activity: 'Kayaking',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Paddle through calm waters and explore waterways',
        indoor: false,
        category: 'outdoor',
        duration: '2-3 hours',
        durationMinutes: 150,
        cost: { min: 20, max: 60, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'moderate',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 8,
        tags: ['water', 'exercise', 'adventure', 'nature'],
        requiresReservation: true,
        accessibilityFeatures: [],
        popularity: 65,
        lastUpdated: new Date(),
      },
      {
        id: 'outdoor-outdoor-market',
        activity: 'Outdoor Market Visit',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Browse farmers markets, flea markets, and craft fairs',
        indoor: false,
        category: 'outdoor',
        duration: '1-2 hours',
        durationMinutes: 90,
        cost: { min: 0, max: 50, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 0,
        tags: ['shopping', 'food', 'local', 'community'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible'],
        popularity: 72,
        lastUpdated: new Date(),
      },

      // ========================================================================
      // Indoor Activities - Bad Weather
      // ========================================================================
      
      {
        id: 'indoor-museum',
        activity: 'Museum Visit',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Explore art, history, science, and culture at museums',
        indoor: true,
        category: 'culture',
        duration: '2-4 hours',
        durationMinutes: 180,
        cost: { min: 0, max: 30, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['year-round'],
        minAge: 0,
        tags: ['educational', 'culture', 'art', 'history', 'family'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible', 'audio_guides', 'accessible_restrooms'],
        popularity: 85,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-movie',
        activity: 'Movie Theater',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Watch the latest films in comfort',
        indoor: true,
        category: 'entertainment',
        duration: '2-3 hours',
        durationMinutes: 150,
        cost: { min: 10, max: 25, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['year-round'],
        minAge: 0,
        tags: ['entertainment', 'family', 'relaxation'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible', 'closed_captioning'],
        popularity: 82,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-shopping',
        activity: 'Shopping Mall',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Shop, dine, and entertain at indoor malls',
        indoor: true,
        category: 'shopping',
        duration: '2-4 hours',
        durationMinutes: 180,
        cost: { min: 0, max: 200, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['year-round'],
        minAge: 0,
        tags: ['shopping', 'food', 'entertainment', 'family'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible', 'accessible_restrooms', 'elevators'],
        popularity: 78,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-library',
        activity: 'Library Visit',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Browse books, attend events, and use resources at local libraries',
        indoor: true,
        category: 'education',
        duration: '1-3 hours',
        durationMinutes: 120,
        cost: { min: 0, max: 0, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['year-round'],
        minAge: 0,
        tags: ['education', 'books', 'free', 'family', 'quiet'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible', 'accessible_restrooms'],
        popularity: 65,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-bowling',
        activity: 'Bowling',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Roll strikes and have fun at the bowling alley',
        indoor: true,
        category: 'entertainment',
        duration: '1-2 hours',
        durationMinutes: 90,
        cost: { min: 10, max: 30, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['year-round'],
        minAge: 3,
        tags: ['entertainment', 'family', 'social', 'fun'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible', 'bumpers_available'],
        popularity: 70,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-escape-room',
        activity: 'Escape Room',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Solve puzzles and escape the room as a team',
        indoor: true,
        category: 'entertainment',
        duration: '1-2 hours',
        durationMinutes: 75,
        cost: { min: 25, max: 40, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'challenging',
        seasons: ['year-round'],
        minAge: 10,
        tags: ['puzzles', 'team', 'problem-solving', 'fun'],
        requiresReservation: true,
        accessibilityFeatures: [],
        popularity: 75,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-climbing',
        activity: 'Indoor Rock Climbing',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Climb walls of varying difficulty indoors',
        indoor: true,
        category: 'fitness',
        duration: '1-2 hours',
        durationMinutes: 90,
        cost: { min: 15, max: 35, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'moderate',
        seasons: ['year-round'],
        minAge: 6,
        tags: ['exercise', 'adventure', 'challenge', 'fitness'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 68,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-aquarium',
        activity: 'Aquarium Visit',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Explore marine life and underwater worlds',
        indoor: true,
        category: 'culture',
        duration: '2-3 hours',
        durationMinutes: 150,
        cost: { min: 15, max: 35, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['year-round'],
        minAge: 0,
        tags: ['animals', 'marine', 'educational', 'family'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible', 'accessible_restrooms'],
        popularity: 80,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-indoor-playground',
        activity: 'Indoor Playground',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Let kids play in safe indoor play areas',
        indoor: true,
        category: 'entertainment',
        duration: '1-3 hours',
        durationMinutes: 120,
        cost: { min: 10, max: 25, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['year-round'],
        minAge: 1,
        maxAge: 12,
        tags: ['kids', 'play', 'family', 'active'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible'],
        popularity: 85,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-art-gallery',
        activity: 'Art Gallery Visit',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'View contemporary and classic art exhibitions',
        indoor: true,
        category: 'culture',
        duration: '1-2 hours',
        durationMinutes: 90,
        cost: { min: 0, max: 20, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['year-round'],
        minAge: 0,
        tags: ['art', 'culture', 'educational', 'quiet'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible'],
        popularity: 60,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-cooking-class',
        activity: 'Cooking Class',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Learn to cook new cuisines and techniques',
        indoor: true,
        category: 'education',
        duration: '2-3 hours',
        durationMinutes: 150,
        cost: { min: 30, max: 100, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'moderate',
        seasons: ['year-round'],
        minAge: 8,
        tags: ['food', 'learning', 'hands-on', 'family'],
        requiresReservation: true,
        accessibilityFeatures: [],
        popularity: 65,
        lastUpdated: new Date(),
      },
      {
        id: 'indoor-spa',
        activity: 'Spa Day',
        weatherCondition: ['rainy', 'stormy', 'snowy', 'cold', 'hot', 'foggy', 'windy', 'cloudy', 'mild'],
        description: 'Relax and rejuvenate with spa treatments',
        indoor: true,
        category: 'wellness',
        duration: '2-4 hours',
        durationMinutes: 180,
        cost: { min: 50, max: 200, currency: 'USD' },
        familyFriendly: false,
        difficulty: 'easy',
        seasons: ['year-round'],
        minAge: 16,
        tags: ['relaxation', 'wellness', 'self-care', 'luxury'],
        requiresReservation: true,
        accessibilityFeatures: ['wheelchair_accessible'],
        popularity: 70,
        lastUpdated: new Date(),
      },

      // ========================================================================
      // Seasonal Activities
      // ========================================================================
      
      {
        id: 'seasonal-skiing',
        activity: 'Skiing/Snowboarding',
        weatherCondition: ['snowy', 'cold'],
        description: 'Hit the slopes for winter sports',
        indoor: false,
        category: 'outdoor',
        duration: '4-8 hours',
        durationMinutes: 360,
        cost: { min: 50, max: 150, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'challenging',
        seasons: ['winter'],
        minAge: 5,
        tags: ['winter', 'snow', 'sports', 'adventure', 'mountains'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 75,
        lastUpdated: new Date(),
      },
      {
        id: 'seasonal-ice-skating',
        activity: 'Ice Skating',
        weatherCondition: ['cold', 'snowy'],
        description: 'Glide on ice at outdoor or indoor rinks',
        indoor: false,
        category: 'outdoor',
        duration: '1-2 hours',
        durationMinutes: 90,
        cost: { min: 10, max: 25, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'moderate',
        seasons: ['winter'],
        minAge: 4,
        tags: ['winter', 'ice', 'family', 'exercise'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 72,
        lastUpdated: new Date(),
      },
      {
        id: 'seasonal-sledding',
        activity: 'Sledding',
        weatherCondition: ['snowy'],
        description: 'Slide down snowy hills on sleds',
        indoor: false,
        category: 'outdoor',
        duration: '1-3 hours',
        durationMinutes: 120,
        cost: { min: 0, max: 30, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['winter'],
        minAge: 3,
        tags: ['winter', 'snow', 'family', 'fun'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 78,
        lastUpdated: new Date(),
      },
      {
        id: 'seasonal-leaf-peeping',
        activity: 'Fall Foliage Viewing',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Enjoy beautiful autumn colors',
        indoor: false,
        category: 'outdoor',
        duration: '2-4 hours',
        durationMinutes: 180,
        cost: { min: 0, max: 20, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['fall'],
        minAge: 0,
        tags: ['nature', 'scenic', 'photography', 'fall'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 70,
        lastUpdated: new Date(),
      },
      {
        id: 'seasonal-pumpkin-patch',
        activity: 'Pumpkin Patch Visit',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Pick pumpkins and enjoy fall festivities',
        indoor: false,
        category: 'outdoor',
        duration: '1-3 hours',
        durationMinutes: 120,
        cost: { min: 5, max: 30, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['fall'],
        minAge: 0,
        tags: ['fall', 'family', 'farm', 'seasonal'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 75,
        lastUpdated: new Date(),
      },
      {
        id: 'seasonal-spring-flowers',
        activity: 'Spring Flower Viewing',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Visit cherry blossoms and spring gardens',
        indoor: false,
        category: 'outdoor',
        duration: '1-2 hours',
        durationMinutes: 90,
        cost: { min: 0, max: 15, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['spring'],
        minAge: 0,
        tags: ['nature', 'flowers', 'spring', 'photography'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible_paths'],
        popularity: 72,
        lastUpdated: new Date(),
      },
      {
        id: 'seasonal-summer-concert',
        activity: 'Outdoor Summer Concert',
        weatherCondition: ['sunny', 'partly-cloudy', 'mild'],
        description: 'Enjoy live music in parks and outdoor venues',
        indoor: false,
        category: 'entertainment',
        duration: '2-4 hours',
        durationMinutes: 180,
        cost: { min: 0, max: 100, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['summer'],
        minAge: 0,
        tags: ['music', 'outdoor', 'entertainment', 'summer'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible'],
        popularity: 80,
        lastUpdated: new Date(),
      },

      // ========================================================================
      // Weather-Specific Activities
      // ========================================================================
      
      {
        id: 'weather-rain-puddle-jumping',
        activity: 'Puddle Jumping',
        weatherCondition: ['rainy'],
        description: 'Fun activity for kids in light rain with proper gear',
        indoor: false,
        category: 'outdoor',
        duration: '30-60 minutes',
        durationMinutes: 45,
        cost: { min: 0, max: 0, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['spring', 'fall'],
        minAge: 2,
        maxAge: 12,
        tags: ['rain', 'kids', 'fun', 'outdoor'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 55,
        lastUpdated: new Date(),
      },
      {
        id: 'weather-hot-water-park',
        activity: 'Water Park',
        weatherCondition: ['hot', 'sunny'],
        description: 'Cool off with water slides and pools',
        indoor: false,
        category: 'outdoor',
        duration: '4-8 hours',
        durationMinutes: 360,
        cost: { min: 30, max: 80, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['summer'],
        minAge: 0,
        tags: ['water', 'fun', 'family', 'summer', 'cooling'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible', 'accessible_changing'],
        popularity: 88,
        lastUpdated: new Date(),
      },
      {
        id: 'weather-foggy-photography',
        activity: 'Foggy Day Photography',
        weatherCondition: ['foggy'],
        description: 'Capture atmospheric photos in the fog',
        indoor: false,
        category: 'culture',
        duration: '1-3 hours',
        durationMinutes: 120,
        cost: { min: 0, max: 0, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'moderate',
        seasons: ['year-round'],
        minAge: 8,
        tags: ['photography', 'art', 'nature', 'creative'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 45,
        lastUpdated: new Date(),
      },
      {
        id: 'weather-windy-kite-flying',
        activity: 'Kite Flying',
        weatherCondition: ['windy', 'partly-cloudy', 'sunny'],
        description: 'Fly kites in open spaces on windy days',
        indoor: false,
        category: 'outdoor',
        duration: '1-2 hours',
        durationMinutes: 90,
        cost: { min: 5, max: 20, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['spring', 'summer', 'fall'],
        minAge: 4,
        tags: ['wind', 'family', 'outdoor', 'fun'],
        requiresReservation: false,
        accessibilityFeatures: [],
        popularity: 60,
        lastUpdated: new Date(),
      },
      {
        id: 'weather-cold-hot-chocolate',
        activity: 'Cozy Cafe Visit',
        weatherCondition: ['cold', 'rainy', 'snowy', 'stormy'],
        description: 'Warm up with hot drinks and treats at a cozy cafe',
        indoor: true,
        category: 'food',
        duration: '1-2 hours',
        durationMinutes: 90,
        cost: { min: 5, max: 20, currency: 'USD' },
        familyFriendly: true,
        difficulty: 'easy',
        seasons: ['winter', 'fall'],
        minAge: 0,
        tags: ['food', 'warm', 'cozy', 'relaxation'],
        requiresReservation: false,
        accessibilityFeatures: ['wheelchair_accessible'],
        popularity: 75,
        lastUpdated: new Date(),
      },
    ];
  }
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Create a new ActivityDatabase instance
 */
export function createActivityDatabase(): ActivityDatabase {
  return new ActivityDatabase();
}

// ============================================================================
// Standalone Utility Functions
// ============================================================================

/**
 * Get current season based on date and hemisphere
 */
export function getCurrentSeason(date: Date = new Date(), hemisphere: 'northern' | 'southern' = 'northern'): Season {
  const month = date.getMonth() + 1; // 1-12
  
  let season: Season;
  if (month >= 3 && month <= 5) {
    season = 'spring';
  } else if (month >= 6 && month <= 8) {
    season = 'summer';
  } else if (month >= 9 && month <= 11) {
    season = 'fall';
  } else {
    season = 'winter';
  }
  
  // Reverse for southern hemisphere
  if (hemisphere === 'southern') {
    const seasonMap: Record<Season, Season> = {
      'spring': 'fall',
      'summer': 'winter',
      'fall': 'spring',
      'winter': 'summer',
      'year-round': 'year-round',
    };
    return seasonMap[season];
  }
  
  return season;
}

/**
 * Check if an activity is suitable for a given age
 */
export function isActivityAgeAppropriate(activity: ExtendedWeatherActivity, age: number): boolean {
  if (activity.minAge !== undefined && age < activity.minAge) {
    return false;
  }
  if (activity.maxAge !== undefined && age > activity.maxAge) {
    return false;
  }
  return true;
}

/**
 * Get activity cost estimate string
 */
export function getActivityCostString(activity: ExtendedWeatherActivity): string {
  if (!activity.cost) return 'Free';
  if (activity.cost.min === 0 && activity.cost.max === 0) return 'Free';
  if (activity.cost.min === activity.cost.max) {
    return `${activity.cost.currency} ${activity.cost.min}`;
  }
  return `${activity.cost.currency} ${activity.cost.min}-${activity.cost.max}`;
}
