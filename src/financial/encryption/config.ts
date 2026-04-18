/**
 * Casper Financial Data Encryption - Configuration
 * 
 * Configuration management for PCI DSS compliant financial data encryption
 * including key management, field encryption policies, and compliance settings.
 * 
 * @module @casper/financial/encryption/config
 */

import {
  FinancialFieldType,
  EncryptionMode,
  DataSensitivityLevel,
  FieldEncryptionConfig,
  KeyManagementConfig,
  FinancialKeyRingConfig,
  FinancialKeyConfig,
  KeyRotationConfig,
  StorageEncryptionConfig,
  TransmissionSecurityConfig
} from './types';
import { ComplianceFramework } from '../../utils/encryption/types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Default key rotation configuration
 */
const DEFAULT_KEY_ROTATION_CONFIG: KeyRotationConfig = {
  enabled: true,
  periodDays: 90,
  notificationDays: 14,
  keepOldVersionsDays: 365,
  maxVersions: 10
};

/**
 * Financial key ring configurations mapped to PCI DSS requirements
 */
const DEFAULT_FINANCIAL_KEY_RINGS: FinancialKeyRingConfig[] = [
  {
    name: 'critical-financial-data',
    purpose: 'Encrypt highly sensitive financial data (PAN, SSN, CVV)',
    sensitivityLevel: DataSensitivityLevel.CRITICAL,
    complianceFrameworks: [ComplianceFramework.PCI_DSS, ComplianceFramework.SOX],
    keys: [
      {
        name: 'pan-encryption-key',
        purpose: 'Encrypt Primary Account Numbers (PAN)',
        protectionLevel: 'HSM',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 90,
        fieldTypes: [FinancialFieldType.CARD_NUMBER]
      },
      {
        name: 'ssn-encryption-key',
        purpose: 'Encrypt Social Security Numbers',
        protectionLevel: 'HSM',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 90,
        fieldTypes: [FinancialFieldType.SSN, FinancialFieldType.TIN]
      },
      {
        name: 'cvv-encryption-key',
        purpose: 'Encrypt Card Verification Codes',
        protectionLevel: 'HSM',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 30,
        fieldTypes: [FinancialFieldType.CARD_CVV]
      }
    ],
    rotationConfig: {
      ...DEFAULT_KEY_ROTATION_CONFIG,
      periodDays: 90
    }
  },
  {
    name: 'sensitive-financial-data',
    purpose: 'Encrypt sensitive financial data (account numbers, routing)',
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    complianceFrameworks: [ComplianceFramework.PCI_DSS],
    keys: [
      {
        name: 'account-number-key',
        purpose: 'Encrypt bank account numbers',
        protectionLevel: 'HSM',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 180,
        fieldTypes: [FinancialFieldType.ACCOUNT_NUMBER, FinancialFieldType.IBAN]
      },
      {
        name: 'routing-number-key',
        purpose: 'Encrypt bank routing numbers',
        protectionLevel: 'SOFTWARE',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 180,
        fieldTypes: [FinancialFieldType.ROUTING_NUMBER, FinancialFieldType.SWIFT_CODE]
      },
      {
        name: 'card-expiry-key',
        purpose: 'Encrypt card expiration dates',
        protectionLevel: 'SOFTWARE',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 180,
        fieldTypes: [FinancialFieldType.CARD_EXPIRY]
      }
    ],
    rotationConfig: {
      ...DEFAULT_KEY_ROTATION_CONFIG,
      periodDays: 180
    }
  },
  {
    name: 'moderate-financial-data',
    purpose: 'Encrypt moderately sensitive financial data (balances, transactions)',
    sensitivityLevel: DataSensitivityLevel.MODERATE,
    complianceFrameworks: [ComplianceFramework.PCI_DSS],
    keys: [
      {
        name: 'transaction-data-key',
        purpose: 'Encrypt transaction amounts and descriptions',
        protectionLevel: 'SOFTWARE',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 365,
        fieldTypes: [FinancialFieldType.TRANSACTION_AMOUNT, FinancialFieldType.TRANSACTION_DESCRIPTION]
      },
      {
        name: 'balance-data-key',
        purpose: 'Encrypt account balances',
        protectionLevel: 'SOFTWARE',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 365,
        fieldTypes: [FinancialFieldType.ACCOUNT_BALANCE]
      }
    ],
    rotationConfig: {
      ...DEFAULT_KEY_ROTATION_CONFIG,
      periodDays: 365
    }
  },
  {
    name: 'plaid-integration-data',
    purpose: 'Encrypt Plaid integration tokens and identifiers',
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    complianceFrameworks: [ComplianceFramework.PCI_DSS, ComplianceFramework.SOC2],
    keys: [
      {
        name: 'plaid-token-key',
        purpose: 'Encrypt Plaid access tokens',
        protectionLevel: 'HSM',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 90,
        fieldTypes: [FinancialFieldType.PLAID_ACCESS_TOKEN, FinancialFieldType.PLAID_ITEM_ID]
      }
    ],
    rotationConfig: {
      ...DEFAULT_KEY_ROTATION_CONFIG,
      periodDays: 90
    }
  },
  {
    name: 'pii-financial-data',
    purpose: 'Encrypt personally identifiable information',
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    complianceFrameworks: [ComplianceFramework.PCI_DSS, ComplianceFramework.GDPR, ComplianceFramework.CCPA],
    keys: [
      {
        name: 'account-holder-key',
        purpose: 'Encrypt account holder names and addresses',
        protectionLevel: 'SOFTWARE',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 365,
        fieldTypes: [FinancialFieldType.ACCOUNT_HOLDER_NAME, FinancialFieldType.ACCOUNT_HOLDER_ADDRESS]
      },
      {
        name: 'personal-id-key',
        purpose: 'Encrypt personal identification numbers',
        protectionLevel: 'HSM',
        algorithm: 'AES-256-GCM',
        rotationPeriodDays: 180,
        fieldTypes: [FinancialFieldType.DATE_OF_BIRTH, FinancialFieldType.DRIVERS_LICENSE, FinancialFieldType.PASSPORT_NUMBER]
      }
    ],
    rotationConfig: {
      ...DEFAULT_KEY_ROTATION_CONFIG,
      periodDays: 180
    }
  }
];

