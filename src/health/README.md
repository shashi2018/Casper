# Casper Health Module

Comprehensive health and activity tracking system for Casper AI Personal Assistant.

## Overview

The Health Module provides a complete health monitoring, meal planning, and personalized recommendation system with the following core components:

- **Activity Data Integration** - Sync data from Apple Health, Google Fit, Fitbit, and more
- **Meal Planning & Nutrition** - Nutritional analysis, meal planning, and recipe recommendations
- **Health Metrics Tracking** - Vital signs monitoring, trend analysis, and health alerts
- **Goal Setting & Progress** - SMART goals, progress tracking, and gamification
- **Personalized Recommendations** - ML-based health recommendations

## Directory Structure

```
src/health/
├── activity/
│   ├── integrations/       # Fitness tracker API integrations
│   │   ├── base.ts         # Base integration class
│   │   ├── apple-health.ts # Apple HealthKit integration
│   │   ├── google-fit.ts   # Google Fit API integration
│   │   └── fitbit.ts       # Fitbit Web API integration
│   ├── processors/         # Data processing
│   │   └── normalizer.ts   # Data normalization layer
│   └── storage/            # Data storage and sync
│       └── sync.ts         # Activity sync service
├── nutrition/
│   ├── types.ts            # Nutrition type definitions
│   ├── service.ts          # Nutrition service
│   └── index.ts            # Module exports
├── metrics/
│   └── tracking/
│       └── service.ts      # Health metrics tracking
├── goals/
│   ├── types.ts            # Goals type definitions
│   └── index.ts            # Module exports
├── recommendations/
│   └── engine/
│       └── index.ts        # Recommendations engine
├── types/
│   └── index.ts            # Core health types
└── index.ts                # Main module entry point
```

## Installation

```bash
npm install @casper/health
```

## Quick Start

```typescript
import {
  ActivitySyncService,
  NutritionService,
  MetricsTrackingService,
  RecommendationsEngine,
  ActivitySource
} from '@casper/health';

// Initialize services
const activitySync = new ActivitySyncService({
  syncIntervalMs: 3600000, // 1 hour
  maxRetries: 3,
  dataTypes: ['steps', 'heart_rate', 'sleep']
});

const nutrition = new NutritionService();
const metrics = new MetricsTrackingService();
const recommendations = new RecommendationsEngine();

// Register integrations
activitySync.registerDefaultIntegrations({
  [ActivitySource.GOOGLE_FIT]: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: 'https://your-app.com/auth/callback'
  },
  [ActivitySource.FITBIT]: {
    clientId: process.env.FITBIT_CLIENT_ID,
    clientSecret: process.env.FITBIT_CLIENT_SECRET,
    redirectUri: 'https://your-app.com/auth/callback'
  }
});

// Connect user's fitness tracker
const tokens = await exchangeOAuthCode(code);
await activitySync.connectSource(userId, ActivitySource.GOOGLE_FIT, tokens);

// Sync activity data
const result = await activitySync.syncActivity(userId);
console.log(`Synced ${result.stats.normalized} records`);

// Log a meal
await nutrition.logMeal(userId, MealType.LUNCH, [
  { foodId: 'food_001', quantity: 150, unit: 'g' },
  { foodId: 'food_002', quantity: 1, unit: 'cup' }
]);

// Get daily nutrition summary
const summary = nutrition.getDailySummary(userId, new Date());
console.log(`Calories: ${summary.totalCalories}/${summary.targets?.calories}`);

// Log health metric
await metrics.logMetric(userId, HealthMetricType.HEART_RATE, 72, 'bpm');

// Get recommendations
const profile = getUserProfile(userId);
const recs = recommendations.generateRecommendations(profile);
```

## Activity Integration

### Supported Providers

| Provider | OAuth | Real-time Sync | Data Types |
|----------|-------|----------------|------------|
| Apple Health | No (iOS app sync) | Yes | Steps, HR, Sleep, Workouts |
| Google Fit | Yes | Yes | Steps, HR, Sleep, Activities |
| Fitbit | Yes | Yes | Steps, HR, Sleep, Exercises |

### Adding a New Integration

```typescript
import { BaseActivityIntegration, OAuthTokens, ActivityDataResponse } from './activity/integrations/base';

class MyFitnessIntegration extends BaseActivityIntegration {
  readonly source = ActivitySource.CUSTOM;
  
  getAuthorizationUrl(options: AuthUrlOptions): string {
    // Return OAuth authorization URL
  }
  
  async exchangeToken(options: TokenExchangeOptions): Promise<OAuthTokens> {
    // Exchange code for tokens
  }
  
  async fetchActivityData(userId, tokens, options): Promise<ActivityDataResponse> {
    // Fetch and return activity data
  }
  // ... implement other required methods
}
```

## Nutrition Service

### Logging Meals

