/**
 * Events API Client
 * 
 * Integration with Ticketmaster Discovery API and Eventbrite API for discovering
 * local events. Includes event search by location, date range, category filtering,
 * family-friendly filtering, price range filtering, pagination support,
 * rate limiting, caching, and error handling with fallbacks.
 */

import {
  LocalEvent,
  EventCategory,
  Location,
  EventSearchParams,
  PaginatedResponse,
} from '../types';
import { apiConfig, cacheTtlConfig } from '../config';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

// ============================================================================
// API Response Types
// ============================================================================

interface TicketmasterEventResponse {
  _embedded?: {
    events?: TicketmasterEvent[];
  };
  page?: {
    size: number;
    totalElements: number;
    totalPages: number;
    number: number;
  };
}

interface TicketmasterEvent {
  id: string;
  name: string;
  description?: string;
  url?: string;
  images?: Array<{ url: string; width: number; height: number }>;
  dates?: {
    start?: { dateTime?: string; localDate?: string };
    end?: { dateTime?: string; localDate?: string };
    timezone?: string;
  };
  _embedded?: {
    venues?: Array<{
      name?: string;
      location?: { longitude?: string; latitude?: string };
      address?: { line1?: string };
      city?: { name?: string };
      state?: { name?: string; stateCode?: string };
      country?: { name?: string; countryCode?: string };
    }>;
  };
  priceRanges?: Array<{
    min: number;
    max: number;
    currency: string;
  }>;
  classifications?: Array<{
    primary?: boolean;
    segment?: { name?: string };
    genre?: { name?: string };
    subGenre?: { name?: string };
    type?: { name?: string };
    subType?: { name?: string };
    family?: boolean;
  }>;
  info?: string;
  pleaseNote?: string;
  sales?: {
    public?: {
      startDateTime?: string;
      endDateTime?: string;
      startTBD?: boolean;
    };
  };
  ageRestrictions?: { legalAgeEnforced?: boolean };
}

interface TicketmasterClassification {
  primary?: boolean;
  segment?: { name?: string };
  genre?: { name?: string };
  subGenre?: { name?: string };
  type?: { name?: string };
  subType?: { name?: string };
  family?: boolean;
}

interface EventbriteSearchResponse {
  events?: EventbriteEvent[];
  pagination?: {
    object_count: number;
    page_number: number;
    page_size: number;
    page_count: number;
    has_more_items: boolean;
  };
}

interface EventbriteEvent {
  id: string;
  name: { text: string; html: string };
  description: { text: string; html: string };
  url: string;
  start: { timezone: string; local: string; utc: string };
  end: { timezone: string; local: string; utc: string };
  venue_id?: string;
  venue?: {
    name: string;
    address: { address_1: string; city: string; region: string; country: string };
    latitude: string;
    longitude: string;
  };
  category_id?: string;
  logo?: { url: string };
  ticket_availability?: string;
  is_free?: boolean;
  summary?: string;
}

export interface EventsApiClientConfig {
  ticketmasterApiKey: string;
  eventbriteApiKey: string;
  ticketmasterBaseUrl: string;
  eventbriteBaseUrl: string;
  timeout: number;
  retries: number;
  cacheTtl: number;
  maxRequestsPerMinute: number;
}

export interface EventsCacheEntry {
  key: string;
  data: PaginatedResponse<LocalEvent>;
  timestamp: number;
  ttl: number;
}

export type EventsCacheStore = Record<string, EventsCacheEntry>;

// ============================================================================
// Events API Client Class
// ============================================================================

export class EventsApiClient {
  private config: EventsApiClientConfig;
  private cache: EventsCacheStore = {};
  private requestTimestamps: number[] = [];
  private isRateLimited = false;
  private rateLimitResetTime = 0;

