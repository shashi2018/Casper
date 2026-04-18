/**
 * RSS/Atom Feed Parser for specialized news sources
 */

import { NewsArticle, NewsSource, SourceType, NewsCategory, PaginatedNewsResponse, NewsQuery, SourceConfig } from '../../types';
import { DEFAULT_SOURCES, RSS_FEED_URLS } from '../../config';
import { generateArticleId } from '../../utils/helpers';
import { NewsSourceBase } from './base';

/**
 * Parsed RSS item
 */
interface RSSItem {
  title: string;
  link: string;
  description: string;
  content?: string;
  pubDate?: string;
  author?: string;
  image?: string;
  categories?: string[];
}

/**
 * Parsed feed
 */
interface RSSFeed {
  title: string;
  link: string;
  description: string;
  items: RSSItem[];
}

/**
 * RSS Feed source class extending NewsSourceBase
 */
export class RSSFeedSource extends NewsSourceBase {
  private sourceInfo: NewsSource;

  constructor(config?: Partial<SourceConfig>) {
    const defaultConfig = DEFAULT_SOURCES.find(s => s.type === SourceType.RSS_FEED);
    const sourceConfig: SourceConfig = {
      id: 'rss-feeds',
      type: SourceType.RSS_FEED,
      enabled: true,
      rateLimit: defaultConfig?.rateLimit || 60,
      retryAttempts: defaultConfig?.retryAttempts || 2,
      timeout: defaultConfig?.timeout || 10000,
      categories: defaultConfig?.categories,
      ...config,
    };
    super(sourceConfig);

    this.sourceInfo = {
      id: 'rss-feeds',
      name: 'RSS Feeds',
      type: SourceType.RSS_FEED,
      credibility: 0.7,
    };
  }

  /**
   * Get the source type
   */
  getSourceType(): SourceType {
    return SourceType.RSS_FEED;
  }

  /**
   * Get source information
   */
  getSourceInfo(): NewsSource {
    return this.sourceInfo;
  }

  /**
   * Fetch articles from all configured RSS feeds (alias for fetchNews)
   */
  async fetchArticles(query?: NewsQuery): Promise<PaginatedNewsResponse> {
    return this.fetchNews(query || {});
  }

  /**
   * Fetch articles from all configured RSS feeds
   */
  async fetchNews(query: NewsQuery = {}): Promise<PaginatedNewsResponse> {
    if (!this.isEnabled()) {
      throw new Error('RSS Feed source is disabled');
    }

    const acquired = await this.acquireRateLimit();
    if (!acquired) {
      throw new Error('Rate limit exceeded for RSS Feeds');
    }

    this.updateLastFetchTime();

    const allArticles: NewsArticle[] = [];

    for (const [feedId, feedConfig] of Object.entries(RSS_FEED_URLS)) {
      try {
        // Filter by category if specified
        if (query.categories && !query.categories.includes(feedConfig.category)) {
          continue;
        }

        const feed = await this.fetchFeed(feedConfig.url);
        const articles = feed.items.map(item => this.mapArticle(item, feedConfig.category, feedId));
        allArticles.push(...articles);
      } catch (error) {
        this.logError(`Failed to fetch RSS feed ${feedId}`, error);
      }
    }

    // Sort by date, newest first
    allArticles.sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());

    // Apply maxResults limit
    const limited = allArticles.slice(0, query.maxResults || allArticles.length);

