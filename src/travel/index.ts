/**
 * Casper Travel & Immigration Intelligence System
 * 
 * Main entry point for the travel and immigration intelligence system.
 * Provides automated immigration policy research, visa requirement analysis,
 * cost of living comparisons, quality of life metrics, and personalized country recommendations.
 * 
 * @module @casper/travel
 * 
 * @example
 * ```typescript
 * import { 
 *   PolicyResearchService,
 *   VisaRequirementsDatabase,
 *   CostComparisonService,
 *   QualityOfLifeMetricsAggregator,
 *   RecommendationEngine
 * } from '@casper/travel';
 * 
 * // Initialize services
 * const policyService = createPolicyResearchService({ ... });
 * const visaDB = createVisaRequirementsDatabase(logger);
 * const costService = createCostComparisonService(config, logger);
 * const qolAggregator = createQualityOfLifeMetricsAggregator(logger);
 * const recommender = createRecommendationEngine(logger);
 * ```
 */

// Types
export * from './types';

// Configuration
export {
  buildTravelConfig,
  validateTravelConfig,
  FIRESTORE_PATHS,
  BIGTABLE_CONFIG,
  DEFAULT_QL_PRIORITIES,
  DEFAULT_LIFESTYLE_PRIORITIES,
  SUPPORTED_CURRENCIES,
  config
} from './config';

// Immigration Policies
export {
  ImmigrationPolicyAPIClient,
  createImmigrationPolicyAPIClient,
  PolicyRepository,
  createPolicyRepository,
  PolicyResearchService,
  createPolicyResearchService,
  PolicyChangeDetectionResult,
  PolicyResearchServiceConfig,
  PolicyNotificationCallback
} from './immigration/policies';

// Visa Requirements
export {
  VisaRequirementsDatabase,
  createVisaRequirementsDatabase,
  VisaApplicationGuideGenerator,
  createVisaApplicationGuideGenerator,
  VisaProcessingTracker,
  createVisaProcessingTracker,
  VisaApplicationGuide,
  ApplicationStep,
  ProcessingStatusUpdate,
  ProcessingTimeStats
} from './visa';

// Cost of Living
export {
  CostOfLivingAPIClient,
  createCostOfLivingAPIClient,
  CostComparisonService,
  createCostComparisonService
} from './cost-of-living';

// Quality of Life
export {
  QualityOfLifeMetricsAggregator,
  createQualityOfLifeMetricsAggregator,
  PersonalizedQoLScoring,
  createPersonalizedQoLScoring
} from './quality-of-life';

// Recommendations
export {
  RecommendationEngine,
  createRecommendationEngine
} from './recommendations';

// Utilities
export { RateLimiter, createRateLimiter } from './utils/rate-limiter';
