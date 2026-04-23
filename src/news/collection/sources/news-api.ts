/**
 * NewsAPI source integration
 * https://newsapi.org/
 */

import { NewsArticle, NewsSource, SourceType, NewsCategory, NewsQuery, PaginatedNewsResponse, SourceConfig } from '../../types';
import { DEFAULT_SOURCES } from '../../config';
import { generateArticleId } from '../../utils/helpers';
import { NewsSourceBase } from './base';
import { loadSecret } from '../../../utils/secrets/load-secret';

interface NewsApiResponse {
  status: string;
  totalResults: number;
  articles: Array<{
    source: { id: string | null; name: string };
    author: string | null;
    title: string;
    description: string;
    url: string;
    urlToImage: string | null;
    publishedAt: string;
    content: string | null;
  }>;
}

/**
 * NewsAPI source class extending NewsSourceBase
 */
export class NewsApiSource extends NewsSourceBase {
  private apiKey: string;
  private baseUrl = 'https://newsapi.org/v2';
  private sourceInfo: NewsSource;

  constructor(apiKeyOrConfig?: string | Partial<SourceConfig>) {
    const defaultConfig = DEFAULT_SOURCES.find(s => s.type === SourceType.NEWS_API);
    const apiKey = typeof apiKeyOrConfig === 'string' 
      ? apiKeyOrConfig 
      : apiKeyOrConfig?.apiKey;
    
    const sourceConfig: SourceConfig = {
      id: 'newsapi',
      type: SourceType.NEWS_API,
      enabled: true,
      apiKey: apiKey || undefined,
      rateLimit: defaultConfig?.rateLimit || 100,
      retryAttempts: defaultConfig?.retryAttempts || 3,
      timeout: defaultConfig?.timeout || 10000,
      categories: defaultConfig?.categories,
      languages: defaultConfig?.languages,
    };
    super(sourceConfig);

    this.apiKey = apiKey || '';
    this.sourceInfo = {
      id: 'newsapi',
      name: 'NewsAPI',
      type: SourceType.NEWS_API,
      url: 'https://newsapi.org',
      credibility: 0.8,
    };
  }

  /**
   * Get the source type
   */
  getSourceType(): SourceType {
    return SourceType.NEWS_API;
  }

  /**
   * Get source information
   */
  getSourceInfo(): NewsSource {
    return this.sourceInfo;
  }

  /**
   * Fetch news articles based on query (alias for fetchNews)
   */
  async fetchArticles(query: NewsQuery): Promise<PaginatedNewsResponse> {
    return this.fetchNews(query);
  }

