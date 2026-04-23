/**
 * Local Recommendations Engine - Utility Helper Functions
 * 
 * Utility functions for distance calculation, location validation,
 * price formatting, weather normalization, and other common operations.
 */

import {
  Location,
  WeatherCondition,
  PriceRange,
  Restaurant,
  LocalEvent,
  LocalBusiness,
  Recommendation,
  RecommendationType,
} from '../types';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

// ============================================================================
// Distance Calculation (Haversine Formula)
// ============================================================================

/**
 * Calculate the great-circle distance between two points on Earth
 * using the Haversine formula.
 * 
 * @param lat1 - Latitude of point 1 in degrees
 * @param lon1 - Longitude of point 1 in degrees
 * @param lat2 - Latitude of point 2 in degrees
 * @param lon2 - Longitude of point 2 in degrees
 * @returns Distance in kilometers
 * 
 * @example
 * ```typescript
 * const distance = calculateDistance(40.7128, -74.0060, 34.0522, -118.2437);
 * _logger.info(distance); // ~3944 km (NYC to LA)
 * ```
 */
export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in kilometers
  
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
    Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  
  return R * c;
}

/**
 * Calculate distance between two Location objects
 * 
 * @param loc1 - First location
 * @param loc2 - Second location
 * @returns Distance in kilometers
 */
export function calculateDistanceBetweenLocations(loc1: Location, loc2: Location): number {
  return calculateDistance(loc1.lat, loc1.lng, loc2.lat, loc2.lng);
}

/**
 * Convert degrees to radians
 */
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Convert radians to degrees
 */
function toDegrees(radians: number): number {
  return radians * (180 / Math.PI);
}

// ============================================================================
// Location Validation
// ============================================================================

/**
 * Validate a location object
 * 
 * @param location - Location to validate
 * @returns Object with validation result and any errors
 * 
 * @example
 * ```typescript
 * const result = validateLocation({ lat: 40.7128, lng: -74.0060, city: 'NYC', state: 'NY', country: 'US', timezone: 'America/New_York' });
 * _logger.info(result.valid); // true
 * ```
 */
