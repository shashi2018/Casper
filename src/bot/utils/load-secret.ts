import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

const client = new SecretManagerServiceClient();
const cache = new Map<string, string>();

/**
 * Load a secret by name. In development reads from process.env; in production
 * fetches from GCP Secret Manager using GOOGLE_CLOUD_PROJECT as the project.
 * Results are cached in memory for the lifetime of the process.
 */
export async function loadSecret(name: string): Promise<string> {
  // Cloud Run injects secrets as env vars via secretRef bindings; always prefer
  // process.env so the Secret Manager name mismatch (casper-* prefix) never bites.
  const envVal = process.env[name];
  if (envVal) return envVal;

  if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') {
    throw new Error(`Secret '${name}' not found in process.env (development/test mode)`);
  }

  if (cache.has(name)) {
    return cache.get(name)!;
  }

  const projectId = process.env.GOOGLE_CLOUD_PROJECT;
  if (!projectId) throw new Error('GOOGLE_CLOUD_PROJECT must be set for Secret Manager access');

  const [version] = await client.accessSecretVersion({
    name: `projects/${projectId}/secrets/${name}/versions/latest`
  });

  const payload = version.payload?.data;
  const value = payload instanceof Uint8Array || Buffer.isBuffer(payload)
    ? Buffer.from(payload as Uint8Array).toString('utf8')
    : String(payload ?? '');

  if (!value) throw new Error(`Secret '${name}' returned empty value from Secret Manager`);

  cache.set(name, value);
  return value;
}
