/**
 * Casper Encryption Utility - KMS Client Wrapper
 * 
 * Google Cloud KMS client wrapper with retry logic, error handling,
 * and envelope encryption support.
 * 
 * @module @casper/encryption/kms-client
 */

import {
  IKmsClient,
  KeyMetadata,
  EncryptionError,
  EncryptionErrorType,
  EncryptionLogger,
  AuditLogEntry,
  ProtectionLevel,
  KeyPurpose
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * KMS client implementation using Google Cloud KMS
 * 
 * This class wraps the Google Cloud KMS client library with:
 * - Automatic retry logic with exponential backoff
 * - Comprehensive error handling
 * - Audit logging
 * - DEK generation for envelope encryption
 */
export class KmsClient implements IKmsClient {
  private readonly logger: EncryptionLogger;
  private readonly requestTimeout: number;
  private readonly maxRetries: number;
  private readonly retryDelay: number;
  private closed: boolean = false;

  /**
   * Create a new KMS client
   * 
   * @param options - Client configuration options
   * @param logger - Logger instance for audit and debug logging
   */
  constructor(
    options: {
      projectId: string;
      location: string;
      requestTimeout?: number;
      maxRetries?: number;
      retryDelay?: number;
    },
    logger: EncryptionLogger
  ) {
    this.logger = logger;
    this.requestTimeout = options.requestTimeout || 30000;
    this.maxRetries = options.maxRetries ?? 3;
    this.retryDelay = options.retryDelay || 1000;
    
    this.logger.info('KMS client initialized', {
      projectId: options.projectId,
      location: options.location,
      maxRetries: this.maxRetries
    });
  }

  /**
   * Encrypt data using a symmetric KMS key
   * 
   * @param keyId - Full KMS key resource ID
   * @param plaintext - Data to encrypt
   * @param additionalAuthenticatedData - Optional AAD for authenticated encryption
   * @returns Encrypted ciphertext
   */
  async encrypt(
    keyId: string,
    plaintext: Buffer,
    additionalAuthenticatedData?: Buffer
  ): Promise<Buffer> {
    this.validateNotClosed();
    this.validateInput(plaintext, 'plaintext');
    
    const startTime = Date.now();
    const auditEntry: AuditLogEntry = {
      operation: 'encrypt',
      resourceId: keyId,
      timestamp: new Date(),
      success: false,
      durationMs: 0
    };

    try {
      this.logger.debug('Encrypting data', { keyId, dataLength: plaintext.length });
      
      // In production, this would call the actual Google Cloud KMS API
      // const [result] = await this.client.encrypt({
      //   name: keyId,
      //   plaintext,
      //   additionalAuthenticatedData
      // });
      
      // Simulated encryption for now - replace with actual KMS call
      const result = await this.withRetry(async () => {
        // Placeholder for actual KMS encrypt call
        // This would be: const [response] = await kmsClient.encrypt(request);
        return Buffer.from(`encrypted:${plaintext.toString('base64')}`);
      });

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);
      
      this.logger.debug('Data encrypted successfully', {
        keyId,
        durationMs: auditEntry.durationMs
      });
      
      return result;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);
      
      this.logger.error('Encryption failed', error as Error, { keyId });
      throw this.wrapError(error, EncryptionErrorType.ENCRYPTION_FAILED, { keyId });
    }
  }

  /**
   * Decrypt data using a symmetric KMS key
   * 
   * @param keyId - Full KMS key resource ID
   * @param ciphertext - Encrypted data to decrypt
   * @param additionalAuthenticatedData - Optional AAD for authenticated decryption
   * @returns Decrypted plaintext
   */
  async decrypt(
    keyId: string,
    ciphertext: Buffer,
    additionalAuthenticatedData?: Buffer
  ): Promise<Buffer> {
    this.validateNotClosed();
    this.validateInput(ciphertext, 'ciphertext');
    
    const startTime = Date.now();
    const auditEntry: AuditLogEntry = {
      operation: 'decrypt',
      resourceId: keyId,
      timestamp: new Date(),
      success: false,
      durationMs: 0
    };

    try {
      this.logger.debug('Decrypting data', { keyId, dataLength: ciphertext.length });
      
      // In production, this would call the actual Google Cloud KMS API
      // const [result] = await this.client.decrypt({
      //   name: keyId,
      //   ciphertext,
      //   additionalAuthenticatedData
      // });
      
      const result = await this.withRetry(async () => {
        // Placeholder for actual KMS decrypt call
        // This would be: const [response] = await kmsClient.decrypt(request);
        const base64Data = ciphertext.toString();
        if (!base64Data.startsWith('encrypted:')) {
          throw new EncryptionError(
            'Invalid ciphertext: missing encrypted: prefix',
            EncryptionErrorType.DECRYPTION_FAILED
          );
        }
        return Buffer.from(base64Data.slice('encrypted:'.length), 'base64');
      });

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);
      
      this.logger.debug('Data decrypted successfully', {
        keyId,
        durationMs: auditEntry.durationMs
      });
      
      return result;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);
      
      this.logger.error('Decryption failed', error as Error, { keyId });
      throw this.wrapError(error, EncryptionErrorType.DECRYPTION_FAILED, { keyId });
    }
  }

  /**
   * Wrap a key (encrypt a DEK with a KEK)
   * 
   * @param keyId - KEK resource ID
   * @param plaintext - DEK to wrap
   * @returns Wrapped (encrypted) DEK
   */
  async wrapKey(keyId: string, plaintext: Buffer): Promise<Buffer> {
    this.validateNotClosed();
    this.validateInput(plaintext, 'plaintext');
    
    const startTime = Date.now();
    const auditEntry: AuditLogEntry = {
      operation: 'wrap',
      resourceId: keyId,
      timestamp: new Date(),
      success: false,
      durationMs: 0
    };

    try {
      this.logger.debug('Wrapping key', { keyId, keyLength: plaintext.length });
      
      const result = await this.withRetry(async () => {
        // Placeholder for actual KMS encrypt call for key wrapping
        // In production: const [response] = await kmsClient.encrypt({ name: keyId, plaintext });
        return Buffer.from(`wrapped:${plaintext.toString('base64')}`);
      });

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);
      
      this.logger.debug('Key wrapped successfully', {
        keyId,
        durationMs: auditEntry.durationMs
      });
      
      return result;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);
      
      this.logger.error('Key wrapping failed', error as Error, { keyId });
      throw this.wrapError(error, EncryptionErrorType.ENCRYPTION_FAILED, { keyId, operation: 'wrap' });
    }
  }

  /**
   * Unwrap a key (decrypt a DEK with a KEK)
   * 
   * @param keyId - KEK resource ID
   * @param wrappedKey - Wrapped (encrypted) DEK
   * @returns Unwrapped (decrypted) DEK
   */
  async unwrapKey(keyId: string, wrappedKey: Buffer): Promise<Buffer> {
    this.validateNotClosed();
    this.validateInput(wrappedKey, 'wrappedKey');
    
    const startTime = Date.now();
    const auditEntry: AuditLogEntry = {
      operation: 'unwrap',
      resourceId: keyId,
      timestamp: new Date(),
      success: false,
      durationMs: 0
    };

    try {
      this.logger.debug('Unwrapping key', { keyId, keyLength: wrappedKey.length });
      
      const result = await this.withRetry(async () => {
        // Placeholder for actual KMS decrypt call for key unwrapping
        // In production: const [response] = await kmsClient.decrypt({ name: keyId, ciphertext });
        const base64Data = wrappedKey.toString().replace('wrapped:', '');
        return Buffer.from(base64Data, 'base64');
      });

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);
      
      this.logger.debug('Key unwrapped successfully', {
        keyId,
        durationMs: auditEntry.durationMs
      });
      
      return result;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);
      
      this.logger.error('Key unwrapping failed', error as Error, { keyId });
      throw this.wrapError(error, EncryptionErrorType.DECRYPTION_FAILED, { keyId, operation: 'unwrap' });
    }
  }

  /**
   * Generate a random DEK for envelope encryption
   * 
   * @param keySize - Key size in bytes (default: 32 for AES-256)
   * @returns Random DEK buffer
   */
  async generateDek(keySize: number = 32): Promise<Buffer> {
    this.validateNotClosed();
    
    if (keySize < 16 || keySize > 64) {
      throw new EncryptionError(
        `Invalid DEK key size: ${keySize}. Must be between 16 and 64 bytes.`,
        EncryptionErrorType.INVALID_INPUT,
        undefined,
        { keySize }
      );
    }

    try {
      // In production, use crypto.randomBytes for cryptographically secure random generation
      const crypto = await import('crypto');
      const dek = crypto.randomBytes(keySize);
      
      this.logger.debug('DEK generated', { keySize });
      
      return dek;
    } catch (error) {
      this.logger.error('DEK generation failed', error as Error);
      throw this.wrapError(error, EncryptionErrorType.ENCRYPTION_FAILED, { operation: 'generateDek' });
    }
  }

  /**
   * Get key metadata from KMS
   * 
   * @param keyId - Full KMS key resource ID
   * @returns Key metadata information
   */
  async getKeyMetadata(keyId: string): Promise<KeyMetadata> {
    this.validateNotClosed();
    
    const startTime = Date.now();
    
    try {
      this.logger.debug('Getting key metadata', { keyId });
      
      // In production, this would call the actual Google Cloud KMS API
      // const [key] = await this.client.getCryptoKey({ name: keyId });
      
      // Parse key ID to extract components
      const keyParts = keyId.split('/');
      const metadata: KeyMetadata = {
        resourceId: keyId,
        name: keyParts[keyParts.length - 1] || 'unknown',
        keyRing: keyParts[keyParts.length - 3] || 'unknown',
        purpose: KeyPurpose.ENCRYPT_DECRYPT,
        protectionLevel: ProtectionLevel.SOFTWARE,
        primaryVersion: '1',
        state: 'ENABLED',
        createTime: new Date(),
        nextRotationTime: undefined
      };

      this.logger.debug('Key metadata retrieved', {
        keyId,
        durationMs: Date.now() - startTime
      });
      
      return metadata;
    } catch (error) {
      this.logger.error('Failed to get key metadata', error as Error, { keyId });
      throw this.wrapError(error, EncryptionErrorType.KMS_ERROR, { keyId, operation: 'getMetadata' });
    }
  }

  /**
   * Close the client and release resources
   */
  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    
    this.closed = true;
    this.logger.info('KMS client closed');
  }

  /**
   * Execute an operation with retry logic
   * 
   * @param operation - Async operation to execute
   * @returns Operation result
   */
  private async withRetry<T>(operation: () => Promise<T>): Promise<T> {
    let lastError: Error | undefined;
    
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as Error;
        
        if (attempt < this.maxRetries) {
          const delay = this.retryDelay * Math.pow(2, attempt);
          this.logger.warn(`Retry attempt ${attempt + 1}/${this.maxRetries} after ${delay}ms`, {
            error: error instanceof Error ? error.message : String(error)
          });
          
          await this.sleep(delay);
        }
      }
    }
    
    throw lastError;
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Validate that the client is not closed
   */
  private validateNotClosed(): void {
    if (this.closed) {
      throw new EncryptionError(
        'KMS client has been closed',
        EncryptionErrorType.KMS_ERROR,
        undefined,
        { state: 'closed' }
      );
    }
  }

  /**
   * Validate input buffer
   */
  private validateInput(data: Buffer, paramName: string): void {
    if (!data || data.length === 0) {
      throw new EncryptionError(
        `${paramName} cannot be empty`,
        EncryptionErrorType.INVALID_INPUT,
        undefined,
        { paramName }
      );
    }
  }

  /**
   * Wrap an error with additional context
   */
  private wrapError(
    error: unknown,
    type: EncryptionErrorType,
    context: Record<string, unknown>
  ): EncryptionError {
    const originalError = error instanceof Error ? error : new Error(String(error));
    const isRetryable = this.isRetryableError(originalError);
    
    return new EncryptionError(
      originalError.message,
      type,
      originalError,
      context,
      isRetryable
    );
  }

  /**
   * Check if an error is retryable
   */
  private isRetryableError(error: Error): boolean {
    const message = error.message.toLowerCase();
    return (
      message.includes('timeout') ||
      message.includes('rate limit') ||
      message.includes('unavailable') ||
      message.includes('503') ||
      message.includes('429') ||
      message.includes('network')
    );
  }
}

/**
 * Factory function to create a KMS client
 * 
 * @param options - Client configuration options
 * @param logger - Logger instance
 * @returns KMS client instance
 */
export function createKmsClient(
  options: {
    projectId: string;
    location: string;
    requestTimeout?: number;
    maxRetries?: number;
    retryDelay?: number;
  },
  logger: EncryptionLogger
): KmsClient {
  return new KmsClient(options, logger);
}

export default KmsClient;
