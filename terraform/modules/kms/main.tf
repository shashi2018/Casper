# Casper KMS Module - Main Resources
# Cloud KMS infrastructure for enterprise-grade encryption

# -----------------------------------------------------------------------
# Locals
# -----------------------------------------------------------------------

locals {
  # Resource naming helper
  name = var.name_suffix != "" ? "${var.name_prefix}-${var.name_suffix}" : var.name_prefix

  # Default key ring configurations (used when var.default_key_rings is empty)
  default_key_rings_internal = {
    user-data = {
      name        = "user-data-keyring"
      description = "Key ring for user personal information encryption"
      location    = var.kms_location
      labels = {
        data-classification = "personal"
        compliance          = "gdpr,ccpa"
      }
    }
    financial-data = {
      name        = "financial-data-keyring"
      description = "Key ring for payment and financial data encryption"
      location    = var.kms_location
      labels = {
        data-classification = "financial"
        compliance          = "pci-dss,sox"
      }
    }
    api-keys = {
      name        = "api-keys-keyring"
      description = "Key ring for API keys and service credentials encryption"
      location    = var.kms_location
      labels = {
        data-classification = "credentials"
        compliance          = "soc2"
      }
    }
  }

  # Combined key ring configuration - use defaults if var.default_key_rings is empty
  all_key_rings = merge(
    length(var.default_key_rings) > 0 ? var.default_key_rings : local.default_key_rings_internal,
    var.custom_key_rings
  )

  # Flatten key configurations for iteration
  all_keys = flatten([
    for keyring_key, keyring in local.all_key_rings : [
      for key_key, key_config in lookup(var.crypto_keys, keyring_key, {}) : {
        keyring_key  = keyring_key
        keyring_name = keyring.name
        key_key      = key_key
        key_config   = key_config
      }
    ]
  ])

  # Default crypto key names for reference:
  #   user-data:      user-pii-key       (algorithm: google_symmetric_encryption / GOOGLE_SYMMETRIC_ENCRYPTION)
  #   financial-data: payment-key
  #   api-keys:       api-credential-key
}

# -----------------------------------------------------------------------
# KMS Key Rings
# -----------------------------------------------------------------------

# Create key rings for different data classifications
resource "google_kms_key_ring" "key_rings" {
  for_each = local.all_key_rings

  project  = var.project_id
  name     = "${local.name}-${each.value.name}"
  location = each.value.location

}

# -----------------------------------------------------------------------
# Crypto Keys with Automatic Rotation
# -----------------------------------------------------------------------

# Create crypto keys for each key ring
resource "google_kms_crypto_key" "crypto_keys" {
  for_each = {
    for key in local.all_keys : "${key.keyring_key}-${key.key_key}" => key
  }

  name            = "${local.name}-${each.value.key_key}"
  key_ring        = google_kms_key_ring.key_rings[each.value.keyring_key].id
  purpose         = each.value.key_config.purpose

  # Automatic key rotation
  rotation_period = each.value.key_config.rotation_period
  destroy_scheduled_duration = each.value.key_config.destroy_scheduled_duration

  # Key version template for new versions
  dynamic "version_template" {
    for_each = each.value.key_config.algorithm != null ? [1] : []
    content {
      algorithm        = each.value.key_config.algorithm
      protection_level = each.value.key_config.protection_level
    }
  }

  labels = merge(var.common_labels, {
    key-purpose    = lower(replace(each.value.key_config.purpose, "_", "-"))
    data-classification = lookup(local.all_key_rings[each.value.keyring_key].labels, "data-classification", "general")
    managed-by     = "terraform"
  })

  lifecycle {
    prevent_destroy = true
  }
}

# -----------------------------------------------------------------------
# Key Version Management
# -----------------------------------------------------------------------


# -----------------------------------------------------------------------
# IAM Bindings for Key Access
# -----------------------------------------------------------------------

# Key ring level IAM bindings
resource "google_kms_key_ring_iam_member" "key_ring_viewers" {
  for_each = var.key_ring_viewers

  key_ring_id = google_kms_key_ring.key_rings[each.value.keyring].id
  role        = "roles/cloudkms.viewer"
  member      = each.value.member

  dynamic "condition" {
    for_each = each.value.condition_title != null ? [1] : []
    content {
      title      = each.value.condition_title
      expression = each.value.condition_expression
    }
  }
}

# Crypto key level IAM bindings for encrypt/decrypt
resource "google_kms_crypto_key_iam_member" "crypto_key_encryptors" {
  for_each = var.crypto_key_encryptors

  crypto_key_id = google_kms_crypto_key.crypto_keys["${each.value.keyring}-${each.value.key}"].id
  role          = "roles/cloudkms.cryptoKeyEncrypter"
  member        = each.value.member

  dynamic "condition" {
    for_each = each.value.condition_title != null ? [1] : []
    content {
      title      = each.value.condition_title
      expression = each.value.condition_expression
    }
  }
}

# Crypto key level IAM bindings for decrypt
resource "google_kms_crypto_key_iam_member" "crypto_key_decrypters" {
  for_each = var.crypto_key_decrypters

  crypto_key_id = google_kms_crypto_key.crypto_keys["${each.value.keyring}-${each.value.key}"].id
  role          = "roles/cloudkms.cryptoKeyDecrypter"
  member        = each.value.member

  dynamic "condition" {
    for_each = each.value.condition_title != null ? [1] : []
    content {
      title      = each.value.condition_title
      expression = each.value.condition_expression
    }
  }
}

