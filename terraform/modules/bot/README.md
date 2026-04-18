# Casper Telegram Bot - Cloud Run Terraform Module

This module deploys the Casper Telegram Bot as a Cloud Run service on Google Cloud Platform.

## Usage

```hcl
module "bot" {
  source = "./modules/bot"

  project_id            = var.project_id
  region                = var.region
  service_account_email = google_service_account.bot.email
  container_image       = "gcr.io/${var.project_id}/casper-bot:latest"
  webhook_url           = "https://casper-bot-abc123.a.run.app"
  
  # Secret Manager references
  bot_token_secret_name     = "casper-telegram-bot-token"
  webhook_secret_name       = "casper-webhook-secret"
  admin_user_ids_secret_name = "casper-admin-user-ids"
}
```

## Requirements

| Name | Version |
|------|---------|
| terraform | >= 1.0 |
| google | >= 4.0 |

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| project_id | GCP project ID | `string` | n/a | yes |
| region | GCP region for Cloud Run | `string` | `"us-central1"` | no |
| service_account_email | Service account email for Cloud Run | `string` | n/a | yes |
| container_image | Container image URL for the bot service | `string` | n/a | yes |
| webhook_url | Public URL for the Telegram webhook | `string` | n/a | yes |
| bot_token_secret_name | Secret Manager secret name for Telegram bot token | `string` | n/a | yes |
| webhook_secret_name | Secret Manager secret name for webhook secret token | `string` | n/a | yes |
| admin_user_ids_secret_name | Secret Manager secret name for admin user IDs | `string` | n/a | yes |
| cpu_limit | CPU limit for Cloud Run container | `string` | `"1000m"` | no |
| memory_limit | Memory limit for Cloud Run container | `string` | `"512Mi"` | no |
| min_instances | Minimum number of Cloud Run instances | `number` | `0` | no |
| max_instances | Maximum number of Cloud Run instances | `number` | `10` | no |

## Outputs

| Name | Description |
|------|-------------|
| service_id | The Cloud Run service ID |
| service_name | The Cloud Run service name |
| service_uri | The Cloud Run service URI |
| service_url | The Cloud Run service URL |
| webhook_url | The full webhook URL for Telegram |
| service_account_email | The service account email used by the bot service |

## Security

- Bot token is stored in Secret Manager and accessed at runtime
- Webhook secret token validation is enabled
- Service account follows least privilege principle
- VPC connector support for private network access

## Deployment

1. Build and push container image to Container Registry
2. Create secrets in Secret Manager (bot token, webhook secret, admin IDs)
3. Run `terraform apply` to deploy the Cloud Run service
4. Set the Telegram webhook URL to the Cloud Run service URL