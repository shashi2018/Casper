/**
 * Test Mocks and Utilities
 * 
 * Provides mock implementations and test utilities for:
 * - Google Cloud KMS client
 * - Google Cloud Secret Manager client
 * - Encryption logger
 * - Test data generation
 */

import {
  IKmsClient,
  ISecretManagerClient,
  EncryptionLogger,
  AuditLogEntry,
  KeyMetadata,
  SecretVersion,
  SecretRotationEvent,
  CachedSecret,
  DataClassification,
  ComplianceFramework,
  EncryptionServiceConfig,
  EncryptionError,
  EncryptionErrorType,
  KeyPurpose,
  ProtectionLevel
} from '../../src/utils/encryption/types';

// ===== Mock KMS Client =====

export class MockKmsClient implements IKmsClient {
  private closed: boolean = false;
  private keyMetadata: Map<string, KeyMetadata> = new Map();
  public encryptCallCount: number = 0;
  public decryptCallCount: number = 0;
  public wrapCallCount: number = 0;
  public unwrapCallCount: number = 0;
  public generateDekCallCount: number = 0;
  public shouldFail: boolean = false;
  public failureMessage: string = 'Mock KMS error';
  public failureType: EncryptionErrorType = EncryptionErrorType.KMS_ERROR;
  public simulateTimeout: boolean = false;

  async encrypt(keyId: string, plaintext: Buffer, _aad?: Buffer): Promise<Buffer> {
    this.validateState();
    this.encryptCallCount++;
    
    if (this.simulateTimeout) {
      await new Promise(() => {}); // Never resolves
    }
    
    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, this.failureType);
    }

    // Simulate encryption: prefix with "encrypted:" and base64 encode
    return Buffer.from(`encrypted:${plaintext.toString('base64')}`);
  }

  async decrypt(keyId: string, ciphertext: Buffer, _aad?: Buffer): Promise<Buffer> {
    this.validateState();
    this.decryptCallCount++;
    
    if (this.simulateTimeout) {
      await new Promise(() => {});
    }
    
    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, this.failureType);
    }

    // Simulate decryption: require "encrypted:" prefix (set by mock encrypt)
    const base64Data = ciphertext.toString();
    if (!base64Data.startsWith('encrypted:')) {
      throw new EncryptionError('Invalid ciphertext: missing encrypted: prefix', EncryptionErrorType.DECRYPTION_FAILED);
    }
    return Buffer.from(base64Data.slice('encrypted:'.length), 'base64');
  }

  async wrapKey(keyId: string, plaintext: Buffer): Promise<Buffer> {
    this.validateState();
    this.wrapCallCount++;
    
    if (this.simulateTimeout) {
      await new Promise(() => {});
    }
    
    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, this.failureType);
    }

    // Simulate key wrapping
    return Buffer.from(`wrapped:${plaintext.toString('base64')}`);
  }

  async unwrapKey(keyId: string, wrappedKey: Buffer): Promise<Buffer> {
    this.validateState();
    this.unwrapCallCount++;
    
    if (this.simulateTimeout) {
      await new Promise(() => {});
    }
    
    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, this.failureType);
    }

    // Simulate key unwrapping
    const base64Data = wrappedKey.toString().replace('wrapped:', '');
    return Buffer.from(base64Data, 'base64');
  }

  async generateDek(keySize: number = 32): Promise<Buffer> {
    this.validateState();
    this.generateDekCallCount++;

    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, this.failureType);
    }

    if (keySize < 16 || keySize > 64) {
      throw new EncryptionError(
        `Invalid DEK key size: ${keySize}. Must be between 16 and 64 bytes.`,
        EncryptionErrorType.INVALID_INPUT
      );
    }

    const crypto = require('crypto');
    return crypto.randomBytes(keySize);
  }

  async getKeyMetadata(keyId: string): Promise<KeyMetadata> {
    this.validateState();
    
    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, this.failureType);
    }

    const cached = this.keyMetadata.get(keyId);
    if (cached) {
      return cached;
    }

    // Parse key ID to extract components
    const keyParts = keyId.split('/');
    return {
      resourceId: keyId,
      name: keyParts[keyParts.length - 1] || 'unknown',
      keyRing: keyParts[keyParts.length - 3] || 'unknown',
      purpose: 'ENCRYPT_DECRYPT' as KeyPurpose,
      protectionLevel: 'SOFTWARE' as ProtectionLevel,
      primaryVersion: '1',
      state: 'ENABLED',
      createTime: new Date(),
      nextRotationTime: undefined
    };
  }

  async close(): Promise<void> {
    this.closed = true;
  }

  // Test helper methods
  reset(): void {
    this.closed = false;
    this.encryptCallCount = 0;
    this.decryptCallCount = 0;
    this.wrapCallCount = 0;
    this.unwrapCallCount = 0;
    this.generateDekCallCount = 0;
    this.shouldFail = false;
    this.simulateTimeout = false;
    this.keyMetadata.clear();
  }

  setKeyMetadata(keyId: string, metadata: KeyMetadata): void {
    this.keyMetadata.set(keyId, metadata);
  }

  private validateState(): void {
    if (this.closed) {
      throw new EncryptionError('KMS client has been closed', EncryptionErrorType.KMS_ERROR);
    }
  }
}

