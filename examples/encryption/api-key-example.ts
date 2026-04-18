/**
 * Casper - API Key Management Example
 * 
 * Demonstrates secure storage and retrieval of third-party API credentials
 * using the Casper encryption utilities and Secret Manager.
 * 
 * This example shows:
 * - API key encryption and secure storage
 * - OAuth token management with Secret Manager
 * - Service account credential handling
 * - API key rotation patterns
 * - Multi-tenant API credential isolation
 * 
 * @module examples/encryption/api-key-example
 */

import {
  EncryptionService,
  DataClassification,
  EncryptionLogger,
  AuditLogEntry
} from '../../src/utils/encryption';
import { SecretManagerClient } from '../../src/utils/secrets';

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * Third-party API credential
 */
interface ApiCredential {
  id: string;
  provider: string;
  apiKey: string;
  apiSecret?: string;
  environment: 'development' | 'staging' | 'production';
  tenantId?: string; // For multi-tenant isolation
  scopes?: string[];
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Encrypted API credential for storage
 */
interface EncryptedApiCredential {
  id: string;
  provider: string;
  encryptedApiKey: string;
  encryptedApiSecret?: string;
  environment: string;
  tenantId?: string;
  scopes?: string[];
  expiresAt?: Date;
  encryptionMetadata: EncryptionMetadata;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * OAuth token pair
 */
interface OAuthToken {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  scope: string;
  provider: string;
  userId: string;
  issuedAt: Date;
}

/**
 * Stored OAuth tokens (encrypted)
 */
interface StoredOAuthToken {
  id: string;
  provider: string;
  userId: string;
  encryptedTokenData: string; // JSON string of encrypted token
  scope: string;
  expiresAt: Date;
  encryptionMetadata: EncryptionMetadata;
  createdAt: Date;
}

/**
 * Service account credentials
 */
interface ServiceAccountCredential {
  id: string;
  name: string;
  privateKey: string;
  clientId: string;
  clientEmail: string;
  projectId: string;
  scopes: string[];
}

/**
 * Encrypted service account credential
 */
interface EncryptedServiceAccountCredential {
  id: string;
  name: string;
  encryptedPrivateKey: string;
  clientId: string;
  encryptedClientEmail: string;
  projectId: string;
  scopes: string[];
  encryptionMetadata: EncryptionMetadata;
  createdAt: Date;
}

/**
 * Encryption metadata
 */
interface EncryptionMetadata {
  encryptedAt: Date;
  keyResourceId: string;
  dataClassification: DataClassification;
  complianceFrameworks: string[];
}

/**
 * API key rotation configuration
 */
interface ApiKeyRotationConfig {
  rotationIntervalDays: number;
  notifyBeforeExpiryDays: number;
  autoRotate: boolean;
}

// ============================================================================
// API Key Management Service
// ============================================================================

/**
 * Service for managing API keys and credentials securely
 * 
 * Security considerations:
 * - API keys should never be logged or exposed in error messages
 * - Keys should be encrypted at rest using SOC2-compliant encryption
 * - Different environments should use different encryption keys
 * - Multi-tenant isolation requires tenant-specific encryption context
 * - OAuth refresh tokens are long-lived and need strong protection
 */
class ApiKeyManagementService {
  private readonly encryptionService: EncryptionService;
  private readonly secretManagerClient: SecretManagerClient;
  private readonly rotationConfigs: Map<string, ApiKeyRotationConfig>;

  constructor(
    encryptionService: EncryptionService,
    secretManagerClient: SecretManagerClient
  ) {
    this.encryptionService = encryptionService;
    this.secretManagerClient = secretManagerClient;
    this.rotationConfigs = new Map();
  }

