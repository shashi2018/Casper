# Casper IAM Module - Variables
# Defines input variables for the IAM module

# -----------------------------------------------------------------------
# General Configuration
# -----------------------------------------------------------------------

variable "project_id" {
  description = "The GCP project ID where IAM resources will be created"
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
# Service Accounts Configuration
# -----------------------------------------------------------------------

variable "service_accounts" {
  description = "Map of service accounts to create. Each entry should have display_name and description."
  type = map(object({
    display_name = string
    description  = string
    disabled     = optional(bool, false)
  }))
  default = {}
}

variable "microservice_accounts" {
  description = "Configuration for microservice-specific service accounts"
  type = map(object({
    display_name = string
    description  = string
    roles        = list(string)
    custom_roles = optional(list(string), [])
  }))
  default = {}
}

# -----------------------------------------------------------------------
# Custom Roles Configuration
# -----------------------------------------------------------------------

variable "custom_roles" {
  description = "Custom IAM roles to create"
  type = map(object({
    title       = string
    description = string
    permissions = list(string)
    stage       = optional(string, "GA")
  }))
  default = {}
}

variable "role_bindings" {
  description = "IAM role bindings for service accounts"
  type = map(object({
    role           = string
    members        = list(string)
    condition_name = optional(string)
    condition_expr = optional(string)
  }))
  default = {}
}

# -----------------------------------------------------------------------
# Key Rotation Configuration
# -----------------------------------------------------------------------

variable "enable_key_rotation" {
  description = "Enable automatic service account key rotation"
  type        = bool
  default     = true
}

variable "key_rotation_period_days" {
  description = "Number of days before service account keys are rotated"
  type        = number
  default     = 90
}

variable "max_keys_per_service_account" {
  description = "Maximum number of active keys per service account"
  type        = number
  default     = 2
}

variable "create_service_account_keys" {
  description = "Whether to create service account keys (set false for workload identity)"
  type        = bool
  default     = false
}

variable "key_rotation_service_accounts" {
  description = "List of service account IDs that should have key rotation enabled"
  type        = list(string)
  default     = []
}

# -----------------------------------------------------------------------
# Audit Logging Configuration
# -----------------------------------------------------------------------

variable "enable_audit_logging" {
  description = "Enable comprehensive audit logging for IAM operations"
  type        = bool
  default     = true
}

variable "audit_log_sink_destination" {
  description = "Destination for audit log sinks (e.g., pubsub topic, storage bucket, or bigquery dataset)"
  type        = string
  default     = ""
}

variable "audit_log_sink_type" {
  description = "Type of sink destination (pubsub, storage, bigquery)"
  type        = string
  default     = "pubsub"
  validation {
    condition     = contains(["pubsub", "storage", "bigquery", ""], var.audit_log_sink_type)
    error_message = "audit_log_sink_type must be one of: pubsub, storage, bigquery, or empty."
  }
}

variable "audit_log_include_permissions" {
  description = "Additional permissions to include in audit log filter"
  type        = list(string)
  default     = []
}

variable "audit_log_exclude_services" {
  description = "Services to exclude from audit logging"
  type        = list(string)
  default     = []
}

# -----------------------------------------------------------------------
# Security Policies
# -----------------------------------------------------------------------

variable "enable_organization_policies" {
  description = "Enable organization-level security policies"
  type        = bool
  default     = false
}

variable "allowed_service_account_key_types" {
  description = "Allowed service account key types"
  type        = list(string)
  default     = ["KEY_TYPE_UNSPECIFIED", "USER_MANAGED"]
}

variable "disable_service_account_key_creation" {
  description = "Disable service account key creation via organization policy"
  type        = bool
  default     = false
}

# -----------------------------------------------------------------------
# Workload Identity Configuration
# -----------------------------------------------------------------------

variable "workload_identity_pools" {
  description = "Workload identity pools for external identity federation"
  type = map(object({
    display_name = string
    description  = string
  }))
  default = {}
}

variable "workload_identity_providers" {
  description = "Workload identity providers"
  type = map(object({
    pool_id              = string
    provider_id          = string
    issuer_uri           = string
    attribute_mapping    = map(string)
    attribute_condition  = optional(string)
  }))
  default = {}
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

variable "kms_encrypter_decrypter_members" {
  description = "Service account members to grant roles/cloudkms.cryptoKeyEncrypterDecrypter"
  type        = set(string)
  default     = []
}

variable "secret_accessor_members" {
  description = "Service account members to grant roles/secretmanager.secretAccessor"
  type        = set(string)
  default     = []
}
