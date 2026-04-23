/**
 * Casper Secret Manager Utilities - Entry Point
 * 
 * Re-exports all secret management utilities for convenient imports.
 * 
 * @module @casper/secrets
 * 
 * @example
 * ```typescript
 * import { SecretManagerClient, createSecretManagerClient } from '@casper/secrets';
 * 
 * const client = createSecretManagerClient(config, logger);
 * const secret = await client.accessSecret('database-credentials');
 * ```
 */

// Secret Manager Client
export {
  SecretManagerClient,
  createSecretManagerClient,
  default as secretManager
} from './secret-manager';

// Simple secret loader (preferred for application code)
export { loadSecret } from './load-secret';