/**
 * Field encryption configurations
 */
const DEFAULT_FIELD_CONFIGS: FieldEncryptionConfig[] = [
  {
    fieldType: FinancialFieldType.CARD_NUMBER,
    encryptionMode: EncryptionMode.FORMAT_PRESERVING,
    sensitivityLevel: DataSensitivityLevel.CRITICAL,
    keyRingName: 'critical-financial-data',
    keyName: 'pan-encryption-key',
    searchable: false,
    displayMask: '****{last4}',
    maxLength: 19,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.SSN,
    encryptionMode: EncryptionMode.DETERMINISTIC,
    sensitivityLevel: DataSensitivityLevel.CRITICAL,
    keyRingName: 'critical-financial-data',
    keyName: 'ssn-encryption-key',
    searchable: true,
    displayMask: '***-**-{last4}',
    maxLength: 11,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.TIN,
    encryptionMode: EncryptionMode.DETERMINISTIC,
    sensitivityLevel: DataSensitivityLevel.CRITICAL,
    keyRingName: 'critical-financial-data',
    keyName: 'ssn-encryption-key',
    searchable: true,
    displayMask: '**-{last4}',
    maxLength: 10,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.CARD_CVV,
    encryptionMode: EncryptionMode.STANDARD,
    sensitivityLevel: DataSensitivityLevel.CRITICAL,
    keyRingName: 'critical-financial-data',
    keyName: 'cvv-encryption-key',
    searchable: false,
    displayMask: '***',
    maxLength: 4,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.ACCOUNT_NUMBER,
    encryptionMode: EncryptionMode.DETERMINISTIC,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'sensitive-financial-data',
    keyName: 'account-number-key',
    searchable: true,
    displayMask: '****{last4}',
    maxLength: 17,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.ROUTING_NUMBER,
    encryptionMode: EncryptionMode.STANDARD,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'sensitive-financial-data',
    keyName: 'routing-number-key',
    searchable: false,
    displayMask: '{first4}****',
    maxLength: 9,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.CARD_EXPIRY,
    encryptionMode: EncryptionMode.STANDARD,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'sensitive-financial-data',
    keyName: 'card-expiry-key',
    searchable: false,
    displayMask: '**/{last2}',
    maxLength: 5,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.IBAN,
    encryptionMode: EncryptionMode.DETERMINISTIC,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'sensitive-financial-data',
    keyName: 'account-number-key',
    searchable: true,
    displayMask: '****{last4}',
    maxLength: 34,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.SWIFT_CODE,
    encryptionMode: EncryptionMode.STANDARD,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'sensitive-financial-data',
    keyName: 'routing-number-key',
    searchable: false,
    displayMask: '{first4}****',
    maxLength: 11,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.ACCOUNT_HOLDER_NAME,
    encryptionMode: EncryptionMode.STANDARD,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'pii-financial-data',
    keyName: 'account-holder-key',
    searchable: false,
    displayMask: '{first}*** {last}',
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.ACCOUNT_HOLDER_ADDRESS,
    encryptionMode: EncryptionMode.STANDARD,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'pii-financial-data',
    keyName: 'account-holder-key',
    searchable: false,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.DATE_OF_BIRTH,
    encryptionMode: EncryptionMode.DETERMINISTIC,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'pii-financial-data',
    keyName: 'personal-id-key',
    searchable: true,
    displayMask: '**/**/{last4}',
    maxLength: 10,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.DRIVERS_LICENSE,
    encryptionMode: EncryptionMode.DETERMINISTIC,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'pii-financial-data',
    keyName: 'personal-id-key',
    searchable: true,
    displayMask: '****{last4}',
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.PASSPORT_NUMBER,
    encryptionMode: EncryptionMode.DETERMINISTIC,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'pii-financial-data',
    keyName: 'personal-id-key',
    searchable: true,
    displayMask: '****{last4}',
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.PLAID_ACCESS_TOKEN,
    encryptionMode: EncryptionMode.STANDARD,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'plaid-integration-data',
    keyName: 'plaid-token-key',
    searchable: false,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.PLAID_ITEM_ID,
    encryptionMode: EncryptionMode.DETERMINISTIC,
    sensitivityLevel: DataSensitivityLevel.SENSITIVE,
    keyRingName: 'plaid-integration-data',
    keyName: 'plaid-token-key',
    searchable: true,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.TRANSACTION_AMOUNT,
    encryptionMode: EncryptionMode.STANDARD,
    sensitivityLevel: DataSensitivityLevel.MODERATE,
    keyRingName: 'moderate-financial-data',
    keyName: 'transaction-data-key',
    searchable: false,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.TRANSACTION_DESCRIPTION,
    encryptionMode: EncryptionMode.STANDARD,
    sensitivityLevel: DataSensitivityLevel.MODERATE,
    keyRingName: 'moderate-financial-data',
    keyName: 'transaction-data-key',
    searchable: false,
    pciRequirement: '3.4'
  },
  {
    fieldType: FinancialFieldType.ACCOUNT_BALANCE,
    encryptionMode: EncryptionMode.STANDARD,
    sensitivityLevel: DataSensitivityLevel.MODERATE,
    keyRingName: 'moderate-financial-data',
    keyName: 'balance-data-key',
    searchable: false,
    pciRequirement: '3.4'
  }
];

