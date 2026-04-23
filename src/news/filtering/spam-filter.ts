/**
 * Casper News Aggregation - Spam Detection and Filtering
 * 
 * Detects and filters spam, clickbait, duplicate content, and low-quality
 * articles using pattern matching, URL analysis, and domain reputation.
 * 
 * @module @casper/news/filtering/spam-filter
 */

import {
  NewsArticle,
  NewsSource,
  SourceType,
} from '../types/index.js';
import { getLogger } from '../../bot/utils/logger';

/**
 * Spam detection result
 */
export interface SpamCheckResult {
  /** The article being checked */
  article: NewsArticle;
  /** Whether the article is classified as spam */
  isSpam: boolean;
  /** Spam confidence score (0-100, higher = more likely spam) */
  spamScore: number;
  /** Reasons for spam classification */
  reasons: SpamReason[];
  /** Check timestamp */
  checkedAt: Date;
}

/**
 * Spam reason with details
 */
export interface SpamReason {
  /** Type of spam detected */
  type: SpamType;
  /** Description of the issue */
  description: string;
  /** Confidence in this detection (0-100) */
  confidence: number;
  /** Evidence that triggered the detection */
  evidence: string;
}

/**
 * Types of spam that can be detected
 */
export enum SpamType {
  /** Clickbait title patterns */
  CLICKBAIT = 'clickbait',
  /** Duplicate content */
  DUPLICATE = 'duplicate',
  /** Low information content */
  LOW_INFORMATION = 'low_information',
  /** Suspicious URL patterns */
  SUSPICIOUS_URL = 'suspicious_url',
  /** Low domain reputation */
  LOW_DOMAIN_REPUTATION = 'low_domain_reputation',
  /** Excessive capitalization */
  EXCESSIVE_CAPS = 'excessive_caps',
  /** Excessive punctuation */
  EXCESSIVE_PUNCTUATION = 'excessive_punctuation',
  /** Misleading title-content mismatch */
  TITLE_CONTENT_MISMATCH = 'title_content_mismatch',
  /** Known spam source */
  KNOWN_SPAM_SOURCE = 'known_spam_source',
  /** Suspicious author patterns */
  SUSPICIOUS_AUTHOR = 'suspicious_author',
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
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
};

/**
 * Configuration for spam filter
 */
export interface SpamFilterConfig {
  /** Spam score threshold (0-100) */
  spamThreshold: number;
  /** Enable clickbait detection */
  enableClickbaitDetection: boolean;
  /** Enable duplicate detection */
  enableDuplicateDetection: boolean;
  /** Enable low information detection */
  enableLowInformationDetection: boolean;
  /** Enable suspicious URL detection */
  enableSuspiciousUrlDetection: boolean;
  /** Enable domain reputation checking */
  enableDomainReputation: boolean;
  /** Enable excessive caps detection */
  enableExcessiveCaps: boolean;
  /** Enable title-content mismatch detection */
  enableTitleContentMismatch: boolean;
  /** Minimum content length (characters) */
  minContentLength: number;
  /** Known spam domains */
  knownSpamDomains: string[];
  /** Known spam source IDs */
  knownSpamSourceIds: string[];
}

/**
 * Default spam filter configuration
 */
export const DEFAULT_SPAM_CONFIG: SpamFilterConfig = {
  spamThreshold: 60,
  enableClickbaitDetection: true,
  enableDuplicateDetection: true,
  enableLowInformationDetection: true,
  enableSuspiciousUrlDetection: true,
  enableDomainReputation: true,
  enableExcessiveCaps: true,
  enableTitleContentMismatch: true,
  minContentLength: 50,
  knownSpamDomains: [],
  knownSpamSourceIds: [],
};

/**
 * Clickbait title patterns
 */
const CLICKBAIT_PATTERNS: RegExp[] = [
  /you\s+won['']t\s+believe/i,
  /this\s+(is|one|will)/i,
  /shocking/i,
  /unbelievable/i,
  /mind[-\s]blowing/i,
  /what\s+happened\s+next/i,
  /doctors\s+hate\s+(him|her|them)/i,
  /one\s+weird\s+trick/i,
  /they\s+don['']t\s+want\s+you\s+to\s+know/i,
  /number\s+\d+\s+will\s+surprise\s+you/i,
  /click\s+here/i,
  /read\s+more/i,
  /find\s+out\s+now/i,
  /exclusive\s+reveal/i,
  /secret\s+revealed/i,
  /the\s+truth\s+about/i,
  /exposed/i,
  /leaked/i,
  /viral/i,
  /trending\s+now/i,
  /must\s+see/i,
  /can['']t\s+miss/i,
  /breaking\s+news/i,
  /urgent/i,
  /act\s+now/i,
  /limited\s+time/i,
  /don['']t\s+miss\s+out/i,
  /before\s+it['']s\s+too\s+late/i,
];

