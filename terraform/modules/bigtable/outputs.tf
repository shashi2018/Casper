# Casper Bigtable Module - Outputs
# Output values for the Bigtable module

# -----------------------------------------------------------------------
# Instance Outputs
# -----------------------------------------------------------------------

output "instance_id" {
  description = "The ID of the Bigtable instance"
  value       = google_bigtable_instance.main.id
}

output "instance_name" {
  description = "The name of the Bigtable instance"
  value       = google_bigtable_instance.main.name
}

output "instance_type" {
  description = "The type of the Bigtable instance"
  value       = google_bigtable_instance.main.instance_type
}

output "instance_url" {
  description = "The URL of the Bigtable instance in Google Cloud Console"
  value       = "https://console.cloud.google.com/bigtable/instances/${google_bigtable_instance.main.name}/overview?project=${var.project_id}"
}

# -----------------------------------------------------------------------
# Table Outputs
# -----------------------------------------------------------------------

output "table_name" {
  description = "The name of the Bigtable table"
  value       = google_bigtable_table.user_metrics.name
}

output "table_id" {
  description = "The full resource ID of the Bigtable table"
  value       = google_bigtable_table.user_metrics.id
}

output "column_families" {
  description = "Map of column family names configured in the table"
  value = {
    health    = "health"
    financial = "financial"
    activity  = "activity"
  }
}

# -----------------------------------------------------------------------
# App Profile Outputs
# -----------------------------------------------------------------------

output "app_profile_id" {
  description = "The ID of the Bigtable app profile"
  value       = var.enable_autoscaling ? google_bigtable_app_profile.single_cluster[0].id : google_bigtable_app_profile.multi_cluster[0].id
}

output "app_profile_name" {
  description = "The name of the Bigtable app profile"
  value       = var.enable_autoscaling ? google_bigtable_app_profile.single_cluster[0].app_profile_id : google_bigtable_app_profile.multi_cluster[0].app_profile_id
}

# -----------------------------------------------------------------------
# Backup Outputs
# -----------------------------------------------------------------------

output "backup_enabled" {
  description = "Whether automated backups are enabled"
  value       = var.enable_backup
}

output "backup_schedule_name" {
  description = "The name of the backup schedule"
  value       = var.enable_backup ? google_bigtable_backup_schedule.daily[0].id : null
}

output "backup_retention_days" {
  description = "Number of days backups are retained"
  value       = var.backup_retention_days
}

# -----------------------------------------------------------------------
# Replication Outputs
# -----------------------------------------------------------------------

output "cross_region_replication_enabled" {
  description = "Whether cross-region replication is enabled"
  value       = var.enable_cross_region_replication
}

output "replica_instance_id" {
  description = "The ID of the replica Bigtable instance (if enabled)"
  value       = var.enable_cross_region_replication ? google_bigtable_instance.replica[0].id : null
}

output "replica_instance_name" {
  description = "The name of the replica Bigtable instance (if enabled)"
  value       = var.enable_cross_region_replication ? google_bigtable_instance.replica[0].name : null
}

# -----------------------------------------------------------------------
# IAM Outputs
# -----------------------------------------------------------------------

output "bigtable_user_service_accounts" {
  description = "List of service accounts with Bigtable user access"
  value       = var.bigtable_user_service_accounts
}

output "bigtable_reader_service_accounts" {
  description = "List of service accounts with Bigtable reader access"
  value       = var.bigtable_reader_service_accounts
}

output "bigtable_admin_service_accounts" {
  description = "List of service accounts with Bigtable admin access"
  value       = var.bigtable_admin_service_accounts
}

# -----------------------------------------------------------------------
# Row Key Schema Documentation
# -----------------------------------------------------------------------

output "row_key_schema" {
  description = "Documentation of the row key schema for user metrics"
  value = {
    format       = "{user_id_hash_prefix}:{metric_domain}:{metric_type}:{reverse_timestamp}"
    example      = "a1:health:heart_rate:9999999999-20240101120000"
    components = {
      user_id_hash_prefix   = "First 2 characters of SHA256 hash of user ID (for pre-splitting)"
      metric_domain         = "Domain of the metric (health, financial, activity)"
      metric_type           = "Specific type of metric (e.g., heart_rate, balance, steps)"
      reverse_timestamp     = "Reverse timestamp for efficient recent data access (9999999999-YYYYMMDDHHmmss)"
    }
    rationale = "This row key design enables efficient querying of recent data for a specific user and metric type, while the hash prefix ensures even data distribution across tablets"
  }
}

# -----------------------------------------------------------------------
# Column Family Documentation
# -----------------------------------------------------------------------

output "column_family_details" {
  description = "Detailed documentation of column families"
  value = {
    health = {
      description   = "Health metrics and biometric data"
      gc_policy     = var.health_gc_rules
      retention     = "90 days"
      example_data = {
        heart_rate    = "BPM readings with device info"
        blood_pressure = "Systolic/diastolic readings"
        weight        = "Weight measurements"
        sleep         = "Sleep duration and quality metrics"
        steps         = "Daily step counts"
        calories      = "Calorie burn data"
      }
    }
    financial = {
      description   = "Financial transaction and account data"
      gc_policy     = var.financial_gc_rules
      retention     = "365 days"
      example_data = {
        balance       = "Account balance snapshots"
        transactions  = "Transaction records"
        investments   = "Investment portfolio data"
        credit_score  = "Credit score history"
      }
    }
    activity = {
      description   = "User activity and behavioral data"
      gc_policy     = var.activity_gc_rules
      retention     = "30 days"
      example_data = {
        app_usage     = "Application usage patterns"
        feature_usage = "Feature interaction data"
        session_data  = "Session duration and frequency"
        preferences   = "User preference changes"
      }
    }
  }
}
