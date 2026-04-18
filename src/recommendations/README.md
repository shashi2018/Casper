# Local Recommendations Engine

A TypeScript-based local recommendations engine that provides personalized suggestions for weather activities, family events, restaurants, entertainment, and local businesses.

## Directory Structure

```
src/recommendations/
├── types/
│   └── index.ts           # All type definitions
├── config/
│   └── index.ts           # Configuration management
├── utils/
│   └── helpers.ts         # Utility functions
├── package.json
├── tsconfig.json
└── README.md
```

## Type Definitions

The [`types/index.ts`](src/recommendations/types/index.ts) file contains comprehensive TypeScript type definitions:

### Core Types

| Type | Description |
|------|-------------|
| `Location` | Geographic location with lat, lng, city, state, country, timezone |
| `WeatherData` | Current weather conditions, forecast, and alerts |
| `LocalEvent` | Event details including name, location, date, category, pricing |
| `Restaurant` | Restaurant information with cuisine, rating, hours, menu |
| `LocalBusiness` | Business details with category, rating, hours |
| `Recommendation<T>` | Scored recommendation with reason and distance |
| `UserPreferences` | User settings for personalized recommendations |
| `WeatherActivity` | Activity suggestions based on weather conditions |

### Enums

| Enum | Values |
|------|--------|
| `EventCategory` | CONCERT, SPORTS, THEATER, FESTIVAL, FAMILY, FOOD, ART, OUTDOOR |
| `CuisineType` | ITALIAN, MEXICAN, CHINESE, JAPANESE, AMERICAN, INDIAN, THAI, MEDITERRANEAN, OTHER |
| `PriceRange` | LOW ($), MEDIUM ($$), HIGH ($$$), LUXURY ($$$$) |
| `RecommendationType` | WEATHER_ACTIVITY, FAMILY_EVENT, RESTAURANT, ENTERTAINMENT, LOCAL_BUSINESS |
| `BusinessCategory` | RETAIL, SERVICES, HEALTH, FITNESS, EDUCATION, ENTERTAINMENT, GROCERY, etc. |
| `UserInterest` | OUTDOORS, INDOORS, CULTURE, SPORTS, FOOD, MUSIC, ART, etc. |

## Configuration

The [`config/index.ts`](src/recommendations/config/index.ts) file provides centralized configuration management:

### API Configuration

```typescript
import { apiConfig } from './config';

// Weather API
apiConfig.weather.apiKey      // WEATHER_API_KEY env var
apiConfig.weather.baseUrl     // API base URL
apiConfig.weather.enabled     // Enable/disable

// Google Places API
apiConfig.googlePlaces.apiKey // GOOGLE_PLACES_API_KEY env var

// Events API
apiConfig.events.apiKey       // EVENTS_API_KEY env var
```

### Search Configuration

```typescript
import { searchConfig } from './config';

searchConfig.defaultRadius    // Default search radius (25 km)
searchConfig.maxRadius        // Maximum search radius (100 km)
searchConfig.maxRecommendations // Max recommendations to return (10)
```

### Scoring Weights

```typescript
import { categoryWeights, scoring } from './config';

// Category weights (should sum to 1)
categoryWeights.WEATHER_ACTIVITY  // 0.25
categoryWeights.FAMILY_EVENT      // 0.20
categoryWeights.RESTAURANT        // 0.25
categoryWeights.ENTERTAINMENT     // 0.15
categoryWeights.LOCAL_BUSINESS    // 0.15

// Scoring factor weights
scoring.distance.weight  // 0.30
scoring.rating.weight    // 0.25
scoring.price.weight     // 0.20
scoring.relevance.weight // 0.25
```

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `WEATHER_API_KEY` | Weather API key | Required |
| `GOOGLE_PLACES_API_KEY` | Google Places API key | Required |
| `EVENTS_API_KEY` | Events API key | Required |
| `DEFAULT_SEARCH_RADIUS` | Default search radius (km) | 25 |
| `MAX_RECOMMENDATIONS` | Max recommendations | 10 |
| `CACHE_ENABLED` | Enable caching | true |
| `CACHE_DEFAULT_TTL` | Cache TTL (seconds) | 3600 |

