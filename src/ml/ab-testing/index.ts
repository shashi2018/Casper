/**
 * Casper Vertex AI ML Infrastructure - A/B Testing Framework
 * 
 * Implementation of A/B testing framework for model experiments
 * with traffic splitting, statistical significance testing, and
 * automated winner selection.
 * 
 * @module @casper/ml/ab-testing
 */

import {
  ModelType,
  ABTestConfig,
  ABTestResult,
  ExperimentStatus,
  SignificanceTestType,
  MetricType,
  TrafficSplitConfig,
  TrafficAllocation,
  VariantResult,
  StatisticalTestResult,
  ConfidenceInterval,
  AutoStopConfig,
  VertexAIConfig,
  ModelVersion,
  PredictionRequest,
  PredictionResponse
} from '../types';
import { DEFAULT_AB_TEST_CONFIG } from '../config';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

/**
 * Logger interface for A/B testing operations
 */
export interface ABTestLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * A/B testing experiment manager interface
 */
export interface ABTestManager {
  /** Initialize the manager */
  initialize(): Promise<void>;
  
  /** Create a new A/B test experiment */
  createExperiment(config: ABTestConfig): Promise<ABTestExperiment>;
  
  /** Get experiment by ID */
  getExperiment(experimentId: string): Promise<ABTestExperiment | null>;
  
  /** List all experiments */
  listExperiments(
    modelType?: ModelType,
    status?: ExperimentStatus,
    limit?: number
  ): Promise<ABTestExperiment[]>;
  
  /** Start an experiment */
  startExperiment(experimentId: string): Promise<void>;
  
  /** Stop an experiment */
  stopExperiment(experimentId: string): Promise<void>;
  
  /** Analyze experiment results */
  analyzeResults(experimentId: string): Promise<ABTestResult>;
  
  /** Select winner and deploy */
  selectWinner(experimentId: string): Promise<string | null>;
  
  /** Get current traffic allocation */
  getTrafficAllocation(experimentId: string): Promise<Record<string, number>>;
  
  /** Update traffic allocation */
  updateTrafficAllocation(
    experimentId: string,
    allocation: Record<string, number>
  ): Promise<void>;
  
  /** Record a prediction observation */
  recordObservation(
    experimentId: string,
    variant: string,
    metrics: Record<string, number>
  ): Promise<void>;
  
  /** Close the manager */
  close(): Promise<void>;
}

/**
 * A/B testing experiment
 */
