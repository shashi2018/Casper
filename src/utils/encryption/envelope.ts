/**
 * Casper Encryption Utility - Envelope Encryption
 * 
 * Implements envelope encryption patterns using DEK (Data Encryption Keys)
 * and KEK (Key Encryption Keys) for enhanced security and key management.
 * 
 * @module @casper/encryption/envelope
 */

import {
  EnvelopeEncryptionResult,
  EnvelopeDecryptionResult,
  DataClassification,
  EncryptionError,
  EncryptionErrorType,
  EncryptionLogger,
  IKmsClient,
  AuditLogEntry
} from './types';

// Shim for Buffer when @types/node is not available
declare const Buffer: {
  from(data: string | Buffer, encoding?: string): Buffer;
  alloc(size: number): Buffer;
  concat(buffers: Buffer[], totalLength?: number): Buffer;
};

/**
 * Envelope encryption header constants
 */
const HEADER_VERSION = 0x01;
const HEADER_SIZE = 33; // version(1) + dek_length(2) + iv_length(1) + iv(12) + auth_tag_length(1) + auth_tag(16)

/**
 * Envelope encryption implementation
 * 
 * Envelope encryption workflow:
 * 1. Generate a random DEK (Data Encryption Key)
 * 2. Encrypt the data with the DEK using AES-256-GCM
 * 3. Encrypt (wrap) the DEK with the KEK from KMS
 * 4. Store the encrypted DEK alongside the encrypted data
 * 
 * Decryption workflow:
 * 1. Extract the encrypted DEK from the envelope
 * 2. Decrypt (unwrap) the DEK with the KEK from KMS
 * 3. Decrypt the data with the DEK
 */
export class EnvelopeEncryption {
  private readonly kmsClient: IKmsClient;
  private readonly logger: EncryptionLogger;
  private readonly dekKeySize: number;

  /**
   * Create a new envelope encryption instance
   * 
   * @param kmsClient - KMS client for key wrapping/unwrapping
   * @param logger - Logger instance
   * @param dekKeySize - DEK key size in bytes (default: 32 for AES-256)
   */
  constructor(
    kmsClient: IKmsClient,
    logger: EncryptionLogger,
    dekKeySize: number = 32
  ) {
    this.kmsClient = kmsClient;
    this.logger = logger;
    this.dekKeySize = dekKeySize;
    
    this.logger.info('Envelope encryption initialized', { dekKeySize });
  }

