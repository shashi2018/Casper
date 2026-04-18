/**
 * Casper Plaid Integration - Encryption Utilities
 *
 * Financial data encryption helpers using Cloud KMS.
 *
 * @module @casper/integrations/plaid/utils/encryption
 */

import { EncryptionService } from '../../../utils/encryption';
import { DataClassification } from '../../../utils/encryption/types';
import { getLogger } from '../../../bot/utils/logger';

// Shim for Buffer when @types/node is not available
type BufferType = any;
declare const Buffer: {
  from(data: string | BufferType, encoding?: string): BufferType;
  alloc(size: number): BufferType;
  concat(buffers: BufferType[], totalLength?: number): BufferType;
};

/**
 * Encryption context for Plaid data
 */
export interface PlaidEncryptionContext {
  /** User ID */
  userId?: string;
  /** Item ID */
  itemId?: string;
  /** Account ID */
  accountId?: string;
  /** Transaction ID */
  transactionId?: string;
  /** Purpose of encryption */
  purpose?: string;
}

/**
 * Encrypted financial data wrapper
 */
export interface EncryptedFinancialData {
  /** Encrypted data (base64) */
  ciphertext: string;
  /** Key resource ID used */
  keyResourceId: string;
  /** Encryption timestamp */
  encryptedAt: Date;
  /** Data classification */
  classification: DataClassification;
  /** Encryption context (non-sensitive) */
  context?: Record<string, string>;
}

/**
 * Encrypt Plaid account data
 * 
 * @param data - Account data to encrypt
 * @param encryptionService - Encryption service
 * @param context - Encryption context
 * @returns Encrypted data
 */
export async function encryptAccountData(
  data: Record<string, unknown> | string,
  encryptionService: EncryptionService,
  context?: PlaidEncryptionContext
): Promise<EncryptedFinancialData> {
  const logger = getLogger();
  const dataStr = typeof data === 'string' ? data : JSON.stringify(data);
  
  const result = await encryptionService.encrypt(
    dataStr,
    DataClassification.FINANCIAL_DATA,
    undefined,
    { ...context, purpose: context?.purpose || 'plaid_account_data' }
  );

  logger.debug('Encrypted Plaid account data', {
    keyResourceId: result.keyResourceId,
    classification: result.dataClassification
  });

  return {
    ciphertext: result.ciphertext,
    keyResourceId: result.keyResourceId,
    encryptedAt: result.timestamp,
    classification: result.dataClassification,
    context: context ? Object.fromEntries(
      Object.entries(context).filter(([_, v]) => v !== undefined)
    ) as Record<string, string> : undefined
  };
}

/**
 * Decrypt Plaid account data
 * 
 * @param encryptedData - Encrypted data
 * @param encryptionService - Encryption service
 * @returns Decrypted data
 */
export async function decryptAccountData(
  encryptedData: EncryptedFinancialData | string,
  encryptionService: EncryptionService
): Promise<string> {
  const logger = getLogger();
  const ciphertext = typeof encryptedData === 'string' ? encryptedData : encryptedData.ciphertext;
  
  const result = await encryptionService.decrypt(
    ciphertext,
    DataClassification.FINANCIAL_DATA
  );

  logger.debug('Decrypted Plaid account data');

  return result.plaintext.toString();
}

/**
 * Encrypt Plaid transaction data
 * 
 * @param data - Transaction data to encrypt
 * @param encryptionService - Encryption service
 * @param context - Encryption context
 * @returns Encrypted data
 */
export async function encryptTransactionData(
  data: Record<string, unknown> | string,
  encryptionService: EncryptionService,
  context?: PlaidEncryptionContext
): Promise<EncryptedFinancialData> {
  const logger = getLogger();
  const dataStr = typeof data === 'string' ? data : JSON.stringify(data);
  
  const result = await encryptionService.encryptTransaction(
    dataStr,
    { ...context, purpose: context?.purpose || 'plaid_transaction_data' }
  );

  logger.debug('Encrypted Plaid transaction data', {
    keyResourceId: result.keyResourceId
  });

  return {
    ciphertext: result.ciphertext,
    keyResourceId: result.keyResourceId,
    encryptedAt: result.timestamp,
    classification: result.dataClassification,
    context: context ? Object.fromEntries(
      Object.entries(context).filter(([_, v]) => v !== undefined)
    ) as Record<string, string> : undefined
  };
}

/**
 * Decrypt Plaid transaction data
 * 
 * @param encryptedData - Encrypted data
 * @param encryptionService - Encryption service
 * @returns Decrypted data
 */
export async function decryptTransactionData(
  encryptedData: EncryptedFinancialData | string,
  encryptionService: EncryptionService
): Promise<string> {
  const logger = getLogger();
  const ciphertext = typeof encryptedData === 'string' ? encryptedData : encryptedData.ciphertext;
  
  const result = await encryptionService.decrypt(
    ciphertext,
    DataClassification.FINANCIAL_DATA
  );

  logger.debug('Decrypted Plaid transaction data');

  return result.plaintext.toString();
}