    return {
      articles: limited,
      total: allArticles.length,
      page: query.page || 1,
      pageSize: query.maxResults || allArticles.length,
      hasMore: allArticles.length > (query.maxResults || allArticles.length),
    };
  }

  /**
   * Fetch articles from a specific feed
   */
  async fetchFromFeed(feedId: string, maxResults?: number): Promise<NewsArticle[]> {
    const feedConfig = RSS_FEED_URLS[feedId];
    if (!feedConfig) {
      throw new Error(`Unknown RSS feed: ${feedId}`);
    }

    const feed = await this.fetchFeed(feedConfig.url);
    const articles = feed.items.map(item => this.mapArticle(item, feedConfig.category, feedId));

    return articles.slice(0, maxResults || articles.length);
  }

  /**
   * Fetch and parse an RSS feed
   */
  private async fetchFeed(url: string): Promise<RSSFeed> {
    return this.fetchWithRetry<RSSFeed>(
      async () => {
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`Failed to fetch RSS feed: ${response.statusText}`);
        }

        const text = await response.text();
        return this.parseFeed(text);
      },
      2,
      1000,
      10000
    );
  }

  /**
   * Parse RSS/XML feed content
   */
  private parseFeed(xmlContent: string): RSSFeed {
    const isAtom = xmlContent.includes('<feed') && xmlContent.includes('xmlns="http://www.w3.org/2005/Atom"');
    
    if (isAtom) {
      return this.parseAtomFeed(xmlContent);
    }
    return this.parseRSSFeed(xmlContent);
  }

  /**
   * Parse RSS 2.0 feed
   */
  private parseRSSFeed(xmlContent: string): RSSFeed {
    const items: RSSItem[] = [];
    
    // Extract channel info
    const channelMatch = xmlContent.match(/<channel>([\s\S]*?)<\/channel>/);
    const channelContent = channelMatch ? channelMatch[1] : xmlContent;
    
    const title = this.extractTag(channelContent, 'title') || 'Unknown Feed';
    const link = this.extractTag(channelContent, 'link') || '';
    const description = this.extractTag(channelContent, 'description') || '';

    // Extract items
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;
    while ((match = itemRegex.exec(xmlContent)) !== null) {
      const itemContent = match[1];
      
      const item: RSSItem = {
        title: this.extractTag(itemContent, 'title') || '',
        link: this.extractTag(itemContent, 'link') || '',
        description: this.extractTag(itemContent, 'description') || '',
        content: this.extractTag(itemContent, 'content:encoded') || this.extractTag(itemContent, 'description'),
        pubDate: this.extractTag(itemContent, 'pubDate') || this.extractTag(itemContent, 'dc:date'),
        author: this.extractTag(itemContent, 'author') || this.extractTag(itemContent, 'dc:creator'),
        image: this.extractImage(itemContent),
        categories: this.extractCategories(itemContent),
      };

      if (item.title && item.link) {
        items.push(item);
      }
    }

    return { title, link, description, items };
  }

  /**
   * Parse Atom feed
   */
  private parseAtomFeed(xmlContent: string): RSSFeed {
    const items: RSSItem[] = [];

    // Extract feed info
    const title = this.extractTag(xmlContent, 'title') || 'Unknown Feed';
    const link = this.extractAtomLink(xmlContent);
    const subtitle = this.extractTag(xmlContent, 'subtitle') || '';

    // Extract entries
    const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
    let match;
    while ((match = entryRegex.exec(xmlContent)) !== null) {
      const entryContent = match[1];
      
      const item: RSSItem = {
        title: this.extractTag(entryContent, 'title') || '',
        link: this.extractAtomEntryLink(entryContent),
        description: this.extractTag(entryContent, 'summary') || this.extractTag(entryContent, 'content') || '',
        content: this.extractTag(entryContent, 'content'),
        pubDate: this.extractTag(entryContent, 'published') || this.extractTag(entryContent, 'updated'),
        author: this.extractTag(entryContent, 'name'),
        image: this.extractImage(entryContent),
        categories: this.extractCategories(entryContent),
      };

      if (item.title && item.link) {
        items.push(item);
      }
    }

    return { title, link, description: subtitle, items };
  }

  /**
   * Extract XML tag content
   */
  private extractTag(content: string, tagName: string): string | undefined {
    const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\/${tagName}>`, 'i');
    const match = content.match(regex);
    if (match) {
      // Strip HTML tags from content
      return match[1].replace(/<[^>]*>/g, '').trim();
    }
    return undefined;
  }

  /**
   * Extract link from Atom feed
   */
  private extractAtomLink(content: string): string {
    const match = content.match(/<link[^>]*href="([^"]*)"[^>]*\/?>/);
    return match ? match[1] : '';
  }

  /**
   * Extract link from Atom entry
   */
  private extractAtomEntryLink(content: string): string {
    // Prefer alternate link
    const alternateMatch = content.match(/<link[^>]*rel="alternate"[^>]*href="([^"]*)"[^>]*\/?>/);
    if (alternateMatch) return alternateMatch[1];
    
    // Fall back to self link
    const selfMatch = content.match(/<link[^>]*href="([^"]*)"[^>]*\/?>/);
    return selfMatch ? selfMatch[1] : '';
  }

  /**
   * Extract image from item
   */
  private extractImage(content: string): string | undefined {
    // Try enclosure
    const enclosureMatch = content.match(/<enclosure[^>]*url="([^"]*)"[^>]*\/?>/);
    if (enclosureMatch) return enclosureMatch[1];

    // Try media:content
    const mediaMatch = content.match(/<media:content[^>]*url="([^"]*)"[^>]*\/?>/);
    if (mediaMatch) return mediaMatch[1];

    // Try to extract from description HTML
    const imgMatch = content.match(/<img[^>]*src="([^"]*)"[^>]*\/?>/);
    if (imgMatch) return imgMatch[1];

    return undefined;
  }

  /**
   * Extract categories from item
   */
  private extractCategories(content: string): string[] {
    const categories: string[] = [];
    const regex = /<category[^>]*>([^<]*)<\/category>/g;
    let match;
    while ((match = regex.exec(content)) !== null) {
      if (match[1]) {
        categories.push(match[1].trim());
      }
    }
    return categories;
  }

  /**
   * Map RSS item to NewsArticle
   */
  private mapArticle(item: RSSItem, category: NewsCategory, feedId: string): NewsArticle {
    return {
      id: generateArticleId(feedId, item.link),
      title: item.title,
      description: item.description,
      content: item.content || item.description,
      url: item.link,
      imageUrl: item.image,
      source: this.sourceInfo,
      publishedAt: item.pubDate ? new Date(item.pubDate) : new Date(),
      author: item.author,
      category,
      language: 'en',
      tags: item.categories || [],
      raw: item as unknown as Record<string, unknown>,
    };
  }

  /**
   * Get list of available feeds
   */
  getAvailableFeeds(): Record<string, { url: string; category: NewsCategory }> {
    return { ...RSS_FEED_URLS };
  }
}

