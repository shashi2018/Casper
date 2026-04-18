# Casper KMS Module

Enterprise-grade Cloud KMS module for the Casper AI Personal Assistant project. This module implements Google Cloud Platform KMS best practices with a focus on data classification, automatic key rotation, envelope encryption patterns, and comprehensive audit logging.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          Casper KMS Architecture                         │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐      │
│  │  User Data       │  │  Financial Data  │  │  API Keys        │      │
│  │  Key Ring        │  │  Key Ring        │  │  Key Ring        │      │
│  │                  │  │                  │  │                  │      │
│  │  • PII Key       │  │  • Payment Key   │  │  • Credential    │      │
│  │                  │  │                  │  │    Key           │      │
│  │  Rotation: 90d   │  │  Rotation: 90d   │  │  Rotation: 90d   │      │
│  └────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘      │
│           │                     │                     │                  │
│           └─────────────────────┼─────────────────────┘                  │
│                                 │                                        │
│                    ┌────────────▼────────────┐                           │
│                    │   Envelope Encryption   │                           │
│                    │                         │                           │
│                    │   DEK Key Ring          │                           │
│                    │   • DEK KEK             │                           │
│                    │   • Wrap/Unwrap Access  │                           │
│                    └─────────────────────────┘                           │
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │                    Audit Logging & Monitoring                    │    │
│  │                                                                 │    │
│  │  • Key Creation Metrics  • Key Rotation Metrics                 │    │
│  │  • Key Destruction Metrics  • Encryption Operation Metrics      │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

## Features

- **Data Classification Key Rings**: Separate key rings for different data classifications
  - `user-data-keyring` for user personal information (GDPR, CCPA compliance)
  - `financial-data-keyring` for payment and financial data (PCI-DSS, SOX compliance)
  - `api-keys-keyring` for API keys and service credentials (SOC2 compliance)
- **Automatic Key Rotation**: Configurable rotation periods (default 90 days)
- **Envelope Encryption**: DEK/KEK pattern for efficient data encryption at scale
- **IAM Access Controls**: Granular IAM bindings for key access (viewer, encrypter, decrypter, admin)
- **Audit Logging**: Comprehensive logging for all KMS operations
- **Security Monitoring**: Log-based metrics for security event detection
- **BYOK Support**: Import jobs for Bring Your Own Key scenarios

## Usage

### Basic Usage

```hcl
module "kms" {
  source      = "./modules/kms"
  project_id  = var.project_id
  environment = var.environment
  
  common_labels = local.common_labels
}
```

### With Custom Key Configuration

```hcl
module "kms" {
  source      = "./modules/kms"
  project_id  = var.project_id
  environment = var.environment
  
  crypto_keys = {
    user-data = {
      user-pii-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "SOFTWARE"
        rotation_period  = "7776000s"  # 90 days
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
      }
      user-session-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "HSM"
        rotation_period  = "2592000s"  # 30 days
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
      }
    }
    financial-data = {
      payment-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "HSM"
        rotation_period  = "7776000s"
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
      }
    }
  }
  
  common_labels = local.common_labels
}
```

### With IAM Bindings

```hcl
module "kms" {
  source      = "./modules/kms"
  project_id  = var.project_id
  environment = var.environment
  
  crypto_key_decrypters = {
    api-gateway-decrypt = {
      keyring = "user-data"
      key     = "user-pii-key"
      member  = "serviceAccount:casper-api-gateway@${var.project_id}.iam.gserviceaccount.com"
    }
  }
  
  crypto_key_encryptors = {
    api-gateway-encrypt = {
      keyring = "user-data"
      key     = "user-pii-key"
      member  = "serviceAccount:casper-api-gateway@${var.project_id}.iam.gserviceaccount.com"
    }
  }
  
  common_labels = local.common_labels
}
```

### With Envelope Encryption

```hcl
module "kms" {
  source      = "./modules/kms"
  project_id  = var.project_id
  environment = var.environment
  
  enable_envelope_encryption = true
  
  dek_authorized_services = [
    "serviceAccount:casper-data-pipeline@${var.project_id}.iam.gserviceaccount.com",
    "serviceAccount:casper-api-gateway@${var.project_id}.iam.gserviceaccount.com",
  ]
  
  common_labels = local.common_labels
}
```

## Key Rings

The module creates the following key rings by default:

| Key Ring | Purpose | Compliance |
|----------|---------|------------|
| `user-data-keyring` | User personal information encryption | GDPR, CCPA |
| `financial-data-keyring` | Payment and financial data encryption | PCI-DSS, SOX |
| `api-keys-keyring` | API keys and service credentials encryption | SOC2 |

## Crypto Keys

The module creates the following crypto keys by default:

| Key Ring | Key | Purpose | Rotation |
|----------|-----|---------|----------|
| user-data | user-pii-key | PII data encryption | 90 days |
| financial-data | payment-key | Payment data encryption | 90 days |
| api-keys | api-credential-key | API credential encryption | 90 days |

## Envelope Encryption

The module supports envelope encryption patterns with:

