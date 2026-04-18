/**
 * Events Filtering and Scoring Engine
 * 
 * Scores and filters events based on user preferences,
 * distance, date proximity, price range, and category preferences.
 * 
 * @module @casper/recommendations/events/filter
 */

import { LocalEvent, EventCategory, UserPreferences, PriceRange, Recommendation, RecommendationType, RelevanceFactor } from '../types';
import { calculateDistance, sortByScore, filterByMinScore } from '../utils/helpers';
import { eventCategoryWeights } from '../config';

/**
 * Event scoring configuration
 */
export interface EventScoringConfig {
  /** Weight for category preference matching (0-1) */
  categoryWeight: number;
  /** Weight for distance scoring (0-1) */
  distanceWeight: number;
  /** Weight for date proximity scoring (0-1) */
  dateProximityWeight: number;
  /** Weight for price range matching (0-1) */
  priceWeight: number;
  /** Weight for family-friendly bonus (0-1) */
  familyFriendlyWeight: number;
  /** Maximum distance for scoring (km) */
  maxDistance: number;
  /** Maximum days in future for date scoring */
  maxDaysInFuture: number;
  /** Minimum score threshold (0-100) */
  minScore: number;
  /** Family mode enabled */
  familyMode: boolean;
}

/**
 * Default event scoring configuration
 */
export const DEFAULT_EVENT_SCORING_CONFIG: EventScoringConfig = {
  categoryWeight: 0.30,
  distanceWeight: 0.25,
  dateProximityWeight: 0.20,
  priceWeight: 0.15,
  familyFriendlyWeight: 0.10,
  maxDistance: 50,
  maxDaysInFuture: 30,
  minScore: 30,
  familyMode: false,
};

/**
 * Event filter options
 */
export interface EventFilterOptions {
  /** Filter by event categories */
  categories?: EventCategory[];
  /** Filter by price range */
  maxPrice?: number;
  /** Family-friendly only */
  familyFriendlyOnly?: boolean;
  /** Maximum distance (km) */
  maxDistance?: number;
  /** Maximum days in future */
  maxDaysInFuture?: number;
  /** Minimum score threshold */
  minScore?: number;
  /** Free events only */
  freeOnly?: boolean;
}

/**
 * Scored event result
 */
export interface ScoredEvent {
  event: LocalEvent;
  score: number;
  distance: number;
  daysUntilEvent: number;
  reasons: string[];
  relevanceFactors: RelevanceFactor[];
}

/**
 * Events filtering and scoring service
 */
export class EventsFilter {
  private config: EventScoringConfig;

  constructor(config?: Partial<EventScoringConfig>) {
    this.config = { ...DEFAULT_EVENT_SCORING_CONFIG, ...(config ?? {}) };
  }

  /**
   * Score and filter events based on user preferences
   */
  scoreAndFilter(
    events: LocalEvent[],
    userLocation: { lat: number; lng: number },
    preferences?: UserPreferences,
    options?: EventFilterOptions
  ): ScoredEvent[] {
    const filterOptions = options ?? {};
    const maxDistance = filterOptions.maxDistance ?? this.config.maxDistance;
    const maxDaysInFuture = filterOptions.maxDaysInFuture ?? this.config.maxDaysInFuture;
    const minScore = filterOptions.minScore ?? this.config.minScore;
    const familyMode = filterOptions.familyFriendlyOnly ?? this.config.familyMode ?? (preferences?.hasChildren ?? false);

    // Apply filters first
    let filteredEvents = this.applyFilters(events, filterOptions, familyMode);

    // Score each event
    const scoredEvents: ScoredEvent[] = filteredEvents.map((event) => {
      const distance = calculateDistance(
        userLocation.lat,
        userLocation.lng,
        event.location.lat,
        event.location.lng
      );

      const daysUntilEvent = this.getDaysUntilEvent(event);

      const categoryScore = this.calculateCategoryScore(event.category, preferences);
      const distanceScore = this.calculateDistanceScore(distance, maxDistance);
      const dateProximityScore = this.calculateDateProximityScore(daysUntilEvent, maxDaysInFuture);
      const priceScore = this.calculatePriceScore(event, preferences);
      const familyFriendlyBonus = familyMode && event.familyFriendly ? 1 : 0;

      const totalScore =
        categoryScore * this.config.categoryWeight * 100 +
        distanceScore * this.config.distanceWeight * 100 +
        dateProximityScore * this.config.dateProximityWeight * 100 +
        priceScore * this.config.priceWeight * 100 +
        familyFriendlyBonus * this.config.familyFriendlyWeight * 100;

      const relevanceFactors = this.generateRelevanceFactors(
        event,
        categoryScore,
        distanceScore,
        dateProximityScore,
        priceScore,
        familyFriendlyBonus
      );

      const reasons = relevanceFactors.map(r => r.description);

      return {
        event,
        score: Math.round(Math.min(Math.max(totalScore, 0), 100)),
        distance: Math.round(distance * 10) / 10,
        daysUntilEvent,
        reasons,
        relevanceFactors,
      };
    });

    // Convert to recommendations for filtering
    const recommendations = this.toRecommendations(scoredEvents);

    // Filter by minimum score
    const filteredByScore = filterByMinScore(recommendations, minScore);

    // Sort by score descending
    const sorted = sortByScore(filteredByScore);

    // Convert back to ScoredEvent
    return sorted.map(s => ({
      event: s.item as LocalEvent,
      score: s.score,
      distance: s.distance,
      daysUntilEvent: this.getDaysUntilEvent(s.item as LocalEvent),
      reasons: s.relevanceFactors.map(r => r.description),
      relevanceFactors: s.relevanceFactors,
    }));
  }

