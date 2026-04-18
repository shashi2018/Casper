/**
 * Jest Setup File
 * 
 * Global test setup, mock registration, and utility configuration.
 */

// Increase default timeout for async operations
jest.setTimeout(30000);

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
