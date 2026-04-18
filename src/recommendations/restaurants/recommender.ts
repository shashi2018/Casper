/**
 * Restaurant Recommendation Engine
 * 
 * Scores and recommends restaurants based on user preferences,
 * cuisine matching, rating, price range, distance, and family-friendly filtering.
 * 
 * @module @casper/recommendations/restaurants/recommender
 */

import {
  Restaurant,
  CuisineType,
  UserPreferences,
  PriceRange,
  Recommendation,
  RecommendationType,
  RelevanceFactor,
} from '../types';
import { calculateDistance, sortByScore, filterByMinScore, isBusinessOpen } from '../utils/helpers';
import { cuisineWeights } from '../config';

/**
 * Restaurant scoring configuration
 */
export interface RestaurantScoringConfig {
  /** Weight for cuisine preference matching (0-1) */
  cuisineWeight: number;
  /** Weight for rating scoring (0-1) */
  ratingWeight: number;
  /** Weight for distance scoring (0-1) */
  distanceWeight: number;
  /** Weight for price range matching (0-1) */
  priceWeight: number;
  /** Weight for family-friendly bonus (0-1) */
  familyFriendlyWeight: number;
  /** Maximum distance for scoring (km) */
  maxDistance: number;
  /** Minimum score threshold (0-100) */
  minScore: number;
  /** Family mode enabled */
  familyMode: boolean;
  /** Only show open restaurants */
  openNowOnly: boolean;
}

/**
 * Default restaurant scoring configuration
 */
export const DEFAULT_RESTAURANT_SCORING_CONFIG: RestaurantScoringConfig = {
  cuisineWeight: 0.30,
  ratingWeight: 0.25,
  distanceWeight: 0.20,
  priceWeight: 0.15,
  familyFriendlyWeight: 0.10,
  maxDistance: 25,
  minScore: 30,
  familyMode: false,
  openNowOnly: false,
};

/**
 * Restaurant filter options
 */
export interface RestaurantFilterOptions {
  /** Filter by cuisine types */
  cuisines?: CuisineType[];
  /** Filter by price range */
  priceRanges?: PriceRange[];
  /** Family-friendly only */
  familyFriendlyOnly?: boolean;
  /** Maximum distance (km) */
  maxDistance?: number;
  /** Minimum rating */
  minRating?: number;
  /** Open now only */
  openNowOnly?: boolean;
  /** Minimum score threshold */
  minScore?: number;
}

/**
 * Scored restaurant result
 */
export interface ScoredRestaurant {
  restaurant: Restaurant;
  score: number;
  distance: number;
  reasons: string[];
  relevanceFactors: RelevanceFactor[];
  isOpen: boolean;
}

/**
 * Restaurant recommendation engine
 */
export class RestaurantRecommender {
  private config: RestaurantScoringConfig;

  constructor(config?: Partial<RestaurantScoringConfig>) {
    this.config = { ...DEFAULT_RESTAURANT_SCORING_CONFIG, ...(config ?? {}) };
  }

