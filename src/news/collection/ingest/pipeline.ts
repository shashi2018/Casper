/**
 * News Ingestion Pipeline
 * Orchestrates the collection, deduplication, and storage of news articles
 */

import { NewsArticle, NewsQuery, SourceConfig, IngestionStatus } from '../../types';
import { NewsApiSource } from '../sources/news-api';
import { GDELTSource } from '../sources/gdelt';
import { RSSFeedSource } from '../sources/rss-feeds';
import { SocialMediaSource } from '../sources/social-media';
import { NewsDeduplicator } from './deduplication';
import { DEFAULT_SOURCES } from '../../config';

/**
 * News Ingestion Pipeline class
 */
export class NewsIngestionPipeline {
  private sources: Map<string, NewsApiSource | GDELTSource | RSSFeedSource | SocialMediaSource> = new Map();
  private deduplicator: NewsDeduplicator;
  private statusMap: Map<string, IngestionStatus> = new Map();
  private onArticleIngested?: (article: NewsArticle) => void;
  private onError?: (sourceId: string, error: Error) => void;

  constructor(options?: {
    onArticleIngested?: (article: NewsArticle) => void;
    onError?: (sourceId: string, error: Error) => void;
  }) {
    this.deduplicator = new NewsDeduplicator();
    this.onArticleIngested = options?.onArticleIngested;
    this.onError = options?.onError;
    this.initializeSources();
  }

  /**
   * Initialize all configured sources
   */
  private initializeSources(): void {
    for (const config of DEFAULT_SOURCES) {
      if (!config.enabled) continue;

      switch (config.type) {
        case 'news_api':
          this.sources.set(config.id, new NewsApiSource(config.apiKey));
          break;
        case 'gdelt':
          this.sources.set(config.id, new GDELTSource());
          break;
        case 'rss_feed':
          this.sources.set(config.id, new RSSFeedSource());
          break;
        case 'social_media':
          this.sources.set(config.id, new SocialMediaSource(config.apiKey));
          break;
      }

      this.statusMap.set(config.id, {
        sourceId: config.id,
        lastIngestion: new Date(0),
        articlesIngested: 0,
        articlesDeduplicated: 0,
        errors: [],
        status: 'active',
      });
    }
  }

  /**
   * Run ingestion for all sources
   */
  async runIngestion(query?: NewsQuery): Promise<NewsArticle[]> {
    const allArticles: NewsArticle[] = [];
    const errors: string[] = [];

    for (const [sourceId, source] of this.sources) {
      try {
        const status = this.statusMap.get(sourceId);
        if (!status) continue;

        status.status = 'active';
        
        const articles = await this.fetchFromSource(source, query);
        const uniqueArticles = this.deduplicator.deduplicateBatch(articles);

        status.articlesIngested += articles.length;
        status.articlesDeduplicated += articles.length - uniqueArticles.length;
        status.lastIngestion = new Date();

        for (const article of uniqueArticles) {
          allArticles.push(article);
          this.onArticleIngested?.(article);
        }
      } catch (error) {
        const err = error as Error;
        errors.push(err.message);
        const status = this.statusMap.get(sourceId);
        if (status) {
          status.status = 'error';
          status.errors.push(err.message);
        }
        this.onError?.(sourceId, err);
      }
    }

    return allArticles;
  }

  /**
   * Run ingestion for a specific source
   */
  async runSourceIngestion(sourceId: string, query?: NewsQuery): Promise<NewsArticle[]> {
    const source = this.sources.get(sourceId);
    if (!source) {
      throw new Error(`Unknown source: ${sourceId}`);
    }

    const articles = await this.fetchFromSource(source, query);
    const uniqueArticles = this.deduplicator.deduplicateBatch(articles);

    const status = this.statusMap.get(sourceId);
    if (status) {
      status.articlesIngested += articles.length;
      status.articlesDeduplicated += articles.length - uniqueArticles.length;
      status.lastIngestion = new Date();
    }

    for (const article of uniqueArticles) {
      this.onArticleIngested?.(article);
    }

    return uniqueArticles;
  }

  /**
   * Fetch articles from a source
   */
  private async fetchFromSource(
    source: NewsApiSource | GDELTSource | RSSFeedSource | SocialMediaSource,
    query?: NewsQuery
  ): Promise<NewsArticle[]> {
    const defaultQuery: NewsQuery = {
      maxResults: 50,
      ...query,
    };

    if (source instanceof NewsApiSource) {
      const response = await source.fetchArticles(defaultQuery);
      return response.articles;
    } else if (source instanceof GDELTSource) {
      const response = await source.fetchArticles(defaultQuery);
      return response.articles;
    } else if (source instanceof RSSFeedSource) {
      const response = await source.fetchArticles(defaultQuery);
      return response.articles;
    } else if (source instanceof SocialMediaSource) {
      const response = await source.fetchArticles(defaultQuery);
      return response.articles;
    }

    return [];
  }

  /**
   * Get ingestion status for all sources
   */
  getStatus(): Map<string, IngestionStatus> {
    return new Map(this.statusMap);
  }

  /**
   * Get ingestion status for a specific source
   */
  getSourceStatus(sourceId: string): IngestionStatus | undefined {
    return this.statusMap.get(sourceId);
  }

  /**
   * Get the deduplicator instance
   */
  getDeduplicator(): NewsDeduplicator {
    return this.deduplicator;
  }

  /**
   * Reset the pipeline state
   */
  reset(): void {
    this.deduplicator.clear();
    for (const [, status] of this.statusMap) {
      status.articlesIngested = 0;
      status.articlesDeduplicated = 0;
      status.errors = [];
      status.status = 'active';
    }
  }
}
