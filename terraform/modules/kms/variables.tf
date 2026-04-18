# Casper KMS Module - Variables
# Defines input variables for the KMS module

# -----------------------------------------------------------------------
# General Configuration
# -----------------------------------------------------------------------

variable "project_id" {
  description = "The GCP project ID where KMS resources will be created"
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
# KMS Location
# -----------------------------------------------------------------------

variable "kms_location" {
  description = "The location for KMS key rings (global or specific region)"
  type        = string
  default     = "global"

  validation {
    condition     = can(regex("^(global|[a-z]+-[a-z]+[0-9]+)$", var.kms_location))
    error_message = "kms_location must be 'global' or a valid GCP region (e.g., us-central1)."
  }
}

# -----------------------------------------------------------------------
# Key Ring Configuration
# -----------------------------------------------------------------------

variable "default_key_rings" {
  description = "Default key rings to create for different data classifications (leave empty to use module defaults)"
  type = map(object({
    name        = string
    description = string
    location    = string
    labels      = map(string)
  }))
  default = {}
}

variable "custom_key_rings" {
  description = "Additional custom key rings to create"
  type = map(object({
    name        = string
    description = string
    location    = string
    labels      = map(string)
  }))
  default = {}
}

# -----------------------------------------------------------------------
# Crypto Key Configuration
# -----------------------------------------------------------------------

variable "crypto_keys" {
  description = "Map of crypto keys to create, organized by key ring"
  type = map(map(object({
    purpose                    = optional(string, "ENCRYPT_DECRYPT")
    protection_level           = optional(string, "SOFTWARE")
    rotation_period            = optional(string, "7776000s")  # 90 days
    destroy_scheduled_duration = optional(string, "86400s")    # 1 day
    algorithm                  = optional(string, "GOOGLE_SYMMETRIC_ENCRYPTION")
    labels                     = optional(map(string), {})
  })))
  default = {
    user-data = {
      user-pii-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "SOFTWARE"
        rotation_period  = "7776000s"
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
        labels = {
          purpose = "pii-encryption"
        }
      }
    }
    financial-data = {
      payment-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "SOFTWARE"
        rotation_period  = "7776000s"
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
        labels = {
          purpose = "payment-encryption"
        }
      }
    }
    api-keys = {
      api-credential-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "SOFTWARE"
        rotation_period  = "7776000s"
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
        labels = {
          purpose = "api-credential-encryption"
        }
      }
    }
  }
}

# -----------------------------------------------------------------------
# Key Rotation Configuration
# -----------------------------------------------------------------------

variable "enable_auto_rotation" {
  description = "Enable automatic key rotation for all crypto keys"
  type        = bool
  default     = true
}

variable "default_rotation_period_days" {
  description = "Default rotation period in days for crypto keys"
  type        = number
  default     = 90

  validation {
    condition     = var.default_rotation_period_days >= 30 && var.default_rotation_period_days <= 365
    error_message = "Rotation period must be between 30 and 365 days."
  }
}

variable "prevent_key_destruction" {
  description = "Prevent accidental destruction of crypto keys"
  type        = bool
  default     = true
}

variable "key_destroy_scheduled_duration" {
  description = "Duration before a destroyed key version is permanently deleted"
  type        = string
  default     = "86400s"  # 1 day

  validation {
    condition     = can(regex("^[0-9]+s$", var.key_destroy_scheduled_duration))
    error_message = "Duration must be in seconds format (e.g., 86400s)."
  }
}

# -----------------------------------------------------------------------
# IAM Configuration
# -----------------------------------------------------------------------

variable "key_ring_viewers" {
  description = "IAM bindings for key ring viewer role"
  type = map(object({
    keyring              = string
    member               = string
    condition_title      = optional(string)
    condition_expression = optional(string)
  }))
  default = {}
}

variable "crypto_key_encryptors" {
  description = "IAM bindings for crypto key encrypter role"
  type = map(object({
    keyring              = string
    key                  = string
    member               = string
    condition_title      = optional(string)
    condition_expression = optional(string)
  }))
  default = {}
}

variable "crypto_key_decrypters" {
  description = "IAM bindings for crypto key decrypter role"
  type = map(object({
    keyring              = string
    key                  = string
    member               = string
    condition_title      = optional(string)
    condition_expression = optional(string)
  }))
  default = {}
}

variable "crypto_key_admins" {
  description = "IAM bindings for crypto key admin role"
  type = map(object({
    keyring              = string
    key                  = string
    member               = string
    condition_title      = optional(string)
    condition_expression = optional(string)
  }))
  default = {}
}

# -----------------------------------------------------------------------
# Envelope Encryption Configuration
# -----------------------------------------------------------------------

variable "enable_envelope_encryption" {
  description = "Enable envelope encryption pattern with DEK/KEK"
  type        = bool
  default     = true
}

variable "dek_rotation_period" {
  description = "Rotation period for DEK Key Encryption Key (KEK)"
  type        = string
  default     = "7776000s"  # 90 days

  validation {
    condition     = can(regex("^[0-9]+s$", var.dek_rotation_period))
    error_message = "Duration must be in seconds format (e.g., 7776000s)."
  }
}

variable "dek_authorized_services" {
  description = "List of service accounts authorized for DEK wrap/unwrap operations"
  type        = list(string)
  default     = []
}

# -----------------------------------------------------------------------
# Import Job Configuration (BYOK)
# -----------------------------------------------------------------------

variable "import_jobs" {
  description = "KMS import jobs for Bring Your Own Key (BYOK) scenarios"
  type = map(object({
    keyring            = string
    import_method      = string
    expiration_duration = string
  }))
  default = {}

  validation {
    condition = alltrue([
      for job in var.import_jobs : contains(
        ["RSA_AES_OAEP_3072_SHA1_AES_256", "RSA_AES_OAEP_4096_SHA1_AES_256", "RSA_AES_OAEP_4096_SHA256_AES_256"],
        job.import_method
      )
    ])
    error_message = "import_method must be one of: RSA_AES_OAEP_3072_SHA1_AES_256, RSA_AES_OAEP_4096_SHA1_AES_256, RSA_AES_OAEP_4096_SHA256_AES_256."
  }
}

# -----------------------------------------------------------------------
# Audit Logging Configuration
# -----------------------------------------------------------------------

variable "enable_audit_logging" {
  description = "Enable comprehensive audit logging for KMS operations"
  type        = bool
  default     = true
}

variable "audit_log_sink_destination" {
  description = "Destination for audit log sinks (e.g., pubsub topic, storage bucket, or bigquery dataset)"
  type        = string
  default     = ""
}

variable "audit_pubsub_topic" {
  description = "Pub/Sub topic for KMS audit logs (used when sink destination is empty)"
  type        = string
  default     = "kms-audit-logs"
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