  constructor(customConfig?: Partial<EventsApiClientConfig>) {
    this.config = {
      ticketmasterApiKey: customConfig?.ticketmasterApiKey || apiConfig.events.apiKey,
      eventbriteApiKey: customConfig?.eventbriteApiKey || '',
      ticketmasterBaseUrl: customConfig?.ticketmasterBaseUrl || apiConfig.events.baseUrl,
      eventbriteBaseUrl: customConfig?.eventbriteBaseUrl || 'https://www.eventbriteapi.com/v3',
      timeout: customConfig?.timeout || apiConfig.events.timeout,
      retries: customConfig?.retries || apiConfig.events.retries,
      cacheTtl: customConfig?.cacheTtl || cacheTtlConfig.events,
      maxRequestsPerMinute: customConfig?.maxRequestsPerMinute || 60,
    };
  }

  // ============================================================================
  // Public API Methods
  // ============================================================================

  async searchEvents(params: EventSearchParams): Promise<PaginatedResponse<LocalEvent>> {
    const cacheKey = this.buildCacheKey(params);
    
    const cached = this.getFromCache(cacheKey);
    if (cached) {
      return cached;
    }

    await this.checkRateLimit();

    try {
      const data = await this.fetchWithRetry(
        () => this.fetchTicketmasterEvents(params),
        this.config.retries
      );

      this.setCache(cacheKey, data);
      return data;
    } catch (error) {
      _logger.error('[EventsAPI] Failed to fetch events from Ticketmaster:', error);
      
      if (this.config.eventbriteApiKey) {
        try {
          return await this.fetchEventbriteEvents(params);
        } catch (fallbackError) {
          _logger.error('[EventsAPI] Failed to fetch events from Eventbrite:', fallbackError);
        }
      }
      
      return this.getFallbackEvents(params);
    }
  }

  async searchByCategory(
    location: Location,
    category: EventCategory,
    radius: number = 25
  ): Promise<LocalEvent[]> {
    const params: EventSearchParams = {
      location,
      radius,
      category,
      page: 1,
      pageSize: 50,
    };

    const response = await this.searchEvents(params);
    return response.items;
  }

  async searchFamilyFriendlyEvents(
    location: Location,
    radius: number = 25
  ): Promise<LocalEvent[]> {
    const params: EventSearchParams = {
      location,
      radius,
      familyFriendly: true,
      page: 1,
      pageSize: 50,
    };

    const response = await this.searchEvents(params);
    return response.items;
  }

  async searchFreeEvents(
    location: Location,
    radius: number = 25
  ): Promise<LocalEvent[]> {
    const params: EventSearchParams = {
      location,
      radius,
      isFree: true,
      page: 1,
      pageSize: 50,
    };

    const response = await this.searchEvents(params);
    return response.items;
  }

  async searchByPriceRange(
    location: Location,
    maxPrice: number,
    radius: number = 25
  ): Promise<LocalEvent[]> {
    const params: EventSearchParams = {
      location,
      radius,
      maxPrice,
      page: 1,
      pageSize: 50,
    };

    const response = await this.searchEvents(params);
    return response.items;
  }

  async searchByDateRange(
    location: Location,
    startDate: Date,
    endDate: Date,
    radius: number = 25
  ): Promise<LocalEvent[]> {
    const params: EventSearchParams = {
      location,
      radius,
      startDate,
      endDate,
      page: 1,
      pageSize: 50,
    };

    const response = await this.searchEvents(params);
    return response.items;
  }

  async getEventById(eventId: string): Promise<LocalEvent | null> {
    const cacheKey = `event:detail:${eventId}`;
    
    const cached = this.getFromCache(cacheKey);
    if (cached) {
      return cached.items[0] || null;
    }

    try {
      const url = `${this.config.ticketmasterBaseUrl}/events/${eventId}.json?apikey=${this.config.ticketmasterApiKey}`;
      const response = await this.makeRequest<TicketmasterEvent>(url);
      const event = this.parseTicketmasterEvent(response);
      
      if (event) {
        const result: PaginatedResponse<LocalEvent> = {
          items: [event],
          total: 1,
          page: 1,
          pageSize: 1,
          hasMore: false,
        };
        this.setCache(cacheKey, result);
        return event;
      }
      
      return null;
    } catch (error) {
      _logger.error('[EventsAPI] Failed to fetch event details:', error);
      return null;
    }
  }

