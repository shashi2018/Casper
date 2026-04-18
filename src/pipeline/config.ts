/**
 * Casper Unified Data Pipeline - Configuration Management
 * 
 * Pipeline configuration management with environment-specific settings,
 * validation, and default configurations for all pipeline components.
 * 
 * @module @casper/pipeline/config
 */

import {
  PipelineConfig,
  PipelineSourceConfig,
  DataDomain,
  CacheConfig,
  EventBusConfig
} from './types';

import { CacheManagerConfig, CacheStrategy, CacheTypeConfig } from '../cache/types';
import { EventBusConfig as EventBusConfigType } from '../events/types';

/**
 * Default source configurations
 */
const DEFAULT_SOURCE_CONFIGS: PipelineSourceConfig[] = [
  {
    domain: DataDomain.HEALTH,
    enabled: false, // Disabled by default until health module integration
    pollingIntervalMs: 5 * 60 * 1000, // 5 minutes
    maxBatchSize: 100,
    retentionDays: 90,
    options: {
      includeMetrics: ['heartRate', 'sleepQuality', 'stressLevel', 'energyLevel']
    }
  },
  {
    domain: DataDomain.FINANCIAL,
    enabled: false, // Disabled by default until financial module integration
    pollingIntervalMs: 15 * 60 * 1000, // 15 minutes
    maxBatchSize: 500,
    retentionDays: 365,
    options: {
      includeMetrics: ['balance', 'transactionAmount', 'income', 'expense']
    }
  },
  {
    domain: DataDomain.TRAVEL,
    enabled: false, // Disabled by default until travel module integration
    pollingIntervalMs: 30 * 60 * 1000, // 30 minutes
    maxBatchSize: 50,
    retentionDays: 180,
    options: {
      includeMetrics: ['tripCost', 'travelStress', 'jetLagSeverity']
    }
  },
  {
    domain: DataDomain.NEWS,
    enabled: false, // Disabled by default until news module integration
    pollingIntervalMs: 10 * 60 * 1000, // 10 minutes
    maxBatchSize: 200,
    retentionDays: 30,
    options: {
      includeMetrics: ['sentimentScore', 'relevance', 'emotionalImpact']
    }
  },
  {
    domain: DataDomain.CALENDAR,
    enabled: false, // Disabled by default until calendar integration
    pollingIntervalMs: 5 * 60 * 1000, // 5 minutes
    maxBatchSize: 100,
    retentionDays: 30,
    options: {}
  },
  {
    domain: DataDomain.USER_PROFILE,
    enabled: true,
    pollingIntervalMs: 60 * 60 * 1000, // 1 hour
    maxBatchSize: 10,
    retentionDays: 365,
    options: {}
  }
];

/**
 * Default cache configuration
 */
const DEFAULT_CACHE_CONFIG: CacheConfig = {
  enabled: false, // Disabled by default until Redis is configured
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  defaultTtlSeconds: 300, // 5 minutes
  maxMemoryMb: 256,
  keyPrefix: 'casper:pipeline:'
};

/**
 * Default event bus configuration
 */
const DEFAULT_EVENT_BUS_CONFIG: EventBusConfig = {
  enabled: true,
  maxQueueSize: 10000,
  processingTimeoutMs: 30000, // 30 seconds
  persistEvents: false
};

/**
 * Default pipeline configuration
 */
const DEFAULT_PIPELINE_CONFIG: PipelineConfig = {
  name: 'casper-unified-pipeline',
  environment: (process.env.NODE_ENV as 'development' | 'staging' | 'production') || 'development',
  enabled: true,
  sources: DEFAULT_SOURCE_CONFIGS,
  maxConcurrency: 10,
  processingTimeoutMs: 60000, // 60 seconds
  correlationEnabled: true,
  correlationIntervalMs: 15 * 60 * 1000, // 15 minutes
  cache: DEFAULT_CACHE_CONFIG,
  eventBus: DEFAULT_EVENT_BUS_CONFIG
};

/**
 * Environment-specific configuration overrides
 */
const ENVIRONMENT_OVERRIDES: Record<string, Partial<PipelineConfig>> = {
  development: {
    maxConcurrency: 5,
    processingTimeoutMs: 120000,
    correlationIntervalMs: 5 * 60 * 1000,
    cache: {
      ...DEFAULT_CACHE_CONFIG,
      enabled: false
    }
  },
  staging: {
    maxConcurrency: 10,
    processingTimeoutMs: 90000,
    correlationIntervalMs: 10 * 60 * 1000
  },
  production: {
    maxConcurrency: 50,
    processingTimeoutMs: 30000,
    correlationIntervalMs: 15 * 60 * 1000,
    cache: {
      ...DEFAULT_CACHE_CONFIG,
      enabled: true,
      maxMemoryMb: 512
    },
    eventBus: {
      ...DEFAULT_EVENT_BUS_CONFIG,
      persistEvents: true,
      maxQueueSize: 50000
    }
  }
};

