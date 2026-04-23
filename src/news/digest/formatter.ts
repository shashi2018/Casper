/**
 * News Digest Formatter - Multi-format output formatting
 * 
 * Provides formatting for brief, detailed, audio-ready, Telegram bot,
 * email, and JSON output formats.
 * 
 * @module @casper/news/digest/formatter
 */

import {
  NewsArticle,
  NewsCategory,
  NewsDigest,
  DigestArticle,
  TrendInsight,
  DigestFormat
} from '../types';
import { ArticleSummary } from './summarizer';
import { getLogger } from '../../bot/utils/logger';

/**
 * Output format types
 */
export enum OutputFormat {
  BRIEF = 'brief',
  DETAILED = 'detailed',
  AUDIO_READY = 'audio_ready',
  TELEGRAM = 'telegram',
  EMAIL = 'email',
  JSON = 'json'
}

/**
 * Formatted digest output
 */
export interface FormattedDigest {
  format: OutputFormat;
  content: string;
  metadata: DigestMetadata;
  generatedAt: Date;
}

/**
 * Digest metadata
 */
export interface DigestMetadata {
  digestId: string;
  userId: string;
  articleCount: number;
  categories: NewsCategory[];
  generationTimeMs: number;
  format: OutputFormat;
}

/**
 * Email template configuration
 */
export interface EmailTemplateConfig {
  /** Primary color for email template */
  primaryColor: string;
  /** Logo URL */
  logoUrl?: string;
  /** Footer text */
  footerText: string;
  /** Unsubscribe URL */
  unsubscribeUrl?: string;
}

/**
 * Default email template configuration
 */
export const DEFAULT_EMAIL_CONFIG: EmailTemplateConfig = {
  primaryColor: '#1a73e8',
  footerText: 'Casper News Digest',
  unsubscribeUrl: undefined
};

/**
 * Telegram inline button
 */
export interface TelegramInlineButton {
  text: string;
  url?: string;
  callbackData?: string;
}

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Category display names
 */
const CATEGORY_DISPLAY_NAMES: Record<NewsCategory, string> = {
  [NewsCategory.POLITICS]: 'Politics',
  [NewsCategory.SCIENCE]: 'Science',
  [NewsCategory.TECHNOLOGY]: 'Technology',
  [NewsCategory.AI]: 'Artificial Intelligence',
  [NewsCategory.SPACE]: 'Space',
  [NewsCategory.BUSINESS]: 'Business',
  [NewsCategory.HEALTH]: 'Health',
  [NewsCategory.ENTERTAINMENT]: 'Entertainment',
  [NewsCategory.SPORTS]: 'Sports',
  [NewsCategory.GENERAL]: 'General'
};

/**
 * News Digest Formatter
 * 
 * Formats digest content into multiple output formats including
 * brief, detailed, audio-ready, Telegram, email, and JSON.
 */
export class DigestFormatter {
  private emailConfig: EmailTemplateConfig;
  private logger: ServiceLogger;

  constructor(emailConfig?: Partial<EmailTemplateConfig>, logger?: ServiceLogger) {
    this.emailConfig = { ...DEFAULT_EMAIL_CONFIG, ...(emailConfig || {}) };
    this.logger = logger || defaultLogger;
  }

  /**
   * Format digest content
   * 
   * @param digest - News digest to format
   * @param format - Output format
   * @returns Formatted digest
   */
  format(digest: NewsDigest, format: OutputFormat): FormattedDigest {
    const startTime = Date.now();

    this.logger.info('Formatting digest', {
      digestId: digest.id,
      format,
      articleCount: digest.articles.length
    });

    let content: string;

    switch (format) {
      case OutputFormat.BRIEF:
        content = this.formatBrief(digest);
        break;
      case OutputFormat.DETAILED:
        content = this.formatDetailed(digest);
        break;
      case OutputFormat.AUDIO_READY:
        content = this.formatAudioReady(digest);
        break;
      case OutputFormat.TELEGRAM:
        content = this.formatTelegram(digest);
        break;
      case OutputFormat.EMAIL:
        content = this.formatEmail(digest);
        break;
      case OutputFormat.JSON:
        content = this.formatJson(digest);
        break;
      default:
        content = this.formatBrief(digest);
    }

    const generationTimeMs = Date.now() - startTime;
    const metadata: DigestMetadata = {
      digestId: digest.id,
      userId: digest.userId,
      articleCount: digest.articles.length,
      categories: [...new Set(digest.articles.map(a => a.article.category))],
      generationTimeMs,
      format
    };

    this.logger.info('Digest formatted successfully', {
      digestId: digest.id,
      format,
      contentLength: content.length,
      generationTimeMs
    });

    return {
      format,
      content,
      metadata,
      generatedAt: new Date()
    };
  }

