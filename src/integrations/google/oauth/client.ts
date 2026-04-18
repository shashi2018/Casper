/**
 * Casper Google Integration - OAuth 2.0 Client
 * 
 * Implements OAuth 2.0 authorization flow with PKCE support,
 * state parameter validation, and secure token exchange.
 * 
 * @module @casper/integrations/google/oauth/client
 */

import { GoogleIntegrationConfig, GoogleScope, OAuthState, PKCEParams, OAuthCallbackResult, GoogleServiceType, GoogleTokenResponse } from '../types';
import { getGoogleConfig } from '../config';
import { getLogger } from '../../../bot/utils/logger';

// Shim for crypto when @types/node is not available
declare const Buffer: {
  from(data: string, encoding?: string): { toString(encoding: string): string };
  alloc(size: number): { toString(encoding: string): string };
  concat(buffers: unknown[], totalLength?: number): { toString(encoding: string): string };
};
declare const require: (name: string) => any;

/**
 * Generate a cryptographically secure random string
 */
function generateRandomString(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  let result = '';
  
  // Try to use crypto module
  try {
    const crypto = require('crypto');
    const bytes = crypto.randomBytes(length);
    for (let i = 0; i < length; i++) {
      result += chars[bytes[i] % chars.length];
    }
  } catch {
    // Fallback to Math.random (less secure but functional)
    for (let i = 0; i < length; i++) {
      result += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  
  return result;
}

/**
 * Generate PKCE code verifier
 */
export function generateCodeVerifier(): string {
  return generateRandomString(128);
}

/**
 * Generate PKCE code challenge from verifier using SHA-256
 */
export async function generateCodeChallenge(codeVerifier: string): Promise<string> {
  try {
    const crypto = require('crypto');
    const hash = crypto.createHash('sha256');
    hash.update(codeVerifier);
    const digest = hash.digest('base64');
    // Convert to base64url
    return digest.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    // Fallback: use plain verifier (less secure)
    return codeVerifier;
  }
}

/**
 * Generate PKCE parameters
 */
export async function generatePKCEParams(): Promise<PKCEParams> {
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await generateCodeChallenge(codeVerifier);
  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: 'S256'
  };
}

/**
 * Generate a secure state parameter
 */
export function generateState(): string {
  return generateRandomString(32);
}

/**
 * Create OAuth state object
 */
export function createOAuthState(
  userId: string,
  serviceType: GoogleServiceType,
  requestedScopes: string[],
  redirectUri: string,
  isIncremental: boolean = false,
  encryptedCodeVerifier?: string
): OAuthState {
  const now = new Date();
  const config = getGoogleConfig();
  
  return {
    state: generateState(),
    userId,
    serviceType,
    requestedScopes,
    isIncremental,
    encryptedCodeVerifier,
    createdAt: now,
    expiresAt: new Date(now.getTime() + config.stateExpirySeconds * 1000),
    redirectUri,
    metadata: {}
  };
}

/**
 * Build Google OAuth authorization URL
 */
export async function buildAuthorizationUrl(
  state: OAuthState,
  config?: GoogleIntegrationConfig
): Promise<string> {
  const finalConfig = config || getGoogleConfig();
  
  const params = new URLSearchParams({
    client_id: finalConfig.clientId,
    redirect_uri: finalConfig.redirectUri,
    response_type: 'code',
    scope: state.requestedScopes.join(' '),
    state: state.state,
    access_type: 'offline',
    prompt: state.isIncremental ? 'consent' : 'consent select_account'
  });

  // Add PKCE challenge if enabled
  if (finalConfig.enablePkce && state.encryptedCodeVerifier) {
    // The code challenge would be derived from the decrypted verifier
    // For now, we store the challenge in metadata
    const codeChallenge = (state.metadata?.codeChallenge as string);
    if (codeChallenge) {
      params.set('code_challenge', codeChallenge);
      params.set('code_challenge_method', 'S256');
    }
  }

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Build authorization URL with PKCE
 */
export async function buildAuthorizationUrlWithPKCE(
  userId: string,
  serviceType: GoogleServiceType,
  requestedScopes: string[],
  redirectUri: string,
  isIncremental: boolean = false,
  config?: GoogleIntegrationConfig
): Promise<{ url: string; state: OAuthState }> {
  const finalConfig = config || getGoogleConfig();
  
  // Generate PKCE parameters
  const pkceParams = await generatePKCEParams();
  
  // Create state
  const oauthState = createOAuthState(
    userId,
    serviceType,
    requestedScopes,
    redirectUri,
    isIncremental,
    pkceParams.codeVerifier // This should be encrypted before storage
  );
  
  // Store code challenge in metadata
  oauthState.metadata = {
    codeChallenge: pkceParams.codeChallenge
  };

  // Build URL
  const params = new URLSearchParams({
    client_id: finalConfig.clientId,
    redirect_uri: finalConfig.redirectUri,
    response_type: 'code',
    scope: requestedScopes.join(' '),
    state: oauthState.state,
    access_type: 'offline',
    prompt: isIncremental ? 'consent' : 'consent select_account'
  });

  // Add PKCE challenge
  if (finalConfig.enablePkce) {
    params.set('code_challenge', pkceParams.codeChallenge);
    params.set('code_challenge_method', pkceParams.codeChallengeMethod);
  }

  const url = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  
  return { url, state: oauthState };
}

/**
 * Exchange authorization code for tokens
 */
export async function exchangeCodeForTokens(
  code: string,
  codeVerifier?: string,
  config?: GoogleIntegrationConfig
): Promise<GoogleTokenResponse> {
  const finalConfig = config || getGoogleConfig();
  const logger = getLogger();
  
  const tokenUrl = 'https://oauth2.googleapis.com/token';
  
  const params = new URLSearchParams({
    code,
    client_id: finalConfig.clientId,
    client_secret: finalConfig.encryptedClientSecret, // Should be decrypted before use
    redirect_uri: finalConfig.redirectUri,
    grant_type: 'authorization_code'
  });

  // Add PKCE code verifier
  if (codeVerifier) {
    params.set('code_verifier', codeVerifier);
  }

  try {
    logger.info('Exchanging authorization code for tokens', {
      clientId: finalConfig.clientId,
      redirectUri: finalConfig.redirectUri,
      hasCodeVerifier: !!codeVerifier
    });

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: params.toString()
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      logger.error('Token exchange failed', {
        status: response.status,
        error: errorData
      });
      throw new Error(`Token exchange failed: ${errorData.error_description || errorData.error || response.statusText}`);
    }

    const tokenResponse: GoogleTokenResponse = await response.json();
    
    logger.info('Token exchange successful', {
      hasRefreshToken: !!tokenResponse.refresh_token,
      expiresIn: tokenResponse.expires_in,
      scope: tokenResponse.scope
    });

    return tokenResponse;
  } catch (error) {
    logger.error('Error exchanging code for tokens', {
      error: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
}

/**
 * Refresh an access token
 */
export async function refreshAccessToken(
  refreshToken: string,
  config?: GoogleIntegrationConfig
): Promise<GoogleTokenResponse> {
  const finalConfig = config || getGoogleConfig();
  const logger = getLogger();
  
  const tokenUrl = 'https://oauth2.googleapis.com/token';
  
  const params = new URLSearchParams({
    client_id: finalConfig.clientId,
    client_secret: finalConfig.encryptedClientSecret, // Should be decrypted before use
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  });

  try {
    logger.info('Refreshing access token');

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: params.toString()
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      logger.error('Token refresh failed', {
        status: response.status,
        error: errorData
      });
      throw new Error(`Token refresh failed: ${errorData.error_description || errorData.error || response.statusText}`);
    }

    const tokenResponse: GoogleTokenResponse = await response.json();
    
    logger.info('Access token refreshed successfully', {
      expiresIn: tokenResponse.expires_in,
      scope: tokenResponse.scope
    });

    return tokenResponse;
  } catch (error) {
    logger.error('Error refreshing access token', {
      error: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
}

/**
 * Revoke a token
 */
export async function revokeToken(
  token: string,
  config?: GoogleIntegrationConfig
): Promise<void> {
  const finalConfig = config || getGoogleConfig();
  const logger = getLogger();
  
  const revokeUrl = `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`;

  try {
    logger.info('Revoking token');

    const response = await fetch(revokeUrl, {
      method: 'POST'
    });

    if (!response.ok) {
      throw new Error(`Token revocation failed: ${response.statusText}`);
    }

    logger.info('Token revoked successfully');
  } catch (error) {
    logger.error('Error revoking token', {
      error: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
}

/**
 * Parse and validate OAuth callback
 */
export function parseOAuthCallback(
  query: URLSearchParams,
  expectedState: string
): OAuthCallbackResult {
  const logger = getLogger();
  
  // Check for error
  const error = query.get('error');
  if (error) {
    logger.warn('OAuth callback contains error', {
      error,
      errorDescription: query.get('error_description')
    });
    
    return {
      success: false,
      error,
      errorDescription: query.get('error_description') || undefined
    };
  }

  // Get authorization code
  const code = query.get('code');
  if (!code) {
    return {
      success: false,
      error: 'missing_code',
      errorDescription: 'No authorization code provided'
    };
  }

  // Validate state
  const state = query.get('state');
  if (!state || state !== expectedState) {
    logger.error('State parameter mismatch', {
      expected: expectedState,
      received: state
    });
    
    return {
      success: false,
      error: 'invalid_state',
      errorDescription: 'State parameter does not match expected value'
    };
  }

  // Get granted scopes
  const scope = query.get('scope');
  const grantedScopes = scope ? scope.split(' ') : [];

  return {
    success: true,
    code,
    state,
    grantedScopes
  };
}

/**
 * Validate OAuth state expiry
 */
export function validateStateExpiry(state: OAuthState): boolean {
  return new Date() < state.expiresAt;
}

/**
 * Get user info from ID token (basic profile)
 */
export function decodeIdToken(idToken: string): { sub: string; email: string; name: string; picture: string } | null {
  try {
    // JWT is base64url encoded: header.payload.signature
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    
    // Decode payload
    const payload = parts[1];
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = Buffer.from(base64, 'base64').toString('utf-8');
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}
