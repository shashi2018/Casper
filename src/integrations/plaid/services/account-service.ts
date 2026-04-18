/**
 * Casper Plaid Integration - Account Service
 * 
 * Handles bank account linking, account management, and account data retrieval.
 * 
 * @module @casper/integrations/plaid/services/account-service
 */

import {
  PlaidAccount,
  PlaidAccountType,
  PlaidAccountsResponse,
  PlaidLinkSessionResult,
  PlaidAccountSyncResult,
  PlaidProduct,
  StoredPlaidToken
} from '../types';
import { PlaidClient } from '../client/plaid-client';
import { PlaidTokenManager } from '../client/token-manager';
import { EncryptionService } from '../../../utils/encryption';
import { DataClassification } from '../../../utils/encryption/types';
import { encryptAccountData } from '../utils/encryption';
import { getLogger } from '../../../bot/utils/logger';

// Shim for Firestore types
type FirestoreDb = any;

/**
 * Stored account data
 */
export interface StoredPlaidAccount {
  /** Account ID */
  accountId: string;
  /** User ID */
  userId: string;
  /** Item ID */
  itemId: string;
  /** Encrypted account data */
  encryptedAccountData: string;
  /** Account type */
  accountType: PlaidAccountType;
  /** Account subtype */
  accountSubtype?: string;
  /** Mask (last 4 digits) */
  mask?: string;
  /** Encrypted balance data */
  encryptedBalanceData?: string;
  /** Institution ID */
  institutionId: string;
  /** Institution name */
  institutionName: string;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
  /** Is account active */
  isActive: boolean;
}

/**
 * Plaid Account Service
 * 
 * Manages bank account linking and account data:
 * - Create link tokens for account linking
 * - Exchange public tokens for access tokens
 * - Fetch and sync account data
 * - Store encrypted account information
 */
export class PlaidAccountService {
  private readonly plaidClient: PlaidClient;
  private readonly tokenManager: PlaidTokenManager;
  private readonly encryptionService: EncryptionService;
  private readonly db: FirestoreDb;
  private readonly logger: ReturnType<typeof getLogger>;
  private readonly accountsCollectionName: string;

  /**
   * Create a new account service
   * 
   * @param plaidClient - Plaid API client
   * @param tokenManager - Token manager
   * @param encryptionService - Encryption service
   * @param db - Firestore database
   * @param accountsCollectionName - Collection name for accounts
   */
  constructor(
    plaidClient: PlaidClient,
    tokenManager: PlaidTokenManager,
    encryptionService: EncryptionService,
    db: FirestoreDb,
    accountsCollectionName: string = 'plaid_accounts'
  ) {
    this.plaidClient = plaidClient;
    this.tokenManager = tokenManager;
    this.encryptionService = encryptionService;
    this.db = db;
    this.accountsCollectionName = accountsCollectionName;
    this.logger = getLogger();
  }

  /**
   * Create a link token for Plaid Link initialization
   * 
   * @param userId - User ID
   * @param products - Products to request
   * @param options - Additional options
   * @returns Link token response
   */
  async createLinkToken(
    userId: string,
    products: PlaidProduct[] = [PlaidProduct.TRANSACTIONS, PlaidProduct.AUTH, PlaidProduct.BALANCE],
    options?: {
      webhook?: string;
      accessToken?: string;
      institutionId?: string;
    }
  ): Promise<{ linkToken: string; expiration: string }> {
    this.logger.info('Creating Plaid link token for account linking', {
      userId,
      products,
      institutionId: options?.institutionId
    });

    const response = await this.tokenManager.createLinkToken(userId, products, {
      webhook: options?.webhook,
      accessToken: options?.accessToken,
      institutionId: options?.institutionId
    });

    return {
      linkToken: response.link_token,
      expiration: response.expiration
    };
  }

