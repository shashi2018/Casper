# Casper IAM Security Best Practices & Documentation

## Table of Contents

1. [Overview](#overview)
2. [Security Principles](#security-principles)
3. [Service Account Security](#service-account-security)
4. [IAM Role Design](#iam-role-design)
5. [Key Management & Rotation](#key-management--rotation)
6. [Audit Logging & Monitoring](#audit-logging--monitoring)
7. [Workload Identity Federation](#workload-identity-federation)
8. [Organization Policies](#organization-policies)
9. [Incident Response](#incident-response)
10. [Compliance & Governance](#compliance--governance)

---

## Overview

This document outlines the security best practices and IAM policies implemented for the Casper AI Personal Assistant project on Google Cloud Platform (GCP). The IAM architecture follows the principle of least privilege, implements automated key rotation, and provides comprehensive audit logging for all IAM operations.

### Architecture Summary

- **5 Custom IAM Roles** with minimal required permissions
- **8+ Service Accounts** for microservices and operations
- **3 Log-based Metrics** for security monitoring
- **Automated Key Rotation** with configurable periods
- **Audit Logging** for all IAM operations

---

## Security Principles

### 1. Principle of Least Privilege

Every service account and user is granted only the minimum permissions required to perform their specific tasks:

- **Custom Roles**: Instead of using broad predefined roles like `roles/editor`, we create custom roles with specific permissions
- **Granular Bindings**: Each service account is bound only to the roles it needs
- **No Wildcard Permissions**: Avoid using `*` in permissions

### 2. Separation of Duties

Different service accounts are used for different purposes:

| Service Account | Purpose | Access Level |
|-----------------|---------|--------------|
| `casper-{env}-api-gateway` | API Gateway operations | Cloud Run, Cloud Functions |
| `casper-{env}-data-pipeline` | Data processing | Bigtable, Datastore, Pub/Sub |
| `casper-{env}-ml-service` | ML/AI operations | Vertex AI, Storage |
| `casper-{env}-monitoring` | Monitoring | Cloud Monitoring, Logging |
| `casper-{env}-cicd` | CI/CD operations | Cloud Build, Artifact Registry |

### 3. Defense in Depth

Multiple layers of security controls:

- **IAM Policies**: Control who can do what
- **Organization Policies**: Enforce security constraints
- **Audit Logging**: Track all operations
- **Key Rotation**: Limit key exposure time

---

## Service Account Security

### Service Account Naming Convention

All service accounts follow the naming pattern:
```
casper-{environment}-{service-name}@{project-id}.iam.gserviceaccount.com
```

Example: `casper-dev-api-gateway@casper-ai-assistant.iam.gserviceaccount.com`

### Service Account Labels

Each service account is labeled for tracking and management:
```hcl
labels = {
  project      = "casper"
  environment  = "dev"
  managed-by   = "terraform"
  service-type = "microservice"
  service-name = "api-gateway"
}
```

### Service Account Best Practices

1. **Never use the default compute service account** - Each microservice has its own dedicated service account
2. **Disable unused service accounts** - Set `disabled = true` instead of deleting
3. **Limit service account impersonation** - Only grant `roles/iam.serviceAccountTokenCreator` when necessary
4. **Use workload identity** - Prefer workload identity over service account keys

---

## IAM Role Design

### Custom Roles

#### 1. Data Processor Role (`casperDataProcessor`)

**Purpose**: Data processing operations

**Permissions**:
```
bigtable.tables.readRows
bigtable.tables.mutateRows
datastore.entities.get
datastore.entities.list
datastore.entities.create
datastore.entities.update
datastore.entities.delete
storage.objects.get
storage.objects.list
storage.objects.create
storage.objects.delete
pubsub.topics.publish
pubsub.subscriptions.consume
```

**Why not `roles/bigtable.admin`?**: The admin role includes table creation/deletion which is not needed for data processing.

#### 2. API Gateway Role (`casperApiGateway`)

**Purpose**: API gateway management

**Permissions**:
```
apigee.environments.get
apigee.environments.list
apigee.deployments.get
apigee.deployments.list
apigee.apiproducts.get
apigee.apiproducts.list
apigee.developers.get
apigee.developers.list
servicemanagement.services.get
servicemanagement.services.list
serviceusage.services.get
serviceusage.services.list
```

**Why not `roles/apigee.admin`?**: The admin role includes create/delete operations which are not needed for runtime operations.

#### 3. ML Operator Role (`casperMLOperator`)

**Purpose**: ML/AI model operations

**Permissions**:
```
aiplatform.models.get
aiplatform.models.list
aiplatform.models.predict
aiplatform.endpoints.get
aiplatform.endpoints.list
aiplatform.endpoints.predict
aiplatform.batchPredictionJobs.get
aiplatform.batchPredictionJobs.list
aiplatform.batchPredictionJobs.create
storage.objects.get
storage.objects.list
```

**Why not `roles/aiplatform.admin`?**: The admin role includes model training and deployment which may not be needed for inference-only services.

#### 4. Monitoring Operator Role (`casperMonitoringOperator`)

**Purpose**: Monitoring and observability

**Permissions**:
```
monitoring.dashboards.get
monitoring.dashboards.list
monitoring.metricDescriptors.get
monitoring.metricDescriptors.list
monitoring.timeSeries.list
monitoring.alertPolicies.get
monitoring.alertPolicies.list
logging.logEntries.list
logging.logs.list
logging.logMetrics.get
logging.logMetrics.list
```

**Why not `roles/monitoring.admin`?**: The admin role includes creating/deleting alert policies and dashboards which is not needed for viewing.

#### 5. CI/CD Operator Role (`casperCICDOperator`)

**Purpose**: CI/CD pipeline operations

**Permissions**:
```
cloudbuild.builds.create
cloudbuild.builds.get
cloudbuild.builds.list
cloudbuild.builds.update
artifactregistry.repositories.get
artifactregistry.repositories.list
artifactregistry.dockerimages.get
artifactregistry.dockerimages.list
artifactregistry.versions.get
artifactregistry.versions.list
storage.objects.get
storage.objects.list
storage.objects.create
```

**Why not `roles/cloudbuild.builds.editor`?**: The editor role includes delete operations which are not needed for build operations.

---

## Key Management & Rotation

### Key Rotation Policy

- **Rotation Period**: 90 days (configurable)
- **Maximum Keys per Service Account**: 2
- **Key Type**: X.509 PEM only

### Key Rotation Process

1. **Automated Detection**: Log-based metrics track key creation events
2. **Alert Policies**: Alerts are triggered when keys approach expiration
3. **Rotation Workflow**:
   ```
   1. Create new key
   2. Update application configuration
   3. Verify new key works
   4. Delete old key
   ```

### Key Security Guidelines

1. **Never store keys in code repositories**
2. **Use Secret Manager or similar for key storage**
3. **Rotate keys before they expire (not after)**
4. **Monitor for unauthorized key creation**
5. **Consider disabling key creation entirely and using workload identity**

### Organization Policies for Keys

```hcl
# Disable service account key creation
resource "google_project_organization_policy" "service_account_key_restriction" {
  project    = var.project_id
  constraint = "iam.disableServiceAccountKeyCreation"
  boolean_policy {
    enforced = true  # Set to true to disable key creation
  }
}

# Restrict allowed key types
resource "google_project_organization_policy" "allowed_key_types" {
  project    = var.project_id
  constraint = "iam.allowedServiceAccountKeyTypes"
  list_policy {
    allow {
      values = ["KEY_TYPE_UNSPECIFIED", "USER_MANAGED"]
    }
  }
}
```

---

## Audit Logging & Monitoring

### Audit Log Configuration

All IAM operations are logged with three log types:

| Log Type | Description |
|----------|-------------|
| `ADMIN_READ` | Read operations on IAM resources |
| `DATA_READ` | Read operations on service account data |
| `DATA_WRITE` | Write operations on service account data |

### Log Sinks

Audit logs are exported to:
- **Pub/Sub Topic**: `casper-{env}-audit-logs`
- **Retention**: 7 days (configurable)
- **Filter**: IAM-related operations

### Log-Based Metrics

#### 1. Service Account Key Creation (`sa_key_creation`)

**Filter**:
```
protoPayload.methodName="google.iam.admin.v1.CreateServiceAccountKey" 
resource.type="service_account"
```

**Purpose**: Track when service account keys are created

**Alert Threshold**: Any creation outside of approved maintenance windows

#### 2. IAM Policy Changes (`iam_policy_changes`)

**Filter**:
```
protoPayload.methodName="SetIamPolicy" 
protoPayload.@type="type.googleapis.com/google.cloud.audit.AuditLog"
```

**Purpose**: Track when IAM policies are modified

**Alert Threshold**: Any change to production IAM policies

#### 3. Service Account Impersonation (`sa_impersonation`)

**Filter**:
```
protoPayload.methodName="GenerateAccessToken" 
protoPayload.authenticationInfo.principalEmail!=""
```

**Purpose**: Track when service accounts are impersonated

**Alert Threshold**: Impersonation from unexpected principals

### Recommended Alert Policies

```hcl
# Alert on service account key creation
resource "google_monitoring_alert_policy" "sa_key_creation_alert" {
  display_name = "Service Account Key Created"
  combiner     = "OR"
  
  conditions {
    display_name = "SA Key Created"
    condition_threshold {
      filter     = "metric.type=\"logging.googleapis.com/user/casper/dev/iam/sa_key_creation\""
      comparison = "COMPARISON_GT"
      threshold_value = 0
      duration   = "60s"
    }
  }
}
```

---

## Workload Identity Federation

### Overview

Workload Identity Federation allows external identities (GitHub Actions, AWS, Azure, OIDC providers) to access GCP resources without creating service account keys.

### Configuration Example

```hcl
variable "workload_identity_pools" {
  default = {
    github-actions = {
      display_name = "GitHub Actions Pool"
      description  = "Workload identity pool for GitHub Actions"
    }
  }
}

variable "workload_identity_providers" {
  default = {
    github = {
      pool_id     = "github-actions"
      provider_id = "github-provider"
      issuer_uri  = "https://token.actions.githubusercontent.com"
      attribute_mapping = {
        "google.subject"       = "assertion.sub"
        "attribute.actor"      = "assertion.actor"
        "attribute.repository" = "assertion.repository"
      }
      attribute_condition = "assertion.repository == 'your-org/casper'"
    }
  }
}
```

### Benefits

1. **No keys to rotate** - Authentication is via short-lived tokens
2. **Fine-grained access** - Conditions can restrict access by repository, branch, etc.
3. **Audit trail** - All access is logged with the external identity

---

## Organization Policies

### Recommended Policies

| Constraint | Recommended Value | Purpose |
|------------|-------------------|---------|
| `iam.disableServiceAccountKeyCreation` | `true` | Prevent key creation |
| `iam.allowedServiceAccountKeyTypes` | `["KEY_TYPE_UNSPECIFIED"]` | Restrict key types |
| `iam.disableServiceAccountKeyUpload` | `true` | Prevent key upload |
| `compute.requireOsLogin` | `true` | Require OS Login |
| `compute.vmExternalIpAccess` | `[]` | Deny external IPs |

### Implementation

```hcl
# Example: Require OS Login
resource "google_project_organization_policy" "os_login" {
  project    = var.project_id
  constraint = "compute.requireOsLogin"
  boolean_policy {
    enforced = true
  }
}
```

---

## Incident Response

### Key Compromise Response

1. **Immediately disable the compromised service account**:
   ```bash
   gcloud iam service-accounts disable SA_EMAIL --project=PROJECT_ID
   ```

2. **Delete all keys for the compromised account**:
   ```bash
   gcloud iam service-accounts keys list --iam-account=SA_EMAIL
   gcloud iam service-accounts keys delete KEY_ID --iam-account=SA_EMAIL
   ```

3. **Review audit logs for unauthorized access**:
   ```bash
   gcloud logging read 'protoPayload.methodName="GenerateAccessToken"' --project=PROJECT_ID
   ```

4. **Create new service account with same permissions**:
   ```bash
   gcloud iam service-accounts create NEW_SA --project=PROJECT_ID
   ```

5. **Update application configuration**

### IAM Policy Change Response

1. **Review the change in audit logs**:
   ```bash
   gcloud logging read 'protoPayload.methodName="SetIamPolicy"' --project=PROJECT_ID
   ```

2. **Revert unauthorized changes**:
   ```bash
   terraform apply -target=module.iam
   ```

3. **Investigate the source of the change**

---

## Compliance & Governance

### Access Review Schedule

| Review Type | Frequency | Scope |
|-------------|-----------|-------|
| Service Account Permissions | Quarterly | All service accounts |
| Custom Role Permissions | Quarterly | All custom roles |
| Key Inventory | Monthly | All service account keys |
| Audit Log Review | Weekly | Security events |

### Documentation Requirements

1. **Service Account Registry**: Maintain a list of all service accounts with their purpose
2. **Role Documentation**: Document the business justification for each custom role
3. **Key Inventory**: Track all service account keys and their rotation dates
4. **Access Requests**: Document all IAM access requests and approvals

### Terraform State Security

1. **Remote State**: Store state in a secure GCS bucket with versioning
2. **State Encryption**: Enable customer-managed encryption keys for state bucket
3. **Access Control**: Restrict state bucket access to CI/CD service account only
4. **State Locking**: Use GCS locking to prevent concurrent modifications

```hcl
terraform {
  backend "gcs" {
    bucket = "casper-terraform-state"
    prefix = "terraform/state"
  }
}
```

---

## Appendix: Permission Reference

### Read-Only vs Read-Write Permissions

| Operation | Read-Only | Read-Write |
|-----------|-----------|------------|
| Bigtable | `readRows` | `readRows`, `mutateRows` |
| Datastore | `get`, `list` | `get`, `list`, `create`, `update`, `delete` |
| Storage | `get`, `list` | `get`, `list`, `create`, `delete` |
| Pub/Sub | N/A | `publish`, `consume` |

### Predefined vs Custom Roles

| Aspect | Predefined | Custom |
|--------|------------|--------|
| Maintenance | Google | You |
| Granularity | Broad | Specific |
| Updates | Automatic | Manual |
| Best For | General use | Specific needs |

---

*Document Version: 1.0*
*Last Updated: 2026-04-05*
*Owner: Casper Security Team*
