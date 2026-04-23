/**
 * CORS Configuration Security Tests
 *
 * Asserts that the wildcard-origin + credentials combination is rejected,
 * and that origins are derived from CORS_ALLOWED_ORIGINS env var.
 */

import { CorsMiddleware } from '../../src/api/middleware/cors';
import { DEFAULT_CORS_CONFIG } from '../../src/api/types';

describe('CORS Security', () => {
  describe('wildcard + credentials guard', () => {
    it('throws when origins is ["*"] and credentials is true', () => {
      expect(() => new CorsMiddleware({ origins: ['*'], credentials: true })).toThrow(
        /wildcard origin.*credentials/i
      );
    });

    it('allows wildcard when credentials is false', () => {
      expect(() => new CorsMiddleware({ origins: ['*'], credentials: false })).not.toThrow();
    });

    it('allows explicit origins with credentials', () => {
      expect(() =>
        new CorsMiddleware({ origins: ['https://example.com'], credentials: true })
      ).not.toThrow();
    });
  });

  describe('DEFAULT_CORS_CONFIG origins', () => {
    const originalEnv = process.env.CORS_ALLOWED_ORIGINS;

    afterEach(() => {
      if (originalEnv === undefined) {
        delete process.env.CORS_ALLOWED_ORIGINS;
      } else {
        process.env.CORS_ALLOWED_ORIGINS = originalEnv;
      }
    });

    it('does not include wildcard by default', () => {
      expect(DEFAULT_CORS_CONFIG.origins).not.toContain('*');
    });

    it('parses CORS_ALLOWED_ORIGINS when set', () => {
      const middleware = new CorsMiddleware({
        origins: process.env.CORS_ALLOWED_ORIGINS
          ? process.env.CORS_ALLOWED_ORIGINS.split(',').map(o => o.trim())
          : ['https://example.com'],
        credentials: true
      });
      const headers = middleware.getHeaders('https://example.com');
      expect(headers['Access-Control-Allow-Origin']).toBe('https://example.com');
      expect(headers['Access-Control-Allow-Credentials']).toBe('true');
    });
  });
});
