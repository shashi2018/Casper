/**
 * Weather-Activity Matching Algorithm
 * 
 * Matches activities based on current weather conditions, temperature
 * comfort thresholds, precipitation, wind, and weather alerts.
 * Scores activities based on weather suitability and returns top N
 * recommendations with reasons.
 */

import {
  WeatherData,
  WeatherCondition,
  WeatherAlert,
  Location,
  WeatherActivity,
} from '../types';
import { weatherActivityConfig } from '../config';
import { isGoodOutdoorWeather } from '../utils/helpers';
import {
  ExtendedWeatherActivity,
  WeatherSuitabilityScore,
  MatchedActivity,
  MatchingConfig,
  TemperatureComfortThresholds,
  ConditionSuitability,
  DEFAULT_MATCHING_CONFIG,
  DEFAULT_TEMPERATURE_THRESHOLDS,
  ActivityFilter,
} from './types';
import { ActivityDatabase, getCurrentSeason } from './activity-db';

// ============================================================================
// Condition Suitability Mapping
// ============================================================================

/**
 * Weather condition suitability scores for indoor/outdoor activities
 */
const CONDITION_SUITABILITY: Record<WeatherCondition, ConditionSuitability> = {
  'sunny': {
    condition: 'sunny',
    outdoorScore: 95,
    indoorScore: 40,
    description: 'Perfect outdoor weather',
    recommendedActivities: ['outdoor', 'parks', 'beaches', 'hiking'],
    activitiesToAvoid: [],
  },
  'partly-cloudy': {
    condition: 'partly-cloudy',
    outdoorScore: 85,
    indoorScore: 50,
    description: 'Great for most outdoor activities',
    recommendedActivities: ['outdoor', 'parks', 'hiking', 'biking'],
    activitiesToAvoid: [],
  },
  'cloudy': {
    condition: 'cloudy',
    outdoorScore: 65,
    indoorScore: 60,
    description: 'Decent for outdoor, good for indoor',
    recommendedActivities: ['outdoor', 'indoor', 'museums'],
    activitiesToAvoid: [],
  },
  'rainy': {
    condition: 'rainy',
    outdoorScore: 20,
    indoorScore: 90,
    description: 'Stay indoors or bring rain gear',
    recommendedActivities: ['indoor', 'museums', 'shopping', 'movies'],
    activitiesToAvoid: ['beach', 'outdoor sports', 'hiking'],
  },
  'stormy': {
    condition: 'stormy',
    outdoorScore: 5,
    indoorScore: 95,
    description: 'Dangerous outdoor conditions, stay inside',
    recommendedActivities: ['indoor', 'home activities', 'reading'],
    activitiesToAvoid: ['all outdoor', 'water activities'],
  },
  'snowy': {
    condition: 'snowy',
    outdoorScore: 35,
    indoorScore: 80,
    description: 'Snow activities or stay warm indoors',
    recommendedActivities: ['skiing', 'snowboarding', 'indoor', 'cozy cafes'],
    activitiesToAvoid: ['beach', 'water sports'],
  },
  'foggy': {
    condition: 'foggy',
    outdoorScore: 40,
    indoorScore: 70,
    description: 'Limited visibility, caution outdoors',
    recommendedActivities: ['indoor', 'museums', 'photography'],
    activitiesToAvoid: ['driving activities', 'hiking'],
  },
  'windy': {
    condition: 'windy',
    outdoorScore: 45,
    indoorScore: 75,
    description: 'Strong winds, limited outdoor comfort',
    recommendedActivities: ['indoor', 'kite flying'],
    activitiesToAvoid: ['water sports', 'umbrella activities'],
  },
  'hot': {
    condition: 'hot',
    outdoorScore: 50,
    indoorScore: 70,
    description: 'Very hot, seek shade or air conditioning',
    recommendedActivities: ['water park', 'pool', 'indoor', 'shade activities'],
    activitiesToAvoid: ['strenuous outdoor', 'midday sun'],
  },
  'cold': {
    condition: 'cold',
    outdoorScore: 35,
    indoorScore: 85,
    description: 'Cold temperatures, dress warmly or stay inside',
    recommendedActivities: ['indoor', 'cozy cafes', 'museums', 'winter sports'],
    activitiesToAvoid: ['water activities', 'extended outdoor'],
  },
  'mild': {
    condition: 'mild',
    outdoorScore: 90,
    indoorScore: 50,
    description: 'Pleasant weather for any activity',
    recommendedActivities: ['outdoor', 'indoor', 'any'],
    activitiesToAvoid: [],
  },
};

