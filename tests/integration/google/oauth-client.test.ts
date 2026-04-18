/**
 * Casper Google Integration - OAuth Client Tests
 * 
 * Unit tests for OAuth 2.0 client functionality including
 * PKCE, state management, and token exchange.
 */

import {
  generateCodeVerifier,
  generateCodeChallenge,
  generatePKCEParams,
  generateState,
  createOAuthState,
  parseOAuthCallback,
  validateStateExpiry,
  decodeIdToken
} from '../../../src/integrations/google/oauth/client';
import { GoogleServiceType, OAuthState } from '../../../src/integrations/google/types';

// Shim for Buffer
declare const Buffer: {
  from(data: string, encoding?: string): { toString(encoding: string): string };
};

describe('OAuth Client - PKCE', () => {
  test('generateCodeVerifier should return a string of 128 characters', () => {
    const verifier = generateCodeVerifier();
    expect(verifier).toBeDefined();
    expect(verifier.length).toBe(128);
    expect(typeof verifier).toBe('string');
  });

  test('generateCodeChallenge should return a base64url encoded string', async () => {
    const verifier = generateCodeVerifier();
    const challenge = await generateCodeChallenge(verifier);
    expect(challenge).toBeDefined();
    expect(typeof challenge).toBe('string');
    // Base64url should not contain +, /, or = padding
    expect(challenge).not.toContain('+');
    expect(challenge).not.toContain('/');
    expect(challenge).not.toContain('=');
  });

  test('generatePKCEParams should return valid PKCE parameters', async () => {
    const params = await generatePKCEParams();
    expect(params.codeVerifier).toBeDefined();
    expect(params.codeChallenge).toBeDefined();
    expect(params.codeChallengeMethod).toBe('S256');
    expect(params.codeVerifier.length).toBe(128);
  });
});

describe('OAuth Client - State Management', () => {
  test('generateState should return a random string', () => {
    const state1 = generateState();
    const state2 = generateState();
    expect(state1).toBeDefined();
    expect(state2).toBeDefined();
    expect(state1).not.toBe(state2); // Should be unique
  });

  test('createOAuthState should create valid state object', () => {
    const state = createOAuthState(
      'user-123',
      GoogleServiceType.GMAIL,
      ['openid', 'email'],
      'http://localhost:3000/callback'
    );

    expect(state.userId).toBe('user-123');
    expect(state.serviceType).toBe(GoogleServiceType.GMAIL);
    expect(state.requestedScopes).toEqual(['openid', 'email']);
    expect(state.redirectUri).toBe('http://localhost:3000/callback');
    expect(state.state).toBeDefined();
    expect(state.createdAt).toBeInstanceOf(Date);
    expect(state.expiresAt).toBeInstanceOf(Date);
    expect(state.expiresAt > state.createdAt).toBe(true);
  });

  test('validateStateExpiry should return true for valid state', () => {
    const now = new Date();
    const state: OAuthState = {
      state: 'test-state',
      userId: 'user-123',
      serviceType: GoogleServiceType.GMAIL,
      requestedScopes: ['openid'],
      isIncremental: false,
      createdAt: now,
      expiresAt: new Date(now.getTime() + 300000), // 5 minutes from now
      redirectUri: 'http://localhost:3000/callback'
    };

    expect(validateStateExpiry(state)).toBe(true);
  });

  test('validateStateExpiry should return false for expired state', () => {
    const now = new Date();
    const state: OAuthState = {
      state: 'test-state',
      userId: 'user-123',
      serviceType: GoogleServiceType.GMAIL,
      requestedScopes: ['openid'],
      isIncremental: false,
      createdAt: new Date(now.getTime() - 600000), // 10 minutes ago
      expiresAt: new Date(now.getTime() - 300000), // 5 minutes ago
      redirectUri: 'http://localhost:3000/callback'
    };

    expect(validateStateExpiry(state)).toBe(false);
  });
});

describe('OAuth Client - Callback Parsing', () => {
  test('parseOAuthCallback should return success for valid callback', () => {
    const query = new URLSearchParams({
      code: 'auth-code-123',
      state: 'expected-state',
      scope: 'openid email'
    });

    const result = parseOAuthCallback(query, 'expected-state');
    expect(result.success).toBe(true);
    expect(result.code).toBe('auth-code-123');
    expect(result.state).toBe('expected-state');
    expect(result.grantedScopes).toEqual(['openid', 'email']);
  });

  test('parseOAuthCallback should return error for missing code', () => {
    const query = new URLSearchParams({
      state: 'expected-state'
    });

    const result = parseOAuthCallback(query, 'expected-state');
    expect(result.success).toBe(false);
    expect(result.error).toBe('missing_code');
  });

  test('parseOAuthCallback should return error for invalid state', () => {
    const query = new URLSearchParams({
      code: 'auth-code-123',
      state: 'wrong-state'
    });

    const result = parseOAuthCallback(query, 'expected-state');
    expect(result.success).toBe(false);
    expect(result.error).toBe('invalid_state');
  });

  test('parseOAuthCallback should return error for error response', () => {
    const query = new URLSearchParams({
      error: 'access_denied',
      error_description: 'User denied access'
    });

    const result = parseOAuthCallback(query, 'expected-state');
    expect(result.success).toBe(false);
    expect(result.error).toBe('access_denied');
    expect(result.errorDescription).toBe('User denied access');
  });
});

describe('OAuth Client - ID Token Decoding', () => {
  test('decodeIdToken should decode a valid JWT payload', () => {
    // Create a mock JWT: header.payload.signature
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64');
    const payload = Buffer.from(JSON.stringify({
      sub: '123456789',
      email: 'test@example.com',
      name: 'Test User',
      picture: 'https://example.com/picture.jpg'
    })).toString('base64');
    const signature = 'mock-signature';
    
    const token = `${header}.${payload}.${signature}`;
    const decoded = decodeIdToken(token);

    expect(decoded).not.toBeNull();
    expect(decoded?.sub).toBe('123456789');
    expect(decoded?.email).toBe('test@example.com');
    expect(decoded?.name).toBe('Test User');
  });

  test('decodeIdToken should return null for invalid token', () => {
    expect(decodeIdToken('invalid-token')).toBeNull();
    expect(decodeIdToken('')).toBeNull();
    expect(decodeIdToken('only.two')).toBeNull();
  });
});
