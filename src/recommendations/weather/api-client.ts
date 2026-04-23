/**
 * Weather API Client
 * 
 * Integration with OpenWeatherMap API for fetching current weather,
 * forecasts, and weather alerts. Includes rate limiting, caching,
 * error handling with fallbacks, and unit conversion.
 */

import {
  WeatherData,
  WeatherForecast,
  WeatherAlert,
  WeatherCondition,
  Location,
} from '../types';
import { apiConfig, cacheTtlConfig } from '../config';
import { normalizeWeatherCondition } from '../utils/helpers';
import {
  OpenWeatherCurrentResponse,
  OpenWeatherForecastResponse,
  OpenWeatherAlertResponse,
  WeatherApiRequest,
  WeatherApiClientConfig,
  WeatherCacheEntry,
  WeatherCacheStore,
} from './types';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

// ============================================================================
// Weather API Client Class
// ============================================================================

/**
 * Weather API client with caching, rate limiting, and error handling
 */
export class WeatherApiClient {
  private config: WeatherApiClientConfig;
  private cache: WeatherCacheStore = {};
  private requestTimestamps: number[] = [];
  private isRateLimited = false;
  private rateLimitResetTime = 0;

  /**
   * Create a new WeatherApiClient
   * 
   * @param customConfig - Optional custom configuration
   */
  constructor(customConfig?: Partial<WeatherApiClientConfig>) {
    this.config = {
      apiKey: customConfig?.apiKey || apiConfig.weather.apiKey,
      baseUrl: customConfig?.baseUrl || apiConfig.weather.baseUrl,
      timeout: customConfig?.timeout || apiConfig.weather.timeout,
      retries: customConfig?.retries || apiConfig.weather.retries,
      cacheTtl: customConfig?.cacheTtl || cacheTtlConfig.weather,
    };
  }

  // ============================================================================
  // Public API Methods
  // ============================================================================

  /**
   * Fetch current weather data for a location
   * 
   * @param location - Location to fetch weather for
   * @param units - Temperature units (metric/imperial/standard)
   * @returns WeatherData with current conditions
   */
  async getCurrentWeather(
    location: Location,
    units: 'metric' | 'imperial' = 'metric'
  ): Promise<WeatherData> {
    const cacheKey = this.buildCacheKey(location, 'current', units);
    
    // Check cache first
    const cached = this.getFromCache(cacheKey);
    if (cached) {
      return cached;
    }

    // Check rate limiting
    await this.checkRateLimit();

    try {
      const data = await this.fetchWithRetry(
        () => this.fetchCurrentWeather(location, units),
        this.config.retries
      );

      // Cache the result
      this.setCache(cacheKey, data);

      return data;
    } catch (error) {
      _logger.error('[WeatherAPI] Failed to fetch current weather:', error);
      return this.getFallbackWeather(location, units);
    }
  }

  /**
   * Fetch 5-day weather forecast for a location
   * 
   * @param location - Location to fetch forecast for
   * @param units - Temperature units (metric/imperial/standard)
   * @returns WeatherData with forecast array
   */
  async getForecast(
    location: Location,
    units: 'metric' | 'imperial' = 'metric'
  ): Promise<WeatherData> {
    const cacheKey = this.buildCacheKey(location, 'forecast', units);
    
    // Check cache first
    const cached = this.getFromCache(cacheKey);
    if (cached) {
      return cached;
    }

    // Check rate limiting
    await this.checkRateLimit();

    try {
      const data = await this.fetchWithRetry(
        () => this.fetchForecast(location, units),
        this.config.retries
      );

      // Cache the result
      this.setCache(cacheKey, data);

      return data;
    } catch (error) {
      _logger.error('[WeatherAPI] Failed to fetch forecast:', error);
      return this.getFallbackWeather(location, units);
    }
  }

  /**
   * Fetch weather alerts for a location
   * 
   * @param location - Location to fetch alerts for
   * @returns Array of weather alerts
   */
  async getWeatherAlerts(location: Location): Promise<WeatherAlert[]> {
    const cacheKey = this.buildCacheKey(location, 'alerts', 'metric');
    
    // Check cache first (alerts have shorter cache)
    const cachedEntry = this.cache[cacheKey];
    if (cachedEntry && !this.isCacheExpired(cachedEntry)) {
      return cachedEntry.data.alerts || [];
    }

    // Check rate limiting
    await this.checkRateLimit();

    try {
      const alerts = await this.fetchWithRetry(
        () => this.fetchAlerts(location),
        this.config.retries
      );

      // Cache alerts with shorter TTL
      const fullWeather = await this.getCurrentWeather(location);
      this.setCache(cacheKey, { ...fullWeather, alerts });

      return alerts;
    } catch (error) {
      _logger.error('[WeatherAPI] Failed to fetch weather alerts:', error);
      return [];
    }
  }