// ============================================================================
// WeatherActivityMatcher Class
// ============================================================================

/**
 * Weather-activity matching engine
 */
export class WeatherActivityMatcher {
  private activityDb: ActivityDatabase;
  private config: MatchingConfig;
  private temperatureThresholds: TemperatureComfortThresholds;

  /**
   * Create a new matcher
   * 
   * @param activityDb - Activity database instance
   * @param config - Matching configuration
   */
  constructor(
    activityDb: ActivityDatabase,
    config?: Partial<MatchingConfig>
  ) {
    this.activityDb = activityDb;
    this.config = { ...DEFAULT_MATCHING_CONFIG, ...config };
    this.temperatureThresholds = DEFAULT_TEMPERATURE_THRESHOLDS;
  }

  // ============================================================================
  // Public API Methods
  // ============================================================================

  /**
   * Get activity recommendations based on current weather
   * 
   * @param weather - Current weather data
   * @param location - User location for filtering
   * @param radiusKm - Search radius in kilometers
   * @param customFilters - Additional activity filters
   * @returns Array of matched activities with scores
   */
  getRecommendations(
    weather: WeatherData,
    location: Location,
    radiusKm = 25,
    customFilters?: ActivityFilter
  ): MatchedActivity[] {
    const {
      conditions,
      temperature,
      temperatureUnit,
      windSpeed,
      alerts,
    } = weather;

    // Normalize temperature to Celsius
    const tempCelsius = temperatureUnit === 'fahrenheit'
      ? ((temperature - 32) * 5) / 9
      : temperature;

    // Determine if precipitation is likely
    const isRaining = this.isPrecipitationLikely(weather);
    const isWindy = windSpeed > 25; // km/h threshold for windy

    // Get activities suitable for current weather
    let activities = this.activityDb.getActivitiesForWeather(
      conditions,
      tempCelsius,
      temperatureUnit,
      isRaining,
      isWindy,
      customFilters
    );

    // Filter by location
    activities = this.activityDb.getActivitiesByLocation(
      location,
      radiusKm,
      { ...customFilters }
    ).filter(a => activities.some(ea => ea.id === a.id));

    // Score each activity
    const scoredActivities: MatchedActivity[] = activities.map(activity => {
      const score = this.calculateSuitabilityScore(
        activity,
        conditions,
        tempCelsius,
        isRaining,
        isWindy,
        alerts || []
      );

      return {
        activity,
        suitabilityScore: score,
        weatherContext: {
          currentCondition: conditions,
          temperature: tempCelsius,
          precipitation: isRaining,
          windSpeed,
          hasAlerts: (alerts?.length ?? 0) > 0,
        },
      };
    });

    // Filter by minimum score
    const filtered = scoredActivities.filter(
      m => m.suitabilityScore.totalScore >= this.config.minScore
    );

    // Sort by score descending
    filtered.sort((a, b) => b.suitabilityScore.totalScore - a.suitabilityScore.totalScore);

    // Include indoor alternatives if outdoor conditions are bad
    let results = filtered.slice(0, this.config.topN);

    if (this.config.includeIndoorAlternatives && !isGoodOutdoorWeather(conditions)) {
      const indoorActivities = this.getIndoorAlternatives(
        weather,
        location,
        radiusKm,
        customFilters
      );

      // Merge indoor alternatives that aren't already in results
      const resultIds = new Set(results.map(r => r.activity.id));
      for (const indoor of indoorActivities) {
        if (!resultIds.has(indoor.activity.id) && results.length < this.config.topN) {
          results.push(indoor);
        }
      }

      // Re-sort after adding indoor alternatives
      results.sort((a, b) => b.suitabilityScore.totalScore - a.suitabilityScore.totalScore);
      results = results.slice(0, this.config.topN);
    }

    // Add alternative suggestions
    results = results.map(match => ({
      ...match,
      alternativeSuggestions: this.getAlternativeSuggestions(match, results),
    }));

    return results;
  }

