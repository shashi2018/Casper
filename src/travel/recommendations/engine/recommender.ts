/**
 * Casper Travel & Immigration Intelligence System - Recommendation Engine
 * 
 * Generates personalized country recommendations based on user preferences.
 * 
 * @module @casper/travel/recommendations/engine
 */

import {
  UserCountryPreferences,
  CountryRecommendation,
  RecommendationCategoryScores,
  VisaSummary,
  CostSummary,
  QoLSummary,
  RecommendedCity,
  VisaRequirement,
  QualityOfLifeMetrics,
  CostOfLivingData,
  TravelLogger
} from '../../types';

/**
 * Recommendation Engine
 */
export class RecommendationEngine {
  private logger: TravelLogger;

  constructor(logger: TravelLogger) {
    this.logger = logger;
  }

  /**
   * Generate country recommendations
   */
  async generateRecommendations(
    preferences: UserCountryPreferences,
    visaRequirements: VisaRequirement[],
    qualityOfLifeMetrics: QualityOfLifeMetrics[],
    costOfLivingData: CostOfLivingData[]
  ): Promise<CountryRecommendation[]> {
    this.logger.info(`Generating recommendations for user ${preferences.userId}`);

    const recommendations: CountryRecommendation[] = [];

    // Filter out excluded countries
    const candidateCountries = preferences.targetCountries || this.getAllCountries(qualityOfLifeMetrics);
    const filteredCountries = candidateCountries.filter(
      (c: string) => !preferences.excludedCountries?.includes(c)
    );

    for (const countryCode of filteredCountries) {
      const visaReq = visaRequirements.find(r => r.destinationCountry === countryCode && r.sourceCountry === preferences.currentCountry);
      const qol = qualityOfLifeMetrics.find(m => m.countryCode === countryCode);
      const col = costOfLivingData.find(d => d.countryCode === countryCode);

      const recommendation = this.createRecommendation(
        countryCode,
        qol,
        visaReq,
        col,
        preferences
      );

      recommendations.push(recommendation);
    }

    // Sort by match score descending
    recommendations.sort((a, b) => b.matchScore - a.matchScore);

    this.logger.info(`Generated ${recommendations.length} recommendations`);

    return recommendations;
  }

  /**
   * Create a single country recommendation
   */
  private createRecommendation(
    countryCode: string,
    qol: QualityOfLifeMetrics | undefined,
    visaReq: VisaRequirement | undefined,
    col: CostOfLivingData | undefined,
    preferences: UserCountryPreferences
  ): CountryRecommendation {
    const resolvedQol = qol ?? this.defaultQoL(countryCode);
    const categoryScores = this.calculateCategoryScores(countryCode, resolvedQol, visaReq, col, preferences);
    const matchScore = this.calculateMatchScore(categoryScores, preferences);

    return {
      id: `rec-${preferences.userId}-${countryCode}-${Date.now()}`,
      userId: preferences.userId,
      countryCode,
      countryName: this.getCountryName(countryCode),
      matchScore: Math.round(matchScore * 100) / 100,
      categoryScores,
      pros: this.generatePros(countryCode, resolvedQol, visaReq, col, preferences),
      cons: this.generateCons(countryCode, resolvedQol, visaReq, col, preferences),
      considerations: this.generateConsiderations(countryCode, resolvedQol, visaReq, preferences),
      visaSummary: this.createVisaSummary(visaReq),
      costSummary: this.createCostSummary(col),
      qolSummary: this.createQoLSummary(resolvedQol),
      recommendedCities: this.getRecommendedCities(countryCode, resolvedQol),
      generatedAt: new Date()
    };
  }

  /**
   * Calculate category scores
   */
  private calculateCategoryScores(
    countryCode: string,
    qol: QualityOfLifeMetrics,
    visaReq: VisaRequirement | undefined,
    col: CostOfLivingData | undefined,
    preferences: UserCountryPreferences
  ): RecommendationCategoryScores {
    return {
      visaAccessibility: this.calculateVisaScore(visaReq, preferences),
      costOfLiving: col ? Math.max(0, 100 - col.costIndex) : 50,
      qualityOfLife: qol.overallIndex,
      careerOpportunities: qol.economyIndex,
      lifestyleCompatibility: this.calculateLifestyleScore(qol, preferences),
      safety: qol.safetyIndex,
      healthcare: qol.healthcareIndex,
      climateCompatibility: this.calculateClimateScore(qol, preferences)
    };
  }

