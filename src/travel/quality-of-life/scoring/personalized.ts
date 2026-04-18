/**
 * Casper Travel & Immigration Intelligence System - Personalized QoL Scoring
 * 
 * Calculates personalized quality of life scores based on user priorities.
 * 
 * @module @casper/travel/quality-of-life/scoring/personalized
 */

import {
  QualityOfLifeMetrics,
  PersonalizedQoLScore,
  UserQLPriorities,
  TravelLogger
} from '../../types';
import { DEFAULT_QL_PRIORITIES } from '../../config';

/**
 * Personalized QoL Scoring Service
 */
export class PersonalizedQoLScoring {
  private logger: TravelLogger;

  constructor(logger: TravelLogger) {
    this.logger = logger;
  }

  /**
   * Calculate personalized QoL score
   */
  async calculateScore(
    metrics: QualityOfLifeMetrics,
    userPriorities: Partial<UserQLPriorities> = {}
  ): Promise<PersonalizedQoLScore> {
    this.logger.info(`Calculating personalized QoL score for ${metrics.locationId}`);

    // Merge user priorities with defaults
    const priorities = this.mergePriorities(userPriorities);

    // Calculate category scores (0-100)
    const categoryScores = this.calculateCategoryScores(metrics, priorities);

    // Calculate overall weighted score
    const overallScore = this.calculateWeightedScore(categoryScores, priorities);

    return {
      locationId: metrics.locationId,
      userId: '', // Will be set by caller
      overallScore: Math.round(overallScore * 100) / 100,
      categoryScores,
      userPriorities: priorities,
      calculatedAt: new Date()
    };
  }

  /**
   * Calculate category scores
   */
  private calculateCategoryScores(
    metrics: QualityOfLifeMetrics,
    priorities: UserQLPriorities
  ): Record<string, number> {
    const scores: Record<string, number> = {};

    // Healthcare score
    scores.healthcare = this.normalizeScore(metrics.healthcareIndex);

    // Safety score
    scores.safety = this.normalizeScore(metrics.safetyIndex);

    // Cost of living score (inverse - lower cost is better)
    scores.costOfLiving = this.calculateCostScore(metrics);

    // Climate score
    scores.climate = this.normalizeScore(metrics.climateIndex);

    // Education score
    scores.education = this.normalizeScore(metrics.educationIndex);

    // Environment score
    scores.environment = this.normalizeScore(metrics.environmentIndex);

    // Career opportunities (based on economy index)
    scores.careerOpportunities = this.normalizeScore(metrics.economyIndex);

    // Social life (based on work-life balance and English proficiency)
    scores.socialLife = this.normalizeScore(
      (metrics.workLifeBalanceIndex + metrics.englishProficiencyIndex / 10) / 2
    );

    // English proficiency
    scores.englishProficiency = this.normalizeScore(metrics.englishProficiencyIndex);

    // Internet quality
    scores.internetQuality = this.normalizeScore(metrics.internetQualityIndex);

    return scores;
  }

  /**
   * Calculate cost of living score
   */
  private calculateCostScore(metrics: QualityOfLifeMetrics): number {
    // Lower property price to income ratio is better
    const housingAffordability = Math.max(0, 100 - (metrics.propertyPriceToIncomeRatio * 5));
    
    // Lower pollution is better (already inverted in the index)
    const environmentCost = this.normalizeScore(100 - metrics.pollutionIndex);
    
    // Lower traffic is better
    const trafficCost = this.normalizeScore(100 - metrics.trafficIndex);

    return (housingAffordability + environmentCost + trafficCost) / 3;
  }

  /**
   * Calculate weighted score
   */
  private calculateWeightedScore(
    categoryScores: Record<string, number>,
    priorities: UserQLPriorities
  ): number {
    let totalScore = 0;
    let totalWeight = 0;

    const categoryMapping: Record<string, keyof UserQLPriorities> = {
      healthcare: 'healthcare',
      safety: 'safety',
      costOfLiving: 'costOfLiving',
      climate: 'climate',
      education: 'education',
      environment: 'environment',
      careerOpportunities: 'careerOpportunities',
      socialLife: 'socialLife',
      englishProficiency: 'englishProficiency',
      internetQuality: 'internetQuality'
    };

    for (const [category, score] of Object.entries(categoryScores)) {
      const priorityKey = categoryMapping[category];
      if (priorityKey) {
        const weight = priorities[priorityKey];
        totalScore += score * weight;
        totalWeight += weight;
      }
    }

    return totalWeight > 0 ? totalScore / totalWeight : 0;
  }

  /**
   * Normalize score to 0-100 range
   */
  private normalizeScore(score: number): number {
    return Math.max(0, Math.min(100, score));
  }

  /**
   * Merge user priorities with defaults
   */
  private mergePriorities(userPriorities: Partial<UserQLPriorities>): UserQLPriorities {
    return {
      healthcare: userPriorities.healthcare ?? DEFAULT_QL_PRIORITIES.healthcare,
      safety: userPriorities.safety ?? DEFAULT_QL_PRIORITIES.safety,
      costOfLiving: userPriorities.costOfLiving ?? DEFAULT_QL_PRIORITIES.costOfLiving,
      climate: userPriorities.climate ?? DEFAULT_QL_PRIORITIES.climate,
      education: userPriorities.education ?? DEFAULT_QL_PRIORITIES.education,
      environment: userPriorities.environment ?? DEFAULT_QL_PRIORITIES.environment,
      careerOpportunities: userPriorities.careerOpportunities ?? DEFAULT_QL_PRIORITIES.careerOpportunities,
      socialLife: userPriorities.socialLife ?? DEFAULT_QL_PRIORITIES.socialLife,
      englishProficiency: userPriorities.englishProficiency ?? DEFAULT_QL_PRIORITIES.englishProficiency,
      internetQuality: userPriorities.internetQuality ?? DEFAULT_QL_PRIORITIES.internetQuality
    };
  }

  /**
   * Compare multiple locations with user priorities
   */
  async compareLocations(
    metricsList: QualityOfLifeMetrics[],
    userPriorities: Partial<UserQLPriorities> = {}
  ): Promise<PersonalizedQoLScore[]> {
    const scores: PersonalizedQoLScore[] = [];

    for (const metrics of metricsList) {
      const score = await this.calculateScore(metrics, userPriorities);
      scores.push(score);
    }

    // Sort by overall score descending
    return scores.sort((a, b) => b.overallScore - a.overallScore);
  }
}

/**
 * Create a personalized QoL scoring service
 */
export function createPersonalizedQoLScoring(logger: TravelLogger): PersonalizedQoLScoring {
  return new PersonalizedQoLScoring(logger);
}

export default PersonalizedQoLScoring;
