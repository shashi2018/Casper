/**
 * Casper Plaid Integration - Transaction Service
 * 
 * Handles transaction synchronization, deduplication, and storage.
 * 
 * @module @casper/integrations/plaid/services/transaction-service
 */

import { 
  PlaidTransaction,
  PlaidTransactionSyncResult,
  StoredPlaidToken
} from '../types';
import { PlaidClient } from '../client/plaid-client';
import { PlaidTokenManager } from '../client/token-manager';
import { EncryptionService } from '../../../utils/encryption';
import { DataClassification } from '../../../utils/encryption/types';
import { encryptTransactionData } from '../utils/encryption';
import { 
  deduplicateTransactions, 
  buildExistingTransactionIds 
} from '../utils/deduplication';
import { getLogger } from '../../../bot/utils/logger';

// Shim for Firestore types
type FirestoreDb = any;
type WriteBatch = any;

/**
 * Stored transaction data
 */
export interface StoredPlaidTransaction {
  /** Transaction ID */
  transactionId: string;
  /** User ID */
  userId: string;
  /** Item ID */
  itemId: string;
  /** Account ID */
  accountId: string;
  /** Encrypted transaction data */
  encryptedTransactionData: string;
  /** Transaction amount */
  amount: number;
  /** Currency code */
  isoCurrencyCode: string;
  /** Transaction date */
  date: string;
  /** Is pending */
  pending: boolean;
  /** Transaction type */
  transactionType: string;
  /** Category */
  category: string[];
  /** Encrypted merchant name */
  encryptedMerchantName?: string;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
  /** Sync cursor */
  cursor?: string;
}

/**
 * Transaction query options
 */
export interface TransactionQueryOptions {
  /** Start date */
  startDate?: Date;
  /** End date */
  endDate?: Date;
  /** Account ID filter */
  accountId?: string;
  /** Limit results */
  limit?: number;
  /** Cursor for pagination */
  cursor?: string;
  /** Include pending transactions */
  includePending?: boolean;
  /** Category filter */
  category?: string;
}

/**
 * Plaid Transaction Service
 * 
 * Manages transaction synchronization and storage:
 * - Sync transactions with deduplication
 * - Store encrypted transaction data
 * - Query transactions with filters
 * - Handle pagination for large datasets
 */
export class PlaidTransactionService {
  private readonly plaidClient: PlaidClient;
  private readonly tokenManager: PlaidTokenManager;
  private readonly encryptionService: EncryptionService;
  private readonly db: FirestoreDb;
  private readonly logger: ReturnType<typeof getLogger>;
  private readonly transactionsCollectionName: string;

  /**
   * Create a new transaction service
   * 
   * @param plaidClient - Plaid API client
   * @param tokenManager - Token manager
   * @param encryptionService - Encryption service
   * @param db - Firestore database
   * @param transactionsCollectionName - Collection name for transactions
   */
  constructor(
    plaidClient: PlaidClient,
    tokenManager: PlaidTokenManager,
    encryptionService: EncryptionService,
    db: FirestoreDb,
    transactionsCollectionName: string = 'plaid_transactions'
  ) {
    this.plaidClient = plaidClient;
    this.tokenManager = tokenManager;
    this.encryptionService = encryptionService;
    this.db = db;
    this.transactionsCollectionName = transactionsCollectionName;
    this.logger = getLogger();
  }