/**
 * Build pipeline configuration from environment and overrides
 * 
 * @param overrides - Configuration overrides to apply
 * @returns Complete pipeline configuration
 */
export function buildPipelineConfig(overrides?: Partial<PipelineConfig>): PipelineConfig {
  const environment = process.env.NODE_ENV || 'development';
  const envOverrides = ENVIRONMENT_OVERRIDES[environment] || {};
  
  // Deep merge configurations
  const mergedConfig: PipelineConfig = {
    ...DEFAULT_PIPELINE_CONFIG,
    ...envOverrides,
    ...overrides,
    sources: mergeSourceConfigs(
      DEFAULT_SOURCE_CONFIGS,
      overrides?.sources || envOverrides.sources || []
    ),
    cache: overrides?.cache || envOverrides.cache || DEFAULT_CACHE_CONFIG,
    eventBus: overrides?.eventBus || envOverrides.eventBus || DEFAULT_EVENT_BUS_CONFIG
  };

  // Validate configuration
  validatePipelineConfig(mergedConfig);

  return mergedConfig;
}

/**
 * Merge source configurations
 */
function mergeSourceConfigs(
  defaults: PipelineSourceConfig[],
  overrides: PipelineSourceConfig[]
): PipelineSourceConfig[] {
  const overrideMap = new Map(overrides.map(s => [s.domain, s]));
  
  return defaults.map(defaultSource => {
    const override = overrideMap.get(defaultSource.domain);
    if (override) {
      return { ...defaultSource, ...override };
    }
    return defaultSource;
  });
}

/**
 * Validate pipeline configuration
 * 
 * @param config - Configuration to validate
 * @throws Error if configuration is invalid
 */
