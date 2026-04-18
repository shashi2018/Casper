# Casper IAM Module

Comprehensive Identity and Access Management (IAM) module for the Casper AI Personal Assistant project. This module implements Google Cloud Platform IAM best practices with a focus on the principle of least privilege, automated key rotation, and comprehensive audit logging.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Casper IAM Architecture                       │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐     │
│  │  Custom Roles   │  │ Service Accounts│  │  Audit Logging  │     │
│  │                 │  │                 │  │                 │     │
│  │ • Data Processor│  │ • API Gateway   │  │ • IAM Audit     │     │
│  │ • API Gateway   │  │ • Data Pipeline │  │   Config        │     │
│  │ • ML Operator   │  │ • ML Service    │  │ • Log Sinks     │     │
│  │ • Monitoring    │  │ • Monitoring    │  │ • Log-based     │     │
│  │ • CI/CD         │  │ • CI/CD         │  │   Metrics       │     │
│  └────────┬────────┘  └────────┬────────┘  └────────┬────────┘     │
│           │                    │                    │               │
│           └────────────────────┼────────────────────┘               │
│                                │                                    │
│                     ┌──────────▼──────────┐                         │
│                     │   Role Bindings     │                         │
│                     │                     │                         │
│                     │ • Predefined Roles  │                         │
│                     │ • Custom Roles      │                         │
│                     │ • Conditional IAM   │                         │
│                     └─────────────────────┘                         │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

## Features

- **Custom Service Accounts**: Dedicated service accounts for each microservice
- **Principle of Least Privilege**: Granular access controls with minimal required permissions
- **Custom IAM Roles**: Purpose-built roles for specific operations
- **Key Rotation Policies**: Automated key rotation with configurable periods
- **Audit Logging**: Comprehensive logging for all IAM operations
- **Security Monitoring**: Log-based metrics for security event detection
- **Workload Identity**: Support for external identity federation

## Usage

### Basic Usage

```hcl
module "iam" {
  source      = "./modules/iam"
  project_id  = var.project_id
  environment = var.environment
  
  common_labels = local.common_labels
}
```

### With Microservice Accounts

```hcl
module "iam" {
  source      = "./modules/iam"
  project_id  = var.project_id
  environment = var.environment
  
  microservice_accounts = {
    api-gateway = {
      display_name = "API Gateway Service"
      description  = "Service account for API gateway operations"
      roles = [
        "roles/run.invoker",
        "roles/cloudfunctions.invoker",
      ]
      custom_roles = ["api_gateway"]
    }
    data-pipeline = {
      display_name = "Data Pipeline Service"
      description  = "Service account for data processing operations"
      roles = [
        "roles/pubsub.publisher",
        "roles/pubsub.subscriber",
      ]
      custom_roles = ["data_processor"]
    }
    ml-service = {
      display_name = "ML Service"
      description  = "Service account for ML/AI operations"
      roles = [
        "roles/storage.objectViewer",
      ]
      custom_roles = ["ml_operator"]
    }
  }
  
  common_labels = local.common_labels
}
```

### With Audit Logging

```hcl
module "iam" {
  source      = "./modules/iam"
  project_id  = var.project_id
  environment = var.environment
  
  enable_audit_logging       = true
  audit_log_sink_type        = "pubsub"
  audit_log_exclude_services = ["compute.googleapis.com"]
  
  common_labels = local.common_labels
}
```

### With Key Rotation

```hcl
module "iam" {
  source                   = "./modules/iam"
  project_id               = var.project_id
  environment              = var.environment
  
  enable_key_rotation         = true
  key_rotation_period_days    = 90
  max_keys_per_service_account = 2
  
  common_labels = local.common_labels
}
```

## Custom IAM Roles

The module creates the following custom roles by default:

| Role ID | Title | Description |
|---------|-------|-------------|
| `casperDataProcessor` | Casper Data Processor Role | Data processing operations with minimal required permissions |
| `casperApiGateway` | Casper API Gateway Role | API gateway operations |
| `casperMLOperator` | Casper ML Operator Role | ML/AI operations with minimal permissions |
| `casperMonitoringOperator` | Casper Monitoring Operator Role | Monitoring and observability operations |
| `casperCICDOperator` | Casper CI/CD Operator Role | CI/CD pipeline operations |

### Custom Role Permissions

#### Data Processor Role
- Bigtable: `readRows`, `mutateRows`
- Datastore: `get`, `list`, `create`, `update`, `delete`
- Storage: `get`, `list`, `create`, `delete`
- Pub/Sub: `publish`, `consume`

#### API Gateway Role
- Apigee: `get`, `list` for environments, deployments, products, developers
- Service Management: `get`, `list`
- Service Usage: `get`, `list`

#### ML Operator Role
- Vertex AI: `get`, `list`, `predict` for models and endpoints
- Vertex AI: `get`, `list`, `create` for batch prediction jobs
- Storage: `get`, `list`

#### Monitoring Operator Role
- Monitoring: `get`, `list` for dashboards, metric descriptors, time series, alert policies
- Logging: `list` for log entries, logs, metrics

#### CI/CD Operator Role
- Cloud Build: `create`, `get`, `list`, `update` for builds
- Artifact Registry: `get`, `list` for repositories, images, versions
- Storage: `get`, `list`, `create`

## Service Accounts

### Default Microservice Accounts

