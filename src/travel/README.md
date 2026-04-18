# Casper Travel & Immigration Intelligence System

## Overview

The Travel & Immigration Intelligence System is a comprehensive module for the Casper AI Personal Assistant that provides users with automated immigration policy research, visa requirement analysis, cost of living comparisons, quality of life metrics, and personalized country recommendations.

## Features

- **Immigration Policy Research**: Automated research with change detection and notifications
- **Visa Requirement Analysis**: Comprehensive database with application guides
- **Cost of Living Comparisons**: Real-time currency conversion and detailed expense breakdowns
- **Quality of Life Metrics**: Aggregated data with personalized scoring
- **Country Recommendations**: Personalized recommendations based on user preferences

## Directory Structure

```
src/travel/
├── immigration/
│   └── policies/
│       ├── api-client.ts          # API client for government sources
│       ├── repository.ts          # Policy storage with versioning
│       ├── research-service.ts    # Research orchestration
│       └── index.ts
├── visa/
│   ├── requirements/
│   │   └── database.ts            # Visa requirements database
│   ├── applications/
│   │   └── guide.ts               # Application guide generator
│   ├── processing/
│   │   └── tracker.ts             # Application progress tracker
│   └── index.ts
├── cost-of-living/
│   ├── apis/
│   │   └── client.ts              # Cost of living API client
│   ├── comparisons/
│   │   └── service.ts             # Comparison service
│   └── index.ts
├── quality-of-life/
│   ├── metrics/
│   │   └── aggregator.ts          # Metrics aggregation
│   ├── scoring/
│   │   └── personalized.ts        # Personalized scoring
│   └── index.ts
├── recommendations/
│   └── engine/
│       └── recommender.ts         # Recommendation engine
├── types/
│   └── index.ts                   # Type definitions
├── config/
│   └── index.ts                   # Configuration
├── utils/
│   └── rate-limiter.ts            # Rate limiting utility
└── index.ts                       # Main entry point
```

## Installation

```bash
cd src/travel
npm install
```

## Configuration

Set the following environment variables:

```bash
# API Keys
NUMBEO_API_KEY=your_numbeo_key
EXPATISTAN_API_KEY=your_expatistan_key
EXCHANGE_RATE_API_KEY=your_exchange_rate_key

# Rate Limiting
TRAVEL_API_RPM=30
TRAVEL_API_RPH=500
TRAVEL_API_RPD=5000
TRAVEL_API_MAX_RETRIES=3
TRAVEL_API_INITIAL_DELAY=1000
TRAVEL_API_MAX_DELAY=10000
```

## Usage

### Immigration Policy Research

```typescript
import { 
  createPolicyResearchService, 
  buildTravelConfig 
} from '@casper/travel';
import { createLogger } from '@casper/bot/utils/logger';

const logger = createLogger();
const config = buildTravelConfig();

const policyService = createPolicyResearchService({
  apiConfig: config,
  logger,
  autoDetectChanges: true,
  monitoredCountries: ['US', 'CA', 'GB', 'AU'],
  monitoredCategories: [PolicyCategory.WORK_PERMIT, PolicyCategory.VISA_FREE_ENTRY]
});

// Research policies
const policies = await policyService.researchPolicies('US');

// Get recent changes
const changes = await policyService.getRecentChanges(50);
```

### Visa Requirements

```typescript
import { 
  createVisaRequirementsDatabase,
  createVisaApplicationGuideGenerator,
  createVisaProcessingTracker
} from '@casper/travel';

const visaDB = createVisaRequirementsDatabase(logger);
const guideGenerator = createVisaApplicationGuideGenerator(logger);
const tracker = createVisaProcessingTracker(logger);

// Check visa requirements
const isRequired = await visaDB.isVisaRequired('IN', 'US');

// Get application guide
const requirement = await visaDB.getRequirement('IN', 'US');
const guide = await guideGenerator.generateGuide(requirement, VisaType.WORK);

// Track application
const application = await tracker.createApplication({
  id: 'app-1',
  userId: 'user-1',
  visaRequirementId: requirement.id,
  status: VisaApplicationStatus.DRAFT,
  documentsSubmitted: []
});
```

### Cost of Living Comparisons

```typescript
import { createCostComparisonService } from '@casper/travel';

const costService = createCostComparisonService(config, logger);

// Compare cities
const comparison = await costService.compareCities(
  'Mumbai', 'IN',
  'New York', 'US'
);

console.log(`Cost difference: ${comparison.costDifferencePercent}%`);
```

### Quality of Life Metrics

```typescript
import { 
  createQualityOfLifeMetricsAggregator,
  createPersonalizedQoLScoring
} from '@casper/travel';

const qolAggregator = createQualityOfLifeMetricsAggregator(logger);
const scoring = createPersonalizedQoLScoring(logger);

// Get metrics
const metrics = await qolAggregator.getMetrics('new-york-us');

// Calculate personalized score
const score = await scoring.calculateScore(metrics, {
  healthcare: 0.3,
  safety: 0.3,
  costOfLiving: 0.2,
  climate: 0.1,
  education: 0.1
});
```

### Country Recommendations

```typescript
import { createRecommendationEngine } from '@casper/travel';

const engine = createRecommendationEngine(logger);

const recommendations = await engine.generateRecommendations(
  preferences,
  visaRequirements,
  qualityOfLifeMetrics,
  costOfLivingData
);
```

## API Reference

### PolicyResearchService

| Method | Description |
|--------|-------------|
| `researchPolicies(countryCode, categories?)` | Research policies for a country |
| `getPoliciesByCountry(countryCode)` | Get policies by country |
| `getRecentChanges(limit?)` | Get recent policy changes |
| `executeQuery(query)` | Execute a research query |

### VisaRequirementsDatabase

| Method | Description |
|--------|-------------|
| `getRequirement(source, destination)` | Get visa requirement |
| `isVisaRequired(source, destination, stayDays?)` | Check if visa required |
| `getChecklist(source, destination, visaType?)` | Get document checklist |
| `getProcessingTime(source, destination)` | Get processing time estimate |

### CostComparisonService

| Method | Description |
|--------|-------------|
| `compareCities(srcCity, srcCountry, tgtCity, tgtCountry)` | Compare cities |
| `getCityData(cityName, countryCode)` | Get city cost data |
| `convertCostDataToCurrency(data, targetCurrency)` | Convert currency |

### QualityOfLifeMetricsAggregator

| Method | Description |
|--------|-------------|
| `getMetrics(locationId)` | Get metrics by location |
| `getMetricsByCountry(countryCode)` | Get metrics by country |
| `getAllMetrics()` | Get all metrics |

### RecommendationEngine

| Method | Description |
|--------|-------------|
| `generateRecommendations(preferences, visas, qol, col)` | Generate recommendations |

## Testing

```bash
npm test
```

## Security

- API keys are managed through environment variables
- User preference data is encrypted at rest
- Rate limiting prevents API abuse
- Audit logging tracks all data access

## License

Proprietary - Casper AI Personal Assistant