  /**
   * Calculate visa accessibility score
   */
  private calculateVisaScore(visaReq: VisaRequirement | undefined, preferences: UserCountryPreferences): number {
    if (!visaReq) return 50;

    if (!visaReq.visaRequired) {
      return 100;
    }

    if (visaReq.visaOnArrival || visaReq.eVisaAvailable) {
      return 80;
    }

    if (preferences.visaRequirements.willingToApplyVisa) {
      return 60;
    }

    return 30;
  }

  /**
   * Calculate lifestyle compatibility score
   */
  private calculateLifestyleScore(qol: QualityOfLifeMetrics, preferences: UserCountryPreferences): number {
    const priorities = preferences.lifestylePriorities;
    
    const workLifeBalanceScore = qol.workLifeBalanceIndex;
    const socialScore = qol.englishProficiencyIndex;
    const natureScore = qol.environmentIndex;
    const urbanScore = qol.economyIndex;

    return (
      workLifeBalanceScore * (priorities.workLifeBalance / 10) * 0.3 +
      socialScore * (priorities.socialActivities / 10) * 0.2 +
      natureScore * (priorities.natureAccess / 10) * 0.2 +
      urbanScore * (priorities.urbanLiving / 10) * 0.3
    );
  }

  /**
   * Calculate climate compatibility score
   */
  private calculateClimateScore(qol: QualityOfLifeMetrics, preferences: UserCountryPreferences): number {
    // Simplified - in production would match actual climate data
    return qol.climateIndex;
  }

  /**
   * Calculate overall match score
   */
  private calculateMatchScore(
    categoryScores: RecommendationCategoryScores,
    preferences: UserCountryPreferences
  ): number {
    const weights = {
      visaAccessibility: preferences.visaRequirements.visaFreeRequired ? 0.25 : 0.1,
      costOfLiving: preferences.budgetRange ? 0.2 : 0.1,
      qualityOfLife: 0.15,
      careerOpportunities: preferences.lifestylePriorities.careerGrowth / 50,
      lifestyleCompatibility: 0.15,
      safety: preferences.safetyImportance / 10 * 0.15,
      healthcare: preferences.healthcareImportance / 10 * 0.15,
      climateCompatibility: 0.05
    };

    let totalScore = 0;
    let totalWeight = 0;

    for (const [key, weight] of Object.entries(weights)) {
      const score = categoryScores[key as keyof RecommendationCategoryScores];
      totalScore += score * weight;
      totalWeight += weight;
    }

    return totalWeight > 0 ? totalScore / totalWeight : 0;
  }

  /**
   * Generate pros list
   */
  private generatePros(
    countryCode: string,
    qol: QualityOfLifeMetrics,
    visaReq: VisaRequirement | undefined,
    col: CostOfLivingData | undefined,
    preferences: UserCountryPreferences
  ): string[] {
    const pros: string[] = [];

    if (visaReq && !visaReq.visaRequired) {
      pros.push('Visa-free entry available');
    }

    if (qol.safetyIndex > 70) {
      pros.push('High safety standards');
    }

    if (qol.healthcareIndex > 70) {
      pros.push('Excellent healthcare system');
    }

    if (col && col.costIndex < 50) {
      pros.push('Affordable cost of living');
    }

    if (qol.englishProficiencyIndex > 60) {
      pros.push('High English proficiency');
    }

    if (qol.climateIndex > 70) {
      pros.push('Pleasant climate');
    }

    return pros;
  }

  /**
   * Generate cons list
   */
  private generateCons(
    countryCode: string,
    qol: QualityOfLifeMetrics,
    visaReq: VisaRequirement | undefined,
    col: CostOfLivingData | undefined,
    preferences: UserCountryPreferences
  ): string[] {
    const cons: string[] = [];

    if (visaReq && visaReq.visaRequired) {
      cons.push('Visa required for entry');
    }

    if (qol.safetyIndex < 50) {
      cons.push('Lower safety standards');
    }

    if (col && col.costIndex > 80) {
      cons.push('High cost of living');
    }

    if (qol.pollutionIndex > 60) {
      cons.push('Higher pollution levels');
    }

    if (qol.englishProficiencyIndex < 40) {
      cons.push('Lower English proficiency');
    }

    return cons;
  }

  /**
   * Generate considerations
   */
  private generateConsiderations(
    countryCode: string,
    qol: QualityOfLifeMetrics,
    visaReq: VisaRequirement | undefined,
    preferences: UserCountryPreferences
  ): string[] {
    const considerations: string[] = [];

    if (visaReq?.visaRequired) {
      considerations.push('Research visa application requirements early');
    }

    if (preferences.remoteWork) {
      considerations.push('Check digital nomad visa availability');
    }

    if (preferences.familyStatus?.hasChildren) {
      considerations.push('Research international schools and education options');
    }

    considerations.push('Consider visiting before making final decision');
    considerations.push('Research local healthcare insurance requirements');

    return considerations;
  }