  clearCache(): void {
    this.cache = {};
  }

  getCacheStats(): { size: number; entries: string[] } {
    return {
      size: Object.keys(this.cache).length,
      entries: Object.keys(this.cache),
    };
  }

  // ============================================================================
  // Private API Fetch Methods
  // ============================================================================

  private async fetchTicketmasterEvents(
    params: EventSearchParams
  ): Promise<PaginatedResponse<LocalEvent>> {
    const { location, radius, category, startDate, endDate, familyFriendly, maxPrice, isFree, page = 1, pageSize = 20 } = params;
    
    const queryParams = new URLSearchParams({
      apikey: this.config.ticketmasterApiKey,
      latlong: `${location.lat},${location.lng}`,
      radius: radius.toString(),
      unit: 'km',
      page: page.toString(),
      size: pageSize.toString(),
      sort: 'date,asc',
    });

    if (category) {
      const segmentId = this.getTicketmasterSegmentId(category);
      if (segmentId) {
        queryParams.append('segmentId', segmentId);
      }
    }

    if (startDate || endDate) {
      const start = startDate ? startDate.toISOString().split('T')[0] : '*';
      const end = endDate ? endDate.toISOString().split('T')[0] : '*';
      queryParams.append('startDateTime', `${start}T00:00:00Z`);
      queryParams.append('endDateTime', `${end}T23:59:59Z`);
    }

    if (familyFriendly) {
      queryParams.append('family', 'true');
    }

    if (maxPrice !== undefined) {
      queryParams.append('priceRanges', `0-${maxPrice}`);
    }

    if (isFree) {
      queryParams.append('priceRanges', '0-0');
    }

    const url = `${this.config.ticketmasterBaseUrl}/events.json?${queryParams.toString()}`;
    const response = await this.makeRequest<TicketmasterEventResponse>(url);

    return this.parseTicketmasterResponse(response, location);
  }

  private async fetchEventbriteEvents(
    params: EventSearchParams
  ): Promise<PaginatedResponse<LocalEvent>> {
    const { location, radius, category, startDate, endDate, page = 1, pageSize = 20 } = params;
    
    const queryParams = new URLSearchParams();
    queryParams.append('token', this.config.eventbriteApiKey);
    queryParams.append('location.latitude', location.lat.toString());
    queryParams.append('location.longitude', location.lng.toString());
    queryParams.append('location.within', `${radius}km`);
    queryParams.append('page', page.toString());
    queryParams.append('per_page', pageSize.toString());
    queryParams.append('sort_by', 'date');

    if (category) {
      const categoryId = this.getEventbriteCategoryId(category);
      if (categoryId) {
        queryParams.append('categories', categoryId);
      }
    }

    if (startDate) {
      queryParams.append('start_date.range_start', startDate.toISOString());
    }
    if (endDate) {
      queryParams.append('start_date.range_end', endDate.toISOString());
    }

    const url = `${this.config.eventbriteBaseUrl}/events/search/?${queryParams.toString()}`;
    const response = await this.makeRequest<EventbriteSearchResponse>(url, {
      headers: {
        'Authorization': `Bearer ${this.config.eventbriteApiKey}`,
      },
    });

    return this.parseEventbriteResponse(response, location);
  }

  // ============================================================================
  // Response Parsing
  // ============================================================================

  private parseTicketmasterResponse(
    response: TicketmasterEventResponse,
    userLocation: Location
  ): PaginatedResponse<LocalEvent> {
    const events = response._embedded?.events || [];
    const page = response.page || { size: 20, totalElements: 0, totalPages: 0, number: 0 };

    const parsedEvents: LocalEvent[] = [];

    for (const event of events) {
      const parsed = this.parseTicketmasterEvent(event, userLocation);
      if (parsed) {
        parsedEvents.push(parsed);
      }
    }

    return {
      items: parsedEvents,
      total: page.totalElements,
      page: page.number + 1,
      pageSize: page.size,
      hasMore: page.number < page.totalPages - 1,
    };
  }