/**
 * Default storage encryption configuration
 */
const DEFAULT_STORAGE_CONFIG: StorageEncryptionConfig = {
  collectionPrefix: 'encrypted_financial',
  fieldLevelEncryptionEnabled: true,
  documentLevelEncryptionEnabled: true,
  searchIndexEnabled: true,
  maxDocumentSize: 1048576, // 1MB
  encryptionBatchSize: 100
};

/**
 * Default transmission security configuration
 */
const DEFAULT_TRANSMISSION_CONFIG: TransmissionSecurityConfig = {
  minTlsVersion: '1.2',
  requestEncryptionEnabled: true,
  responseEncryptionEnabled: true,
  requestTimeout: 30000,
  certificatePinningEnabled: false,
  allowedCipherSuites: [
    'TLS_AES_256_GCM_SHA384',
    'TLS_CHACHA20_POLY1305_SHA256',
    'TLS_AES_128_GCM_SHA256'
  ]
};

/**
 * Build key management configuration
 */
export function buildKeyManagementConfig(
  overrides?: Partial<KeyManagementConfig>
): KeyManagementConfig {
  const projectId = overrides?.projectId 
    || process.env.GOOGLE_CLOUD_PROJECT 
    || process.env.GCP_PROJECT 
    || 'casper-project';
  
  const location = overrides?.location 
    || process.env.KMS_LOCATION 
    || 'global';
  
  const environment = overrides?.environment 
    || process.env.NODE_ENV 
    || 'development';

  return {
    projectId,
    location,
    environment,
    financialKeyRings: DEFAULT_FINANCIAL_KEY_RINGS,
    keyRotationPeriodDays: 90,
    maxKeyVersions: 10,
    autoRotationEnabled: true,
    hsmProtectionEnabled: true,
    ...overrides
  };
}