  /**
   * Fetch complete weather data (current + forecast + alerts)
   * 
   * @param location - Location to fetch weather for
   * @param units - Temperature units
   * @returns Complete WeatherData
   */
  async getCompleteWeather(
    location: Location,
    units: 'metric' | 'imperial' = 'metric'
  ): Promise<WeatherData> {
    // Fetch current weather (includes forecast in some APIs)
    const currentWeather = await this.getCurrentWeather(location, units);
    
    // Fetch forecast separately
    try {
      const forecastData = await this.getForecast(location, units);
      currentWeather.forecast = forecastData.forecast;
    } catch (error) {
      _logger.warn('[WeatherAPI] Failed to fetch forecast, using empty array:', error);
      currentWeather.forecast = [];
    }

    // Fetch alerts
    try {
      currentWeather.alerts = await this.getWeatherAlerts(location);
    } catch (error) {
      _logger.warn('[WeatherAPI] Failed to fetch alerts:', error);
      currentWeather.alerts = [];
    }

    return currentWeather;
  }

  /**
   * Convert temperature between units
   * 
   * @param temperature - Temperature value
   * @param from - Source unit
   * @param to - Target unit
   * @returns Converted temperature
   */
  static convertTemperature(
    temperature: number,
    from: 'celsius' | 'fahrenheit',
    to: 'celsius' | 'fahrenheit'
  ): number {
    if (from === to) return temperature;
    
    if (from === 'celsius' && to === 'fahrenheit') {
      return (temperature * 9) / 5 + 32;
    }
    
    // fahrenheit to celsius
    return ((temperature - 32) * 5) / 9;
  }

  /**
   * Clear the weather cache
   */
  clearCache(): void {
    this.cache = {};
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; entries: string[] } {
    return {
      size: Object.keys(this.cache).length,
      entries: Object.keys(this.cache),
    };
  }

  // ============================================================================
  // Private API Fetch Methods
  // ============================================================================

  /**
   * Fetch current weather from OpenWeatherMap API
   */
  private async fetchCurrentWeather(
    location: Location,
    units: 'metric' | 'imperial'
  ): Promise<WeatherData> {
    const unitParam = units === 'metric' ? 'metric' : 'imperial';
    const url = `${this.config.baseUrl}/weather?lat=${location.lat}&lon=${location.lng}&units=${unitParam}&appid=${this.config.apiKey}`;

    const response = await this.makeRequest<OpenWeatherCurrentResponse>(url);

    return this.parseCurrentWeather(response, location, units);
  }

  /**
   * Fetch 5-day forecast from OpenWeatherMap API
   */
  private async fetchForecast(
    location: Location,
    units: 'metric' | 'imperial'
  ): Promise<WeatherData> {
    const unitParam = units === 'metric' ? 'metric' : 'imperial';
    const url = `${this.config.baseUrl}/forecast?lat=${location.lat}&lon=${location.lng}&units=${unitParam}&appid=${this.config.apiKey}`;

    const response = await this.makeRequest<OpenWeatherForecastResponse>(url);

    return this.parseForecast(response, location, units);
  }

  /**
   * Fetch weather alerts from OpenWeatherMap One Call API
   */
  private async fetchAlerts(location: Location): Promise<WeatherAlert[]> {
    // One Call API requires lat/lon and API key
    const url = `${this.config.baseUrl}/onecall?lat=${location.lat}&lon=${location.lng}&exclude=current,minutely,hourly,daily&appid=${this.config.apiKey}`;

    try {
      const response = await this.makeRequest<OpenWeatherAlertResponse>(url);
      return this.parseAlerts(response);
    } catch {
      // Alerts endpoint may not be available on all API tiers
      return [];
    }
  }

  // ============================================================================
  // Response Parsing
  // ============================================================================

  /**
   * Parse OpenWeatherMap current weather response
   */
  private parseCurrentWeather(
    response: OpenWeatherCurrentResponse,
    location: Location,
    units: 'metric' | 'imperial'
  ): WeatherData {
    const temperatureUnit = units === 'metric' ? 'celsius' : 'fahrenheit';
    
    return {
      temperature: response.main.temp,
      temperatureUnit,
      feelsLike: response.main.feels_like,
      humidity: response.main.humidity,
      windSpeed: response.wind.speed,
      conditions: normalizeWeatherCondition(response.weather[0]?.main || 'Clear'),
      description: response.weather[0]?.description || 'Unknown',
      forecast: [],
      alerts: [],
      lastUpdated: new Date(),
      location: {
        ...location,
        lat: response.coord.lat,
        lng: response.coord.lon,
        city: response.name || location.city,
        country: response.sys.country || location.country,
      },
    };
  }