  private parseTicketmasterEvent(
    event: TicketmasterEvent,
    userLocation?: Location
  ): LocalEvent | null {
    try {
      const venue = event._embedded?.venues?.[0];
      const classification = event.classifications?.find(c => c.primary) || event.classifications?.[0];
      
      const location: Location & { venue?: string; address?: string } = {
        lat: parseFloat(venue?.location?.latitude || '0'),
        lng: parseFloat(venue?.location?.longitude || '0'),
        city: venue?.city?.name || userLocation?.city || '',
        state: venue?.state?.stateCode || venue?.state?.name || userLocation?.state || '',
        country: venue?.country?.countryCode || venue?.country?.name || userLocation?.country || '',
        timezone: event.dates?.timezone || userLocation?.timezone || 'UTC',
        venue: venue?.name,
        address: venue?.address?.line1,
      };

      if (location.lat === 0 && location.lng === 0) {
        return null;
      }

      const category = this.parseTicketmasterCategory(classification);

      const priceRange = event.priceRanges?.[0];
      const price = {
        min: priceRange?.min ?? 0,
        max: priceRange?.max ?? 0,
        currency: priceRange?.currency || 'USD',
        isFree: (priceRange?.min ?? 0) === 0,
      };

      const startDate = event.dates?.start?.dateTime
        ? new Date(event.dates.start.dateTime)
        : new Date();
      const endDate = event.dates?.end?.dateTime
        ? new Date(event.dates.end.dateTime)
        : undefined;

      const familyFriendly = classification?.family ?? false;
      const imageUrl = event.images?.[0]?.url;

      return {
        id: event.id,
        name: event.name,
        description: event.info || event.pleaseNote || event.description || '',
        location,
        startDate,
        endDate,
        category,
        price,
        familyFriendly,
        ageRestriction: event.ageRestrictions?.legalAgeEnforced ? '18+' : undefined,
        organizer: undefined,
        website: event.url,
        imageUrl,
        tags: classification?.genre?.name ? [classification.genre.name] : undefined,
        ticketsAvailable: event.sales?.public?.endDateTime
          ? new Date(event.sales.public.endDateTime) > new Date()
          : true,
      };
    } catch (error) {
      _logger.error('[EventsAPI] Failed to parse Ticketmaster event:', error);
      return null;
    }
  }

  private parseEventbriteResponse(
    response: EventbriteSearchResponse,
    userLocation: Location
  ): PaginatedResponse<LocalEvent> {
    const events = response.events || [];
    const pagination = response.pagination || {
      object_count: 0,
      page_number: 1,
      page_size: 20,
      page_count: 0,
      has_more_items: false,
    };

    const parsedEvents: LocalEvent[] = [];

    for (const event of events) {
      const parsed = this.parseEventbriteEvent(event, userLocation);
      if (parsed) {
        parsedEvents.push(parsed);
      }
    }

    return {
      items: parsedEvents,
      total: pagination.object_count,
      page: pagination.page_number,
      pageSize: pagination.page_size,
      hasMore: pagination.has_more_items,
    };
  }

