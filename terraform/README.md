# Casper AI Personal Assistant - GCP Project Setup Guide

## Overview

This document provides instructions for setting up the Google Cloud Platform (GCP) project for the Casper AI Personal Assistant application. The setup uses Terraform for Infrastructure as Code (IaC) to ensure reproducibility and version control.

## Prerequisites

1. **Google Cloud Platform Account**: Access to a GCP account with billing permissions
2. **Terraform**: Version 1.5.0 or higher installed locally
3. **Google Cloud SDK**: Installed and authenticated
4. **Billing Account**: A valid GCP billing account ID

## Project Structure

```
terraform/
├── providers.tf           # Provider and backend configuration
├── variables.tf           # Input variables
├── main.tf               # Main resources (project, APIs, monitoring, billing)
├── iam.tf                # IAM roles and service accounts
├── outputs.tf            # Output values
├── terraform.tfvars.example  # Example variables file
└── .gitignore            # Git ignore rules
```

## Setup Instructions

### Step 1: Authenticate with GCP

```bash
# Login to Google Cloud
gcloud auth login

# Set the project (after creation)
gcloud config set project casper-ai-assistant

# Enable required services for Terraform
gcloud services enable cloudresourcemanager.googleapis.com
gcloud services enable cloudbilling.googleapis.com
gcloud services enable iam.googleapis.com
```

### Step 2: Configure Terraform Variables

1. Copy the example variables file:
   ```bash
   cp terraform.tfvars.example terraform.tfvars
   ```

2. Edit `terraform.tfvars` with your values:
   ```hcl
   project_id      = "casper-ai-assistant"
   project_name    = "Casper AI Personal Assistant"
   organization_id = "YOUR_ORGANIZATION_ID"
   billing_account = "YOUR_BILLING_ACCOUNT_ID"
   alert_email     = "your-email@example.com"
   billing_alert_amount = 100.0
   ```

### Step 3: Initialize Terraform

```bash
cd terraform/
terraform init
```

### Step 4: Review the Plan

```bash
terraform plan
```

Review the output to ensure the correct resources will be created.

### Step 5: Apply the Configuration

```bash
terraform apply
```

Confirm the action when prompted.

### Step 6: Verify Setup

After successful application, you should see outputs including:
- `project_id`: The GCP project ID
- `project_number`: The GCP project number
- `enabled_apis`: List of enabled APIs
- `billing_budget_id`: The billing budget ID
- `monitoring_dashboard_url`: URL to the monitoring dashboard
- `service_accounts`: Created service accounts

## Resources Created

### Core Infrastructure
| Resource | Description |
|----------|-------------|
| `google_project` | Main GCP project with labels |
| `google_project_service` | 29 APIs enabled |

### APIs Enabled
| Category | APIs |
|----------|------|
| **Compute** | compute.googleapis.com, container.googleapis.com, run.googleapis.com, cloudfunctions.googleapis.com |
| **CI/CD** | cloudbuild.googleapis.com, artifactregistry.googleapis.com |
| **Data** | sqladmin.googleapis.com, firestore.googleapis.com, bigtable.googleapis.com, storage-api.googleapis.com |
| **Messaging** | pubsub.googleapis.com, workflows.googleapis.com, cloudscheduler.googleapis.com |
| **Security** | cloudkms.googleapis.com, secretmanager.googleapis.com, iam.googleapis.com |
| **Monitoring** | monitoring.googleapis.com, logging.googleapis.com |
| **AI/ML** | aiplatform.googleapis.com, automl.googleapis.com |
| **Networking** | apigee.googleapis.com, servicenetworking.googleapis.com, vpcaccess.googleapis.com, dns.googleapis.com, certificatemanager.googleapis.com |
| **Other** | cloudresourcemanager.googleapis.com, redis.googleapis.com, billingbudgets.googleapis.com |

### Billing & Monitoring
| Resource | Description |
|----------|-------------|
| `google_billing_budget` | Monthly budget with threshold alerts (50%, 75%, 90%, 100%) |
| `google_pubsub_topic` | Pub/Sub topic for billing alert notifications |
| `google_monitoring_notification_channel` | Email notification channel |
| `google_monitoring_alert_policy` | High error rate alert |
| `google_monitoring_alert_policy` | High API latency alert |
| `google_monitoring_dashboard` | Custom monitoring dashboard |

### IAM & Service Accounts
| Service Account | Purpose | Key Roles |
|-----------------|---------|-----------|
| `casper-app` | Main application | Cloud SQL Client, Datastore User, Bigtable User, Storage Admin, Pub/Sub, AI Platform |
| `casper-ci` | CI/CD Pipeline | Cloud Build, Artifact Registry, Container Developer, IAM Service Account User |
| `casper-monitoring` | Monitoring | Monitoring Viewer, Log Writer, Metric Writer |

## Post-Setup Tasks

### 1. Configure Remote State Storage (Recommended)

Create a GCS bucket for Terraform state:

```bash
gsutil mb -p casper-ai-assistant gs://casper-terraform-state
gsutil versioning set on gs://casper-terraform-state
```

Then update `providers.tf` to use the remote backend:

```hcl
backend "gcs" {
  bucket = "casper-terraform-state"
  prefix = "terraform/state"
}
```

### 2. Set Up Additional Alert Recipients

Add more notification channels in `main.tf` or via the GCP Console:
- Slack webhooks
- PagerDuty integration
- SMS alerts

### 3. Configure VPC and Networking

The next phase will set up:
- VPC network with subnets
- Cloud NAT
- Firewall rules
- Cloud DNS

### 4. Enable Organization Policies

For production environments, consider adding:
- Restricting resource creation to specific regions
- Enforcing uniform bucket-level access
- Requiring OS Login for compute instances

## Troubleshooting

### Common Issues

1. **Billing Account Not Found**
   - Verify the billing account ID format: `XXXXXX-XXXXXX-XXXXXX`
   - Ensure you have billing admin permissions

2. **API Enablement Fails**
   - Some APIs require additional setup (e.g., Apigee)
   - Check for organization-level restrictions

3. **Permission Denied**
   - Ensure you have `roles/owner` or equivalent permissions
   - Verify the organization ID is correct

### Useful Commands

```bash
# Check current project
gcloud config get-value project

# List enabled APIs
gcloud services list --enabled

# View billing budget
gcloud alpha billing budgets list --billing-account=YOUR_BILLING_ACCOUNT

# View monitoring alerts
gcloud alpha monitoring policies list
```

## Next Steps

After completing this setup, proceed with:
1. **Task 1.2**: VPC and Network Configuration
2. **Task 1.3**: Security Foundation (KMS, Secret Manager)
3. **Task 1.4**: Basic Telegram Bot Deployment

## Support

For issues or questions, refer to:
- [Casper Architecture Blueprint](../plans/casper-architecture-blueprint.md)
- [Implementation Roadmap](../plans/implementation-roadmap.md)
- [GCP Documentation](https://cloud.google.com/docs)