/**
 * Casper Google Integration - Token Manager
 * 
 * Secure token storage and management with encryption integration,
 * automatic token refresh, and expiration handling.
 * 
 * @module @casper/integrations/google/oauth/token-manager
 */

import { StoredOAuthToken, GoogleServiceType, GoogleTokenResponse, TokenRefreshResult, GoogleApiErrorClass, GoogleApiErrorType } from '../types';
import { getGoogleConfig } from '../config';
import { refreshAccessToken } from './client';
import { getLogger } from '../../../bot/utils/logger';

// Shim for crypto
declare const crypto: {
  randomUUID(): string;
};

/**
 * Token storage interface
 */
export interface TokenStorage {
  /** Save token to storage */
  saveToken(token: StoredOAuthToken): Promise<void>;
  /** Get token from storage */
  getToken(userId: string, serviceType: GoogleServiceType): Promise<StoredOAuthToken | null>;
  /** Delete token from storage */
  deleteToken(userId: string, serviceType: GoogleServiceType): Promise<void>;
  /** List all tokens for a user */
  listUserTokens(userId: string): Promise<StoredOAuthToken[]>;
}

/**
 * Encryption service interface
 */
export interface TokenEncryptionService {
  /** Encrypt data */
  encrypt(plaintext: string): Promise<string>;
  /** Decrypt data */
  decrypt(ciphertext: string): Promise<string>;
}

/**
 * Token Manager configuration
 */
export interface TokenManagerConfig {
  /** Token storage implementation */
  storage: TokenStorage;
  /** Encryption service for token encryption */
  encryption: TokenEncryptionService;
  /** Token refresh threshold in seconds (override config) */
  refreshThresholdSeconds?: number;
}

/**
 * Token Manager class
 * 
 * Handles secure storage, retrieval, and refresh of OAuth tokens.
 * Integrates with the existing encryption service for secure token storage.
 */
export class TokenManager {
  private storage: TokenStorage;
  private encryption: TokenEncryptionService;
  private refreshThresholdMs: number;
  private logger = getLogger();

  constructor(config: TokenManagerConfig) {
    this.storage = config.storage;
    this.encryption = config.encryption;
    
    const googleConfig = getGoogleConfig();
    this.refreshThresholdMs = (config.refreshThresholdSeconds ?? googleConfig.tokenRefreshThresholdSeconds) * 1000;
  }

  /**
   * Store OAuth tokens securely
   */
  async storeTokens(
    userId: string,
    serviceType: GoogleServiceType,
    tokenResponse: GoogleTokenResponse,
    existingToken?: StoredOAuthToken
  ): Promise<StoredOAuthToken> {
    const logger = getLogger();
    
    // Encrypt access token
    const encryptedAccessToken = await this.encryption.encrypt(tokenResponse.access_token);
    
    // Encrypt refresh token if present
    let encryptedRefreshToken: string | undefined;
    if (tokenResponse.refresh_token) {
      encryptedRefreshToken = await this.encryption.encrypt(tokenResponse.refresh_token);
    } else if (existingToken?.encryptedRefreshToken) {
      // Keep existing refresh token if not provided
      encryptedRefreshToken = existingToken.encryptedRefreshToken;
    }

    // Parse granted scopes
    const grantedScopes = tokenResponse.scope 
      ? tokenResponse.scope.split(' ') 
      : existingToken?.grantedScopes || [];

    // Calculate expiry
    const now = new Date();
    const accessTokenExpiry = new Date(now.getTime() + tokenResponse.expires_in * 1000);

    // Create or update token
    const storedToken: StoredOAuthToken = {
      userId,
      serviceType,
      encryptedAccessToken,
      encryptedRefreshToken,
      accessTokenExpiry,
      grantedScopes,
      createdAt: existingToken?.createdAt || now,
      lastRefreshedAt: now,
      version: (existingToken?.version || 0) + 1
    };

    // Save to storage
    await this.storage.saveToken(storedToken);
    
    logger.info('OAuth tokens stored securely', {
      userId,
      serviceType,
      hasRefreshToken: !!encryptedRefreshToken,
      expiresIn: tokenResponse.expires_in,
      version: storedToken.version
    });

    return storedToken;
  }