/**
 * Build field encryption configurations
 */
export function buildFieldConfigs(
  overrides?: Partial<FieldEncryptionConfig>[]
): FieldEncryptionConfig[] {
  if (!overrides || overrides.length === 0) {
    return DEFAULT_FIELD_CONFIGS;
  }

  const configMap = new Map<FinancialFieldType, FieldEncryptionConfig>(
    DEFAULT_FIELD_CONFIGS.map(c => [c.fieldType, c])
  );

  for (const override of overrides) {
    if (override.fieldType && configMap.has(override.fieldType)) {
      const existing = configMap.get(override.fieldType)!;
      configMap.set(override.fieldType, { ...existing, ...override });
    }
  }

  return Array.from(configMap.values());
}

/**
 * Get field configuration by type
 */
export function getFieldConfig(fieldType: FinancialFieldType): FieldEncryptionConfig {
  const config = DEFAULT_FIELD_CONFIGS.find(c => c.fieldType === fieldType);
  if (!config) {
    throw new Error(`No encryption configuration found for field type: ${fieldType}`);
  }
  return config;
}

/**
 * Get key ring configuration by name
 */
export function getKeyRingConfig(keyRingName: string): FinancialKeyRingConfig {
  const config = DEFAULT_FINANCIAL_KEY_RINGS.find(r => r.name === keyRingName);
  if (!config) {
    throw new Error(`No key ring configuration found for: ${keyRingName}`);
  }
  return config;
}

/**
 * Get key resource ID for a field type
 */
export function getKeyResourceId(
  fieldType: FinancialFieldType,
  config: KeyManagementConfig
): string {
  const fieldConfig = getFieldConfig(fieldType);
  return `projects/${config.projectId}/locations/${config.location}/keyRings/${fieldConfig.keyRingName}/cryptoKeys/${fieldConfig.keyName}`;
}

/**
 * Get full key resource ID from config
 */
export function getFullKeyResourceId(
  keyRingName: string,
  keyName: string,
  config: KeyManagementConfig
): string {
  return `projects/${config.projectId}/locations/${config.location}/keyRings/${keyRingName}/cryptoKeys/${keyName}`;
}

/**
 * Build storage encryption configuration
 */
