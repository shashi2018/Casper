# Casper Bigtable Module

Terraform module for configuring Google Cloud Bigtable for the Casper AI Personal Assistant application. This module provisions the Bigtable instance, tables with optimized column families, backup schedules, and monitoring for time-series user metrics data.

## Overview

This module provides a complete Bigtable configuration including:

- **Bigtable Instance**: Production-grade instance with autoscaling and encryption
- **User Metrics Table**: Optimized table for time-series data across health, financial, and activity domains
- **Column Families**: Separate families with tailored garbage collection policies
- **Pre-splitting**: Initial splits for optimal data distribution and performance
- **Backup Schedule**: Automated backups with configurable retention
- **Monitoring**: Log-based metrics and alert policies for errors and latency
- **IAM Bindings**: Service account access control for Bigtable operations

## Row Key Design

The row key design is critical for Bigtable performance. Our schema follows this pattern:

```
{user_id_hash_prefix}:{metric_domain}:{metric_type}:{reverse_timestamp}
```

### Example Row Keys

| Row Key | Description |
|---------|-------------|
| `a1:health:heart_rate:9999999999-20240101120000` | Heart rate reading for user with hash prefix `a1` |
| `b3:financial:balance:9999999999-20240101120000` | Balance snapshot for user with hash prefix `b3` |
| `f7:activity:steps:9999999999-20240101120000` | Step count for user with hash prefix `f7` |

### Component Breakdown

| Component | Format | Purpose |
|-----------|--------|---------|
| `user_id_hash_prefix` | 2-char hex | First 2 chars of SHA256(user_id), enables even data distribution |
| `metric_domain` | string | Domain classification: `health`, `financial`, `activity` |
| `metric_type` | string | Specific metric type: `heart_rate`, `balance`, `steps`, etc. |
| `reverse_timestamp` | string | `9999999999-YYYYMMDDHHmmss` format for efficient recent data access |

### Design Rationale

1. **Hash Prefix**: The SHA256 hash prefix ensures even distribution across tablets, preventing hotspots when many users write simultaneously
2. **Domain + Type**: Groups related metrics together for efficient range scans
3. **Reverse Timestamp**: By using `9999999999 - timestamp`, the most recent data sorts first, enabling efficient "get latest N readings" queries without full table scans

### Query Patterns

| Query Pattern | Row Key Range | Use Case |
|---------------|---------------|----------|
| Latest health metrics for user | `a1:health::` to `a1:health:~` | Dashboard display |
| Heart rate history (recent first) | `a1:health:heart_rate:` prefix | Health trend analysis |
| All financial data for user | `a1:financial::` to `a1:financial:~` | Financial overview |
| Recent activity (last 24h) | `a1:activity::9999999999-20240101` to `a1:activity::9999999999-20240102` | Activity feed |

## Column Families

### Health (`health`)

Stores health metrics and biometric data.

| Qualifier | Type | Description |
|-----------|------|-------------|
| `value` | float | Primary metric value |
| `unit` | string | Unit of measurement (bpm, kg, etc.) |
| `device` | string | Source device identifier |
| `metadata` | json | Additional context (location, activity state) |
| `quality` | float | Data quality score (0-1) |

**Garbage Collection**: `max_age = 90 days` OR `max_versions = 10`

### Financial (`financial`)

Stores financial transaction and account data.

| Qualifier | Type | Description |
|-----------|------|-------------|
| `value` | float | Primary financial value |
| `currency` | string | ISO 4217 currency code |
| `account_id` | string | Associated account identifier |
| `transaction_id` | string | Transaction reference |
| `category` | string | Transaction category |
| `metadata` | json | Additional transaction details |

**Garbage Collection**: `max_age = 365 days` OR `max_versions = 5`

### Activity (`activity`)

Stores user activity and behavioral data.

| Qualifier | Type | Description |
|-----------|------|-------------|
| `value` | float | Metric value (duration, count, etc.) |
| `action` | string | Action performed |
| `feature` | string | Feature interacted with |
| `session_id` | string | Session identifier |
| `metadata` | json | Additional context |

**Garbage Collection**: `max_age = 30 days` OR `max_versions = 5`

## Pre-splitting Strategy

The table is pre-split based on the user ID hash prefix to ensure even data distribution:

- **Split Points**: 16 initial splits based on 2-character hex prefixes (00, 10, 20, ..., f0)
- **Rationale**: With 16 splits, we create 17 tablets, which provides good parallelism for production workloads
- **Scaling**: As data grows, Bigtable will automatically split tablets further

## Usage

### Basic Usage

```hcl
module "bigtable" {
  source = "./modules/bigtable"

  project_id  = var.project_id
  environment = var.environment
}
```

### Full Configuration