// ===== Mock Secret Manager Client =====

export class MockSecretManagerClient implements ISecretManagerClient {
  private closed: boolean = false;
  private secrets: Map<string, SecretVersion[]> = new Map();
  private cache: Map<string, CachedSecret> = new Map();
  private rotationListeners: Map<string, ((event: SecretRotationEvent) => void)[]> = new Map();
  
  public accessCallCount: number = 0;
  public addVersionCallCount: number = 0;
  public shouldFail: boolean = false;
  public failureMessage: string = 'Mock Secret Manager error';
  public simulateTimeout: boolean = false;

  constructor() {
    // Initialize with some default secrets
    this.secrets.set('db-password', [{
      versionId: '1',
      secretName: 'db-password',
      payload: 'default-db-password',
      createdAt: new Date(),
      enabled: true
    }]);
    this.secrets.set('api-key', [{
      versionId: '1',
      secretName: 'api-key',
      payload: 'default-api-key',
      createdAt: new Date(),
      enabled: true
    }]);
  }

  async accessSecret(secretName: string, version: string = 'latest'): Promise<SecretVersion> {
    this.validateState();
    this.accessCallCount++;
    
    if (this.simulateTimeout) {
      await new Promise(() => {});
    }
    
    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, EncryptionErrorType.SECRET_MANAGER_ERROR);
    }

    const versions = this.secrets.get(secretName);
    if (!versions || versions.length === 0) {
      throw new EncryptionError(
        `Secret '${secretName}' not found`,
        EncryptionErrorType.SECRET_NOT_FOUND
      );
    }

    const secretVersion = version === 'latest' 
      ? versions[versions.length - 1] 
      : versions.find(v => v.versionId === version);

    if (!secretVersion) {
      throw new EncryptionError(
        `Version '${version}' not found for secret '${secretName}'`,
        EncryptionErrorType.SECRET_NOT_FOUND
      );
    }

    // Populate cache on successful access
    this.cache.set(secretName, {
      value: secretVersion.payload,
      versionId: secretVersion.versionId,
      cachedAt: new Date(),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000)
    });

    return { ...secretVersion };
  }

  async addSecretVersion(secretName: string, payload: string): Promise<SecretVersion> {
    this.validateState();
    this.addVersionCallCount++;

    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, EncryptionErrorType.SECRET_MANAGER_ERROR);
    }

    const versions = this.secrets.get(secretName) || [];
    const newVersion: SecretVersion = {
      versionId: `${versions.length + 1}`,
      secretName,
      payload,
      createdAt: new Date(),
      enabled: true
    };
    versions.push(newVersion);
    this.secrets.set(secretName, versions);

    // Invalidate cache
    this.invalidateCache(secretName);

    return { ...newVersion };
  }

  async listSecretVersions(secretName: string): Promise<SecretVersion[]> {
    this.validateState();
    
    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, EncryptionErrorType.SECRET_MANAGER_ERROR);
    }

    const versions = this.secrets.get(secretName) || [];
    return versions.map(v => ({ ...v, payload: '[REDACTED]' }));
  }

  async enableSecretVersion(secretName: string, versionId: string): Promise<void> {
    this.validateState();
    
    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, EncryptionErrorType.SECRET_MANAGER_ERROR);
    }

    const versions = this.secrets.get(secretName);
    if (!versions) {
      throw new EncryptionError(
        `Secret '${secretName}' not found`,
        EncryptionErrorType.SECRET_NOT_FOUND
      );
    }

    const version = versions.find(v => v.versionId === versionId);
    if (!version) {
      throw new EncryptionError(
        `Version '${versionId}' not found`,
        EncryptionErrorType.SECRET_NOT_FOUND
      );
    }

    version.enabled = true;
  }

  async disableSecretVersion(secretName: string, versionId: string): Promise<void> {
    this.validateState();
    
    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, EncryptionErrorType.SECRET_MANAGER_ERROR);
    }

    const versions = this.secrets.get(secretName);
    if (!versions) {
      throw new EncryptionError(
        `Secret '${secretName}' not found`,
        EncryptionErrorType.SECRET_NOT_FOUND
      );
    }

    const version = versions.find(v => v.versionId === versionId);
    if (!version) {
      throw new EncryptionError(
        `Version '${versionId}' not found`,
        EncryptionErrorType.SECRET_NOT_FOUND
      );
    }

    version.enabled = false;
  }

  async destroySecretVersion(secretName: string, versionId: string): Promise<void> {
    this.validateState();
    
    if (this.shouldFail) {
      throw new EncryptionError(this.failureMessage, EncryptionErrorType.SECRET_MANAGER_ERROR);
    }

    const versions = this.secrets.get(secretName);
    if (!versions) {
      throw new EncryptionError(
        `Secret '${secretName}' not found`,
        EncryptionErrorType.SECRET_NOT_FOUND
      );
    }

    const index = versions.findIndex(v => v.versionId === versionId);
    if (index === -1) {
      throw new EncryptionError(
        `Version '${versionId}' not found`,
        EncryptionErrorType.SECRET_NOT_FOUND
      );
    }

    versions.splice(index, 1);
    this.invalidateCache(secretName);
  }

  async getCachedSecret(secretName: string): Promise<string | null> {
    const cached = this.cache.get(secretName);
    if (!cached || Date.now() > cached.expiresAt.getTime()) {
      return null;
    }
    return cached.value;
  }

  invalidateCache(secretName: string): void {
    this.cache.delete(secretName);
  }

  clearCache(): void {
    this.cache.clear();
  }

  onRotation(secretName: string, listener: (event: SecretRotationEvent) => void): void {
    const listeners = this.rotationListeners.get(secretName) || [];
    listeners.push(listener);
    this.rotationListeners.set(secretName, listeners);
  }

  async close(): Promise<void> {
    this.closed = true;
    this.cache.clear();
    this.rotationListeners.clear();
  }

  // Test helper methods
  reset(): void {
    this.closed = false;
    this.accessCallCount = 0;
    this.addVersionCallCount = 0;
    this.shouldFail = false;
    this.simulateTimeout = false;
    this.secrets.clear();
    this.cache.clear();
    this.rotationListeners.clear();
  }

  setSecret(secretName: string, payload: string, versionId: string = '1'): void {
    this.secrets.set(secretName, [{
      versionId,
      secretName,
      payload,
      createdAt: new Date(),
      enabled: true
    }]);
  }

  simulateRotation(secretName: string, newPayload: string): void {
    const versions = this.secrets.get(secretName) || [];
    const oldVersion = versions[versions.length - 1];
    
    const newVersion: SecretVersion = {
      versionId: `${versions.length + 1}`,
      secretName,
      payload: newPayload,
      createdAt: new Date(),
      enabled: true
    };
    versions.push(newVersion);
    this.secrets.set(secretName, versions);

    // Notify listeners
    const listeners = this.rotationListeners.get(secretName) || [];
    const event: SecretRotationEvent = {
      secretName,
      oldVersionId: oldVersion.versionId,
      newVersionId: newVersion.versionId,
      rotatedAt: new Date(),
      status: 'success'
    };

    for (const listener of listeners) {
      try {
        listener(event);
      } catch (error) {
        // Ignore listener errors
      }
    }
  }

  private validateState(): void {
    if (this.closed) {
      throw new EncryptionError(
        'Secret Manager client has been closed',
        EncryptionErrorType.SECRET_MANAGER_ERROR
      );
    }
  }
}

