/**
 * Restaurants Module
 * 
 * Provides restaurant discovery, recommendation, and scoring for local restaurants.
 * 
 * @module @casper/recommendations/restaurants
 */

export { RestaurantsApiClient, createRestaurantsApiClient } from './api-client';
export type { RestaurantsApiClientConfig, RestaurantSearchParams } from './api-client';

export { RestaurantRecommender, createRestaurantRecommender } from './recommender';
export type { RestaurantScoringConfig, RestaurantFilterOptions, ScoredRestaurant } from './recommender';
