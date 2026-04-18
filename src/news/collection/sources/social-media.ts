/**
 * Social Media source integration (Twitter/X API)
 * Note: Requires Twitter API v2 access
 */

import { NewsArticle, NewsSource, SourceType, NewsCategory, NewsQuery, PaginatedNewsResponse, SourceConfig } from '../../types';
import { DEFAULT_SOURCES } from '../../config';
import { generateArticleId } from '../../utils/helpers';
import { NewsSourceBase } from './base';

// Declare process.env for TypeScript
declare const process: {
  env: Record<string, string | undefined>;
};

/**
 * Twitter API response tweet
 */
interface Tweet {
  id: string;
  text: string;
  author_id: string;
  created_at: string;
  public_metrics?: {
    retweet_count: number;
    reply_count: number;
    like_count: number;
    quote_count: number;
  };
  entities?: {
    urls?: Array<{ url: string; expanded_url: string; title?: string }>;
    hashtags?: Array<{ tag: string }>;
  };
}

interface TwitterUser {
  id: string;
  name: string;
  username: string;
  verified?: boolean;
}

interface TwitterSearchResponse {
  data: Tweet[];
  includes?: {
    users?: TwitterUser[];
  };
  meta?: {
    result_count: number;
    next_token?: string;
  };
}

/**
 * Social Media source class extending NewsSourceBase
 */
export class SocialMediaSource extends NewsSourceBase {
  private baseUrl = 'https://api.twitter.com/2';
  private bearerToken: string;
  private sourceInfo: NewsSource;

  constructor(bearerTokenOrConfig?: string | Partial<SourceConfig>) {
    const defaultConfig = DEFAULT_SOURCES.find(s => s.type === SourceType.SOCIAL_MEDIA);
    const bearerToken = typeof bearerTokenOrConfig === 'string' 
      ? bearerTokenOrConfig 
      : bearerTokenOrConfig?.apiKey;

    const sourceConfig: SourceConfig = {
      id: 'twitter',
      type: SourceType.SOCIAL_MEDIA,
      enabled: false, // Requires additional setup
      apiKey: bearerToken || process.env.TWITTER_BEARER_TOKEN,
      rateLimit: defaultConfig?.rateLimit || 450,
      retryAttempts: defaultConfig?.retryAttempts || 3,
      timeout: defaultConfig?.timeout || 10000,
      categories: defaultConfig?.categories,
      ...(typeof bearerTokenOrConfig === 'object' ? bearerTokenOrConfig : {}),
    };
    super(sourceConfig);

    this.bearerToken = bearerToken || process.env.TWITTER_BEARER_TOKEN || '';
    this.sourceInfo = {
      id: 'twitter',
      name: 'Twitter/X',
      type: SourceType.SOCIAL_MEDIA,
      url: 'https://twitter.com',
      credibility: 0.5, // Lower credibility due to unverified content
    };
  }

  /**
   * Get the source type
   */
  getSourceType(): SourceType {
    return SourceType.SOCIAL_MEDIA;
  }

  /**
   * Get source information
   */
  getSourceInfo(): NewsSource {
    return this.sourceInfo;
  }

  /**
   * Fetch tweets as news articles (alias for fetchNews)
   */
  async fetchArticles(query: NewsQuery): Promise<PaginatedNewsResponse> {
    return this.fetchNews(query);
  }

  /**
   * Fetch tweets as news articles
   */
  async fetchNews(query: NewsQuery): Promise<PaginatedNewsResponse> {
    if (!this.bearerToken) {
      throw new Error('Twitter Bearer Token not configured');
    }

    if (!this.isEnabled()) {
      throw new Error('Twitter source is disabled');
    }

    const acquired = await this.acquireRateLimit();
    if (!acquired) {
      throw new Error('Rate limit exceeded for Twitter API');
    }

    this.updateLastFetchTime();

    const searchQuery = this.buildSearchQuery(query);
    const params = new URLSearchParams();
    params.set('query', searchQuery);
    params.set('max_results', String(Math.min(query.maxResults || 100, 100)));
    params.set('tweet.fields', 'created_at,public_metrics,entities');
    params.set('expansions', 'author_id');
    params.set('user.fields', 'name,username,verified');

    const url = `${this.baseUrl}/tweets/search/recent?${params.toString()}`;

    const response = await this.fetchWithRetry<TwitterSearchResponse>(
      async () => {
        const res = await fetch(url, {
          headers: {
            'Authorization': `Bearer ${this.bearerToken}`,
            'Content-Type': 'application/json',
          },
        });
        if (!res.ok) {
          throw new Error(`Twitter API request failed: ${res.statusText}`);
        }
        return res.json() as Promise<TwitterSearchResponse>;
      }
    );

    const userMap = new Map<string, TwitterUser>();
    for (const user of response.includes?.users || []) {
      userMap.set(user.id, user);
    }

    const articles = (response.data || []).map(tweet => 
      this.mapTweetToArticle(tweet, userMap.get(tweet.author_id))
    );

    return {
      articles,
      total: response.meta?.result_count || 0,
      page: query.page || 1,
      pageSize: query.maxResults || 100,
      hasMore: !!response.meta?.next_token,
    };
  }

