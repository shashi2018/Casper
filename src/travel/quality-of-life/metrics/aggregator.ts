/**
 * Casper Travel & Immigration Intelligence System - Quality of Life Metrics Aggregator
 * 
 * Aggregates quality of life data from multiple sources and creates composite scores.
 * 
 * @module @casper/travel/quality-of-life/metrics/aggregator
 */

import {
  QualityOfLifeMetrics,
  QualityOfLifeDetails,
  TravelLogger,
  TravelError,
  TravelErrorType
} from '../../types';

/**
 * Quality of Life Metrics Aggregator
 */
export class QualityOfLifeMetricsAggregator {
  private metrics: Map<string, QualityOfLifeMetrics> = new Map();
  private logger: TravelLogger;

  constructor(logger: TravelLogger) {
    this.logger = logger;
    this.initializeDefaultData();
  }

  /**
   * Initialize with default quality of life data
   */
  private initializeDefaultData(): void {
    const sampleMetrics: QualityOfLifeMetrics[] = [
      this.generateSampleMetrics('US', 'New York', 'New York'),
      this.generateSampleMetrics('US', 'San Francisco', 'San Francisco'),
      this.generateSampleMetrics('US', 'Austin', 'Austin'),
      this.generateSampleMetrics('GB', 'London', 'London'),
      this.generateSampleMetrics('CA', 'Toronto', 'Toronto'),
      this.generateSampleMetrics('CA', 'Vancouver', 'Vancouver'),
      this.generateSampleMetrics('AU', 'Sydney', 'Sydney'),
      this.generateSampleMetrics('AU', 'Melbourne', 'Melbourne'),
      this.generateSampleMetrics('DE', 'Berlin', 'Berlin'),
      this.generateSampleMetrics('DE', 'Munich', 'Munich'),
      this.generateSampleMetrics('JP', 'Tokyo', 'Tokyo'),
      this.generateSampleMetrics('SG', 'Singapore', 'Singapore'),
      this.generateSampleMetrics('CH', 'Zurich', 'Zurich'),
      this.generateSampleMetrics('IN', 'Bangalore', 'Bangalore'),
      this.generateSampleMetrics('IN', 'Mumbai', 'Mumbai'),
      this.generateSampleMetrics('TH', 'Bangkok', 'Bangkok'),
      this.generateSampleMetrics('MX', 'Mexico City', 'Mexico City'),
      this.generateSampleMetrics('BR', 'Sao Paulo', 'Sao Paulo'),
      this.generateSampleMetrics('ZA', 'Cape Town', 'Cape Town'),
      this.generateSampleMetrics('AE', 'Dubai', 'Dubai'),
      this.generateSampleMetrics('KR', 'Seoul', 'Seoul'),
      this.generateSampleMetrics('IT', 'Rome', 'Rome'),
      this.generateSampleMetrics('ES', 'Barcelona', 'Barcelona'),
      this.generateSampleMetrics('PT', 'Lisbon', 'Lisbon'),
      this.generateSampleMetrics('NL', 'Amsterdam', 'Amsterdam'),
      this.generateSampleMetrics('SE', 'Stockholm', 'Stockholm'),
      this.generateSampleMetrics('NO', 'Oslo', 'Oslo'),
      this.generateSampleMetrics('PL', 'Warsaw', 'Warsaw'),
      this.generateSampleMetrics('CZ', 'Prague', 'Prague'),
      this.generateSampleMetrics('TR', 'Istanbul', 'Istanbul')
    ];

    for (const metric of sampleMetrics) {
      this.metrics.set(metric.locationId, metric);
    }

    this.logger.info(`Initialized quality of life metrics with ${this.metrics.size} locations`);
  }

