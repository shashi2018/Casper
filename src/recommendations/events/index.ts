/**
 * Events Module
 * 
 * Provides event discovery, filtering, and scoring for local events.
 * 
 * @module @casper/recommendations/events
 */

export { EventsApiClient, createEventsApiClient } from './api-client';
export type { EventsApiClientConfig } from './api-client';

export { EventsFilter, createEventsFilter } from './filter';
export type { EventScoringConfig, EventFilterOptions, ScoredEvent } from './filter';
