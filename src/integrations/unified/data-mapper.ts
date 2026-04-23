/**
 * Casper Integration Layer - Data Mapper
 * 
 * Standardized data mapping for converting domain-specific data
 * into unified data points for the pipeline.
 * 
 * @module @casper/integrations/unified/data-mapper
 */

import {
  DataDomain,
  UnifiedDataPoint,
  DataQuality,
  DataFreshness,
  DataTransformer,
  PipelineError,
  HealthMetrics,
  FinancialMetrics,
  TravelMetrics,
  NewsMetrics
} from '../../pipeline/types';

import {
  DataMappingConfig,
  DataMappingResult,
  MappingError,
  FieldMapping,
  TransformationType
} from './types';
import { getLogger } from '../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * Generate a unique ID for data points
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Get nested value from object using dot notation
 */
function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = obj;
  
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  
  return current;
}

/**
 * Set nested value in object using dot notation
 */
function setNestedValue(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let current: Record<string, unknown> = obj;
  
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!(part in current) || typeof current[part] !== 'object') {
      current[part] = {};
    }
    current = current[part] as Record<string, unknown>;
  }
  
  current[parts[parts.length - 1]] = value;
}

/**
 * Apply type conversion to a value
 */
function applyTypeConversion(value: unknown, targetType: string): unknown {
  if (value === null || value === undefined) return value;
  
  switch (targetType.toLowerCase()) {
    case 'string':
      return String(value);
    case 'number':
      return Number(value);
    case 'boolean':
      return Boolean(value);
    case 'date':
      return new Date(value as string | number);
    default:
      return value;
  }
}

/**
 * Apply value transformation
 */
function applyTransformation(value: unknown, type: TransformationType, config: Record<string, unknown>): unknown {
  if (value === null || value === undefined) return value;
  
  switch (type) {
    case TransformationType.NORMALIZE:
      // Normalize to 0-1 range
      const min = (config.min as number) ?? 0;
      const max = (config.max as number) ?? 100;
      return Math.max(0, Math.min(1, ((value as number) - min) / (max - min)));
    
    case TransformationType.SCALE:
      const factor = (config.factor as number) ?? 1;
      return (value as number) * factor;
    
    case TransformationType.FORMAT:
      const format = (config.format as string) ?? '{value}';
      return format.replace('{value}', String(value));
    
    case TransformationType.PARSE:
      try {
        return JSON.parse(value as string);
      } catch {
        return value;
      }
    
    default:
      return value;
  }
}

/**
 * Data Mapper - Maps domain-specific data to unified format
 */
export class DataMapper {
  private readonly domain: DataDomain;
  private readonly config: DataMappingConfig;
  private readonly logger: ServiceLogger;

  /**
   * Create a new data mapper
   * 
   * @param domain - Data domain this mapper handles
   * @param config - Mapping configuration
   * @param logger - Optional logger
   */
  constructor(
    domain: DataDomain,
    config: DataMappingConfig,
    logger?: ServiceLogger
  ) {
    this.domain = domain;
    this.config = config;
    this.logger = logger || defaultLogger;
  }

