/**
 * Casper Financial Data Encryption - Transmission Security
 * 
 * Secure data transmission protocols including TLS enforcement,
 * request/response encryption, and secure API endpoint handling.
 * 
 * @module @casper/financial/encryption/transmission-security
 */

import {
  TransmissionSecurityConfig,
  EncryptedApiRequest,
  EncryptedApiResponse,
  FinancialEncryptionOptions,
  FinancialDecryptionOptions
} from './types';
import { buildTransmissionConfig } from './config';
import { FieldEncryptionService, createFieldEncryptionService } from './field-encryption';
import { KeyManagementConfig } from './types';
import { getLogger } from '../../bot/utils/logger';
import { EncryptionError, EncryptionErrorType } from '../../utils/encryption/types';

// Shim for Buffer when @types/node is not available
type BufferType = any;
declare const Buffer: {
  from(data: string | BufferType, encoding?: string): BufferType;
  alloc(size: number): BufferType;
  concat(buffers: BufferType[], totalLength?: number): BufferType;
};

/**
 * Transmission Security Service
 * 
 * Provides secure data transmission for financial data with:
 * - TLS version enforcement
 * - Request/response encryption
 * - Certificate validation
 * - Secure API endpoint handling
 */
export class TransmissionSecurityService {
  private readonly fieldEncryptionService: FieldEncryptionService;
  private readonly transmissionConfig: TransmissionSecurityConfig;
  private readonly logger = getLogger();
  private initialized: boolean = false;

  /**
   * Create a new transmission security service
   * 
   * @param keyManagementConfig - Key management configuration
   * @param transmissionConfig - Transmission configuration overrides
   */
  constructor(
    keyManagementConfig?: Partial<KeyManagementConfig>,
    transmissionConfig?: Partial<TransmissionSecurityConfig>
  ) {
    this.fieldEncryptionService = createFieldEncryptionService(keyManagementConfig);
    this.transmissionConfig = buildTransmissionConfig(transmissionConfig);

    this.logger.info('Transmission security service created', {
      minTlsVersion: this.transmissionConfig.minTlsVersion,
      requestEncryptionEnabled: this.transmissionConfig.requestEncryptionEnabled
    });
  }

  /**
   * Initialize the service
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    await this.fieldEncryptionService.initialize();
    this.initialized = true;
    this.logger.info('Transmission security service initialized');
  }

  /**
   * Validate TLS version from request
   * 
   * @param tlsVersion - TLS version string from request
   * @returns True if TLS version is acceptable
   */
  validateTlsVersion(tlsVersion: string): boolean {
    const minVersion = this.transmissionConfig.minTlsVersion;
    const versionMap: Record<string, number> = {
      '1.0': 10,
      '1.1': 11,
      '1.2': 12,
      '1.3': 13
    };

    const requestVersion = versionMap[tlsVersion] || 0;
    const minVersionNum = versionMap[minVersion] || 12;

    return requestVersion >= minVersionNum;
  }

  /**
   * Validate cipher suite
   * 
   * @param cipherSuite - Cipher suite string
   * @returns True if cipher suite is allowed
   */
  validateCipherSuite(cipherSuite: string): boolean {
    if (this.transmissionConfig.allowedCipherSuites.length === 0) {
      return true;
    }

    return this.transmissionConfig.allowedCipherSuites.some(
      allowed => cipherSuite.includes(allowed)
    );
  }

  /**
   * Encrypt an API request body
   * 
   * @param body - Request body to encrypt
   * @param requestId - Request ID for tracking
   * @param options - Encryption options
   * @returns Encrypted API request
   */
  async encryptRequest(
    body: Record<string, unknown> | string,
    requestId: string,
    options?: FinancialEncryptionOptions
  ): Promise<EncryptedApiRequest> {
    if (!this.initialized) {
      await this.initialize();
    }

    if (!this.transmissionConfig.requestEncryptionEnabled) {
      throw new EncryptionError(
        'Request encryption is disabled',
        EncryptionErrorType.ENCRYPTION_FAILED
      );
    }

    const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
    const bodyBuffer = Buffer.from(bodyStr, 'utf8');

    // Encrypt with envelope encryption for API transmission
    const result = await this.fieldEncryptionService.encryptField(
      bodyStr,
      'transaction_amount' as any, // Use a generic financial field type
      options
    );

    return {
      encryptedBody: result.ciphertext,
      encryptedDek: result.iv || '',
      requestId,
      timestamp: new Date(),
      keyResourceId: result.keyResourceId
    };
  }