/**
 * Encrypt Plaid balance data
 * 
 * @param data - Balance data to encrypt
 * @param encryptionService - Encryption service
 * @param context - Encryption context
 * @returns Encrypted data
 */
export async function encryptBalanceData(
  data: Record<string, unknown> | string,
  encryptionService: EncryptionService,
  context?: PlaidEncryptionContext
): Promise<EncryptedFinancialData> {
  const logger = getLogger();
  const dataStr = typeof data === 'string' ? data : JSON.stringify(data);
  
  const result = await encryptionService.encrypt(
    dataStr,
    DataClassification.FINANCIAL_DATA,
    undefined,
    { ...context, purpose: context?.purpose || 'plaid_balance_data' }
  );

  logger.debug('Encrypted Plaid balance data');

  return {
    ciphertext: result.ciphertext,
    keyResourceId: result.keyResourceId,
    encryptedAt: result.timestamp,
    classification: result.dataClassification,
    context: context ? Object.fromEntries(
      Object.entries(context).filter(([_, v]) => v !== undefined)
    ) as Record<string, string> : undefined
  };
}

/**
 * Decrypt Plaid balance data
 * 
 * @param encryptedData - Encrypted data
 * @param encryptionService - Encryption service
 * @returns Decrypted data
 */
export async function decryptBalanceData(
  encryptedData: EncryptedFinancialData | string,
  encryptionService: EncryptionService
): Promise<string> {
  const logger = getLogger();
  const ciphertext = typeof encryptedData === 'string' ? encryptedData : encryptedData.ciphertext;
  
  const result = await encryptionService.decrypt(
    ciphertext,
    DataClassification.FINANCIAL_DATA
  );

  logger.debug('Decrypted Plaid balance data');

  return result.plaintext.toString();
}

/**
 * Encrypt Plaid access token
 * 
 * @param token - Access token to encrypt
 * @param encryptionService - Encryption service
 * @param context - Encryption context
 * @returns Encrypted token
 */
export async function encryptAccessToken(
  token: string,
  encryptionService: EncryptionService,
  context?: PlaidEncryptionContext
): Promise<string> {
  const result = await encryptionService.encryptPaymentData(
    token,
    { ...context, purpose: 'plaid_access_token' }
  );

  return result.ciphertext;
}

/**
 * Decrypt Plaid access token
 * 
 * @param encryptedToken - Encrypted access token
 * @param encryptionService - Encryption service
 * @returns Decrypted token
 */
export async function decryptAccessToken(
  encryptedToken: string,
  encryptionService: EncryptionService
): Promise<string> {
  const result = await encryptionService.decryptPaymentData(
    encryptedToken
  );

  return result.plaintext.toString();
}

/**
 * Create envelope encryption for highly sensitive data
 * 
 * @param data - Data to encrypt
 * @param encryptionService - Encryption service
 * @param context - Encryption context
 * @returns Envelope encrypted data
 */
export async function encryptWithEnvelope(
  data: string | BufferType,
  encryptionService: EncryptionService,
  context?: PlaidEncryptionContext
): Promise<{
  encryptedData: string;
  encryptedDek: string;
  kekResourceId: string;
  iv: string;
  authTag: string;
}> {
  const result = await encryptionService.encryptWithEnvelope(
    data,
    DataClassification.FINANCIAL_DATA,
    context ? Object.fromEntries(
      Object.entries(context).filter(([_, v]) => v !== undefined)
    ) as Record<string, string> : undefined
  );

  return {
    encryptedData: result.encryptedData,
    encryptedDek: result.encryptedDek,
    kekResourceId: result.kekResourceId,
    iv: result.iv,
    authTag: result.authTag
  };
}

/**
 * Parse encrypted data for storage
 * 
 * @param data - Data to encrypt
 * @param encryptionService - Encryption service
 * @param context - Encryption context
 * @returns Serialized encrypted buffer
 */
export async function createSerializedEnvelope(
  data: string | BufferType,
  encryptionService: EncryptionService
): Promise<BufferType> {
  return encryptionService.createSerializedEnvelope(
    data,
    DataClassification.FINANCIAL_DATA
  );
}

/**
 * Parse and decrypt a serialized envelope
 * 
 * @param envelope - Serialized envelope buffer
 * @param encryptionService - Encryption service
 * @returns Decrypted data
 */
export async function parseAndDecryptEnvelope(
  envelope: BufferType,
  encryptionService: EncryptionService
): Promise<BufferType> {
  return encryptionService.parseAndDecryptEnvelope(
    envelope,
    DataClassification.FINANCIAL_DATA
  );
}
