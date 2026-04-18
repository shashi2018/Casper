/**
 * Casper Plaid Integration - Token Manager
 * 
 * Manages Plaid access tokens with encryption, storage, and rotation.
 * 
 * @module @casper/integrations/plaid/client/token-manager
 */

import { 
  StoredPlaidToken, 
  PlaidProduct, 
  PlaidItemError,
  PlaidLinkTokenResponse,
  PlaidPublicTokenResponse
} from '../types';
import { PlaidIntegrationConfig } from '../types';
import { EncryptionService } from '../../../utils/encryption';
import { DataClassification } from '../../../utils/encryption/types';
import { getLogger } from '../../../bot/utils/logger';

// Shim for Firestore types
type FirestoreDb = any;
type DocumentReference = any;
type DocumentSnapshot = any;
type QuerySnapshot = any;

/**
 * Token storage interface
 */
export interface TokenStorage {
  /** Save a token */
  saveToken(token: StoredPlaidToken): Promise<void>;
  /** Get a token by item ID */
  getToken(itemId: string): Promise<StoredPlaidToken | null>;
  /** Get all tokens for a user */
  getUserTokens(userId: string): Promise<StoredPlaidToken[]>;
  /** Delete a token */
  deleteToken(itemId: string): Promise<void>;
  /** Update token metadata */
  updateToken(itemId: string, updates: Partial<StoredPlaidToken>): Promise<void>;
}

/**
 * Token encryption service interface
 */
export interface TokenEncryptionService {
  /** Encrypt access token */
  encryptAccessToken(token: string): Promise<string>;
  /** Decrypt access token */
  decryptAccessToken(encryptedToken: string): Promise<string>;
}

/**
 * Token manager configuration
 */
export interface TokenManagerConfig {
  /** Token collection name in Firestore */
  tokenCollectionName: string;
  /** Token refresh threshold in seconds */
  tokenRefreshThresholdSeconds: number;
}

/**
 * Plaid Token Manager
 * 
 * Manages Plaid access tokens with:
 * - Encryption using Cloud KMS
 * - Secure storage in Firestore
 * - Token rotation and refresh
 * - Link token creation
 * - Public token exchange
 */
export class PlaidTokenManager {
  private readonly config: PlaidIntegrationConfig;
  private readonly encryptionService: EncryptionService;
  private readonly storage: TokenStorage;
  private readonly logger: ReturnType<typeof getLogger>;
  private plaidClient: any;

  /**
   * Create a new token manager
   * 
   * @param config - Plaid integration configuration
   * @param encryptionService - Encryption service for token encryption
   * @param storage - Token storage implementation
   * @param plaidClient - Plaid API client
   */
  constructor(
    config: PlaidIntegrationConfig,
    encryptionService: EncryptionService,
    storage: TokenStorage,
    plaidClient?: any
  ) {
    this.config = config;
    this.encryptionService = encryptionService;
    this.storage = storage;
    this.plaidClient = plaidClient;
    this.logger = getLogger();
  }

  /**
   * Create a link token for Plaid Link initialization
   * 
   * @param userId - User ID for the link session
   * @param products - Products to request
   * @param options - Additional link token options
   * @returns Link token response
   */
  async createLinkToken(
    userId: string,
    products: PlaidProduct[] = this.config.defaultProducts,
    options?: {
      webhook?: string;
      accessToken?: string;
      accountFilters?: Record<string, unknown>;
      institutionId?: string;
    }
  ): Promise<PlaidLinkTokenResponse> {
    this.logger.info('Creating Plaid link token', {
      userId,
      products,
      environment: this.config.environment
    });

    const linkTokenConfig = {
      client_name: this.config.clientName,
      language: this.config.defaultLanguage,
      country_codes: this.config.defaultCountryCodes,
      products: products,
      user: {
        client_user_id: userId
      },
      webhook: options?.webhook || this.config.webhookBaseUrl ? 
        `${this.config.webhookBaseUrl}${this.config.webhookPath || '/webhooks/plaid'}` : undefined,
      access_token: options?.accessToken,
      account_filters: options?.accountFilters,
      redirect_uri: undefined,
      optional: options?.institutionId ? {
        institution_id: options.institutionId
      } : undefined
    };

    // Remove undefined values
    const cleanConfig = Object.fromEntries(
      Object.entries(linkTokenConfig).filter(([_, v]) => v !== undefined)
    );

    try {
      const response = await this.plaidClient.executeWithRetry(
        async () => {
          const client = this.plaidClient.getClient();
          if (!client) {
            throw new Error('Plaid client not available');
          }
          return client.linkTokenCreate(cleanConfig);
        },
        'linkTokenCreate'
      );

      return {
        link_token: response.data?.link_token,
        expiration: response.data?.expiration,
        request_id: response.data?.request_id
      };
    } catch (error) {
      this.logger.error('Failed to create Plaid link token', {
        userId,
        error: (error as Error).message
      });
      throw error;
    }
  }

