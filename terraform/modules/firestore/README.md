# Casper Firestore Module

Terraform module for configuring Google Cloud Firestore for the Casper AI Personal Assistant application. This module provisions the Firestore database, security rules, composite indexes, and backup schedules.

## Overview

This module provides a complete Firestore configuration including:

- **Firestore Database**: Native mode database with point-in-time recovery
- **Security Rules**: User-based access control with role-based permissions
- **Composite Indexes**: Optimized for common query patterns across all collections
- **Backup Schedule**: Automated daily backups with configurable retention
- **IAM Bindings**: Service account access control for Firestore operations

## Collections

The module configures the following Firestore collections:

### Main Collections

| Collection | Description | Key Fields |
|------------|-------------|------------|
| `users` | User profiles, preferences, and integrations | `telegramId`, `createdAt`, `subscriptionTier` |
| `financial_data` | Financial accounts and related data | `userId`, `createdAt`, `updatedAt` |
| `health_data` | Health activities, meals, and metrics | `userId`, `createdAt`, `updatedAt` |
| `system_data` | System logs, analytics, and errors | `type`, `timestamp`, `source` |

### Subcollections

| Parent Collection | Subcollection | Description |
|-------------------|---------------|-------------|
| `users` | `sessions` | User session data |
| `users` | `notifications` | User notifications |
| `financial_data` | `transactions` | Financial transactions |
| `financial_data` | `budgets` | Budget configurations |
| `health_data` | `activities` | Physical activity records |
| `health_data` | `meals` | Meal tracking data |
| `health_data` | `metrics` | Health measurements |
| `system_data` | `logs` | System log entries |
| `system_data` | `analytics` | Analytics events |
| `system_data` | `errors` | Error tracking |

## Usage

### Basic Usage

```hcl
module "firestore" {
  source = "./modules/firestore"

  project_id  = var.project_id
  environment = var.environment
}
```

### Full Configuration

```hcl
module "firestore" {
  source = "./modules/firestore"

  project_id  = var.project_id
  environment = "prod"

  # Database configuration
  database_id                  = "(default)"
  location_id                  = "nam5"  # US multi-region
  type                         = "FIRESTORE_NATIVE"
  point_in_time_recovery_enable = true
  delete_protection_state      = "DELETE_PROTECTION_ENABLED"

  # Security rules
  enable_security_rules = true
  security_rules_file   = "security-rules/firestore.rules"

  # Indexes
  enable_indexes = true
  indexes_file   = "indexes/firestore.indexes.json"

  # Backup
  enable_backup           = true
  backup_schedule_frequency = "DAILY"
  backup_retention_days   = 30

  # IAM
  firestore_user_service_accounts = [
    "serviceAccount:casper-bot@${var.project_id}.iam.gserviceaccount.com",
  ]
  firestore_owner_service_accounts = [
    "serviceAccount:casper-admin@${var.project_id}.iam.gserviceaccount.com",
  ]

  common_labels = {
    managed-by = "terraform"
    component  = "firestore"
  }
}
```

## Security Rules

The security rules implement a comprehensive access control model:

### Authentication Requirements
- All collections require authentication (`request.auth != null`)
- User data is isolated by `userId` matching `request.auth.uid`

### Role-Based Access
| Role | Permissions |
|------|-------------|
| `admin` | Full access to all collections |
| `financial_analyst` | Read access to financial_data |
| `health_analyst` | Read access to health_data |
| `monitoring_operator` | Read access to system_data logs and errors |
| `analytics_service` | Read/write access to analytics |
| `system_service` | Write access to system_data |
| `notification_service` | Write access to user notifications |

### Collection-Specific Rules

#### Users Collection
- **Read**: Owner or admin only
- **Create**: Authenticated users (own document only)
- **Update**: Owner or admin (restricted fields for non-admins)
- **Delete**: Admin only

#### Financial Data Collection
- **Read**: Owner, admin, or financial_analyst
- **Create**: Owner only (with validation)
- **Update**: Owner or admin
- **Delete**: Admin only

#### Health Data Collection
- **Read**: Owner, admin, or health_analyst
- **Create**: Owner only (with validation)
- **Update**: Owner or admin
- **Delete**: Admin only

#### System Data Collection
- **Read**: Admin, monitoring_operator, or owner (for own data)
- **Create**: Admin or system services only
- **Update/Delete**: Admin only

## Indexing Strategy

### Composite Indexes

Composite indexes are created for the following query patterns:

#### Users Collection
| Fields | Query Pattern | Rationale |
|--------|---------------|-----------|
| `subscriptionTier ASC, createdAt DESC` | List users by tier, newest first | User management and analytics |
| `isBlocked ASC, lastActivity DESC` | Find active non-blocked users | Session management |