  /**
   * Format as brief digest (title + 1-line summary + source)
   */
  private formatBrief(digest: NewsDigest): string {
    const lines: string[] = [];

    // Header
    lines.push(`📰 ${this.getDigestTitle(digest)}`);
    lines.push('');
    lines.push(digest.summary);
    lines.push('');
    lines.push('─'.repeat(40));

    // Articles by category
    const articlesByCategory = this.groupByCategory(digest.articles);

    for (const [category, articles] of Object.entries(articlesByCategory)) {
      const displayName = CATEGORY_DISPLAY_NAMES[category as NewsCategory] || category;
      lines.push('');
      lines.push(`📂 ${displayName}`);
      lines.push('');

      for (const digestArticle of articles) {
        const article = digestArticle.article;
        const summary = this.truncateSummary(digestArticle.summary, 100);
        lines.push(`• ${article.title}`);
        lines.push(`  ${summary}`);
        lines.push(`  — ${article.source.name}`);
        lines.push('');
      }
    }

    // Trends
    if (digest.trends.length > 0) {
      lines.push('─'.repeat(40));
      lines.push('');
      lines.push('📈 Trending Topics');
      lines.push('');

      for (const trend of digest.trends) {
        const trendIcon = this.getTrendIcon(trend);
        lines.push(`${trendIcon} ${trend.topic} (${trend.articleCount} articles)`);
        lines.push(`  ${this.truncateSummary(trend.description, 80)}`);
        lines.push('');
      }
    }

    // Footer
    lines.push('─'.repeat(40));
    lines.push(`Generated: ${digest.generatedAt.toLocaleString()}`);

    return lines.join('\n');
  }

  /**
   * Format as detailed digest (title + summary + key points + source + image)
   */
  private formatDetailed(digest: NewsDigest): string {
    const lines: string[] = [];

    // Header
    lines.push(`# ${this.getDigestTitle(digest)}`);
    lines.push('');
    lines.push(digest.summary);
    lines.push('');
    lines.push('---');

    // Articles by category
    const articlesByCategory = this.groupByCategory(digest.articles);

    for (const [category, articles] of Object.entries(articlesByCategory)) {
      const displayName = CATEGORY_DISPLAY_NAMES[category as NewsCategory] || category;
      lines.push('');
      lines.push(`## ${displayName}`);
      lines.push('');

      for (const digestArticle of articles) {
        const article = digestArticle.article;
        lines.push(`### ${article.title}`);
        lines.push('');

        if (article.imageUrl) {
          lines.push(`![Image](${article.imageUrl})`);
          lines.push('');
        }

        lines.push(digestArticle.summary);
        lines.push('');

        // Key points (extract from summary if available)
        const keyPoints = this.extractKeyPoints(digestArticle.summary);
        if (keyPoints.length > 0) {
          lines.push('**Key Points:**');
          for (const point of keyPoints) {
            lines.push(`- ${point}`);
          }
          lines.push('');
        }

        lines.push(`*Source: ${article.source.name}*`);
        if (article.author) {
          lines.push(`*Author: ${article.author}*`);
        }
        lines.push(`*Published: ${article.publishedAt.toLocaleString()}*`);
        lines.push(`[Read full article](${article.url})`);
        lines.push('');
        lines.push('---');
        lines.push('');
      }
    }

    // Trends section
    if (digest.trends.length > 0) {
      lines.push('## 📈 Trending Topics');
      lines.push('');

      for (const trend of digest.trends) {
        const trendIcon = this.getTrendIcon(trend);
        lines.push(`### ${trendIcon} ${trend.topic}`);
        lines.push('');
        lines.push(trend.description);
        lines.push('');
        lines.push(`- **Articles:** ${trend.articleCount}`);
        lines.push(`- **Sentiment:** ${trend.sentiment.label}`);
        lines.push(`- **Trend Score:** ${(trend.score * 100).toFixed(0)}%`);
        lines.push('');
      }
    }

    // Footer
    lines.push('---');
    lines.push(`*Generated: ${digest.generatedAt.toLocaleString()}*`);

    return lines.join('\n');
  }

