# Casper Bigtable Client Library

TypeScript client library for Cloud Bigtable operations in the Casper project. Provides efficient data access patterns for time-series user metrics across health, financial, and activity domains.

## Installation

```bash
npm install @google-cloud/bigtable
```

## Quick Start

```typescript
import { 
  BigtableClient, 
  MetricDomain, 
  createBigtableClient 
} from '@casper/bigtable';

// Create and initialize client
const client = createBigtableClient({
  projectId: 'my-gcp-project',
  instanceId: 'casper-prod-instance',
  tableName: 'casper-prod-user-metrics'
});

await client.initialize();

// Write a health metric
await client.writeMetric(
  'user-123',
  MetricDomain.HEALTH,
  'heart_rate',
  { value: 72, unit: 'bpm', device: 'apple-watch' }
);

// Read metrics for a time range
const result = await client.readMetrics(
  'user-123',
  MetricDomain.HEALTH,
  'heart_rate',
  {
    start: new Date('2024-01-01'),
    end: new Date('2024-01-02')
  }
);

// Get latest metric value
const latest = await client.getLatestMetric(
  'user-123',
  MetricDomain.HEALTH,
  'heart_rate'
);

// Clean up
await client.close();
```

## Row Key Design

The client library uses an optimized row key format:

```
{user_id_hash_prefix}:{metric_domain}:{metric_type}:{reverse_timestamp}
```

Example: `a1:health:heart_rate:9999999999-20240101120000`

### Row Key Utilities

```typescript
import { 
  generateRowKeyFromUserId, 
  parseRowKey,
  generateRowKeyRange 
} from '@casper/bigtable';

// Generate row key
const rowKey = generateRowKeyFromUserId(
  'user-123',
  MetricDomain.HEALTH,
  'heart_rate',
  new Date()
);

// Parse row key
const parsed = parseRowKey(rowKey.full);
console.log(parsed.timestamp); // Original Date object

// Generate range for time-based queries
const range = generateRowKeyRange(
  'a1',
  MetricDomain.HEALTH,
  'heart_rate',
  new Date('2024-01-01'),
  new Date('2024-01-02')
);
```

## API Reference

### BigtableClient

#### Constructor

```typescript
new BigtableClient(config: Partial<BigtableConfig>, logger?: BigtableLogger)
```

#### Methods

| Method | Description |
|--------|-------------|
| `initialize()` | Initialize client and establish connection |
| `close()` | Close client and release resources |
| `writeMetric(userId, domain, metricType, data, timestamp?)` | Write a single metric |
| `readMetrics(userId, domain, metricType, timeRange, options?)` | Read metrics in time range |
| `getLatestMetric(userId, domain, metricType)` | Get most recent metric value |
| `batchWrite(entries, options?)` | Batch write multiple entries |
| `getMetrics()` | Get operation metrics |
| `resetMetrics()` | Reset operation counters |

### Metric Domains

| Domain | Description | GC Policy |
|--------|-------------|-----------|
| `MetricDomain.HEALTH` | Health and biometric data | 90 days |
| `MetricDomain.FINANCIAL` | Financial transactions | 365 days |
| `MetricDomain.ACTIVITY` | User activity data | 30 days |

### Health Metric Types

```typescript
enum HealthMetricType {
  HEART_RATE = 'heart_rate',
  BLOOD_PRESSURE = 'blood_pressure',
  WEIGHT = 'weight',
  SLEEP = 'sleep',
  STEPS = 'steps',
  CALORIES = 'calories',
  BLOOD_OXYGEN = 'blood_oxygen',
  BODY_TEMPERATURE = 'body_temperature',
  RESPIRATORY_RATE = 'respiratory_rate',
  BLOOD_GLUCOSE = 'blood_glucose'
}
```

### Financial Metric Types

```typescript
enum FinancialMetricType {
  BALANCE = 'balance',
  TRANSACTION = 'transaction',
  INVESTMENT_VALUE = 'investment_value',
  CREDIT_SCORE = 'credit_score',
  INCOME = 'income',
  EXPENSE = 'expense',
  NET_WORTH = 'net_worth'
}
```

### Activity Metric Types

```typescript
enum ActivityMetricType {
  APP_USAGE = 'app_usage',
  FEATURE_USAGE = 'feature_usage',
  SESSION_DURATION = 'session_duration',
  PREFERENCE_CHANGE = 'preference_change',
  SCREEN_TIME = 'screen_time',
  NOTIFICATION_INTERACTION = 'notification_interaction',
  SEARCH_QUERY = 'search_query'
}
```

## Configuration

```typescript
interface BigtableConfig {
  projectId: string;
  instanceId: string;
  tableName: string;
  appProfileId?: string;
  enablePooling?: boolean;
  maxPoolSize?: number;
  connectionTimeoutMs?: number;
  requestTimeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  debugLogging?: boolean;
}
```

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `GOOGLE_CLOUD_PROJECT` | GCP project ID | - |
| `BIGTABLE_INSTANCE_ID` | Bigtable instance ID | `casper-dev-instance` |
| `BIGTABLE_TABLE_NAME` | Table name | `casper-dev-user-metrics` |
| `BIGTABLE_APP_PROFILE_ID` | App profile ID | - |
| `DEBUG` | Enable debug logging | `false` |

## Error Handling

```typescript
import { BigtableError, BigtableErrorType } from '@casper/bigtable';

try {
  await client.writeMetric('user-123', MetricDomain.HEALTH, 'heart_rate', data);
} catch (error) {
  if (error instanceof BigtableError) {
    switch (error.type) {
      case BigtableErrorType.CONNECTION_ERROR:
        // Handle connection issues
        break;
      case BigtableErrorType.WRITE_ERROR:
        // Handle write failures
        break;
      case BigtableErrorType.PERMISSION_DENIED:
        // Handle authorization errors
        break;
    }
    
    if (error.retryable) {
      // Retry the operation
    }
  }
}
```

## Batch Operations

```typescript
import { BigtableEntry, ColumnFamily } from '@casper/bigtable';

const entries: BigtableEntry[] = [
  {
    rowKey: 'a1:health:heart_rate:9999999999-20240101120000',
    columnFamily: ColumnFamily.HEALTH,
    qualifier: 'value',
    value: '72'
  },
  {
    rowKey: 'a1:health:heart_rate:9999999999-20240101120000',
    columnFamily: ColumnFamily.HEALTH,
    qualifier: 'unit',
    value: 'bpm'
  }
];

await client.batchWrite(entries, {
  batchSize: 100,
  retryOnFailure: true,
  maxRetries: 3
});
```

## Performance Best Practices

1. **Use Row Key Prefixes**: Always specify a row key prefix to limit scan range
2. **Batch Writes**: Use `batchWrite()` for bulk operations
3. **Limit Results**: Set `limit` in query options to avoid large result sets
4. **Column Filtering**: Use `columnFamilies` option to read only needed data
5. **Connection Pooling**: Enable pooling for high-throughput scenarios

## Monitoring

```typescript
const metrics = client.getMetrics();
console.log(`Reads: ${metrics.totalReads}`);
console.log(`Writes: ${metrics.totalWrites}`);
console.log(`Avg Read Latency: ${metrics.avgReadLatencyMs}ms`);
console.log(`Errors: ${metrics.totalErrors}`);
```
