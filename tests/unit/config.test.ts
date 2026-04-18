/**
 * Configuration Unit Tests
 * 
 * Tests for src/utils/encryption/config.ts
 * 
 * Coverage:
 * - buildConfig() function
 * - validateConfig() function
 * - getKeyResourceId() function
 * - getSecretResourceId() function
 * - getComplianceFrameworks() function
 * - Environment-specific configurations
 * - Configuration validation
 */

import {
  buildConfig,
  validateConfig,
  getKeyResourceId,
  getSecretResourceId,
  getComplianceFrameworks
} from '../../src/utils/encryption/config';
import {
  DataClassification,
  ComplianceFramework,
  EncryptionServiceConfig
} from '../../src/utils/encryption/types';

describe('Configuration', () => {
  describe('buildConfig()', () => {
    it('should build default config for development environment', () => {
      const config = buildConfig('development');
      
      expect(config.environment).toBe('development');
      expect(config.kms.projectId).toBe('casper-project');
      expect(config.kms.location).toBe('global');
      expect(config.kms.envelopeEncryptionEnabled).toBe(true);
      expect(config.kms.maxRetries).toBe(1);
      expect(config.debugLogging).toBe(true);
      expect(config.auditLogging).toBe(false);
    });

    it('should build config for staging environment', () => {
      const config = buildConfig('staging');
      
      expect(config.environment).toBe('staging');
      expect(config.kms.maxRetries).toBe(2);
      expect(config.debugLogging).toBe(true);
      expect(config.auditLogging).toBe(true);
      expect(config.secrets.cacheTtl).toBe(3 * 60 * 1000);
    });

    it('should build config for production environment', () => {
      const config = buildConfig('production');
      
      expect(config.environment).toBe('production');
      expect(config.kms.maxRetries).toBe(3);
      expect(config.kms.retryDelay).toBe(2000);
      expect(config.debugLogging).toBe(false);
      expect(config.auditLogging).toBe(true);
      expect(config.secrets.cacheTtl).toBe(5 * 60 * 1000);
      expect(config.secrets.maxCacheSize).toBe(5000);
    });

    it('should build config for test environment', () => {
      const config = buildConfig('test');
      
      expect(config.environment).toBe('test');
      expect(config.kms.maxRetries).toBe(0);
      expect(config.kms.requestTimeout).toBe(5000);
      expect(config.debugLogging).toBe(true);
      expect(config.auditLogging).toBe(false);
      expect(config.secrets.enableCaching).toBe(false);
      expect(config.secrets.enableRotationHandling).toBe(false);
    });

    it('should fall back to development for unknown environment', () => {
      const config = buildConfig('unknown-env');
      
      expect(config.environment).toBe('unknown-env');
      expect(config.kms.maxRetries).toBe(1);
      expect(config.debugLogging).toBe(true);
    });

    it('should apply configuration overrides', () => {
      const overrides: Partial<EncryptionServiceConfig> = {
        kms: {
          projectId: 'my-custom-project',
          maxRetries: 5,
          requestTimeout: 60000
        },
        secrets: {
          projectId: 'my-custom-project',
          secretPrefix: 'my-app',
          cacheTtl: 10 * 60 * 1000
        }
      };
      
      const config = buildConfig('production', overrides);
      
      expect(config.kms.projectId).toBe('my-custom-project');
      expect(config.kms.maxRetries).toBe(5);
      expect(config.kms.requestTimeout).toBe(60000);
      expect(config.secrets.projectId).toBe('my-custom-project');
      expect(config.secrets.secretPrefix).toBe('my-app');
      expect(config.secrets.cacheTtl).toBe(10 * 60 * 1000);
    });

    it('should set correct key ring resource IDs', () => {
      const config = buildConfig('production', { kms: { projectId: 'my-project' } });
      
      const userKeyRing = config.kms.keyRings[DataClassification.USER_DATA];
      expect(userKeyRing.resourceId).toBe(
        'projects/my-project/locations/global/keyRings/casper-production-user-data-keyring'
      );
      
      const financialKeyRing = config.kms.keyRings[DataClassification.FINANCIAL_DATA];
      expect(financialKeyRing.resourceId).toBe(
        'projects/my-project/locations/global/keyRings/casper-production-financial-data-keyring'
      );
      
      const apiKeysKeyRing = config.kms.keyRings[DataClassification.API_KEYS];
      expect(apiKeysKeyRing.resourceId).toBe(
        'projects/my-project/locations/global/keyRings/casper-production-api-keys-keyring'
      );
    });

    it('should include all data classifications in key rings', () => {
      const config = buildConfig('test');
      
      expect(config.kms.keyRings[DataClassification.USER_DATA]).toBeDefined();
      expect(config.kms.keyRings[DataClassification.FINANCIAL_DATA]).toBeDefined();
      expect(config.kms.keyRings[DataClassification.API_KEYS]).toBeDefined();
      expect(config.kms.keyRings[DataClassification.GENERAL]).toBeDefined();
    });

    it('should set correct compliance frameworks for each classification', () => {
      const config = buildConfig('test');
      
      expect(config.kms.keyRings[DataClassification.USER_DATA].complianceFrameworks)
        .toContain(ComplianceFramework.GDPR);
      expect(config.kms.keyRings[DataClassification.USER_DATA].complianceFrameworks)
        .toContain(ComplianceFramework.CCPA);
      
      expect(config.kms.keyRings[DataClassification.FINANCIAL_DATA].complianceFrameworks)
        .toContain(ComplianceFramework.PCI_DSS);
      expect(config.kms.keyRings[DataClassification.FINANCIAL_DATA].complianceFrameworks)
        .toContain(ComplianceFramework.SOX);
      
      expect(config.kms.keyRings[DataClassification.API_KEYS].complianceFrameworks)
        .toContain(ComplianceFramework.SOC2);
    });
  });

  describe('validateConfig()', () => {
    it('should return no errors for valid config', () => {
      const config = buildConfig('test', {
        kms: { projectId: 'test-project' },
        secrets: { projectId: 'test-project' }
      });
      
      const errors = validateConfig(config);
      expect(errors).toHaveLength(0);
    });

    it('should return error for missing KMS projectId', () => {
      const config = buildConfig('test');
      config.kms.projectId = '';
      
      const errors = validateConfig(config);
      expect(errors).toContain('KMS projectId is required');
    });

    it('should return error for missing Secret Manager projectId', () => {
      const config = buildConfig('test');
      config.secrets.projectId = '';
      
      const errors = validateConfig(config);
      expect(errors).toContain('Secret Manager projectId is required');
    });

    it('should return error for missing DEK KEK when envelope encryption enabled', () => {
      const config = buildConfig('test', {
        kms: { projectId: 'test-project' },
        secrets: { projectId: 'test-project' }
      });
      config.kms.envelopeEncryptionEnabled = true;
      config.kms.dekKekResourceId = '';
      
      const errors = validateConfig(config);
      expect(errors).toContain('DEK KEK resource ID is required when envelope encryption is enabled');
    });

    it('should not require DEK KEK when envelope encryption disabled', () => {
      const config = buildConfig('test', {
        kms: { projectId: 'test-project' },
        secrets: { projectId: 'test-project' }
      });
      config.kms.envelopeEncryptionEnabled = false;
      config.kms.dekKekResourceId = '';
      
      const errors = validateConfig(config);
      expect(errors).not.toContain('DEK KEK resource ID is required when envelope encryption is enabled');
    });

    it('should return error for negative KMS maxRetries', () => {
      const config = buildConfig('test', {
        kms: { projectId: 'test-project' },
        secrets: { projectId: 'test-project' }
      });
      config.kms.maxRetries = -1;
      
      const errors = validateConfig(config);
      expect(errors).toContain('KMS maxRetries must be non-negative');
    });

    it('should return error for negative Secret Manager maxRetries', () => {
      const config = buildConfig('test', {
        kms: { projectId: 'test-project' },
        secrets: { projectId: 'test-project' }
      });
      config.secrets.maxRetries = -1;
      
      const errors = validateConfig(config);
      expect(errors).toContain('Secret Manager maxRetries must be non-negative');
    });

    it('should return error for negative cache TTL', () => {
      const config = buildConfig('test', {
        kms: { projectId: 'test-project' },
        secrets: { projectId: 'test-project' }
      });
      config.secrets.cacheTtl = -1;
      
      const errors = validateConfig(config);
      expect(errors).toContain('Secret cache TTL must be non-negative');
    });

    it('should return multiple errors for multiple validation failures', () => {
      const config = buildConfig('test');
      config.kms.projectId = '';
      config.secrets.projectId = '';
      config.kms.envelopeEncryptionEnabled = true;
      config.kms.dekKekResourceId = '';
      
      const errors = validateConfig(config);
      expect(errors.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('getKeyResourceId()', () => {
    it('should generate correct key resource ID with default key', () => {
      const resourceId = getKeyResourceId('my-project', 'production', DataClassification.USER_DATA);
      
      expect(resourceId).toBe(
        'projects/my-project/locations/global/keyRings/casper-production-user-data-keyring/cryptoKeys/user-pii-key'
      );
    });

    it('should generate correct key resource ID with custom key', () => {
      const resourceId = getKeyResourceId('my-project', 'staging', DataClassification.FINANCIAL_DATA, 'custom-key');
      
      expect(resourceId).toBe(
        'projects/my-project/locations/global/keyRings/casper-staging-financial-data-keyring/cryptoKeys/custom-key'
      );
    });

    it('should generate correct key resource ID for API keys', () => {
      const resourceId = getKeyResourceId('my-project', 'dev', DataClassification.API_KEYS);
      
      expect(resourceId).toBe(
        'projects/my-project/locations/global/keyRings/casper-dev-api-keys-keyring/cryptoKeys/api-credential-key'
      );
    });

    it('should generate correct key resource ID for general data', () => {
      const resourceId = getKeyResourceId('my-project', 'test', DataClassification.GENERAL);
      
      expect(resourceId).toBe(
        'projects/my-project/locations/global/keyRings/casper-test-general-keyring/cryptoKeys/general-key'
      );
    });
  });

  describe('getSecretResourceId()', () => {
    it('should generate correct secret resource ID', () => {
      const resourceId = getSecretResourceId('my-project', 'casper', 'db-password');
      
      expect(resourceId).toBe(
        'projects/my-project/secrets/casper-db-password/versions/latest'
      );
    });

    it('should handle different secret prefixes', () => {
      const resourceId = getSecretResourceId('my-project', 'my-app', 'api-key');
      
      expect(resourceId).toBe(
        'projects/my-project/secrets/my-app-api-key/versions/latest'
      );
    });
  });

  describe('getComplianceFrameworks()', () => {
    it('should return GDPR and CCPA for USER_DATA', () => {
      const frameworks = getComplianceFrameworks(DataClassification.USER_DATA);
      
      expect(frameworks).toContain(ComplianceFramework.GDPR);
      expect(frameworks).toContain(ComplianceFramework.CCPA);
      expect(frameworks).toHaveLength(2);
    });

    it('should return PCI_DSS and SOX for FINANCIAL_DATA', () => {
      const frameworks = getComplianceFrameworks(DataClassification.FINANCIAL_DATA);
      
      expect(frameworks).toContain(ComplianceFramework.PCI_DSS);
      expect(frameworks).toContain(ComplianceFramework.SOX);
      expect(frameworks).toHaveLength(2);
    });

    it('should return SOC2 for API_KEYS', () => {
      const frameworks = getComplianceFrameworks(DataClassification.API_KEYS);
      
      expect(frameworks).toContain(ComplianceFramework.SOC2);
      expect(frameworks).toHaveLength(1);
    });

    it('should return empty array for GENERAL', () => {
      const frameworks = getComplianceFrameworks(DataClassification.GENERAL);
      
      expect(frameworks).toHaveLength(0);
    });
  });
});