  /**
   * Complete account linking by exchanging public token
   * 
   * @param publicToken - Public token from Plaid Link
   * @param userId - User ID
   * @param metadata - Link session metadata
   * @returns Link session result
   */
  async completeAccountLinking(
    publicToken: string,
    userId: string,
    metadata: {
      institutionId: string;
      institutionName: string;
      accountIds: string[];
    }
  ): Promise<PlaidLinkSessionResult> {
    this.logger.info('Completing Plaid account linking', {
      userId,
      institutionId: metadata.institutionId
    });

    try {
      // Exchange public token for access token
      const storedToken = await this.tokenManager.exchangePublicToken(
        publicToken,
        userId,
        metadata
      );

      // Fetch and store accounts
      await this.syncAccounts(storedToken);

      this.logger.info('Account linking completed successfully', {
        userId,
        itemId: storedToken.itemId,
        institutionId: metadata.institutionId
      });

      return {
        success: true,
        publicToken,
        metadata: {
          institution_id: metadata.institutionId,
          institution_name: metadata.institutionName,
          account_ids: metadata.accountIds,
          link_session_id: '',
          status: 'complete'
        }
      };
    } catch (error) {
      this.logger.error('Account linking failed', {
        userId,
        error: (error as Error).message
      });

      return {
        success: false,
        error: {
          error_type: (error as any)?.errorType || 'UNKNOWN_ERROR',
          error_code: (error as any)?.errorCode || 'LINK_FAILED',
          error_message: (error as Error).message
        }
      };
    }
  }

  /**
   * Fetch and sync accounts for a stored token
   * 
   * @param token - Stored Plaid token
   * @returns Account sync result
   */
  async syncAccounts(token: StoredPlaidToken): Promise<PlaidAccountSyncResult> {
    this.logger.info('Syncing Plaid accounts', {
      userId: token.userId,
      itemId: token.itemId
    });

    try {
      const accessToken = await this.tokenManager.getDecryptedAccessToken(token.itemId);

      const response = await this.plaidClient.executeWithRetry(
        async () => {
          const client = this.plaidClient.getClient();
          if (!client) {
            throw new Error('Plaid client not available');
          }
          return client.accountsGet({
            access_token: accessToken,
            options: {
              include_optional_identity: true
            }
          });
        },
        'accountsGet'
      );

      const accounts = response.data?.accounts || [];
      
      // Store encrypted accounts
      const storedAccounts: StoredPlaidAccount[] = [];
      for (const account of accounts) {
        const storedAccount = await this.storeAccount(account, token);
        storedAccounts.push(storedAccount);
      }

      // Update token sync time
      await this.tokenManager.recordSync(token.itemId);

      this.logger.info('Accounts synced successfully', {
        userId: token.userId,
        itemId: token.itemId,
        accountCount: accounts.length
      });

      return {
        userId: token.userId,
        itemId: token.itemId,
        accounts: accounts as PlaidAccount[],
        syncedAt: new Date()
      };
    } catch (error) {
      this.logger.error('Failed to sync accounts', {
        userId: token.userId,
        itemId: token.itemId,
        error: (error as Error).message
      });
      throw error;
    }
  }