  /**
   * Build Twitter search query from NewsQuery
   */
  private buildSearchQuery(query: NewsQuery): string {
    const parts: string[] = [];

    if (query.keywords && query.keywords.length > 0) {
      parts.push(query.keywords.join(' '));
    }

    if (query.categories && query.categories.length > 0) {
      const categoryKeywords = query.categories.map(this.mapCategoryToKeyword).filter(Boolean);
      if (categoryKeywords.length > 0) {
        parts.push(`(${categoryKeywords.join(' OR ')})`);
      }
    }

    // Exclude retweets by default
    parts.push('-is:retweet');

    // Only include tweets with links for news content
    parts.push('has:links');

    // Filter by language
    if (query.languages && query.languages.length > 0) {
      parts.push(`lang:${query.languages[0]}`);
    }

    return parts.join(' ');
  }

  /**
   * Map category to Twitter search keyword
   */
  private mapCategoryToKeyword(category: NewsCategory): string | null {
    const keywordMap: Record<NewsCategory, string | null> = {
      [NewsCategory.SPACE]: 'space OR NASA OR SpaceX',
      [NewsCategory.POLITICS]: 'politics OR government',
      [NewsCategory.SCIENCE]: 'science OR research',
      [NewsCategory.AI]: 'AI OR machinelearning OR LLM OR GPT',
      [NewsCategory.TECHNOLOGY]: 'tech OR technology',
      [NewsCategory.BUSINESS]: 'business OR finance OR stocks',
      [NewsCategory.HEALTH]: 'health OR medical',
      [NewsCategory.ENTERTAINMENT]: 'entertainment OR movies OR music',
      [NewsCategory.SPORTS]: 'sports OR NFL OR NBA',
      [NewsCategory.GENERAL]: null,
    };
    return keywordMap[category];
  }

  /**
   * Map tweet to NewsArticle
   */
  private mapTweetToArticle(tweet: Tweet, user?: TwitterUser): NewsArticle {
    // Extract URL from tweet entities
    const url = tweet.entities?.urls?.[0]?.expanded_url || `https://twitter.com/${user?.username}/status/${tweet.id}`;
    const title = tweet.entities?.urls?.[0]?.title || tweet.text.slice(0, 100);

    return {
      id: generateArticleId('twitter', tweet.id),
      title,
      description: tweet.text,
      content: tweet.text,
      url,
      imageUrl: undefined,
      source: this.sourceInfo,
      publishedAt: new Date(tweet.created_at),
      author: user ? `@${user.username}` : undefined,
      category: this.detectCategory(tweet.text),
      language: 'en',
      tags: tweet.entities?.hashtags?.map(h => h.tag) || [],
      raw: tweet as unknown as Record<string, unknown>,
    };
  }

  /**
   * Detect category from tweet text
   */
  private detectCategory(text: string): NewsCategory {
    const textLower = text.toLowerCase();

    if (textLower.includes('space') || textLower.includes('nasa') || textLower.includes('spacex')) {
      return NewsCategory.SPACE;
    }
    if (textLower.includes('politics') || textLower.includes('congress') || textLower.includes('election')) {
      return NewsCategory.POLITICS;
    }
    if (textLower.includes('science') || textLower.includes('research') || textLower.includes('study')) {
      return NewsCategory.SCIENCE;
    }
    if (textLower.includes('ai ') || textLower.includes('machine learning') || textLower.includes('llm') || textLower.includes('gpt')) {
      return NewsCategory.AI;
    }
    if (textLower.includes('tech') || textLower.includes('technology') || textLower.includes('software')) {
      return NewsCategory.TECHNOLOGY;
    }
    if (textLower.includes('business') || textLower.includes('finance') || textLower.includes('stocks')) {
      return NewsCategory.BUSINESS;
    }
    if (textLower.includes('health') || textLower.includes('medical') || textLower.includes('covid')) {
      return NewsCategory.HEALTH;
    }
    if (textLower.includes('entertainment') || textLower.includes('movie') || textLower.includes('music')) {
      return NewsCategory.ENTERTAINMENT;
    }
    if (textLower.includes('sports') || textLower.includes('nfl') || textLower.includes('nba')) {
      return NewsCategory.SPORTS;
    }

    return NewsCategory.GENERAL;
  }

  /**
   * Fetch trending topics from Twitter
   */
  async fetchTrendingTopics(woeid: string = '1'): Promise<string[]> {
    if (!this.bearerToken) {
      throw new Error('Twitter Bearer Token not configured');
    }

    // Note: Twitter API v2 doesn't have a direct trending endpoint
    // This would require the Twitter API v1.1 trends endpoint
    // For now, return empty array - implement with proper API access
    return [];
  }
}
