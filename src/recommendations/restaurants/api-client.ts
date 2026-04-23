/**
 * Restaurants API Client
 * 
 * Integration with Google Places API for discovering restaurants.
 * Includes restaurant search by location and cuisine, rating and review data,
 * price level information, opening hours, photo URLs, pagination support,
 * rate limiting, caching, and error handling with fallbacks.
 * 
 * @module @casper/recommendations/restaurants/api-client
 */

import {
  Restaurant,
  CuisineType,
  PriceRange,
  Location,
  BusinessHours,
  WeeklyHours,
} from '../types';
import { apiConfig } from '../config';
import { calculateDistance } from '../utils/helpers';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

/**
 * Restaurant API client configuration
 */
export interface RestaurantsApiClientConfig {
  /** Google Places API key */
  apiKey: string;
  /** Request timeout in milliseconds */
  timeout: number;
  /** Maximum retry attempts */
  maxRetries: number;
  /** Cache TTL in milliseconds */
  cacheTtl: number;
  /** Rate limit: requests per minute */
  rateLimit: number;
}

/**
 * Default client configuration
 */
const DEFAULT_CONFIG: RestaurantsApiClientConfig = {
  apiKey: apiConfig.googlePlaces.apiKey || '',
  timeout: apiConfig.googlePlaces.timeout || 10000,
  maxRetries: apiConfig.googlePlaces.retries || 3,
  cacheTtl: 15 * 60 * 1000, // 15 minutes
  rateLimit: 60,
};

/**
 * Search parameters for restaurant queries
 */
export interface RestaurantSearchParams {
  /** Location to search near */
  location: Location;
  /** Search radius in meters */
  radius?: number;
  /** Cuisine type filter */
  cuisine?: CuisineType;
  /** Price level (0-4) */
  priceLevel?: number;
  /** Minimum rating filter */
  minRating?: number;
  /** Open now filter */
  openNow?: boolean;
  /** Page token for pagination */
  pageToken?: string;
}

/**
 * Google Places API response
 */
interface GooglePlacesResponse {
  results: Array<{
    place_id: string;
    name: string;
    formatted_address: string;
    geometry: {
      location: { lat: number; lng: number };
    };
    rating?: number;
    user_ratings_total?: number;
    price_level?: number;
    types: string[];
    opening_hours?: {
      open_now: boolean;
      weekday_text?: string[];
    };
    photos?: Array<{
      photo_reference: string;
      height: number;
      width: number;
    }>;
    website?: string;
    formatted_phone_number?: string;
  }>;
  next_page_token?: string;
  status: string;
  error_message?: string;
}

/**
 * Cache entry for restaurant data
 */
interface CacheEntry {
  data: Restaurant[];
  timestamp: number;
}

/**
 * Rate limiter state
 */
interface RateLimitState {
  requests: number[];
}

/**
 * Google Places API client for restaurant data
 */
export class RestaurantsApiClient {
  private config: RestaurantsApiClientConfig;
  private cache: Map<string, CacheEntry>;
  private rateLimit: RateLimitState;