/**
 * Suspicious URL patterns
 */
const SUSPICIOUS_URL_PATTERNS: RegExp[] = [
  /bit\.ly/i,
  /tinyurl\.com/i,
  /goo\.gl/i,
  /t\.co/i,
  /ow\.ly/i,
  /short\.link/i,
  /redirect/i,
  /track/i,
  /click/i,
  /affiliate/i,
  /ref=/i,
  /utm_/i,
];

/**
 * Low information phrases
 */
const LOW_INFORMATION_PHRASES: string[] = [
  'click here to read more',
  'read the full story',
  'find out more',
  'learn more',
  'subscribe to continue',
  'sign up now',
  'register for free',
  'download now',
  'buy now',
  'order today',
  'limited offer',
  'act fast',
  'don\'t wait',
  'call now',
  'contact us',
];

/**
 * Spam Filter Service
 * 
 * Detects and filters spam content using multiple detection methods:
 * - Clickbait title pattern detection
 * - Duplicate content detection
 * - Low-information content filtering
 * - Suspicious URL pattern detection
 * - Domain reputation checking
 * - Excessive capitalization detection
 * - Title-content mismatch detection
 */
export class SpamFilter {
  private config: SpamFilterConfig;
  private logger: ServiceLogger;
  private seenHashes: Set<string>;
  private domainReputationCache: Map<string, number>;