export interface ABTestExperiment {
  /** Experiment configuration */
  config: ABTestConfig;
  /** Current status */
  status: ExperimentStatus;
  /** Variant model versions */
  variants: Map<string, ModelVersion>;
  /** Observations per variant */
  observations: Map<string, Observation[]>;
  /** Current results */
  results?: ABTestResult;
  /** Start time */
  startTime?: Date;
  /** End time */
  endTime?: Date;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Single observation for a variant
 */
export interface Observation {
  /** Observation timestamp */
  timestamp: Date;
  /** Metric values */
  metrics: Record<string, number>;
  /** Request ID */
  requestId: string;
}

/**
 * Statistical test implementation
 */
export interface StatisticalTest {
  /** Run the test and return results */
  run(
    controlValues: number[],
    treatmentValues: number[]
  ): StatisticalTestResult;
}

/**
 * Create default logger
 */
function createDefaultLogger(): ABTestLogger {
  return {
    info: (message: string, metadata?: Record<string, unknown>) => {
      _logger.info(`[ABTest INFO] ${message}`, metadata || '');
    },
    warn: (message: string, metadata?: Record<string, unknown>) => {
      _logger.warn(`[ABTest WARN] ${message}`, metadata || '');
    },
    error: (message: string, metadata?: Record<string, unknown>) => {
      _logger.error(`[ABTest ERROR] ${message}`, metadata || '');
    },
    debug: (message: string, metadata?: Record<string, unknown>) => {
      _logger.debug(`[ABTest DEBUG] ${message}`, metadata || '');
    }
  };
}

/**
 * Create A/B test manager
 */
export function createABTestManager(
  config: VertexAIConfig,
  logger?: ABTestLogger
): ABTestManager {
  const log = logger || createDefaultLogger();
  const experiments = new Map<string, ABTestExperiment>();
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing A/B Test Manager', {
        projectId: config.projectId,
        region: config.region
      });
      initialized = true;
    },

    async createExperiment(abConfig: ABTestConfig): Promise<ABTestExperiment> {
      if (!initialized) {
        throw new Error('A/B Test Manager not initialized');
      }

      const experimentId = abConfig.id || `ab-test-${Date.now()}`;

      if (experiments.has(experimentId)) {
        throw new Error(`Experiment ${experimentId} already exists`);
      }

      log.info('Creating A/B test experiment', {
        experimentId,
        displayName: abConfig.displayName,
        modelType: abConfig.modelType
      });

      const experiment: ABTestExperiment = {
        config: {
          ...DEFAULT_AB_TEST_CONFIG,
          ...abConfig,
          id: experimentId
        } as ABTestConfig,
        status: ExperimentStatus.SETTING_UP,
        variants: new Map(),
        observations: new Map(),
        createdAt: new Date(),
        updatedAt: new Date()
      };

      // Initialize variant tracking
      for (const allocation of abConfig.trafficSplit.allocations) {
        experiment.observations.set(allocation.variant, []);
      }

      experiments.set(experimentId, experiment);

      return experiment;
    },

    async getExperiment(experimentId: string): Promise<ABTestExperiment | null> {
      if (!initialized) {
        throw new Error('A/B Test Manager not initialized');
      }
      return experiments.get(experimentId) || null;
    },

    async listExperiments(
      modelType?: ModelType,
      status?: ExperimentStatus,
      limit: number = 50
    ): Promise<ABTestExperiment[]> {
      if (!initialized) {
        throw new Error('A/B Test Manager not initialized');
      }

      let allExperiments = Array.from(experiments.values());

      if (modelType) {
        allExperiments = allExperiments.filter(e => e.config.modelType === modelType);
      }

      if (status) {
        allExperiments = allExperiments.filter(e => e.status === status);
      }

      return allExperiments.slice(0, limit);
    },

    async startExperiment(experimentId: string): Promise<void> {
      if (!initialized) {
        throw new Error('A/B Test Manager not initialized');
      }

      const experiment = experiments.get(experimentId);
      if (!experiment) {
        throw new Error(`Experiment ${experimentId} not found`);
      }

      if (experiment.status !== ExperimentStatus.SETTING_UP) {
        throw new Error(`Experiment ${experimentId} cannot be started from status ${experiment.status}`);
      }

      experiment.status = ExperimentStatus.RUNNING;
      experiment.startTime = new Date();
      experiment.updatedAt = new Date();

      log.info('Started A/B test experiment', {
        experimentId,
        startTime: experiment.startTime
      });
    },

    async stopExperiment(experimentId: string): Promise<void> {
      if (!initialized) {
        throw new Error('A/B Test Manager not initialized');
      }

      const experiment = experiments.get(experimentId);
      if (!experiment) {
        throw new Error(`Experiment ${experimentId} not found`);
      }

      if (experiment.status !== ExperimentStatus.RUNNING) {
        throw new Error(`Experiment ${experimentId} is not running`);
      }

      experiment.status = ExperimentStatus.STOPPED;
      experiment.endTime = new Date();
      experiment.updatedAt = new Date();

      log.info('Stopped A/B test experiment', {
        experimentId,
        endTime: experiment.endTime
      });
    },

    async analyzeResults(experimentId: string): Promise<ABTestResult> {
      if (!initialized) {
        throw new Error('A/B Test Manager not initialized');
      }

      const experiment = experiments.get(experimentId);
      if (!experiment) {
        throw new Error(`Experiment ${experimentId} not found`);
      }

      log.info('Analyzing experiment results', { experimentId });

      const variantResults = computeVariantResults(experiment);
      const statisticalResults = computeStatisticalTests(experiment);

      // Determine if results are significant
      const primaryTest = statisticalResults.find(
        r => r.testName === `${experiment.config.primaryMetric}-test`
      );

      const isSignificant = primaryTest?.rejectNullHypothesis || false;
      const pValue = primaryTest?.pValue;

      // Determine winner if significant
      let winnerVariant: string | undefined;
      let winnerConfidence: number | undefined;

      if (isSignificant && statisticalResults.length > 0) {
        const sortedVariants = variantResults.sort(
          (a, b) => (b.metrics[experiment.config.primaryMetric] || 0) - 
                    (a.metrics[experiment.config.primaryMetric] || 0)
        );
        winnerVariant = sortedVariants[0]?.variant;
        winnerConfidence = 1 - (pValue || 1);
      }

      const result: ABTestResult = {
        experimentId,
        status: experiment.status,
        variantResults,
        statisticalResults,
        winnerVariant,
        winnerConfidence,
        isSignificant,
        pValue,
        analyzedAt: new Date()
      };

      result.recommendations = generateRecommendations(result, experiment);

      experiment.results = result;

      // Check auto-stop conditions
      if (experiment.config.autoStop?.enabled && isSignificant) {
        const minDuration = experiment.config.autoStop.minDurationSeconds * 1000;
        const elapsed = Date.now() - (experiment.startTime?.getTime() || 0);
        
        if (elapsed >= minDuration) {
          log.info('Auto-stop conditions met', { experimentId });
        }
      }

      return result;
    },

    async selectWinner(experimentId: string): Promise<string | null> {
      if (!initialized) {
        throw new Error('A/B Test Manager not initialized');
      }

      const experiment = experiments.get(experimentId);
      if (!experiment) {
        throw new Error(`Experiment ${experimentId} not found`);
      }

      if (!experiment.results?.winnerVariant) {
        log.warn('No winner determined yet', { experimentId });
        return null;
      }

      experiment.status = ExperimentStatus.WINNER_SELECTED;
      experiment.updatedAt = new Date();

      log.info('Selected winner', {
        experimentId,
        winner: experiment.results.winnerVariant
      });

      return experiment.results.winnerVariant;
    },

    async getTrafficAllocation(experimentId: string): Promise<Record<string, number>> {
      if (!initialized) {
        throw new Error('A/B Test Manager not initialized');
      }

      const experiment = experiments.get(experimentId);
      if (!experiment) {
        throw new Error(`Experiment ${experimentId} not found`);
      }

      const allocation: Record<string, number> = {};
      for (const variant of experiment.config.trafficSplit.allocations) {
        allocation[variant.variant] = variant.trafficPercentage;
      }
      return allocation;
    },

    async updateTrafficAllocation(
      experimentId: string,
      allocation: Record<string, number>
    ): Promise<void> {
      if (!initialized) {
        throw new Error('A/B Test Manager not initialized');
      }

      const experiment = experiments.get(experimentId);
      if (!experiment) {
        throw new Error(`Experiment ${experimentId} not found`);
      }

      // Validate allocation sums to 100
      const total = Object.values(allocation).reduce((sum, val) => sum + val, 0);
      if (Math.abs(total - 100) > 0.01) {
        throw new Error(`Traffic allocation must sum to 100, got ${total}`);
      }

      // Update allocations
      for (const variant of experiment.config.trafficSplit.allocations) {
        variant.trafficPercentage = allocation[variant.variant] || 0;
      }

      experiment.updatedAt = new Date();
      log.info('Updated traffic allocation', { experimentId, allocation });
    },

    async recordObservation(
      experimentId: string,
      variant: string,
      metrics: Record<string, number>
    ): Promise<void> {
      if (!initialized) {
        throw new Error('A/B Test Manager not initialized');
      }

      const experiment = experiments.get(experimentId);
      if (!experiment) {
        throw new Error(`Experiment ${experimentId} not found`);
      }

      const observations = experiment.observations.get(variant) || [];
      observations.push({
        timestamp: new Date(),
        metrics,
        requestId: `obs-${Date.now()}-${Math.random().toString(36).substring(7)}`
      });
      experiment.observations.set(variant, observations);
    },

    async close(): Promise<void> {
      log.info('Closing A/B Test Manager');
      initialized = false;
    }
  };
}