# Crypto key level IAM bindings for admin
resource "google_kms_crypto_key_iam_member" "crypto_key_admins" {
  for_each = var.crypto_key_admins

  crypto_key_id = google_kms_crypto_key.crypto_keys["${each.value.keyring}-${each.value.key}"].id
  role          = "roles/cloudkms.admin"
  member        = each.value.member

  dynamic "condition" {
    for_each = each.value.condition_title != null ? [1] : []
    content {
      title      = each.value.condition_title
      expression = each.value.condition_expression
    }
  }
}

# -----------------------------------------------------------------------
# Key Access Logging
# -----------------------------------------------------------------------

# Log sink for KMS audit logs
resource "google_logging_project_sink" "kms_audit_sink" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}-kms-audit-sink"

  destination            = var.audit_log_sink_destination != "" ? var.audit_log_sink_destination : "pubsub.googleapis.com/projects/${var.project_id}/topics/${var.audit_pubsub_topic}"
  filter                 = "protoPayload.serviceName=\"cloudkms.googleapis.com\""
  unique_writer_identity = true
}

# Grant log writer permissions to the sink
resource "google_project_iam_member" "kms_audit_sink_writer" {
  count   = var.enable_audit_logging && var.audit_log_sink_destination == "" ? 1 : 0
  project = var.project_id
  role    = "roles/pubsub.publisher"
  member  = google_logging_project_sink.kms_audit_sink[0].writer_identity
}

# -----------------------------------------------------------------------
# Security Monitoring - Log-based Metrics
# -----------------------------------------------------------------------

# Log-based metric for key creation
resource "google_logging_metric" "key_creation" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/kms/key_creation"
  filter  = "protoPayload.serviceName=\"cloudkms.googleapis.com\" protoPayload.methodName=\"CreateCryptoKey\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "key_ring"
      value_type  = "STRING"
      description = "The key ring where the key was created"
    }
  }

  label_extractors = {
    "key_ring" = "REGEXP_EXTRACT(protoPayload.resourceName, \"keyRings/([^/]+)\")"
  }
}

# Log-based metric for key rotation
resource "google_logging_metric" "key_rotation" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/kms/key_rotation"
  filter  = "protoPayload.serviceName=\"cloudkms.googleapis.com\" protoPayload.methodName=\"RotateCryptoKeyVersion\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "crypto_key"
      value_type  = "STRING"
      description = "The crypto key that was rotated"
    }
  }

  label_extractors = {
    "crypto_key" = "REGEXP_EXTRACT(protoPayload.resourceName, \"cryptoKeys/([^/]+)\")"
  }
}

# Log-based metric for key destruction
resource "google_logging_metric" "key_destruction" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/kms/key_destruction"
  filter  = "protoPayload.serviceName=\"cloudkms.googleapis.com\" protoPayload.methodName=\"DestroyCryptoKeyVersion\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "crypto_key"
      value_type  = "STRING"
      description = "The crypto key version that was destroyed"
    }
  }

  label_extractors = {
    "crypto_key" = "REGEXP_EXTRACT(protoPayload.resourceName, \"cryptoKeys/([^/]+)/cryptoKeyVersions/([^/]+)\")"
  }
}

# Log-based metric for encryption operations
resource "google_logging_metric" "encryption_operations" {
  count   = var.enable_audit_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}/kms/encryption_operations"
  filter  = "protoPayload.serviceName=\"cloudkms.googleapis.com\" (protoPayload.methodName=\"Encrypt\" OR protoPayload.methodName=\"Decrypt\")"

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
    labels {
      key         = "operation"
      value_type  = "STRING"
      description = "The type of operation (Encrypt or Decrypt)"
    }
    labels {
      key         = "crypto_key"
      value_type  = "STRING"
      description = "The crypto key used in the operation"
    }
  }

  label_extractors = {
    "operation"  = "REGEXP_EXTRACT(protoPayload.methodName, \"(Encrypt|Decrypt)\")"
    "crypto_key" = "REGEXP_EXTRACT(protoPayload.resourceName, \"cryptoKeys/([^/]+)\")"
  }
}

# -----------------------------------------------------------------------
# Envelope Encryption Configuration
# -----------------------------------------------------------------------

# Data Encryption Key (DEK) configuration
# Note: DEKs are typically generated at runtime by the application
# This section provides the infrastructure for envelope encryption patterns

# Key ring for DEK wrapping keys (KEK - Key Encryption Keys)
resource "google_kms_key_ring" "dek_keyring" {
  count = var.enable_envelope_encryption ? 1 : 0

  project  = var.project_id
  name     = "${local.name}-dek-keyring"
  location = var.kms_location

}

# KEK for wrapping DEKs
resource "google_kms_crypto_key" "dek_kek" {
  count = var.enable_envelope_encryption ? 1 : 0

  name            = "${local.name}-dek-kek"
  key_ring        = google_kms_key_ring.dek_keyring[0].id
  purpose         = "ENCRYPT_DECRYPT"

  rotation_period = var.dek_rotation_period
  destroy_scheduled_duration = var.key_destroy_scheduled_duration

  version_template {
    algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
    protection_level = "SOFTWARE"
  }


  lifecycle {
    prevent_destroy = true
  }
}

# IAM for DEK operations - service accounts that can wrap/unwrap DEKs
resource "google_kms_crypto_key_iam_member" "dek_kek_users" {
  for_each = var.enable_envelope_encryption ? toset(var.dek_authorized_services) : toset([])

  crypto_key_id = google_kms_crypto_key.dek_kek[0].id
  role          = "roles/cloudkms.cryptoKeyEncrypterDecrypter"
  member        = each.value
}