  /**
   * Format as audio-ready (TTS-optimized text with natural flow)
   */
  private formatAudioReady(digest: NewsDigest): string {
    const segments: string[] = [];

    // Introduction
    const timeOfDay = this.getTimeOfDay();
    segments.push(`Good ${timeOfDay}. Here's your ${this.getDigestPeriod(digest)} news digest from Casper.`);

    // Summary
    segments.push(digest.summary);

    // Articles
    const articlesByCategory = this.groupByCategory(digest.articles);
    let articleIndex = 1;

    for (const [category, articles] of Object.entries(articlesByCategory)) {
      const displayName = CATEGORY_DISPLAY_NAMES[category as NewsCategory] || category;
      segments.push(`In ${displayName} news:`);

      for (const digestArticle of articles) {
        const article = digestArticle.article;
        const audioSummary = this.makeAudioFriendly(digestArticle.summary);

        segments.push(`Article ${articleIndex}: ${article.title}.`);
        segments.push(audioSummary);
        segments.push(`From ${article.source.name}.`);

        articleIndex++;
      }
    }

    // Trends
    if (digest.trends.length > 0) {
      segments.push('Now, let\'s look at what\'s trending.');

      for (const trend of digest.trends) {
        segments.push(`${trend.topic} is trending with ${trend.articleCount} articles. ${trend.description}`);
      }
    }

    // Closing
    segments.push(`That's all for your ${this.getDigestPeriod(digest)} digest. Have a great day.`);

    // Join with pauses (represented by double periods for TTS)
    return segments.join('. ');
  }

  /**
   * Format as Telegram bot message (rich markdown with inline buttons)
   */
  private formatTelegram(digest: NewsDigest): string {
    const lines: string[] = [];

    // Header with emoji
    lines.push(`📰 *${this.getDigestTitle(digest)}*`);
    lines.push('');
    lines.push(this.escapeMarkdown(digest.summary));
    lines.push('');

    // Articles (limited to top 10 for Telegram)
    const topArticles = digest.articles.slice(0, 10);
    const articlesByCategory = this.groupByCategory(topArticles);

    for (const [category, articles] of Object.entries(articlesByCategory)) {
      const displayName = CATEGORY_DISPLAY_NAMES[category as NewsCategory] || category;
      lines.push(`*${displayName}*`);
      lines.push('');

      for (const digestArticle of articles) {
        const article = digestArticle.article;
        const summary = this.truncateSummary(digestArticle.summary, 150);

        lines.push(`📌 *${this.escapeMarkdown(article.title)}*`);
        lines.push(this.escapeMarkdown(summary));
        lines.push(`📎 ${article.source.name}`);
        lines.push('');
      }
    }

    // Trends
    if (digest.trends.length > 0) {
      lines.push(`📈 *Trending*`);
      lines.push('');

      for (const trend of digest.trends.slice(0, 3)) {
        const trendIcon = this.getTrendIcon(trend);
        lines.push(`${trendIcon} ${this.escapeMarkdown(trend.topic)}`);
      }

      lines.push('');
    }

    // Footer
    lines.push(`⏰ ${digest.generatedAt.toLocaleString()}`);

    return lines.join('\n');
  }

