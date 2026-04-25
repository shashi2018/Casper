# Casper Secret Manager Module - Outputs
# Output values for the Secret Manager module

# -----------------------------------------------------------------------
# Secret Outputs
# -----------------------------------------------------------------------

output "secrets" {
  description = "Map of created secrets with their details"
  value = {
    for key, secret in google_secret_manager_secret.secrets : key => {
      id         = secret.id
      name       = secret.name
      secret_id  = secret.secret_id
      project    = secret.project
      labels     = secret.labels
    }
  }
}

output "secret_ids" {
  description = "Map of secret IDs for use in other modules"
  value = {
    for key, secret in google_secret_manager_secret.secrets : key => secret.id
  }
}

output "secret_names" {
  description = "Map of secret names for use in IAM bindings"
  value = {
    for key, secret in google_secret_manager_secret.secrets : key => secret.secret_id
  }
}

# -----------------------------------------------------------------------
# Secret Version Outputs
# -----------------------------------------------------------------------

output "secret_versions" {
  description = "Map of created secret versions"
  value = {
    for key, version in google_secret_manager_secret_version.initial_versions : key => {
      id      = version.id
      name    = version.name
      enabled = version.enabled
    }
  }
  sensitive = true
}

# -----------------------------------------------------------------------
# Audit Logging Outputs
# -----------------------------------------------------------------------

output "audit_log_sink" {
  description = "The logging sink for Secret Manager audit logs"
  value       = var.enable_audit_logging ? google_logging_project_sink.secret_audit_sink[0].name : null
}

output "audit_log_sink_writer_identity" {
  description = "The writer identity for the Secret Manager audit log sink"
  value       = var.enable_audit_logging ? google_logging_project_sink.secret_audit_sink[0].writer_identity : null
}

output "log_based_metrics" {
  description = "Map of created log-based metrics for Secret Manager security monitoring"
  value = var.enable_audit_logging ? {
    secret_access   = google_logging_metric.secret_access[0].name
    secret_creation = google_logging_metric.secret_creation[0].name
    secret_deletion = google_logging_metric.secret_deletion[0].name
    iam_changes     = google_logging_metric.secret_iam_changes[0].name
  } : {}
}

# -----------------------------------------------------------------------
# Security Monitoring Outputs
# -----------------------------------------------------------------------

output "security_metrics" {
  description = "Security-related log-based metrics for Secret Manager monitoring"
  value = var.enable_audit_logging ? {
    secret_access   = google_logging_metric.secret_access[0].name
    secret_creation = google_logging_metric.secret_creation[0].name
    secret_deletion = google_logging_metric.secret_deletion[0].name
    iam_changes     = google_logging_metric.secret_iam_changes[0].name
  } : {}
}

# -----------------------------------------------------------------------
# Configuration Outputs
# -----------------------------------------------------------------------

output "rotation_enabled" {
  description = "Whether automatic secret rotation is enabled"
  value       = var.enable_rotation
}

output "rotation_period" {
  description = "The secret rotation period"
  value       = var.rotation_period
}

output "version_expiration_enabled" {
  description = "Whether secret version expiration is enabled"
  value       = var.enable_version_expiration
}
