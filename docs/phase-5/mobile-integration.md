# Casper Phase 5 - Mobile Integration Guide

## Overview

This guide provides comprehensive instructions for integrating mobile applications with the Casper Phase 5 mobile API layer.

## Mobile API Architecture

The mobile API layer consists of:

1. **API Gateway** - Request routing, rate limiting, caching
2. **Data Compressor** - Response compression for mobile networks
3. **Offline Sync Manager** - Offline operation queue and synchronization
4. **Push Notification Manager** - Cross-platform push notifications
5. **Session Manager** - Mobile session management with device binding

## Getting Started

### API Base URL

```
Production: https://api.casper.app/api/mobile/v1
Staging: https://staging-api.casper.app/api/mobile/v1
```

### Authentication

All mobile API requests require authentication via session token:

```
Authorization: Bearer <session-token>
X-Device-Id: <unique-device-id>
X-App-Version: <app-version>
```

### Request Format

```typescript
interface MobileApiRequest {
  requestId: string;
  timestamp: Date;
  platform: 'ios' | 'android' | 'web';
  appVersion: string;
  deviceId: string;
  sessionToken?: string;
  payload: {
    endpoint: string;
    // ... request data
  };
  networkType: 'wifi' | 'cellular' | 'offline';
}
```

### Response Format

```typescript
interface MobileApiResponse {
  responseId: string;
  requestId: string;
  timestamp: Date;
  status: 'success' | 'error' | 'partial';
  data?: unknown;
  error?: string;
  errorCode?: string;
  compression?: 'gzip' | 'br' | 'deflate';
  cacheControl?: {
    maxAge: number;
    etag?: string;
  };
}
```

## Session Management

### Creating a Session

```typescript
import { createMobileSessionManager } from '@casper/mobile';

const sessionManager = createMobileSessionManager({
  sessionTimeoutMs: 3600000, // 1 hour
  refreshTokenTimeoutMs: 604800000, // 7 days
  deviceBinding: true,
  maxSessionsPerUser: 5
});

const result = await sessionManager.createSession({
  userId: 'user-123',
  deviceId: 'device-456',
  platform: MobilePlatform.IOS,
  appVersion: '1.0.0',
  deviceInfo: {
    model: 'iPhone 14',
    osVersion: '16.0'
  },
  ipAddress: '192.168.1.1',
  userAgent: 'Casper-iOS/1.0.0'
});

// Store tokens securely
await secureStore.set('accessToken', result.accessToken);
await secureStore.set('refreshToken', result.refreshToken);
```

### Refreshing a Session

```typescript
const refreshResult = await sessionManager.refreshSession(
  sessionId,
  refreshToken
);

if (refreshResult.success) {
  await secureStore.set('accessToken', refreshResult.accessToken);
  await secureStore.set('refreshToken', refreshResult.refreshToken);
}
```

## Offline Synchronization

### Setting Up Offline Sync

```typescript
import { createOfflineSyncManager } from '@casper/mobile';

const syncManager = createOfflineSyncManager({
  enabled: true,
  syncIntervalMs: 30000,
  maxPendingOperations: 1000,
  conflictStrategy: 'server-wins',
  retry: {
    maxRetries: 5,
    backoffMultiplier: 2,
    initialDelayMs: 1000,
    maxDelayMs: 60000
  }
});

await syncManager.start();
```

### Queueing Offline Operations

```typescript
// Queue a create operation
const opId = syncManager.queueOperation({
  type: 'create',
  endpoint: '/api/users/profile',
  payload: { name: 'John Doe' }
});

// Check sync status
const status = syncManager.getSyncStatus();
console.log(`Pending: ${status.pending}, Failed: ${status.failed}`);

// Listen for sync events
syncManager.onSyncEvent((status, result) => {
  console.log(`Sync ${status}:`, result);
});
```

### Resolving Conflicts

```typescript
// Resolve a conflict
await syncManager.resolveConflict(operationId, 'client-wins');
```

## Push Notifications

### Setting Up Push Notifications

```typescript
import { createPushNotificationManager } from '@casper/mobile';

const pushManager = createPushNotificationManager({
  enabled: true,
  fcm: {
    projectId: 'your-fcm-project-id',
    credentials: 'your-fcm-credentials'
  },
  defaultSettings: {
    sound: true,
    badge: true,
    alert: true
  }
});
```

### Registering a Device

```typescript
pushManager.registerDevice({
  deviceToken: 'device-fcm-token',
  platform: 'android',
  userId: 'user-123',
  appVersion: '1.0.0',
  preferences: {
    info: true,
    alert: true,
    dataUpdate: true,
    actionRequired: true
  }
});
```

### Sending Notifications

```typescript
await pushManager.send({
  id: `notif-${Date.now()}`,
  deviceToken: 'device-fcm-token',
  type: NotificationType.ALERT,
  title: 'New Message',
  body: 'You have a new message from John',
  data: { messageId: 'msg-123' },
  priority: 'high'
});
```

## Data Compression

### Configuring Compression

```typescript
import { createDataCompressor } from '@casper/mobile';

const compressor = createDataCompressor({
  enabled: true,
  algorithm: CompressionAlgorithm.BROTLI,
  level: 6,
  minSizeBytes: 1024
});

// Compress response
const result = await compressor.compress(largeData);
console.log(`Compression ratio: ${result.ratio}`);
```

## Rate Limiting

The mobile API enforces rate limits:

| Limit | Value |
|-------|-------|
| Requests per minute | 100 |
| Requests per hour | 1000 |
| Burst size | 20 |

### Handling Rate Limits

When rate limited, the API returns:

```json
{
  "status": "error",
  "errorCode": "RATE_LIMIT_EXCEEDED",
  "error": "Rate limit exceeded"
}
```

Implement exponential backoff in your mobile app:

```typescript
async function makeRequestWithRetry(request, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    const response = await api.request(request);
    
    if (response.errorCode === 'RATE_LIMIT_EXCEEDED') {
      const delay = Math.pow(2, i) * 1000;
      await new Promise(r => setTimeout(r, delay));
      continue;
    }
    
    return response;
  }
  throw new Error('Max retries exceeded');
}
```

## Error Handling

### Error Codes

| Error Code | Description | Action |
|------------|-------------|--------|
| INVALID_SESSION | Session is invalid or expired | Refresh session |
| RATE_LIMIT_EXCEEDED | Too many requests | Retry with backoff |
| ROUTE_NOT_FOUND | Endpoint not found | Check request |
| INTERNAL_ERROR | Server error | Retry later |

## Best Practices

1. **Use Offline Sync**: Queue operations when offline
2. **Handle Network Changes**: Update `networkType` in requests
3. **Implement Retry Logic**: Handle transient failures gracefully
4. **Cache Responses**: Use `cacheControl` headers
5. **Secure Tokens**: Store tokens in secure storage
6. **Monitor Performance**: Track response times and error rates

## Testing

### Using the Mobile Tester

```typescript
import { createMobileTester } from '@casper/testing';

const tester = createMobileTester({
  platform: 'ios',
  deviceModel: 'iPhone 14',
  networkCondition: 'poor'
});

const result = await tester.runTest('api-test', async () => {
  await fetch('https://api.casper.app/api/mobile/health');
});

console.log('Test result:', result);
```
