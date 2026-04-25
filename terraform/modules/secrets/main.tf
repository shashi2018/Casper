# Casper Secret Manager Module - Main Resources
# Secret Manager infrastructure for secure credential management

# -----------------------------------------------------------------------
# Locals
# -----------------------------------------------------------------------

locals {
  # Resource naming helper
  name = var.name_suffix != "" ? "${var.name_prefix}-${var.name_suffix}" : var.name_prefix

  # Default secret templates (used when var.default_secrets is empty)
  default_secrets_internal = {
    database-credentials = {
      name            = "database-credentials"
      description     = "Database connection credentials"
      labels = {
        secret-type = "database"
      }
      replication     = var.replication
      ttl             = var.default_secret_ttl
      rotation_period = null
    }
    api-keys = {
      name            = "api-keys"
      description     = "External API keys and tokens"
      labels = {
        secret-type = "api-key"
      }
      replication     = var.replication
      ttl             = var.default_secret_ttl
      rotation_period = null
    }
    service-account-keys = {
      name            = "service-account-keys"
      description     = "Service account key material"
      labels = {
        secret-type = "service-account"
      }
      replication     = var.replication
      ttl             = var.default_secret_ttl
      rotation_period = null
    }
    encryption-keys = {
      name            = "encryption-keys"
      description     = "Application encryption keys"
      labels = {
        secret-type = "encryption"
      }
      replication     = var.replication
      ttl             = var.default_secret_ttl
      rotation_period = null
    }
  }

  # Combined secrets from default and custom configurations
  all_secrets = merge(
    length(var.default_secrets) > 0 ? var.default_secrets : local.default_secrets_internal,
    var.custom_secrets
  )
}

# -----------------------------------------------------------------------
# Secret Manager Secrets
# -----------------------------------------------------------------------

# Create secrets with proper access controls
resource "google_secret_manager_secret" "secrets" {
  for_each = local.all_secrets

  project   = var.project_id
  secret_id = "${local.name}-${each.value.name}"

  labels = merge(var.common_labels, each.value.labels, {
    managed-by     = "terraform"
    environment    = var.environment
  })

  replication {
    dynamic "auto" {
      for_each = each.value.replication.type == "auto" ? [1] : []
      content {
        dynamic "customer_managed_encryption" {
          for_each = each.value.replication.kms_key_name != null ? [1] : []
          content {
            kms_key_name = each.value.replication.kms_key_name
          }
        }
      }
    }

    dynamic "user_managed" {
      for_each = each.value.replication.type == "user-managed" ? [1] : []
      content {
        dynamic "replicas" {
          for_each = each.value.replication.locations
          content {
            location = replicas.value
            dynamic "customer_managed_encryption" {
              for_each = each.value.replication.kms_key_name != null ? [1] : []
              content {
                kms_key_name = each.value.replication.kms_key_name
              }
            }
          }
        }
      }
    }
  }

  # Secret rotation policy (requires a Pub/Sub topic for rotation notifications)
  dynamic "rotation" {
    for_each = var.enable_rotation && var.rotation_notification_topic != "" ? [1] : []
    content {
      rotation_period    = try(each.value.rotation_period, null) != null ? each.value.rotation_period : var.rotation_period
      next_rotation_time = timeadd(timestamp(), try(each.value.rotation_period, null) != null ? each.value.rotation_period : var.rotation_period)
    }
  }

  dynamic "topics" {
    for_each = var.enable_rotation && var.rotation_notification_topic != "" ? [1] : []
    content {
      name = var.rotation_notification_topic
    }
  }

  # Expire old versions
  expire_time = var.enable_version_expiration ? timeadd(timestamp(), each.value.ttl) : null

  lifecycle {
    prevent_destroy = true
  }
}

# -----------------------------------------------------------------------
# Secret Versions (Optional - for initial secret values)
# -----------------------------------------------------------------------

# Create initial secret versions
resource "google_secret_manager_secret_version" "initial_versions" {
  for_each = var.create_initial_versions ? {
    for key, secret in local.all_secrets : key => secret
    if lookup(nonsensitive(var.initial_secret_values), key, null) != null
  } : {}

  secret      = google_secret_manager_secret.secrets[each.key].id
  secret_data = var.initial_secret_values[each.key]
  enabled     = true

  lifecycle {
    # Secret versions should not be destroyed accidentally
    prevent_destroy = true
  }
}