  /**
   * Store an account with encrypted data
   * 
   * @param account - Plaid account data
   * @param token - Stored Plaid token
   * @returns Stored account
   */
  async storeAccount(
    account: PlaidAccount,
    token: StoredPlaidToken
  ): Promise<StoredPlaidAccount> {
    // Encrypt account data
    const encryptedAccountData = await encryptAccountData(
      {
        name: account.name,
        official_name: account.official_name,
        owners: account.owners
      },
      this.encryptionService,
      {
        userId: token.userId,
        itemId: token.itemId,
        accountId: account.account_id,
        purpose: 'plaid_account_storage'
      }
    );

    // Encrypt balance data if available
    let encryptedBalanceData: string | undefined;
    if (account.balances) {
      const balanceEncryption = await encryptAccountData(
        account.balances as unknown as Record<string, unknown>,
        this.encryptionService,
        {
          userId: token.userId,
          itemId: token.itemId,
          accountId: account.account_id,
          purpose: 'plaid_balance_storage'
        }
      );
      encryptedBalanceData = balanceEncryption.ciphertext;
    }

    const storedAccount: StoredPlaidAccount = {
      accountId: account.account_id,
      userId: token.userId,
      itemId: token.itemId,
      encryptedAccountData: encryptedAccountData.ciphertext,
      accountType: account.type,
      accountSubtype: account.subtype,
      mask: account.mask,
      encryptedBalanceData,
      institutionId: token.institutionId,
      institutionName: token.institutionName,
      createdAt: new Date(),
      updatedAt: new Date(),
      isActive: true
    };

    // Save to Firestore
    const docRef = this.db.collection(this.accountsCollectionName).doc(account.account_id);
    await docRef.set({
      ...storedAccount,
      createdAt: storedAccount.createdAt.toISOString(),
      updatedAt: storedAccount.updatedAt.toISOString()
    }, { merge: true });

    return storedAccount;
  }

  /**
   * Get accounts for a user
   * 
   * @param userId - User ID
   * @returns Array of stored accounts
   */
  async getUserAccounts(userId: string): Promise<StoredPlaidAccount[]> {
    const snapshot = await this.db.collection(this.accountsCollectionName)
      .where('userId', '==', userId)
      .where('isActive', '==', true)
      .get();

    return snapshot.docs.map((doc: any) => {
      const data = doc.data();
      return {
        ...data,
        createdAt: new Date(data.createdAt),
        updatedAt: new Date(data.updatedAt)
      } as StoredPlaidAccount;
    });
  }

  /**
   * Get accounts for an item
   * 
   * @param itemId - Plaid item ID
   * @returns Array of stored accounts
   */
  async getItemAccounts(itemId: string): Promise<StoredPlaidAccount[]> {
    const snapshot = await this.db.collection(this.accountsCollectionName)
      .where('itemId', '==', itemId)
      .where('isActive', '==', true)
      .get();

    return snapshot.docs.map((doc: any) => {
      const data = doc.data();
      return {
        ...data,
        createdAt: new Date(data.createdAt),
        updatedAt: new Date(data.updatedAt)
      } as StoredPlaidAccount;
    });
  }

  /**
   * Get decrypted account data
   * 
   * @param accountId - Account ID
   * @returns Decrypted account data
   */
  async getDecryptedAccountData(accountId: string): Promise<Record<string, unknown> | null> {
    const docRef = this.db.collection(this.accountsCollectionName).doc(accountId);
    const doc = await docRef.get();

    if (!doc.exists) {
      return null;
    }

    const data = doc.data();
    if (!data?.encryptedAccountData) {
      return null;
    }

    const decrypted = await this.encryptionService.decrypt(
      data.encryptedAccountData,
      DataClassification.FINANCIAL_DATA
    );

    return JSON.parse(decrypted.plaintext.toString());
  }

  /**
   * Remove an account (soft delete)
   * 
   * @param accountId - Account ID
   */
  async removeAccount(accountId: string): Promise<void> {
    const docRef = this.db.collection(this.accountsCollectionName).doc(accountId);
    await docRef.update({
      isActive: false,
      updatedAt: new Date().toISOString()
    });

    this.logger.info('Account removed', { accountId });
  }

  /**
   * Remove all accounts for an item
   * 
   * @param itemId - Plaid item ID
   */
  async removeItemAccounts(itemId: string): Promise<void> {
    const snapshot = await this.db.collection(this.accountsCollectionName)
      .where('itemId', '==', itemId)
      .get();

    const batch = this.db.batch();
    snapshot.docs.forEach((doc: any) => {
      batch.update(doc.ref, {
        isActive: false,
        updatedAt: new Date().toISOString()
      });
    });
    await batch.commit();

    this.logger.info('Item accounts removed', { itemId });
  }
}
