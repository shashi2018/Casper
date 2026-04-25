# Casper Secret Manager Module - Variables
# Defines input variables for the Secret Manager module

# -----------------------------------------------------------------------
# General Configuration
# -----------------------------------------------------------------------

variable "project_id" {
  description = "The GCP project ID where Secret Manager resources will be created"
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
# Replication Configuration
# -----------------------------------------------------------------------

variable "replication" {
  description = "Replication configuration for secrets"
  type = object({
    type         = string
    locations    = optional(list(string), [])
    kms_key_name = optional(string)
  })
  default = {
    type      = "auto"
    locations = []
  }

  validation {
    condition     = contains(["auto", "user-managed"], var.replication.type)
    error_message = "Replication type must be 'auto' or 'user-managed'."
  }
}

# -----------------------------------------------------------------------
# Secret Configuration
# -----------------------------------------------------------------------

variable "default_secrets" {
  description = "Default secrets to create"
  type = map(object({
    name        = string
    description = string
    labels      = map(string)
    replication = optional(object({
      type         = string
      locations    = optional(list(string), [])
      kms_key_name = optional(string)
    }))
    ttl            = optional(string)
    rotation_period = optional(string)
  }))
  default = {}
}

variable "custom_secrets" {
  description = "Custom secrets to create"
  type = map(object({
    name        = string
    description = string
    labels      = map(string)
    replication = optional(object({
      type         = string
      locations    = optional(list(string), [])
      kms_key_name = optional(string)
    }))
    ttl            = optional(string)
    rotation_period = optional(string)
  }))
  default = {}
}

# -----------------------------------------------------------------------
# Initial Secret Values
# -----------------------------------------------------------------------

variable "create_initial_versions" {
  description = "Whether to create initial secret versions"
  type        = bool
  default     = false
}

variable "initial_secret_values" {
  description = "Map of initial secret values (keyed by secret key)"
  type        = map(string)
  default     = {}
  sensitive   = true
}

# -----------------------------------------------------------------------
# Secret Rotation Configuration
# -----------------------------------------------------------------------

variable "enable_rotation" {
  description = "Enable automatic secret rotation"
  type        = bool
  default     = true
}

variable "rotation_notification_topic" {
  description = "Pub/Sub topic name for rotation notifications (required when enable_rotation = true)"
  type        = string
  default     = ""
}

variable "rotation_period" {
  description = "Default rotation period for secrets"
  type        = string
  default     = "7776000s"  # 90 days

  validation {
    condition     = can(regex("^[0-9]+s$", var.rotation_period))
    error_message = "Rotation period must be in seconds format (e.g., 7776000s)."
  }
}

variable "default_secret_ttl" {
  description = "Default TTL for secret versions before expiration"
  type        = string
  default     = "7776000s"  # 90 days

  validation {
    condition     = can(regex("^[0-9]+s$", var.default_secret_ttl))
    error_message = "TTL must be in seconds format (e.g., 7776000s)."
  }
}

variable "enable_version_expiration" {
  description = "Enable automatic expiration of old secret versions"
  type        = bool
  default     = true
}

variable "prevent_secret_destruction" {
  description = "Prevent accidental destruction of secrets"
  type        = bool
  default     = true
}

# -----------------------------------------------------------------------
# IAM Configuration
# -----------------------------------------------------------------------

variable "secret_accessors" {
  description = "IAM bindings for secret accessor role"
  type = map(object({
    secret               = string
    member               = string
    condition_title      = optional(string)
    condition_expression = optional(string)
  }))
  default = {}
}

variable "secret_viewers" {
  description = "IAM bindings for secret viewer role"
  type = map(object({
    secret               = string
    member               = string
    condition_title      = optional(string)
    condition_expression = optional(string)
  }))
  default = {}
}

# -----------------------------------------------------------------------
# Audit Logging Configuration
# -----------------------------------------------------------------------

variable "enable_audit_logging" {
  description = "Enable comprehensive audit logging for Secret Manager operations"
  type        = bool
  default     = true
}

variable "audit_log_sink_destination" {
  description = "Destination for audit log sinks (e.g., pubsub topic, storage bucket, or bigquery dataset)"
  type        = string
  default     = ""
}

variable "audit_pubsub_topic" {
  description = "Pub/Sub topic for Secret Manager audit logs (used when sink destination is empty)"
  type        = string
  default     = "secret-audit-logs"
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