  /**
   * Get access token for a user and service
   * 
   * Automatically refreshes if token is expired or about to expire
   */
  async getAccessToken(
    userId: string,
    serviceType: GoogleServiceType
  ): Promise<string> {
    const logger = getLogger();
    
    // Get stored token
    const storedToken = await this.storage.getToken(userId, serviceType);
    if (!storedToken) {
      throw new GoogleApiErrorClass(
        'No OAuth token found for user',
        GoogleApiErrorType.AUTH_ERROR,
        { statusCode: 401 }
      );
    }

    // Check if token needs refresh
    const now = new Date();
    const timeUntilExpiry = storedToken.accessTokenExpiry.getTime() - now.getTime();
    
    if (timeUntilExpiry <= this.refreshThresholdMs) {
      logger.info('Access token expired or expiring soon, refreshing', {
        userId,
        serviceType,
        timeUntilExpiryMs: timeUntilExpiry
      });
      
      // Refresh token
      const refreshResult = await this.refreshToken(storedToken);
      if (!refreshResult.success) {
        throw new GoogleApiErrorClass(
          `Token refresh failed: ${refreshResult.error}`,
          GoogleApiErrorType.TOKEN_EXPIRED,
          { statusCode: 401 }
        );
      }
      
      return refreshResult.encryptedAccessToken 
        ? await this.encryption.decrypt(refreshResult.encryptedAccessToken)
        : storedToken.encryptedAccessToken 
          ? await this.encryption.decrypt(storedToken.encryptedAccessToken)
          : '';
    }

    // Decrypt and return access token
    return this.encryption.decrypt(storedToken.encryptedAccessToken);
  }

