# Casper Bigtable Module - Variables
# Defines input variables for the Bigtable module

# -----------------------------------------------------------------------
# General Configuration
# -----------------------------------------------------------------------

variable "project_id" {
  description = "The GCP project ID where Bigtable will be created"
  type        = string
}

variable "environment" {
  description = "The deployment environment (dev, staging, prod)"
  type        = string
  default     = "dev"
}

variable "common_labels" {
  description = "Common labels to apply to all resources"
  type        = map(string)
  default     = {}
}

# -----------------------------------------------------------------------
# Bigtable Instance Configuration
# -----------------------------------------------------------------------

variable "instance_type" {
  description = "The type of Bigtable instance"
  type        = string
  default     = "PRODUCTION"
  validation {
    condition     = contains(["PRODUCTION", "DEVELOPMENT"], var.instance_type)
    error_message = "instance_type must be either PRODUCTION or DEVELOPMENT."
  }
}

variable "storage_type" {
  description = "The storage type for Bigtable clusters"
  type        = string
  default     = "SSD"
  validation {
    condition     = contains(["SSD", "HDD"], var.storage_type)
    error_message = "storage_type must be either SSD or HDD."
  }
}

variable "deletion_protection" {
  description = "Whether to enable deletion protection for the Bigtable instance"
  type        = bool
  default     = true
}

variable "prevent_destroy" {
  description = "Whether to prevent Terraform from destroying the Bigtable instance"
  type        = bool
  default     = true
}

# -----------------------------------------------------------------------
# Cluster Configuration
# -----------------------------------------------------------------------

variable "cluster_count" {
  description = "Number of clusters to create (for non-autoscaling)"
  type        = number
  default     = 2
}

variable "cluster_zones" {
  description = "List of zones for cluster placement"
  type        = list(string)
  default     = ["us-central1-a", "us-central1-b"]
}

variable "cluster_nodes" {
  description = "Number of nodes per cluster (for non-autoscaling)"
  type        = number
  default     = 3
}

variable "primary_zone" {
  description = "Primary zone for autoscaling cluster"
  type        = string
  default     = "us-central1-a"
}

# -----------------------------------------------------------------------
# Autoscaling Configuration
# -----------------------------------------------------------------------

variable "enable_autoscaling" {
  description = "Whether to enable autoscaling for the Bigtable instance"
  type        = bool
  default     = true
}

variable "autoscaling_min_nodes" {
  description = "Minimum number of nodes for autoscaling"
  type        = number
  default     = 1
}

variable "autoscaling_max_nodes" {
  description = "Maximum number of nodes for autoscaling"
  type        = number
  default     = 10
}

variable "autoscaling_cpu_target" {
  description = "CPU utilization target for autoscaling (percentage)"
  type        = number
  default     = 60
}

variable "autoscaling_storage_target" {
  description = "Storage utilization target for autoscaling (GB per node)"
  type        = number
  default     = 2560
}

# -----------------------------------------------------------------------
# Table Configuration
# -----------------------------------------------------------------------

variable "table_deletion_protection" {
  description = "Whether to enable deletion protection for Bigtable tables"
  type        = bool
  default     = true
}

# -----------------------------------------------------------------------
# Column Family Garbage Collection Policies
# -----------------------------------------------------------------------

variable "health_gc_rules" {
  description = "Garbage collection rules for the health column family"
  type        = string
  default     = "(max_age = 7776000s) || (max_versions = 10)"  # 90 days
}

variable "financial_gc_rules" {
  description = "Garbage collection rules for the financial column family"
  type        = string
  default     = "(max_age = 31536000s) || (max_versions = 5)"  # 365 days
}

variable "activity_gc_rules" {
  description = "Garbage collection rules for the activity column family"
  type        = string
  default     = "(max_age = 2592000s) || (max_versions = 5)"  # 30 days
}

# -----------------------------------------------------------------------
# Pre-splitting Configuration
# -----------------------------------------------------------------------