  /**
   * Exchange a public token for an access token
   * 
   * @param publicToken - Public token from Plaid Link
   * @param userId - User ID
   * @param metadata - Link session metadata
   * @returns Stored token
   */
  async exchangePublicToken(
    publicToken: string,
    userId: string,
    metadata: {
      institutionId: string;
      institutionName: string;
      accountIds: string[];
    }
  ): Promise<StoredPlaidToken> {
    this.logger.info('Exchanging public token for access token', {
      userId,
      institutionId: metadata.institutionId
    });

    try {
      const response = await this.plaidClient.executeWithRetry(
        async () => {
          const client = this.plaidClient.getClient();
          if (!client) {
            throw new Error('Plaid client not available');
          }
          return client.itemPublicTokenExchange({
            public_token: publicToken
          });
        },
        'itemPublicTokenExchange'
      );

      const accessToken = response.data?.access_token;
      const itemId = response.data?.item_id;

      if (!accessToken || !itemId) {
        throw new Error('Invalid response from Plaid token exchange');
      }

      // Encrypt the access token
      const encryptedAccessToken = await this.encryptionService.encryptPaymentData(
        accessToken,
        { userId, itemId, purpose: 'plaid_access_token' }
      );

      // Create stored token
      const storedToken: StoredPlaidToken = {
        userId,
        itemId,
        encryptedAccessToken: encryptedAccessToken.ciphertext,
        institutionId: metadata.institutionId,
        institutionName: metadata.institutionName,
        products: this.config.defaultProducts,
        createdAt: new Date(),
        updatedAt: new Date(),
        version: 1
      };

      // Save token to storage
      await this.storage.saveToken(storedToken);

      this.logger.info('Public token exchanged successfully', {
        userId,
        itemId,
        institutionId: metadata.institutionId
      });

      return storedToken;
    } catch (error) {
      this.logger.error('Failed to exchange public token', {
        userId,
        error: (error as Error).message
      });
      throw error;
    }
  }

  /**
   * Get decrypted access token for an item
   * 
   * @param itemId - Plaid item ID
   * @returns Decrypted access token
   */
  async getDecryptedAccessToken(itemId: string): Promise<string> {
    const storedToken = await this.storage.getToken(itemId);
    
    if (!storedToken) {
      throw new Error(`No token found for item: ${itemId}`);
    }

    try {
      const decrypted = await this.encryptionService.decryptPaymentData(
        storedToken.encryptedAccessToken,
        { userId: storedToken.userId, itemId, purpose: 'plaid_access_token' }
      );

      return decrypted.plaintext.toString();
    } catch (error) {
      this.logger.error('Failed to decrypt access token', {
        itemId,
        error: (error as Error).message
      });
      throw error;
    }
  }

  /**
   * Get all tokens for a user
   * 
   * @param userId - User ID
   * @returns Array of stored tokens
   */
  async getUserTokens(userId: string): Promise<StoredPlaidToken[]> {
    return this.storage.getUserTokens(userId);
  }

  /**
   * Get a specific token by item ID
   * 
   * @param itemId - Plaid item ID
   * @returns Stored token or null
   */
  async getToken(itemId: string): Promise<StoredPlaidToken | null> {
    return this.storage.getToken(itemId);
  }

  /**
   * Update token metadata
   * 
   * @param itemId - Plaid item ID
   * @param updates - Token updates
   */
  async updateToken(itemId: string, updates: Partial<StoredPlaidToken>): Promise<void> {
    await this.storage.updateToken(itemId, {
      ...updates,
      updatedAt: new Date()
    });
  }

  /**
   * Record a sync completion
   * 
   * @param itemId - Plaid item ID
   */
  async recordSync(itemId: string): Promise<void> {
    await this.storage.updateToken(itemId, {
      lastSyncedAt: new Date(),
      updatedAt: new Date()
    });
  }

  /**
   * Record an error for an item
   * 
   * @param itemId - Plaid item ID
   * @param error - Item error
   */
  async recordError(itemId: string, error: PlaidItemError): Promise<void> {
    await this.storage.updateToken(itemId, {
      error,
      updatedAt: new Date()
    });
  }

  /**
   * Clear an error for an item
   * 
   * @param itemId - Plaid item ID
   */
  async clearError(itemId: string): Promise<void> {
    await this.storage.updateToken(itemId, {
      error: undefined,
      updatedAt: new Date()
    });
  }

  /**
   * Remove a token (when user disconnects)
   * 
   * @param itemId - Plaid item ID
   */
  async removeToken(itemId: string): Promise<void> {
    this.logger.info('Removing Plaid token', { itemId });
    await this.storage.deleteToken(itemId);
  }

  /**
   * Check if a token needs refresh based on consent expiration
   * 
   * @param token - Stored token
   * @returns Whether token needs refresh
   */
  needsRefresh(token: StoredPlaidToken): boolean {
    if (!token.consentExpirationTime) {
      return false;
    }

    const thresholdMs = this.config.tokenRefreshThresholdSeconds * 1000;
    const expiryTime = new Date(token.consentExpirationTime).getTime();
    const now = Date.now();

    return (expiryTime - now) < thresholdMs;
  }
}