// ===== Mock Logger =====

export class MockLogger implements EncryptionLogger {
  public debugCalls: Array<{ message: string; context?: Record<string, unknown> }> = [];
  public infoCalls: Array<{ message: string; context?: Record<string, unknown> }> = [];
  public warnCalls: Array<{ message: string; context?: Record<string, unknown> }> = [];
  public errorCalls: Array<{ message: string; error?: Error; context?: Record<string, unknown> }> = [];
  public auditCalls: AuditLogEntry[] = [];

  debug(message: string, context?: Record<string, unknown>): void {
    this.debugCalls.push({ message, context });
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.infoCalls.push({ message, context });
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.warnCalls.push({ message, context });
  }

  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    this.errorCalls.push({ message, error, context });
  }

  audit(entry: AuditLogEntry): void {
    this.auditCalls.push(entry);
  }

  reset(): void {
    this.debugCalls = [];
    this.infoCalls = [];
    this.warnCalls = [];
    this.errorCalls = [];
    this.auditCalls = [];
  }

  getLastAuditEntry(): AuditLogEntry | undefined {
    return this.auditCalls[this.auditCalls.length - 1];
  }

  getSuccessfulAuditEntries(): AuditLogEntry[] {
    return this.auditCalls.filter(entry => entry.success);
  }
}

