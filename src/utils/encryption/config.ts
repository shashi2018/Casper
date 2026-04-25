/**
 * Casper Encryption Utility - Configuration
 * 
 * Environment-specific configuration for KMS and Secret Manager integration.
 * Maps to the Terraform infrastructure for different data classifications.
 * 
 * @module @casper/encryption/config
 */

import {
  DataClassification,
  ComplianceFramework,
  EncryptionServiceConfig,
  KmsConfig,
  SecretManagerConfig
} from './types';

/**
 * Default KMS key ring configurations mapped to Terraform infrastructure
 */
const DEFAULT_KEY_RINGS: KmsConfig['keyRings'] = {
  [DataClassification.USER_DATA]: {
    name: 'user-data-keyring',
    resourceId: '', // Populated at runtime from environment or Terraform outputs
    location: 'global',
    dataClassification: DataClassification.USER_DATA,
    complianceFrameworks: [ComplianceFramework.GDPR, ComplianceFramework.CCPA],
    defaultCryptoKey: 'user-pii-key'
  },
  [DataClassification.FINANCIAL_DATA]: {
    name: 'financial-data-keyring',
    resourceId: '',
    location: 'global',
    dataClassification: DataClassification.FINANCIAL_DATA,
    complianceFrameworks: [ComplianceFramework.PCI_DSS, ComplianceFramework.SOX],
    defaultCryptoKey: 'payment-key'
  },
  [DataClassification.API_KEYS]: {
    name: 'api-keys-keyring',
    resourceId: '',
    location: 'global',
    dataClassification: DataClassification.API_KEYS,
    complianceFrameworks: [ComplianceFramework.SOC2],
    defaultCryptoKey: 'api-credential-key'
  },
  [DataClassification.GENERAL]: {
    name: 'general-keyring',
    resourceId: '',
    location: 'global',
    dataClassification: DataClassification.GENERAL,
    complianceFrameworks: [],
    defaultCryptoKey: 'general-key'
  }
};

/**
 * Default Secret Manager configuration
 */
const DEFAULT_SECRET_MANAGER_CONFIG: SecretManagerConfig = {
  projectId: '',
  secretPrefix: 'casper',
  enableCaching: true,
  cacheTtl: 5 * 60 * 1000, // 5 minutes
  maxCacheSize: 1000,
  enableRotationHandling: true,
  rotationCheckInterval: 60 * 1000, // 1 minute
  requestTimeout: 30000, // 30 seconds
  maxRetries: 3,
  retryDelay: 1000 // 1 second
};

/**
 * Default KMS configuration
 */
const DEFAULT_KMS_CONFIG: Omit<KmsConfig, 'keyRings'> = {
  projectId: '',
  location: 'global',
  envelopeEncryptionEnabled: true,
  dekKekResourceId: '',
  requestTimeout: 30000,
  maxRetries: 3,
  retryDelay: 1000
};

/**
 * Environment-specific configurations
 */
// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

const ENVIRONMENT_CONFIGS: Record<string, Partial<EncryptionServiceConfig>> = {
  development: {
    debugLogging: true,
    auditLogging: false,
    kms: {
      ...DEFAULT_KMS_CONFIG,
      keyRings: DEFAULT_KEY_RINGS,
      maxRetries: 1,
      retryDelay: 500
    },
    secrets: {
      ...DEFAULT_SECRET_MANAGER_CONFIG,
      cacheTtl: 60 * 1000, // 1 minute in dev
      maxCacheSize: 100
    }
  },
  staging: {
    debugLogging: true,
    auditLogging: true,
    kms: {
      ...DEFAULT_KMS_CONFIG,
      keyRings: DEFAULT_KEY_RINGS,
      maxRetries: 2
    },
    secrets: {
      ...DEFAULT_SECRET_MANAGER_CONFIG,
      cacheTtl: 3 * 60 * 1000 // 3 minutes
    }
  },
  production: {
    debugLogging: false,
    auditLogging: true,
    kms: {
      ...DEFAULT_KMS_CONFIG,
      keyRings: DEFAULT_KEY_RINGS,
      maxRetries: 3,
      retryDelay: 2000
    },
    secrets: {
      ...DEFAULT_SECRET_MANAGER_CONFIG,
      cacheTtl: 5 * 60 * 1000, // 5 minutes
      maxCacheSize: 5000
    }
  },
  test: {
    debugLogging: true,
    auditLogging: false,
    kms: {
      ...DEFAULT_KMS_CONFIG,
      keyRings: DEFAULT_KEY_RINGS,
      maxRetries: 0,
      requestTimeout: 5000,
      envelopeEncryptionEnabled: false
    },
    secrets: {
      ...DEFAULT_SECRET_MANAGER_CONFIG,
      enableCaching: false,
      enableRotationHandling: false
    }
  }
};

/**
 * Build the full encryption service configuration
 * 
 * @param environment - Deployment environment (dev, staging, prod, test)
 * @param overrides - Configuration overrides to merge with defaults
 * @returns Complete encryption service configuration
 */