  /**
   * Convert scored events to recommendations
   */
  toRecommendations(scoredEvents: ScoredEvent[]): Recommendation<LocalEvent>[] {
    return scoredEvents.map((scored) => ({
      id: `evt_${scored.event.id}_${Date.now()}`,
      type: RecommendationType.FAMILY_EVENT,
      item: scored.event,
      score: scored.score,
      reason: scored.reasons.join('. '),
      distance: scored.distance,
      distanceUnit: 'km' as const,
      relevanceFactors: scored.relevanceFactors,
    }));
  }

  /**
   * Apply filters to events
   */
  private applyFilters(
    events: LocalEvent[],
    options: EventFilterOptions,
    familyMode: boolean
  ): LocalEvent[] {
    let filtered = [...events];

    if (options.categories && options.categories.length > 0) {
      filtered = filtered.filter((e) => options.categories!.includes(e.category));
    }

    if (options.maxPrice !== undefined) {
      filtered = filtered.filter((e) => e.price.min <= options.maxPrice!);
    }

    if (familyMode || options.familyFriendlyOnly) {
      filtered = filtered.filter((e) => e.familyFriendly);
    }

    if (options.freeOnly) {
      filtered = filtered.filter((e) => e.price.isFree);
    }

    return filtered;
  }

  /**
   * Calculate category preference score
   */
  private calculateCategoryScore(category: EventCategory, preferences?: UserPreferences): number {
    if (!preferences || !preferences.interests || preferences.interests.length === 0) {
      return eventCategoryWeights[category] ?? 0.5;
    }

    const categoryMatch = preferences.interests.some(
      (interest) => interest.toLowerCase().includes(category.toLowerCase()) || category.toLowerCase().includes(interest.toLowerCase())
    );

    return categoryMatch ? 0.9 : 0.4;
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
   * Calculate date proximity score (0-1, sooner is better)
   */
  private calculateDateProximityScore(daysUntil: number, maxDays: number): number {
    if (daysUntil <= 0) return 0.5; // Past events get medium score
    if (daysUntil >= maxDays) return 0.2;
    return 1 - daysUntil / maxDays;
  }

  /**
   * Calculate price range match score
   */
  private calculatePriceScore(event: LocalEvent, preferences?: UserPreferences): number {
    if (!preferences?.budgetRange) return 0.5;

    const eventPrice = event.price.min;
    const budgetMax = preferences.budgetRange.max;

    if (eventPrice <= budgetMax) return 1;
    return Math.max(0, 1 - (eventPrice - budgetMax) / budgetMax);
  }

  /**
   * Get days until event
   */
  private getDaysUntilEvent(event: LocalEvent): number {
    const now = new Date();
    const eventDate = new Date(event.startDate);
    return Math.ceil((eventDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  }

  /**
   * Generate relevance factors for recommendation
   */
  private generateRelevanceFactors(
    event: LocalEvent,
    categoryScore: number,
    distanceScore: number,
    dateScore: number,
    priceScore: number,
    familyBonus: number
  ): RelevanceFactor[] {
    const factors: RelevanceFactor[] = [];

    if (categoryScore >= 0.8) {
      factors.push({
        factor: 'category_match',
        weight: this.config.categoryWeight,
        description: `Matches your interest in ${event.category} events`,
      });
    }

    if (distanceScore >= 0.7) {
      factors.push({
        factor: 'proximity',
        weight: this.config.distanceWeight,
        description: 'Close to your location',
      });
    }

    if (dateScore >= 0.7) {
      factors.push({
        factor: 'date_proximity',
        weight: this.config.dateProximityWeight,
        description: 'Happening soon',
      });
    }

    if (priceScore >= 0.8) {
      factors.push({
        factor: 'price_match',
        weight: this.config.priceWeight,
        description: 'Within your budget',
      });
    }

    if (familyBonus > 0) {
      factors.push({
        factor: 'family_friendly',
        weight: this.config.familyFriendlyWeight,
        description: 'Family-friendly event',
      });
    }

    if (factors.length === 0) {
      factors.push({
        factor: 'general',
        weight: 0.1,
        description: 'Local event you might enjoy',
      });
    }

    return factors;
  }
}

/**
 * Factory function to create an events filter
 */
export function createEventsFilter(config?: Partial<EventScoringConfig>): EventsFilter {
  return new EventsFilter(config);
}