/**
 * Compute variant results from observations
 */
function computeVariantResults(experiment: ABTestExperiment): VariantResult[] {
  const results: VariantResult[] = [];

  for (const [variant, observations] of experiment.observations.entries()) {
    if (observations.length === 0) {
      continue;
    }

    const metrics: Record<string, number> = {};
    const metricValues: Record<string, number[]> = {};

    // Aggregate metrics
    for (const obs of observations) {
      for (const [key, value] of Object.entries(obs.metrics)) {
        if (!metricValues[key]) {
          metricValues[key] = [];
        }
        metricValues[key].push(value);
      }
    }

    // Compute averages
    for (const [key, values] of Object.entries(metricValues)) {
      metrics[key] = values.reduce((sum, v) => sum + v, 0) / values.length;
    }

    // Compute confidence intervals for primary metric
    const primaryValues = metricValues[experiment.config.primaryMetric] || [];
    const confidenceIntervals: Record<string, ConfidenceInterval> = {};
    
    if (primaryValues.length > 1) {
      confidenceIntervals[experiment.config.primaryMetric] = computeConfidenceInterval(
        primaryValues,
        0.95
      );
    }

    results.push({
      variant,
      modelVersion: experiment.variants.get(variant)?.version || 'unknown',
      predictionCount: observations.length,
      metrics,
      confidenceIntervals,
      startTime: experiment.startTime || new Date(),
      endTime: experiment.endTime
    });
  }

  return results;
}