| Account | Description | Typical Roles |
|---------|-------------|---------------|
| `casper-{env}-api-gateway` | API Gateway Service | Cloud Run Invoker, API Gateway |
| `casper-{env}-data-pipeline` | Data Pipeline Service | Pub/Sub Publisher/Subscriber, Data Processor |
| `casper-{env}-ml-service` | ML Service | Storage Viewer, ML Operator |
| `casper-{env}-monitoring` | Monitoring Service | Monitoring Viewer, Log Writer |
| `casper-{env}-cicd` | CI/CD Service | Cloud Build, Artifact Registry |

## Security Best Practices

### Principle of Least Privilege

1. **Granular Roles**: Each service account has only the permissions required for its specific function
2. **Custom Roles**: Use custom roles instead of predefined roles when possible to minimize permissions
3. **Conditional Bindings**: Use IAM conditions to add time-based or attribute-based restrictions
4. **Regular Audits**: Review IAM policies regularly using the audit logs

### Key Management

1. **Prefer Workload Identity**: Use workload identity federation instead of service account keys when possible
2. **Key Rotation**: Rotate keys every 90 days (configurable)
3. **Key Limits**: Maximum 2 keys per service account
4. **Key Types**: Only allow X.509 PEM key types

### Audit Logging

1. **Enable All Log Types**: ADMIN_READ, DATA_READ, and DATA_WRITE
2. **Log-based Metrics**: Monitor for security events:
   - Service account key creation
   - IAM policy changes
   - Service account impersonation
3. **Alert Policies**: Set up alerts on security metrics

### Organization Policies

1. **Disable Key Creation**: Consider disabling service account key creation entirely
2. **Restrict Key Types**: Only allow specific key types
3. **External Identities**: Use workload identity federation for external access

## Log-Based Metrics

The module creates the following log-based metrics for security monitoring:

| Metric | Filter | Purpose |
|--------|--------|---------|
| `sa_key_creation` | `protoPayload.methodName="google.iam.admin.v1.CreateServiceAccountKey"` | Track service account key creation |
| `iam_policy_changes` | `protoPayload.methodName="SetIamPolicy"` | Track IAM policy modifications |
| `sa_impersonation` | `protoPayload.methodName="GenerateAccessToken"` | Track service account impersonation |

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| `project_id` | The GCP project ID | `string` | n/a | yes |
| `environment` | Deployment environment | `string` | `"dev"` | no |
| `common_labels` | Common labels for resources | `map(string)` | `{}` | no |
| `service_accounts` | Legacy service accounts to create | `map(object)` | `{}` | no |
| `microservice_accounts` | Microservice-specific service accounts | `map(object)` | `{}` | no |
| `custom_roles` | Custom IAM roles to create | `map(object)` | `{}` | no |
| `role_bindings` | Additional IAM role bindings | `map(object)` | `{}` | no |
| `enable_key_rotation` | Enable key rotation | `bool` | `true` | no |
| `key_rotation_period_days` | Key rotation period in days | `number` | `90` | no |
| `max_keys_per_service_account` | Maximum keys per SA | `number` | `2` | no |
| `create_service_account_keys` | Create SA keys | `bool` | `false` | no |
| `enable_audit_logging` | Enable audit logging | `bool` | `true` | no |
| `audit_log_sink_destination` | Audit log sink destination | `string` | `""` | no |
| `audit_log_sink_type` | Type of sink destination | `string` | `"pubsub"` | no |
| `audit_log_include_permissions` | Additional permissions to log | `list(string)` | `[]` | no |
| `audit_log_exclude_services` | Services to exclude from logging | `list(string)` | `[]` | no |
| `workload_identity_pools` | Workload identity pools | `map(object)` | `{}` | no |
| `workload_identity_providers` | Workload identity providers | `map(object)` | `{}` | no |
| `name_prefix` | Resource name prefix | `string` | `"casper"` | no |
| `name_suffix` | Resource name suffix | `string` | `""` | no |

## Outputs

| Name | Description | Sensitive |
|------|-------------|:---------:|
| `service_accounts` | Map of created service accounts | no |
| `service_account_emails` | List of service account emails | no |
| `custom_roles` | Map of created custom roles | no |
| `service_account_keys` | Map of created service account keys | yes |
| `key_rotation_enabled` | Whether key rotation is enabled | no |
| `key_rotation_period_days` | Key rotation period in days | no |
| `audit_log_topic` | Pub/Sub topic for audit logs | no |
| `audit_log_sink` | Logging sink name | no |
| `audit_log_sink_writer_identity` | Sink writer identity | no |
| `log_based_metrics` | Map of log-based metrics | no |
| `workload_identity_pools` | Map of workload identity pools | no |
| `workload_identity_providers` | Map of workload identity providers | no |
| `security_metrics` | Security monitoring metrics | no |

## Testing

```bash
# Validate Terraform configuration
terraform init
terraform validate
terraform plan

# Check for security issues
terraform plan -out=tfplan
terraform show -json tfplan | jq '.resource_changes[] | select(.change.actions[] == "create") | .type' | grep -E 'google_service_account|google_project_iam'
```

## Migration from Legacy IAM

To migrate from the legacy inline IAM configuration to this module:

1. Update `terraform/iam.tf` to use the module (see root module example)
2. Move service account definitions to `microservice_accounts` variable
3. Run `terraform plan` to verify no changes
4. If state migration is needed, use `terraform state mv` commands

## License

Internal use only - Casper Project
