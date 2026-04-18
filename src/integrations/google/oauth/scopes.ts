/**
 * Casper Google Integration - OAuth Scopes Management
 * 
 * Manages OAuth scope definitions, validation, and incremental
 * authorization step configurations.
 * 
 * @module @casper/integrations/google/oauth/scopes
 */

import { GoogleScope, GoogleServiceType, AuthStep } from '../types';

/**
 * Scope metadata including description and sensitivity
 */
export interface ScopeMetadata {
  /** Human-readable name */
  name: string;
  /** Description shown to users */
  description: string;
  /** Whether this scope is sensitive */
  isSensitive: boolean;
  /** Service this scope belongs to */
  service: GoogleServiceType;
}

/**
 * Scope metadata registry
 */
export const SCOPE_METADATA: Record<GoogleScope, ScopeMetadata> = {
  // User Info Scopes
  [GoogleScope.OPENID]: {
    name: 'OpenID Connect',
    description: 'Verify your identity using OpenID Connect',
    isSensitive: false,
    service: GoogleServiceType.GMAIL
  },
  [GoogleScope.USERINFO_EMAIL]: {
    name: 'Email Address',
    description: 'View your email address',
    isSensitive: false,
    service: GoogleServiceType.GMAIL
  },
  [GoogleScope.USERINFO_PROFILE]: {
    name: 'Basic Profile',
    description: 'View your basic profile information',
    isSensitive: false,
    service: GoogleServiceType.GMAIL
  },
  
  // Gmail Scopes
  [GoogleScope.GMAIL_READONLY]: {
    name: 'Read Emails',
    description: 'Read your emails and message metadata',
    isSensitive: true,
    service: GoogleServiceType.GMAIL
  },
  [GoogleScope.GMAIL_MODIFY]: {
    name: 'Manage Emails',
    description: 'Modify your emails, labels, and threads',
    isSensitive: true,
    service: GoogleServiceType.GMAIL
  },
  [GoogleScope.GMAIL_SEND]: {
    name: 'Send Emails',
    description: 'Send emails on your behalf',
    isSensitive: true,
    service: GoogleServiceType.GMAIL
  },
  [GoogleScope.GMAIL_COMPOSE]: {
    name: 'Draft Emails',
    description: 'Create and manage email drafts',
    isSensitive: true,
    service: GoogleServiceType.GMAIL
  },
  [GoogleScope.GMAIL_LABELS]: {
    name: 'Manage Labels',
    description: 'View and manage your Gmail labels',
    isSensitive: false,
    service: GoogleServiceType.GMAIL
  },
  [GoogleScope.GMAIL_SETTINGS_BASIC]: {
    name: 'Manage Settings',
    description: 'View and manage your Gmail settings',
    isSensitive: true,
    service: GoogleServiceType.GMAIL
  },
  
  // Calendar Scopes
  [GoogleScope.CALENDAR_READONLY]: {
    name: 'View Calendars',
    description: 'View your Google Calendar calendars',
    isSensitive: true,
    service: GoogleServiceType.CALENDAR
  },
  [GoogleScope.CALENDAR_EVENTS_READONLY]: {
    name: 'View Events',
    description: 'View your Google Calendar events',
    isSensitive: true,
    service: GoogleServiceType.CALENDAR
  },
  [GoogleScope.CALENDAR_EVENTS]: {
    name: 'Manage Events',
    description: 'Create, edit, and delete your calendar events',
    isSensitive: true,
    service: GoogleServiceType.CALENDAR
  },
  [GoogleScope.CALENDAR]: {
    name: 'Manage Calendars',
    description: 'View and manage all your Google Calendars',
    isSensitive: true,
    service: GoogleServiceType.CALENDAR
  }
};

/**
 * Scopes required for each service's basic functionality
 */
export const SERVICE_REQUIRED_SCOPES: Record<GoogleServiceType, GoogleScope[]> = {
  [GoogleServiceType.GMAIL]: [
    GoogleScope.GMAIL_READONLY
  ],
  [GoogleServiceType.CALENDAR]: [
    GoogleScope.CALENDAR_READONLY,
    GoogleScope.CALENDAR_EVENTS_READONLY
  ]
};

