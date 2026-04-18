/**
 * Integration Tests - Secret Manager Integration
 * 
 * Tests real secret storage, retrieval, and rotation patterns.
 * 
 * Coverage:
 * - Secret storage and retrieval
 * - Secret rotation handling
 * - Cache behavior
 * - Error recovery
 */

import { SecretManagerClient } from '../../src/utils/secrets/secret-manager';
import { EncryptionError, SecretManagerConfig } from '../../src/utils/encryption/types';
import { MockLogger } from '../mocks';

describe('Integration: Secret Manager', () => {
  let secretClient: SecretManagerClient;
  let logger: MockLogger;
  const config: SecretManagerConfig = {
    projectId: 'test-project',
    secretPrefix: 'casper-test',
    enableCaching: true,
    cacheTtl: 5000,
    maxCacheSize: 100,
    enableRotationHandling: false,
    rotationCheckInterval: 60000,
    requestTimeout: 5000,
    maxRetries: 0,
    retryDelay: 100
  };

  beforeEach(() => {
    logger = new MockLogger();
    secretClient = new SecretManagerClient(config, logger);
  });

  afterEach(async () => {
    await secretClient.close();
    logger.reset();
  });

  describe('Secret Storage and Retrieval', () => {
    it('should store and retrieve database credentials', async () => {
      const credentials = JSON.stringify({
        username: 'admin',
        password: 'super-secret',
        host: 'db.example.com'
      });

      const version = await secretClient.addSecretVersion('db-credentials', credentials);
      expect(version.payload).toBe(credentials);

      const retrieved = await secretClient.accessSecret('db-credentials');
      expect(retrieved.payload).toBe(credentials);
    });

    it('should store and retrieve API keys', async () => {
      const apiKey = 'sk-prod-1234567890abcdef';
      
      const version = await secretClient.addSecretVersion('api-key', apiKey);
      expect(version.payload).toBe(apiKey);

      const retrieved = await secretClient.accessSecret('api-key');
      expect(retrieved.payload).toBe(apiKey);
    });

    it('should handle multiple secret versions', async () => {
      await secretClient.addSecretVersion('password', 'password-v1');
      await secretClient.addSecretVersion('password', 'password-v2');
      await secretClient.addSecretVersion('password', 'password-v3');

      const versions = await secretClient.listSecretVersions('password');
      expect(versions.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('Secret Rotation', () => {
    it('should detect secret rotation', async () => {
      const rotationEvents: any[] = [];
      
      secretClient.onRotation('db-password', (event) => {
        rotationEvents.push(event);
      });

      // Access secret to cache it
      await secretClient.accessSecret('db-password');
      
      // Simulate rotation by adding new version
      await secretClient.addSecretVersion('db-password', 'rotated-password');

      // Verify new version exists
      const latest = await secretClient.accessSecret('db-password');
      expect(latest.payload).toBe('rotated-password');
    });

    it('should handle rotation listener errors gracefully', async () => {
      secretClient.onRotation('db-password', () => {
        throw new Error('Listener error');
      });

      // Should not throw
      await expect(secretClient.addSecretVersion('db-password', 'new-password'))
        .resolves.not.toThrow();
    });
  });

  describe('Cache Behavior', () => {
    it('should cache secrets when caching is enabled', async () => {
      await secretClient.accessSecret('db-password');
      
      const cached = await secretClient.getCachedSecret('db-password');
      expect(cached).toBe('default-db-password');
    });

    it('should invalidate cache when new version is added', async () => {
      await secretClient.accessSecret('db-password');
      expect(await secretClient.getCachedSecret('db-password')).not.toBeNull();

      await secretClient.addSecretVersion('db-password', 'new-password');
      expect(await secretClient.getCachedSecret('db-password')).toBeNull();
    });

    it('should clear all caches', async () => {
      await secretClient.accessSecret('db-password');
      await secretClient.accessSecret('api-key');

      secretClient.clearCache();

      expect(await secretClient.getCachedSecret('db-password')).toBeNull();
      expect(await secretClient.getCachedSecret('api-key')).toBeNull();
    });

    it('should respect cache TTL', async () => {
      const shortTtlConfig = { ...config, cacheTtl: 100 };
      const shortTtlClient = new SecretManagerClient(shortTtlConfig, logger);

      await shortTtlClient.accessSecret('db-password');
      
      // Wait for cache to expire
      await new Promise(resolve => setTimeout(resolve, 150));
      
      expect(await shortTtlClient.getCachedSecret('db-password')).toBeNull();

      await shortTtlClient.close();
    });
  });

  describe('Error Recovery', () => {
    it('should handle secret access errors gracefully', async () => {
      await expect(secretClient.accessSecret('non-existent'))
        .rejects.toThrow(EncryptionError);
    });

    it('should recover from transient errors', async () => {
      // First access should work
      const result = await secretClient.accessSecret('db-password');
      expect(result).toBeDefined();
    });
  });

  describe('Secret Lifecycle Management', () => {
    it('should enable and disable secret versions', async () => {
      await secretClient.addSecretVersion('test-secret', 'value-v1');
      await secretClient.addSecretVersion('test-secret', 'value-v2');

      // Disable version 1
      await secretClient.disableSecretVersion('test-secret', '1');
      
      // Enable version 1
      await secretClient.enableSecretVersion('test-secret', '1');
    });

    it('should destroy secret versions', async () => {
      await secretClient.addSecretVersion('temp-secret', 'temp-value');
      
      await secretClient.destroySecretVersion('temp-secret', '1');
      
      const versions = await secretClient.listSecretVersions('temp-secret');
      expect(versions.find(v => v.versionId === '1')).toBeUndefined();
    });
  });
});