  /**
   * Create visa summary
   */
  private createVisaSummary(visaReq: VisaRequirement | undefined): VisaSummary {
    if (!visaReq) {
      return {
        visaRequired: true,
        visaOnArrival: false,
        eVisaAvailable: false
      };
    }

    return {
      visaRequired: visaReq.visaRequired,
      visaFreeDays: visaReq.visaFreeDays,
      visaOnArrival: visaReq.visaOnArrival,
      eVisaAvailable: visaReq.eVisaAvailable,
      recommendedVisaType: visaReq.availableVisaTypes[0],
      processingTimeEstimate: visaReq.processingTime.averageDays > 0 
        ? `${visaReq.processingTime.averageDays} days` 
        : 'N/A'
    };
  }

  /**
   * Create cost summary
   */
  private createCostSummary(col: CostOfLivingData | undefined): CostSummary {
    if (!col) {
      return {
        costIndex: 50,
        monthlyBudgetSingle: 2000,
        monthlyBudgetFamily: 5000,
        currency: 'USD',
        comparedToCurrent: 0
      };
    }

    return {
      costIndex: col.costIndex,
      monthlyBudgetSingle: col.costIndex * 30,
      monthlyBudgetFamily: col.costIndex * 80,
      currency: col.currencyCode,
      comparedToCurrent: 0
    };
  }

  /**
   * Create QoL summary
   */
  private createQoLSummary(qol: QualityOfLifeMetrics): QoLSummary {
    return {
      overallIndex: qol.overallIndex,
      safetyIndex: qol.safetyIndex,
      healthcareIndex: qol.healthcareIndex,
      climateIndex: qol.climateIndex,
      pollutionIndex: qol.pollutionIndex
    };
  }

  /**
   * Get recommended cities
   */
  private getRecommendedCities(countryCode: string, qol: QualityOfLifeMetrics): RecommendedCity[] {
    return [{
      cityId: qol.locationId,
      cityName: qol.locationName,
      matchScore: qol.overallIndex,
      highlights: ['Major city', 'Good infrastructure'],
      costIndex: 50,
      qolIndex: qol.overallIndex
    }];
  }

  /**
   * Get country name
   */
  private getCountryName(countryCode: string): string {
    const names: Record<string, string> = {
      'US': 'United States',
      'GB': 'United Kingdom',
      'CA': 'Canada',
      'AU': 'Australia',
      'DE': 'Germany',
      'FR': 'France',
      'JP': 'Japan',
      'SG': 'Singapore',
      'CH': 'Switzerland',
      'IN': 'India',
      'TH': 'Thailand',
      'MX': 'Mexico',
      'BR': 'Brazil',
      'ZA': 'South Africa',
      'AE': 'UAE',
      'KR': 'South Korea',
      'IT': 'Italy',
      'ES': 'Spain',
      'PT': 'Portugal',
      'NL': 'Netherlands',
      'SE': 'Sweden',
      'NO': 'Norway',
      'PL': 'Poland',
      'CZ': 'Czech Republic',
      'TR': 'Turkey'
    };

    return names[countryCode] || countryCode;
  }

  /**
   * Get all countries from metrics
   */
  private getAllCountries(metrics: QualityOfLifeMetrics[]): string[] {
    return [...new Set(metrics.map(m => m.countryCode))];
  }

  private defaultQoL(countryCode: string): QualityOfLifeMetrics {
    const base = 50;
    return {
      locationId: countryCode.toLowerCase(),
      locationName: countryCode,
      countryCode,
      overallIndex: base,
      healthcareIndex: base,
      safetyIndex: base,
      pollutionIndex: base,
      climateIndex: base,
      trafficIndex: base,
      propertyPriceToIncomeRatio: 10,
      healthCareIndex: base,
      educationIndex: base,
      environmentIndex: base,
      economyIndex: base,
      freedomIndex: base,
      happinessIndex: base,
      workLifeBalanceIndex: base,
      internetQualityIndex: base,
      englishProficiencyIndex: base,
      details: {} as any
    };
  }
}

/**
 * Create a recommendation engine
 */
export function createRecommendationEngine(logger: TravelLogger): RecommendationEngine {
  return new RecommendationEngine(logger);
}

export default RecommendationEngine;
