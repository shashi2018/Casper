/**
 * News Digest Module
 * 
 * Provides digest generation, summarization, formatting, and feed building
 * for personalized news digest delivery.
 * 
 * @module @casper/news/digest
 */

export {
  DigestGenerator,
  createDigestGenerator,
  generateQuickDigest,
} from './generator';

export type {
  DigestGeneratorConfig,
  DigestGenerationConfig,
  DigestSection,
  DigestMetadata,
  GenerationMetrics,
  DigestGenerationResult,
} from './generator';

export {
  DigestSummarizer,
  DigestSummaryLength,
} from './summarizer';

export type {
  ArticleSummary,
  TopicSummary,
  DigestSummarizerConfig,
} from './summarizer';

export {
  DigestFormatter,
  OutputFormat,
  DEFAULT_EMAIL_CONFIG,
} from './formatter';

export type {
  FormattedDigest,
  DigestMetadata as FormatterDigestMetadata,
  EmailTemplateConfig,
  TelegramInlineButton,
} from './formatter';

export {
  FeedBuilder,
  DigestLength,
  DigestTimeOfDay,
  DuplicateTracker,
  DEFAULT_FEED_BUILDER_CONFIG,
} from './feed-builder';

export type {
  FeedBuilderConfig,
  FeedResult,
} from './feed-builder';