  /**
   * Map source data to unified data points
   * 
   * @param sourceData - Source data to map
   * @param userId - User ID
   * @param subType - Data sub-type
   * @returns Mapping result
   */
  map(sourceData: unknown, userId: string, subType: string): DataMappingResult {
    const startTime = Date.now();
    const errors: MappingError[] = [];
    const mappedData: UnifiedDataPoint[] = [];

    try {
      // Handle array of source data
      const dataArray = Array.isArray(sourceData) ? sourceData : [sourceData];

      for (const item of dataArray) {
        const result = this.mapSingleItem(item, userId, subType);
        
        if (result.success && result.mappedData.length > 0) {
          mappedData.push(...result.mappedData);
        }
        
        errors.push(...result.errors);
      }

      const durationMs = Date.now() - startTime;

      this.logger.debug('Data mapping completed', {
        domain: this.domain,
        inputCount: dataArray.length,
        outputCount: mappedData.length,
        errorCount: errors.length,
        durationMs
      });

      return {
        sourceData,
        mappedData,
        errors,
        metadata: { domain: this.domain, subType },
        durationMs,
        success: errors.filter(e => e.severity === 'error').length === 0
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      
      this.logger.error('Data mapping failed', {
        domain: this.domain,
        error: (error as Error).message
      });

      return {
        sourceData,
        mappedData: [],
        errors: [{
          code: 'MAPPING_FAILED',
          message: (error as Error).message,
          severity: 'error'
        }],
        metadata: { domain: this.domain, subType },
        durationMs,
        success: false
      };
    }
  }

  /**
   * Map a single source item to unified data point
   */
  private mapSingleItem(
    sourceData: unknown,
    userId: string,
    subType: string
  ): DataMappingResult {
    const errors: MappingError[] = [];
    const mappedData: Record<string, unknown> = {} as Record<string, unknown>;

    // Apply field mappings
    for (const mapping of this.config.fieldMappings) {
      const sourceValue = getNestedValue(sourceData as Record<string, unknown>, mapping.sourceField);

      // Check required fields
      if (mapping.required && (sourceValue === null || sourceValue === undefined)) {
        errors.push({
          code: 'REQUIRED_FIELD_MISSING',
          message: `Required field ${mapping.sourceField} is missing`,
          sourceField: mapping.sourceField,
          severity: 'error'
        });
        continue;
      }

      if (sourceValue === null || sourceValue === undefined) {
        // Use default value if available
        if (this.config.defaults && mapping.targetField in this.config.defaults) {
          mappedData[mapping.targetField] = this.config.defaults[mapping.targetField];
        }
        continue;
      }

      let finalValue: unknown = sourceValue;

      // Apply type conversion
      if (mapping.typeConversion) {
        finalValue = applyTypeConversion(finalValue as {}, mapping.typeConversion.to);
      }

      // Apply custom transformation
      if (mapping.transformFn) {
        finalValue = this.applyCustomTransform(finalValue as {}, mapping.transformFn);
      }

      // Apply value transformations
      const valueTransform = this.config.transformations?.find(t => t.field === mapping.targetField);
      if (valueTransform) {
        finalValue = applyTransformation(finalValue as {}, valueTransform.type, valueTransform.config);
      }

      mappedData[mapping.targetField] = finalValue;
    }

    // Apply defaults for missing fields
    if (this.config.defaults) {
      for (const [key, value] of Object.entries(this.config.defaults)) {
        if (!(key in mappedData)) {
          mappedData[key] = value;
        }
      }
    }

    // Validate mapped data
    if (this.config.validationRules) {
      for (const rule of this.config.validationRules) {
        const fieldValue = mappedData[rule.field];
        const valid = this.validateField(fieldValue, rule);
        
        if (!valid) {
          errors.push({
            code: 'VALIDATION_FAILED',
            message: rule.errorMessage || `Validation failed for ${rule.field}`,
            sourceField: rule.field,
            severity: 'warning'
          });
        }
      }
    }

    // Create unified data point
    const dataPoint: UnifiedDataPoint = {
      id: generateId(),
      domain: this.domain,
      subType,
      userId,
      data: mappedData as Record<string, unknown>,
      timestamp: new Date(),
      ingestedAt: new Date(),
      quality: errors.filter(e => e.severity === 'error').length > 0 ? DataQuality.LOW : DataQuality.HIGH,
      freshness: DataFreshness.REAL_TIME,
      metadata: {
        sourceId: 'data-mapper',
        version: this.config.outputSchemaVersion
      },
      schemaVersion: this.config.outputSchemaVersion
    };

    return {
      sourceData,
      mappedData: [dataPoint],
      errors,
      metadata: { domain: this.domain },
      durationMs: 0,
      success: errors.filter(e => e.severity === 'error').length === 0
    };
  }

  /**
   * Apply custom transformation function
   */
  private applyCustomTransform(value: unknown, fnName: string): unknown {
    // Custom transformations can be registered here
    const transforms: Record<string, (v: unknown) => unknown> = {
      toLower: (v: unknown) => String(v).toLowerCase(),
      toUpper: (v: unknown) => String(v).toUpperCase(),
      trim: (v: unknown) => String(v).trim(),
      toNumber: (v: unknown) => Number(v),
      toString: (v: unknown) => String(v),
      toDate: (v: unknown) => new Date(v as string | number)
    };

    const transform = transforms[fnName];
    if (!transform) {
      this.logger.warn(`Unknown transform function: ${fnName}`);
      return value;
    }

    return transform(value);
  }

  /**
   * Validate a field value against a rule
   */
  private validateField(value: unknown, rule: { type: string; config: Record<string, unknown> }): boolean {
    switch (rule.type) {
      case 'required':
        return value !== null && value !== undefined;
      
      case 'type':
        const expectedType = rule.config.type as string;
        return typeof value === expectedType;
      
      case 'range':
        if (typeof value !== 'number') return false;
        const min = rule.config.min as number;
        const max = rule.config.max as number;
        return value >= min && value <= max;
      
      case 'pattern':
        const pattern = new RegExp(rule.config.pattern as string);
        return pattern.test(String(value));
      
      case 'enum':
        const allowedValues = rule.config.values as unknown[];
        return allowedValues.includes(value);
      
      default:
        return true;
    }
  }

  /**
   * Get the supported domain
   */
  getDomain(): DataDomain {
    return this.domain;
  }
}

/**
 * Factory function to create a data mapper
 * 
 * @param domain - Data domain
 * @param config - Mapping configuration
 * @param logger - Optional logger
 * @returns Data mapper instance
 */
export function createDataMapper(
  domain: DataDomain,
  config: DataMappingConfig,
  logger?: ServiceLogger
): DataMapper {
  return new DataMapper(domain, config, logger);
}

/**
 * Create default mapping config for health data
 */
export function createDefaultHealthMappingConfig(): DataMappingConfig {
  return {
    fieldMappings: [
      { sourceField: 'heart_rate', targetField: 'heartRate', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'sleep_quality', targetField: 'sleepQuality', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'stress_level', targetField: 'stressLevel', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'energy_level', targetField: 'energyLevel', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'steps', targetField: 'activityLevel', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'timestamp', targetField: 'timestamp', required: true, typeConversion: { from: 'string', to: 'date' } }
    ],
    transformations: [
      { field: 'sleepQuality', type: TransformationType.NORMALIZE, config: { min: 0, max: 100 } },
      { field: 'stressLevel', type: TransformationType.NORMALIZE, config: { min: 0, max: 100 } },
      { field: 'energyLevel', type: TransformationType.NORMALIZE, config: { min: 0, max: 100 } }
    ],
    defaults: {
      quality: DataQuality.MEDIUM
    },
    outputSchemaVersion: '1.0.0'
  };
}

/**
 * Create default mapping config for financial data
 */
export function createDefaultFinancialMappingConfig(): DataMappingConfig {
  return {
    fieldMappings: [
      { sourceField: 'balance', targetField: 'balance', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'amount', targetField: 'transactionAmount', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'category', targetField: 'transactionCategory', required: false },
      { sourceField: 'income', targetField: 'income', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'expense', targetField: 'expense', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'timestamp', targetField: 'timestamp', required: true, typeConversion: { from: 'string', to: 'date' } }
    ],
    defaults: {
      quality: DataQuality.HIGH
    },
    outputSchemaVersion: '1.0.0'
  };
}

/**
 * Create default mapping config for travel data
 */
export function createDefaultTravelMappingConfig(): DataMappingConfig {
  return {
    fieldMappings: [
      { sourceField: 'trip_id', targetField: 'tripId', required: false },
      { sourceField: 'destination', targetField: 'destination', required: false },
      { sourceField: 'duration_days', targetField: 'tripDuration', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'cost', targetField: 'tripCost', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'stress_level', targetField: 'travelStress', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'timestamp', targetField: 'timestamp', required: true, typeConversion: { from: 'string', to: 'date' } }
    ],
    transformations: [
      { field: 'travelStress', type: TransformationType.NORMALIZE, config: { min: 0, max: 100 } }
    ],
    defaults: {
      quality: DataQuality.MEDIUM
    },
    outputSchemaVersion: '1.0.0'
  };
}

/**
 * Create default mapping config for news data
 */
export function createDefaultNewsMappingConfig(): DataMappingConfig {
  return {
    fieldMappings: [
      { sourceField: 'article_id', targetField: 'articleId', required: false },
      { sourceField: 'sentiment', targetField: 'sentimentScore', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'topics', targetField: 'topics', required: false },
      { sourceField: 'credibility', targetField: 'credibility', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'relevance', targetField: 'relevance', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'reading_time', targetField: 'readingTime', required: false, typeConversion: { from: 'number', to: 'number' } },
      { sourceField: 'timestamp', targetField: 'timestamp', required: true, typeConversion: { from: 'string', to: 'date' } }
    ],
    transformations: [
      { field: 'sentimentScore', type: TransformationType.NORMALIZE, config: { min: -1, max: 1 } },
      { field: 'credibility', type: TransformationType.NORMALIZE, config: { min: 0, max: 1 } },
      { field: 'relevance', type: TransformationType.NORMALIZE, config: { min: 0, max: 1 } }
    ],
    defaults: {
      quality: DataQuality.MEDIUM
    },
    outputSchemaVersion: '1.0.0'
  };
}

export default DataMapper;