## Utility Functions

The [`utils/helpers.ts`](src/recommendations/utils/helpers.ts) file provides helper functions:

### Distance Calculation

```typescript
import { calculateDistance, calculateDistanceBetweenLocations } from './utils/helpers';

// Haversine formula
const distance = calculateDistance(lat1, lon1, lat2, lon2);

// Using Location objects
const distance = calculateDistanceBetweenLocations(location1, location2);
```

### Location Validation

```typescript
import { validateLocation, isWithinRadius } from './utils/helpers';

const result = validateLocation(location);
if (result.valid) {
  // Location is valid
}

const isNearby = isWithinRadius(location, center, radiusKm);
```

### Price Range Formatting

```typescript
import { formatPriceRange, parsePriceRange, estimatePriceRange } from './utils/helpers';

formatPriceRange(PriceRange.MEDIUM); // '$$'
parsePriceRange('$$$');              // PriceRange.HIGH
estimatePriceRange(PriceRange.HIGH); // { min: 35, max: 75, currency: 'USD' }
```

### Weather Normalization

```typescript
import { normalizeWeatherCondition, isGoodOutdoorWeather } from './utils/helpers';

const condition = normalizeWeatherCondition('Partly Cloudy'); // 'partly-cloudy'
const goodForOutdoors = isGoodOutdoorWeather('sunny');        // true
```

### Recommendation Scoring

```typescript
import { calculateRecommendationScore, generateRecommendationReason } from './utils/helpers';

const score = calculateRecommendationScore({
  distance: 5,
  distanceWeight: 0.30,
  rating: 4.5,
  ratingWeight: 0.25,
  priceMatch: 80,
  priceWeight: 0.20,
  relevanceMatch: 90,
  relevanceWeight: 0.25,
  maxDistance: 50,
});

const reason = generateRecommendationReason(restaurant, RecommendationType.RESTAURANT, score, distance);
```

### Sorting and Filtering

```typescript
import { sortByScore, sortByDistance, filterByMinScore, filterByMaxDistance } from './utils/helpers';

const sorted = sortByScore(recommendations);
const nearby = filterByMaxDistance(recommendations, 10);
const highQuality = filterByMinScore(recommendations, 70);
```

## Getting Started

### Installation

```bash
npm install @casper/recommendations
```

### Build

```bash
npm run build
```

### Watch Mode

```bash
npm run build:watch
```

### Testing

```bash
npm test
npm run test:coverage
```

## Usage Example

```typescript
import { Location, PriceRange, CuisineType } from './types';
import { config, validateApiKeys } from './config';
import { calculateDistance, validateLocation, formatPriceRange } from './utils/helpers';

// Validate configuration
const { valid, missing } = validateApiKeys();
if (!valid) {
  console.warn('Missing API keys:', missing);
}

// Define a location
const userLocation: Location = {
  lat: 40.7128,
  lng: -74.0060,
  city: 'New York',
  state: 'NY',
  country: 'US',
  timezone: 'America/New_York',
};

// Validate location
const locationValidation = validateLocation(userLocation);
if (!locationValidation.valid) {
  console.error('Invalid location:', locationValidation.errors);
}

// Calculate distance to a restaurant
const restaurantLocation: Location = {
  lat: 40.7580,
  lng: -73.9855,
  city: 'New York',
  state: 'NY',
  country: 'US',
  timezone: 'America/New_York',
};

const distance = calculateDistanceBetweenLocations(userLocation, restaurantLocation);
console.log(`Distance: ${distance.toFixed(2)} km`);

// Format price range
console.log(formatPriceRange(PriceRange.MEDIUM)); // '$$'
```

## License

MIT