  /**
   * Format as HTML email
   */
  private formatEmail(digest: NewsDigest): string {
    const { primaryColor, logoUrl, footerText, unsubscribeUrl } = this.emailConfig;

    const articlesByCategory = this.groupByCategory(digest.articles);

    // Build article sections HTML
    let articlesHtml = '';
    for (const [category, articles] of Object.entries(articlesByCategory)) {
      const displayName = CATEGORY_DISPLAY_NAMES[category as NewsCategory] || category;

      articlesHtml += `
        <div style="margin-bottom: 24px;">
          <h2 style="color: ${primaryColor}; border-bottom: 2px solid ${primaryColor}; padding-bottom: 8px;">
            ${displayName}
          </h2>`;

      for (const digestArticle of articles) {
        const article = digestArticle.article;
        articlesHtml += `
          <div style="margin-bottom: 16px; padding: 12px; background: #f8f9fa; border-radius: 8px;">
            <h3 style="margin: 0 0 8px 0;">
              <a href="${article.url}" style="color: ${primaryColor}; text-decoration: none;">
                ${this.escapeHtml(article.title)}
              </a>
            </h3>`;

        if (article.imageUrl) {
          articlesHtml += `
            <img src="${article.imageUrl}" alt="${this.escapeHtml(article.title)}" style="max-width: 100%; height: auto; border-radius: 4px; margin-bottom: 8px;" />`;
        }

        articlesHtml += `
            <p style="margin: 0 0 8px 0; color: #555;">${this.escapeHtml(digestArticle.summary)}</p>
            <p style="margin: 0; font-size: 12px; color: #888;">
              Source: ${this.escapeHtml(article.source.name)} | 
              Published: ${article.publishedAt.toLocaleString()}
            </p>
          </div>`;
      }

      articlesHtml += '</div>';
    }

    // Build trends HTML
    let trendsHtml = '';
    if (digest.trends.length > 0) {
      trendsHtml = `
        <div style="margin-bottom: 24px;">
          <h2 style="color: ${primaryColor}; border-bottom: 2px solid ${primaryColor}; padding-bottom: 8px;">
            📈 Trending Topics
          </h2>`;

      for (const trend of digest.trends) {
        trendsHtml += `
          <div style="margin-bottom: 12px; padding: 12px; background: #f0f7ff; border-radius: 8px; border-left: 4px solid ${primaryColor};">
            <strong>${this.getTrendEmoji(trend)} ${this.escapeHtml(trend.topic)}</strong>
            <p style="margin: 4px 0 0 0; color: #555;">${this.escapeHtml(trend.description)}</p>
            <p style="margin: 4px 0 0 0; font-size: 12px; color: #888;">
              ${trend.articleCount} articles | Sentiment: ${trend.sentiment.label}
            </p>
          </div>`;
      }

      trendsHtml += '</div>';
    }

    // Build full HTML
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this.getDigestTitle(digest)}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f5f5;">
  <table role="presentation" style="width: 100%; max-width: 600px; margin: 0 auto; background: #ffffff;">
    <!-- Header -->
    <tr>
      <td style="padding: 24px; text-align: center; background: ${primaryColor}; color: white;">
        ${logoUrl ? `<img src="${logoUrl}" alt="Logo" style="max-height: 40px; margin-bottom: 12px;" />` : ''}
        <h1 style="margin: 0; font-size: 24px;">${this.getDigestTitle(digest)}</h1>
        <p style="margin: 8px 0 0 0; opacity: 0.9;">${digest.summary}</p>
      </td>
    </tr>
    
    <!-- Articles -->
    <tr>
      <td style="padding: 24px;">
        ${articlesHtml}
        ${trendsHtml}
      </td>
    </tr>
    
