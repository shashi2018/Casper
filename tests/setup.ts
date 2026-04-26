/**
 * Jest Setup File
 * 
 * Global test setup, mock registration, and utility configuration.
 */

// Increase default timeout for async operations
jest.setTimeout(30000);

// Provide stub values for secrets in test environment.
// loadSecret() reads from process.env when NODE_ENV=test.
// These are not real credentials — tests must never reach Secret Manager.
const testSecrets: Record<string, string> = {
  JWT_SECRET: 'test-jwt-secret-minimum-32-chars-padding',
  TELEGRAM_BOT_TOKEN: 'test:telegram-bot-token',
  PLAID_CLIENT_ID: 'test-plaid-client-id',
  PLAID_SECRET: 'test-plaid-secret',
  FITBIT_CLIENT_ID: 'test-fitbit-client-id',
  FITBIT_CLIENT_SECRET: 'test-fitbit-client-secret',
  GOOGLE_OAUTH_CLIENT_ID: 'test-google-oauth-client-id',
  GOOGLE_OAUTH_CLIENT_SECRET: 'test-google-oauth-client-secret',
  GOOGLE_OAUTH_REDIRECT_URI: 'http://localhost:3000/callback',
  NEWS_API_KEY: 'test-news-api-key',
  TWITTER_BEARER_TOKEN: 'test-twitter-bearer-token',
  EXCHANGE_RATE_API_KEY: 'test-exchange-rate-api-key',
  TELEGRAM_WEBHOOK_SECRET: 'test-webhook-secret-token',
  OPENROUTER_API_KEY: 'test-openrouter-api-key',
  ANTHROPIC_API_KEY: 'test-anthropic-api-key',
  CASPER_SHORTCUT_SECRET: 'test-shortcut-secret',
  CASPER_ALEXA_SKILL_ID: 'amzn1.ask.skill.test-skill-id',
};
for (const [key, value] of Object.entries(testSecrets)) {
  if (!process.env[key]) process.env[key] = value;
}

// Global test utilities
declare global {
  namespace jest {
    interface Matchers<R> {
      toBeEncrypted(): R;
      toBeValidBase64(): R;
      toBeEncryptionError(type: string): R;
    }
  }
}

// Custom matchers
expect.extend({
  toBeEncrypted(received: string) {
    const pass = typeof received === 'string' && received.length > 0;
    return {
      pass,
      message: () => `expected ${received} ${pass ? 'not ' : ''}to be encrypted`
    };
  },
  
  toBeValidBase64(received: string) {
    const pass = typeof received === 'string' && /^[A-Za-z0-9+/=]+$/.test(received);
    return {
      pass,
      message: () => `expected ${received} ${pass ? 'not ' : ''}to be valid base64`
    };
  },
  
  toBeEncryptionError(received: unknown, expectedType: string) {
    const pass = received instanceof Error && 
      'type' in received && 
      (received as any).type === expectedType;
    return {
      pass,
      message: () => `expected error ${pass ? 'not ' : ''}to be of type ${expectedType}`
    };
  }
});

// Suppress console output during tests unless explicitly testing logging
beforeAll(() => {
  if (process.env.VERBOSE_TESTS !== 'true') {
    jest.spyOn(console, 'debug').mockImplementation(() => {});
    jest.spyOn(console, 'info').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  }
});

// Restore console after all tests
afterAll(() => {
  jest.restoreAllMocks();
});

export {};