- **DEK (Data Encryption Key)**: Generated at runtime by the application for encrypting data
- **KEK (Key Encryption Key)**: Managed by Cloud KMS for wrapping/unwrapping DEKs

### Envelope Encryption Flow

```
1. Application requests DEK from KMS
2. KMS generates a random DEK
3. KMS wraps the DEK with the KEK
4. Application uses DEK to encrypt data
5. Application stores encrypted data + wrapped DEK
6. When decrypting, application unwraps DEK with KMS
7. Application uses DEK to decrypt data
```

## Security Best Practices

### Key Management

1. **Automatic Rotation**: Keys are rotated every 90 days by default
2. **Key Destruction Protection**: Prevent accidental key destruction with `prevent_key_destruction`
3. **Destroy Schedule**: Set a grace period (default 1 day) before permanent deletion
4. **HSM Protection**: Use `protection_level = "HSM"` for high-security requirements

### Access Control

1. **Least Privilege**: Grant only the required IAM role (viewer, encrypter, decrypter, admin)
2. **Conditional Access**: Use IAM conditions for time-based or attribute-based restrictions
3. **Service Account Isolation**: Use dedicated service accounts for different key operations

### Audit Logging

1. **Enable All Logging**: Monitor all KMS operations
2. **Log-based Metrics**: Track security events:
   - Key creation
   - Key rotation
   - Key destruction
   - Encryption/decryption operations
3. **Alert Policies**: Set up alerts on security metrics

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| `project_id` | The GCP project ID | `string` | n/a | yes |
| `environment` | Deployment environment | `string` | `"dev"` | no |
| `common_labels` | Common labels for resources | `map(string)` | `{}` | no |
| `kms_location` | KMS key ring location | `string` | `"global"` | no |
| `default_key_rings` | Default key rings to create | `map(object)` | `{}` | no |
| `custom_key_rings` | Custom key rings to create | `map(object)` | `{}` | no |
| `crypto_keys` | Crypto keys to create | `map(map(object))` | (see defaults) | no |
| `enable_auto_rotation` | Enable automatic key rotation | `bool` | `true` | no |
| `default_rotation_period_days` | Default rotation period in days | `number` | `90` | no |
| `prevent_key_destruction` | Prevent key destruction | `bool` | `true` | no |
| `key_destroy_scheduled_duration` | Key destroy grace period | `string` | `"86400s"` | no |
| `key_ring_viewers` | Key ring viewer IAM bindings | `map(object)` | `{}` | no |
| `crypto_key_encryptors` | Crypto key encrypter IAM bindings | `map(object)` | `{}` | no |
| `crypto_key_decrypters` | Crypto key decrypter IAM bindings | `map(object)` | `{}` | no |
| `crypto_key_admins` | Crypto key admin IAM bindings | `map(object)` | `{}` | no |
| `enable_envelope_encryption` | Enable envelope encryption | `bool` | `true` | no |
| `dek_rotation_period` | DEK KEK rotation period | `string` | `"7776000s"` | no |
| `dek_authorized_services` | Services authorized for DEK operations | `list(string)` | `[]` | no |
| `import_jobs` | KMS import jobs for BYOK | `map(object)` | `{}` | no |
| `enable_audit_logging` | Enable audit logging | `bool` | `true` | no |
| `audit_log_sink_destination` | Audit log sink destination | `string` | `""` | no |
| `audit_pubsub_topic` | Pub/Sub topic for KMS audit logs | `string` | `"kms-audit-logs"` | no |
| `name_prefix` | Resource name prefix | `string` | `"casper"` | no |
| `name_suffix` | Resource name suffix | `string` | `""` | no |

## Outputs

| Name | Description | Sensitive |
|------|-------------|:---------:|
| `key_rings` | Map of created KMS key rings | no |
| `key_ring_ids` | Map of key ring IDs | no |
| `crypto_keys` | Map of created crypto keys | no |
| `crypto_key_ids` | Map of crypto key IDs | no |
| `crypto_key_self_links` | Map of crypto key self-links | no |
| `dek_keyring_id` | DEK key ring ID | no |
| `dek_kek_id` | DEK KEK ID | no |
| `dek_kek_self_link` | DEK KEK self-link | no |
| `import_jobs` | Map of import jobs | no |
| `audit_log_sink` | Logging sink name | no |
| `audit_log_sink_writer_identity` | Sink writer identity | no |
| `log_based_metrics` | Map of log-based metrics | no |
| `security_metrics` | Security monitoring metrics | no |
| `key_rotation_enabled` | Whether key rotation is enabled | no |
| `default_rotation_period_days` | Key rotation period in days | no |
| `envelope_encryption_enabled` | Whether envelope encryption is enabled | no |

## Testing

```bash
# Validate Terraform configuration
cd terraform
terraform init
terraform validate
terraform plan

# Check for security issues
terraform plan -out=tfplan
terraform show -json tfplan | jq '.resource_changes[] | select(.change.actions[] == "create") | .type' | grep -E 'google_kms'
```

## License

Internal use only - Casper Project
