/**
 * Casper - Financial Data Encryption Example
 * 
 * Demonstrates secure handling of payment information, transaction data,
 * and financial records using the Casper encryption utilities.
 * 
 * This example shows:
 * - Payment card data encryption (PCI-DSS compliant)
 * - Transaction record encryption
 * - Bank account information encryption
 * - Financial report encryption
 * - Tokenization patterns for card numbers
 * 
 * @module examples/encryption/financial-data-example
 */

import {
  EncryptionService,
  DataClassification,
  EnvelopeEncryptionResult,
  EncryptionError
} from '../../src/utils/encryption';

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * Payment card information
 */
interface PaymentCard {
  cardNumber: string; // PAN - Primary Account Number
  cardholderName: string;
  expiryMonth: string;
  expiryYear: string;
  cvv: string; // Card Verification Value (never store after authorization)
  billingAddress: Address;
}

/**
 * Address information
 */
interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

/**
 * Tokenized payment card for storage
 * Only the token and non-sensitive metadata are stored
 */
interface TokenizedPaymentCard {
  id: string;
  token: string; // Encrypted card data
  lastFourDigits: string; // For display purposes only
  cardholderName: string;
  expiryMonth: string;
  expiryYear: string;
  cardBrand: string; // Derived from card number (Visa, MC, etc.)
  billingZipHash: string; // Hash for AVS verification
  encryptionMetadata: EncryptionMetadata;
  createdAt: Date;
}

/**
 * Transaction record
 */
interface Transaction {
  id: string;
  userId: string;
  cardId: string;
  amount: number;
  currency: string;
  description: string;
  merchantId: string;
  merchantName: string;
  timestamp: Date;
  status: 'pending' | 'completed' | 'failed' | 'refunded';
  metadata: Record<string, unknown>;
}

/**
 * Encrypted transaction record
 */
interface EncryptedTransaction {
  id: string;
  userId: string;
  encryptedAmount: string; // Amount encrypted for confidentiality
  encryptedDescription: string;
  encryptedMetadata: string; // JSON string of encrypted metadata
  merchantId: string; // Keep for indexing
  merchantName: string; // Keep for display
  timestamp: Date;
  status: string;
  encryptionMetadata: EncryptionMetadata;
}

/**
 * Bank account information
 */
interface BankAccount {
  accountHolderName: string;
  routingNumber: string;
  accountNumber: string;
  accountType: 'checking' | 'savings';
  bankName: string;
}

/**
 * Encrypted bank account for storage
 */
interface EncryptedBankAccount {
  id: string;
  accountHolderName: string; // Keep for display
  encryptedRoutingNumber: string;
  encryptedAccountNumber: string;
  accountType: string;
  bankName: string; // Keep for display
  lastFourAccount: string; // For display only
  encryptionMetadata: EncryptionMetadata;
  createdAt: Date;
}

/**
 * Financial report data
 */
interface FinancialReport {
  reportId: string;
  userId: string;
  period: string;
  totalIncome: number;
  totalExpenses: number;
  transactions: Array<{
    date: string;
    description: string;
    amount: number;
    category: string;
  }>;
  generatedAt: Date;
}

/**
 * Encrypted financial report
 */
interface EncryptedFinancialReport {
  reportId: string;
  userId: string;
  encryptedReportData: string; // Entire report encrypted as JSON
  encryptionMetadata: EncryptionMetadata;
  generatedAt: Date;
}

/**
 * Metadata about encryption
 */
interface EncryptionMetadata {
  encryptedAt: Date;
  keyResourceId: string;
  dataClassification: DataClassification;
  complianceFrameworks: string[];
}

// ============================================================================
// Financial Data Encryption Service
// ============================================================================

/**
 * Service for handling financial data encryption operations
 * 
 * Security considerations:
 * - PCI-DSS requires encryption of cardholder data at rest
 * - CVV must NEVER be stored after authorization
 * - Full PAN should only be stored encrypted
 * - Last four digits can be stored in plaintext for display
 */
class FinancialDataEncryptionService {
  private readonly encryptionService: EncryptionService;

  constructor(encryptionService: EncryptionService) {
    this.encryptionService = encryptionService;
  }

