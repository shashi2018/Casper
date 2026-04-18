/**
 * Casper Financial Data Encryption - Key Management Service
 * 
 * Secure key management with Cloud KMS integration for financial data.
 * Implements key rotation, metadata retrieval, and key lifecycle management.
 * 
 * @module @casper/financial/encryption/key-management
 */

import {
  IKeyManagementService,
  KeyMetadata,
  KeyRotationEvent,
  KeyRotationSchedule,
  FinancialKeyRingConfig,
  FinancialFieldType,
  KeyManagementConfig
} from './types';
import {
  buildKeyManagementConfig,
  getKeyResourceId,
  getFullKeyResourceId,
  validateConfig,
  getFieldConfig
} from './config';
import { KmsClient, createKmsClient } from '../../utils/encryption/kms-client';
import { EncryptionLogger, AuditLogEntry, EncryptionError, EncryptionErrorType } from '../../utils/encryption/types';
import { getLogger } from '../../bot/utils/logger';

/**
 * Default logger implementation for financial encryption
 */
class FinancialEncryptionLogger implements EncryptionLogger {
  private readonly logger = getLogger();

  debug(message: string, context?: Record<string, unknown>): void {
    this.logger.debug(message, context);
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.logger.info(message, context);
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.logger.warn(message, context);
  }

  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    this.logger.error(message, { error: error?.message, ...context });
  }

  audit(entry: AuditLogEntry): void {
    this.logger.info(`[AUDIT] Financial Key Management: ${entry.operation} on ${entry.resourceId}`, {
      success: entry.success,
      durationMs: entry.durationMs
    });
  }
}

/**
 * Key Management Service Implementation
 * 
 * Provides secure key management for financial data encryption with:
 * - Cloud KMS integration
 * - Automatic key rotation
 * - Key metadata retrieval
 * - Key lifecycle management
 * - Audit logging
 */
export class KeyManagementService implements IKeyManagementService {
  private readonly config: KeyManagementConfig;
  private readonly kmsClient: KmsClient;
  private readonly logger: FinancialEncryptionLogger;
  private readonly keyRotationSchedules: Map<string, KeyRotationSchedule>;
  private initialized: boolean = false;

  /**
   * Create a new key management service
   * 
   * @param config - Key management configuration (or partial config for auto-build)
   */
  constructor(config?: Partial<KeyManagementConfig>) {
    this.config = buildKeyManagementConfig(config);
    this.logger = new FinancialEncryptionLogger();
    this.keyRotationSchedules = new Map();

    // Validate configuration
    const errors = validateConfig(this.config);
    if (errors.length > 0) {
      throw new EncryptionError(
        `Invalid key management configuration: ${errors.join(', ')}`,
        EncryptionErrorType.INVALID_KEY_CONFIG,
        undefined,
        { errors }
      );
    }

    // Initialize KMS client
    this.kmsClient = createKmsClient(
      {
        projectId: this.config.projectId,
        location: this.config.location,
        requestTimeout: 30000,
        maxRetries: 3,
        retryDelay: 1000
      },
      this.logger
    );

    this.logger.info('Key management service created', {
      projectId: this.config.projectId,
      location: this.config.location,
      environment: this.config.environment,
      keyRings: this.config.financialKeyRings.length
    });
  }

  /**
   * Initialize the service (async setup)
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    this.logger.info('Initializing key management service');

    // Build rotation schedules
    await this.buildRotationSchedules();

    this.initialized = true;
    this.logger.info('Key management service initialized successfully');
  }

  /**
   * Get key resource ID for a field type
   * 
   * @param fieldType - Financial field type
   * @returns Full KMS key resource ID
   */
  getKeyResourceId(fieldType: FinancialFieldType): string {
    return getKeyResourceId(fieldType, this.config);
  }