  /**
   * Parse OpenWeatherMap forecast response
   */
  private parseForecast(
    response: OpenWeatherForecastResponse,
    location: Location,
    units: 'metric' | 'imperial'
  ): WeatherData {
    const temperatureUnit = units === 'metric' ? 'celsius' : 'fahrenheit';
    
    // Group forecast by day and get daily summaries
    const dailyForecasts = this.aggregateForecastByDay(response.list, units);

    // Get current conditions from first forecast entry
    const current = response.list[0];

    return {
      temperature: current?.main.temp ?? 0,
      temperatureUnit,
      feelsLike: current?.main.feels_like ?? 0,
      humidity: current?.main.humidity ?? 0,
      windSpeed: current?.wind.speed ?? 0,
      conditions: normalizeWeatherCondition(current?.weather[0]?.main || 'Clear'),
      description: current?.weather[0]?.description || 'Unknown',
      forecast: dailyForecasts,
      alerts: [],
      lastUpdated: new Date(),
      location: {
        ...location,
        lat: response.city.coord.lat,
        lng: response.city.coord.lon,
        city: response.city.name || location.city,
        country: response.city.country || location.country,
      },
    };
  }

  /**
   * Aggregate 3-hour forecast data into daily forecasts
   */
  private aggregateForecastByDay(
    forecastList: OpenWeatherForecastResponse['list'],
    units: 'metric' | 'imperial'
  ): WeatherForecast[] {
    const dailyMap = new Map<string, typeof forecastList>();

    // Group by date
    for (const item of forecastList) {
      const date = new Date(item.dt * 1000);
      const dateKey = date.toISOString().split('T')[0];
      
      if (!dailyMap.has(dateKey)) {
        dailyMap.set(dateKey, []);
      }
      dailyMap.get(dateKey)!.push(item);
    }

    const forecasts: WeatherForecast[] = [];

    for (const [dateKey, items] of dailyMap) {
      if (items.length === 0) continue;

      const temps = items.map(i => i.main.temp);
      const highTemp = Math.max(...temps);
      const lowTemp = Math.min(...temps);

      // Get most common weather condition
      const conditionCounts = new Map<string, number>();
      for (const item of items) {
        const condition = normalizeWeatherCondition(item.weather[0]?.main || 'Clear');
        conditionCounts.set(condition, (conditionCounts.get(condition) || 0) + 1);
      }
      
      const dominantCondition = [...conditionCounts.entries()]
        .sort((a, b) => b[1] - a[1])[0]?.[0] as WeatherCondition || 'mild';

      // Get max precipitation probability
      const maxPop = Math.max(...items.map(i => i.pop || 0));

      forecasts.push({
        date: new Date(dateKey),
        highTemp,
        lowTemp,
        conditions: dominantCondition,
        precipitationChance: Math.round(maxPop * 100),
        description: items[0]?.weather[0]?.description || 'Unknown',
      });
    }

    return forecasts.slice(0, 5); // Return 5-day forecast
  }

  /**
   * Parse weather alerts from One Call API response
   */
  private parseAlerts(response: OpenWeatherAlertResponse): WeatherAlert[] {
    if (!response.alerts || response.alerts.length === 0) {
      return [];
    }

    return response.alerts.map((alert, index) => ({
      id: `alert-${index}-${alert.start}`,
      type: this.determineAlertType(alert.event),
      severity: this.determineAlertSeverity(alert.event),
      title: alert.event,
      description: alert.description,
      startTime: new Date(alert.start * 1000),
      endTime: new Date(alert.end * 1000),
      source: alert.sender_name,
    }));
  }

  /**
   * Determine alert type from event description
   */
  private determineAlertType(event: string): 'warning' | 'watch' | 'advisory' {
    const lowerEvent = event.toLowerCase();
    if (lowerEvent.includes('warning')) return 'warning';
    if (lowerEvent.includes('watch')) return 'watch';
    return 'advisory';
  }

  /**
   * Determine alert severity from event description
   */
  private determineAlertSeverity(event: string): 'minor' | 'moderate' | 'severe' | 'extreme' {
    const lowerEvent = event.toLowerCase();
    if (lowerEvent.includes('extreme') || lowerEvent.includes('emergency')) return 'extreme';
    if (lowerEvent.includes('severe')) return 'severe';
    if (lowerEvent.includes('warning')) return 'moderate';
    return 'minor';
  }

  // ============================================================================
  // HTTP Request Handling
  // ============================================================================

  /**
   * Make an HTTP request with timeout
   */
  private async makeRequest<T>(url: string): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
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

