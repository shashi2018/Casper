# Casper Data Sync Pipeline

Robust data synchronization pipelines using Cloud Functions and Pub/Sub for the Casper project.

## Overview

The Data Sync Pipeline provides a comprehensive system for synchronizing data between Google services (Gmail, Calendar) and the Casper platform. It integrates with existing Google Services OAuth Integration, Firestore, Bigtable, and encryption utilities.

## Directory Structure

```
src/pipelines/
├── config/
│   ├── sync-config.ts          # Pipeline configuration management
│   └── pubsub-config.ts        # Pub/Sub topics and subscriptions
├── functions/
│   └── index.ts                # Cloud Function entry points
├── monitoring/
│   ├── health-checker.ts       # Pipeline health monitoring
│   ├── metrics-collector.ts    # Performance metrics collection
│   └── sync-status-tracker.ts  # Sync operation status tracking
├── sync/
│   ├── gmail-sync.ts           # Gmail synchronization job
│   ├── calendar-sync.ts        # Calendar synchronization job
│   ├── scheduler.ts            # Sync job scheduling
│   ├── conflict-resolver.ts    # Conflict resolution system
│   └── retry-handler.ts        # Retry with exponential backoff
├── types/
│   └── index.ts                # TypeScript interfaces and types
├── webhooks/
│   ├── gmail-webhook.ts        # Gmail webhook handler
│   ├── calendar-webhook.ts     # Calendar webhook handler
│   └── webhook-processor.ts    # Centralized webhook processing
└── index.ts                    # Main entry point
```

## Key Components

### Sync Jobs

- **GmailSyncJob** ([`gmail-sync.ts`](src/pipelines/sync/gmail-sync.ts)): Full and incremental Gmail synchronization
- **CalendarSyncJob** ([`calendar-sync.ts`](src/pipelines/sync/calendar-sync.ts)): Full and incremental Calendar synchronization
- **SyncScheduler** ([`scheduler.ts`](src/pipelines/sync/scheduler.ts)): Cron-based job scheduling

### Retry & Error Handling

- **RetryHandler** ([`retry-handler.ts`](src/pipelines/sync/retry-handler.ts)): Exponential backoff with jitter
- **DeadLetterQueueHandler**: Failed operation management with 30-day retention
- **ConflictResolver** ([`conflict-resolver.ts`](src/pipelines/sync/conflict-resolver.ts)): Timestamp-based conflict resolution with distributed locking

### Webhooks

- **GmailWebhookHandler** ([`gmail-webhook.ts`](src/pipelines/webhooks/gmail-webhook.ts)): Gmail push notification processing
- **CalendarWebhookHandler** ([`calendar-webhook.ts`](src/pipelines/webhooks/calendar-webhook.ts)): Calendar push notification processing
- **WebhookProcessor** ([`webhook-processor.ts`](src/pipelines/webhooks/webhook-processor.ts)): Centralized routing and deduplication

### Monitoring

- **HealthChecker** ([`health-checker.ts`](src/pipelines/monitoring/health-checker.ts)): Component health monitoring
- **MetricsCollector** ([`metrics-collector.ts`](src/pipelines/monitoring/metrics-collector.ts)): Performance metrics aggregation
- **SyncStatusTracker** ([`sync-status-tracker.ts`](src/pipelines/monitoring/sync-status-tracker.ts)): Real-time sync status tracking

### Cloud Functions

- **gmailFullSync**: Full Gmail sync trigger
- **gmailIncrementalSync**: Incremental Gmail sync trigger
- **calendarFullSync**: Full Calendar sync trigger
- **calendarIncrementalSync**: Incremental Calendar sync trigger
- **webhookProcessor**: Webhook event processing
- **healthCheck**: Pipeline health status endpoint
- **metricsCollector**: Metrics aggregation endpoint

## Integration Points

| Component | Integration |
|-----------|-------------|
| OAuth | [`src/integrations/google/oauth/client.ts`](src/integrations/google/oauth/client.ts) |
| Gmail Service | [`src/integrations/google/services/gmail.ts`](src/integrations/google/services/gmail.ts) |
| Calendar Service | [`src/integrations/google/services/calendar.ts`](src/integrations/google/services/calendar.ts) |
| Bigtable | [`src/utils/bigtable/client.ts`](src/utils/bigtable/client.ts) |
| Encryption | [`src/utils/encryption/service.ts`](src/utils/encryption/service.ts) |
| Secrets | [`src/utils/secrets/secret-manager.ts`](src/utils/secrets/secret-manager.ts) |
| Firestore | [`src/bot/database/firestore.ts`](src/bot/database/firestore.ts) |
| Logger | [`src/bot/utils/logger.ts`](src/bot/utils/logger.ts) |

## Configuration

Environment variables:
- `GOOGLE_CLOUD_PROJECT` - GCP project ID
- `GOOGLE_CLOUD_REGION` - Deployment region (default: us-central1)
- `FIRESTORE_DATABASE_ID` - Firestore database ID
- `BIGTABLE_INSTANCE_ID` - Bigtable instance ID
- `BIGTABLE_TABLE_NAME` - Bigtable table name
- `MAX_CONCURRENT_SYNCS` - Max concurrent sync jobs (default: 10)
- `DLQ_RETENTION_DAYS` - Dead letter queue retention (default: 30)
- `HEALTH_CHECK_INTERVAL_SEC` - Health check interval (default: 60)
- `LOG_LEVEL` - Logging level (default: info)

## Pub/Sub Topics

| Topic | Purpose |
|-------|---------|
| `casper-sync-gmail-full` | Triggers full Gmail sync |
| `casper-sync-gmail-incremental` | Triggers incremental Gmail sync |
| `casper-sync-gmail-webhook` | Gmail push notifications |
| `casper-sync-calendar-full` | Triggers full Calendar sync |
| `casper-sync-calendar-incremental` | Triggers incremental Calendar sync |
| `casper-sync-calendar-webhook` | Calendar push notifications |
| `casper-sync-health-check` | Health check triggers |
| `casper-sync-metrics` | Metrics collection triggers |

## Usage

```typescript
import {
  createGmailSyncJob,
  createSyncJobConfig,
  createDeadLetterQueueHandler,
  createConflictResolver,
  SyncJobType
} from '@casper/pipelines';
import { GoogleServiceType } from '@casper/integrations/google/types';

// Create sync job
const config = createSyncJobConfig(
  userId,
  GoogleServiceType.GMAIL,
  SyncJobType.FULL_SYNC
);

const syncJob = createGmailSyncJob(
  config,
  gmailService,
  firestore,
  bigtableClient,
  encryptionService,
  deadLetterQueue,
  conflictResolver
);

// Execute sync
const result = await syncJob.execute();
```

## Conflict Resolution Strategies

- **LAST_WRITE_WINS**: Based on `updatedAt` timestamp (default)
- **SERVER_WINS**: Remote data always takes precedence
- **CLIENT_WINS**: Local data always takes precedence
- **MERGE**: Combines data from both sources
- **MANUAL**: Returns both datasets for manual resolution

## Retry Configuration

Default retry settings:
- Max attempts: 3
- Initial delay: 1000ms
- Max delay: 30000ms
- Multiplier: 2x
- Jitter: Enabled (random 50-100% of calculated delay)

Service-specific overrides:
- Gmail: 5 attempts, 2000ms initial, 60000ms max
- Calendar: 3 attempts, 1000ms initial, 30000ms max