#### Transactions Subcollection
| Fields | Query Pattern | Rationale |
|--------|---------------|-----------|
| `accountId ASC, date DESC` | Get transactions for account by date | Account statement view |
| `accountId ASC, category ASC` | Filter transactions by category | Spending analysis |
| `accountId ASC, status ASC` | Filter transactions by status | Transaction management |
| `accountId ASC, type ASC` | Filter transactions by type | Transaction filtering |
| `accountId ASC, isRecurring ASC` | Find recurring transactions | Subscription detection |
| `category ASC, amount ASC` | Analyze spending by category | Budget analysis |

#### Budgets Subcollection
| Fields | Query Pattern | Rationale |
|--------|---------------|-----------|
| `category ASC, period ASC` | List budgets by category/period | Budget dashboard |
| `isActive ASC, period ASC` | Filter active budgets | Active budget view |

#### Activities Subcollection
| Fields | Query Pattern | Rationale |
|--------|---------------|-----------|
| `type ASC, date DESC` | Activities by type | Activity history |
| `category ASC, date DESC` | Activities by category | Category analysis |
| `source ASC, date DESC` | Activities by source | Data source tracking |

#### Meals Subcollection
| Fields | Query Pattern | Rationale |
|--------|---------------|-----------|
| `mealType ASC, date DESC` | Meals by type | Daily meal view |
| `source ASC, date DESC` | Meals by source | Source tracking |

#### Metrics Subcollection
| Fields | Query Pattern | Rationale |
|--------|---------------|-----------|
| `type ASC, date DESC` | Metrics by type | Metric history |
| `source ASC, date DESC` | Metrics by source | Source tracking |

#### Logs Subcollection
| Fields | Query Pattern | Rationale |
|--------|---------------|-----------|
| `level ASC, timestamp DESC` | Logs by severity | Error investigation |
| `service ASC, timestamp DESC` | Logs by service | Service debugging |

#### Analytics Subcollection
| Fields | Query Pattern | Rationale |
|--------|---------------|-----------|
| `event ASC, timestamp DESC` | Events by name | Event analysis |
| `category ASC, timestamp DESC` | Events by category | Category analytics |
| `platform ASC, timestamp DESC` | Events by platform | Platform comparison |

#### Errors Subcollection
| Fields | Query Pattern | Rationale |
|--------|---------------|-----------|
| `errorType ASC, timestamp DESC` | Errors by type | Error tracking |
| `severity ASC, timestamp DESC` | Errors by severity | Priority handling |
| `resolved ASC, timestamp DESC` | Unresolved errors | Issue management |
| `service ASC, timestamp DESC` | Errors by service | Service health |

#### System Data Collection
| Fields | Query Pattern | Rationale |
|--------|---------------|-----------|
| `type ASC, timestamp DESC` | System data by type | System monitoring |
| `source ASC, timestamp DESC` | System data by source | Source analysis |
| `environment ASC, timestamp DESC` | System data by environment | Environment comparison |

## Data Validation

### Field Validation Rules

All collections enforce the following validation rules through security rules:

#### Users
- `telegramId`: Required, string, numeric pattern
- `createdAt`: Required, timestamp
- `lastActivity`: Required, timestamp
- `isBlocked`: Required, boolean
- `preferences`: Optional, must be a map
- `integrations`: Optional, must be a map

#### Financial Data
- `userId`: Required, string, must match owner
- `createdAt`: Required, timestamp
- `updatedAt`: Required, timestamp

#### Transactions
- `accountId`: Required, string
- `amount`: Required, number
- `date`: Required, timestamp
- `status`: Required, enum (pending, posted, cancelled, failed)

#### Health Data
- `userId`: Required, string, must match owner
- `createdAt`: Required, timestamp
- `updatedAt`: Required, timestamp

#### Activities
- `type`: Required, string
- `duration`: Required, integer, minimum 1
- `date`: Required, timestamp

#### Meals
- `date`: Required, timestamp
- `mealType`: Required, enum (breakfast, lunch, dinner, snack, other)

#### Metrics
- `type`: Required, enum (weight, blood_pressure, heart_rate, etc.)
- `value`: Required, number
- `date`: Required, timestamp

## Requirements

| Name | Version |
|------|---------|
| terraform | >= 1.5.0 |
| google | ~> 5.0 |
| google-beta | ~> 5.0 |
| null | ~> 3.0 |

## Providers