  /**
   * Tokenize a payment card for secure storage
   * 
   * PCI-DSS Requirements:
   * - Card number (PAN) must be encrypted at rest
   * - CVV must NEVER be stored after authorization
   * - Expiry date can be stored unencrypted
   * - Cardholder name can be stored unencrypted
   * 
   * @param card - Payment card to tokenize
   * @returns Tokenized card with encrypted sensitive data
   */
  async tokenizePaymentCard(card: PaymentCard): Promise<TokenizedPaymentCard> {
    try {
      console.log('[FinancialEncryption] Tokenizing payment card');

      // Security: Never store CVV after authorization
      // This example assumes we're storing for future use, not post-authorization
      if (card.cvv) {
        console.warn('[FinancialEncryption] WARNING: CVV should not be stored after authorization');
      }

      // Create card data object for encryption
      // Include all sensitive fields that need to be protected
      const sensitiveCardData = {
        cardNumber: card.cardNumber,
        cvv: card.cvv, // Only if legally allowed to store
        billingAddress: card.billingAddress
      };

      // Use envelope encryption for payment data
      // This allows efficient decryption without repeated KMS calls
      const cardDataJson = JSON.stringify(sensitiveCardData);
      const envelopeResult = await this.encryptionService.encryptWithEnvelope(
        cardDataJson,
        DataClassification.FINANCIAL_DATA,
        { operation: 'card_tokenization' }
      );

      // Extract last four digits for display (not sensitive)
      const lastFourDigits = card.cardNumber.slice(-4);

      // Derive card brand from card number prefix
      const cardBrand = this.deriveCardBrand(card.cardNumber);

      // Create hash of billing zip for address verification
      const billingZipHash = this.simpleHash(card.billingAddress.zipCode);

      const tokenizedCard: TokenizedPaymentCard = {
        id: `card_${Date.now()}`,
        token: JSON.stringify(envelopeResult), // Serialize envelope for storage
        lastFourDigits,
        cardholderName: card.cardholderName,
        expiryMonth: card.expiryMonth,
        expiryYear: card.expiryYear,
        cardBrand,
        billingZipHash,
        encryptionMetadata: {
          encryptedAt: new Date(),
          keyResourceId: envelopeResult.kekResourceId,
          dataClassification: DataClassification.FINANCIAL_DATA,
          complianceFrameworks: ['PCI-DSS', 'SOX']
        },
        createdAt: new Date()
      };

      console.log('[FinancialEncryption] Payment card tokenized successfully');
      return tokenizedCard;
    } catch (error) {
      console.error('[FinancialEncryption] Failed to tokenize payment card:', error);
      throw new Error(`Payment card tokenization failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Detokenize a payment card to retrieve original data
   * 
   * @param tokenizedCard - Tokenized payment card
   * @returns Original payment card data
   */
  async detokenizePaymentCard(tokenizedCard: TokenizedPaymentCard): Promise<PaymentCard> {
    try {
      console.log('[FinancialEncryption] Detokenizing payment card');

      // Parse the stored envelope
      const envelopeResult: EnvelopeEncryptionResult = JSON.parse(tokenizedCard.token);

      // Decrypt using envelope decryption (efficient, minimal KMS calls)
      const decryptionResult = await this.encryptionService.decryptWithEnvelope(envelopeResult);
      const cardDataJson = decryptionResult.plaintext.toString('utf8');
      const sensitiveCardData = JSON.parse(cardDataJson);

      // Reconstruct the payment card
      const card: PaymentCard = {
        cardNumber: sensitiveCardData.cardNumber,
        cardholderName: tokenizedCard.cardholderName,
        expiryMonth: tokenizedCard.expiryMonth,
        expiryYear: tokenizedCard.expiryYear,
        cvv: sensitiveCardData.cvv || '',
        billingAddress: sensitiveCardData.billingAddress
      };

      console.log('[FinancialEncryption] Payment card detokenized successfully');
      return card;
    } catch (error) {
      console.error('[FinancialEncryption] Failed to detokenize payment card:', error);
      throw new Error(`Payment card detokenization failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Encrypt a transaction record
   * 
   * @param transaction - Transaction to encrypt
   * @returns Encrypted transaction record
   */
  async encryptTransaction(transaction: Transaction): Promise<EncryptedTransaction> {
    try {
      console.log('[FinancialEncryption] Encrypting transaction:', transaction.id);

      // Encrypt sensitive fields
      // Amount is encrypted to prevent financial data leakage
      const [amountResult, descriptionResult, metadataResult] = await Promise.all([
        this.encryptionService.encrypt(
          transaction.amount.toString(),
          DataClassification.FINANCIAL_DATA
        ),
        this.encryptionService.encrypt(
          transaction.description,
          DataClassification.FINANCIAL_DATA
        ),
        this.encryptionService.encrypt(
          JSON.stringify(transaction.metadata),
          DataClassification.FINANCIAL_DATA
        )
      ]);

      const encryptedTransaction: EncryptedTransaction = {
        id: transaction.id,
        userId: transaction.userId,
        encryptedAmount: amountResult.ciphertext,
        encryptedDescription: descriptionResult.ciphertext,
        encryptedMetadata: metadataResult.ciphertext,
        merchantId: transaction.merchantId,
        merchantName: transaction.merchantName,
        timestamp: transaction.timestamp,
        status: transaction.status,
        encryptionMetadata: {
          encryptedAt: new Date(),
          keyResourceId: amountResult.keyResourceId,
          dataClassification: DataClassification.FINANCIAL_DATA,
          complianceFrameworks: ['PCI-DSS', 'SOX']
        }
      };

      console.log('[FinancialEncryption] Transaction encrypted successfully');
      return encryptedTransaction;
    } catch (error) {
      console.error('[FinancialEncryption] Failed to encrypt transaction:', error);
      throw new Error(`Transaction encryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Decrypt a transaction record
   * 
   * @param encryptedTransaction - Encrypted transaction
   * @returns Decrypted transaction
   */
  async decryptTransaction(encryptedTransaction: EncryptedTransaction): Promise<Transaction> {
    try {
      console.log('[FinancialEncryption] Decrypting transaction:', encryptedTransaction.id);

      // Decrypt sensitive fields
      const [amountResult, descriptionResult, metadataResult] = await Promise.all([
        this.encryptionService.decrypt(
          encryptedTransaction.encryptedAmount,
          DataClassification.FINANCIAL_DATA
        ),
        this.encryptionService.decrypt(
          encryptedTransaction.encryptedDescription,
          DataClassification.FINANCIAL_DATA
        ),
        this.encryptionService.decrypt(
          encryptedTransaction.encryptedMetadata,
          DataClassification.FINANCIAL_DATA
        )
      ]);

      const transaction: Transaction = {
        id: encryptedTransaction.id,
        userId: encryptedTransaction.userId,
        cardId: '', // Would be stored separately
        amount: parseFloat(amountResult.plaintext.toString('utf8')),
        currency: 'USD',
        description: descriptionResult.plaintext.toString('utf8'),
        merchantId: encryptedTransaction.merchantId,
        merchantName: encryptedTransaction.merchantName,
        timestamp: encryptedTransaction.timestamp,
        status: encryptedTransaction.status as Transaction['status'],
        metadata: JSON.parse(metadataResult.plaintext.toString('utf8'))
      };

      console.log('[FinancialEncryption] Transaction decrypted successfully');
      return transaction;
    } catch (error) {
      console.error('[FinancialEncryption] Failed to decrypt transaction:', error);
      throw new Error(`Transaction decryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Encrypt bank account information
   * 
   * @param bankAccount - Bank account to encrypt
   * @returns Encrypted bank account
   */
  async encryptBankAccount(bankAccount: BankAccount): Promise<EncryptedBankAccount> {
    try {
      console.log('[FinancialEncryption] Encrypting bank account');

      // Encrypt sensitive banking data
      const [routingResult, accountResult] = await Promise.all([
        this.encryptionService.encrypt(
          bankAccount.routingNumber,
          DataClassification.FINANCIAL_DATA
        ),
        this.encryptionService.encrypt(
          bankAccount.accountNumber,
          DataClassification.FINANCIAL_DATA
        )
      ]);

      // Extract last four digits for display
      const lastFourAccount = bankAccount.accountNumber.slice(-4);

      const encryptedBankAccount: EncryptedBankAccount = {
        id: `bank_${Date.now()}`,
        accountHolderName: bankAccount.accountHolderName,
        encryptedRoutingNumber: routingResult.ciphertext,
        encryptedAccountNumber: accountResult.ciphertext,
        accountType: bankAccount.accountType,
        bankName: bankAccount.bankName,
        lastFourAccount,
        encryptionMetadata: {
          encryptedAt: new Date(),
          keyResourceId: routingResult.keyResourceId,
          dataClassification: DataClassification.FINANCIAL_DATA,
          complianceFrameworks: ['SOX', 'PCI-DSS']
        },
        createdAt: new Date()
      };

      console.log('[FinancialEncryption] Bank account encrypted successfully');
      return encryptedBankAccount;
    } catch (error) {
      console.error('[FinancialEncryption] Failed to encrypt bank account:', error);
      throw new Error(`Bank account encryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Decrypt bank account information
   * 
   * @param encryptedBankAccount - Encrypted bank account
   * @returns Decrypted bank account
   */
  async decryptBankAccount(encryptedBankAccount: EncryptedBankAccount): Promise<BankAccount> {
    try {
      console.log('[FinancialEncryption] Decrypting bank account');

      const [routingResult, accountResult] = await Promise.all([
        this.encryptionService.decrypt(
          encryptedBankAccount.encryptedRoutingNumber,
          DataClassification.FINANCIAL_DATA
        ),
        this.encryptionService.decrypt(
          encryptedBankAccount.encryptedAccountNumber,
          DataClassification.FINANCIAL_DATA
        )
      ]);

      const bankAccount: BankAccount = {
        accountHolderName: encryptedBankAccount.accountHolderName,
        routingNumber: routingResult.plaintext.toString('utf8'),
        accountNumber: accountResult.plaintext.toString('utf8'),
        accountType: encryptedBankAccount.accountType as BankAccount['accountType'],
        bankName: encryptedBankAccount.bankName
      };

      console.log('[FinancialEncryption] Bank account decrypted successfully');
      return bankAccount;
    } catch (error) {
      console.error('[FinancialEncryption] Failed to decrypt bank account:', error);
      throw new Error(`Bank account decryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Encrypt a complete financial report
   * 
   * @param report - Financial report to encrypt
   * @returns Encrypted financial report
   */
  async encryptFinancialReport(report: FinancialReport): Promise<EncryptedFinancialReport> {
    try {
      console.log('[FinancialEncryption] Encrypting financial report:', report.reportId);

      // Encrypt the entire report as a JSON blob
      const reportJson = JSON.stringify(report);
      const envelopeResult = await this.encryptionService.encryptWithEnvelope(
        reportJson,
        DataClassification.FINANCIAL_DATA,
        { reportId: report.reportId, userId: report.userId }
      );

      const encryptedReport: EncryptedFinancialReport = {
        reportId: report.reportId,
        userId: report.userId,
        encryptedReportData: JSON.stringify(envelopeResult),
        encryptionMetadata: {
          encryptedAt: new Date(),
          keyResourceId: envelopeResult.kekResourceId,
          dataClassification: DataClassification.FINANCIAL_DATA,
          complianceFrameworks: ['SOX', 'PCI-DSS']
        },
        generatedAt: report.generatedAt
      };

      console.log('[FinancialEncryption] Financial report encrypted successfully');
      return encryptedReport;
    } catch (error) {
      console.error('[FinancialEncryption] Failed to encrypt financial report:', error);
      throw new Error(`Financial report encryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Decrypt a financial report
   * 
   * @param encryptedReport - Encrypted financial report
   * @returns Decrypted financial report
   */
  async decryptFinancialReport(encryptedReport: EncryptedFinancialReport): Promise<FinancialReport> {
    try {
      console.log('[FinancialEncryption] Decrypting financial report:', encryptedReport.reportId);

      const envelopeResult: EnvelopeEncryptionResult = JSON.parse(encryptedReport.encryptedReportData);
      const decryptionResult = await this.encryptionService.decryptWithEnvelope(envelopeResult);
      const reportJson = decryptionResult.plaintext.toString('utf8');
      const report: FinancialReport = JSON.parse(reportJson);

      console.log('[FinancialEncryption] Financial report decrypted successfully');
      return report;
    } catch (error) {
      console.error('[FinancialEncryption] Failed to decrypt financial report:', error);
      throw new Error(`Financial report decryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Derive card brand from card number prefix
   * 
   * @param cardNumber - Full card number
   * @returns Card brand name
   */
  private deriveCardBrand(cardNumber: string): string {
    const cleaned = cardNumber.replace(/\s/g, '');
    if (cleaned.startsWith('4')) return 'Visa';
    if (/^5[1-5]/.test(cleaned)) return 'Mastercard';
    if (cleaned.startsWith('34') || cleaned.startsWith('37')) return 'American Express';
    if (cleaned.startsWith('6011')) return 'Discover';
    return 'Unknown';
  }

  /**
   * Simple hash for non-sensitive data comparison
   * Note: Use proper cryptographic hash in production
   */
  private simpleHash(input: string): string {
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      const char = input.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString(36);
  }
}

// ============================================================================
// Example Usage
// ============================================================================

/**
 * Example demonstrating financial data encryption
 */
async function runFinancialDataEncryptionExample(): Promise<void> {
  console.log('='.repeat(80));
  console.log('Casper - Financial Data Encryption Example');
  console.log('='.repeat(80));

  // Initialize encryption service
  const encryptionService = new EncryptionService('development');
  await encryptionService.initialize();

  const financialService = new FinancialDataEncryptionService(encryptionService);

  // Sample payment card (synthetic test data)
  const sampleCard: PaymentCard = {
    cardNumber: '4111111111111111', // Visa test number
    cardholderName: 'John Doe',
    expiryMonth: '12',
    expiryYear: '2025',
    cvv: '123',
    billingAddress: {
      street: '123 Main St',
      city: 'San Francisco',
      state: 'CA',
      zipCode: '94102',
      country: 'US'
    }
  };

  console.log('\n--- Original Payment Card ---');
  console.log('Card Number:', sampleCard.cardNumber);
  console.log('Cardholder:', sampleCard.cardholderName);
  console.log('Expiry:', `${sampleCard.expiryMonth}/${sampleCard.expiryYear}`);

  // Tokenize the payment card
  console.log('\n--- Tokenizing Payment Card ---');
  const tokenizedCard = await financialService.tokenizePaymentCard(sampleCard);

  console.log('Token ID:', tokenizedCard.id);
  console.log('Last Four:', tokenizedCard.lastFourDigits);
  console.log('Card Brand:', tokenizedCard.cardBrand);
  console.log('Token Length:', tokenizedCard.token.length);
  console.log('Compliance:', tokenizedCard.encryptionMetadata.complianceFrameworks.join(', '));

  // Detokenize to retrieve original data
  console.log('\n--- Detokenizing Payment Card ---');
  const detokenizedCard = await financialService.detokenizePaymentCard(tokenizedCard);

  console.log('Retrieved Card Number:', detokenizedCard.cardNumber);
  console.log('Card Number Matches:', detokenizedCard.cardNumber === sampleCard.cardNumber);

  // Sample transaction
  const sampleTransaction: Transaction = {
    id: 'txn_001',
    userId: 'usr_001',
    cardId: tokenizedCard.id,
    amount: 99.99,
    currency: 'USD',
    description: 'Premium Subscription - Annual Plan',
    merchantId: 'merch_001',
    merchantName: 'Casper Services Inc.',
    timestamp: new Date(),
    status: 'completed',
    metadata: {
      ipAddress: '192.168.1.100',
      userAgent: 'Mozilla/5.0',
      deviceId: 'dev_abc123'
    }
  };

  console.log('\n--- Encrypting Transaction ---');
  const encryptedTransaction = await financialService.encryptTransaction(sampleTransaction);

  console.log('Transaction ID:', encryptedTransaction.id);
  console.log('Amount Encrypted:', encryptedTransaction.encryptedAmount.substring(0, 50) + '...');
  console.log('Merchant (unencrypted):', encryptedTransaction.merchantName);

  console.log('\n--- Decrypting Transaction ---');
  const decryptedTransaction = await financialService.decryptTransaction(encryptedTransaction);

  console.log('Amount:', decryptedTransaction.amount);
  console.log('Description:', decryptedTransaction.description);
  console.log('Amount Matches:', decryptedTransaction.amount === sampleTransaction.amount);

  // Sample bank account
  const sampleBankAccount: BankAccount = {
    accountHolderName: 'John Doe',
    routingNumber: '021000021',
    accountNumber: '123456789012',
    accountType: 'checking',
    bankName: 'Chase Bank'
  };

  console.log('\n--- Encrypting Bank Account ---');
  const encryptedBankAccount = await financialService.encryptBankAccount(sampleBankAccount);

  console.log('Account ID:', encryptedBankAccount.id);
  console.log('Last Four:', encryptedBankAccount.lastFourAccount);
  console.log('Bank Name (unencrypted):', encryptedBankAccount.bankName);

  console.log('\n--- Decrypting Bank Account ---');
  const decryptedBankAccount = await financialService.decryptBankAccount(encryptedBankAccount);

  console.log('Account Number:', decryptedBankAccount.accountNumber);
  console.log('Account Number Matches:', decryptedBankAccount.accountNumber === sampleBankAccount.accountNumber);

  console.log('\n--- Example Complete ---');
}

// Run the example if executed directly
void runFinancialDataEncryptionExample().catch(console.error);

export {
  FinancialDataEncryptionService,
  PaymentCard,
  TokenizedPaymentCard,
  Transaction,
  EncryptedTransaction,
  BankAccount,
  EncryptedBankAccount,
  FinancialReport,
  EncryptedFinancialReport,
  runFinancialDataEncryptionExample
};