  private parseEventbriteEvent(
    event: EventbriteEvent,
    userLocation: Location
  ): LocalEvent | null {
    try {
      const venue = event.venue;
      
      if (!venue) {
        return null;
      }

      const location: Location & { venue?: string; address?: string } = {
        lat: parseFloat(venue.latitude || '0'),
        lng: parseFloat(venue.longitude || '0'),
        city: venue.address?.city || userLocation.city,
        state: venue.address?.region || userLocation.state,
        country: venue.address?.country || userLocation.country,
        timezone: event.start.timezone || userLocation.timezone,
        venue: venue.name,
        address: venue.address?.address_1,
      };

      const startDate = new Date(event.start.local);
      const endDate = new Date(event.end.local);

      const price = {
        min: 0,
        max: 0,
        currency: 'USD',
        isFree: event.is_free ?? false,
      };

      const category = EventCategory.FAMILY;

      return {
        id: event.id,
        name: event.name.text,
        description: event.description?.text || event.summary || '',
        location,
        startDate,
        endDate,
        category,
        price,
        familyFriendly: false,
        website: event.url,
        imageUrl: event.logo?.url,
        tags: [],
        ticketsAvailable: event.ticket_availability !== 'sold_out',
      };
    } catch (error) {
      _logger.error('[EventsAPI] Failed to parse Eventbrite event:', error);
      return null;
    }
  }

  // ============================================================================
  // Category Mapping
  // ============================================================================

  private getTicketmasterSegmentId(category: EventCategory): string | null {
    const segmentMap: Record<EventCategory, string> = {
      [EventCategory.CONCERT]: 'KZFzniwnSyZfZ7v7nJ',
      [EventCategory.SPORTS]: 'KZFzniwnSyZfZ7v7nE',
      [EventCategory.THEATER]: 'KZFzniwnSyZfZ7v7na',
      [EventCategory.FESTIVAL]: 'KZFzniwnSyZfZ7v7n1',
      [EventCategory.FAMILY]: 'KZFzniwnSyZfZ7v7n1',
      [EventCategory.FOOD]: 'KZFzniwnSyZfZ7v7nn',
      [EventCategory.ART]: 'KZFzniwnSyZfZ7v7nI',
      [EventCategory.OUTDOOR]: 'KZFzniwnSyZfZ7v7n1',
    };
    return segmentMap[category] || null;
  }

  private getEventbriteCategoryId(category: EventCategory): string | null {
    const categoryMap: Record<EventCategory, string> = {
      [EventCategory.CONCERT]: '103',
      [EventCategory.SPORTS]: '110',
      [EventCategory.THEATER]: '109',
      [EventCategory.FESTIVAL]: '102',
      [EventCategory.FAMILY]: '102',
      [EventCategory.FOOD]: '104',
      [EventCategory.ART]: '109',
      [EventCategory.OUTDOOR]: '102',
    };
    return categoryMap[category] || null;
  }

  private parseTicketmasterCategory(classification?: TicketmasterClassification): EventCategory {
    if (!classification) return EventCategory.FAMILY;

    const segment = classification.segment?.name?.toLowerCase() || '';
    const genre = classification.genre?.name?.toLowerCase() || '';

    if (classification.family) return EventCategory.FAMILY;
    if (segment.includes('music') || genre.includes('concert')) return EventCategory.CONCERT;
    if (segment.includes('sport')) return EventCategory.SPORTS;
    if (segment.includes('theatre') || segment.includes('theater')) return EventCategory.THEATER;
    if (segment.includes('festival')) return EventCategory.FESTIVAL;
    if (genre.includes('food') || genre.includes('wine')) return EventCategory.FOOD;
    if (segment.includes('art')) return EventCategory.ART;
    if (genre.includes('outdoor') || genre.includes('nature')) return EventCategory.OUTDOOR;

    return EventCategory.FAMILY;
  }

  // ============================================================================
  // HTTP Request Handling
  // ============================================================================