  /**
   * Encrypt data using envelope encryption pattern
   * 
   * @param kekResourceId - KEK resource ID for wrapping the DEK
   * @param plaintext - Data to encrypt
   * @param dataClassification - Data classification for audit logging
   * @param additionalContext - Additional context for audit logging
   * @returns Envelope encryption result with encrypted data and DEK
   */
  async encrypt(
    kekResourceId: string,
    plaintext: Buffer | string,
    dataClassification: DataClassification,
    additionalContext?: Record<string, string>
  ): Promise<EnvelopeEncryptionResult> {
    const startTime = Date.now();
    const auditEntry: AuditLogEntry = {
      operation: 'encrypt',
      dataClassification,
      resourceId: kekResourceId,
      timestamp: new Date(),
      success: false,
      durationMs: 0,
      context: additionalContext
    };

    try {
      const plaintextBuffer = typeof plaintext === 'string' 
        ? Buffer.from(plaintext, 'utf8') 
        : plaintext;

      this.logger.debug('Starting envelope encryption', {
        kekResourceId,
        dataLength: plaintextBuffer.length,
        dataClassification
      });

      // Step 1: Generate a random DEK
      const dek = await this.kmsClient.generateDek(this.dekKeySize);
      
      // Step 2: Generate a random IV for AES-GCM
      const iv = await this.generateIv(12); // 12 bytes is standard for GCM
      
      // Step 3: Encrypt the data with the DEK using AES-256-GCM
      const { ciphertext, authTag } = await this.encryptWithAesGcm(plaintextBuffer, dek, iv);
      
      // Step 4: Wrap the DEK with the KEK
      const encryptedDek = await this.kmsClient.wrapKey(kekResourceId, dek);
      
      // Step 5: Clear the DEK from memory (security best practice)
      this.clearBuffer(dek);

      const result: EnvelopeEncryptionResult = {
        encryptedData: ciphertext.toString('base64'),
        encryptedDek: encryptedDek.toString('base64'),
        dekIdentifier: `dek-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        kekResourceId,
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        timestamp: new Date(),
        dataClassification
      };

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.debug('Envelope encryption completed', {
        kekResourceId,
        dataLength: plaintextBuffer.length,
        durationMs: auditEntry.durationMs
      });

      return result;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.error('Envelope encryption failed', error as Error, {
        kekResourceId,
        dataClassification
      });

      throw new EncryptionError(
        `Envelope encryption failed: ${error instanceof Error ? error.message : String(error)}`,
        EncryptionErrorType.ENCRYPTION_FAILED,
        error instanceof Error ? error : undefined,
        { kekResourceId, dataClassification }
      );
    }
  }

  /**
   * Decrypt data using envelope encryption pattern
   * 
   * @param kekResourceId - KEK resource ID for unwrapping the DEK
   * @param envelopeResult - Envelope encryption result from encrypt()
   * @returns Decrypted plaintext
   */
  async decrypt(
    kekResourceId: string,
    envelopeResult: EnvelopeEncryptionResult
  ): Promise<EnvelopeDecryptionResult> {
    const startTime = Date.now();
    const auditEntry: AuditLogEntry = {
      operation: 'decrypt',
      dataClassification: envelopeResult.dataClassification,
      resourceId: kekResourceId,
      timestamp: new Date(),
      success: false,
      durationMs: 0
    };

    try {
      this.logger.debug('Starting envelope decryption', {
        kekResourceId,
        dataClassification: envelopeResult.dataClassification
      });

      // Step 1: Unwrap the DEK with the KEK
      const encryptedDek = Buffer.from(envelopeResult.encryptedDek, 'base64');
      const dek = await this.kmsClient.unwrapKey(kekResourceId, encryptedDek);

      // Step 2: Parse the IV and auth tag
      const iv = Buffer.from(envelopeResult.iv, 'base64');
      const authTag = Buffer.from(envelopeResult.authTag, 'base64');
      const ciphertext = Buffer.from(envelopeResult.encryptedData, 'base64');

      // Step 3: Decrypt the data with the DEK
      const plaintext = await this.decryptWithAesGcm(ciphertext, dek, iv, authTag);

      // Step 4: Clear the DEK from memory (security best practice)
      this.clearBuffer(dek);

      const result: EnvelopeDecryptionResult = {
        plaintext,
        kekResourceId,
        timestamp: new Date()
      };

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.debug('Envelope decryption completed', {
        kekResourceId,
        dataLength: plaintext.length,
        durationMs: auditEntry.durationMs
      });

      return result;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.error('Envelope decryption failed', error as Error, {
        kekResourceId
      });

      throw new EncryptionError(
        `Envelope decryption failed: ${error instanceof Error ? error.message : String(error)}`,
        EncryptionErrorType.DECRYPTION_FAILED,
        error instanceof Error ? error : undefined,
        { kekResourceId }
      );
    }
  }

  /**
   * Create a serialized envelope containing encrypted data and metadata
   * 
   * The envelope format is:
   * [version(1)] [dek_length(2)] [encrypted_dek(N)] [iv_length(1)] [iv(12)] [auth_tag_length(1)] [auth_tag(16)] [encrypted_data(M)]
   * 
   * @param kekResourceId - KEK resource ID
   * @param plaintext - Data to encrypt
   * @param dataClassification - Data classification
   * @returns Serialized envelope as Buffer
   */
  async createSerializedEnvelope(
    kekResourceId: string,
    plaintext: Buffer | string,
    dataClassification: DataClassification
  ): Promise<Buffer> {
    const result = await this.encrypt(kekResourceId, plaintext, dataClassification);
    
    // Build the serialized envelope
    const encryptedDek = Buffer.from(result.encryptedDek, 'base64');
    const iv = Buffer.from(result.iv, 'base64');
    const authTag = Buffer.from(result.authTag, 'base64');
    const encryptedData = Buffer.from(result.encryptedData, 'base64');

    // Calculate total size
    const totalSize = HEADER_SIZE + encryptedDek.length + encryptedData.length;
    const envelope = Buffer.alloc(totalSize);
    
    let offset = 0;
    
    // Version byte
    envelope.writeUInt8(HEADER_VERSION, offset);
    offset += 1;
    
    // DEK length (2 bytes)
    envelope.writeUInt16BE(encryptedDek.length, offset);
    offset += 2;
    
    // Encrypted DEK
    encryptedDek.copy(envelope, offset);
    offset += encryptedDek.length;
    
    // IV length (1 byte)
    envelope.writeUInt8(iv.length, offset);
    offset += 1;
    
    // IV
    iv.copy(envelope, offset);
    offset += iv.length;
    
    // Auth tag length (1 byte)
    envelope.writeUInt8(authTag.length, offset);
    offset += 1;
    
    // Auth tag
    authTag.copy(envelope, offset);
    offset += authTag.length;
    
    // Encrypted data
    encryptedData.copy(envelope, offset);

    return envelope;
  }

  /**
   * Parse a serialized envelope and decrypt the data
   * 
   * @param kekResourceId - KEK resource ID
   * @param envelope - Serialized envelope buffer
   * @param dataClassification - Data classification
   * @returns Decrypted plaintext
   */
  async parseAndDecryptEnvelope(
    kekResourceId: string,
    envelope: Buffer,
    dataClassification: DataClassification
  ): Promise<Buffer> {
    let offset = 0;
    
    // Read version
    const version = envelope.readUInt8(offset);
    offset += 1;
    
    if (version !== HEADER_VERSION) {
      throw new EncryptionError(
        `Unsupported envelope version: ${version}`,
        EncryptionErrorType.DECRYPTION_FAILED,
        undefined,
        { version }
      );
    }
    
    // Read DEK length
    const dekLength = envelope.readUInt16BE(offset);
    offset += 2;
    
    // Read encrypted DEK
    const encryptedDek = envelope.subarray(offset, offset + dekLength);
    offset += dekLength;
    
    // Read IV length
    const ivLength = envelope.readUInt8(offset);
    offset += 1;
    
    // Read IV
    const iv = envelope.subarray(offset, offset + ivLength);
    offset += ivLength;
    
    // Read auth tag length
    const authTagLength = envelope.readUInt8(offset);
    offset += 1;
    
    // Read auth tag
    const authTag = envelope.subarray(offset, offset + authTagLength);
    offset += authTagLength;
    
    // Read encrypted data
    const encryptedData = envelope.subarray(offset);

    // Build the envelope result
    const envelopeResult: EnvelopeEncryptionResult = {
      encryptedData: encryptedData.toString('base64'),
      encryptedDek: encryptedDek.toString('base64'),
      dekIdentifier: 'parsed',
      kekResourceId,
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      timestamp: new Date(),
      dataClassification
    };

    const result = await this.decrypt(kekResourceId, envelopeResult);
    return result.plaintext;
  }

  /**
   * Encrypt data using AES-256-GCM
   * 
   * @param plaintext - Data to encrypt
   * @param key - Encryption key (DEK)
   * @param iv - Initialization vector
   * @returns Ciphertext and authentication tag
   */
  private async encryptWithAesGcm(
    plaintext: Buffer,
    key: Buffer,
    iv: Buffer
  ): Promise<{ ciphertext: Buffer; authTag: Buffer }> {
    const crypto = await import('crypto');
    
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    
    let ciphertext = cipher.update(plaintext);
    ciphertext = Buffer.concat([ciphertext, cipher.final()]);
    
    const authTag = cipher.getAuthTag();
    
    return { ciphertext, authTag };
  }

  /**
   * Decrypt data using AES-256-GCM
   * 
   * @param ciphertext - Encrypted data
   * @param key - Decryption key (DEK)
   * @param iv - Initialization vector
   * @param authTag - Authentication tag
   * @returns Decrypted plaintext
   */
  private async decryptWithAesGcm(
    ciphertext: Buffer,
    key: Buffer,
    iv: Buffer,
    authTag: Buffer
  ): Promise<Buffer> {
    const crypto = await import('crypto');
    
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    
    let plaintext = decipher.update(ciphertext);
    plaintext = Buffer.concat([plaintext, decipher.final()]);
    
    return plaintext;
  }

  /**
   * Generate a random initialization vector
   * 
   * @param length - IV length in bytes
   * @returns Random IV buffer
   */
  private async generateIv(length: number): Promise<Buffer> {
    const crypto = await import('crypto');
    return crypto.randomBytes(length);
  }

  /**
   * Securely clear a buffer from memory
   * 
   * @param buffer - Buffer to clear
   */
  private clearBuffer(buffer: Buffer): void {
    if (buffer && buffer.length > 0) {
      buffer.fill(0);
    }
  }
}

/**
 * Factory function to create an envelope encryption instance
 * 
 * @param kmsClient - KMS client for key wrapping/unwrapping
 * @param logger - Logger instance
 * @param dekKeySize - DEK key size in bytes (default: 32)
 * @returns Envelope encryption instance
 */
export function createEnvelopeEncryption(
  kmsClient: IKmsClient,
  logger: EncryptionLogger,
  dekKeySize: number = 32
): EnvelopeEncryption {
  return new EnvelopeEncryption(kmsClient, logger, dekKeySize);
}

export default EnvelopeEncryption;
