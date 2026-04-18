# Casper User Management System

A comprehensive user management system built for the Casper project, providing authentication, profile management, subscription tiers, third-party integration tracking, GDPR compliance, and tamper-proof audit logging.

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Features](#features)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [API Reference](#api-reference)
- [Database Schema](#database-schema)
- [Security](#security)
- [GDPR Compliance](#gdpr-compliance)
- [Testing](#testing)
- [Integration](#integration)

## Overview

The User Management System is a core module of the Casper project that handles all user-related operations including:

- **Authentication**: Secure user registration, login, JWT token management, and MFA support
- **Profile Management**: User profile CRUD operations with preferences and settings
- **Subscription Management**: Tier-based subscription management with feature access control
- **Integration Tracking**: Third-party service integration status and health monitoring
- **GDPR Compliance**: Data export, right to deletion, and consent management
- **Audit Logging**: Tamper-proof audit trail for all user operations

## Architecture

```
src/users/
├── types/           # TypeScript interfaces and types
│   └── index.ts     # All type definitions
├── config.ts        # System configuration
├── database/        # Database layer
│   ├── models.ts    # Firestore document models
│   └── repository.ts # Firestore repository
├── services/        # Business logic services
│   ├── auth.ts      # Authentication service
│   ├── audit.ts     # Audit logging service
│   ├── profile.ts   # Profile management service
│   ├── integration.ts # Integration tracking service
│   ├── subscription.ts # Subscription management service
│   └── gdpr.ts      # GDPR compliance service
├── middleware/       # Express middleware
│   ├── auth.ts      # Authentication middleware
│   └── validation.ts # Request validation middleware
├── index.ts         # Main entry point
├── package.json     # Package configuration
└── tsconfig.json    # TypeScript configuration
```

## Features

### Authentication & Authorization
- Secure user registration with email verification
- JWT-based authentication with access/refresh tokens
- Password reset functionality
- Multi-factor authentication (MFA) support (TOTP, backup codes)
- Role-based access control (USER, PREMIUM_USER, ENTERPRISE_USER, ADMIN)
- Session management with sliding sessions
- Account lockout after failed login attempts

### Profile Management
- Full CRUD operations for user profiles
- User preferences system (notifications, privacy, theme, currency)
- Profile picture upload support
- Input validation and sanitization
- Language and timezone support

### Integration Status Tracking
- Support for Gmail, Calendar, Banking (Plaid/Yodlee), Health, Slack integrations
- Connection health monitoring
- Automatic retry with exponential backoff
- Sync status tracking
- Integration configuration management

### Subscription Tier Management
- Three tiers: Free, Premium, Enterprise
- Tier-based feature access control
- Usage tracking and limits (API calls, storage, integrations)
- Subscription upgrade/downgrade flows
- Trial period support

### GDPR Compliance
- Data export in JSON/CSV formats
- Right to deletion (soft and hard delete)
- Data portability features
- Consent management system with versioning
- Configurable data retention periods

### Audit Logging
- Comprehensive logging of all user operations
- Tamper-proof hash chaining for integrity verification
- Severity-based log levels
- Query and reporting capabilities
- Configurable retention periods

## Installation

```bash
# Install dependencies
cd src/users
npm install

# Build the project
npm run build
```

## Configuration

The system is configured via environment variables. See [`config.ts`](src/users/config.ts) for all options.

### Required Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment name | `development` |
| `GOOGLE_CLOUD_PROJECT` | GCP project ID | - |
| `JWT_SECRET` | JWT signing secret | `casper-dev-secret-change-in-production` |
| `JWT_SECRET_NAME` | Secret Manager secret name | `casper-jwt-secret` |
| `JWT_ACCESS_TOKEN_EXPIRY` | Access token TTL (seconds) | `3600` |
| `JWT_REFRESH_TOKEN_EXPIRY` | Refresh token TTL (seconds) | `604800` |

### Optional Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PASSWORD_MIN_LENGTH` | Minimum password length | `12` |
| `PASSWORD_MAX_FAILED_ATTEMPTS` | Lockout threshold | `5` |
| `MFA_ENABLED` | Enable MFA support | `true` |
| `GDPR_ENABLED` | Enable GDPR compliance | `true` |
| `AUDIT_LOG_ENABLED` | Enable audit logging | `true` |

## Usage

### Initialize Services

```typescript
import { Firestore } from '@google-cloud/firestore';
import {
  createUserRepository,
  createAuditService,
  createAuthService,
  createProfileService,
  createIntegrationService,
  createSubscriptionService,
  createGdprService,
  getUserManagementConfig
} from '@casper/users';

// Initialize Firestore
const firestore = new Firestore({
  projectId: process.env.GOOGLE_CLOUD_PROJECT
});

// Create repository
const userRepository = createUserRepository(firestore);

// Create services
const auditService = createAuditService(userRepository);
const authService = createAuthService(userRepository, auditService);
const profileService = createProfileService(userRepository, auditService);
const integrationService = createIntegrationService(userRepository, auditService);
const subscriptionService = createSubscriptionService(userRepository, auditService);
const gdprService = createGdprService(userRepository, auditService);
```

### User Registration

```typescript
const { user, tokens } = await authService.register({
  identifier: 'user-telegram-id',
  firstName: 'John',
  lastName: 'Doe',
  email: 'john@example.com',
  password: 'SecureP@ssw0rd!',
  source: 'telegram',
  consents: [
    { type: 'data_processing', granted: true, version: '2.0' },
    { type: 'analytics', granted: true, version: '2.0' }
  ]
});
```

### User Login

```typescript
const response = await authService.login({
  identifier: 'john@example.com',
  password: 'SecureP@ssw0rd!'
}, ipAddress, userAgent);

// Response includes access and refresh tokens
console.log(response.accessToken);
console.log(response.refreshToken);
```

### Profile Update

```typescript
const updatedProfile = await profileService.updateProfile(userId, {
  firstName: 'Jane',
  timezone: 'America/New_York'
});
```

### Subscription Upgrade

```typescript
const subscription = await subscriptionService.upgradeSubscription(userId, {
  targetTier: 'premium',
  paymentMethodId: 'pm_123'
});
```

### Data Export

```typescript
const exportRequest = await gdprService.requestDataExport(userId, {
  format: 'json',
  dataCategories: ['profile', 'preferences', 'integrations', 'audit_logs']
});
```

## API Reference

### Authentication Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/api/users/register` | Register new user | No |
| POST | `/api/users/login` | Login user | No |
| POST | `/api/users/logout` | Logout user | Yes |
| POST | `/api/users/refresh` | Refresh access token | No (refresh token) |
| POST | `/api/users/password/reset` | Request password reset | No |
| POST | `/api/users/password/reset/complete` | Complete password reset | No |
| POST | `/api/users/email/verify/:token` | Verify email | No |

### Profile Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/api/users/profile` | Get user profile | Yes |
| PUT | `/api/users/profile` | Update profile | Yes |
| GET | `/api/users/preferences` | Get preferences | Yes |
| PUT | `/api/users/preferences` | Update preferences | Yes |

### Integration Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/api/users/integrations` | Connect integration | Yes |
| DELETE | `/api/users/integrations/:type` | Disconnect integration | Yes |
| POST | `/api/users/integrations/:type/sync` | Sync integration | Yes |
| GET | `/api/users/integrations/:type/status` | Get integration status | Yes |
| GET | `/api/users/integrations/:type/health` | Check integration health | Yes |

### Subscription Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/api/users/subscription` | Get subscription details | Yes |
| POST | `/api/users/subscription/upgrade` | Upgrade subscription | Yes |
| POST | `/api/users/subscription/downgrade` | Downgrade subscription | Yes |
| POST | `/api/users/subscription/cancel` | Cancel subscription | Yes |
| GET | `/api/users/subscription/tiers` | List available tiers | Yes |
| GET | `/api/users/subscription/usage` | Check usage limits | Yes |

### GDPR Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/api/users/gdpr/export` | Request data export | Yes |
| GET | `/api/users/gdpr/export/:id` | Get export status | Yes |
| POST | `/api/users/gdpr/delete` | Request account deletion | Yes |
| GET | `/api/users/gdpr/consents` | Get consents | Yes |
| PUT | `/api/users/gdpr/consents` | Update consents | Yes |

### Audit Log Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/api/users/audit-logs` | Get audit logs | Yes (Premium+) |

## Database Schema

The system uses the existing Firestore schema defined in [`terraform/modules/firestore/schemas/users.json`](terraform/modules/firestore/schemas/users.json).

### Collections

| Collection | Description |
|------------|-------------|
| `users` | Main user documents |
| `users/{id}/sessions` | User sessions |
| `users/{id}/data_exports` | Data export requests |
| `users/{id}/consents` | Consent records |
| `audit_logs` | System-wide audit logs |

## Security

### Password Security
- PBKDF2 hashing with 100,000 iterations
- Configurable password policy (length, complexity)
- Account lockout after failed attempts
- Password history tracking

### Token Security
- JWT tokens with configurable expiry
- Separate access and refresh tokens
- Token revocation support
- MFA verification flag in tokens

### Data Protection
- Sensitive data encrypted using existing KMS encryption
- Integration tokens stored encrypted
- Email addresses encrypted at rest
- Tamper-proof audit log chain

### Rate Limiting
- Configurable rate limits per endpoint
- User-based and IP-based rate limiting
- Different limits for admin users

## GDPR Compliance

### Data Export
- Export user data in JSON/CSV format
- Includes profile, preferences, integrations, audit logs
- Signed download URLs with expiry
- Export status tracking

### Right to Deletion
- Soft delete (immediate deactivation)
- Hard delete (permanent data removal)
- Configurable grace period
- Cascading deletion of associated data

### Consent Management
- Granular consent types (data processing, marketing, analytics)
- Consent version tracking
- Consent withdrawal support
- Audit trail for consent changes

## Testing

```bash
# Run unit tests
npm test -- --testPathPattern=unit

# Run integration tests
npm test -- --testPathPattern=integration

# Run security tests
npm test -- --testPathPattern=security
```

## Integration

### With Existing Casper Infrastructure

The User Management System integrates seamlessly with:

- **Firestore**: Uses existing database schema and patterns
- **KMS Encryption**: Uses existing encryption utilities from `src/utils/encryption/`
- **Secret Manager**: Uses existing secret management from `src/utils/secrets/`
- **Logger**: Uses existing logging patterns from `src/bot/utils/logger.ts`
- **Rate Limiting**: Compatible with existing rate limiting middleware

### With Telegram Bot

The system supports Telegram user registration and authentication:

```typescript
// Register Telegram user
const { user, tokens } = await authService.register({
  identifier: telegramUser.id.toString(),
  firstName: telegramUser.first_name,
  username: telegramUser.username,
  source: 'telegram',
  consents: [{ type: 'data_processing', granted: true, version: '2.0' }]
});
```

## License

UNLICENSED - Casper Team