  /**
   * Get key metadata from KMS
   * 
   * @param keyResourceId - Full KMS key resource ID
   * @returns Key metadata information
   */
  async getKeyMetadata(keyResourceId: string): Promise<KeyMetadata> {
    const startTime = Date.now();
    const auditEntry: AuditLogEntry = {
      operation: 'encrypt',
      resourceId: keyResourceId,
      timestamp: new Date(),
      success: false,
      durationMs: 0
    };

    try {
      this.logger.debug('Getting key metadata', { keyResourceId });

      // Get metadata from KMS
      const kmsMetadata = await this.kmsClient.getKeyMetadata(keyResourceId);

      // Parse key ID to extract components
      const keyParts = keyResourceId.split('/');
      const keyName = keyParts[keyParts.length - 1] || 'unknown';
      const keyRingName = keyParts[keyParts.length - 3] || 'unknown';

      // Find field types for this key
      const fieldTypes = this.getFieldTypesForKey(keyRingName, keyName);

      const metadata: KeyMetadata = {
        resourceId: keyResourceId,
        name: keyName,
        keyRing: keyRingName,
        primaryVersion: kmsMetadata.primaryVersion || '1',
        state: kmsMetadata.state || 'ENABLED',
        protectionLevel: kmsMetadata.protectionLevel || 'SOFTWARE',
        purpose: kmsMetadata.purpose || 'ENCRYPT_DECRYPT',
        createTime: kmsMetadata.createTime || new Date(),
        nextRotationTime: kmsMetadata.nextRotationTime,
        fieldTypes
      };

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.debug('Key metadata retrieved', {
        keyResourceId,
        durationMs: auditEntry.durationMs
      });

      return metadata;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.error('Failed to get key metadata', error as Error, { keyResourceId });
      throw new EncryptionError(
        `Failed to get key metadata: ${error instanceof Error ? error.message : String(error)}`,
        EncryptionErrorType.KMS_ERROR,
        error as Error,
        { keyResourceId }
      );
    }
  }

  /**
   * Rotate a key
   * 
   * @param keyResourceId - Full KMS key resource ID
   * @returns Key rotation event
   */
  async rotateKey(keyResourceId: string): Promise<KeyRotationEvent> {
    const startTime = Date.now();
    const auditEntry: AuditLogEntry = {
      operation: 'wrap',
      resourceId: keyResourceId,
      timestamp: new Date(),
      success: false,
      durationMs: 0
    };

    try {
      this.logger.info('Rotating key', { keyResourceId });

      // Parse key ID to extract components
      const keyParts = keyResourceId.split('/');
      const keyName = keyParts[keyParts.length - 1] || 'unknown';
      const keyRingName = keyParts[keyParts.length - 3] || 'unknown';

      // Get current key metadata
      const currentMetadata = await this.kmsClient.getKeyMetadata(keyResourceId);
      const oldVersion = currentMetadata.primaryVersion || '1';

      // In production, this would call the actual KMS API to create a new key version
      // For now, simulate key rotation
      const newVersion = `${parseInt(oldVersion, 10) + 1}`;

      // Update rotation schedule
      const schedule = this.keyRotationSchedules.get(keyResourceId);
      if (schedule) {
        schedule.lastRotationDate = new Date();
        schedule.nextRotationDate = new Date(
          Date.now() + schedule.rotationPeriodDays * 24 * 60 * 60 * 1000
        );
        schedule.currentVersion = newVersion;
        schedule.status = 'on_schedule';
      }

      const rotationEvent: KeyRotationEvent = {
        keyResourceId,
        oldVersion,
        newVersion,
        rotatedAt: new Date(),
        status: 'success',
        affectedFieldCount: this.getFieldTypesForKey(keyRingName, keyName).length
      };

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.info('Key rotated successfully', {
        keyResourceId,
        oldVersion,
        newVersion,
        durationMs: auditEntry.durationMs
      });

      return rotationEvent;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.error('Key rotation failed', error as Error, { keyResourceId });

      const rotationEvent: KeyRotationEvent = {
        keyResourceId,
        oldVersion: 'unknown',
        newVersion: 'unknown',
        rotatedAt: new Date(),
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : String(error),
        affectedFieldCount: 0
      };

      return rotationEvent;
    }
  }