export function validateLocation(location: Partial<Location>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  // Validate latitude
  if (location.lat === undefined || location.lat === null) {
    errors.push('Latitude is required');
  } else if (typeof location.lat !== 'number' || isNaN(location.lat)) {
    errors.push('Latitude must be a number');
  } else if (location.lat < -90 || location.lat > 90) {
    errors.push('Latitude must be between -90 and 90');
  }
  
  // Validate longitude
  if (location.lng === undefined || location.lng === null) {
    errors.push('Longitude is required');
  } else if (typeof location.lng !== 'number' || isNaN(location.lng)) {
    errors.push('Longitude must be a number');
  } else if (location.lng < -180 || location.lng > 180) {
    errors.push('Longitude must be between -180 and 180');
  }
  
  // Validate city
  if (!location.city || typeof location.city !== 'string' || location.city.trim() === '') {
    errors.push('City is required');
  }
  
  // Validate state
  if (!location.state || typeof location.state !== 'string' || location.state.trim() === '') {
    errors.push('State is required');
  }
  
  // Validate country
  if (!location.country || typeof location.country !== 'string' || location.country.trim() === '') {
    errors.push('Country is required');
  }
  
  // Validate timezone
  if (!location.timezone || typeof location.timezone !== 'string' || location.timezone.trim() === '') {
    errors.push('Timezone is required');
  }
  
  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Check if a location is within a given radius of another location
 * 
 * @param location - Location to check
 * @param center - Center location
 * @param radiusKm - Radius in kilometers
 * @returns True if location is within radius
 */
export function isWithinRadius(
  location: Location,
  center: Location,
  radiusKm: number
): boolean {
  const distance = calculateDistanceBetweenLocations(location, center);
  return distance <= radiusKm;
}

/**
 * Format a location as a readable string
 * 
 * @param location - Location to format
 * @returns Formatted location string
 */
export function formatLocation(location: Location): string {
  const parts = [location.city, location.state, location.country].filter(Boolean);
  return parts.join(', ');
}

// ============================================================================
// Price Range Formatting
// ============================================================================

/**
 * Convert PriceRange enum to dollar sign representation
 * 
 * @param priceRange - Price range enum value
 * @returns Dollar sign string (e.g., '$', '$$', '$$$', '$$$$')
 * 
 * @example
 * ```typescript
 * formatPriceRange(PriceRange.LOW);    // '$'
 * formatPriceRange(PriceRange.MEDIUM); // '$$'
 * formatPriceRange(PriceRange.HIGH);   // '$$$'
 * formatPriceRange(PriceRange.LUXURY); // '$$$$'
 * ```
 */
export function formatPriceRange(priceRange: PriceRange): string {
  const priceSymbols: Record<PriceRange, string> = {
    [PriceRange.LOW]: '$',
    [PriceRange.MEDIUM]: '$$',
    [PriceRange.HIGH]: '$$$',
    [PriceRange.LUXURY]: '$$$$',
  };
  
  return priceSymbols[priceRange];
}

/**
 * Parse dollar sign string to PriceRange enum
 * 
 * @param priceString - Dollar sign string (e.g., '$', '$$')
 * @returns PriceRange enum value or undefined
 */
export function parsePriceRange(priceString: string): PriceRange | undefined {
  const priceMap: Record<string, PriceRange> = {
    '$': PriceRange.LOW,
    '$$': PriceRange.MEDIUM,
    '$$$': PriceRange.HIGH,
    '$$$$': PriceRange.LUXURY,
  };
  
  return priceMap[priceString];
}

/**
 * Estimate numeric price range from PriceRange enum
 * 
 * @param priceRange - Price range enum value
 * @param currency - Currency code (default: 'USD')
 * @returns Estimated price range in the given currency
 */
export function estimatePriceRange(
  priceRange: PriceRange,
  currency: string = 'USD'
): { min: number; max: number; currency: string } {
  // These are rough estimates for a meal for one person
  const priceEstimates: Record<PriceRange, { min: number; max: number }> = {
    [PriceRange.LOW]: { min: 5, max: 15 },
    [PriceRange.MEDIUM]: { min: 15, max: 35 },
    [PriceRange.HIGH]: { min: 35, max: 75 },
    [PriceRange.LUXURY]: { min: 75, max: 200 },
  };
  
  return {
    ...priceEstimates[priceRange],
    currency,
  };
}

// ============================================================================
// Weather Condition Normalization
// ============================================================================

/**
 * Normalize raw weather condition string to standardized WeatherCondition enum
 * 
 * @param condition - Raw weather condition string
 * @returns Normalized WeatherCondition
 * 
 * @example
 * ```typescript
 * normalizeWeatherCondition('Clear');           // 'sunny'
 * normalizeWeatherCondition('Partly Cloudy');   // 'partly-cloudy'
 * normalizeWeatherCondition('Thunderstorm');    // 'stormy'
 * ```
 */
export function normalizeWeatherCondition(condition: string): WeatherCondition {
  const normalized = condition.toLowerCase().trim();
  
  // Sunny/Clear conditions
  if (['clear', 'sunny', 'sunshine', 'bright'].some(c => normalized.includes(c))) {
    return 'sunny';
  }
  
  // Partly cloudy
  if (['partly cloudy', 'partly sunny', 'mostly sunny', 'partly clear'].some(c => normalized.includes(c))) {
    return 'partly-cloudy';
  }
  
  // Cloudy
  if (['cloudy', 'overcast', 'clouds', 'gloomy'].some(c => normalized.includes(c))) {
    return 'cloudy';
  }
  
  // Rainy
  if (['rain', 'rainy', 'drizzle', 'shower', 'precipitation'].some(c => normalized.includes(c))) {
    return 'rainy';
  }
  
  // Stormy
  if (['storm', 'thunder', 'lightning', 'severe', 'tornado', 'hurricane'].some(c => normalized.includes(c))) {
    return 'stormy';
  }
  
  // Snowy
  if (['snow', 'snowy', 'blizzard', 'sleet', 'hail', 'flurries'].some(c => normalized.includes(c))) {
    return 'snowy';
  }
  
  // Foggy
  if (['fog', 'foggy', 'mist', 'haze', 'smog'].some(c => normalized.includes(c))) {
    return 'foggy';
  }
  
  // Windy
  if (['wind', 'windy', 'breezy', 'gusty'].some(c => normalized.includes(c))) {
    return 'windy';
  }
  
  // Temperature-based conditions
  const tempMatch = normalized.match(/(-?\d+)/);
  if (tempMatch) {
    const temp = parseInt(tempMatch[1], 10);
    if (temp >= 35) return 'hot';
    if (temp <= 0) return 'cold';
  }
  
  // Default to mild
  return 'mild';
}

/**
 * Get weather condition description for display
 * 
 * @param condition - WeatherCondition enum value
 * @returns Human-readable description
 */
export function getWeatherDescription(condition: WeatherCondition): string {
  const descriptions: Record<WeatherCondition, string> = {
    'sunny': 'Clear skies with plenty of sunshine',
    'partly-cloudy': 'Mix of sun and clouds',
    'cloudy': 'Overcast with limited sunshine',
    'rainy': 'Rain expected, bring an umbrella',
    'stormy': 'Stormy weather, seek shelter',
    'snowy': 'Snow falling, dress warmly',
    'foggy': 'Reduced visibility due to fog',
    'windy': 'Strong winds expected',
    'hot': 'Very warm temperatures, stay hydrated',
    'cold': 'Cold temperatures, bundle up',
    'mild': 'Pleasant weather conditions',
  };
  
  return descriptions[condition];
}

/**
 * Determine if weather is suitable for outdoor activities
 * 
 * @param condition - WeatherCondition enum value
 * @returns True if weather is good for outdoors
 */
export function isGoodOutdoorWeather(condition: WeatherCondition): boolean {
  const goodConditions: WeatherCondition[] = [
    'sunny',
    'partly-cloudy',
    'mild',
  ];
  
  return goodConditions.includes(condition);
}

// ============================================================================
// Recommendation Helpers
// ============================================================================

/**
 * Generate a unique recommendation ID
 * 
 * @param type - Recommendation type
 * @param itemId - ID of the recommended item
 * @returns Unique recommendation ID
 */
export function generateRecommendationId(type: RecommendationType, itemId: string): string {
  const timestamp = Date.now().toString(36);
  const typePrefix = type.substring(0, 3).toUpperCase();
  return `${typePrefix}-${itemId}-${timestamp}`;
}

/**
 * Calculate recommendation score based on multiple factors
 * 
 * @param options - Scoring options
 * @returns Score between 0 and 100
 */
export function calculateRecommendationScore(options: {
  distance: number;
  distanceWeight: number;
  rating: number;
  ratingWeight: number;
  priceMatch: number;
  priceWeight: number;
  relevanceMatch: number;
  relevanceWeight: number;
  maxDistance: number;
}): number {
  const {
    distance,
    distanceWeight,
    rating,
    ratingWeight,
    priceMatch,
    priceWeight,
    relevanceMatch,
    relevanceWeight,
    maxDistance,
  } = options;
  
  // Distance score (closer is better, exponential decay)
  const distanceScore = Math.max(0, 100 * Math.exp(-distance / (maxDistance / 2)));
  
  // Rating score (0-5 scale to 0-100)
  const ratingScore = (rating / 5) * 100;
  
  // Price match score (already 0-100)
  const priceScore = priceMatch;
  
  // Relevance match score (already 0-100)
  const relevanceScore = relevanceMatch;
  
  // Weighted average
  const totalWeight = distanceWeight + ratingWeight + priceWeight + relevanceWeight;
  const score = (
    distanceScore * distanceWeight +
    ratingScore * ratingWeight +
    priceScore * priceWeight +
    relevanceScore * relevanceWeight
  ) / totalWeight;
  
  // Clamp to 0-100
  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Generate a reason string for a recommendation
 * 
 * @param item - Recommended item
 * @param type - Recommendation type
 * @param score - Recommendation score
 * @param distance - Distance in km
 * @returns Human-readable reason
 */
export function generateRecommendationReason(
  item: Restaurant | LocalEvent | LocalBusiness,
  type: RecommendationType,
  score: number,
  distance: number
): string {
  const distanceStr = distance < 1 ? `${Math.round(distance * 1000)}m` : `${distance.toFixed(1)}km`;
  
  if ('rating' in item) {
    const rating = (item as Restaurant | LocalBusiness).rating;
    return `Highly rated (${rating}/5) ${type.replace('_', ' ').toLowerCase()} just ${distanceStr} away`;
  }
  
  if ('familyFriendly' in item) {
    const event = item as LocalEvent;
    return event.familyFriendly
      ? `Family-friendly event ${distanceStr} away`
      : `Interesting event ${distanceStr} away`;
  }
  
  return `Recommended ${type.replace('_', ' ').toLowerCase()} ${distanceStr} away`;
}

// ============================================================================
// Sorting and Filtering Helpers
// ============================================================================

/**
 * Sort recommendations by score (descending)
 * 
 * @param recommendations - Array of recommendations
 * @returns Sorted array (new array, original unchanged)
 */
export function sortByScore<T>(recommendations: Recommendation<T>[]): Recommendation<T>[] {
  return [...recommendations].sort((a, b) => b.score - a.score);
}

/**
 * Sort recommendations by distance (ascending)
 * 
 * @param recommendations - Array of recommendations
 * @returns Sorted array (new array, original unchanged)
 */
export function sortByDistance<T>(recommendations: Recommendation<T>[]): Recommendation<T>[] {
  return [...recommendations].sort((a, b) => a.distance - b.distance);
}

/**
 * Filter recommendations by minimum score
 * 
 * @param recommendations - Array of recommendations
 * @param minScore - Minimum score threshold
 * @returns Filtered array
 */
export function filterByMinScore<T>(
  recommendations: Recommendation<T>[],
  minScore: number
): Recommendation<T>[] {
  return recommendations.filter(r => r.score >= minScore);
}

/**
 * Filter recommendations by maximum distance
 * 
 * @param recommendations - Array of recommendations
 * @param maxDistance - Maximum distance in km
 * @returns Filtered array
 */
export function filterByMaxDistance<T>(
  recommendations: Recommendation<T>[],
  maxDistance: number
): Recommendation<T>[] {
  return recommendations.filter(r => r.distance <= maxDistance);
}

/**
 * Filter recommendations by type
 * 
 * @param recommendations - Array of recommendations
 * @param types - Array of recommendation types to include
 * @returns Filtered array
 */
export function filterByType<T>(
  recommendations: Recommendation<T>[],
  types: RecommendationType[]
): Recommendation<T>[] {
  return recommendations.filter(r => types.includes(r.type));
}

// ============================================================================
// Time and Date Helpers
// ============================================================================

/**
 * Check if a business is currently open
 * 
 * @param hours - Weekly hours
 * @param date - Date to check (defaults to now)
 * @returns True if business is open
 */
export function isBusinessOpen(
  hours: import('../types').WeeklyHours | undefined,
  date: Date = new Date()
): boolean {
  if (!hours) return true; // Assume open if no hours specified
  
  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
  const dayName = dayNames[date.getDay()];
  const dayHours = hours[dayName];
  
  if (!dayHours) return false; // Closed on this day
  
  const currentTime = date.toTimeString().slice(0, 5); // Format: "HH:MM"
  
  return currentTime >= dayHours.open && currentTime <= dayHours.close;
}

/**
 * Get the current day of the week as a lowercase string
 */
export function getCurrentDayName(): 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' {
  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
  return dayNames[new Date().getDay()];
}

// ============================================================================
// String Formatting Helpers
// ============================================================================

/**
 * Truncate a string to a maximum length with ellipsis
 * 
 * @param str - String to truncate
 * @param maxLength - Maximum length
 * @returns Truncated string
 */
export function truncateString(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + '...';
}

/**
 * Capitalize the first letter of a string
 * 
 * @param str - String to capitalize
 * @returns Capitalized string
 */
export function capitalize(str: string): string {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Convert a string to title case
 * 
 * @param str - String to convert
 * @returns Title case string
 */
export function toTitleCase(str: string): string {
  return str
    .replace(/_/g, ' ')
    .replace(/-/g, ' ')
    .split(' ')
    .map(word => capitalize(word.toLowerCase()))
    .join(' ');
}

// ============================================================================
// Array Helpers
// ============================================================================

/**
 * Remove duplicates from an array based on a key function
 * 
 * @param array - Array to deduplicate
 * @param keyFn - Function to extract the key for comparison
 * @returns Deduplicated array
 */
export function uniqueBy<T>(array: T[], keyFn: (item: T) => string | number): T[] {
  const seen = new Set<string | number>();
  return array.filter(item => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Shuffle an array (Fisher-Yates algorithm)
 * 
 * @param array - Array to shuffle
 * @returns New shuffled array
 */
export function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Get a random element from an array
 * 
 * @param array - Array to sample from
 * @returns Random element or undefined if array is empty
 */
export function randomElement<T>(array: T[]): T | undefined {
  if (array.length === 0) return undefined;
  return array[Math.floor(Math.random() * array.length)];
}

/**
 * Chunk an array into smaller arrays
 * 
 * @param array - Array to chunk
 * @param size - Size of each chunk
 * @returns Array of chunks
 */
export function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}