```hcl
module "bigtable" {
  source = "./modules/bigtable"

  project_id  = var.project_id
  environment = "prod"

  # Instance configuration
  instance_type       = "PRODUCTION"
  storage_type        = "SSD"
  deletion_protection = true

  # Autoscaling
  enable_autoscaling    = true
  autoscaling_min_nodes = 2
  autoscaling_max_nodes = 15
  autoscaling_cpu_target = 60

  # Encryption with KMS
  kms_key_name = module.kms.crypto_keys["bigtable"].id

  # Backup
  enable_backup         = true
  backup_frequency      = "DAILY"
  backup_retention_days = 30

  # IAM
  bigtable_user_service_accounts = [
    "serviceAccount:casper-bot@${var.project_id}.iam.gserviceaccount.com",
  ]
  bigtable_reader_service_accounts = [
    "serviceAccount:casper-analytics@${var.project_id}.iam.gserviceaccount.com",
  ]
  bigtable_admin_service_accounts = [
    "serviceAccount:casper-admin@${var.project_id}.iam.gserviceaccount.com",
  ]

  # Monitoring
  enable_monitoring = true
  alert_email       = "admin@example.com"

  common_labels = {
    managed-by = "terraform"
    component  = "bigtable"
  }
}
```

### With Cross-region Replication

```hcl
module "bigtable" {
  source = "./modules/bigtable"

  project_id  = var.project_id
  environment = "prod"

  enable_cross_region_replication = true
  replica_zone                   = "us-east1-b"
  replica_cluster_nodes          = 3
  replica_kms_key_name           = module.kms_replica.crypto_keys["bigtable"].id
}
```

## Requirements

| Name | Version |
|------|---------|
| terraform | >= 1.5.0 |
| google | ~> 5.0 |
| google-beta | ~> 5.0 |

## Providers

| Name | Version |
|------|---------|
| google | ~> 5.0 |

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| project_id | The GCP project ID where Bigtable will be created | `string` | n/a | yes |
| environment | The deployment environment (dev, staging, prod) | `string` | `"dev"` | no |
| common_labels | Common labels to apply to all resources | `map(string)` | `{}` | no |
| instance_type | The type of Bigtable instance | `string` | `"PRODUCTION"` | no |
| storage_type | The storage type for Bigtable clusters | `string` | `"SSD"` | no |
| deletion_protection | Whether to enable deletion protection | `bool` | `true` | no |
| prevent_destroy | Whether to prevent Terraform from destroying the instance | `bool` | `true` | no |
| cluster_count | Number of clusters to create (for non-autoscaling) | `number` | `2` | no |
| cluster_zones | List of zones for cluster placement | `list(string)` | `["us-central1-a", "us-central1-b"]` | no |
| cluster_nodes | Number of nodes per cluster (for non-autoscaling) | `number` | `3` | no |
| primary_zone | Primary zone for autoscaling cluster | `string` | `"us-central1-a"` | no |
| enable_autoscaling | Whether to enable autoscaling | `bool` | `true` | no |
| autoscaling_min_nodes | Minimum number of nodes for autoscaling | `number` | `1` | no |
| autoscaling_max_nodes | Maximum number of nodes for autoscaling | `number` | `10` | no |
| autoscaling_cpu_target | CPU utilization target for autoscaling (%) | `number` | `60` | no |
| autoscaling_storage_target | Storage target per node (GB) | `number` | `2560` | no |
| table_deletion_protection | Whether to enable deletion protection for tables | `bool` | `true` | no |
| health_gc_rules | GC rules for health column family | `string` | `"(max_age = 7776000s) \|\| (max_versions = 10)"` | no |
| financial_gc_rules | GC rules for financial column family | `string` | `"(max_age = 31536000s) \|\| (max_versions = 5)"` | no |
| activity_gc_rules | GC rules for activity column family | `string` | `"(max_age = 2592000s) \|\| (max_versions = 5)"` | no |
| enable_pre_splitting | Whether to enable pre-splitting | `bool` | `true` | no |
| pre_split_count | Number of initial splits | `number` | `16` | no |
| enable_backup | Whether to enable automated backups | `bool` | `true` | no |
| backup_frequency | Backup frequency | `string` | `"DAILY"` | no |
| backup_retention_days | Number of days to retain backups | `number` | `30` | no |
| backup_start_time | Start time for backup schedule | `string` | `"2024-01-01T03:00:00Z"` | no |
| backup_day_of_week | Day of week for weekly backups | `string` | `"SUNDAY"` | no |
| enable_cross_region_replication | Whether to enable cross-region replication | `bool` | `false` | no |
| replica_zone | Zone for the replica cluster | `string` | `"us-east1-b"` | no |
| replica_cluster_nodes | Number of nodes for the replica cluster | `number` | `2` | no |
| kms_key_name | KMS key name for encryption at rest | `string` | `""` | no |
| replica_kms_key_name | KMS key name for replica encryption | `string` | `""` | no |
| bigtable_user_service_accounts | Service accounts with user access | `list(string)` | `[]` | no |
| bigtable_reader_service_accounts | Service accounts with reader access | `list(string)` | `[]` | no |
| bigtable_admin_service_accounts | Service accounts with admin access | `list(string)` | `[]` | no |
| enable_monitoring | Whether to enable monitoring | `bool` | `true` | no |
| alert_email | Email address for alerts | `string` | `""` | no |
| notification_channels | Notification channel IDs | `list(string)` | `[]` | no |
| error_rate_threshold | Error rate threshold for alerting | `number` | `10` | no |
| latency_threshold_ms | Latency threshold for alerting (ms) | `number` | `100` | no |
| name_prefix | Prefix for resource naming | `string` | `"casper"` | no |
| name_suffix | Suffix for resource naming | `string` | `""` | no |