  /**
   * Fetch news articles based on query
   */
  async fetchNews(query: NewsQuery): Promise<PaginatedNewsResponse> {
    if (!this.apiKey) {
      this.apiKey = await loadSecret('NEWS_API_KEY');
    }

    if (!this.isEnabled()) {
      throw new Error('NewsAPI source is disabled');
    }

    const acquired = await this.acquireRateLimit();
    if (!acquired) {
      throw new Error('Rate limit exceeded for NewsAPI');
    }

    this.updateLastFetchTime();

    const params = this.buildQueryParams(query);
    const url = `${this.baseUrl}/everything?${params.toString()}`;

    const response = await this.fetchWithRetry<NewsApiResponse>(
      async () => {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`NewsAPI request failed: ${res.statusText}`);
        }
        return res.json() as Promise<NewsApiResponse>;
      }
    );

    if (response.status !== 'ok') {
      this.logError('NewsAPI returned error status');
      throw new Error('NewsAPI returned error status');
    }

    const articles = response.articles.map(article => this.mapArticle(article));

    return {
      articles,
      total: response.totalResults,
      page: query.page || 1,
      pageSize: query.maxResults || 20,
      hasMore: articles.length >= (query.maxResults || 20),
    };
  }

  /**
   * Fetch top headlines
   */
  async fetchTopHeadlines(query: NewsQuery): Promise<PaginatedNewsResponse> {
    if (!this.apiKey) {
      throw new Error('NewsAPI key not configured');
    }

    const acquired = await this.acquireRateLimit();
    if (!acquired) {
      throw new Error('Rate limit exceeded for NewsAPI');
    }

    this.updateLastFetchTime();

    const params = new URLSearchParams();
    
    if (query.categories && query.categories.length > 0) {
      params.set('category', this.mapCategory(query.categories[0]));
    }
    
    if (query.countries && query.countries.length > 0) {
      params.set('country', query.countries[0]);
    }
    
    if (query.languages && query.languages.length > 0) {
      params.set('language', query.languages[0]);
    }
    
    params.set('pageSize', String(query.maxResults || 20));
    params.set('apiKey', this.apiKey);

    const url = `${this.baseUrl}/top-headlines?${params.toString()}`;

    const response = await this.fetchWithRetry<NewsApiResponse>(
      async () => {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`NewsAPI request failed: ${res.statusText}`);
        }
        return res.json() as Promise<NewsApiResponse>;
      }
    );

    if (response.status !== 'ok') {
      this.logError('NewsAPI returned error status');
      throw new Error('NewsAPI returned error status');
    }

    const articles = response.articles.map(article => this.mapArticle(article));

    return {
      articles,
      total: response.totalResults,
      page: 1,
      pageSize: query.maxResults || 20,
      hasMore: articles.length >= (query.maxResults || 20),
    };
  }

  /**
   * Build query parameters for the API
   */
  private buildQueryParams(query: NewsQuery): URLSearchParams {
    const params = new URLSearchParams();
    
    if (query.keywords && query.keywords.length > 0) {
      params.set('q', query.keywords.join(' '));
    }
    
    if (query.categories && query.categories.length > 0) {
      params.set('category', this.mapCategory(query.categories[0]));
    }
    
    if (query.languages && query.languages.length > 0) {
      params.set('language', query.languages[0]);
    }
    
    if (query.countries && query.countries.length > 0) {
      params.set('country', query.countries[0]);
    }
    
    if (query.dateFrom) {
      params.set('from', query.dateFrom.toISOString().split('T')[0]);
    }
    
    if (query.dateTo) {
      params.set('to', query.dateTo.toISOString().split('T')[0]);
    }
    
    params.set('pageSize', String(query.maxResults || 20));
    params.set('page', String(query.page || 1));
    params.set('apiKey', this.apiKey);

    return params;
  }

  /**
   * Map API response to NewsArticle
   */
  private mapArticle(article: NewsApiResponse['articles'][0]): NewsArticle {
    return {
      id: generateArticleId('newsapi', article.url),
      title: article.title || '',
      description: article.description || '',
      content: article.content || '',
      url: article.url,
      imageUrl: article.urlToImage || undefined,
      source: this.sourceInfo,
      publishedAt: new Date(article.publishedAt),
      author: article.author || undefined,
      category: NewsCategory.GENERAL,
      language: 'en',
      tags: [],
      raw: article as Record<string, unknown>,
    };
  }

  /**
   * Map internal category to NewsAPI category
   */
  private mapCategory(category: NewsCategory): string {
    const categoryMap: Record<NewsCategory, string> = {
      [NewsCategory.SPACE]: 'science',
      [NewsCategory.POLITICS]: 'politics',
      [NewsCategory.SCIENCE]: 'science',
      [NewsCategory.AI]: 'technology',
      [NewsCategory.TECHNOLOGY]: 'technology',
      [NewsCategory.BUSINESS]: 'business',
      [NewsCategory.HEALTH]: 'health',
      [NewsCategory.ENTERTAINMENT]: 'entertainment',
      [NewsCategory.SPORTS]: 'sports',
      [NewsCategory.GENERAL]: 'general',
    };
    return categoryMap[category] || 'general';
  }

  /**
   * Get available sources
   */
  async getSources(): Promise<NewsSource[]> {
    if (!this.apiKey) {
      this.apiKey = await loadSecret('NEWS_API_KEY');
    }

    const url = `${this.baseUrl}/sources?apiKey=${this.apiKey}`;

    const response = await this.fetchWithRetry<{ status: string; sources: Array<{ id: string; name: string; category: string; language: string; country: string }> }>(
      async () => {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`NewsAPI sources request failed: ${res.statusText}`);
        }
        return res.json() as Promise<{ status: string; sources: Array<{ id: string; name: string; category: string; language: string; country: string }> }>;
      }
    );

    return response.sources.map(s => ({
      id: s.id,
      name: s.name,
      type: SourceType.NEWS_API,
      credibility: 0.7,
    }));
  }
}
