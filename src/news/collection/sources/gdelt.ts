/**
 * GDELT Project source integration
 * https://www.gdeltproject.org/
 */

import { NewsArticle, NewsSource, SourceType, NewsCategory, NewsQuery, PaginatedNewsResponse, SentimentScore, SentimentLabel, SourceConfig } from '../../types';
import { DEFAULT_SOURCES } from '../../config';
import { generateArticleId } from '../../utils/helpers';
import { NewsSourceBase } from './base';

interface GDELTResponse {
  articles: Array<{
    url: string;
    title: string;
    source: string;
    country: string;
    language: string;
    published: string;
    themes: string;
    persons: string;
    organizations: string;
    tone: string;
    url_mobile: string;
    social_image: string;
    domain: string;
  }>;
}

/**
 * GDELT source class extending NewsSourceBase
 */
export class GDELTSource extends NewsSourceBase {
  private baseUrl = 'https://api.gdeltproject.org/api/v2/doc/doc';
  private sourceInfo: NewsSource;

  constructor(config?: Partial<SourceConfig>) {
    const defaultConfig = DEFAULT_SOURCES.find(s => s.type === SourceType.GDELT);
    const sourceConfig: SourceConfig = {
      id: 'gdelt',
      type: SourceType.GDELT,
      enabled: true,
      url: 'https://api.gdeltproject.org/api/v2/doc/doc',
      rateLimit: defaultConfig?.rateLimit || 30,
      retryAttempts: defaultConfig?.retryAttempts || 3,
      timeout: defaultConfig?.timeout || 15000,
      categories: defaultConfig?.categories,
      languages: defaultConfig?.languages,
      ...config,
    };
    super(sourceConfig);

    this.sourceInfo = {
      id: 'gdelt',
      name: 'GDELT Project',
      type: SourceType.GDELT,
      url: 'https://www.gdeltproject.org',
      credibility: 0.75,
    };
  }

  /**
   * Get the source type
   */
  getSourceType(): SourceType {
    return SourceType.GDELT;
  }

  /**
   * Get source information
   */
  getSourceInfo(): NewsSource {
    return this.sourceInfo;
  }

  /**
   * Fetch news articles from GDELT (alias for fetchNews)
   */
  async fetchArticles(query: NewsQuery): Promise<PaginatedNewsResponse> {
    return this.fetchNews(query);
  }