  /**
   * Sync transactions for an item
   * 
   * @param token - Stored Plaid token
   * @param cursor - Sync cursor (for pagination)
   * @param options - Sync options
   * @returns Transaction sync result
   */
  async syncTransactions(
    token: StoredPlaidToken,
    cursor?: string,
    options?: {
      count?: number;
    }
  ): Promise<PlaidTransactionSyncResult> {
    this.logger.info('Syncing Plaid transactions', {
      userId: token.userId,
      itemId: token.itemId,
      hasCursor: !!cursor
    });

    try {
      const accessToken = await this.tokenManager.getDecryptedAccessToken(token.itemId);

      // Get existing transaction IDs for deduplication
      const existingIds = await this.getExistingTransactionIds(token.itemId);

      const response = await this.plaidClient.executeWithRetry(
        async () => {
          const client = this.plaidClient.getClient();
          if (!client) {
            throw new Error('Plaid client not available');
          }
          return client.transactionsSync({
            access_token: accessToken,
            cursor: cursor,
            count: options?.count || 100,
            include_original_description: true
          });
        },
        'transactionsSync'
      );

      const added = response.data?.added || [];
      const modified = response.data?.modified || [];
      const removed = response.data?.removed || [];
      const hasMore = response.data?.has_more || false;
      const nextCursor = response.data?.next_cursor || '';

      // Deduplicate added transactions
      const { unique: uniqueAdded, duplicates } = deduplicateTransactions(
        added as PlaidTransaction[],
        existingIds
      );

      // Store new transactions
      const storedTransactions: StoredPlaidTransaction[] = [];
      for (const transaction of uniqueAdded) {
        const stored = await this.storeTransaction(transaction, token, nextCursor);
        storedTransactions.push(stored);
      }

      // Update modified transactions
      for (const transaction of modified) {
        await this.updateTransaction(transaction as PlaidTransaction, token);
      }

      // Remove deleted transactions
      for (const removedTx of removed) {
        await this.removeTransaction(removedTx.transaction_id);
      }

      // Update token sync time
      await this.tokenManager.recordSync(token.itemId);

      this.logger.info('Transactions synced successfully', {
        userId: token.userId,
        itemId: token.itemId,
        added: uniqueAdded.length,
        modified: modified.length,
        removed: removed.length,
        duplicatesFiltered: duplicates.length,
        hasMore
      });

      return {
        userId: token.userId,
        itemId: token.itemId,
        added: uniqueAdded,
        modified: modified as PlaidTransaction[],
        removed: removed.map((r: any) => r.transaction_id),
        duplicatesFiltered: duplicates.length,
        hasMore,
        nextCursor,
        syncedAt: new Date()
      };
    } catch (error) {
      this.logger.error('Failed to sync transactions', {
        userId: token.userId,
        itemId: token.itemId,
        error: (error as Error).message
      });
      throw error;
    }
  }

  /**
   * Sync all transactions with pagination
   * 
   * @param token - Stored Plaid token
   * @returns Total transactions synced
   */
  async syncAllTransactions(token: StoredPlaidToken): Promise<{
    totalAdded: number;
    totalModified: number;
    totalRemoved: number;
    totalDuplicates: number;
  }> {
    let cursor: string | undefined;
    let totalAdded = 0;
    let totalModified = 0;
    let totalRemoved = 0;
    let totalDuplicates = 0;
    let hasMore = true;

    while (hasMore) {
      const result = await this.syncTransactions(token, cursor);
      
      totalAdded += result.added.length;
      totalModified += result.modified.length;
      totalRemoved += result.removed.length;
      totalDuplicates += result.duplicatesFiltered;
      
      hasMore = result.hasMore;
      cursor = result.nextCursor;
    }

    return {
      totalAdded,
      totalModified,
      totalRemoved,
      totalDuplicates
    };
  }

  /**
   * Store a transaction with encrypted data
   * 
   * @param transaction - Plaid transaction
   * @param token - Stored Plaid token
   * @param cursor - Sync cursor
   * @returns Stored transaction
   */
  async storeTransaction(
    transaction: PlaidTransaction,
    token: StoredPlaidToken,
    cursor?: string
  ): Promise<StoredPlaidTransaction> {
    // Encrypt transaction data
    const encryptedData = await encryptTransactionData(
      {
        name: transaction.name,
        original_description: transaction.original_description,
        location: transaction.location,
        payment_metadata: transaction.payment_metadata,
        counterparties: transaction.counterparties
      },
      this.encryptionService,
      {
        userId: token.userId,
        itemId: token.itemId,
        accountId: transaction.account_id,
        transactionId: transaction.transaction_id,
        purpose: 'plaid_transaction_storage'
      }
    );

    // Encrypt merchant name if available
    let encryptedMerchantName: string | undefined;
    if (transaction.merchant_name) {
      const merchantResult = await this.encryptionService.encrypt(
        transaction.merchant_name,
        DataClassification.FINANCIAL_DATA,
        undefined,
        { purpose: 'plaid_merchant_name' }
      );
      encryptedMerchantName = merchantResult.ciphertext;
    }

    const storedTransaction: StoredPlaidTransaction = {
      transactionId: transaction.transaction_id,
      userId: token.userId,
      itemId: token.itemId,
      accountId: transaction.account_id,
      encryptedTransactionData: encryptedData.ciphertext,
      amount: transaction.amount,
      isoCurrencyCode: transaction.iso_currency_code,
      date: transaction.date,
      pending: transaction.pending,
      transactionType: transaction.transaction_type,
      category: transaction.category,
      encryptedMerchantName,
      createdAt: new Date(),
      updatedAt: new Date(),
      cursor
    };

    // Save to Firestore
    const docRef = this.db.collection(this.transactionsCollectionName).doc(transaction.transaction_id);
    await docRef.set({
      ...storedTransaction,
      createdAt: storedTransaction.createdAt.toISOString(),
      updatedAt: storedTransaction.updatedAt.toISOString()
    });

    return storedTransaction;
  }