/**
 * Create a Firestore-based token storage
 * 
 * @param db - Firestore database instance
 * @param collectionName - Collection name
 * @returns Token storage implementation
 */
export function createFirestoreTokenStorage(
  db: FirestoreDb,
  collectionName: string = 'plaid_tokens'
): TokenStorage {
  return {
    async saveToken(token: StoredPlaidToken): Promise<void> {
      const docRef = db.collection(collectionName).doc(token.itemId);
      await docRef.set({
        ...token,
        createdAt: token.createdAt.toISOString(),
        updatedAt: token.updatedAt.toISOString(),
        lastSyncedAt: token.lastSyncedAt?.toISOString(),
        consentExpirationTime: token.consentExpirationTime?.toISOString(),
        error: token.error ? {
          ...token.error,
          timestamp: token.error.timestamp.toISOString()
        } : undefined
      }, { merge: true });
    },

    async getToken(itemId: string): Promise<StoredPlaidToken | null> {
      const docRef = db.collection(collectionName).doc(itemId);
      const doc = await docRef.get();
      
      if (!doc.exists) {
        return null;
      }

      const data = doc.data();
      return parseStoredToken(data);
    },

    async getUserTokens(userId: string): Promise<StoredPlaidToken[]> {
      const snapshot = await db.collection(collectionName)
        .where('userId', '==', userId)
        .get();

      return snapshot.docs
        .map((doc: DocumentSnapshot) => parseStoredToken(doc.data()))
        .filter((token: StoredPlaidToken | null): token is StoredPlaidToken => token !== null);
    },

    async deleteToken(itemId: string): Promise<void> {
      const docRef = db.collection(collectionName).doc(itemId);
      await docRef.delete();
    },

    async updateToken(itemId: string, updates: Partial<StoredPlaidToken>): Promise<void> {
      const docRef = db.collection(collectionName).doc(itemId);
      const updateData: Record<string, any> = { ...updates };
      
      // Convert dates to ISO strings
      if (updates.updatedAt) {
        updateData.updatedAt = updates.updatedAt.toISOString();
      }
      if (updates.lastSyncedAt) {
        updateData.lastSyncedAt = updates.lastSyncedAt.toISOString();
      }
      if (updates.consentExpirationTime) {
        updateData.consentExpirationTime = updates.consentExpirationTime.toISOString();
      }
      if (updates.error) {
        updateData.error = {
          ...updates.error,
          timestamp: updates.error.timestamp.toISOString()
        };
      }

      await docRef.update(updateData);
    }
  };
}

/**
 * Parse raw Firestore data into a StoredPlaidToken
 */
function parseStoredToken(data: Record<string, any> | undefined): StoredPlaidToken | null {
  if (!data) return null;

  return {
    userId: data.userId,
    itemId: data.itemId,
    encryptedAccessToken: data.encryptedAccessToken,
    institutionId: data.institutionId,
    institutionName: data.institutionName,
    products: data.products || [],
    available_products: data.available_products,
    billingStartDate: data.billingStartDate ? new Date(data.billingStartDate) : undefined,
    consentExpirationTime: data.consentExpirationTime ? new Date(data.consentExpirationTime) : undefined,
    error: data.error ? {
      ...data.error,
      timestamp: new Date(data.error.timestamp)
    } : undefined,
    createdAt: new Date(data.createdAt),
    updatedAt: new Date(data.updatedAt),
    lastSyncedAt: data.lastSyncedAt ? new Date(data.lastSyncedAt) : undefined,
    version: data.version || 1,
    webhookUrl: data.webhookUrl
  };
}

/**
 * Create a token encryption service adapter
 * 
 * @param encryptionService - Main encryption service
 * @returns Token encryption service
 */
export function createTokenEncryptionAdapter(
  encryptionService: EncryptionService
): TokenEncryptionService {
  return {
    async encryptAccessToken(token: string): Promise<string> {
      const result = await encryptionService.encryptPaymentData(token);
      return result.ciphertext;
    },

    async decryptAccessToken(encryptedToken: string): Promise<string> {
      const result = await encryptionService.decryptPaymentData(encryptedToken);
      return result.plaintext.toString();
    }
  };
}

/**
 * Factory function to create a token manager
 * 
 * @param config - Plaid integration configuration
 * @param db - Firestore database instance
 * @param encryptionService - Encryption service
 * @param plaidClient - Plaid API client
 * @returns Token manager instance
 */
export async function createTokenManager(
  config: PlaidIntegrationConfig,
  db: FirestoreDb,
  encryptionService: EncryptionService,
  plaidClient?: any
): Promise<PlaidTokenManager> {
  const storage = createFirestoreTokenStorage(db);
  return new PlaidTokenManager(config, encryptionService, storage, plaidClient);
}