    <!-- Footer -->
    <tr>
      <td style="padding: 24px; text-align: center; background: #f8f9fa; color: #666; font-size: 12px;">
        <p style="margin: 0 0 8px 0;">${footerText}</p>
        <p style="margin: 0 0 8px 0;">Generated: ${digest.generatedAt.toLocaleString()}</p>
        ${unsubscribeUrl ? `<p style="margin: 0;"><a href="${unsubscribeUrl}" style="color: ${primaryColor};">Unsubscribe</a></p>` : ''}
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
  }

  /**
   * Format as JSON (structured data for API consumption)
   */
  private formatJson(digest: NewsDigest): string {
    const output = {
      id: digest.id,
      userId: digest.userId,
      type: digest.type,
      period: digest.period,
      summary: digest.summary,
      articles: digest.articles.map(da => ({
        id: da.article.id,
        title: da.article.title,
        summary: da.summary,
        reason: da.reason,
        url: da.article.url,
        imageUrl: da.article.imageUrl,
        source: {
          id: da.article.source.id,
          name: da.article.source.name
        },
        category: da.article.category,
        publishedAt: da.article.publishedAt,
        sentiment: da.article.sentiment,
        relevanceScore: da.article.relevanceScore
      })),
      trends: digest.trends.map(t => ({
        topic: t.topic,
        trend: t.trend,
        score: t.score,
        articleCount: t.articleCount,
        sentiment: t.sentiment,
        description: t.description
      })),
      generatedAt: digest.generatedAt,
      format: digest.format
    };

    return JSON.stringify(output, null, 2);
  }

  /**
   * Get digest title based on period
   */
  private getDigestTitle(digest: NewsDigest): string {
    const date = digest.generatedAt;
    const dateStr = date.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    });

    switch (digest.type) {
      case 'daily':
        return `Daily Digest — ${dateStr}`;
      case 'weekly':
        return `Weekly Digest — ${dateStr}`;
      default:
        return `News Digest — ${dateStr}`;
    }
  }

  /**
   * Get digest period description
   */
  private getDigestPeriod(digest: NewsDigest): string {
    switch (digest.type) {
      case 'daily':
        return 'daily';
      case 'weekly':
        return 'weekly';
      default:
        return 'custom';
    }
  }

  /**
   * Get time of day greeting
   */
  private getTimeOfDay(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'morning';
    if (hour < 17) return 'afternoon';
    return 'evening';
  }

  /**
   * Group articles by category
   */
  private groupByCategory(
    articles: DigestArticle[]
  ): Record<string, DigestArticle[]> {
    const grouped: Record<string, DigestArticle[]> = {};

    for (const article of articles) {
      const category = article.article.category;
      if (!grouped[category]) {
        grouped[category] = [];
      }
      grouped[category].push(article);
    }

    // Sort articles within each category by relevance
    for (const category of Object.keys(grouped)) {
      grouped[category].sort(
        (a, b) => (b.article.relevanceScore || 0) - (a.article.relevanceScore || 0)
      );
    }

    return grouped;
  }

  /**
   * Truncate summary to max length
   */
  private truncateSummary(summary: string, maxLength: number): string {
    if (summary.length <= maxLength) {
      return summary;
    }
    return summary.substring(0, maxLength).trim() + '...';
  }

  /**
   * Extract key points from summary
   */
  private extractKeyPoints(summary: string): string[] {
    const sentences = summary
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(s => s.length > 10);

    return sentences.slice(0, 3);
  }

  /**
   * Make text audio-friendly
   */
  private makeAudioFriendly(text: string): string {
    return text
      .replace(/\([^)]*\)/g, '') // Remove parentheticals
      .replace(/[&]/g, ' and ')
      .replace(/[<>/]/g, '') // Remove HTML-like tags
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Get trend icon
   */
  private getTrendIcon(trend: TrendInsight): string {
    switch (trend.trend) {
      case 'rising':
        return '📈';
      case 'falling':
        return '📉';
      case 'emerging':
        return '🌱';
      default:
        return '➡️';
    }
  }

  /**
   * Get trend emoji
   */
  private getTrendEmoji(trend: TrendInsight): string {
    return this.getTrendIcon(trend);
  }

  /**
   * Escape markdown for Telegram
   */
  private escapeMarkdown(text: string): string {
    return text
      .replace(/_/g, '\\_')
      .replace(/\*/g, '\\*')
      .replace(/\[/g, '\\[')
      .replace(/]/g, '\\]')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .replace(/~/g, '\\~')
      .replace(/`/g, '\\`')
      .replace(/>/g, '\\>')
      .replace(/#/g, '\\#')
      .replace(/\+/g, '\\+')
      .replace(/-/g, '\\-')
      .replace(/=/g, '\\=')
      .replace(/\|/g, '\\|')
      .replace(/\{/g, '\\{')
      .replace(/\}/g, '\\}')
      .replace(/\./g, '\\.')
      .replace(/!/g, '\\!');
  }

  /**
   * Escape HTML entities
   */
  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"')
      .replace(/'/g, '&#039;');
  }

  /**
   * Get email configuration
   */
  getEmailConfig(): EmailTemplateConfig {
    return { ...this.emailConfig };
  }

  /**
   * Update email configuration
   */
  updateEmailConfig(config: Partial<EmailTemplateConfig>): void {
    this.emailConfig = { ...this.emailConfig, ...config };
  }
}

/**
 * Factory function to create DigestFormatter
 */
export function createDigestFormatter(
  emailConfig?: Partial<EmailTemplateConfig>,
  logger?: ServiceLogger
): DigestFormatter {
  return new DigestFormatter(emailConfig, logger);
}
