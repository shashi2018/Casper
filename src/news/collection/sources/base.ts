/**
 * Abstract base class for all news collection sources
 * Provides common functionality for rate limiting, retry logic, and error handling
 */

import { NewsArticle, NewsSource, SourceType, NewsQuery, PaginatedNewsResponse, SourceConfig } from '../../types';
import { retryWithBackoff, RateLimiter } from '../../utils/helpers';

/**
 * Abstract base class that all news sources must extend
 */
export abstract class NewsSourceBase {
  protected readonly config: SourceConfig;
  protected readonly rateLimiter: RateLimiter;
  protected lastFetchTime: Date | null = null;
  protected logger: Console;

  constructor(config: SourceConfig) {
    this.config = config;
    this.rateLimiter = new RateLimiter(
      config.rateLimit || 60,
      60000 // 1 minute window
    );
    this.logger = console;
  }

  /**
   * Get the source type identifier
   */
  abstract getSourceType(): SourceType;

  /**
   * Check if this source is enabled
   */
  isEnabled(): boolean {
    return this.config.enabled !== false;
  }

  /**
   * Get the rate limit configuration
   */
  getRateLimit(): number {
    return this.config.rateLimit || 60;
  }

  /**
   * Get the source ID
   */
  getId(): string {
    return this.config.id;
  }

  /**
   * Get the source name
   */
  getName(): string {
    return this.config.id;
  }

  /**
   * Get the last fetch time
   */
  getLastFetchTime(): Date | null {
    return this.lastFetchTime;
  }

  /**
   * Fetch news articles based on query
   * Must be implemented by concrete source classes
   */
  abstract fetchNews(query: NewsQuery): Promise<PaginatedNewsResponse>;

  /**
   * Fetch news articles with built-in retry and rate limiting
   * Concrete implementations should call this method or implement their own
   */
  protected async fetchWithRetry<T>(
    fetchFn: () => Promise<T>,
    maxAttempts?: number,
    baseDelayMs?: number,
    maxDelayMs?: number
  ): Promise<T> {
    const attempts = maxAttempts ?? this.config.retryAttempts ?? 3;
    const baseDelay = baseDelayMs ?? 1000;
    const maxDelay = maxDelayMs ?? 30000;

    return retryWithBackoff(fetchFn, attempts, baseDelay, maxDelay);
  }

  /**
   * Acquire rate limit token before making API request
   */
  protected async acquireRateLimit(): Promise<boolean> {
    return this.rateLimiter.acquire();
  }

  /**
   * Update the last fetch time
   */
  protected updateLastFetchTime(): void {
    this.lastFetchTime = new Date();
  }

  /**
   * Log an error with source context
   */
  protected logError(message: string, error?: unknown): void {
    this.logger.error(`[Source:${this.getId()}] ${message}`, error);
  }

  /**
   * Log a warning with source context
   */
  protected logWarn(message: string, data?: unknown): void {
    this.logger.warn(`[Source:${this.getId()}] ${message}`, data);
  }

  /**
   * Log info with source context
   */
  protected logInfo(message: string, data?: unknown): void {
    this.logger.info(`[Source:${this.getId()}] ${message}`, data);
  }

  /**
   * Get source information for identification
   */
  abstract getSourceInfo(): NewsSource;
}