/**
 * Compute statistical tests
 */
function computeStatisticalTests(experiment: ABTestExperiment): StatisticalTestResult[] {
  const results: StatisticalTestResult[] = [];
  const variants = Array.from(experiment.observations.entries());

  if (variants.length < 2) {
    return results;
  }

  const controlVariant = variants.find(v => 
    experiment.config.trafficSplit.allocations.find(a => a.variant === v[0])?.isControl
  ) || variants[0];

  for (const [variantName, observations] of variants) {
    if (variantName === controlVariant[0]) {
      continue;
    }

    const controlValues = controlVariant[1].map(o => o.metrics[experiment.config.primaryMetric] || 0);
    const treatmentValues = observations.map(o => o.metrics[experiment.config.primaryMetric] || 0);

    if (controlValues.length < 2 || treatmentValues.length < 2) {
      continue;
    }

    // Run appropriate statistical test
    const test = createStatisticalTest(experiment.config.significanceTestType);
    const testResult = test.run(controlValues, treatmentValues);

    results.push({
      ...testResult,
      testName: `${experiment.config.primaryMetric}-${variantName}-vs-${controlVariant[0]}`
    });
  }

  return results;
}

/**
 * Create statistical test implementation
 */
function createStatisticalTest(type: SignificanceTestType): StatisticalTest {
  switch (type) {
    case SignificanceTestType.T_TEST:
      return new TTest();
    case SignificanceTestType.CHI_SQUARED:
      return new ChiSquaredTest();
    case SignificanceTestType.MANN_WHITNEY:
      return new MannWhitneyTest();
    case SignificanceTestType.BAYESIAN:
      return new BayesianTest();
    default:
      return new TTest();
  }
}

/**
 * Two-sample t-test implementation (simplified)
 */
class TTest implements StatisticalTest {
  run(controlValues: number[], treatmentValues: number[]): StatisticalTestResult {
    const controlMean = mean(controlValues);
    const treatmentMean = mean(treatmentValues);
    const controlVar = variance(controlValues);
    const treatmentVar = variance(treatmentValues);

    const n1 = controlValues.length;
    const n2 = treatmentValues.length;

    // Pooled standard error
    const se = Math.sqrt(controlVar / n1 + treatmentVar / n2);
    
    // t-statistic
    const tStat = se > 0 ? (treatmentMean - controlMean) / se : 0;
    
    // Degrees of freedom (Welch-Satterthwaite)
    const num = Math.pow(controlVar / n1 + treatmentVar / n2, 2);
    const denom = Math.pow(controlVar / n1, 2) / (n1 - 1) + Math.pow(treatmentVar / n2, 2) / (n2 - 1);
    const df = denom > 0 ? num / denom : n1 + n2 - 2;

    // Approximate p-value using t-distribution
    const pValue = approximatePValue(tStat, df);

    // Effect size (Cohen's d)
    const pooledStd = Math.sqrt(((n1 - 1) * controlVar + (n2 - 1) * treatmentVar) / (n1 + n2 - 2));
    const effectSize = pooledStd > 0 ? (treatmentMean - controlMean) / pooledStd : 0;

    return {
      testName: 't-test',
      testType: SignificanceTestType.T_TEST,
      pValue,
      statistic: tStat,
      degreesOfFreedom: df,
      effectSize,
      rejectNullHypothesis: pValue < 0.05
    };
  }
}

/**
 * Chi-squared test implementation (simplified)
 */
