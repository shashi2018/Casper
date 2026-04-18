/**
 * Casper Cross-Domain Recommendation Engine
 *
 * Main entry point for the cross-domain recommendation system.
 * Re-exports all modules for convenient imports.
 *
 * @module @casper/ml/models/cross-domain
 *
 * @example
 * ```typescript
 * import {
 *   CrossDomainService,
 *   createCrossDomainService,
 *   RecommendationModelType,
 *   RecommendationActionType,
 *   DataDomain
 * } from '@casper/ml/models/cross-domain';
 *
 * const service = createCrossDomainService();
 *
 * const recommendations = service.getRecommendations(
 *   'user-123',
 *   dataPoints,
 *   [DataDomain.HEALTH, DataDomain.FINANCIAL, DataDomain.TRAVEL]
 * );
 *
 * const analysis = service.analyzeCrossDomain(
 *   'user-123',
 *   dataPoints
 * );
 * ```
 */

// Types
export {
  RecommendationModelType,
  RecommendationActionType,
  RecommendationUrgency,
  RecommendationImpact,
  CrossDomainCorrelation,
  CorrelationFactor,
  CrossDomainRecommendation,
  ActionStep,
  EvidenceItem,
  RiskItem,
  HolisticInsight,
  MetricChange,
  DomainHealthSummary,
  DomainMetric,
  DomainAlert,
  CrossDomainAnalysis,
  RecommendationRequest,
  RecommendationResponse,
  CrossDomainModelConfig,
  DEFAULT_CROSS_DOMAIN_CONFIG
} from './types';

// Configuration
export {
  buildCrossDomainModelConfig,
  validateCrossDomainModelConfig,
  createDiscoveryPreset as createCrossDomainDiscoveryPreset,
  createActionPreset as createCrossDomainActionPreset,
  createBalancedPreset as createCrossDomainBalancedPreset
} from './config';

// Correlation Analyzer
export {
  CorrelationAnalyzer,
  createCorrelationAnalyzer
} from './correlation-analyzer';

// Insight Generator
export {
  InsightGenerator,
  createInsightGenerator
} from './insight-generator';

// Recommendation Engine
export {
  RecommendationEngine,
  createRecommendationEngine
} from './recommendation-engine';

// Main Service
export {
  CrossDomainService,
  createCrossDomainService
} from './service';
