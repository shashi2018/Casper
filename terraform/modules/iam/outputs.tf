# Casper IAM Module - Outputs
# Output values for the IAM module

# -----------------------------------------------------------------------
# Service Account Outputs
# -----------------------------------------------------------------------

output "service_accounts" {
  description = "Map of created service accounts with their emails and unique IDs"
  value = {
    for key, sa in google_service_account.microservice : key => {
      email      = sa.email
      unique_id  = sa.unique_id
      name       = sa.name
      disabled   = sa.disabled
    }
  }
  sensitive = false
}

output "service_account_emails" {
  description = "List of all service account emails"
  value       = [for sa in google_service_account.microservice : sa.email]
}

# -----------------------------------------------------------------------
# Custom Role Outputs
# -----------------------------------------------------------------------

output "custom_roles" {
  description = "Map of created custom IAM roles"
  value = {
    data_processor       = google_project_iam_custom_role.data_processor.name
    api_gateway          = google_project_iam_custom_role.api_gateway.name
    ml_operator          = google_project_iam_custom_role.ml_operator.name
    monitoring_operator  = google_project_iam_custom_role.monitoring_operator.name
    cicd_operator        = google_project_iam_custom_role.cicd_operator.name
  }
}

# -----------------------------------------------------------------------
# Key Rotation Outputs
# -----------------------------------------------------------------------

output "service_account_keys" {
  description = "Map of created service account keys (sensitive)"
  value = {
    for key, key_resource in google_service_account_key.microservice_keys : key => {
      name                = key_resource.name
      valid_before        = key_resource.valid_before
      private_key_type    = key_resource.private_key_type
      public_key_type     = key_resource.public_key_type
    }
  }
  sensitive = true
}

output "key_rotation_enabled" {
  description = "Whether key rotation is enabled"
  value       = var.enable_key_rotation
}

output "key_rotation_period_days" {
  description = "The key rotation period in days"
  value       = var.key_rotation_period_days
}

# -----------------------------------------------------------------------
# Audit Logging Outputs
# -----------------------------------------------------------------------

output "audit_log_topic" {
  description = "The Pub/Sub topic for audit log exports"
  value       = var.enable_audit_logging && var.audit_log_sink_destination == "" ? google_pubsub_topic.audit_logs[0].id : null
}

output "audit_log_sink" {
  description = "The logging sink for IAM audit logs"
  value       = var.enable_audit_logging ? google_logging_project_sink.iam_audit_sink[0].name : null
}

output "audit_log_sink_writer_identity" {
  description = "The writer identity for the audit log sink"
  value       = var.enable_audit_logging ? google_logging_project_sink.iam_audit_sink[0].writer_identity : null
}

output "log_based_metrics" {
  description = "Map of created log-based metrics for security monitoring"
  value = var.enable_audit_logging ? {
    sa_key_creation   = google_logging_metric.sa_key_creation[0].name
    iam_policy_changes = google_logging_metric.iam_policy_changes[0].name
    sa_impersonation  = google_logging_metric.sa_impersonation[0].name
  } : {}
}

# -----------------------------------------------------------------------
# Workload Identity Outputs
# -----------------------------------------------------------------------

output "workload_identity_pools" {
  description = "Map of created workload identity pools"
  value = {
    for key, pool in google_iam_workload_identity_pool.pools : key => {
      name  = pool.name
      id    = pool.workload_identity_pool_id
    }
  }
}

output "workload_identity_providers" {
  description = "Map of created workload identity providers"
  value = {
    for key, provider in google_iam_workload_identity_pool_provider.providers : key => {
      name  = provider.name
      id    = provider.workload_identity_pool_provider_id
    }
  }
}

# -----------------------------------------------------------------------
# Security Monitoring Outputs
# -----------------------------------------------------------------------

output "security_metrics" {
  description = "Security-related log-based metrics for monitoring"
  value = var.enable_audit_logging ? {
    service_account_key_creation = google_logging_metric.sa_key_creation[0].name
    iam_policy_changes           = google_logging_metric.iam_policy_changes[0].name
    service_account_impersonation = google_logging_metric.sa_impersonation[0].name
  } : {}
}