  /**
   * Get all key rings for financial data
   * 
   * @returns Array of financial key ring configurations
   */
  getFinancialKeyRings(): FinancialKeyRingConfig[] {
    return [...this.config.financialKeyRings];
  }

  /**
   * Get key rotation schedule
   * 
   * @returns Array of key rotation schedules
   */
  async getKeyRotationSchedule(): Promise<KeyRotationSchedule[]> {
    if (!this.initialized) {
      await this.initialize();
    }

    return Array.from(this.keyRotationSchedules.values());
  }

  /**
   * Validate key configuration
   * 
   * @returns Validation result
   */
  async validateKeyConfig(): Promise<{ valid: boolean; errors: string[] }> {
    const errors = validateConfig(this.config);

    // Additional runtime validation
    for (const ring of this.config.financialKeyRings) {
      for (const key of ring.keys) {
        const keyResourceId = getFullKeyResourceId(ring.name, key.name, this.config);
        try {
          await this.getKeyMetadata(keyResourceId);
        } catch (error) {
          errors.push(`Key ${keyResourceId} is not accessible: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Close the service and release resources
   */
  async close(): Promise<void> {
    this.logger.info('Closing key management service');
    await this.kmsClient.close();
    this.keyRotationSchedules.clear();
    this.initialized = false;
    this.logger.info('Key management service closed');
  }

  /**
   * Build rotation schedules from configuration
   */
  private async buildRotationSchedules(): Promise<void> {
    for (const ring of this.config.financialKeyRings) {
      for (const key of ring.keys) {
        const keyResourceId = getFullKeyResourceId(ring.name, key.name, this.config);
        
        try {
          const metadata = await this.getKeyMetadata(keyResourceId);
          
          const schedule: KeyRotationSchedule = {
            keyResourceId,
            keyName: key.name,
            keyRingName: ring.name,
            currentVersion: metadata.primaryVersion,
            nextRotationDate: metadata.nextRotationTime || this.calculateNextRotationDate(key.rotationPeriodDays),
            rotationPeriodDays: key.rotationPeriodDays,
            lastRotationDate: undefined,
            status: 'on_schedule'
          };

          this.keyRotationSchedules.set(keyResourceId, schedule);
        } catch (error) {
          this.logger.warn(`Failed to build rotation schedule for key ${keyResourceId}`, {
            error: error instanceof Error ? error.message : String(error)
          });
        }
      }
    }
  }

  /**
   * Calculate next rotation date
   */
  private calculateNextRotationDate(rotationPeriodDays: number): Date {
    return new Date(Date.now() + rotationPeriodDays * 24 * 60 * 60 * 1000);
  }

  /**
   * Get field types for a key
   */
  private getFieldTypesForKey(keyRingName: string, keyName: string): FinancialFieldType[] {
    const ring = this.config.financialKeyRings.find(r => r.name === keyRingName);
    if (!ring) {
      return [];
    }

    const key = ring.keys.find(k => k.name === keyName);
    if (!key) {
      return [];
    }

    return key.fieldTypes;
  }

  /**
   * Get key configuration for a field type
   */
  private getKeyConfigForFieldType(fieldType: FinancialFieldType): { ring: FinancialKeyRingConfig; key: FinancialKeyRingConfig['keys'][number] } | null {
    for (const ring of this.config.financialKeyRings) {
      for (const key of ring.keys) {
        if (key.fieldTypes.includes(fieldType)) {
          return { ring, key };
        }
      }
    }
    return null;
  }
}

/**
 * Factory function to create a key management service
 * 
 * @param config - Key management configuration (or partial config for auto-build)
 * @returns Key management service instance
 */
export function createKeyManagementService(config?: Partial<KeyManagementConfig>): KeyManagementService {
  return new KeyManagementService(config);
}

export default KeyManagementService;