// ===== Test Data Generation =====

export class TestDataGenerator {
  /**
   * Generate a test buffer of specified size
   */
  static generateBuffer(size: number = 100): Buffer {
    return Buffer.alloc(size, 0x41); // All 'A' characters
  }

  /**
   * Generate a test string of specified length
   */
  static generateString(length: number = 100): string {
    return 'A'.repeat(length);
  }

  /**
   * Generate test user PII data
   */
  static generateUserPii(): string {
    return JSON.stringify({
      name: 'John Doe',
      email: 'john.doe@example.com',
      ssn: '123-45-6789',
      dateOfBirth: '1990-01-01',
      address: '123 Main St, Anytown, USA'
    });
  }

  /**
   * Generate test financial data
   */
  static generateFinancialData(): string {
    return JSON.stringify({
      cardNumber: '4111111111111111',
      expiryDate: '12/25',
      cvv: '123',
      billingAddress: '123 Main St, Anytown, USA',
      amount: 100.00,
      currency: 'USD'
    });
  }

  /**
   * Generate test API key
   */
  static generateApiKey(): string {
    return 'sk-test-' + this.generateString(32);
  }

  /**
   * Generate test OAuth signing key
   */
  static generateOAuthSigningKey(): string {
    return 'oauth-signing-key-' + this.generateString(64);
  }

  /**
   * Generate test database credentials
   */
  static generateDbCredentials(): string {
    return JSON.stringify({
      username: 'admin',
      password: 'super-secret-password',
      host: 'db.example.com',
      port: 5432,
      database: 'casper_db'
    });
  }

  /**
   * Generate test encryption service config
   */
  static generateConfig(overrides: Partial<EncryptionServiceConfig> = {}): EncryptionServiceConfig {
    return {
      environment: 'test',
      kms: {
        projectId: 'test-project',
        location: 'global',
        keyRings: {
          [DataClassification.USER_DATA]: {
            name: 'user-data-keyring',
            resourceId: 'projects/test-project/locations/global/keyRings/casper-test-user-data-keyring',
            location: 'global',
            dataClassification: DataClassification.USER_DATA,
            complianceFrameworks: [ComplianceFramework.GDPR, ComplianceFramework.CCPA],
            defaultCryptoKey: 'user-pii-key'
          },
          [DataClassification.FINANCIAL_DATA]: {
            name: 'financial-data-keyring',
            resourceId: 'projects/test-project/locations/global/keyRings/casper-test-financial-data-keyring',
            location: 'global',
            dataClassification: DataClassification.FINANCIAL_DATA,
            complianceFrameworks: [ComplianceFramework.PCI_DSS, ComplianceFramework.SOX],
            defaultCryptoKey: 'payment-key'
          },
          [DataClassification.API_KEYS]: {
            name: 'api-keys-keyring',
            resourceId: 'projects/test-project/locations/global/keyRings/casper-test-api-keys-keyring',
            location: 'global',
            dataClassification: DataClassification.API_KEYS,
            complianceFrameworks: [ComplianceFramework.SOC2],
            defaultCryptoKey: 'api-credential-key'
          },
          [DataClassification.GENERAL]: {
            name: 'general-keyring',
            resourceId: 'projects/test-project/locations/global/keyRings/casper-test-general-keyring',
            location: 'global',
            dataClassification: DataClassification.GENERAL,
            complianceFrameworks: [],
            defaultCryptoKey: 'general-key'
          }
        },
        envelopeEncryptionEnabled: true,
        dekKekResourceId: 'projects/test-project/locations/global/keyRings/casper-test-dek-kek-keyring/cryptoKeys/dek-kek',
        requestTimeout: 5000,
        maxRetries: 0,
        retryDelay: 100
      },
      secrets: {
        projectId: 'test-project',
        secretPrefix: 'casper-test',
        enableCaching: false,
        cacheTtl: 60000,
        maxCacheSize: 100,
        enableRotationHandling: false,
        rotationCheckInterval: 60000,
        requestTimeout: 5000,
        maxRetries: 0,
        retryDelay: 100
      },
      debugLogging: true,
      auditLogging: false,
      ...overrides
    };
  }
}

// ===== Helper Functions =====

/**
 * Create a mock KMS client instance
 */
export function createMockKmsClient(): MockKmsClient {
  return new MockKmsClient();
}

/**
 * Create a mock Secret Manager client instance
 */
export function createMockSecretManagerClient(): MockSecretManagerClient {
  return new MockSecretManagerClient();
}

/**
 * Create a mock logger instance
 */
export function createMockLogger(): MockLogger {
  return new MockLogger();
}
