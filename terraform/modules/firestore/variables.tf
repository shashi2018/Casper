# Casper Firestore Module - Variables
# Defines input variables for the Firestore module

# -----------------------------------------------------------------------
# General Configuration
# -----------------------------------------------------------------------

variable "project_id" {
  description = "The GCP project ID where Firestore will be created"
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
# Firestore Database Configuration
# -----------------------------------------------------------------------

variable "database_id" {
  description = "The Firestore database ID"
  type        = string
  default     = "(default)"
}

variable "location_id" {
  description = "The location where Firestore will be created"
  type        = string
  default     = "nam5"  # US multi-region
}

variable "type" {
  description = "The type of Firestore database"
  type        = string
  default     = "FIRESTORE_NATIVE"
  validation {
    condition     = contains(["FIRESTORE_NATIVE", "DATASTORE_MODE"], var.type)
    error_message = "type must be either FIRESTORE_NATIVE or DATASTORE_MODE."
  }
}

variable "app_engine_integration_mode" {
  description = "Whether to integrate with App Engine"
  type        = string
  default     = "DISABLED"
  validation {
    condition     = contains(["ENABLED", "DISABLED"], var.app_engine_integration_mode)
    error_message = "app_engine_integration_mode must be either ENABLED or DISABLED."
  }
}

variable "point_in_time_recovery_enable" {
  description = "Whether to enable point-in-time recovery"
  type        = bool
  default     = true
}

variable "delete_protection_state" {
  description = "Whether to enable delete protection"
  type        = string
  default     = "DELETE_PROTECTION_ENABLED"
  validation {
    condition     = contains(["DELETE_PROTECTION_ENABLED", "DELETE_PROTECTION_DISABLED"], var.delete_protection_state)
    error_message = "delete_protection_state must be either DELETE_PROTECTION_ENABLED or DELETE_PROTECTION_DISABLED."
  }
}

# -----------------------------------------------------------------------
# Security Rules Configuration
# -----------------------------------------------------------------------

variable "enable_security_rules" {
  description = "Whether to deploy Firestore security rules"
  type        = bool
  default     = true
}

variable "security_rules_file" {
  description = "Path to the Firestore security rules file"
  type        = string
  default     = "security-rules/firestore.rules"
}

# -----------------------------------------------------------------------
# Index Configuration
# -----------------------------------------------------------------------

variable "enable_indexes" {
  description = "Whether to create composite indexes"
  type        = bool
  default     = true
}

variable "indexes_file" {
  description = "Path to the Firestore indexes configuration file"
  type        = string
  default     = "indexes/firestore.indexes.json"
}

variable "custom_indexes" {
  description = "Custom indexes to create in addition to default indexes"
  type = list(object({
    collection_group = string
    query_scope      = string
    fields = list(object({
      field_path = string
      order      = optional(string)
      array_config = optional(string)
    }))
  }))
  default = []
}

# -----------------------------------------------------------------------
# Field Overrides
# -----------------------------------------------------------------------

variable "field_overrides" {
  description = "Field-level index overrides"
  type = list(object({
    collection_group = string
    field_path       = string
    ttl_config       = optional(object({
      state = string
    }))
    indexes = list(object({
      order        = optional(string)
      array_config = optional(string)
      query_scope  = string
    }))
  }))
  default = []
}

# -----------------------------------------------------------------------
# Backup Configuration
# -----------------------------------------------------------------------

variable "enable_backup" {
  description = "Whether to enable automated backups"
  type        = bool
  default     = true
}

variable "backup_schedule_frequency" {
  description = "Backup frequency"
  type        = string
  default     = "DAILY"
  validation {
    condition     = contains(["DAILY", "WEEKLY"], var.backup_schedule_frequency)
    error_message = "backup_schedule_frequency must be either DAILY or WEEKLY."
  }
}

variable "backup_retention_days" {
  description = "Number of days to retain backups"
  type        = number
  default     = 30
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

# -----------------------------------------------------------------------
# IAM Configuration
# -----------------------------------------------------------------------

variable "firestore_user_service_accounts" {
  description = "List of service account emails that need Firestore user access (read/write)"
  type        = list(string)
  default     = []
}

variable "firestore_owner_service_accounts" {
  description = "List of service account emails that need Firestore owner access (full control)"
  type        = list(string)
  default     = []
}

variable "firestore_viewer_service_accounts" {
  description = "List of service account emails that need Firestore viewer access (read-only)"
  type        = list(string)
  default     = []
}

# -----------------------------------------------------------------------
# CLI Deployment Options
# -----------------------------------------------------------------------

variable "deploy_indexes_via_cli" {
  description = "Whether to deploy indexes via Firebase CLI"
  type        = bool
  default     = false
}

variable "deploy_rules_via_cli" {
  description = "Whether to deploy security rules via Firebase CLI"
  type        = bool
  default     = false
}