  constructor(config?: Partial<RestaurantsApiClientConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...(config ?? {}) };
    this.cache = new Map();
    this.rateLimit = { requests: [] };
  }

  /**
   * Search for restaurants near a location
   */
  async search(params: RestaurantSearchParams): Promise<Restaurant[]> {
    const cacheKey = this.buildCacheKey(params);

    // Check cache
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.config.cacheTtl) {
      return cached.data;
    }

    // Check rate limit
    await this.checkRateLimit();

    // Make API request with retries
    let lastError: Error | null = null;
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      try {
        const response = await this.fetchRestaurants(params);
        const restaurants = this.parseResponse(response, params.location);

        // Cache results
        this.cache.set(cacheKey, {
          data: restaurants,
          timestamp: Date.now(),
        });

        return restaurants;
      } catch (error) {
        lastError = error as Error;
        if (attempt < this.config.maxRetries) {
          const delay = Math.pow(2, attempt) * 1000;
          await this.sleep(delay);
        }
      }
    }

    // Return fallback data on failure
    _logger.error('[RestaurantsAPI] All retries exhausted:', lastError);
    return this.getFallbackRestaurants(params.location);
  }

  /**
   * Get restaurant details by place ID
   */
  async getDetails(placeId: string): Promise<Restaurant | null> {
    try {
      const response = await this.fetchPlaceDetails(placeId);
      return this.parsePlaceDetails(response);
    } catch (error) {
      _logger.error('[RestaurantsAPI] Failed to fetch details:', error);
      return null;
    }
  }

  /**
   * Clear the cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Build cache key from search parameters
   */
  private buildCacheKey(params: RestaurantSearchParams): string {
    return `restaurants:${params.location.lat}:${params.location.lng}:${params.radius ?? 5000}:${params.cuisine ?? 'all'}:${params.priceLevel ?? 'all'}:${params.minRating ?? 'all'}`;
  }

  /**
   * Check rate limit
   */
  private async checkRateLimit(): Promise<void> {
    const now = Date.now();
    const oneMinuteAgo = now - 60 * 1000;

    // Remove old requests
    this.rateLimit.requests = this.rateLimit.requests.filter(
      (t) => t > oneMinuteAgo
    );

    if (this.rateLimit.requests.length >= this.config.rateLimit) {
      const waitTime = 60 * 1000 - (now - this.rateLimit.requests[0]);
      if (waitTime > 0) {
        await this.sleep(waitTime);
      }
    }

    this.rateLimit.requests.push(now);
  }

  /**
   * Fetch restaurants from Google Places API
   */
  private async fetchRestaurants(params: RestaurantSearchParams): Promise<GooglePlacesResponse> {
    const baseUrl = 'https://maps.googleapis.com/maps/api/place/textsearch/json';
    const query = this.buildQuery(params);

    const url = `${baseUrl}?${new URLSearchParams({
      query,
      location: `${params.location.lat},${params.location.lng}`,
      radius: String(params.radius ?? 5000),
      key: this.config.apiKey,
      ...(params.priceLevel !== undefined ? { pricelevel: String(params.priceLevel) } : {}),
      ...(params.minRating !== undefined ? { minrating: String(params.minRating) } : {}),
      ...(params.openNow ? { opennow: 'true' } : {}),
      ...(params.pageToken ? { pagetoken: params.pageToken } : {}),
    })}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json() as GooglePlacesResponse;

      if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
        throw new Error(`Google Places API error: ${data.status} - ${data.error_message}`);
      }

      return data;
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }

  /**
   * Fetch place details from Google Places API
   */
  private async fetchPlaceDetails(placeId: string): Promise<any> {
    const baseUrl = 'https://maps.googleapis.com/maps/api/place/details/json';
    const url = `${baseUrl}?${new URLSearchParams({
      place_id: placeId,
      key: this.config.apiKey,
      fields: 'name,formatted_address,geometry,rating,user_ratings_total,price_level,types,opening_hours,photos,website,formatted_phone_number',
    })}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Build search query from parameters
   */
  private buildQuery(params: RestaurantSearchParams): string {
    let query = 'restaurant';
    if (params.cuisine) {
      query += ` ${params.cuisine}`;
    }
    return query;
  }

  /**
   * Parse Google Places API response to Restaurant objects
   */
  private parseResponse(response: GooglePlacesResponse, searchLocation: Location): Restaurant[] {
    if (!response.results) return [];

    return response.results
      .filter((r) => r.types.includes('restaurant') || r.types.includes('food'))
      .map((r) => ({
        id: r.place_id,
        name: r.name,
        cuisine: this.extractCuisineTypes(r.types),
        rating: r.rating ?? 0,
        reviewCount: r.user_ratings_total ?? 0,
        priceRange: this.parsePriceLevel(r.price_level),
        location: {
          lat: r.geometry.location.lat,
          lng: r.geometry.location.lng,
          city: searchLocation.city,
          state: searchLocation.state,
          country: searchLocation.country,
          timezone: searchLocation.timezone,
          address: r.formatted_address,
        },
        hours: this.parseOpeningHours(r.opening_hours?.weekday_text),
        website: r.website,
        phone: r.formatted_phone_number,
        imageUrl: r.photos?.[0]
          ? `https://maps.googleapis.com/maps/api/place/photo?maxwidth=400&photoreference=${r.photos[0].photo_reference}&key=${this.config.apiKey}`
          : undefined,
        familyFriendly: r.rating !== undefined && r.rating >= 4.0,
      }));
  }

  /**
   * Parse place details response to Restaurant object
   */
  private parsePlaceDetails(response: any): Restaurant | null {
    if (response.status !== 'OK' || !response.result) return null;

    const r = response.result;
    return {
      id: r.place_id,
      name: r.name,
      cuisine: this.extractCuisineTypes(r.types),
      rating: r.rating ?? 0,
      reviewCount: r.user_ratings_total ?? 0,
      priceRange: this.parsePriceLevel(r.price_level),
      location: {
        lat: r.geometry.location.lat,
        lng: r.geometry.location.lng,
        city: '',
        state: '',
        country: '',
        timezone: '',
        address: r.formatted_address,
      },
      hours: this.parseOpeningHours(r.opening_hours?.weekday_text),
      website: r.website,
      phone: r.formatted_phone_number,
      imageUrl: r.photos?.[0]
        ? `https://maps.googleapis.com/maps/api/place/photo?maxwidth=400&photoreference=${r.photos[0].photo_reference}&key=${this.config.apiKey}`
        : undefined,
      familyFriendly: r.rating !== undefined && r.rating >= 4.0,
    };
  }

  /**
   * Extract cuisine types from Google Places types
   */
  private extractCuisineTypes(types: string[]): CuisineType[] {
    const cuisineMap: Record<string, CuisineType> = {
      italian_restaurant: CuisineType.ITALIAN,
      mexican_restaurant: CuisineType.MEXICAN,
      chinese_restaurant: CuisineType.CHINESE,
      japanese_restaurant: CuisineType.JAPANESE,
      american_restaurant: CuisineType.AMERICAN,
      indian_restaurant: CuisineType.INDIAN,
      thai_restaurant: CuisineType.THAI,
      mediterranean_restaurant: CuisineType.MEDITERRANEAN,
      french_restaurant: CuisineType.FRENCH,
      korean_restaurant: CuisineType.KOREAN,
      vietnamese_restaurant: CuisineType.VIETNAMESE,
      greek_restaurant: CuisineType.GREEK,
      spanish_restaurant: CuisineType.SPANISH,
    };

    const cuisines: CuisineType[] = [];
    for (const type of types) {
      if (cuisineMap[type]) {
        cuisines.push(cuisineMap[type]);
      }
    }

    return cuisines.length > 0 ? cuisines : [CuisineType.OTHER];
  }

  /**
   * Parse price level to PriceRange
   */
  private parsePriceLevel(priceLevel?: number): PriceRange {
    switch (priceLevel) {
      case 0:
      case 1:
        return PriceRange.LOW;
      case 2:
        return PriceRange.MEDIUM;
      case 3:
        return PriceRange.HIGH;
      case 4:
        return PriceRange.LUXURY;
      default:
        return PriceRange.MEDIUM;
    }
  }

  /**
   * Parse opening hours from weekday text
   */
  private parseOpeningHours(weekdayText?: string[]): WeeklyHours | undefined {
    if (!weekdayText || weekdayText.length === 0) return undefined;

    const dayMap: Record<string, keyof WeeklyHours> = {
      Monday: 'monday',
      Tuesday: 'tuesday',
      Wednesday: 'wednesday',
      Thursday: 'thursday',
      Friday: 'friday',
      Saturday: 'saturday',
      Sunday: 'sunday',
    };

    const hours: WeeklyHours = {};
    for (const text of weekdayText) {
      const match = text.match(/^(\w+):\s*(.+)$/);
      if (match) {
        const day = dayMap[match[1]];
        if (day) {
          const timeMatch = match[2].match(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/);
          if (timeMatch) {
            hours[day] = {
              open: timeMatch[1],
              close: timeMatch[2],
            };
          }
        }
      }
    }

    return Object.keys(hours).length > 0 ? hours : undefined;
  }

  /**
   * Get fallback restaurant data
   */
  private getFallbackRestaurants(location: Location): Restaurant[] {
    _logger.warn('[RestaurantsAPI] Using fallback restaurant data');
    return [
      {
        id: 'fallback-restaurant-1',
        name: 'Local Family Restaurant',
        cuisine: [CuisineType.AMERICAN],
        rating: 4.2,
        reviewCount: 150,
        priceRange: PriceRange.MEDIUM,
        location: {
          ...location,
          address: '123 Main St',
        },
        familyFriendly: true,
      },
      {
        id: 'fallback-restaurant-2',
        name: 'Quick Bite Cafe',
        cuisine: [CuisineType.ITALIAN],
        rating: 4.0,
        reviewCount: 85,
        priceRange: PriceRange.LOW,
        location: {
          ...location,
          address: '456 Oak Ave',
        },
        familyFriendly: true,
      },
    ];
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/**
 * Factory function to create a restaurants API client
 */
export function createRestaurantsApiClient(
  config?: Partial<RestaurantsApiClientConfig>
): RestaurantsApiClient {
  return new RestaurantsApiClient(config);
}