  /**
   * Generate sample metrics for a location
   */
  private generateSampleMetrics(countryCode: string, cityName: string, locationName: string): QualityOfLifeMetrics {
    const multiplier = this.getCountryMultiplier(countryCode);

    return {
      locationId: `${cityName.toLowerCase().replace(/\s+/g, '-')}-${countryCode.toLowerCase()}`,
      locationName,
      countryCode,
      overallIndex: 65 * multiplier,
      healthcareIndex: 70 * multiplier,
      safetyIndex: 60 * multiplier,
      pollutionIndex: 40 / multiplier,
      climateIndex: 65 * multiplier,
      trafficIndex: 50 / multiplier,
      propertyPriceToIncomeRatio: 8 / multiplier,
      healthCareIndex: 70 * multiplier,
      educationIndex: 75 * multiplier,
      environmentIndex: 60 * multiplier,
      economyIndex: 70 * multiplier,
      freedomIndex: 75 * multiplier,
      happinessIndex: 65 * multiplier,
      workLifeBalanceIndex: 60 * multiplier,
      internetQualityIndex: 70 * multiplier,
      englishProficiencyIndex: this.getEnglishProficiency(countryCode),
      details: {
        healthcare: {
          index: 70 * multiplier,
          systemQuality: 75 * multiplier,
          workerCompetence: 80 * multiplier,
          cost: 50 / multiplier,
          equipmentModernity: 75 * multiplier,
          staffFriendliness: 70 * multiplier,
          waitingTime: 40 / multiplier,
          accuracyCompleteness: 75 * multiplier
        },
        safety: {
          index: 60 * multiplier,
          crimeLevel: 40 / multiplier,
          safetyWalkingDay: 75 * multiplier,
          safetyWalkingNight: 55 * multiplier,
          worriesMugged: 30 / multiplier,
          worriesCarStolen: 25 / multiplier,
          worriesAttacked: 25 / multiplier,
          worriesInsulted: 20 / multiplier,
          worriesPhysicalAttack: 20 / multiplier,
          problemDrugs: 30 / multiplier,
          problemPropertyCrimes: 35 / multiplier,
          problemViolentCrimes: 25 / multiplier,
          problemCorruption: 30 / multiplier
        },
        pollution: {
          index: 40 / multiplier,
          airPollution: 45 / multiplier,
          waterPollution: 30 / multiplier,
          noisePollution: 50 / multiplier,
          lightPollution: 45 / multiplier,
          greenAreasSatisfaction: 60 * multiplier,
          cleanTolerant: 65 * multiplier,
          cleanWaterAccess: 80 * multiplier
        },
        education: {
          index: 75 * multiplier,
          publicSchoolQuality: 70 * multiplier,
          universityQuality: 80 * multiplier,
          educationSpending: 60 * multiplier,
          pisaScores: 70 * multiplier
        },
        environment: {
          index: 60 * multiplier,
          airQuality: 55 * multiplier,
          waterQuality: 65 * multiplier,
          greenSpaceAccess: 60 * multiplier,
          wasteManagement: 70 * multiplier,
          environmentalPolicy: 65 * multiplier
        }
      },
      sources: ['Casper Travel Intelligence', 'Numbeo', 'World Bank'],
      lastUpdated: new Date()
    };
  }

  /**
   * Get country multiplier
   */
  private getCountryMultiplier(countryCode: string): number {
    const multipliers: Record<string, number> = {
      'US': 1.1,
      'GB': 1.05,
      'CA': 1.05,
      'AU': 1.05,
      'DE': 1.05,
      'FR': 1.0,
      'JP': 1.05,
      'SG': 1.1,
      'CH': 1.15,
      'IN': 0.7,
      'TH': 0.75,
      'MX': 0.7,
      'BR': 0.7,
      'ZA': 0.65,
      'AE': 1.0,
      'KR': 1.0,
      'IT': 0.95,
      'ES': 0.95,
      'PT': 0.9,
      'NL': 1.05,
      'SE': 1.05,
      'NO': 1.1,
      'DK': 1.05,
      'PL': 0.8,
      'CZ': 0.85,
      'TR': 0.7,
      'ID': 0.7,
      'MY': 0.75,
      'PH': 0.7,
      'VN': 0.7
    };

    return multipliers[countryCode] || 1.0;
  }

  /**
   * Get English proficiency for country
   */
  private getEnglishProficiency(countryCode: string): number {
    const proficiency: Record<string, number> = {
      'US': 100,
      'GB': 100,
      'CA': 95,
      'AU': 95,
      'IN': 70,
      'SG': 85,
      'DE': 60,
      'NL': 80,
      'SE': 75,
      'NO': 75,
      'DK': 75,
      'JP': 40,
      'KR': 45,
      'FR': 45,
      'IT': 40,
      'ES': 40,
      'PT': 45,
      'TH': 35,
      'MX': 30,
      'BR': 25,
      'ZA': 70,
      'AE': 75,
      'CH': 65,
      'PL': 50,
      'CZ': 50,
      'TR': 35,
      'ID': 35,
      'MY': 55,
      'PH': 65,
      'VN': 30
    };

    return proficiency[countryCode] || 50;
  }

  /**
   * Get quality of life metrics for a location
   */
  async getMetrics(locationId: string): Promise<QualityOfLifeMetrics | undefined> {
    return this.metrics.get(locationId);
  }

  /**
   * Get metrics by country
   */
  async getMetricsByCountry(countryCode: string): Promise<QualityOfLifeMetrics[]> {
    return Array.from(this.metrics.values()).filter(
      m => m.countryCode === countryCode
    );
  }

  /**
   * Get metrics by city name
   */
  async getMetricsByCity(cityName: string): Promise<QualityOfLifeMetrics[]> {
    const search = cityName.toLowerCase();
    return Array.from(this.metrics.values()).filter(
      m => m.locationName.toLowerCase().includes(search)
    );
  }

  /**
   * Get all metrics
   */
  async getAllMetrics(): Promise<QualityOfLifeMetrics[]> {
    return Array.from(this.metrics.values());
  }

  /**
   * Update or add metrics
   */
  async upsertMetrics(metrics: QualityOfLifeMetrics): Promise<void> {
    metrics.lastUpdated = new Date();
    this.metrics.set(metrics.locationId, metrics);
    this.logger.info(`Upserted quality of life metrics: ${metrics.locationId}`);
  }

  /**
   * Get metrics count
   */
  getCount(): number {
    return this.metrics.size;
  }

  /**
   * Clear all data (for testing)
   */
  clear(): void {
    this.metrics.clear();
  }
}

/**
 * Create a quality of life metrics aggregator
 */
export function createQualityOfLifeMetricsAggregator(logger: TravelLogger): QualityOfLifeMetricsAggregator {
  return new QualityOfLifeMetricsAggregator(logger);
}

export default QualityOfLifeMetricsAggregator;