  /**
   * Decrypt an API request body
   * 
   * @param encryptedRequest - Encrypted API request
   * @param options - Decryption options
   * @returns Decrypted request body
   */
  async decryptRequest(
    encryptedRequest: EncryptedApiRequest,
    options?: FinancialDecryptionOptions
  ): Promise<Record<string, unknown>> {
    if (!this.initialized) {
      await this.initialize();
    }

    const decrypted = await this.fieldEncryptionService.decryptField(
      {
        ciphertext: encryptedRequest.encryptedBody,
        iv: encryptedRequest.encryptedDek,
        keyVersion: '1',
        keyResourceId: encryptedRequest.keyResourceId,
        encryptionMode: 'standard' as any,
        fieldType: 'transaction_amount' as any,
        encryptedAt: encryptedRequest.timestamp,
        dataClassification: 'financial-data' as any
      },
      options
    );

    try {
      return JSON.parse(decrypted.plaintext);
    } catch {
      return { data: decrypted.plaintext };
    }
  }

  /**
   * Encrypt an API response body
   * 
   * @param body - Response body to encrypt
   * @param responseId - Response ID for tracking
   * @param options - Encryption options
   * @returns Encrypted API response
   */
  async encryptResponse(
    body: Record<string, unknown> | string,
    responseId: string,
    options?: FinancialEncryptionOptions
  ): Promise<EncryptedApiResponse> {
    if (!this.initialized) {
      await this.initialize();
    }

    if (!this.transmissionConfig.responseEncryptionEnabled) {
      throw new EncryptionError(
        'Response encryption is disabled',
        EncryptionErrorType.ENCRYPTION_FAILED
      );
    }

    const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);

    const result = await this.fieldEncryptionService.encryptField(
      bodyStr,
      'transaction_amount' as any,
      options
    );

    return {
      encryptedBody: result.ciphertext,
      encryptedDek: result.iv || '',
      responseId,
      timestamp: new Date(),
      keyResourceId: result.keyResourceId
    };
  }

  /**
   * Decrypt an API response body
   * 
   * @param encryptedResponse - Encrypted API response
   * @param options - Decryption options
   * @returns Decrypted response body
   */
  async decryptResponse(
    encryptedResponse: EncryptedApiResponse,
    options?: FinancialDecryptionOptions
  ): Promise<Record<string, unknown>> {
    if (!this.initialized) {
      await this.initialize();
    }

    const decrypted = await this.fieldEncryptionService.decryptField(
      {
        ciphertext: encryptedResponse.encryptedBody,
        iv: encryptedResponse.encryptedDek,
        keyVersion: '1',
        keyResourceId: encryptedResponse.keyResourceId,
        encryptionMode: 'standard' as any,
        fieldType: 'transaction_amount' as any,
        encryptedAt: encryptedResponse.timestamp,
        dataClassification: 'financial-data' as any
      },
      options
    );

    try {
      return JSON.parse(decrypted.plaintext);
    } catch {
      return { data: decrypted.plaintext };
    }
  }

  /**
   * Create middleware for Express.js to validate TLS
   * 
   * @returns Express middleware function
   */
  createTlsValidationMiddleware(): (req: any, res: any, next: () => void) => void {
    return (req: any, res: any, next: () => void) => {
      const tlsVersion = req.socket?.getProtocol?.() || req.connection?.cipher?.();
      
      if (tlsVersion && !this.validateTlsVersion(tlsVersion)) {
        return res.status(403).json({
          error: 'TLS version not supported',
          message: `Minimum TLS version ${this.transmissionConfig.minTlsVersion} required`
        });
      }

      next();
    };
  }

  /**
   * Create middleware for Express.js to validate cipher suite
   * 
   * @returns Express middleware function
   */
  createCipherValidationMiddleware(): (req: any, res: any, next: () => void) => void {
    return (req: any, res: any, next: () => void) => {
      const cipherSuite = req.socket?.getCipher?.();
      
      if (cipherSuite && !this.validateCipherSuite(cipherSuite.name)) {
        return res.status(403).json({
          error: 'Cipher suite not supported',
          message: 'The cipher suite used is not in the allowed list'
        });
      }

      next();
    };
  }

  /**
   * Generate security headers for API responses
   * 
   * @returns Security headers object
   */
  getSecurityHeaders(): Record<string, string> {
    return {
      'Strict-Transport-Security': `max-age=31536000; includeSubDomains`,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'X-XSS-Protection': '1; mode=block',
      'Content-Security-Policy': "default-src 'self'",
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'geolocation=(), microphone=(), camera=()'
    };
  }

  /**
   * Close the service and release resources
   */
  async close(): Promise<void> {
    this.logger.info('Closing transmission security service');
    await this.fieldEncryptionService.close();
    this.initialized = false;
    this.logger.info('Transmission security service closed');
  }

  /**
   * Get transmission configuration
   */
  getConfig(): TransmissionSecurityConfig {
    return { ...this.transmissionConfig };
  }
}

/**
 * Factory function to create a transmission security service
 * 
 * @param keyManagementConfig - Key management configuration
 * @param transmissionConfig - Transmission configuration overrides
 * @returns Transmission security service instance
 */
export function createTransmissionSecurityService(
  keyManagementConfig?: Partial<KeyManagementConfig>,
  transmissionConfig?: Partial<TransmissionSecurityConfig>
): TransmissionSecurityService {
  return new TransmissionSecurityService(keyManagementConfig, transmissionConfig);
}

export default TransmissionSecurityService;
