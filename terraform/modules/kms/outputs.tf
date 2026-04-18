# Casper KMS Module - Outputs
# Output values for the KMS module

# -----------------------------------------------------------------------
# Key Ring Outputs
# -----------------------------------------------------------------------

output "key_rings" {
  description = "Map of created KMS key rings with their IDs and self-links"
  value = {
    for key, keyring in google_kms_key_ring.key_rings : key => {
      id         = keyring.id
      name       = keyring.name
      location   = keyring.location
    }
  }
}

output "key_ring_ids" {
  description = "Map of key ring IDs for use in other modules"
  value = {
    for key, keyring in google_kms_key_ring.key_rings : key => keyring.id
  }
}

# -----------------------------------------------------------------------
# Crypto Key Outputs
# -----------------------------------------------------------------------

output "crypto_keys" {
  description = "Map of created crypto keys with their details"
  value = {
    for key, crypto_key in google_kms_crypto_key.crypto_keys : key => {
      id               = crypto_key.id
      name             = crypto_key.name
      key_ring         = crypto_key.key_ring
      purpose          = crypto_key.purpose
      rotation_period  = crypto_key.rotation_period
    }
  }
}

output "crypto_key_ids" {
  description = "Map of crypto key IDs for use in other modules"
  value = {
    for key, crypto_key in google_kms_crypto_key.crypto_keys : key => crypto_key.id
  }
}

output "crypto_key_self_links" {
  description = "Map of crypto key names (self_link not available in provider v5)"
  value = {
    for key, crypto_key in google_kms_crypto_key.crypto_keys : key => crypto_key.name
  }
}

# -----------------------------------------------------------------------
# Envelope Encryption Outputs
# -----------------------------------------------------------------------

output "dek_keyring_id" {
  description = "The ID of the DEK key ring (if envelope encryption is enabled)"
  value       = var.enable_envelope_encryption ? google_kms_key_ring.dek_keyring[0].id : null
}

output "dek_kek_id" {
  description = "The ID of the DEK Key Encryption Key (if envelope encryption is enabled)"
  value       = var.enable_envelope_encryption ? google_kms_crypto_key.dek_kek[0].id : null
}

output "dek_kek_self_link" {
  description = "The name of the DEK Key Encryption Key (if envelope encryption is enabled)"
  value       = var.enable_envelope_encryption ? google_kms_crypto_key.dek_kek[0].name : null
}

# Import jobs removed (google_kms_import_job not supported in provider v5)

# -----------------------------------------------------------------------
# Audit Logging Outputs
# -----------------------------------------------------------------------

output "audit_log_sink" {
  description = "The logging sink for KMS audit logs"
  value       = var.enable_audit_logging ? google_logging_project_sink.kms_audit_sink[0].name : null
}

output "audit_log_sink_writer_identity" {
  description = "The writer identity for the KMS audit log sink"
  value       = var.enable_audit_logging ? google_logging_project_sink.kms_audit_sink[0].writer_identity : null
}

output "log_based_metrics" {
  description = "Map of created log-based metrics for KMS security monitoring"
  value = var.enable_audit_logging ? {
    key_creation         = google_logging_metric.key_creation[0].name
    key_rotation         = google_logging_metric.key_rotation[0].name
    key_destruction      = google_logging_metric.key_destruction[0].name
    encryption_operations = google_logging_metric.encryption_operations[0].name
  } : {}
}

# -----------------------------------------------------------------------
# Security Monitoring Outputs
# -----------------------------------------------------------------------

output "security_metrics" {
  description = "Security-related log-based metrics for KMS monitoring"
  value = var.enable_audit_logging ? {
    key_creation         = google_logging_metric.key_creation[0].name
    key_rotation         = google_logging_metric.key_rotation[0].name
    key_destruction      = google_logging_metric.key_destruction[0].name
    encryption_operations = google_logging_metric.encryption_operations[0].name
  } : {}
}

# -----------------------------------------------------------------------
# Configuration Outputs
# -----------------------------------------------------------------------

output "key_rotation_enabled" {
  description = "Whether automatic key rotation is enabled"
  value       = var.enable_auto_rotation
}

output "default_rotation_period_days" {
  description = "The default key rotation period in days"
  value       = var.default_rotation_period_days
}

output "envelope_encryption_enabled" {
  description = "Whether envelope encryption is enabled"
  value       = var.enable_envelope_encryption
}