  /**
   * Get indoor alternative recommendations for bad weather
   */
  getIndoorAlternatives(
    weather: WeatherData,
    location: Location,
    radiusKm = 25,
    customFilters?: ActivityFilter
  ): MatchedActivity[] {
    const { conditions, temperature, temperatureUnit, windSpeed, alerts } = weather;
    const tempCelsius = temperatureUnit === 'fahrenheit'
      ? ((temperature - 32) * 5) / 9
      : temperature;
    const isRaining = this.isPrecipitationLikely(weather);
    const isWindy = windSpeed > 25;

    const indoorActivities = this.activityDb.getIndoorAlternatives({
      ...customFilters,
      familyFriendly: this.config.familyMode ? true : customFilters?.familyFriendly,
    });

    // Filter by location
    const locationFiltered = this.activityDb.getActivitiesByLocation(
      location,
      radiusKm
    ).filter(a => indoorActivities.some(ia => ia.id === a.id));

    return locationFiltered.map(activity => ({
      activity,
      suitabilityScore: this.calculateSuitabilityScore(
        activity,
        conditions,
        tempCelsius,
        isRaining,
        isWindy,
        alerts || []
      ),
      weatherContext: {
        currentCondition: conditions,
        temperature: tempCelsius,
        precipitation: isRaining,
        windSpeed,
        hasAlerts: (alerts?.length ?? 0) > 0,
      },
    }))
    .filter(m => m.suitabilityScore.totalScore >= this.config.minScore)
    .sort((a, b) => b.suitabilityScore.totalScore - a.suitabilityScore.totalScore)
    .slice(0, this.config.topN);
  }

  /**
   * Get recommendations considering forecast (multi-day)
   */
  getForecastRecommendations(
    weather: WeatherData,
    location: Location,
    radiusKm = 25,
    daysAhead = 5,
    customFilters?: ActivityFilter
  ): Map<string, MatchedActivity[]> {
    const results = new Map<string, MatchedActivity[]>();

    // Get current day recommendations
    const current = this.getRecommendations(weather, location, radiusKm, customFilters);
    results.set(new Date().toISOString().split('T')[0], current);

    // Get recommendations for each forecast day
    if (this.config.considerForecast && weather.forecast) {
      for (const forecast of weather.forecast.slice(0, daysAhead)) {
        const dateKey = forecast.date.toISOString().split('T')[0];
        
        // Create a mock weather data for the forecast day
        const forecastWeather: WeatherData = {
          ...weather,
          temperature: (forecast.highTemp + forecast.lowTemp) / 2,
          conditions: forecast.conditions,
          forecast: [],
          lastUpdated: forecast.date,
        };

        const dayRecommendations = this.getRecommendations(
          forecastWeather,
          location,
          radiusKm,
          customFilters
        );

        results.set(dateKey, dayRecommendations);
      }
    }

    return results;
  }

  /**
   * Get activity recommendation for a specific activity
   */
  getActivitySuitability(
    activityId: string,
    weather: WeatherData
  ): WeatherSuitabilityScore | null {
    const activity = this.activityDb.getActivityById(activityId);
    if (!activity) return null;

    const { conditions, temperature, temperatureUnit, windSpeed, alerts } = weather;
    const tempCelsius = temperatureUnit === 'fahrenheit'
      ? ((temperature - 32) * 5) / 9
      : temperature;
    const isRaining = this.isPrecipitationLikely(weather);
    const isWindy = windSpeed > 25;

    return this.calculateSuitabilityScore(
      activity,
      conditions,
      tempCelsius,
      isRaining,
      isWindy,
      alerts || []
    );
  }