/**
 * Scopes for each incremental authorization step
 */
export const STEP_SCOPES: Record<string, GoogleScope[]> = {
  basic_profile: [
    GoogleScope.OPENID,
    GoogleScope.USERINFO_EMAIL,
    GoogleScope.USERINFO_PROFILE
  ],
  gmail_read: [GoogleScope.GMAIL_READONLY],
  gmail_modify: [GoogleScope.GMAIL_MODIFY, GoogleScope.GMAIL_LABELS],
  gmail_send: [GoogleScope.GMAIL_SEND],
  calendar_read: [GoogleScope.CALENDAR_READONLY, GoogleScope.CALENDAR_EVENTS_READONLY],
  calendar_manage: [GoogleScope.CALENDAR_EVENTS]
};

/**
 * Get human-readable descriptions for scopes
 */
export function getScopeDescriptions(scopes: string[]): string[] {
  return scopes.map(scope => {
    const metadata = SCOPE_METADATA[scope as GoogleScope];
    return metadata ? metadata.description : scope;
  });
}

/**
 * Check if any scope is sensitive
 */
export function hasSensitiveScopes(scopes: string[]): boolean {
  return scopes.some(scope => {
    const metadata = SCOPE_METADATA[scope as GoogleScope];
    return metadata?.isSensitive ?? false;
  });
}

/**
 * Get scopes by service type
 */
export function getScopesByService(serviceType: GoogleServiceType): GoogleScope[] {
  return Object.entries(SCOPE_METADATA)
    .filter(([, metadata]) => metadata.service === serviceType)
    .map(([scope]) => scope as GoogleScope);
}

/**
 * Validate that scopes are valid Google scopes
 */
export function validateScopes(scopes: string[]): boolean {
  const validScopes = Object.values(GoogleScope);
  return scopes.every(scope => validScopes.includes(scope as GoogleScope));
}

/**
 * Get scopes needed for a specific authorization step
 */
export function getScopesForStep(stepId: string): GoogleScope[] {
  return STEP_SCOPES[stepId] || [];
}

/**
 * Get all scopes needed for a set of steps
 */
export function getScopesForSteps(stepIds: string[]): GoogleScope[] {
  const scopes = new Set<GoogleScope>();
  for (const stepId of stepIds) {
    for (const scope of getScopesForStep(stepId)) {
      scopes.add(scope);
    }
  }
  return Array.from(scopes);
}

/**
 * Check if granted scopes include all required scopes
 */
export function hasRequiredScopes(grantedScopes: string[], requiredScopes: GoogleScope[]): boolean {
  return requiredScopes.every(scope => grantedScopes.includes(scope));
}

/**
 * Get missing scopes from granted scopes
 */
export function getMissingScopes(grantedScopes: string[], requiredScopes: GoogleScope[]): GoogleScope[] {
  return requiredScopes.filter(scope => !grantedScopes.includes(scope));
}

/**
 * Build scope string for OAuth URL
 */
export function buildScopeString(scopes: GoogleScope[]): string {
  return scopes.join(' ');
}

/**
 * Default scopes for minimal integration
 */
export const MINIMAL_SCOPES: GoogleScope[] = [
  GoogleScope.OPENID,
  GoogleScope.USERINFO_EMAIL
];

/**
 * Default scopes for full Gmail integration
 */
export const FULL_GMAIL_SCOPES: GoogleScope[] = [
  GoogleScope.GMAIL_READONLY,
  GoogleScope.GMAIL_MODIFY,
  GoogleScope.GMAIL_SEND,
  GoogleScope.GMAIL_LABELS
];

/**
 * Default scopes for full Calendar integration
 */
export const FULL_CALENDAR_SCOPES: GoogleScope[] = [
  GoogleScope.CALENDAR_READONLY,
  GoogleScope.CALENDAR_EVENTS_READONLY,
  GoogleScope.CALENDAR_EVENTS
];