## Outputs

| Name | Description |
|------|-------------|
| instance_id | The ID of the Bigtable instance |
| instance_name | The name of the Bigtable instance |
| instance_type | The type of the Bigtable instance |
| instance_url | URL to the Bigtable instance in Cloud Console |
| table_name | The name of the Bigtable table |
| table_id | The full resource ID of the Bigtable table |
| column_families | Map of column family names |
| app_profile_id | The ID of the Bigtable app profile |
| backup_enabled | Whether automated backups are enabled |
| backup_schedule_name | The name of the backup schedule |
| backup_retention_days | Number of days backups are retained |
| cross_region_replication_enabled | Whether cross-region replication is enabled |
| replica_instance_id | The ID of the replica instance (if enabled) |
| row_key_schema | Documentation of the row key schema |
| column_family_details | Detailed documentation of column families |

## Security Best Practices

1. **Enable Deletion Protection**: Prevents accidental instance and table deletion
2. **Use KMS Encryption**: Encrypt data at rest with customer-managed keys
3. **Principle of Least Privilege**: Grant minimal required IAM permissions
4. **Enable Monitoring**: Set up alerts for errors and latency anomalies
5. **Regular Backups**: Configure automated backups with appropriate retention
6. **Network Isolation**: Use VPC Service Controls to restrict access
7. **Audit Logging**: Enable Cloud Audit Logs for all Bigtable operations

## Backup and Disaster Recovery

### Automated Backups

- **Frequency**: Daily at 3 AM UTC (configurable)
- **Retention**: 30 days (configurable)
- **Scope**: Full table backup including all column families

### Manual Backup

```bash
# Create a manual backup
gcloud bigtable backups create my-backup \
  --instance=casper-prod-instance \
  --table=casper-prod-user-metrics \
  --cluster=casper-prod-cluster \
  --retention-period=30d
```

### Restore from Backup

```bash
# Restore a table from backup
gcloud bigtable backups restore my-backup \
  --instance=casper-prod-instance \
  --source-cluster=casper-prod-cluster \
  --destination-table=casper-prod-user-metrics-restored
```

### Cross-region Replication

For disaster recovery, enable cross-region replication:

```hcl
enable_cross_region_replication = true
replica_zone                   = "us-east1-b"
```

This creates a replica instance in a different region that can be promoted to primary in case of regional outage.

## Performance Optimization

### Pre-splitting

The table is pre-split into 17 tablets based on user ID hash prefixes. This prevents hotspots during initial data ingestion.

### App Profiles

- **Single Cluster**: For autoscaling instances, use single-cluster routing with transactional writes
- **Multi Cluster**: For fixed multi-cluster instances, use multi-cluster routing for high availability

### Query Best Practices

1. **Use Row Key Prefixes**: Always specify a row key prefix to limit scan range
2. **Limit Results**: Use row limit to avoid full table scans
3. **Column Family Filtering**: Only read the column families you need
4. **Batch Operations**: Use batch reads/writes for better throughput

## Troubleshooting

### Common Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| Hotspotting | Poor row key design | Use hash prefix in row keys |
| High latency | Too many nodes | Enable autoscaling or increase nodes |
| Backup failures | Insufficient permissions | Grant `roles/bigtable.backupAdmin` |
| Write throttling | Exceeding quota | Request quota increase or optimize writes |

### Monitoring Queries

```bash
# Check instance metrics
gcloud monitoring metrics list --filter='resource.type="bigtable_instance"'

# View backup status
gcloud bigtable backups list --instance=casper-prod-instance

# Check table statistics
gcloud bigtable tables describe casper-prod-user-metrics --instance=casper-prod-instance
```

### Logs

Bigtable logs are available in Cloud Logging:

```
resource.type="bigtable_instance"
resource.labels.instance_id="casper-prod-instance"
```

## Related Modules

- [`../iam`](../iam) - IAM roles and service accounts
- [`../kms`](../kms) - Key Management Service for encryption
- [`../firestore`](../firestore) - Firestore for document storage