  // ============================================================================
  // Scoring Algorithm
  // ============================================================================

  /**
   * Calculate weather suitability score for an activity
   */
  private calculateSuitabilityScore(
    activity: ExtendedWeatherActivity,
    condition: WeatherCondition,
    temperatureCelsius: number,
    isRaining: boolean,
    isWindy: boolean,
    alerts: WeatherAlert[]
  ): WeatherSuitabilityScore {
    const conditionSuitability = CONDITION_SUITABILITY[condition];
    
    // Base score from condition suitability
    const conditionScore = activity.indoor
      ? conditionSuitability.indoorScore
      : conditionSuitability.outdoorScore;

    // Temperature comfort score
    const temperatureScore = this.calculateTemperatureScore(
      temperatureCelsius,
      activity
    );

    // Precipitation score
    const precipitationScore = this.calculatePrecipitationScore(
      isRaining,
      activity
    );

    // Wind score
    const windScore = this.calculateWindScore(isWindy, activity);

    // Alert penalty
    const alertPenalty = this.calculateAlertPenalty(alerts, activity);

    // Check if activity explicitly supports this weather condition
    const conditionMatch = activity.weatherCondition.includes(condition) ? 1.2 : 1.0;
    const mildFallback = activity.weatherCondition.includes('mild') ? 1.05 : 1.0;
    const conditionMultiplier = Math.max(conditionMatch, mildFallback);

    // Calculate weighted total score
    const weights = {
      condition: 0.35,
      temperature: 0.25,
      precipitation: 0.20,
      wind: 0.10,
      alert: 0.10,
    };

    let totalScore = (
      conditionScore * weights.condition * conditionMultiplier +
      temperatureScore * weights.temperature +
      precipitationScore * weights.precipitation +
      windScore * weights.wind +
      (100 - alertPenalty) * weights.alert
    );

    // Seasonal bonus
    const currentSeason = getCurrentSeason();
    if (activity.seasons.includes(currentSeason) || activity.seasons.includes('year-round')) {
      totalScore *= 1.05;
    }

    // Popularity factor (small influence)
    totalScore = totalScore * 0.9 + activity.popularity * 0.1;

    // Clamp to 0-100
    totalScore = Math.max(0, Math.min(100, Math.round(totalScore)));

    // Generate reasons and warnings
    const reasons = this.generateScoreReasons(
      activity,
      condition,
      temperatureCelsius,
      isRaining,
      isWindy,
      conditionScore,
      temperatureScore,
      precipitationScore,
      windScore
    );

    const warnings = this.generateWarnings(
      activity,
      condition,
      alerts,
      isRaining,
      isWindy
    );

    return {
      activityId: activity.id,
      totalScore,
      breakdown: {
        temperatureScore: Math.round(temperatureScore),
        precipitationScore: Math.round(precipitationScore),
        windScore: Math.round(windScore),
        conditionScore: Math.round(conditionScore),
        alertPenalty: Math.round(alertPenalty),
      },
      reasons,
      warnings,
    };
  }

  /**
   * Calculate temperature comfort score
   */
  private calculateTemperatureScore(
    temperature: number,
    activity: ExtendedWeatherActivity
  ): number {
    const thresholds = this.temperatureThresholds;
    
    // Indoor activities are less affected by temperature
    if (activity.indoor) {
      return 80; // Generally comfortable indoors
    }

    // Outdoor activities have temperature preferences
    if (temperature < thresholds.veryCold) {
      return activity.weatherCondition.includes('cold') ? 70 : 20;
    }
    if (temperature < thresholds.cold) {
      return activity.weatherCondition.includes('cold') ? 80 : 40;
    }
    if (temperature < thresholds.comfortable) {
      return 75;
    }
    if (temperature < thresholds.warm) {
      return 90; // Optimal range
    }
    if (temperature < thresholds.hot) {
      return activity.weatherCondition.includes('hot') ? 75 : 60;
    }
    
    // Very hot
    return activity.weatherCondition.includes('hot') ? 70 : 30;
  }

