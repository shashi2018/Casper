# Casper Google Integration

Google OAuth 2.0 integration for Casper providing secure access to Gmail API and Google Calendar API.

## Features

- **OAuth 2.0 with PKCE**: Secure authorization flow with Proof Key for Code Exchange
- **Incremental Authorization**: Step-by-step permission requests for better user experience
- **Token Management**: Secure token storage with encryption integration
- **Automatic Token Refresh**: Seamless token refresh before expiration
- **Gmail API Integration**: Email reading, parsing, and analysis
- **Calendar API Integration**: Event management and schedule analysis
- **Rate Limiting**: Exponential backoff and retry mechanisms
- **Comprehensive Error Handling**: User-friendly error messages and error classification

## Installation

```bash
npm install @casper/google-integration
```

## Quick Start

### 1. Configuration

Set the required environment variables:

```bash
export GOOGLE_OAUTH_CLIENT_ID="your-client-id"
export GOOGLE_OAUTH_CLIENT_SECRET="your-client-secret"
export GOOGLE_OAUTH_REDIRECT_URI="https://your-app.com/callback"
```

### 2. Initialize the Integration

```typescript
import { 
  createTokenManager, 
  GmailService, 
  CalendarService,
  buildAuthorizationUrlWithPKCE
} from '@casper/integrations/google';

// Initialize token manager with Firestore and encryption service
const tokenManager = await createTokenManager(db, encryptionService);

// Create services
const gmailService = new GmailService(tokenManager);
const calendarService = new CalendarService(tokenManager);
```

### 3. Start OAuth Flow

```typescript
// Build authorization URL with PKCE
const { url, state } = await buildAuthorizationUrlWithPKCE(
  userId,
  GoogleServiceType.GMAIL,
  ['https://www.googleapis.com/auth/gmail.readonly'],
  'https://your-app.com/callback'
);

// Store state securely (e.g., in Redis or Firestore)
await storeOAuthState(state);

// Redirect user to Google
res.redirect(url);
```

### 4. Handle Callback

```typescript
import { parseOAuthCallback, exchangeCodeForTokens } from '@casper/integrations/google';

// Parse callback
const callbackResult = parseOAuthCallback(query, expectedState.state);

if (callbackResult.success) {
  // Exchange code for tokens
  const tokenResponse = await exchangeCodeForTokens(
    callbackResult.code,
    expectedState.encryptedCodeVerifier // decrypted
  );

  // Store tokens securely
  await tokenManager.storeTokens(
    userId,
    GoogleServiceType.GMAIL,
    tokenResponse
  );
}
```

### 5. Use Services

```typescript
// List emails
const emails = await gmailService.listEmails(userId, {
  maxResults: 10,
  query: 'is:unread'
});

// Analyze emails
const analysis = await gmailService.analyzeEmails(userId, {
  maxEmails: 50,
  performSentimentAnalysis: true,
  detectActionItems: true
});

// List calendar events
const { events } = await calendarService.listEvents(userId, {
  timeMin: new Date().toISOString(),
  timeMax: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
});

// Create calendar event
const event = await calendarService.createEvent(userId, {
  summary: 'Team Meeting',
  description: 'Weekly sync',
  start: { dateTime: '2024-01-15T10:00:00-05:00' },
  end: { dateTime: '2024-01-15T11:00:00-05:00' },
  attendees: [{ email: 'team@example.com' }]
});
```

## File Structure

```
src/integrations/google/
├── index.ts                 # Main entry point
├── config.ts                # Configuration management
├── package.json             # Package configuration
├── tsconfig.json            # TypeScript configuration
├── oauth/
│   ├── client.ts            # OAuth 2.0 client with PKCE
│   ├── token-manager.ts     # Secure token management
│   └── scopes.ts            # Scope definitions and validation
├── services/
│   ├── base.ts              # Base service class
│   ├── gmail.ts             # Gmail API service
│   └── calendar.ts          # Calendar API service
├── types/
│   └── index.ts             # TypeScript type definitions
└── utils/
    ├── error-handler.ts     # Error handling utilities
    └── rate-limiter.ts      # Rate limiting with backoff
```

## OAuth Scopes

### Gmail Scopes
- `gmail.readonly` - Read emails and metadata
- `gmail.modify` - Modify emails and labels
- `gmail.send` - Send emails
- `gmail.compose` - Create drafts
- `gmail.labels` - Manage labels
- `gmail.settings.basic` - Manage settings

### Calendar Scopes
- `calendar.readonly` - View calendars
- `calendar.events.readonly` - View events
- `calendar.events` - Manage events
- `calendar` - Full calendar access

## Incremental Authorization

The integration supports step-by-step permission requests:

```typescript
import { DEFAULT_AUTH_STEPS, getNextAuthStep } from '@casper/integrations/google';

// Get next step to request
const nextStep = getNextAuthStep(
  DEFAULT_AUTH_STEPS,
  completedSteps,
  deniedSteps
);

// Request only the scopes for this step
const scopes = getScopesForStep(nextStep.id);
```

## Error Handling

All errors are classified and include user-friendly messages:

```typescript
import { 
  GoogleApiErrorClass, 
  getUserFriendlyMessage,
  isRetryableError 
} from '@casper/integrations/google';

try {
  await gmailService.listEmails(userId);
} catch (error) {
  if (error instanceof GoogleApiErrorClass) {
    if (isRetryableError(error)) {
      // Retry with backoff
    }
    const userMessage = getUserFriendlyMessage(error.type);
  }
}
```

## Security

- **PKCE**: All OAuth flows use Proof Key for Code Exchange
- **Encrypted Tokens**: All tokens are encrypted using the existing KMS integration
- **State Validation**: State parameters are validated and time-limited
- **Secure Storage**: Token storage integrates with existing encryption utilities

## Testing

```bash
npm test
```

## License

Private - Casper Project