  /**
   * Update an existing transaction
   * 
   * @param transaction - Updated Plaid transaction
   * @param token - Stored Plaid token
   */
  async updateTransaction(
    transaction: PlaidTransaction,
    token: StoredPlaidToken
  ): Promise<void> {
    const docRef = this.db.collection(this.transactionsCollectionName).doc(transaction.transaction_id);
    const doc = await docRef.get();

    if (!doc.exists) {
      // Transaction doesn't exist, store it
      await this.storeTransaction(transaction, token);
      return;
    }

    // Update the transaction
    await docRef.update({
      amount: transaction.amount,
      date: transaction.date,
      pending: transaction.pending,
      category: transaction.category,
      updatedAt: new Date().toISOString()
    });
  }

  /**
   * Remove a transaction
   * 
   * @param transactionId - Transaction ID
   */
  async removeTransaction(transactionId: string): Promise<void> {
    const docRef = this.db.collection(this.transactionsCollectionName).doc(transactionId);
    await docRef.delete();

    this.logger.debug('Transaction removed', { transactionId });
  }

  /**
   * Get transactions for a user
   * 
   * @param userId - User ID
   * @param options - Query options
   * @returns Array of stored transactions
   */
  async getUserTransactions(
    userId: string,
    options?: TransactionQueryOptions
  ): Promise<StoredPlaidTransaction[]> {
    let query = this.db.collection(this.transactionsCollectionName)
      .where('userId', '==', userId);

    // Apply filters
    if (options?.accountId) {
      query = query.where('accountId', '==', options.accountId);
    }

    if (options?.startDate) {
      query = query.where('date', '>=', options.startDate.toISOString().split('T')[0]);
    }

    if (options?.endDate) {
      query = query.where('date', '<=', options.endDate.toISOString().split('T')[0]);
    }

    if (options?.includePending === false) {
      query = query.where('pending', '==', false);
    }

    if (options?.limit) {
      query = query.limit(options.limit);
    }

    query = query.orderBy('date', 'desc');

    const snapshot = await query.get();

    return snapshot.docs.map((doc: any) => {
      const data = doc.data();
      return {
        ...data,
        createdAt: new Date(data.createdAt),
        updatedAt: new Date(data.updatedAt)
      } as StoredPlaidTransaction;
    });
  }

  /**
   * Get decrypted transaction data
   * 
   * @param transactionId - Transaction ID
   * @returns Decrypted transaction data
   */
  async getDecryptedTransactionData(transactionId: string): Promise<Record<string, unknown> | null> {
    const docRef = this.db.collection(this.transactionsCollectionName).doc(transactionId);
    const doc = await docRef.get();

    if (!doc.exists) {
      return null;
    }

    const data = doc.data();
    if (!data?.encryptedTransactionData) {
      return null;
    }

    const decrypted = await this.encryptionService.decrypt(
      data.encryptedTransactionData,
      DataClassification.FINANCIAL_DATA
    );

    return JSON.parse(decrypted.plaintext.toString());
  }

  /**
   * Get existing transaction IDs for an item
   * 
   * @param itemId - Plaid item ID
   * @returns Set of existing transaction IDs
   */
  private async getExistingTransactionIds(itemId: string): Promise<Set<string>> {
    const snapshot = await this.db.collection(this.transactionsCollectionName)
      .where('itemId', '==', itemId)
      .select('transactionId')
      .get();

    return new Set(snapshot.docs.map((doc: any) => doc.data().transactionId));
  }

  /**
   * Get transaction statistics for a user
   * 
   * @param userId - User ID
   * @returns Transaction statistics
   */
  async getTransactionStats(userId: string): Promise<{
    totalTransactions: number;
    totalPending: number;
    dateRange: { earliest: string; latest: string };
    totalSpent: number;
    totalIncome: number;
  }> {
    const transactions = await this.getUserTransactions(userId);

    const stats = {
      totalTransactions: transactions.length,
      totalPending: transactions.filter(t => t.pending).length,
      dateRange: {
        earliest: transactions.length > 0 ? transactions[transactions.length - 1].date : '',
        latest: transactions.length > 0 ? transactions[0].date : ''
      },
      totalSpent: transactions
        .filter(t => t.amount > 0 && !t.pending)
        .reduce((sum, t) => sum + t.amount, 0),
      totalIncome: transactions
        .filter(t => t.amount < 0 && !t.pending)
        .reduce((sum, t) => sum + Math.abs(t.amount), 0)
    };

    return stats;
  }
}