  /**
   * Refresh an OAuth token
   */
  async refreshToken(storedToken: StoredOAuthToken): Promise<TokenRefreshResult> {
    const logger = getLogger();
    
    if (!storedToken.encryptedRefreshToken) {
      logger.error('Cannot refresh token: no refresh token available', {
        userId: storedToken.userId,
        serviceType: storedToken.serviceType
      });
      
      return {
        success: false,
        error: 'No refresh token available',
        refreshedAt: new Date()
      };
    }

    try {
      // Decrypt refresh token
      const refreshToken = await this.encryption.decrypt(storedToken.encryptedRefreshToken);
      
      // Call Google to refresh token
      const tokenResponse = await refreshAccessToken(refreshToken);
      
      // Encrypt new access token
      const encryptedAccessToken = await this.encryption.encrypt(tokenResponse.access_token);
      
      // Calculate new expiry
      const now = new Date();
      const accessTokenExpiry = new Date(now.getTime() + tokenResponse.expires_in * 1000);
      
      // Update stored token
      const updatedToken: StoredOAuthToken = {
        ...storedToken,
        encryptedAccessToken,
        accessTokenExpiry,
        lastRefreshedAt: now,
        version: storedToken.version + 1,
        grantedScopes: tokenResponse.scope 
          ? tokenResponse.scope.split(' ') 
          : storedToken.grantedScopes
      };

      // Save updated token
      await this.storage.saveToken(updatedToken);
      
      logger.info('Token refreshed successfully', {
        userId: storedToken.userId,
        serviceType: storedToken.serviceType,
        newExpiry: accessTokenExpiry.toISOString()
      });

      return {
        success: true,
        encryptedAccessToken,
        accessTokenExpiry,
        refreshedAt: now
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error('Token refresh failed', {
        userId: storedToken.userId,
        serviceType: storedToken.serviceType,
        error: errorMessage
      });

      return {
        success: false,
        error: errorMessage,
        refreshedAt: new Date()
      };
    }
  }

  /**
   * Revoke and delete tokens
   */
  async revokeTokens(userId: string, serviceType: GoogleServiceType): Promise<void> {
    const logger = getLogger();
    
    const storedToken = await this.storage.getToken(userId, serviceType);
    if (!storedToken) {
      logger.warn('No token found to revoke', { userId, serviceType });
      return;
    }

    try {
      // Decrypt and revoke access token
      const accessToken = await this.encryption.decrypt(storedToken.encryptedAccessToken);
      await this.revokeTokenExternally(accessToken);

      // Decrypt and revoke refresh token if available
      if (storedToken.encryptedRefreshToken) {
        const refreshToken = await this.encryption.decrypt(storedToken.encryptedRefreshToken);
        await this.revokeTokenExternally(refreshToken);
      }
    } catch (error) {
      logger.warn('Error during token revocation, continuing with deletion', {
        userId,
        serviceType,
        error: error instanceof Error ? error.message : String(error)
      });
    }

    // Delete token from storage regardless of revocation success
    await this.storage.deleteToken(userId, serviceType);
    
    logger.info('Tokens revoked and deleted', { userId, serviceType });
  }

  /**
   * Revoke token with Google
   */
  private async revokeTokenExternally(token: string): Promise<void> {
    const revokeUrl = `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`;
    
    try {
      await fetch(revokeUrl, { method: 'POST' });
    } catch {
      // Ignore errors during revocation
    }
  }

  /**
   * Check if user has valid tokens for a service
   */
  async hasValidTokens(userId: string, serviceType: GoogleServiceType): Promise<boolean> {
    try {
      await this.getAccessToken(userId, serviceType);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get token metadata (without decrypting tokens)
   */
  async getTokenMetadata(
    userId: string,
    serviceType: GoogleServiceType
  ): Promise<{ hasToken: boolean; expiresAt?: Date; scopes?: string[]; version?: number } | null> {
    const storedToken = await this.storage.getToken(userId, serviceType);
    if (!storedToken) return null;

    return {
      hasToken: true,
      expiresAt: storedToken.accessTokenExpiry,
      scopes: storedToken.grantedScopes,
      version: storedToken.version
    };
  }

  /**
   * List all services a user has connected
   */
  async listConnectedServices(userId: string): Promise<GoogleServiceType[]> {
    const tokens = await this.storage.listUserTokens(userId);
    return tokens.map(t => t.serviceType);
  }

  /**
   * Check if token has specific scope
   */
  hasScope(storedToken: StoredOAuthToken, scope: string): boolean {
    return storedToken.grantedScopes.includes(scope);
  }
}

/**
 * Create a Firestore-based token storage implementation
 */
export function createFirestoreTokenStorage(db: any, collectionName: string = 'google_oauth_tokens'): TokenStorage {
  return {
    async saveToken(token: StoredOAuthToken): Promise<void> {
      const docId = `${token.userId}_${token.serviceType}`;
      await db.collection(collectionName).doc(docId).set({
        ...token,
        accessTokenExpiry: token.accessTokenExpiry.toISOString(),
        refreshTokenExpiry: token.refreshTokenExpiry?.toISOString(),
        createdAt: token.createdAt.toISOString(),
        lastRefreshedAt: token.lastRefreshedAt?.toISOString()
      }, { merge: true });
    },

    async getToken(userId: string, serviceType: GoogleServiceType): Promise<StoredOAuthToken | null> {
      const docId = `${userId}_${serviceType}`;
      const doc = await db.collection(collectionName).doc(docId).get();
      
      if (!doc.exists) return null;
      
      const data = doc.data();
      return {
        ...data,
        accessTokenExpiry: new Date(data.accessTokenExpiry),
        refreshTokenExpiry: data.refreshTokenExpiry ? new Date(data.refreshTokenExpiry) : undefined,
        createdAt: new Date(data.createdAt),
        lastRefreshedAt: data.lastRefreshedAt ? new Date(data.lastRefreshedAt) : undefined
      } as StoredOAuthToken;
    },

    async deleteToken(userId: string, serviceType: GoogleServiceType): Promise<void> {
      const docId = `${userId}_${serviceType}`;
      await db.collection(collectionName).doc(docId).delete();
    },

    async listUserTokens(userId: string): Promise<StoredOAuthToken[]> {
      const snapshot = await db.collection(collectionName)
        .where('userId', '==', userId)
        .get();
      
      return snapshot.docs.map((doc: any) => {
        const data = doc.data();
        return {
          ...data,
          accessTokenExpiry: new Date(data.accessTokenExpiry),
          refreshTokenExpiry: data.refreshTokenExpiry ? new Date(data.refreshTokenExpiry) : undefined,
          createdAt: new Date(data.createdAt),
          lastRefreshedAt: data.lastRefreshedAt ? new Date(data.lastRefreshedAt) : undefined
        } as StoredOAuthToken;
      });
    }
  };
}

/**
 * Create an encryption adapter for the existing EncryptionService
 */
export function createEncryptionAdapter(encryptionService: any): TokenEncryptionService {
  return {
    async encrypt(plaintext: string): Promise<string> {
      // Use the existing encryption service's envelope encryption
      const result = await encryptionService.encryptUserData(plaintext);
      return result.encryptedData;
    },

    async decrypt(ciphertext: string): Promise<string> {
      // Use the existing encryption service's envelope decryption
      const result = await encryptionService.decryptUserData(ciphertext);
      return result.decryptedData;
    }
  };
}

/**
 * Create a TokenManager with default Firestore storage and encryption
 */
export async function createTokenManager(
  db: any,
  encryptionService: any,
  collectionName?: string
): Promise<TokenManager> {
  const storage = createFirestoreTokenStorage(db, collectionName);
  const encryption = createEncryptionAdapter(encryptionService);
  
  return new TokenManager({ storage, encryption });
}