  /**
   * Score and recommend restaurants based on user preferences
   */
  scoreAndRecommend(
    restaurants: Restaurant[],
    userLocation: { lat: number; lng: number },
    preferences?: UserPreferences,
    options?: RestaurantFilterOptions
  ): ScoredRestaurant[] {
    const filterOptions = options ?? {};
    const maxDistance = filterOptions.maxDistance ?? this.config.maxDistance;
    const minScore = filterOptions.minScore ?? this.config.minScore;
    const familyMode = filterOptions.familyFriendlyOnly ?? this.config.familyMode ?? (preferences?.hasChildren ?? false);
    const openNowOnly = filterOptions.openNowOnly ?? this.config.openNowOnly;

    // Apply filters first
    let filteredRestaurants = this.applyFilters(restaurants, filterOptions, familyMode, openNowOnly);

    // Score each restaurant
    const scoredRestaurants: ScoredRestaurant[] = filteredRestaurants.map((restaurant) => {
      const distance = calculateDistance(
        userLocation.lat,
        userLocation.lng,
        restaurant.location.lat,
        restaurant.location.lng
      );

      const cuisineScore = this.calculateCuisineScore(restaurant.cuisine, preferences);
      const ratingScore = this.calculateRatingScore(restaurant.rating);
      const distanceScore = this.calculateDistanceScore(distance, maxDistance);
      const priceScore = this.calculatePriceScore(restaurant.priceRange, preferences);
      const familyFriendlyBonus = familyMode && restaurant.familyFriendly ? 1 : 0;

      const totalScore =
        cuisineScore * this.config.cuisineWeight * 100 +
        ratingScore * this.config.ratingWeight * 100 +
        distanceScore * this.config.distanceWeight * 100 +
        priceScore * this.config.priceWeight * 100 +
        familyFriendlyBonus * this.config.familyFriendlyWeight * 100;

      const isOpen = isBusinessOpen(restaurant.hours);

      const relevanceFactors = this.generateRelevanceFactors(
        restaurant,
        cuisineScore,
        ratingScore,
        distanceScore,
        priceScore,
        familyFriendlyBonus
      );

      const reasons = relevanceFactors.map((r) => r.description);

      return {
        restaurant,
        score: Math.round(Math.min(Math.max(totalScore, 0), 100)),
        distance: Math.round(distance * 10) / 10,
        reasons,
        relevanceFactors,
        isOpen,
      };
    });

    // Filter by minimum score
    const recommendations = this.toRecommendations(scoredRestaurants);
    const filteredByScore = filterByMinScore(recommendations, minScore);

    // Sort by score descending
    const sorted = sortByScore(filteredByScore);

    // Convert back to ScoredRestaurant
    return sorted.map((s) => ({
      restaurant: s.item as Restaurant,
      score: s.score,
      distance: s.distance,
      reasons: s.relevanceFactors.map((r) => r.description),
      relevanceFactors: s.relevanceFactors,
      isOpen: isBusinessOpen((s.item as Restaurant).hours),
    }));
  }

  /**
   * Convert scored restaurants to recommendations
   */
  toRecommendations(scoredRestaurants: ScoredRestaurant[]): Recommendation<Restaurant>[] {
    return scoredRestaurants.map((scored) => ({
      id: `rest_${scored.restaurant.id}_${Date.now()}`,
      type: RecommendationType.RESTAURANT,
      item: scored.restaurant,
      score: scored.score,
      reason: scored.reasons.join('. '),
      distance: scored.distance,
      distanceUnit: 'km' as const,
      relevanceFactors: scored.relevanceFactors,
    }));
  }

  /**
   * Apply filters to restaurants
   */
  private applyFilters(
    restaurants: Restaurant[],
    options: RestaurantFilterOptions,
    familyMode: boolean,
    openNowOnly: boolean
  ): Restaurant[] {
    let filtered = [...restaurants];

    if (options.cuisines && options.cuisines.length > 0) {
      filtered = filtered.filter((r) =>
        r.cuisine.some((c) => options.cuisines!.includes(c))
      );
    }

    if (options.priceRanges && options.priceRanges.length > 0) {
      filtered = filtered.filter((r) => options.priceRanges!.includes(r.priceRange));
    }

    if (familyMode || options.familyFriendlyOnly) {
      filtered = filtered.filter((r) => r.familyFriendly);
    }

    if (options.minRating !== undefined) {
      filtered = filtered.filter((r) => r.rating >= options.minRating!);
    }

    if (openNowOnly) {
      filtered = filtered.filter((r) => isBusinessOpen(r.hours));
    }

    return filtered;
  }