  /**
   * Calculate precipitation impact score
   */
  private calculatePrecipitationScore(
    isRaining: boolean,
    activity: ExtendedWeatherActivity
  ): number {
    if (!isRaining) return 90;

    if (activity.indoor) return 85;

    // Outdoor activities in rain
    if (activity.weatherCondition.includes('rainy')) {
      return 60;
    }

    return 20;
  }

  /**
   * Calculate wind impact score
   */
  private calculateWindScore(
    isWindy: boolean,
    activity: ExtendedWeatherActivity
  ): number {
    if (!isWindy) return 90;

    if (activity.indoor) return 85;

    if (activity.weatherCondition.includes('windy')) {
      return 70;
    }

    return 40;
  }

  /**
   * Calculate weather alert penalty
   */
  private calculateAlertPenalty(
    alerts: WeatherAlert[],
    activity: ExtendedWeatherActivity
  ): number {
    if (!this.config.considerAlerts || alerts.length === 0) return 0;

    if (activity.indoor) {
      // Indoor activities have reduced penalty
      return alerts.length * 5;
    }

    // Outdoor activities are heavily penalized during alerts
    let penalty = 0;
    for (const alert of alerts) {
      switch (alert.severity) {
        case 'extreme':
          penalty += 40;
          break;
        case 'severe':
          penalty += 30;
          break;
        case 'moderate':
          penalty += 20;
          break;
        case 'minor':
          penalty += 10;
          break;
      }
    }

    return Math.min(100, penalty);
  }

  // ============================================================================
  // Reason and Warning Generation
  // ============================================================================

  /**
   * Generate human-readable reasons for the score
   */
  private generateScoreReasons(
    activity: ExtendedWeatherActivity,
    condition: WeatherCondition,
    temperature: number,
    isRaining: boolean,
    isWindy: boolean,
    conditionScore: number,
    temperatureScore: number,
    precipitationScore: number,
    windScore: number
  ): string[] {
    const reasons: string[] = [];

    // Condition reason
    const conditionSuitability = CONDITION_SUITABILITY[condition];
    if (conditionScore >= 70) {
      reasons.push(conditionSuitability.description);
    } else if (activity.indoor) {
      reasons.push(`Great indoor activity for ${condition} weather`);
    } else {
      reasons.push(`Less ideal for outdoor activities in ${condition} conditions`);
    }

    // Temperature reason
    if (temperatureScore >= 80) {
      reasons.push('Comfortable temperature for this activity');
    } else if (temperatureScore >= 50) {
      reasons.push('Temperature is acceptable but not ideal');
    } else {
      reasons.push('Temperature may be uncomfortable');
    }

    // Precipitation reason
    if (isRaining && !activity.indoor) {
      reasons.push('Rain may affect this outdoor activity');
    } else if (isRaining && activity.indoor) {
      reasons.push('Perfect indoor alternative for rainy weather');
    }

    // Wind reason
    if (isWindy && !activity.indoor) {
      reasons.push('Windy conditions may affect comfort');
    }

    // Family-friendly bonus
    if (activity.familyFriendly && this.config.familyMode) {
      reasons.push('Family-friendly activity');
    }

    // Seasonal bonus
    const currentSeason = getCurrentSeason();
    if (activity.seasons.includes(currentSeason)) {
      reasons.push(`Great activity for ${currentSeason}`);
    }

    return reasons;
  }

  /**
   * Generate warnings for the activity
   */
  private generateWarnings(
    activity: ExtendedWeatherActivity,
    condition: WeatherCondition,
    alerts: WeatherAlert[],
    isRaining: boolean,
    isWindy: boolean
  ): string[] {
    const warnings: string[] = [];

    // Weather alerts
    if (alerts.length > 0 && !activity.indoor) {
      for (const alert of alerts) {
        if (alert.severity === 'severe' || alert.severity === 'extreme') {
          warnings.push(`⚠️ Weather alert: ${alert.title}`);
        }
      }
    }

    // Rain warning
    if (isRaining && !activity.indoor && !activity.weatherCondition.includes('rainy')) {
      warnings.push('Bring rain gear or consider indoor alternatives');
    }

    // Wind warning
    if (isWindy && !activity.indoor && !activity.weatherCondition.includes('windy')) {
      warnings.push('Strong winds expected, secure loose items');
    }

    // Temperature warnings
    const conditionSuitability = CONDITION_SUITABILITY[condition];
    if (conditionSuitability.outdoorScore < 30 && !activity.indoor) {
      warnings.push('Consider indoor alternatives due to weather');
    }

    return warnings;
  }

