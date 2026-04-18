/**
 * Casper API Gateway - Configuration
 * 
 * Configuration management for the API gateway.
 * 
 * @module @casper/api/config
 */

import { ApiGatewayConfig, DEFAULT_API_GATEWAY_CONFIG } from './types';

/**
 * Environment type
 */
export type Environment = 'development' | 'staging' | 'production';

/**
 * Build API gateway configuration
 * 
 * @param environment - Target environment
 * @returns API gateway configuration
 */
export function buildApiGatewayConfig(environment: Environment = 'development'): ApiGatewayConfig {
  const config: ApiGatewayConfig = { ...DEFAULT_API_GATEWAY_CONFIG, environment };

  switch (environment) {
    case 'development':
      config.port = 3000;
      config.rateLimit.enabled = false;
      config.auth.enabled = false;
      config.enableRequestLogging = true;
      break;

    case 'staging':
      config.port = 3000;
      config.rateLimit.maxRequests = 200;
      config.auth.enabled = true;
      config.enableRequestLogging = true;
      break;

    case 'production':
      config.port = parseInt(process.env.API_PORT || '443', 10);
      config.rateLimit.maxRequests = 100;
      config.auth.enabled = true;
      config.enableRequestLogging = false;
      break;
  }

  return config;
}

/**
 * Validate API gateway configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation errors
 */
export function validateApiGatewayConfig(config: ApiGatewayConfig): string[] {
  const errors: string[] = [];

  if (config.port < 1 || config.port > 65535) {
    errors.push('port must be between 1 and 65535');
  }
  if (config.requestTimeoutMs < 1000) {
    errors.push('requestTimeoutMs must be at least 1000ms');
  }
  if (config.maxBodySize < 1024) {
    errors.push('maxBodySize must be at least 1024 bytes');
  }
  if (config.auth.enabled && !config.auth.jwtSecret) {
    errors.push('auth.jwtSecret is required when auth is enabled');
  }
  if (config.cors.enabled && config.cors.origins.length === 0) {
    errors.push('cors.origins must have at least one origin when CORS is enabled');
  }

  return errors;
}
