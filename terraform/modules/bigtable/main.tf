# Casper Bigtable Module - Main Resources
# Cloud Bigtable configuration for time-series user metrics data

# -----------------------------------------------------------------------
# Locals
# -----------------------------------------------------------------------

locals {
  # Resource naming helper
  name = var.name_suffix != "" ? "${var.name_prefix}-${var.name_suffix}" : var.name_prefix

  # Common labels
  labels = merge(var.common_labels, {
    managed-by = "terraform"
    component  = "bigtable"
  })

  # Column family configurations with garbage collection policies
  column_families = {
    health = {
      family_id = "health"
      gc_rules  = var.health_gc_rules
      description = "Health metrics and biometric data"
    }
    financial = {
      family_id = "financial"
      gc_rules  = var.financial_gc_rules
      description = "Financial transaction and account data"
    }
    activity = {
      family_id = "activity"
      gc_rules  = var.activity_gc_rules
      description = "User activity and behavioral data"
    }
  }

  # Pre-split configuration for optimal performance
  # Splits are based on user ID hash prefix distribution
  initial_splits = var.enable_pre_splitting ? [
    for i in range(0, 256, floor(256 / var.pre_split_count)) :
    format("%02x", i) if i < 256
  ] : []
}

# -----------------------------------------------------------------------
# Bigtable Instance
# -----------------------------------------------------------------------

resource "google_bigtable_instance" "main" {
  name     = "${local.name}-instance"
  project  = var.project_id
  labels   = local.labels

  # Cluster configuration
  dynamic "cluster" {
    for_each = var.enable_autoscaling ? range(1) : range(var.cluster_count)
    content {
      cluster_id   = var.enable_autoscaling ? "${local.name}-cluster" : "${local.name}-cluster-${cluster.key}"
      zone         = var.enable_autoscaling ? var.primary_zone : var.cluster_zones[cluster.key]
      storage_type = var.storage_type

      # Autoscaling configuration
      dynamic "autoscaling_config" {
        for_each = var.enable_autoscaling ? [1] : []
        content {
          min_nodes  = var.autoscaling_min_nodes
          max_nodes  = var.autoscaling_max_nodes
          cpu_target = var.autoscaling_cpu_target
          storage_target = var.autoscaling_storage_target
        }
      }

      # Fixed node count when not using autoscaling
      num_nodes = var.enable_autoscaling ? null : var.cluster_nodes
    }
  }

  # Instance type
  instance_type = var.instance_type
  deletion_protection = var.deletion_protection

  # Encryption configuration using KMS
  dynamic "encryption" {
    for_each = var.kms_key_name != "" ? [1] : []
    content {
      kms_key_name = var.kms_key_name
    }
  }

  lifecycle {
    prevent_destroy = var.prevent_destroy
  }
}

# -----------------------------------------------------------------------
# Bigtable Table
# -----------------------------------------------------------------------

resource "google_bigtable_table" "user_metrics" {
  name          = "${local.name}-user-metrics"
  instance_name = google_bigtable_instance.main.name
  project       = var.project_id
  split_keys    = local.initial_splits

  deletion_protection = var.table_deletion_protection

  # Column families with garbage collection policies
  dynamic "column_family" {
    for_each = local.column_families
    content {
      family = column_family.value.family_id
      gc_rules = column_family.value.gc_rules
    }
  }

  lifecycle {
    ignore_changes = [split_keys]
  }
}

# -----------------------------------------------------------------------
# Bigtable App Profile
# -----------------------------------------------------------------------

resource "google_bigtable_app_profile" "multi_cluster" {
  count          = var.enable_autoscaling ? 0 : 1
  instance       = google_bigtable_instance.main.name
  app_profile_id = "${local.name}-multi-cluster"
  project        = var.project_id

  # Multi-cluster routing for high availability
  multi_cluster_routing_use_any = true

  # Allow writes to any cluster
  ignore_warnings = true
}

resource "google_bigtable_app_profile" "single_cluster" {
  count          = var.enable_autoscaling ? 1 : 0
  instance       = google_bigtable_instance.main.name
  app_profile_id = "${local.name}-single-cluster"
  project        = var.project_id

  # Single cluster routing for autoscaling instances
  single_cluster_routing {
    cluster_id                 = "${local.name}-cluster"
    allow_transactional_writes = true
  }

  ignore_warnings = true
}

# -----------------------------------------------------------------------
# Bigtable Backup Schedule
# -----------------------------------------------------------------------

resource "google_bigtable_backup_schedule" "daily" {
  count    = var.enable_backup ? 1 : 0
  instance = google_bigtable_instance.main.name
  project  = var.project_id
  table    = google_bigtable_table.user_metrics.name

  backup_id  = "${local.name}-backup-${formatdate("YYYY-MM-DD", timestamp())}"
  start_time = var.backup_start_time

  # Backup configuration
  dynamic "daily_schedule" {
    for_each = var.backup_frequency == "DAILY" ? [1] : []
    content {
      frequency = "${var.backup_retention_days * 86400}s"
    }
  }

  dynamic "weekly_schedule" {
    for_each = var.backup_frequency == "WEEKLY" ? [1] : []
    content {
      frequency = "${var.backup_retention_days * 86400}s"
      day_of_week = var.backup_day_of_week
    }
  }
}

# -----------------------------------------------------------------------
# Bigtable IAM Bindings
# -----------------------------------------------------------------------