  /**
   * Encrypt and store an API credential
   * 
   * SOC2 Requirements:
   * - API keys must be encrypted at rest
   * - Access to keys must be audited
   * - Keys should be rotated periodically
   * 
   * @param credential - API credential to store
   * @returns Encrypted credential ready for storage
   */
  async storeApiCredential(credential: ApiCredential): Promise<EncryptedApiCredential> {
    try {
      console.log('[ApiKeyManagement] Storing API credential:', credential.id);

      // Encrypt API key and secret using API key classification
      // This uses the api-keys-keyring with SOC2 compliance
      const [apiKeyResult, apiSecretResult] = await Promise.all([
        this.encryptionService.encrypt(
          credential.apiKey,
          DataClassification.API_KEYS,
          undefined,
          { credentialId: credential.id, provider: credential.provider }
        ),
        credential.apiSecret
          ? this.encryptionService.encrypt(
              credential.apiSecret,
              DataClassification.API_KEYS,
              undefined,
              { credentialId: credential.id, provider: credential.provider }
            )
          : Promise.resolve(null)
      ]);

      const encryptedCredential: EncryptedApiCredential = {
        id: credential.id,
        provider: credential.provider,
        encryptedApiKey: apiKeyResult.ciphertext,
        encryptedApiSecret: apiSecretResult?.ciphertext,
        environment: credential.environment,
        tenantId: credential.tenantId,
        scopes: credential.scopes,
        expiresAt: credential.expiresAt,
        encryptionMetadata: {
          encryptedAt: new Date(),
          keyResourceId: apiKeyResult.keyResourceId,
          dataClassification: DataClassification.API_KEYS,
          complianceFrameworks: ['SOC2']
        },
        createdAt: credential.createdAt,
        updatedAt: credential.updatedAt
      };

      console.log('[ApiKeyManagement] API credential stored securely');
      return encryptedCredential;
    } catch (error) {
      console.error('[ApiKeyManagement] Failed to store API credential:', error);
      throw new Error(`API credential storage failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Retrieve and decrypt an API credential
   * 
   * @param encryptedCredential - Encrypted credential from storage
   * @returns Decrypted API credential
   */
  async retrieveApiCredential(encryptedCredential: EncryptedApiCredential): Promise<ApiCredential> {
    try {
      console.log('[ApiKeyManagement] Retrieving API credential:', encryptedCredential.id);

      // Decrypt API key
      const apiKeyResult = await this.encryptionService.decrypt(
        encryptedCredential.encryptedApiKey,
        DataClassification.API_KEYS
      );

      // Decrypt API secret if present
      let apiSecret: string | undefined;
      if (encryptedCredential.encryptedApiSecret) {
        const apiSecretResult = await this.encryptionService.decrypt(
          encryptedCredential.encryptedApiSecret,
          DataClassification.API_KEYS
        );
        apiSecret = apiSecretResult.plaintext.toString('utf8');
      }

      const credential: ApiCredential = {
        id: encryptedCredential.id,
        provider: encryptedCredential.provider,
        apiKey: apiKeyResult.plaintext.toString('utf8'),
        apiSecret,
        environment: encryptedCredential.environment as ApiCredential['environment'],
        tenantId: encryptedCredential.tenantId,
        scopes: encryptedCredential.scopes,
        expiresAt: encryptedCredential.expiresAt,
        createdAt: encryptedCredential.createdAt,
        updatedAt: encryptedCredential.updatedAt
      };

      console.log('[ApiKeyManagement] API credential retrieved successfully');
      return credential;
    } catch (error) {
      console.error('[ApiKeyManagement] Failed to retrieve API credential:', error);
      throw new Error(`API credential retrieval failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Store OAuth tokens using Secret Manager
   * 
   * OAuth tokens are best stored in Secret Manager because:
   * - They have built-in versioning for rotation
   * - Access can be audited centrally
   * - Automatic rotation handling is supported
   * 
   * @param token - OAuth token to store
   * @returns Stored OAuth token reference
   */
  async storeOAuthToken(token: OAuthToken): Promise<StoredOAuthToken> {
    try {
      console.log('[ApiKeyManagement] Storing OAuth token for:', token.provider);

      // Create secret name with provider and user context
      const secretName = `oauth-${token.provider}-${token.userId}`;

      // Encrypt the token data before storing in Secret Manager
      // This provides defense-in-depth (encrypted + access-controlled)
      const tokenJson = JSON.stringify({
        accessToken: token.accessToken,
        refreshToken: token.refreshToken,
        tokenType: token.tokenType,
        scope: token.scope,
        issuedAt: token.issuedAt.toISOString()
      });

      const envelopeResult = await this.encryptionService.encryptWithEnvelope(
        tokenJson,
        DataClassification.API_KEYS,
        { provider: token.provider, userId: token.userId }
      );

      // Store encrypted token in Secret Manager
      await this.secretManagerClient.addSecretVersion(
        secretName,
        JSON.stringify(envelopeResult)
      );

      const storedToken: StoredOAuthToken = {
        id: `oauth_${Date.now()}`,
        provider: token.provider,
        userId: token.userId,
        encryptedTokenData: JSON.stringify(envelopeResult),
        scope: token.scope,
        expiresAt: new Date(token.issuedAt.getTime() + token.expiresIn * 1000),
        encryptionMetadata: {
          encryptedAt: new Date(),
          keyResourceId: envelopeResult.kekResourceId,
          dataClassification: DataClassification.API_KEYS,
          complianceFrameworks: ['SOC2']
        },
        createdAt: new Date()
      };

      console.log('[ApiKeyManagement] OAuth token stored in Secret Manager');
      return storedToken;
    } catch (error) {
      console.error('[ApiKeyManagement] Failed to store OAuth token:', error);
      throw new Error(`OAuth token storage failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Retrieve OAuth token from Secret Manager
   * 
   * @param storedToken - Stored OAuth token reference
   * @returns Decrypted OAuth token
   */
  async retrieveOAuthToken(storedToken: StoredOAuthToken): Promise<OAuthToken> {
    try {
      console.log('[ApiKeyManagement] Retrieving OAuth token for:', storedToken.provider);

      // Try to get from Secret Manager first (may have been rotated)
      const secretName = `oauth-${storedToken.provider}-${storedToken.userId}`;
      const secretVersion = await this.secretManagerClient.accessSecret(secretName);

      // Parse the envelope result
      const envelopeResult = JSON.parse(secretVersion.payload);

      // Decrypt using envelope decryption
      const decryptionResult = await this.encryptionService.decryptWithEnvelope(envelopeResult);
      const tokenJson = decryptionResult.plaintext.toString('utf8');
      const tokenData = JSON.parse(tokenJson);

      const token: OAuthToken = {
        accessToken: tokenData.accessToken,
        refreshToken: tokenData.refreshToken,
        tokenType: tokenData.tokenType,
        expiresIn: Math.floor((storedToken.expiresAt.getTime() - Date.now()) / 1000),
        scope: storedToken.scope,
        provider: storedToken.provider,
        userId: storedToken.userId,
        issuedAt: new Date(tokenData.issuedAt)
      };

      console.log('[ApiKeyManagement] OAuth token retrieved successfully');
      return token;
    } catch (error) {
      console.error('[ApiKeyManagement] Failed to retrieve OAuth token:', error);
      throw new Error(`OAuth token retrieval failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Encrypt and store a service account credential
   * 
   * @param credential - Service account credential
   * @returns Encrypted service account credential
   */
  async storeServiceAccountCredential(
    credential: ServiceAccountCredential
  ): Promise<EncryptedServiceAccountCredential> {
    try {
      console.log('[ApiKeyManagement] Storing service account credential:', credential.id);

      // Private key requires highest security - use envelope encryption
      const privateKeyEnvelope = await this.encryptionService.encryptWithEnvelope(
        credential.privateKey,
        DataClassification.API_KEYS,
        { serviceAccountId: credential.id }
      );

      // Encrypt client email for additional protection
      const clientEmailResult = await this.encryptionService.encrypt(
        credential.clientEmail,
        DataClassification.API_KEYS
      );

      const encryptedCredential: EncryptedServiceAccountCredential = {
        id: credential.id,
        name: credential.name,
        encryptedPrivateKey: JSON.stringify(privateKeyEnvelope),
        clientId: credential.clientId,
        encryptedClientEmail: clientEmailResult.ciphertext,
        projectId: credential.projectId,
        scopes: credential.scopes,
        encryptionMetadata: {
          encryptedAt: new Date(),
          keyResourceId: privateKeyEnvelope.kekResourceId,
          dataClassification: DataClassification.API_KEYS,
          complianceFrameworks: ['SOC2']
        },
        createdAt: new Date()
      };

      console.log('[ApiKeyManagement] Service account credential stored securely');
      return encryptedCredential;
    } catch (error) {
      console.error('[ApiKeyManagement] Failed to store service account credential:', error);
      throw new Error(`Service account credential storage failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Retrieve and decrypt a service account credential
   * 
   * @param encryptedCredential - Encrypted service account credential
   * @returns Decrypted service account credential
   */
  async retrieveServiceAccountCredential(
    encryptedCredential: EncryptedServiceAccountCredential
  ): Promise<ServiceAccountCredential> {
    try {
      console.log('[ApiKeyManagement] Retrieving service account credential:', encryptedCredential.id);

      // Decrypt private key using envelope decryption
      const privateKeyEnvelope = JSON.parse(encryptedCredential.encryptedPrivateKey);
      const privateKeyResult = await this.encryptionService.decryptWithEnvelope(privateKeyEnvelope);

      // Decrypt client email
      const clientEmailResult = await this.encryptionService.decrypt(
        encryptedCredential.encryptedClientEmail,
        DataClassification.API_KEYS
      );

      const credential: ServiceAccountCredential = {
        id: encryptedCredential.id,
        name: encryptedCredential.name,
        privateKey: privateKeyResult.plaintext.toString('utf8'),
        clientId: encryptedCredential.clientId,
        clientEmail: clientEmailResult.plaintext.toString('utf8'),
        projectId: encryptedCredential.projectId,
        scopes: encryptedCredential.scopes
      };

      console.log('[ApiKeyManagement] Service account credential retrieved successfully');
      return credential;
    } catch (error) {
      console.error('[ApiKeyManagement] Failed to retrieve service account credential:', error);
      throw new Error(`Service account credential retrieval failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Configure API key rotation for a provider
   * 
   * @param provider - API provider name
   * @param config - Rotation configuration
   */
  configureRotation(provider: string, config: ApiKeyRotationConfig): void {
    this.rotationConfigs.set(provider, config);
    console.log('[ApiKeyManagement] Rotation configured for:', provider, config);
  }

  /**
   * Check if an API key needs rotation
   * 
   * @param credential - Encrypted API credential
   * @returns True if rotation is needed
   */
  needsRotation(credential: EncryptedApiCredential): boolean {
    const config = this.rotationConfigs.get(credential.provider);
    if (!config) return false;

    if (!credential.expiresAt) return false;

    const now = new Date();
    const expiryDate = credential.expiresAt;
    const daysUntilExpiry = (expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);

    return daysUntilExpiry <= config.notifyBeforeExpiryDays;
  }

  /**
   * Clear sensitive data from memory after use
   * 
   * Security: Always clear credentials from memory when done
   * 
   * @param credential - API credential to clear
   */
  clearCredential(credential: ApiCredential): void {
    // In JavaScript, we can't guarantee memory clearing,
    // but we can overwrite the values to make recovery harder
    if (credential.apiKey) {
      credential.apiKey = '';
    }
    if (credential.apiSecret) {
      credential.apiSecret = '';
    }
    console.log('[ApiKeyManagement] Credential cleared from memory');
  }
}

// ============================================================================
// Example Usage
// ============================================================================

/**
 * Example demonstrating API key management
 */
async function runApiKeyManagementExample(): Promise<void> {
  console.log('='.repeat(80));
  console.log('Casper - API Key Management Example');
  console.log('='.repeat(80));

  // Initialize encryption service
  const encryptionService = new EncryptionService('development');
  await encryptionService.initialize();

  // Create Secret Manager client
  const logger: EncryptionLogger = {
    debug: (msg: string, ctx?: Record<string, unknown>) => console.debug(`[SM] ${msg}`, ctx || ''),
    info: (msg: string, ctx?: Record<string, unknown>) => console.info(`[SM] ${msg}`, ctx || ''),
    warn: (msg: string, ctx?: Record<string, unknown>) => console.warn(`[SM] ${msg}`, ctx || ''),
    error: (msg: string, err?: Error, ctx?: Record<string, unknown>) => console.error(`[SM] ${msg}`, err?.message || '', ctx || ''),
    audit: (entry: AuditLogEntry) => console.log(`[SM AUDIT] ${entry.operation} ${entry.resourceId} ${entry.success ? 'OK' : 'FAIL'}`)
  };

  const secretManagerClient = new SecretManagerClient(
    {
      projectId: 'casper-project',
      secretPrefix: 'casper',
      enableCaching: true,
      cacheTtl: 5 * 60 * 1000,
      maxCacheSize: 1000,
      enableRotationHandling: true,
      rotationCheckInterval: 60 * 1000,
      requestTimeout: 30000,
      maxRetries: 3,
      retryDelay: 1000
    },
    logger
  );

  const apiKeyService = new ApiKeyManagementService(encryptionService, secretManagerClient);

  // Sample API credential
  const sampleCredential: ApiCredential = {
    id: 'api_001',
    provider: 'stripe',
    apiKey: 'sk_live_abc123def456ghi789',
    apiSecret: 'whsec_secret123',
    environment: 'production',
    tenantId: 'tenant_001',
    scopes: ['charges', 'customers', 'subscriptions'],
    expiresAt: new Date('2025-12-31T23:59:59Z'),
    createdAt: new Date('2024-01-01T00:00:00Z'),
    updatedAt: new Date('2024-01-01T00:00:00Z')
  };

  console.log('\n--- Original API Credential ---');
  console.log('Provider:', sampleCredential.provider);
  console.log('API Key:', sampleCredential.apiKey.substring(0, 15) + '...');
  console.log('Environment:', sampleCredential.environment);

  // Store the credential
  console.log('\n--- Storing API Credential ---');
  const encryptedCredential = await apiKeyService.storeApiCredential(sampleCredential);

  console.log('Encrypted Key ID:', encryptedCredential.id);
  console.log('Encrypted API Key (first 50 chars):', encryptedCredential.encryptedApiKey.substring(0, 50) + '...');
  console.log('Compliance:', encryptedCredential.encryptionMetadata.complianceFrameworks.join(', '));

  // Retrieve the credential
  console.log('\n--- Retrieving API Credential ---');
  const retrievedCredential = await apiKeyService.retrieveApiCredential(encryptedCredential);

  console.log('Retrieved API Key:', retrievedCredential.apiKey.substring(0, 15) + '...');
  console.log('API Key Matches:', retrievedCredential.apiKey === sampleCredential.apiKey);
  console.log('API Secret Matches:', retrievedCredential.apiSecret === sampleCredential.apiSecret);

  // Sample OAuth token
  const sampleOAuthToken: OAuthToken = {
    accessToken: 'ya29.a0AfH6SMBx...',
    refreshToken: '1//0abc123def456...',
    tokenType: 'Bearer',
    expiresIn: 3600,
    scope: 'https://www.googleapis.com/auth/userinfo.profile',
    provider: 'google',
    userId: 'usr_001',
    issuedAt: new Date()
  };

  console.log('\n--- Storing OAuth Token ---');
  const storedToken = await apiKeyService.storeOAuthToken(sampleOAuthToken);

  console.log('Stored Token ID:', storedToken.id);
  console.log('Provider:', storedToken.provider);
  console.log('Scope:', storedToken.scope);
  console.log('Expires At:', storedToken.expiresAt.toISOString());

  // Sample service account credential
  const sampleServiceAccount: ServiceAccountCredential = {
    id: 'sa_001',
    name: 'casper-storage-service',
    privateKey: `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC...
-----END PRIVATE KEY-----`,
    clientId: '123456789-abc.apps.googleusercontent.com',
    clientEmail: 'casper-storage@project.iam.gserviceaccount.com',
    projectId: 'casper-project',
    scopes: ['https://www.googleapis.com/auth/devstorage.read_write']
  };

  console.log('\n--- Storing Service Account Credential ---');
  const encryptedServiceAccount = await apiKeyService.storeServiceAccountCredential(sampleServiceAccount);

  console.log('Service Account ID:', encryptedServiceAccount.id);
  console.log('Encrypted Private Key Length:', encryptedServiceAccount.encryptedPrivateKey.length);
  console.log('Client ID (unencrypted):', encryptedServiceAccount.clientId);

  // Configure rotation
  console.log('\n--- Configuring Key Rotation ---');
  apiKeyService.configureRotation('stripe', {
    rotationIntervalDays: 90,
    notifyBeforeExpiryDays: 14,
    autoRotate: true
  });

  const needsRotation = apiKeyService.needsRotation(encryptedCredential);
  console.log('Needs Rotation:', needsRotation);

  // Clear credential from memory
  console.log('\n--- Clearing Credential from Memory ---');
  apiKeyService.clearCredential(retrievedCredential);
  console.log('API Key after clear:', retrievedCredential.apiKey);

  console.log('\n--- Example Complete ---');
}

// Run the example if executed directly
void runApiKeyManagementExample().catch(console.error);

export {
  ApiKeyManagementService,
  ApiCredential,
  EncryptedApiCredential,
  OAuthToken,
  StoredOAuthToken,
  ServiceAccountCredential,
  EncryptedServiceAccountCredential,
  ApiKeyRotationConfig,
  runApiKeyManagementExample
};