  /**
   * Fetch news articles from GDELT
   */
  async fetchNews(query: NewsQuery): Promise<PaginatedNewsResponse> {
    if (!this.isEnabled()) {
      throw new Error('GDELT source is disabled');
    }

    const acquired = await this.acquireRateLimit();
    if (!acquired) {
      throw new Error('Rate limit exceeded for GDELT');
    }

    this.updateLastFetchTime();

    const params = this.buildQueryParams(query);
    const url = `${this.baseUrl}?${params.toString()}`;

    const response = await this.fetchWithRetry<GDELTResponse>(
      async () => {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`GDELT request failed: ${res.statusText}`);
        }
        return res.json() as Promise<GDELTResponse>;
      }
    );

    const articles = (response.articles || []).map(article => this.mapArticle(article));

    return {
      articles,
      total: articles.length,
      page: query.page || 1,
      pageSize: query.maxResults || 50,
      hasMore: articles.length >= (query.maxResults || 50),
    };
  }

  /**
   * Build query parameters for GDELT API
   */
  private buildQueryParams(query: NewsQuery): URLSearchParams {
    const params = new URLSearchParams();
    params.set('format', 'json');
    params.set('maxrecords', String(query.maxResults || 50));
    params.set('sort', 'datedesc');

    // Build query string
    const queryParts: string[] = [];

    if (query.keywords && query.keywords.length > 0) {
      queryParts.push(query.keywords.join(' '));
    }

    if (query.categories && query.categories.length > 0) {
      const themes = query.categories.map(cat => this.mapCategoryToTheme(cat)).filter(Boolean);
      if (themes.length > 0) {
        queryParts.push(`themes:${themes.join('|')}`);
      }
    }

    if (query.languages && query.languages.length > 0) {
      params.set('lang', query.languages.join('|'));
    }

    if (query.countries && query.countries.length > 0) {
      params.set('sourcecountry', query.countries.join('|'));
    }

    if (query.dateFrom) {
      params.set('startdatetime', this.formatGDELTDate(query.dateFrom));
    }

    if (query.dateTo) {
      params.set('enddatetime', this.formatGDELTDate(query.dateTo));
    }

    if (queryParts.length > 0) {
      params.set('query', queryParts.join(' '));
    }

    return params;
  }

  /**
   * Map internal category to GDELT theme
   */
  private mapCategoryToTheme(category: NewsCategory): string | null {
    const themeMap: Record<NewsCategory, string | null> = {
      [NewsCategory.SPACE]: 'SPACE',
      [NewsCategory.POLITICS]: 'POLITICS',
      [NewsCategory.SCIENCE]: 'SCIENCE',
      [NewsCategory.AI]: 'TECHNOLOGY',
      [NewsCategory.TECHNOLOGY]: 'TECHNOLOGY',
      [NewsCategory.BUSINESS]: 'ECONOMY',
      [NewsCategory.HEALTH]: 'HEALTH',
      [NewsCategory.ENTERTAINMENT]: 'ENTERTAINMENT',
      [NewsCategory.SPORTS]: 'SPORTS',
      [NewsCategory.GENERAL]: null,
    };
    return themeMap[category];
  }

  /**
   * Format date for GDELT API
   */
  private formatGDELTDate(date: Date): string {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }

  /**
   * Map GDELT response to NewsArticle
   */
  private mapArticle(article: GDELTResponse['articles'][0]): NewsArticle {
    const sentiment = this.parseTone(article.tone);

    return {
      id: generateArticleId('gdelt', article.url),
      title: article.title || '',
      description: '',
      content: '',
      url: article.url,
      imageUrl: article.social_image || undefined,
      source: this.sourceInfo,
      publishedAt: new Date(article.published),
      author: undefined,
      category: this.detectCategory(article.themes),
      language: article.language || 'en',
      country: article.country || undefined,
      sentiment,
      tags: this.extractTags(article),
      raw: article as Record<string, unknown>,
    };
  }

  /**
   * Parse GDELT tone to sentiment score
   */
  private parseTone(toneStr: string): SentimentScore | undefined {
    if (!toneStr) return undefined;

    try {
      const tones = toneStr.split(',').map(t => parseFloat(t.trim()));
      const score = tones[0] || 0; // Overall tone
      const magnitude = Math.abs(score);

      let label: SentimentLabel;
      if (score > 0.1) {
        label = SentimentLabel.POSITIVE;
      } else if (score < -0.1) {
        label = SentimentLabel.NEGATIVE;
      } else {
        label = SentimentLabel.NEUTRAL;
      }

      return { score, magnitude, label };
    } catch {
      return undefined;
    }
  }

  /**
   * Detect category from themes
   */
  private detectCategory(themes: string): NewsCategory {
    const themesLower = themes.toLowerCase();

    if (themesLower.includes('space')) return NewsCategory.SPACE;
    if (themesLower.includes('politics') || themesLower.includes('government')) return NewsCategory.POLITICS;
    if (themesLower.includes('science') || themesLower.includes('research')) return NewsCategory.SCIENCE;
    if (themesLower.includes('technology') || themesLower.includes('ai') || themesLower.includes('computer')) return NewsCategory.AI;
    if (themesLower.includes('economy') || themesLower.includes('business') || themesLower.includes('finance')) return NewsCategory.BUSINESS;
    if (themesLower.includes('health') || themesLower.includes('medical') || themesLower.includes('disease')) return NewsCategory.HEALTH;

    return NewsCategory.GENERAL;
  }

  /**
   * Extract tags from article metadata
   */
  private extractTags(article: GDELTResponse['articles'][0]): string[] {
    const tags: string[] = [];

    if (article.persons) {
      tags.push(...article.persons.split(',').map(p => p.trim()).filter(Boolean));
    }

    if (article.organizations) {
      tags.push(...article.organizations.split(',').map(o => o.trim()).filter(Boolean));
    }

    if (article.themes) {
      tags.push(...article.themes.split(',').map(t => t.trim()).filter(Boolean));
    }

    return tags.slice(0, 20);
  }

  /**
   * Fetch trending topics from GDELT
   */
  async fetchTrendingTopics(hoursBack: number = 24): Promise<string[]> {
    const params = new URLSearchParams();
    params.set('format', 'json');
    params.set('mode', 'artlist');
    params.set('maxrecords', '100');
    params.set('sort', 'datedesc');
    params.set('startdatetime', this.formatGDELTDate(new Date(Date.now() - hoursBack * 60 * 60 * 1000)));
    params.set('enddatetime', this.formatGDELTDate(new Date()));

    const url = `${this.baseUrl}?${params.toString()}`;

    const response = await this.fetchWithRetry<GDELTResponse>(
      async () => {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`GDELT trending request failed: ${res.statusText}`);
        }
        return res.json() as Promise<GDELTResponse>;
      }
    );

    const themeCounts: Record<string, number> = {};
    for (const article of response.articles || []) {
      if (article.themes) {
        const themes = article.themes.split(',').map(t => t.trim()).filter(Boolean);
        for (const theme of themes) {
          themeCounts[theme] = (themeCounts[theme] || 0) + 1;
        }
      }
    }

    return Object.entries(themeCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 20)
      .map(([theme]) => theme);
  }
}