# Bigtable user role for read/write access
resource "google_bigtable_instance_iam_member" "bigtable_user" {
  for_each     = toset(var.bigtable_user_service_accounts)
  project      = var.project_id
  instance     = google_bigtable_instance.main.name
  role         = "roles/bigtable.user"
  member       = each.value
}

# Bigtable reader role for read-only access
resource "google_bigtable_instance_iam_member" "bigtable_reader" {
  for_each     = toset(var.bigtable_reader_service_accounts)
  project      = var.project_id
  instance     = google_bigtable_instance.main.name
  role         = "roles/bigtable.reader"
  member       = each.value
}

# Bigtable admin role for administrative access
resource "google_bigtable_instance_iam_member" "bigtable_admin" {
  for_each     = toset(var.bigtable_admin_service_accounts)
  project      = var.project_id
  instance     = google_bigtable_instance.main.name
  role         = "roles/bigtable.admin"
  member       = each.value
}

# -----------------------------------------------------------------------
# Project-level IAM for Bigtable access
# -----------------------------------------------------------------------

resource "google_project_iam_member" "bigtable_user" {
  for_each = toset(var.bigtable_user_service_accounts)
  project  = var.project_id
  role     = "roles/bigtable.user"
  member   = each.value
}

resource "google_project_iam_member" "bigtable_reader" {
  for_each = toset(var.bigtable_reader_service_accounts)
  project  = var.project_id
  role     = "roles/bigtable.reader"
  member   = each.value
}

# -----------------------------------------------------------------------
# Monitoring and Alerting
# -----------------------------------------------------------------------

# Log-based metric for Bigtable errors
resource "google_logging_metric" "bigtable_errors" {
  count   = var.enable_monitoring ? 1 : 0
  project = var.project_id
  name    = "${local.name}/bigtable/errors"
  filter  = "resource.type=\"bigtable_instance\" resource.labels.instance_id=\"${google_bigtable_instance.main.name}\" severity>=ERROR"

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "error_type"
      value_type  = "STRING"
      description = "The type of error encountered"
    }
  }

  label_extractors = {
    "error_type" = "REGEXP_EXTRACT(jsonPayload.message, \"(\\\\w+Error)\")"
  }
}

# Log-based metric for Bigtable latency
resource "google_logging_metric" "bigtable_latency" {
  count   = var.enable_monitoring ? 1 : 0
  project = var.project_id
  name    = "${local.name}/bigtable/latency"
  filter  = "resource.type=\"bigtable_instance\" resource.labels.instance_id=\"${google_bigtable_instance.main.name}\" jsonPayload.latencyMillis>0"

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "DISTRIBUTION"
    unit        = "ms"
    labels {
      key         = "operation"
      value_type  = "STRING"
      description = "The Bigtable operation type"
    }
  }

  label_extractors = {
    "operation" = "REGEXP_EXTRACT(jsonPayload.message, \"Operation: (\\\\w+)\")"
  }

  value_extractor = "EXTRACT(jsonPayload.latencyMillis)"
}

# -----------------------------------------------------------------------
# Monitoring Alert Policies
# -----------------------------------------------------------------------

resource "google_monitoring_alert_policy" "high_error_rate" {
  count      = var.enable_monitoring && var.alert_email != "" ? 1 : 0
  project    = var.project_id
  display_name = "Casper Bigtable - High Error Rate"
  combiner   = "OR"

  conditions {
    display_name = "Bigtable Error Rate Exceeds Threshold"

    condition_threshold {
      filter     = "metric.type=\"logging.googleapis.com/user/${local.name}/bigtable/errors\" resource.type=\"bigtable_instance\""
      duration   = "300s"
      comparison = "COMPARISON_GT"
      threshold_value = var.error_rate_threshold

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_RATE"
        cross_series_reducer = "REDUCE_SUM"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = var.notification_channels
  user_labels           = local.labels
}

resource "google_monitoring_alert_policy" "high_latency" {
  count      = var.enable_monitoring && var.alert_email != "" ? 1 : 0
  project    = var.project_id
  display_name = "Casper Bigtable - High Latency"
  combiner   = "OR"

  conditions {
    display_name = "Bigtable Latency Exceeds Threshold"

    condition_threshold {
      filter     = "metric.type=\"logging.googleapis.com/user/${local.name}/bigtable/latency\" resource.type=\"bigtable_instance\""
      duration   = "300s"
      comparison = "COMPARISON_GT"
      threshold_value = var.latency_threshold_ms

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_PERCENTILE_95"
        cross_series_reducer = "REDUCE_MEAN"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = var.notification_channels
  user_labels           = local.labels
}

# -----------------------------------------------------------------------
# Disaster Recovery - Cross-region replication (optional)
# -----------------------------------------------------------------------

resource "google_bigtable_instance" "replica" {
  count    = var.enable_cross_region_replication ? 1 : 0
  name     = "${local.name}-instance-replica"
  project  = var.project_id
  labels   = merge(local.labels, { role = "replica" })

  cluster {
    cluster_id   = "${local.name}-replica-cluster"
    zone         = var.replica_zone
    storage_type = var.storage_type
    num_nodes    = var.replica_cluster_nodes
  }

  instance_type   = var.instance_type
  deletion_protection = var.deletion_protection

  dynamic "encryption" {
    for_each = var.replica_kms_key_name != "" ? [1] : []
    content {
      kms_key_name = var.replica_kms_key_name
    }
  }

  lifecycle {
    prevent_destroy = var.prevent_destroy
  }
}