  /**
   * Fetch with retry logic
   */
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
        _logger.warn(`[WeatherAPI] Attempt ${attempt + 1} failed:`, lastError.message);
        
        if (attempt < maxRetries) {
          // Exponential backoff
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

  /**
   * Check if rate limit is exceeded and wait if necessary
   */
  private async checkRateLimit(): Promise<void> {
    const now = Date.now();
    
    // Check if we're currently rate limited
    if (this.isRateLimited && now < this.rateLimitResetTime) {
      const waitTime = this.rateLimitResetTime - now;
      _logger.warn(`[WeatherAPI] Rate limited, waiting ${waitTime}ms`);
      await this.sleep(waitTime);
      this.isRateLimited = false;
    }

    // Clean old timestamps (keep only last minute)
    this.requestTimestamps = this.requestTimestamps.filter(
      ts => now - ts < 60000
    );

    // Check if we've exceeded requests per minute
    const maxRpm = 60; // Default OpenWeatherMap free tier limit
    if (this.requestTimestamps.length >= maxRpm) {
      this.isRateLimited = true;
      this.rateLimitResetTime = now + 60000;
      throw new Error('Rate limit exceeded');
    }

    this.requestTimestamps.push(now);
  }

  // ============================================================================
  // Caching
  // ============================================================================

  /**
   * Build a cache key from location and request type
   */
  private buildCacheKey(
    location: Location,
    type: 'current' | 'forecast' | 'alerts',
    units: string
  ): string {
    const lat = location.lat.toFixed(4);
    const lng = location.lng.toFixed(4);
    return `weather:${type}:${lat}:${lng}:${units}`;
  }

  /**
   * Get data from cache if not expired
   */
  private getFromCache(key: string): WeatherData | null {
    const entry = this.cache[key];
    if (!entry || this.isCacheExpired(entry)) {
      if (entry) {
        delete this.cache[key];
      }
      return null;
    }
    return entry.data;
  }

  /**
   * Set data in cache
   */
  private setCache(key: string, data: WeatherData): void {
    this.cache[key] = {
      key,
      data,
      timestamp: Date.now(),
      ttl: this.config.cacheTtl * 1000, // Convert to milliseconds
    };

    // Cleanup old entries if cache is too large
    this.cleanupCache();
  }

  /**
   * Check if a cache entry is expired
   */
  private isCacheExpired(entry: WeatherCacheEntry): boolean {
    return Date.now() - entry.timestamp > entry.ttl;
  }

  /**
   * Clean up expired cache entries
   */
  private cleanupCache(): void {
    const maxEntries = 100;
    const entries = Object.entries(this.cache);
    
    if (entries.length > maxEntries) {
      // Remove oldest entries
      entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
      const toRemove = entries.slice(0, entries.length - maxEntries);
      for (const [key] of toRemove) {
        delete this.cache[key];
      }
    }

    // Also remove expired entries
    for (const [key, entry] of Object.entries(this.cache)) {
      if (this.isCacheExpired(entry)) {
        delete this.cache[key];
      }
    }
  }

  // ============================================================================
  // Fallback Weather Data
  // ============================================================================

  /**
   * Get fallback weather data when API fails
   */
  private getFallbackWeather(location: Location, units: 'metric' | 'imperial'): WeatherData {
    const temperatureUnit = units === 'metric' ? 'celsius' : 'fahrenheit';
    const fallbackTemp = units === 'metric' ? 20 : 68; // Default mild temperature

    _logger.warn('[WeatherAPI] Using fallback weather data for:', location.city);

    return {
      temperature: fallbackTemp,
      temperatureUnit,
      feelsLike: fallbackTemp,
      humidity: 50,
      windSpeed: 10,
      conditions: 'mild',
      description: 'Data unavailable, showing default conditions',
      forecast: [],
      alerts: [],
      lastUpdated: new Date(),
      location,
    };
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  /**
   * Sleep for a specified duration
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Create a new WeatherApiClient instance
 * 
 * @param config - Optional custom configuration
 * @returns WeatherApiClient instance
 */
export function createWeatherApiClient(
  config?: Partial<WeatherApiClientConfig>
): WeatherApiClient {
  return new WeatherApiClient(config);
}

// ============================================================================
// Standalone Utility Functions
// ============================================================================

/**
 * Convert temperature from Celsius to Fahrenheit
 */
export function celsiusToFahrenheit(celsius: number): number {
  return WeatherApiClient.convertTemperature(celsius, 'celsius', 'fahrenheit');
}

/**
 * Convert temperature from Fahrenheit to Celsius
 */
export function fahrenheitToCelsius(fahrenheit: number): number {
  return WeatherApiClient.convertTemperature(fahrenheit, 'fahrenheit', 'celsius');
}