export function validatePipelineConfig(config: PipelineConfig): void {
  const errors: string[] = [];

  // Validate name
  if (!config.name || config.name.trim().length === 0) {
    errors.push('Pipeline name is required');
  }

  // Validate max concurrency
  if (config.maxConcurrency < 1) {
    errors.push('Max concurrency must be at least 1');
  }

  // Validate processing timeout
  if (config.processingTimeoutMs < 1000) {
    errors.push('Processing timeout must be at least 1000ms');
  }

  // Validate correlation interval
  if (config.correlationEnabled && config.correlationIntervalMs < 60000) {
    errors.push('Correlation interval must be at least 60000ms');
  }

  // Validate sources
  for (const source of config.sources) {
    if (source.pollingIntervalMs < 1000) {
      errors.push(`Source ${source.domain} polling interval must be at least 1000ms`);
    }
    if (source.maxBatchSize < 1) {
      errors.push(`Source ${source.domain} max batch size must be at least 1`);
    }
    if (source.retentionDays < 1) {
      errors.push(`Source ${source.domain} retention must be at least 1 day`);
    }
  }

  // Validate cache config
  if (config.cache?.enabled) {
    if (!config.cache.redisUrl) {
      errors.push('Redis URL is required when cache is enabled');
    }
    if (config.cache.defaultTtlSeconds < 1) {
      errors.push('Cache default TTL must be at least 1 second');
    }
  }

  // Validate event bus config
  if (config.eventBus?.enabled) {
    if (config.eventBus.maxQueueSize < 100) {
      errors.push('Event bus max queue size must be at least 100');
    }
    if (config.eventBus.processingTimeoutMs < 1000) {
      errors.push('Event bus processing timeout must be at least 1000ms');
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid pipeline configuration:\n${errors.join('\n')}`);
  }
}

/**
 * Get enabled source configurations
 * 
 * @param config - Pipeline configuration
 * @returns Array of enabled source configurations
 */
export function getEnabledSources(config: PipelineConfig): PipelineSourceConfig[] {
  return config.sources.filter(s => s.enabled);
}

/**
 * Get source configuration by domain
 * 
 * @param config - Pipeline configuration
 * @param domain - Data domain to find
 * @returns Source configuration or undefined
 */
export function getSourceConfig(config: PipelineConfig, domain: DataDomain): PipelineSourceConfig | undefined {
  return config.sources.find(s => s.domain === domain);
}

/**
 * Check if a domain is enabled
 * 
 * @param config - Pipeline configuration
 * @param domain - Data domain to check
 * @returns True if domain is enabled
 */
export function isDomainEnabled(config: PipelineConfig, domain: DataDomain): boolean {
  const source = getSourceConfig(config, domain);
  return source?.enabled ?? false;
}

/**
 * Build cache manager configuration from pipeline config
 * 
 * @param pipelineConfig - Pipeline configuration
 * @returns Cache manager configuration
 */
export function buildCacheManagerConfig(pipelineConfig: PipelineConfig): CacheManagerConfig | null {
  if (!pipelineConfig.cache?.enabled) {
    return null;
  }

  return {
    redis: {
      url: pipelineConfig.cache.redisUrl,
      connectionTimeoutMs: 5000,
      commandTimeoutMs: 3000,
      maxRetries: 3,
      retryDelayMs: 1000
    },
    pool: {
      min: 2,
      max: 10,
      idleTimeoutMs: 30000,
      acquireTimeoutMs: 5000,
      healthCheckIntervalMs: 10000
    },
    typeConfigs: {
      dataPoint: {
        keyPattern: 'dp:{domain}:{userId}:{id}',
        defaultTtl: pipelineConfig.cache.defaultTtlSeconds,
        maxTtl: pipelineConfig.cache.defaultTtlSeconds * 4,
        strategy: CacheStrategy.CACHE_ASIDE,
        compressLarge: true,
        invalidationTags: ['dataPoint', 'domain']
      } as CacheTypeConfig,
      correlation: {
        keyPattern: 'corr:{domainA}:{domainB}:{userId}',
        defaultTtl: pipelineConfig.cache.defaultTtlSeconds * 2,
        maxTtl: pipelineConfig.cache.defaultTtlSeconds * 8,
        strategy: CacheStrategy.CACHE_ASIDE,
        compressLarge: false,
        invalidationTags: ['correlation']
      } as CacheTypeConfig,
      insight: {
        keyPattern: 'insight:{userId}:{category}',
        defaultTtl: pipelineConfig.cache.defaultTtlSeconds * 4,
        maxTtl: pipelineConfig.cache.defaultTtlSeconds * 16,
        strategy: CacheStrategy.CACHE_ASIDE,
        compressLarge: true,
        invalidationTags: ['insight']
      } as CacheTypeConfig
    },
    invalidationRules: [],
    statsEnabled: true,
    statsIntervalMs: 60000,
    enabled: true,
    keyPrefix: pipelineConfig.cache.keyPrefix
  };
}

/**
 * Build event bus configuration from pipeline config
 * 
 * @param pipelineConfig - Pipeline configuration
 * @returns Event bus configuration or null
 */
export function buildEventBusConfig(pipelineConfig: PipelineConfig): EventBusConfigType | null {
  if (!pipelineConfig.eventBus?.enabled) {
    return null;
  }

  return {
    maxQueueSize: pipelineConfig.eventBus.maxQueueSize,
    maxConcurrentHandlers: pipelineConfig.maxConcurrency,
    defaultEventTtlMs: pipelineConfig.processingTimeoutMs,
    defaultMaxRetries: 3,
    retryDelayBaseMs: 1000,
    deadLetterQueueEnabled: true,
    deadLetterQueueMaxSize: 1000,
    persistEvents: pipelineConfig.eventBus.persistEvents,
    persistenceBatchSize: 100,
    tracingEnabled: true
  };
}

/**
 * Get configuration summary for logging
 * 
 * @param config - Pipeline configuration
 * @returns Configuration summary object
 */
export function getConfigSummary(config: PipelineConfig): Record<string, unknown> {
  return {
    name: config.name,
    environment: config.environment,
    enabled: config.enabled,
    enabledSources: getEnabledSources(config).map(s => s.domain),
    maxConcurrency: config.maxConcurrency,
    processingTimeoutMs: config.processingTimeoutMs,
    correlationEnabled: config.correlationEnabled,
    correlationIntervalMs: config.correlationIntervalMs,
    cacheEnabled: config.cache?.enabled ?? false,
    eventBusEnabled: config.eventBus?.enabled ?? false
  };
}

// Export default configuration
export const defaultPipelineConfig = DEFAULT_PIPELINE_CONFIG;

export default {
  buildPipelineConfig,
  validatePipelineConfig,
  getEnabledSources,
  getSourceConfig,
  isDomainEnabled,
  buildCacheManagerConfig,
  buildEventBusConfig,
  getConfigSummary,
  defaultPipelineConfig
};