| Name | Version |
|------|---------|
| google | ~> 5.0 |
| null | ~> 3.0 |

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| project_id | The GCP project ID where Firestore will be created | `string` | n/a | yes |
| environment | The deployment environment (dev, staging, prod) | `string` | `"dev"` | no |
| common_labels | Common labels to apply to all resources | `map(string)` | `{}` | no |
| database_id | The Firestore database ID | `string` | `"(default)"` | no |
| location_id | The location where Firestore will be created | `string` | `"nam5"` | no |
| type | The type of Firestore database | `string` | `"FIRESTORE_NATIVE"` | no |
| app_engine_integration_mode | Whether to integrate with App Engine | `string` | `"DISABLED"` | no |
| point_in_time_recovery_enable | Whether to enable point-in-time recovery | `bool` | `true` | no |
| delete_protection_state | Whether to enable delete protection | `string` | `"DELETE_PROTECTION_ENABLED"` | no |
| enable_security_rules | Whether to deploy Firestore security rules | `bool` | `true` | no |
| security_rules_file | Path to the Firestore security rules file | `string` | `"security-rules/firestore.rules"` | no |
| enable_indexes | Whether to create composite indexes | `bool` | `true` | no |
| indexes_file | Path to the Firestore indexes configuration file | `string` | `"indexes/firestore.indexes.json"` | no |
| custom_indexes | Custom indexes to create in addition to default indexes | `list(object)` | `[]` | no |
| field_overrides | Field-level index overrides | `list(object)` | `[]` | no |
| enable_backup | Whether to enable automated backups | `bool` | `true` | no |
| backup_schedule_frequency | Backup frequency | `string` | `"DAILY"` | no |
| backup_retention_days | Number of days to retain backups | `number` | `30` | no |
| name_prefix | Prefix for resource naming | `string` | `"casper"` | no |
| name_suffix | Suffix for resource naming (typically environment) | `string` | `""` | no |
| firestore_user_service_accounts | List of service account emails for Firestore user access | `list(string)` | `[]` | no |
| firestore_owner_service_accounts | List of service account emails for Firestore owner access | `list(string)` | `[]` | no |
| firestore_viewer_service_accounts | List of service account emails for Firestore viewer access | `list(string)` | `[]` | no |
| deploy_indexes_via_cli | Whether to deploy indexes via Firebase CLI | `bool` | `false` | no |
| deploy_rules_via_cli | Whether to deploy security rules via Firebase CLI | `bool` | `false` | no |

## Outputs

| Name | Description |
|------|-------------|
| database_id | The Firestore database ID |
| database_name | The full resource name of the Firestore database |
| database_location | The location of the Firestore database |
| database_type | The type of the Firestore database |
| database_url | The URL of the Firestore database in Google Cloud Console |
| security_rules_deployed | Whether security rules were deployed |
| security_rules_file | Path to the deployed security rules file |
| indexes_deployed | Whether indexes were deployed |
| composite_index_count | Number of composite indexes created |
| index_names | Names of created composite indexes |
| backup_enabled | Whether automated backups are enabled |
| backup_schedule_name | The name of the backup schedule |
| backup_retention_days | Number of days backups are retained |
| firestore_user_service_accounts | List of service accounts with Firestore user access |
| firestore_owner_service_accounts | List of service accounts with Firestore owner access |
| firestore_viewer_service_accounts | List of service accounts with Firestore viewer access |
| collection_names | Map of main collection names for reference |
| subcollection_names | Map of subcollection names for reference |

## Deploying Indexes and Rules

### Using Firebase CLI

For production deployments, it's recommended to use the Firebase CLI:

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login to Firebase
firebase login

# Initialize Firestore (if not already done)
firebase init firestore

# Deploy indexes
firebase deploy --only firestore:indexes --project <project-id>

# Deploy security rules
firebase deploy --only firestore:rules --project <project-id>
```

### Using Terraform

The module can also deploy indexes and rules directly via Terraform by setting:

```hcl
deploy_indexes_via_cli = true
deploy_rules_via_cli   = true
```

Note: This requires the Firebase CLI to be installed and authenticated on the machine running Terraform.

## Schema Documentation

Detailed JSON schemas for each collection are available in the `schemas/` directory:

- [`schemas/users.json`](schemas/users.json) - User collection schema
- [`schemas/financial_data.json`](schemas/financial_data.json) - Financial data schema
- [`schemas/health_data.json`](schemas/health_data.json) - Health data schema
- [`schemas/system_data.json`](schemas/system_data.json) - System data schema

## Security Best Practices

1. **Enable Delete Protection**: Prevents accidental database deletion
2. **Enable Point-in-Time Recovery**: Allows recovery from data corruption
3. **Use Service Accounts**: Grant minimal required permissions via IAM
4. **Regular Backups**: Configure automated backups with appropriate retention
5. **Monitor Access**: Use audit logging to track database access
6. **Encrypt Sensitive Data**: Use the encryption utilities for PII and financial data
7. **Review Security Rules**: Regularly audit and update security rules

## Related Modules

- [`../iam`](../iam) - IAM roles and service accounts
- [`../kms`](../kms) - Key Management Service for encryption
- [`../secrets`](../secrets) - Secret Manager for credentials
