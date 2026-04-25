# Casper AI Personal Assistant - GCP Project Setup
# Outputs Configuration

output "project_id" {
  description = "The GCP project ID"
  value       = google_project.casper_project.project_id
}

output "project_number" {
  description = "The GCP project number"
  value       = google_project.casper_project.number
}

output "project_name" {
  description = "The GCP project name"
  value       = google_project.casper_project.name
}

output "enabled_apis" {
  description = "List of enabled APIs"
  value       = [for api in google_project_service.casper_apis : api.service]
}

output "billing_budget_id" {
  description = "The billing budget ID"
  value       = google_billing_budget.casper_budget.name
}

output "monitoring_dashboard_url" {
  description = "URL to the Cloud Monitoring dashboard"
  value       = "https://console.cloud.google.com/monitoring/dashboards/resource/global/${google_project.casper_project.project_id}?project=${google_project.casper_project.project_id}"
}

output "pubsub_topic" {
  description = "Pub/Sub topic for billing alerts"
  value       = google_pubsub_topic.billing_alerts.id
}

output "notification_channel" {
  description = "Monitoring notification channel name"
  value       = length(google_monitoring_notification_channel.email_alert) > 0 ? google_monitoring_notification_channel.email_alert[0].name : "Not configured"
}

# -----------------------------------------------------------------------
# IAM Outputs (from module)
# -----------------------------------------------------------------------

output "service_accounts" {
  description = "Map of created service accounts with their emails and unique IDs"
  value       = module.iam.service_accounts
}

output "service_account_emails" {
  description = "List of all service account emails"
  value       = module.iam.service_account_emails
}

output "custom_iam_roles" {
  description = "Map of created custom IAM roles"
  value       = module.iam.custom_roles
}

output "audit_log_topic" {
  description = "The Pub/Sub topic for audit log exports"
  value       = module.iam.audit_log_topic
}

output "security_metrics" {
  description = "Security-related log-based metrics for monitoring"
  value       = module.iam.security_metrics
}

output "key_rotation_enabled" {
  description = "Whether service account key rotation is enabled"
  value       = module.iam.key_rotation_enabled
}

# -----------------------------------------------------------------------
# KMS Outputs (from module)
# -----------------------------------------------------------------------

output "kms_key_rings" {
  description = "Map of created KMS key rings"
  value       = module.kms.key_rings
}

output "key_ring_ids" {
  description = "Map of KMS key ring IDs"
  value       = module.kms.key_ring_ids
}

output "kms_crypto_keys" {
  description = "Map of created KMS crypto keys"
  value       = module.kms.crypto_keys
}

output "kms_crypto_key_ids" {
  description = "Map of KMS crypto key IDs"
  value       = module.kms.crypto_key_ids
}

output "kms_dek_kek_id" {
  description = "The ID of the DEK Key Encryption Key"
  value       = module.kms.dek_kek_id
}

output "kms_key_rotation_enabled" {
  description = "Whether KMS key rotation is enabled"
  value       = module.kms.key_rotation_enabled
}

output "kms_envelope_encryption_enabled" {
  description = "Whether envelope encryption is enabled"
  value       = module.kms.envelope_encryption_enabled
}

output "kms_security_metrics" {
  description = "KMS security-related log-based metrics"
  value       = module.kms.security_metrics
}

# -----------------------------------------------------------------------
# Secret Manager Outputs (from module)
# -----------------------------------------------------------------------

output "secrets" {
  description = "Map of created secrets"
  value       = module.secrets.secrets
}

output "secret_ids" {
  description = "Map of secret IDs"
  value       = module.secrets.secret_ids
}

output "secret_rotation_enabled" {
  description = "Whether secret rotation is enabled"
  value       = module.secrets.rotation_enabled
}

output "secret_security_metrics" {
  description = "Secret Manager security-related log-based metrics"
  value       = module.secrets.security_metrics
}

# -----------------------------------------------------------------------
# Bigtable Outputs (from module)
# -----------------------------------------------------------------------

# Bigtable outputs - REMOVED
# Bigtable has been removed to reduce costs ($468/month savings)
# All time-series data is now stored in Firestore