  /**
   * Calculate cuisine preference score
   */
  private calculateCuisineScore(cuisines: CuisineType[], preferences?: UserPreferences): number {
    if (!preferences || !preferences.preferredCuisines || preferences.preferredCuisines.length === 0) {
      // Use default cuisine weights
      const maxWeight = Math.max(...Object.values(cuisineWeights));
      const avgWeight = cuisines.reduce((sum, c) => sum + (cuisineWeights[c] ?? 0.5), 0) / cuisines.length;
      return avgWeight / maxWeight;
    }

    // Check for cuisine matches
    const matches = cuisines.filter((c) => preferences.preferredCuisines!.includes(c));
    if (matches.length > 0) {
      return 0.8 + (matches.length / cuisines.length) * 0.2;
    }

    return 0.3;
  }

  /**
   * Calculate rating score (0-1)
   */
  private calculateRatingScore(rating: number): number {
    if (rating <= 0) return 0;
    if (rating >= 5) return 1;
    return rating / 5;
  }

  /**
   * Calculate distance score (0-1, closer is better)
   */
  private calculateDistanceScore(distance: number, maxDistance: number): number {
    if (distance <= 0) return 1;
    if (distance >= maxDistance) return 0;
    return 1 - distance / maxDistance;
  }

  /**
   * Calculate price range match score
   */
  private calculatePriceScore(priceRange: PriceRange, preferences?: UserPreferences): number {
    if (!preferences?.priceRangePreference || preferences.priceRangePreference.length === 0) {
      return 0.5;
    }

    if (preferences.priceRangePreference.includes(priceRange)) {
      return 1;
    }

    const priceOrder = [PriceRange.LOW, PriceRange.MEDIUM, PriceRange.HIGH, PriceRange.LUXURY];
    const restaurantIndex = priceOrder.indexOf(priceRange);
    const closestPreferred = preferences.priceRangePreference.reduce(
      (best, preferred) => {
        const preferredIndex = priceOrder.indexOf(preferred);
        const diff = Math.abs(restaurantIndex - preferredIndex);
        return diff < best.diff ? { diff, preferred } : best;
      },
      { diff: Infinity, preferred: PriceRange.MEDIUM }
    );

    return Math.max(0, 1 - closestPreferred.diff * 0.3);
  }

  /**
   * Generate relevance factors for recommendation
   */
  private generateRelevanceFactors(
    restaurant: Restaurant,
    cuisineScore: number,
    ratingScore: number,
    distanceScore: number,
    priceScore: number,
    familyBonus: number
  ): RelevanceFactor[] {
    const factors: RelevanceFactor[] = [];

    if (cuisineScore >= 0.7) {
      const cuisineNames = restaurant.cuisine.map((c) => c.charAt(0).toUpperCase() + c.slice(1));
      factors.push({
        factor: 'cuisine_match',
        weight: this.config.cuisineWeight,
        description: `Great ${cuisineNames.join(' & ')} cuisine`,
      });
    }

    if (ratingScore >= 0.8) {
      factors.push({
        factor: 'high_rating',
        weight: this.config.ratingWeight,
        description: `Highly rated (${restaurant.rating}/5)`,
      });
    }

    if (distanceScore >= 0.7) {
      factors.push({
        factor: 'proximity',
        weight: this.config.distanceWeight,
        description: 'Close to your location',
      });
    }

    if (priceScore >= 0.8) {
      factors.push({
        factor: 'price_match',
        weight: this.config.priceWeight,
        description: 'Matches your budget',
      });
    }

    if (familyBonus > 0) {
      factors.push({
        factor: 'family_friendly',
        weight: this.config.familyFriendlyWeight,
        description: 'Family-friendly restaurant',
      });
    }

    if (factors.length === 0) {
      factors.push({
        factor: 'general',
        weight: 0.1,
        description: 'Restaurant you might enjoy',
      });
    }

    return factors;
  }
}

/**
 * Factory function to create a restaurant recommender
 */
export function createRestaurantRecommender(
  config?: Partial<RestaurantScoringConfig>
): RestaurantRecommender {
  return new RestaurantRecommender(config);
}
