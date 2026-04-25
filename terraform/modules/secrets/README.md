# Casper Secret Manager Module

Enterprise-grade Secret Manager module for the Casper AI Personal Assistant project. This module implements Google Cloud Platform Secret Manager best practices with a focus on least-privilege access, automatic rotation, and comprehensive audit logging.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     Casper Secret Manager Architecture                    │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐      │
│  │  Database        │  │  API Keys        │  │  Service Account │      │
│  │  Credentials     │  │                  │  │  Keys            │      │
│  │                  │  │                  │  │                  │      │
│  │  • Auto-rotate   │  │  • Auto-rotate   │  │  • Auto-rotate   │      │
│  │  • 90-day TTL    │  │  • 90-day TTL    │  │  • 90-day TTL    │      │
│  └────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘      │
│           │                     │                     │                  │
│           └─────────────────────┼─────────────────────┘                  │
│                                 │                                        │
│                    ┌────────────▼────────────┐                           │
│                    │   Encryption Keys       │                           │
│                    │                         │                           │
│                    │   • CMEK (optional)     │                           │
│                    │   • Auto-rotate         │                           │
│                    └─────────────────────────┘                           │
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │                    IAM Access Controls                           │    │
│  │                                                                 │    │
│  │  • Secret Accessors  • Secret Viewers  • Conditional Access     │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │                    Audit Logging & Monitoring                    │    │
│  │                                                                 │    │
│  │  • Secret Access Metrics  • Secret Creation Metrics             │    │
│  │  • Secret Deletion Metrics  • IAM Change Metrics                │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

## Features

- **Secret Templates**: Pre-configured secret types for common use cases
  - `database-credentials` for database connection strings
  - `api-keys` for external API keys and tokens
  - `service-account-keys` for service account key material
  - `encryption-keys` for application encryption keys
- **Automatic Rotation**: Configurable rotation periods (default 90 days)
- **Version Expiration**: Automatic cleanup of old secret versions
- **IAM Access Controls**: Granular IAM bindings (accessor, viewer)
- **Conditional Access**: Support for time-based and attribute-based conditions
- **CMEK Support**: Customer-managed encryption keys for secrets
- **Audit Logging**: Comprehensive logging for all Secret Manager operations
- **Security Monitoring**: Log-based metrics for security event detection

## Usage

### Basic Usage

```hcl
module "secrets" {
  source      = "./modules/secrets"
  project_id  = var.project_id
  environment = var.environment
  
  common_labels = local.common_labels
}
```

### With Custom Secrets

```hcl
module "secrets" {
  source      = "./modules/secrets"
  project_id  = var.project_id
  environment = var.environment
  
  custom_secrets = {
    oauth-client-secret = {
      name        = "oauth-client-secret"
      description = "OAuth 2.0 client secret for authentication"
      labels = {
        secret-type = "oauth"
      }
    }
    jwt-signing-key = {
      name        = "jwt-signing-key"
      description = "JWT token signing key"
      labels = {
        secret-type = "signing"
      }
      rotation_period = "2592000s"  # 30 days
    }
  }
  
  common_labels = local.common_labels
}
```

### With IAM Bindings

```hcl
module "secrets" {
  source      = "./modules/secrets"
  project_id  = var.project_id
  environment = var.environment
  
  secret_accessors = {
    api-gateway-db-access = {
      secret = "database-credentials"
      member = "serviceAccount:casper-api-gateway@${var.project_id}.iam.gserviceaccount.com"
    }
    data-pipeline-db-access = {
      secret = "database-credentials"
      member = "serviceAccount:casper-data-pipeline@${var.project_id}.iam.gserviceaccount.com"
    }
  }
  
  secret_viewers = {
    monitoring-viewer = {
      secret = "api-keys"
      member = "serviceAccount:casper-monitoring@${var.project_id}.iam.gserviceaccount.com"
    }
  }
  
  common_labels = local.common_labels
}
```

### With Customer-Managed Encryption

```hcl
module "secrets" {
  source      = "./modules/secrets"
  project_id  = var.project_id
  environment = var.environment
  
  replication = {
    type         = "auto"
    kms_key_name = module.kms.crypto_key_self_links["user-data-user-pii-key"]
  }
  
  common_labels = local.common_labels
}
```

### With Initial Secret Values