  // ============================================================================
  // Alternative Suggestions
  // ============================================================================

  /**
   * Get alternative activity suggestions
   */
  private getAlternativeSuggestions(
    match: MatchedActivity,
    allResults: MatchedActivity[]
  ): string[] {
    const alternatives: string[] = [];
    const currentActivity = match.activity;

    // If outdoor and weather is bad, suggest indoor
    if (!currentActivity.indoor && match.suitabilityScore.totalScore < 60) {
      const indoorActivities = allResults.filter(m => m.activity.indoor);
      if (indoorActivities.length > 0) {
        alternatives.push(`Try indoor: ${indoorActivities[0].activity.activity}`);
      }
    }

    // If indoor and weather is good, suggest outdoor
    if (currentActivity.indoor && isGoodOutdoorWeather(match.weatherContext.currentCondition)) {
      const outdoorActivities = allResults.filter(m => !m.activity.indoor);
      if (outdoorActivities.length > 0) {
        alternatives.push(`Enjoy outdoors: ${outdoorActivities[0].activity.activity}`);
      }
    }

    // Same category alternatives
    const sameCategory = allResults.filter(
      m => m.activity.category === currentActivity.category && m.activity.id !== currentActivity.id
    );
    if (sameCategory.length > 0) {
      alternatives.push(`Also try: ${sameCategory[0].activity.activity}`);
    }

    return alternatives.slice(0, 3);
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  /**
   * Check if precipitation is likely based on weather data
   */
  private isPrecipitationLikely(weather: WeatherData): boolean {
    // Check current conditions
    if (['rainy', 'stormy', 'snowy'].includes(weather.conditions)) {
      return true;
    }

    // Check forecast for today
    if (weather.forecast && weather.forecast.length > 0) {
      const today = weather.forecast[0];
      if (today.precipitationChance > 50) {
        return true;
      }
    }

    return false;
  }

  /**
   * Update matching configuration
   */
  updateConfig(config: Partial<MatchingConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Update temperature thresholds
   */
  updateTemperatureThresholds(thresholds: Partial<TemperatureComfortThresholds>): void {
    this.temperatureThresholds = { ...this.temperatureThresholds, ...thresholds };
  }

  /**
   * Get current configuration
   */
  getConfig(): MatchingConfig {
    return { ...this.config };
  }
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Create a new WeatherActivityMatcher instance
 * 
 * @param activityDb - Activity database instance
 * @param config - Optional matching configuration
 * @returns WeatherActivityMatcher instance
 */
export function createWeatherActivityMatcher(
  activityDb: ActivityDatabase,
  config?: Partial<MatchingConfig>
): WeatherActivityMatcher {
  return new WeatherActivityMatcher(activityDb, config);
}

// ============================================================================
// Standalone Utility Functions
// ============================================================================

/**
 * Quick weather-activity matching without creating instances
 */
export function matchActivitiesToWeather(
  weather: WeatherData,
  location: Location,
  options?: {
    radiusKm?: number;
    topN?: number;
    familyMode?: boolean;
    filters?: ActivityFilter;
  }
): MatchedActivity[] {
  const activityDb = new ActivityDatabase();
  const matcher = new WeatherActivityMatcher(activityDb, {
    topN: options?.topN ?? DEFAULT_MATCHING_CONFIG.topN,
    familyMode: options?.familyMode ?? DEFAULT_MATCHING_CONFIG.familyMode,
  });

  return matcher.getRecommendations(
    weather,
    location,
    options?.radiusKm ?? 25,
    options?.filters
  );
}