export function buildStorageConfig(
  overrides?: Partial<StorageEncryptionConfig>
): StorageEncryptionConfig {
  return {
    ...DEFAULT_STORAGE_CONFIG,
    ...overrides
  };
}

/**
 * Build transmission security configuration
 */
export function buildTransmissionConfig(
  overrides?: Partial<TransmissionSecurityConfig>
): TransmissionSecurityConfig {
  return {
    ...DEFAULT_TRANSMISSION_CONFIG,
    ...overrides
  };
}

/**
 * Get all field types for a sensitivity level
 */
export function getFieldTypesBySensitivity(level: DataSensitivityLevel): FinancialFieldType[] {
  return DEFAULT_FIELD_CONFIGS
    .filter(c => c.sensitivityLevel === level)
    .map(c => c.fieldType);
}

/**
 * Get all field types that are searchable
 */
export function getSearchableFieldTypes(): FinancialFieldType[] {
  return DEFAULT_FIELD_CONFIGS
    .filter(c => c.searchable)
    .map(c => c.fieldType);
}

/**
 * Get all field types requiring HSM protection
 */
export function getHsmProtectedFieldTypes(): FinancialFieldType[] {
  const hsmKeyRings = DEFAULT_FINANCIAL_KEY_RINGS.filter(
    r => r.keys.some(k => k.protectionLevel === 'HSM')
  );
  const hsmKeyNames = new Set(
    hsmKeyRings.flatMap(r => r.keys.filter(k => k.protectionLevel === 'HSM').map(k => k.name))
  );
  
  return DEFAULT_FIELD_CONFIGS
    .filter(c => hsmKeyNames.has(c.keyName))
    .map(c => c.fieldType);
}

/**
 * Get PCI DSS requirements for a field type
 */
export function getPciRequirements(fieldType: FinancialFieldType): string[] {
  const config = getFieldConfig(fieldType);
  const requirements: string[] = [];
  
  if (config.pciRequirement) {
    requirements.push(config.pciRequirement);
  }
  
  // Add additional requirements based on sensitivity
  if (config.sensitivityLevel === DataSensitivityLevel.CRITICAL) {
    requirements.push('3.5', '3.6', '3.7');
  }
  
  return [...new Set(requirements)];
}

/**
 * Validate encryption configuration
 */
export function validateConfig(config: KeyManagementConfig): string[] {
  const errors: string[] = [];

  if (!config.projectId) {
    errors.push('Project ID is required');
  }

  if (!config.location) {
    errors.push('KMS location is required');
  }

  if (config.keyRotationPeriodDays < 30) {
    errors.push('Key rotation period must be at least 30 days');
  }

  if (config.keyRotationPeriodDays > 365) {
    errors.push('Key rotation period must not exceed 365 days');
  }

  if (config.maxKeyVersions < 2) {
    errors.push('Maximum key versions must be at least 2');
  }

  // Validate key rings
  for (const ring of config.financialKeyRings) {
    if (!ring.name) {
      errors.push('Key ring name is required');
    }

    if (ring.keys.length === 0) {
      errors.push(`Key ring ${ring.name} must have at least one key`);
    }

    for (const key of ring.keys) {
      if (!key.name) {
        errors.push(`Key name is required in key ring ${ring.name}`);
      }

      if (key.rotationPeriodDays < 30) {
        errors.push(`Key ${key.name} rotation period must be at least 30 days`);
      }

      if (key.fieldTypes.length === 0) {
        errors.push(`Key ${key.name} must encrypt at least one field type`);
      }
    }
  }

  return errors;
}

// Export all default configurations
export {
  DEFAULT_FINANCIAL_KEY_RINGS,
  DEFAULT_FIELD_CONFIGS,
  DEFAULT_STORAGE_CONFIG,
  DEFAULT_TRANSMISSION_CONFIG,
  DEFAULT_KEY_ROTATION_CONFIG
};