variable "enable_pre_splitting" {
  description = "Whether to enable pre-splitting for the Bigtable table"
  type        = bool
  default     = true
}

variable "pre_split_count" {
  description = "Number of initial splits to create"
  type        = number
  default     = 16
  validation {
    condition     = var.pre_split_count >= 1 && var.pre_split_count <= 256
    error_message = "pre_split_count must be between 1 and 256."
  }
}

# -----------------------------------------------------------------------
# Backup Configuration
# -----------------------------------------------------------------------

variable "enable_backup" {
  description = "Whether to enable automated backups"
  type        = bool
  default     = true
}

variable "backup_frequency" {
  description = "Backup frequency"
  type        = string
  default     = "DAILY"
  validation {
    condition     = contains(["DAILY", "WEEKLY"], var.backup_frequency)
    error_message = "backup_frequency must be either DAILY or WEEKLY."
  }
}

variable "backup_retention_days" {
  description = "Number of days to retain backups"
  type        = number
  default     = 30
}

variable "backup_start_time" {
  description = "Start time for backup schedule (RFC3339 format)"
  type        = string
  default     = "2024-01-01T03:00:00Z"  # 3 AM UTC
}

variable "backup_day_of_week" {
  description = "Day of week for weekly backups"
  type        = string
  default     = "SUNDAY"
  validation {
    condition     = contains(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"], var.backup_day_of_week)
    error_message = "backup_day_of_week must be a valid day of the week."
  }
}

# -----------------------------------------------------------------------
# Cross-region Replication
# -----------------------------------------------------------------------

variable "enable_cross_region_replication" {
  description = "Whether to enable cross-region replication for disaster recovery"
  type        = bool
  default     = false
}

variable "replica_zone" {
  description = "Zone for the replica cluster"
  type        = string
  default     = "us-east1-b"
}

variable "replica_cluster_nodes" {
  description = "Number of nodes for the replica cluster"
  type        = number
  default     = 2
}

# -----------------------------------------------------------------------
# Encryption Configuration
# -----------------------------------------------------------------------

variable "kms_key_name" {
  description = "KMS key name for encryption at rest (primary instance)"
  type        = string
  default     = ""
}

variable "replica_kms_key_name" {
  description = "KMS key name for encryption at rest (replica instance)"
  type        = string
  default     = ""
}

# -----------------------------------------------------------------------
# IAM Configuration
# -----------------------------------------------------------------------

variable "bigtable_user_service_accounts" {
  description = "List of service account emails that need Bigtable user access (read/write)"
  type        = list(string)
  default     = []
}

variable "bigtable_reader_service_accounts" {
  description = "List of service account emails that need Bigtable reader access (read-only)"
  type        = list(string)
  default     = []
}

variable "bigtable_admin_service_accounts" {
  description = "List of service account emails that need Bigtable admin access"
  type        = list(string)
  default     = []
}

# -----------------------------------------------------------------------
# Monitoring Configuration
# -----------------------------------------------------------------------

variable "enable_monitoring" {
  description = "Whether to enable monitoring and alerting"
  type        = bool
  default     = true
}

variable "alert_email" {
  description = "Email address for monitoring alerts"
  type        = string
  default     = ""
}

variable "notification_channels" {
  description = "List of notification channel IDs for alert policies"
  type        = list(string)
  default     = []
}

variable "error_rate_threshold" {
  description = "Error rate threshold for alerting (errors per minute)"
  type        = number
  default     = 10
}

variable "latency_threshold_ms" {
  description = "Latency threshold for alerting (milliseconds, p95)"
  type        = number
  default     = 100
}

# -----------------------------------------------------------------------
# Naming Convention
# -----------------------------------------------------------------------

variable "name_prefix" {
  description = "Prefix for resource naming"
  type        = string
  default     = "casper"
}

variable "name_suffix" {
  description = "Suffix for resource naming (typically environment)"
  type        = string
  default     = ""
}