export function buildConfig(
  environment: string = process.env.NODE_ENV || 'development',
  overrides?: Partial<EncryptionServiceConfig>
): EncryptionServiceConfig {
  const envConfig = ENVIRONMENT_CONFIGS[environment] || ENVIRONMENT_CONFIGS.development;
  
  // Get project ID from environment or config
  const projectId = overrides?.kms?.projectId 
    || process.env.GOOGLE_CLOUD_PROJECT 
    || process.env.GCP_PROJECT 
    || 'casper-project';
  
  // Get secret prefix from environment or config
  const secretPrefix = overrides?.secrets?.secretPrefix 
    || process.env.SECRET_PREFIX 
    || 'casper';
  
  // Get DEK KEK resource ID if envelope encryption is enabled
  const dekKekResourceId = overrides?.kms?.dekKekResourceId 
    || process.env.DEK_KEK_RESOURCE_ID 
    || '';
  
  // Build key rings with project-specific resource IDs
  const keyRings = buildKeyRingConfig(projectId, environment, overrides?.kms?.keyRings);
  
  const config: EncryptionServiceConfig = {
    environment,
    kms: {
      ...DEFAULT_KMS_CONFIG,
      ...envConfig.kms,
      ...overrides?.kms,
      projectId,
      keyRings,
      dekKekResourceId
    },
    secrets: {
      ...DEFAULT_SECRET_MANAGER_CONFIG,
      ...envConfig.secrets,
      ...overrides?.secrets,
      projectId,
      secretPrefix
    },
    debugLogging: overrides?.debugLogging ?? envConfig.debugLogging ?? false,
    auditLogging: overrides?.auditLogging ?? envConfig.auditLogging ?? true,
  };
  
  return config;
}

/**
 * Build key ring configurations with proper resource IDs
 * 
 * @param projectId - GCP project ID
 * @param environment - Deployment environment
 * @param overrides - Key ring configuration overrides
 * @returns Key ring configurations with resource IDs
 */
function buildKeyRingConfig(
  projectId: string,
  environment: string,
  overrides?: Partial<KmsConfig['keyRings']>
): KmsConfig['keyRings'] {
  const keyRings = { ...DEFAULT_KEY_RINGS };
  
  // Update resource IDs based on project and environment
  for (const [classification, keyRing] of Object.entries(keyRings)) {
    const keyRingName = `casper-${environment}-${keyRing.name}`;
    keyRing.resourceId = `projects/${projectId}/locations/${keyRing.location}/keyRings/${keyRingName}`;
  }
  
  // Apply overrides
  if (overrides) {
    for (const [key, value] of Object.entries(overrides)) {
      if (key in keyRings && value) {
        keyRings[key as DataClassification] = {
          ...keyRings[key as DataClassification],
          ...value
        };
      }
    }
  }
  
  return keyRings;
}

/**
 * Get the KMS key resource ID for a specific classification and key name
 * 
 * @param projectId - GCP project ID
 * @param environment - Deployment environment
 * @param classification - Data classification
 * @param keyName - Crypto key name (uses default if not specified)
 * @returns Full KMS key resource ID
 */
export function getKeyResourceId(
  projectId: string,
  environment: string,
  classification: DataClassification,
  keyName?: string
): string {
  const keyRing = DEFAULT_KEY_RINGS[classification];
  const actualKeyName = keyName || keyRing.defaultCryptoKey;
  const keyRingName = `casper-${environment}-${keyRing.name}`;
  
  return `projects/${projectId}/locations/${keyRing.location}/keyRings/${keyRingName}/cryptoKeys/${actualKeyName}`;
}

/**
 * Get the secret resource ID for a specific secret name
 * 
 * @param projectId - GCP project ID
 * @param secretPrefix - Secret name prefix
 * @param secretName - Secret name
 * @returns Full secret resource ID
 */
export function getSecretResourceId(
  projectId: string,
  secretPrefix: string,
  secretName: string
): string {
  return `projects/${projectId}/secrets/${secretPrefix}-${secretName}/versions/latest`;
}

/**
 * Get compliance frameworks for a data classification
 * 
 * @param classification - Data classification
 * @returns Array of compliance frameworks
 */
export function getComplianceFrameworks(classification: DataClassification): ComplianceFramework[] {
  return DEFAULT_KEY_RINGS[classification]?.complianceFrameworks || [];
}

/**
 * Validate configuration completeness
 * 
 * @param config - Configuration to validate
 * @returns Array of validation errors (empty if valid)
 */
export function validateConfig(config: EncryptionServiceConfig): string[] {
  const errors: string[] = [];
  
  if (!config.kms.projectId) {
    errors.push('KMS projectId is required');
  }
  
  if (!config.secrets.projectId) {
    errors.push('Secret Manager projectId is required');
  }
  
  if (config.kms.envelopeEncryptionEnabled && !config.kms.dekKekResourceId) {
    errors.push('DEK KEK resource ID is required when envelope encryption is enabled');
  }
  
  if (config.kms.maxRetries < 0) {
    errors.push('KMS maxRetries must be non-negative');
  }
  
  if (config.secrets.maxRetries < 0) {
    errors.push('Secret Manager maxRetries must be non-negative');
  }
  
  if (config.secrets.cacheTtl < 0) {
    errors.push('Secret cache TTL must be non-negative');
  }
  
  return errors;
}

// Export default configuration builder
export default buildConfig;