```hcl
module "secrets" {
  source      = "./modules/secrets"
  project_id  = var.project_id
  environment = var.environment
  
  create_initial_versions = true
  
  initial_secret_values = {
    database-credentials = jsonencode({
      host     = "10.0.2.100"
      port     = 5432
      username = "casper_app"
      password = "super-secret-password"
      database = "casper_production"
    })
  }
  
  common_labels = local.common_labels
}
```

## Secret Templates

The module creates the following secrets by default:

| Secret | Purpose | Labels |
|--------|---------|--------|
| `database-credentials` | Database connection credentials | `secret-type: database` |
| `api-keys` | External API keys and tokens | `secret-type: api-key` |
| `service-account-keys` | Service account key material | `secret-type: service-account` |
| `encryption-keys` | Application encryption keys | `secret-type: encryption` |

## Security Best Practices

### Access Control

1. **Least Privilege**: Grant only the required IAM role (accessor or viewer)
2. **Conditional Access**: Use IAM conditions for time-based or attribute-based restrictions
3. **Service Account Isolation**: Use dedicated service accounts for different secret access patterns

### Rotation

1. **Automatic Rotation**: Enable rotation for all secrets
2. **Rotation Period**: Use 90-day rotation by default, shorter for high-security secrets
3. **Version Expiration**: Enable automatic expiration to clean up old versions

### Audit Logging

1. **Enable All Logging**: Monitor all Secret Manager operations
2. **Log-based Metrics**: Track security events:
   - Secret access
   - Secret creation
   - Secret deletion
   - IAM policy changes
3. **Alert Policies**: Set up alerts on security metrics

### Encryption

1. **CMEK**: Use customer-managed encryption keys for high-security secrets
2. **KMS Integration**: Integrate with the KMS module for envelope encryption patterns

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| `project_id` | The GCP project ID | `string` | n/a | yes |
| `environment` | Deployment environment | `string` | `"dev"` | no |
| `common_labels` | Common labels for resources | `map(string)` | `{}` | no |
| `replication` | Replication configuration | `object` | `{type: "auto"}` | no |
| `default_secrets` | Default secrets to create | `map(object)` | `{}` | no |
| `custom_secrets` | Custom secrets to create | `map(object)` | `{}` | no |
| `create_initial_versions` | Create initial secret versions | `bool` | `false` | no |
| `initial_secret_values` | Initial secret values | `map(string)` | `{}` | no |
| `enable_rotation` | Enable automatic rotation | `bool` | `true` | no |
| `rotation_period` | Default rotation period | `string` | `"7776000s"` | no |
| `default_secret_ttl` | Default TTL for secret versions | `string` | `"7776000s"` | no |
| `enable_version_expiration` | Enable version expiration | `bool` | `true` | no |
| `prevent_secret_destruction` | Prevent secret destruction | `bool` | `true` | no |
| `secret_accessors` | Secret accessor IAM bindings | `map(object)` | `{}` | no |
| `secret_viewers` | Secret viewer IAM bindings | `map(object)` | `{}` | no |
| `enable_audit_logging` | Enable audit logging | `bool` | `true` | no |
| `audit_log_sink_destination` | Audit log sink destination | `string` | `""` | no |
| `audit_pubsub_topic` | Pub/Sub topic for audit logs | `string` | `"secret-audit-logs"` | no |
| `name_prefix` | Resource name prefix | `string` | `"casper"` | no |
| `name_suffix` | Resource name suffix | `string` | `""` | no |

## Outputs

| Name | Description | Sensitive |
|------|-------------|:---------:|
| `secrets` | Map of created secrets | no |
| `secret_ids` | Map of secret IDs | no |
| `secret_names` | Map of secret names | no |
| `secret_versions` | Map of created secret versions | yes |
| `audit_log_sink` | Logging sink name | no |
| `audit_log_sink_writer_identity` | Sink writer identity | no |
| `log_based_metrics` | Map of log-based metrics | no |
| `security_metrics` | Security monitoring metrics | no |
| `rotation_enabled` | Whether rotation is enabled | no |
| `rotation_period` | Rotation period | no |
| `version_expiration_enabled` | Whether version expiration is enabled | no |

## Testing

```bash
# Validate Terraform configuration
cd terraform
terraform init
terraform validate
terraform plan

# Check for security issues
terraform plan -out=tfplan
terraform show -json tfplan | jq '.resource_changes[] | select(.change.actions[] == "create") | .type' | grep -E 'google_secret_manager'
```

## License

Internal use only - Casper Project