class ChiSquaredTest implements StatisticalTest {
  run(controlValues: number[], treatmentValues: number[]): StatisticalTestResult {
    // Simplified chi-squared for continuous data using binning
    const allValues = [...controlValues, ...treatmentValues];
    const median = allValues.sort((a, b) => a - b)[Math.floor(allValues.length / 2)];

    // Create contingency table
    const controlAbove = controlValues.filter(v => v > median).length;
    const controlBelow = controlValues.length - controlAbove;
    const treatmentAbove = treatmentValues.filter(v => v > median).length;
    const treatmentBelow = treatmentValues.length - treatmentAbove;

    // Chi-squared statistic
    const total = controlValues.length + treatmentValues.length;
    const expectedControlAbove = (controlAbove + treatmentAbove) * controlValues.length / total;
    const expectedControlBelow = (controlBelow + treatmentBelow) * controlValues.length / total;
    const expectedTreatmentAbove = (controlAbove + treatmentAbove) * treatmentValues.length / total;
    const expectedTreatmentBelow = (controlBelow + treatmentBelow) * treatmentValues.length / total;

    let chiSquared = 0;
    if (expectedControlAbove > 0) chiSquared += Math.pow(controlAbove - expectedControlAbove, 2) / expectedControlAbove;
    if (expectedControlBelow > 0) chiSquared += Math.pow(controlBelow - expectedControlBelow, 2) / expectedControlBelow;
    if (expectedTreatmentAbove > 0) chiSquared += Math.pow(treatmentAbove - expectedTreatmentAbove, 2) / expectedTreatmentAbove;
    if (expectedTreatmentBelow > 0) chiSquared += Math.pow(treatmentBelow - expectedTreatmentBelow, 2) / expectedTreatmentBelow;

    // p-value approximation for df=1
    const pValue = 1 - chiSquaredCDF(chiSquared, 1);

    return {
      testName: 'chi-squared',
      testType: SignificanceTestType.CHI_SQUARED,
      pValue,
      statistic: chiSquared,
      degreesOfFreedom: 1,
      rejectNullHypothesis: pValue < 0.05
    };
  }
}

/**
 * Mann-Whitney U test implementation (simplified)
 */
class MannWhitneyTest implements StatisticalTest {
  run(controlValues: number[], treatmentValues: number[]): StatisticalTestResult {
    // Combine and rank all values
    const combined = [
      ...controlValues.map(v => ({ value: v, group: 'control' })),
      ...treatmentValues.map(v => ({ value: v, group: 'treatment' }))
    ].sort((a, b) => a.value - b.value);

    // Assign ranks
    let rank = 1;
    const ranks: { group: string; rank: number }[] = [];
    for (let i = 0; i < combined.length; i++) {
      ranks.push({ group: combined[i].group, rank });
      rank++;
    }

    // Sum ranks for treatment group
    const treatmentRankSum = ranks
      .filter(r => r.group === 'treatment')
      .reduce((sum, r) => sum + r.rank, 0);

    const n1 = controlValues.length;
    const n2 = treatmentValues.length;

    // U statistic
    const u = treatmentRankSum - (n2 * (n2 + 1)) / 2;

    // Normal approximation for large samples
    const meanU = (n1 * n2) / 2;
    const stdU = Math.sqrt((n1 * n2 * (n1 + n2 + 1)) / 12);
    const z = stdU > 0 ? (u - meanU) / stdU : 0;

    // Two-tailed p-value
    const pValue = 2 * (1 - normalCDF(Math.abs(z)));

    // Effect size (rank-biserial correlation)
    const effectSize = n1 * n2 > 0 ? 1 - (2 * u) / (n1 * n2) : 0;

    return {
      testName: 'mann-whitney',
      testType: SignificanceTestType.MANN_WHITNEY,
      pValue,
      statistic: z,
      effectSize,
      rejectNullHypothesis: pValue < 0.05
    };
  }
}

/**
 * Bayesian test implementation (simplified)
 */
