# Casper Telegram Bot - Cloud Run Terraform Outputs

# -----------------------------------------------------------------------
# Cloud Run Service Outputs
# -----------------------------------------------------------------------

output "service_id" {
  description = "The Cloud Run service ID"
  value       = google_cloud_run_v2_service.bot_service.id
}

output "service_name" {
  description = "The Cloud Run service name"
  value       = google_cloud_run_v2_service.bot_service.name
}

output "service_uri" {
  description = "The Cloud Run service URI"
  value       = google_cloud_run_v2_service.bot_service.uri
}

output "service_url" {
  description = "The Cloud Run service URL"
  value       = google_cloud_run_v2_service.bot_service.uri
}

output "service_location" {
  description = "The Cloud Run service location"
  value       = google_cloud_run_v2_service.bot_service.location
}

# -----------------------------------------------------------------------
# Webhook URL
# -----------------------------------------------------------------------

output "webhook_url" {
  description = "The full webhook URL for Telegram"
  value       = "${var.webhook_url}${var.webhook_path}"
}

# -----------------------------------------------------------------------
# IAM Outputs
# -----------------------------------------------------------------------

output "service_account_email" {
  description = "The service account email used by the bot service"
  value       = var.service_account_email
}