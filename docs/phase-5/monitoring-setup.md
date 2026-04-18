# Casper Phase 5 - Monitoring Setup Guide

## Overview

This guide provides instructions for setting up comprehensive monitoring for the Casper Phase 5 system.

## Monitoring Architecture

The monitoring system includes:

1. **Performance Tracking** - Request/response metrics
2. **Health Checking** - System component health
3. **Alert Management** - Threshold-based alerting
4. **Metrics Export** - Prometheus-compatible metrics export

## Setting Up Monitoring

### 1. Performance Tracker

```typescript
import { createPerformanceTracker } from '@casper/monitoring';

const tracker = createPerformanceTracker({
  enabled: true,
  maxMetricsStored: 100000,
  retentionMs: 24 * 60 * 60 * 1000, // 24 hours
  enableHistograms: true,
  histogramBuckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000]
});

await tracker.start();
```

### 2. Health Checker

```typescript
import { createHealthChecker } from '@casper/monitoring';

const healthChecker = createHealthChecker({
  enabled: true,
  checkIntervalMs: 30000,
  checkTimeoutMs: 5000,
  unhealthyThreshold: 3,
  healthyThreshold: 2
});

// Register health checks
healthChecker.register('database', async () => {
  const start = Date.now();
  await db.ping();
  return { status: 'healthy', duration: Date.now() - start };
});

healthChecker.register('redis', async () => {
  await redis.ping();
  return { status: 'healthy' };
});

await healthChecker.start();
```

### 3. Alert Manager

```typescript
import { createAlertManager, AlertSeverity } from '@casper/monitoring';

const alertManager = createAlertManager({
  enabled: true,
  maxActiveAlerts: 100,
  evaluationIntervalMs: 10000
});

// Define alerts
alertManager.addAlert({
  id: 'high-error-rate',
  name: 'High Error Rate',
  description: 'Error rate exceeds 5%',
  severity: AlertSeverity.CRITICAL,
  condition: 'error_rate > 5',
  threshold: 5,
  enabled: true,
  cooldownMs: 300000,
  notificationChannels: ['email', 'slack']
});

alertManager.addAlert({
  id: 'high-latency',
  name: 'High Latency',
  description: 'P95 latency exceeds 1000ms',
  severity: AlertSeverity.WARNING,
  condition: 'p95_latency > 1000',
  threshold: 1000,
  enabled: true,
  cooldownMs: 300000,
  notificationChannels: ['email']
});

await alertManager.start();
```

### 4. Metrics Exporter

```typescript
import { createMetricsExporter, MetricsExportFormat } from '@casper/monitoring';

const exporter = createMetricsExporter({
  enabled: true,
  exportIntervalMs: 15000,
  format: MetricsExportFormat.PROMETHEUS,
  endpoint: 'http://prometheus:9090/api/v1/write'
});

await exporter.start();
```

## Prometheus Configuration

### prometheus.yml

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: 'casper-api'
    static_configs:
      - targets: ['api.casper.app:9090']
    metrics_path: '/metrics'

  - job_name: 'casper-mobile'
    static_configs:
      - targets: ['mobile.casper.app:9090']
    metrics_path: '/metrics'

rule_files:
  - 'alerts/*.yml'
```

### Alert Rules

```yaml
groups:
  - name: casper-alerts
    rules:
      - alert: HighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) / rate(http_requests_total[5m]) > 0.05
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "High error rate detected"
          description: "Error rate is {{ $value | humanizePercentage }}"

      - alert: HighLatency
        expr: histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m])) > 1
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "High latency detected"
          description: "P95 latency is {{ $value }}s"

      - alert: HighMemoryUsage
        expr: process_resident_memory_bytes / 1024 / 1024 / 1024 > 2
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "High memory usage"
          description: "Memory usage is {{ $value | humanize }}GB"
```

## Grafana Dashboards

### System Overview Dashboard

```json
{
  "dashboard": {
    "title": "Casper System Overview",
    "panels": [
      {
        "title": "Request Rate",
        "type": "graph",
        "targets": [
          {
            "expr": "rate(http_requests_total[5m])",
            "legendFormat": "{{ method }} {{ path }}"
          }
        ]
      },
      {
        "title": "Error Rate",
        "type": "graph",
        "targets": [
          {
            "expr": "rate(http_requests_total{status=~\"5..\"}[5m]) / rate(http_requests_total[5m])",
            "legendFormat": "Error Rate"
          }
        ]
      },
      {
        "title": "P95 Latency",
        "type": "graph",
        "targets": [
          {
            "expr": "histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))",
            "legendFormat": "P95"
          }
        ]
      },
      {
        "title": "Memory Usage",
        "type": "graph",
        "targets": [
          {
            "expr": "process_resident_memory_bytes",
            "legendFormat": "{{ instance }}"
          }
        ]
      }
    ]
  }
}
```

## Alert Channels

### Email Configuration

```typescript
alertManager.addNotificationChannel({
  type: 'email',
  name: 'ops-team',
  config: {
    to: ['ops@casper.app'],
    from: 'alerts@casper.app',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587
  }
});
```

### Slack Configuration

```typescript
alertManager.addNotificationChannel({
  type: 'slack',
  name: 'ops-slack',
  config: {
    webhookUrl: 'https://hooks.slack.com/services/xxx/yyy/zzz',
    channel: '#ops-alerts'
  }
});
```

## Monitoring Best Practices

1. **Set Appropriate Thresholds**: Avoid alert fatigue
2. **Use Multiple Channels**: Email for critical, Slack for warnings
3. **Monitor Business Metrics**: Not just technical metrics
4. **Regular Review**: Review and update alerts monthly
5. **Document Runbooks**: Each alert should have a runbook