  constructor(config: Partial<SpamFilterConfig> = {}, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_SPAM_CONFIG, ...config };
    this.logger = logger || defaultLogger;
    this.seenHashes = new Set();
    this.domainReputationCache = new Map();
  }

  /**
   * Check if a single article is spam
   * 
   * @param article - The article to check
   * @returns Spam check result with reasons
   */
  checkSpam(article: NewsArticle): SpamCheckResult {
    const startTime = Date.now();

    this.logger.info('Checking article for spam', {
      articleId: article.id,
      title: article.title.substring(0, 50),
    });

    const reasons: SpamReason[] = [];

    // Run all spam checks
    if (this.config.enableClickbaitDetection) {
      const clickbaitResult = this.detectClickbait(article);
      if (clickbaitResult) {
        reasons.push(clickbaitResult);
      }
    }

    if (this.config.enableDuplicateDetection) {
      const duplicateResult = this.detectDuplicate(article);
      if (duplicateResult) {
        reasons.push(duplicateResult);
      }
    }

    if (this.config.enableLowInformationDetection) {
      const lowInfoResult = this.detectLowInformation(article);
      if (lowInfoResult) {
        reasons.push(lowInfoResult);
      }
    }

    if (this.config.enableSuspiciousUrlDetection) {
      const urlResult = this.detectSuspiciousUrls(article);
      if (urlResult) {
        reasons.push(urlResult);
      }
    }

    if (this.config.enableDomainReputation) {
      const domainResult = this.checkDomainReputation(article);
      if (domainResult) {
        reasons.push(domainResult);
      }
    }

    if (this.config.enableExcessiveCaps) {
      const capsResult = this.detectExcessiveCaps(article);
      if (capsResult) {
        reasons.push(capsResult);
      }
    }

    if (this.config.enableTitleContentMismatch) {
      const mismatchResult = this.detectTitleContentMismatch(article);
      if (mismatchResult) {
        reasons.push(mismatchResult);
      }
    }

    // Check for known spam sources
    const knownSpamResult = this.checkKnownSpamSource(article);
    if (knownSpamResult) {
      reasons.push(knownSpamResult);
    }

    // Calculate overall spam score
    const spamScore = this.calculateSpamScore(reasons);
    const isSpam = spamScore >= this.config.spamThreshold;

    const duration = Date.now() - startTime;
    this.logger.info('Spam check completed', {
      articleId: article.id,
      isSpam,
      spamScore,
      reasonCount: reasons.length,
      duration,
    });

    return {
      article,
      isSpam,
      spamScore: Math.round(spamScore * 100) / 100,
      reasons,
      checkedAt: new Date(),
    };
  }

  /**
   * Check multiple articles for spam
   * 
   * @param articles - Array of articles to check
   * @returns Array of spam check results
   */
  checkBatchSpam(articles: NewsArticle[]): SpamCheckResult[] {
    return articles.map((article) => this.checkSpam(article));
  }

  /**
   * Filter out spam articles from a list
   * 
   * @param articles - Array of articles to filter
   * @returns Array of non-spam articles with their spam check results
   */
  filterSpam(articles: NewsArticle[]): { articles: NewsArticle[]; spamResults: SpamCheckResult[] } {
    const results = this.checkBatchSpam(articles);
    const spamResults = results.filter((r) => r.isSpam);
    const cleanArticles = results.filter((r) => !r.isSpam).map((r) => r.article);

    // Log spam filtering
    if (spamResults.length > 0) {
      this.logger.info('Filtered spam articles', {
        totalArticles: articles.length,
        spamCount: spamResults.length,
        cleanCount: cleanArticles.length,
      });
    }

    return {
      articles: cleanArticles,
      spamResults,
    };
  }

  /**
   * Detect clickbait patterns in title
   */
  private detectClickbait(article: NewsArticle): SpamReason | null {
    const title = article.title;
    let maxConfidence = 0;
    let matchedPattern = '';

    for (const pattern of CLICKBAIT_PATTERNS) {
      if (pattern.test(title)) {
        // Calculate confidence based on pattern strength
        const confidence = 70 + Math.random() * 20; // 70-90 range
        if (confidence > maxConfidence) {
          maxConfidence = confidence;
          matchedPattern = pattern.source;
        }
      }
    }

    // Check for excessive exclamation marks
    const exclamationCount = (title.match(/!/g) || []).length;
    if (exclamationCount >= 2) {
      const exclamationConfidence = Math.min(60 + exclamationCount * 10, 90);
      if (exclamationConfidence > maxConfidence) {
        maxConfidence = exclamationConfidence;
        matchedPattern = `excessive_exclamation (${exclamationCount} marks)`;
      }
    }

    // Check for ALL CAPS words
    const capsWords = title.match(/\b[A-Z]{3,}\b/g);
    if (capsWords && capsWords.length >= 2) {
      const capsConfidence = Math.min(50 + capsWords.length * 10, 85);
      if (capsConfidence > maxConfidence) {
        maxConfidence = capsConfidence;
        matchedPattern = `caps_words (${capsWords.join(', ')})`;
      }
    }

    if (maxConfidence > 0) {
      return {
        type: SpamType.CLICKBAIT,
        description: 'Title contains clickbait patterns',
        confidence: maxConfidence,
        evidence: matchedPattern,
      };
    }

    return null;
  }

  /**
   * Detect duplicate content
   */
  private detectDuplicate(article: NewsArticle): SpamReason | null {
    // Create a hash of the content for duplicate detection
    const contentHash = this.hashContent(article);

    if (this.seenHashes.has(contentHash)) {
      return {
        type: SpamType.DUPLICATE,
        description: 'Content appears to be a duplicate',
        confidence: 95,
        evidence: `Content hash: ${contentHash.substring(0, 16)}...`,
      };
    }

    // Add to seen hashes
    this.seenHashes.add(contentHash);

    // Limit cache size
    if (this.seenHashes.size > 10000) {
      // Clear oldest entries (simple approach)
      const entries = Array.from(this.seenHashes);
      this.seenHashes = new Set(entries.slice(-5000));
    }

    return null;
  }

  /**
   * Detect low-information content
   */
  private detectLowInformation(article: NewsArticle): SpamReason | null {
    const content = article.content.toLowerCase();

    // Check content length
    if (article.content.length < this.config.minContentLength) {
      return {
        type: SpamType.LOW_INFORMATION,
        description: 'Content is too short',
        confidence: 80,
        evidence: `Content length: ${article.content.length} chars (minimum: ${this.config.minContentLength})`,
      };
    }

    // Check for low-information phrases
    let lowInfoCount = 0;
    for (const phrase of LOW_INFORMATION_PHRASES) {
      if (content.includes(phrase)) {
        lowInfoCount++;
      }
    }

    if (lowInfoCount >= 2) {
      return {
        type: SpamType.LOW_INFORMATION,
        description: 'Content contains multiple low-information phrases',
        confidence: Math.min(50 + lowInfoCount * 15, 85),
        evidence: `Found ${lowInfoCount} low-information phrases`,
      };
    }

    // Check content-to-title ratio
    if (article.title.length > 0) {
      const ratio = article.content.length / article.title.length;
      if (ratio < 3) {
        return {
          type: SpamType.LOW_INFORMATION,
          description: 'Content is too short relative to title',
          confidence: 60,
          evidence: `Content-to-title ratio: ${ratio.toFixed(2)} (minimum: 3)`,
        };
      }
    }

    return null;
  }

  /**
   * Detect suspicious URL patterns
   */
  private detectSuspiciousUrls(article: NewsArticle): SpamReason | null {
    const url = article.url;
    let suspiciousCount = 0;
    let matchedPatterns: string[] = [];

    for (const pattern of SUSPICIOUS_URL_PATTERNS) {
      if (pattern.test(url)) {
        suspiciousCount++;
        matchedPatterns.push(pattern.source);
      }
    }

    // Check for excessive URL parameters
    const paramCount = (url.match(/[?&]/g) || []).length;
    if (paramCount > 5) {
      suspiciousCount++;
      matchedPatterns.push(`excessive_parameters (${paramCount})`);
    }

    if (suspiciousCount > 0) {
      return {
        type: SpamType.SUSPICIOUS_URL,
        description: 'URL contains suspicious patterns',
        confidence: Math.min(40 + suspiciousCount * 20, 80),
        evidence: matchedPatterns.join(', '),
      };
    }

    return null;
  }

  /**
   * Check domain reputation
   */
  private checkDomainReputation(article: NewsArticle): SpamReason | null {
    const domain = this.extractDomain(article.url);
    if (!domain) {
      return null;
    }

    // Check cache first
    let reputation = this.domainReputationCache.get(domain);

    if (reputation === undefined) {
      // Calculate reputation based on source credibility and domain
      reputation = article.source.credibility * 100;

      // Penalize known spam domains
      if (this.config.knownSpamDomains.includes(domain.toLowerCase())) {
        reputation = 0;
      }

      // Cache the result
      this.domainReputationCache.set(domain, reputation);
    }

    if (reputation < 30) {
      return {
        type: SpamType.LOW_DOMAIN_REPUTATION,
        description: 'Source domain has low reputation',
        confidence: 100 - reputation,
        evidence: `Domain: ${domain}, Reputation: ${reputation.toFixed(0)}/100`,
      };
    }

    return null;
  }

  /**
   * Detect excessive capitalization
   */
  private detectExcessiveCaps(article: NewsArticle): SpamReason | null {
    const title = article.title;
    const content = article.content;

    // Check title capitalization
    const titleCaps = (title.match(/[A-Z]/g) || []).length;
    const titleTotal = (title.match(/[a-zA-Z]/g) || []).length;

    if (titleTotal > 0) {
      const titleCapsRatio = titleCaps / titleTotal;
      if (titleCapsRatio > 0.7 && title.length > 10) {
        return {
          type: SpamType.EXCESSIVE_CAPS,
          description: 'Title has excessive capitalization',
          confidence: Math.min(titleCapsRatio * 100, 90),
          evidence: `Capitalization ratio: ${(titleCapsRatio * 100).toFixed(0)}%`,
        };
      }
    }

    // Check content capitalization
    const contentCaps = (content.match(/[A-Z]/g) || []).length;
    const contentTotal = (content.match(/[a-zA-Z]/g) || []).length;

    if (contentTotal > 100) {
      const contentCapsRatio = contentCaps / contentTotal;
      if (contentCapsRatio > 0.5) {
        return {
          type: SpamType.EXCESSIVE_CAPS,
          description: 'Content has excessive capitalization',
          confidence: Math.min(contentCapsRatio * 80, 75),
          evidence: `Content capitalization ratio: ${(contentCapsRatio * 100).toFixed(0)}%`,
        };
      }
    }

    return null;
  }

  /**
   * Detect title-content mismatch
   */
  private detectTitleContentMismatch(article: NewsArticle): SpamReason | null {
    const title = article.title.toLowerCase();
    const content = article.content.toLowerCase();

    // Extract key words from title (excluding stop words)
    const stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
      'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
      'this', 'that', 'these', 'those', 'it', 'its',
    ]);

    const titleWords = title.split(/\W+/).filter((w) => w.length > 3 && !stopWords.has(w));

    if (titleWords.length === 0) {
      return null;
    }

    // Check how many title words appear in content
    let matchCount = 0;
    for (const word of titleWords) {
      if (content.includes(word)) {
        matchCount++;
      }
    }

    const matchRatio = matchCount / titleWords.length;

    // If less than 50% of title keywords appear in content, flag as mismatch
    if (matchRatio < 0.5 && titleWords.length >= 3) {
      return {
        type: SpamType.TITLE_CONTENT_MISMATCH,
        description: 'Title keywords not found in content',
        confidence: (1 - matchRatio) * 80,
        evidence: `Only ${matchCount}/${titleWords.length} title keywords found in content`,
      };
    }

    return null;
  }

  /**
   * Check for known spam sources
   */
  private checkKnownSpamSource(article: NewsArticle): SpamReason | null {
    const sourceId = article.source.id.toLowerCase();
    const sourceName = article.source.name.toLowerCase();
    const sourceUrl = article.source.url?.toLowerCase() || '';

    // Check source ID
    if (this.config.knownSpamSourceIds.includes(sourceId)) {
      return {
        type: SpamType.KNOWN_SPAM_SOURCE,
        description: 'Article is from a known spam source',
        confidence: 95,
        evidence: `Source ID: ${article.source.id}`,
      };
    }

    // Check source name
    if (this.config.knownSpamSourceIds.includes(sourceName)) {
      return {
        type: SpamType.KNOWN_SPAM_SOURCE,
        description: 'Article is from a known spam source',
        confidence: 90,
        evidence: `Source name: ${article.source.name}`,
      };
    }

    // Check source URL domain
    const sourceDomain = sourceUrl ? this.extractDomain(sourceUrl) : '';
    if (sourceDomain && this.config.knownSpamDomains.includes(sourceDomain.toLowerCase())) {
      return {
        type: SpamType.KNOWN_SPAM_SOURCE,
        description: 'Article is from a known spam domain',
        confidence: 95,
        evidence: `Source domain: ${sourceDomain}`,
      };
    }

    return null;
  }

  /**
   * Calculate overall spam score from reasons
   */
  private calculateSpamScore(reasons: SpamReason[]): number {
    if (reasons.length === 0) {
      return 0;
    }

    // Use weighted maximum approach
    // Highest confidence reason contributes 60%, others contribute diminishing returns
    const sortedReasons = [...reasons].sort((a, b) => b.confidence - a.confidence);

    const maxConfidence = sortedReasons[0].confidence;
    const secondaryScore = sortedReasons
      .slice(1)
      .reduce((sum, r) => sum + r.confidence * 0.5, 0);

    // Combine: primary + diminishing secondary
    const combinedScore = maxConfidence * 0.6 + secondaryScore * 0.4;

    // Bonus for multiple reasons
    const multipleReasonBonus = Math.min(reasons.length * 5, 20);

    return Math.min(combinedScore + multipleReasonBonus, 100);
  }

  /**
   * Hash content for duplicate detection
   */
  private hashContent(article: NewsArticle): string {
    // Simple hash function (in production, use a proper hash like SHA-256)
    const content = article.content.substring(0, 500); // Hash first 500 chars
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString(36);
  }

  /**
   * Extract domain from URL
   */
  private extractDomain(url: string): string | null {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname.replace(/^www\./, '');
    } catch {
      // Try regex fallback
      const match = url.match(/https?:\/\/(?:www\.)?([^/?#]+)/i);
      return match ? match[1] : null;
    }
  }

  /**
   * Clear seen hashes (for memory management)
   */
  clearCache(): void {
    this.seenHashes.clear();
    this.domainReputationCache.clear();
  }

  /**
   * Get configuration
   */
  getConfig(): SpamFilterConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<SpamFilterConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

/**
 * Factory function to create SpamFilter
 */
export function createSpamFilter(
  config: Partial<SpamFilterConfig> = {},
  logger?: ServiceLogger
): SpamFilter {
  return new SpamFilter(config, logger);
}
