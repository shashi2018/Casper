/**
 * Configuration Module Index
 * 
 * Main entry point for the configuration module.
 * 
 * @module @casper/config
 */

export {
  Phase5Config,
  DEFAULT_PHASE5_CONFIG,
  buildPhase5Config
} from './phase-5-config';

export {
  ValidationResult,
  validatePhase5Config
} from './validator';

export {
  developmentConfig,
  stagingConfig,
  productionConfig,
  getConfigForEnvironment
} from './environment';