```typescript
const meal = await nutrition.logMeal(userId, MealType.BREAKFAST, [
  { foodId: 'food_001', quantity: 100, unit: 'g' },
  { foodId: 'food_002', quantity: 1, unit: 'cup' }
], 'Quick breakfast');
```

### Generating Meal Plans

```typescript
const plan = await nutrition.generateMealPlan({
  userId,
  startDate: new Date(),
  days: 7,
  dailyCalorieTarget: 2000,
  macroRatio: { proteinPercent: 30, carbsPercent: 40, fatPercent: 30 },
  dietaryRestrictions: [DietaryRestriction.GLUTEN_FREE],
  mealsPerDay: 3,
  includeSnacks: true,
  allowRepeats: false
});
```

### Recipe Recommendations

```typescript
const recipes = nutrition.getRecipeRecommendations(
  userId,
  [DietaryRestriction.VEGETARIAN],
  MealType.DINNER,
  10
);
```

## Metrics Tracking

### Logging Health Metrics

```typescript
await metrics.logMetric(
  userId,
  HealthMetricType.BLOOD_PRESSURE,
  120, // systolic
  'mmHg',
  'manual',
  80 // diastolic
);
```

### Getting Trends

```typescript
const trend = metrics.calculateTrend(
  userId,
  HealthMetricType.WEIGHT,
  new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30 days ago
  new Date()
);

console.log(`Trend: ${trend.direction}, Strength: ${trend.strength}`);
```

## Security & Compliance

### HIPAA Compliance

- All sensitive health data is encrypted using field-level encryption
- Audit logging for all health data access
- Data retention policies per healthcare regulations
- Role-based access control for health data

### Data Encryption

```typescript
import { EncryptionService } from '@casper/encryption';

const encryption = createEncryptionService('production');
const encryptedData = await encryption.encryptUserPii(healthData);
```

## API Reference

### ActivitySyncService

| Method | Description |
|--------|-------------|
| `registerIntegration(source, integration)` | Register a fitness tracker integration |
| `connectSource(userId, source, tokens)` | Connect user's fitness account |
| `disconnectSource(userId, source)` | Disconnect user's fitness account |
| `syncActivity(userId, source?)` | Sync activity data |
| `getSyncStatus(userId)` | Get sync status for all sources |
| `registerWebhookHandler(handler)` | Register webhook handler |

### NutritionService

| Method | Description |
|--------|-------------|
| `logMeal(userId, mealType, items, notes?)` | Log a meal |
| `getDailySummary(userId, date, activityLevel?)` | Get daily nutrition summary |
| `logWaterIntake(userId, amountMl)` | Log water intake |
| `generateMealPlan(request)` | Generate meal plan |
| `getRecipeRecommendations(userId, restrictions, mealType?, limit?)` | Get recipe recommendations |
| `searchFood(query, limit?)` | Search food database |

### MetricsTrackingService

| Method | Description |
|--------|-------------|
| `logMetric(userId, metricType, value, unit, source?, secondaryValue?, notes?)` | Log health metric |
| `getMetricHistory(userId, metricType, startDate, endDate)` | Get metric history |
| `getLatestMetric(userId, metricType)` | Get latest metric value |
| `getAlerts(userId, includeResolved?)` | Get health alerts |
| `acknowledgeAlert(userId, alertId)` | Acknowledge alert |
| `resolveAlert(userId, alertId)` | Resolve alert |
| `calculateTrend(userId, metricType, startDate, endDate)` | Calculate health trend |

### RecommendationsEngine

| Method | Description |
|--------|-------------|
| `generateRecommendations(profile, activitySummary?, sleepSummary?, nutritionSummary?)` | Generate recommendations |
| `getRecommendations(userId, category?)` | Get user recommendations |
| `acceptRecommendation(userId, recommendationId)` | Accept recommendation |
| `completeRecommendation(userId, recommendationId)` | Mark recommendation complete |
| `dismissRecommendation(userId, recommendationId)` | Dismiss recommendation |

## Configuration

### Environment Variables

```bash
# Google Fit
GOOGLE_FIT_CLIENT_ID=your-client-id
GOOGLE_FIT_CLIENT_SECRET=your-client-secret
GOOGLE_FIT_REDIRECT_URI=https://your-app.com/auth/google-fit

# Fitbit
FITBIT_CLIENT_ID=your-client-id
FITBIT_CLIENT_SECRET=your-client-secret
FITBIT_REDIRECT_URI=https://your-app.com/auth/fitbit

# Sync Settings
HEALTH_SYNC_INTERVAL_MS=3600000
HEALTH_WEBHOOK_BASE_URL=https://your-app.com/webhooks/health
```

## Testing

```bash
# Run health module tests
npm test -- tests/health

# Run with coverage
npm test -- tests/health --coverage
```

## License

Proprietary - Casper AI
