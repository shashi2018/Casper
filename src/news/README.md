# News Aggregation Module

This module provides comprehensive news aggregation capabilities for the Casper project, including collection, deduplication, sentiment analysis, and personalized digest generation.

## Directory Structure

```
src/news/
├── types/
│   └── index.ts           # All type definitions
├── config/
│   └── index.ts           # Configuration management
├── utils/
│   └── helpers.ts         # Utility functions
├── collection/
│   ├── index.ts           # Main collection orchestrator
│   ├── ingest/            # Ingestion pipeline
│   └── sources/           # Source adapters
├── package.json
├── tsconfig.json
└── README.md
```

## Type Definitions

The module provides comprehensive TypeScript types including:

- **NewsArticle**: Core article representation with metadata
- **NewsSource**: Source information and credibility scoring
- **NewsCollectionConfig**: Complete collection configuration
- **NewsCategory**: Enum with POLITICS, SCIENCE, TECHNOLOGY, AI, SPACE, BUSINESS, HEALTH, ENTERTAINMENT, SPORTS
- **NewsPriority**: Enum with LOW, MEDIUM, HIGH, URGENT
- **ContentQuality**: Enum with LOW, MEDIUM, HIGH, PREMIUM
- **SentimentScore**: Sentiment analysis results
- **NewsDigest**: Personalized digest structure
- **AlertRule/NewsAlert**: Alert system types
- **TrendAnalysis**: Trend detection results

## Configuration

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `NEWS_API_KEY` | API key for NewsAPI.org | Yes |
| `TWITTER_API_KEY` | Twitter API key for social media sources | No |
| `GCP_PROJECT_ID` | Google Cloud Platform project ID | Yes |
| `BIGTABLE_INSTANCE_ID` | Bigtable instance for article storage | No |
| `FIRESTORE_DATABASE_ID` | Firestore database ID | No |

### Source Configuration

The module supports multiple news sources:
- **NewsAPI**: Primary verified news source
- **GDELT**: Global news monitoring
- **RSS Feeds**: Customizable RSS feed collection
- **Social Media**: Twitter/X integration

### Storage Configuration

- **Bigtable**: High-throughput article storage with 90-day TTL
- **Firestore**: Metadata, preferences, and alert storage with indexing

## Utility Functions

| Function | Description |
|----------|-------------|
| `isValidUrl(url)` | Validate URL format |
| `sanitizeText(text)` | Remove harmful HTML/scripts |
| `generateHash(input)` | SHA-256 hash generation |
| `generateArticleFingerprint()` | Create deduplication fingerprint |
| `generateArticleId()` | Generate unique article IDs |
| `jaccardSimilarity()` | String similarity calculation |
| `cosineSimilarity()` | Vector similarity calculation |
| `normalizeText()` | Text normalization for comparison |
| `timeDecay()` | Time-based decay factor |
| `extractKeywords()` | Keyword extraction |
| `retryWithBackoff()` | Exponential backoff retry |
| `RateLimiter` | Token bucket rate limiter |

## Usage

```typescript
import { NewsCollectionConfig, NewsCategory } from './types';
import { DEFAULT_SOURCES, BIGTABLE_CONFIG } from './config';
import { isValidUrl, sanitizeText } from './utils/helpers';

// Configure news collection
const config: NewsCollectionConfig = {
  sources: DEFAULT_SOURCES,
  filters: {
    categories: [NewsCategory.AI, NewsCategory.TECHNOLOGY],
    minRelevanceScore: 0.5,
  },
  rateLimiting: {
    globalRateLimit: 1000,
    perSourceRateLimit: 100,
  },
  storage: {
    bigtable: BIGTABLE_CONFIG,
  },
  enabled: true,
};
```

## Building

```bash
npm install
npm run build
```