# -----------------------------------------------------------------------
# IAM Bindings for Secret Access
# -----------------------------------------------------------------------

# Secret level IAM bindings for secret accessors
resource "google_secret_manager_secret_iam_member" "secret_accessors" {
  for_each = var.secret_accessors

  project   = var.project_id
  secret_id = google_secret_manager_secret.secrets[each.value.secret].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = each.value.member

  dynamic "condition" {
    for_each = each.value.condition_title != null ? [1] : []
    content {
      title      = each.value.condition_title
      expression = each.value.condition_expression
    }
  }
}

# Secret level IAM bindings for secret viewers
resource "google_secret_manager_secret_iam_member" "secret_viewers" {
  for_each = var.secret_viewers

  project   = var.project_id
  secret_id = google_secret_manager_secret.secrets[each.value.secret].secret_id
  role      = "roles/secretmanager.viewer"
  member    = each.value.member

  dynamic "condition" {
    for_each = each.value.condition_title != null ? [1] : []
    content {
      title      = each.value.condition_title
      expression = each.value.condition_expression
    }
  }
}

# -----------------------------------------------------------------------
# Audit Logging Configuration
# -----------------------------------------------------------------------

# Log sink for Secret Manager audit logs
resource "google_logging_project_sink" "secret_audit_sink" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}-secret-audit-sink"

  destination            = var.audit_log_sink_destination != "" ? var.audit_log_sink_destination : "pubsub.googleapis.com/projects/${var.project_id}/topics/${var.audit_pubsub_topic}"
  filter                 = "protoPayload.serviceName=\"secretmanager.googleapis.com\""
  unique_writer_identity = true
}

# Grant log writer permissions to the sink
resource "google_project_iam_member" "secret_audit_sink_writer" {
  count   = var.enable_audit_logging && var.audit_log_sink_destination == "" ? 1 : 0
  project = var.project_id
  role    = "roles/pubsub.publisher"
  member  = google_logging_project_sink.secret_audit_sink[0].writer_identity
}

# -----------------------------------------------------------------------
# Security Monitoring - Log-based Metrics
# -----------------------------------------------------------------------

# Log-based metric for secret access
resource "google_logging_metric" "secret_access" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/secrets/secret_access"
  filter  = "protoPayload.serviceName=\"secretmanager.googleapis.com\" protoPayload.methodName=\"AccessSecretVersion\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "secret_id"
      value_type  = "STRING"
      description = "The secret that was accessed"
    }
  }

  label_extractors = {
    "secret_id" = "REGEXP_EXTRACT(protoPayload.resourceName, \"secrets/([^/]+)\")"
  }
}

# Log-based metric for secret creation
resource "google_logging_metric" "secret_creation" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/secrets/secret_creation"
  filter  = "protoPayload.serviceName=\"secretmanager.googleapis.com\" protoPayload.methodName=\"CreateSecret\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "secret_id"
      value_type  = "STRING"
      description = "The secret that was created"
    }
  }

  label_extractors = {
    "secret_id" = "REGEXP_EXTRACT(protoPayload.resourceName, \"secrets/([^/]+)\")"
  }
}

# Log-based metric for secret deletion
resource "google_logging_metric" "secret_deletion" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/secrets/secret_deletion"
  filter  = "protoPayload.serviceName=\"secretmanager.googleapis.com\" protoPayload.methodName=\"DeleteSecret\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "secret_id"
      value_type  = "STRING"
      description = "The secret that was deleted"
    }
  }

  label_extractors = {
    "secret_id" = "REGEXP_EXTRACT(protoPayload.resourceName, \"secrets/([^/]+)\")"
  }
}

# Log-based metric for IAM policy changes
resource "google_logging_metric" "secret_iam_changes" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/secrets/iam_changes"
  filter  = "protoPayload.serviceName=\"secretmanager.googleapis.com\" protoPayload.methodName=\"SetIamPolicy\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "secret_id"
      value_type  = "STRING"
      description = "The secret with IAM policy changes"
    }
  }

  label_extractors = {
    "secret_id" = "REGEXP_EXTRACT(protoPayload.resourceName, \"secrets/([^/]+)\")"
  }
}
