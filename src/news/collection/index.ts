/**
 * Collection module exports
 */

// Source exports
export { NewsSourceBase } from './sources/base';
export { NewsApiSource } from './sources/news-api';
export { GDELTSource } from './sources/gdelt';
export { RSSFeedSource } from './sources/rss-feeds';
export { SocialMediaSource } from './sources/social-media';

// Ingestion pipeline
export { NewsIngestionPipeline } from './ingest/pipeline';
export { NewsDeduplicator } from './ingest/deduplication';

// Source Manager for managing multiple sources
import { NewsSourceBase } from './sources/base';
import { NewsApiSource } from './sources/news-api';
import { GDELTSource } from './sources/gdelt';
import { RSSFeedSource } from './sources/rss-feeds';
import { SocialMediaSource } from './sources/social-media';
import { SourceConfig, SourceType, NewsQuery, NewsArticle, PaginatedNewsResponse } from '../types';
import { DEFAULT_SOURCES } from '../config';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

/**
 * Source Manager - manages multiple news sources and coordinates fetching
 */
export class SourceManager {
  private sources: Map<string, NewsSourceBase> = new Map();

  constructor(sourceConfigs: SourceConfig[] = DEFAULT_SOURCES) {
    this.initializeSources(sourceConfigs);
  }

  /**
   * Initialize sources from configuration
   */
  private initializeSources(configs: SourceConfig[]): void {
    for (const config of configs) {
      const source = this.createSource(config);
      if (source) {
        this.sources.set(config.id, source);
      }
    }
  }

  /**
   * Create a source instance from configuration
   */
  private createSource(config: SourceConfig): NewsSourceBase | null {
    switch (config.type) {
      case SourceType.NEWS_API:
        return new NewsApiSource(config);
      case SourceType.GDELT:
        return new GDELTSource(config);
      case SourceType.RSS_FEED:
        return new RSSFeedSource(config);
      case SourceType.SOCIAL_MEDIA:
        return new SocialMediaSource(config);
      default:
        return null;
    }
  }

  /**
   * Get a source by ID
   */
  getSource(id: string): NewsSourceBase | undefined {
    return this.sources.get(id);
  }

  /**
   * Get all enabled sources
   */
  getEnabledSources(): NewsSourceBase[] {
    return Array.from(this.sources.values()).filter(s => s.isEnabled());
  }

  /**
   * Get all sources
   */
  getAllSources(): NewsSourceBase[] {
    return Array.from(this.sources.values());
  }

  /**
   * Fetch news from all enabled sources
   */
  async fetchAllNews(query: NewsQuery = {}): Promise<Map<string, PaginatedNewsResponse>> {
    const results = new Map<string, PaginatedNewsResponse>();
    const enabledSources = this.getEnabledSources();

    await Promise.allSettled(
      enabledSources.map(async (source) => {
        try {
          const response = await source.fetchNews(query);
          results.set(source.getId(), response);
        } catch (error) {
          _logger.error(`Failed to fetch from ${source.getId()}:`, error);
        }
      })
    );

    return results;
  }

  /**
   * Fetch news from a specific source
   */
  async fetchFromSource(sourceId: string, query: NewsQuery = {}): Promise<PaginatedNewsResponse | null> {
    const source = this.getSource(sourceId);
    if (!source) {
      throw new Error(`Unknown source: ${sourceId}`);
    }

    if (!source.isEnabled()) {
      throw new Error(`Source ${sourceId} is disabled`);
    }

    return source.fetchNews(query);
  }

  /**
   * Add a new source dynamically
   */
  addSource(config: SourceConfig): void {
    const source = this.createSource(config);
    if (source) {
      this.sources.set(config.id, source);
    }
  }

  /**
   * Remove a source by ID
   */
  removeSource(id: string): boolean {
    return this.sources.delete(id);
  }

  /**
   * Get source status information
   */
  getSourceStatus(): Array<{
    id: string;
    name: string;
    type: SourceType;
    enabled: boolean;
    lastFetchTime: Date | null;
    rateLimit: number;
  }> {
    return this.getAllSources().map(source => ({
      id: source.getId(),
      name: source.getName(),
      type: source.getSourceType(),
      enabled: source.isEnabled(),
      lastFetchTime: source.getLastFetchTime(),
      rateLimit: source.getRateLimit(),
    }));
  }
}