class BayesianTest implements StatisticalTest {
  run(controlValues: number[], treatmentValues: number[]): StatisticalTestResult {
    const controlMean = mean(controlValues);
    const treatmentMean = mean(treatmentValues);
    const controlStd = Math.sqrt(variance(controlValues));
    const treatmentStd = Math.sqrt(variance(treatmentValues));

    // Simplified Bayesian analysis using normal approximation
    const diffMean = treatmentMean - controlMean;
    const diffStd = Math.sqrt(
      (controlStd * controlStd) / controlValues.length + 
      (treatmentStd * treatmentStd) / treatmentValues.length
    );

    // Probability that treatment is better than control
    const probBetter = diffStd > 0 ? normalCDF(diffMean / diffStd) : 0.5;

    // ROPE (Region of Practical Equivalence)
    const ropeLower = -0.1;
    const ropeUpper = 0.1;
    const probInROPE = normalCDF((ropeUpper - diffMean) / diffStd) - 
                       normalCDF((ropeLower - diffMean) / diffStd);

    // Decision based on probability
    const rejectNullHypothesis = probBetter > 0.95 || probBetter < 0.05;

    return {
      testName: 'bayesian',
      testType: SignificanceTestType.BAYESIAN,
      pValue: 1 - probBetter,
      statistic: diffMean,
      effectSize: diffMean / (diffStd || 1),
      rejectNullHypothesis
    };
  }
}

/**
 * Compute confidence interval
 */
function computeConfidenceInterval(values: number[], confidenceLevel: number): ConfidenceInterval {
  const n = values.length;
  if (n < 2) {
    return { lower: 0, upper: 0, confidenceLevel };
  }

  const m = mean(values);
  const se = Math.sqrt(variance(values) / n);
  const zScore = confidenceLevel === 0.95 ? 1.96 : 2.576; // 95% or 99%

  return {
    lower: m - zScore * se,
    upper: m + zScore * se,
    confidenceLevel
  };
}

/**
 * Generate recommendations based on results
 */
function generateRecommendations(
  result: ABTestResult,
  experiment: ABTestExperiment
): string[] {
  const recommendations: string[] = [];

  if (result.isSignificant && result.winnerVariant) {
    recommendations.push(
      `Deploy variant "${result.winnerVariant}" with ${(result.winnerConfidence || 0) * 100}% confidence`
    );
  } else if (!result.isSignificant) {
    recommendations.push(
      'Results are not statistically significant. Consider running the experiment longer'
    );
  }

  // Check sample sizes
  const minSampleSize = experiment.config.minSampleSize;
  for (const variantResult of result.variantResults) {
    if (variantResult.predictionCount < minSampleSize) {
      recommendations.push(
        `Variant "${variantResult.variant}" has insufficient samples (${variantResult.predictionCount} < ${minSampleSize})`
      );
    }
  }

  // Check for large effect sizes
  for (const statResult of result.statisticalResults) {
    if (statResult.effectSize && Math.abs(statResult.effectSize) > 0.8) {
      recommendations.push(
        `Large effect size detected (${statResult.effectSize.toFixed(2)}) for ${statResult.testName}`
      );
    }
  }

  return recommendations;
}

/**
 * Statistical utility functions
 */

/**
 * Compute mean of array
 */
function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * Compute variance of array
 */
function variance(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  return values.reduce((sum, v) => sum + Math.pow(v - m, 2), 0) / (values.length - 1);
}

/**
 * Approximate p-value from t-statistic using normal approximation
 */
function approximatePValue(tStat: number, df: number): number {
  // For large df, t-distribution approximates normal
  const z = Math.abs(tStat);
  return 2 * (1 - normalCDF(z));
}

/**
 * Standard normal CDF approximation
 */
function normalCDF(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x) / Math.sqrt(2);

  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

  return 0.5 * (1.0 + sign * y);
}

/**
 * Chi-squared CDF approximation for df=1
 */
function chiSquaredCDF(x: number, df: number): number {
  if (x <= 0) return 0;
  // For df=1, use gamma function approximation
  return normalCDF(Math.sqrt(x)) * 2 - 1;
}

/**
 * A/B test prediction interceptor for recording observations
 */
export class ABTestPredictionInterceptor {
  private abTestManager: ABTestManager;

  constructor(abTestManager: ABTestManager) {
    this.abTestManager = abTestManager;
  }

  /**
   * Intercept prediction and record observation
   */
  async intercept(
    experimentId: string,
    variant: string,
    request: PredictionRequest,
    response: PredictionResponse
  ): Promise<void> {
    const metrics: Record<string, number> = {
      latency: response.latencyMs,
      confidence: response.predictions[0]?.confidence || 0
    };

    await this.abTestManager.recordObservation(experimentId, variant, metrics);
  }
}