  private async makeRequest<T>(
    url: string,
    options: { headers?: Record<string, string> } = {}
  ): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
          ...options.headers,
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return (await response.json()) as T;
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(`Request timeout after ${this.config.timeout}ms`);
      }
      throw error;
    }
  }

  private async fetchWithRetry<T>(
    fetchFn: () => Promise<T>,
    maxRetries: number
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fetchFn();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        _logger.warn(`[EventsAPI] Attempt ${attempt + 1} failed:`, lastError.message);
        
        if (attempt < maxRetries) {
          const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
          await this.sleep(delay);
        }
      }
    }

    throw lastError || new Error('Unknown error after retries');
  }

  // ============================================================================
  // Rate Limiting
  // ============================================================================

  private async checkRateLimit(): Promise<void> {
    const now = Date.now();
    
    if (this.isRateLimited && now < this.rateLimitResetTime) {
      const waitTime = this.rateLimitResetTime - now;
      _logger.warn(`[EventsAPI] Rate limited, waiting ${waitTime}ms`);
      await this.sleep(waitTime);
      this.isRateLimited = false;
    }

    this.requestTimestamps = this.requestTimestamps.filter(
      ts => now - ts < 60000
    );

    if (this.requestTimestamps.length >= this.config.maxRequestsPerMinute) {
      this.isRateLimited = true;
      this.rateLimitResetTime = now + 60000;
      throw new Error('Rate limit exceeded');
    }

    this.requestTimestamps.push(now);
  }

  // ============================================================================
  // Caching
  // ============================================================================

  private buildCacheKey(params: EventSearchParams): string {
    const { location, radius, category, startDate, endDate, familyFriendly, maxPrice, isFree, page = 1, pageSize = 20 } = params;
    const lat = location.lat.toFixed(4);
    const lng = location.lng.toFixed(4);
    const start = startDate?.toISOString() || '*';
    const end = endDate?.toISOString() || '*';
    
    return `events:search:${lat}:${lng}:${radius}:${category || '*'}:${start}:${end}:${familyFriendly}:${maxPrice || '*'}:${isFree}:${page}:${pageSize}`;
  }

  private getFromCache(key: string): PaginatedResponse<LocalEvent> | null {
    const entry = this.cache[key];
    if (!entry || this.isCacheExpired(entry)) {
      if (entry) {
        delete this.cache[key];
      }
      return null;
    }
    return entry.data;
  }

  private setCache(key: string, data: PaginatedResponse<LocalEvent>): void {
    this.cache[key] = {
      key,
      data,
      timestamp: Date.now(),
      ttl: this.config.cacheTtl * 1000,
    };

    this.cleanupCache();
  }

  private isCacheExpired(entry: EventsCacheEntry): boolean {
    return Date.now() - entry.timestamp > entry.ttl;
  }

  private cleanupCache(): void {
    const maxEntries = 100;
    const entries = Object.entries(this.cache);
    
    if (entries.length > maxEntries) {
      entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
      const toRemove = entries.slice(0, entries.length - maxEntries);
      for (const [key] of toRemove) {
        delete this.cache[key];
      }
    }

    for (const [key, entry] of Object.entries(this.cache)) {
      if (this.isCacheExpired(entry)) {
        delete this.cache[key];
      }
    }
  }

  // ============================================================================
  // Fallback Events Data
  // ============================================================================

  private getFallbackEvents(params: EventSearchParams): PaginatedResponse<LocalEvent> {
    _logger.warn('[EventsAPI] Using fallback events data for:', params.location.city);

    const fallbackEvents: LocalEvent[] = [
      {
        id: 'fallback-1',
        name: 'Local Community Festival',
        description: 'Annual community festival with food, music, and activities',
        location: {
          ...params.location,
          venue: 'City Park',
        },
        startDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        category: EventCategory.FESTIVAL,
        price: { min: 0, max: 0, currency: 'USD', isFree: true },
        familyFriendly: true,
      },
      {
        id: 'fallback-2',
        name: 'Farmers Market',
        description: 'Weekly farmers market with local produce and crafts',
        location: {
          ...params.location,
          venue: 'Downtown Square',
        },
        startDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        category: EventCategory.FOOD,
        price: { min: 0, max: 0, currency: 'USD', isFree: true },
        familyFriendly: true,
      },
    ];

    return {
      items: fallbackEvents,
      total: fallbackEvents.length,
      page: 1,
      pageSize: 20,
      hasMore: false,
    };
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// ============================================================================
// Factory Function
// ============================================================================

export function createEventsApiClient(
  config?: Partial<EventsApiClientConfig>
): EventsApiClient {
  return new EventsApiClient(config);
}
