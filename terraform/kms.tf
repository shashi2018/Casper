# Casper AI Personal Assistant - KMS Configuration
# Uses the modular KMS module for comprehensive key management

# -----------------------------------------------------------------------
# Locals for KMS Module Configuration
# -----------------------------------------------------------------------

locals {
  # Custom key rings for additional data classifications
  custom_key_rings = {
    # Example: Add custom key rings as needed
    # ml-models = {
    #   name        = "ml-models-keyring"
    #   description = "Key ring for ML model encryption"
    #   location    = var.kms_location
    #   labels = {
    #     data-classification = "ml-models"
    #     compliance          = "internal"
    #   }
    # }
  }

  # Crypto keys organized by key ring
  crypto_keys = {
    user-data = {
      user-pii-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "SOFTWARE"
        rotation_period  = "7776000s"  # 90 days
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
        labels = {
          purpose = "pii-encryption"
        }
      }
      user-session-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "SOFTWARE"
        rotation_period  = "2592000s"  # 30 days
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
        labels = {
          purpose = "session-encryption"
        }
      }
    }
    financial-data = {
      payment-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "SOFTWARE"
        rotation_period  = "7776000s"  # 90 days
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
        labels = {
          purpose = "payment-encryption"
        }
      }
      transaction-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "SOFTWARE"
        rotation_period  = "7776000s"  # 90 days
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
        labels = {
          purpose = "transaction-encryption"
        }
      }
    }
    api-keys = {
      api-credential-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "SOFTWARE"
        rotation_period  = "7776000s"  # 90 days
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
        labels = {
          purpose = "api-credential-encryption"
        }
      }
      oauth-signing-key = {
        purpose          = "ENCRYPT_DECRYPT"
        protection_level = "SOFTWARE"
        rotation_period  = "2592000s"  # 30 days
        algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
        labels = {
          purpose = "oauth-signing"
        }
      }
    }
    # Bigtable encryption key - REMOVED
    # Bigtable has been removed to reduce costs ($468/month savings)
    # All data is now stored in Firestore with built-in encryption
  }

  # IAM bindings for KMS keys
  # These will be populated based on service accounts created by the IAM module
  crypto_key_decrypters = {
    api-gateway-user-data-decrypt = {
      keyring = "user-data"
      key     = "user-pii-key"
      member  = "serviceAccount:casper-${var.environment}-api-gateway@${var.project_id}.iam.gserviceaccount.com"
    }
    data-pipeline-financial-decrypt = {
      keyring = "financial-data"
      key     = "payment-key"
      member  = "serviceAccount:casper-${var.environment}-data-pipeline@${var.project_id}.iam.gserviceaccount.com"
    }
  }

  crypto_key_encryptors = {
    api-gateway-user-data-encrypt = {
      keyring = "user-data"
      key     = "user-pii-key"
      member  = "serviceAccount:casper-${var.environment}-api-gateway@${var.project_id}.iam.gserviceaccount.com"
    }
    data-pipeline-financial-encrypt = {
      keyring = "financial-data"
      key     = "payment-key"
      member  = "serviceAccount:casper-${var.environment}-data-pipeline@${var.project_id}.iam.gserviceaccount.com"
    }
  }

  # DEK authorized services for envelope encryption
  dek_authorized_services = [
    "serviceAccount:casper-${var.environment}-api-gateway@${var.project_id}.iam.gserviceaccount.com",
    "serviceAccount:casper-${var.environment}-data-pipeline@${var.project_id}.iam.gserviceaccount.com",
    "serviceAccount:casper-${var.environment}-ml-service@${var.project_id}.iam.gserviceaccount.com",
  ]
}

# -----------------------------------------------------------------------
# Pub/Sub Topic for KMS Audit Logs
# -----------------------------------------------------------------------

resource "google_pubsub_topic" "kms_audit_logs" {
  name    = "kms-audit-logs"
  project = var.project_id

  labels = local.common_labels

  depends_on = [google_project_service.casper_apis]
}

# -----------------------------------------------------------------------
# KMS Module
# -----------------------------------------------------------------------

module "kms" {
  source = "./modules/kms"

  project_id  = var.project_id
  environment = var.environment

  # KMS location
  kms_location = var.kms_location

  # Key ring configuration
  custom_key_rings = local.custom_key_rings
  crypto_keys      = local.crypto_keys

  # Key rotation configuration
  enable_auto_rotation         = true
  default_rotation_period_days = 90
  prevent_key_destruction      = true
  key_destroy_scheduled_duration = "86400s"  # 1 day

  # Envelope encryption
  enable_envelope_encryption = true
  dek_rotation_period        = "7776000s"  # 90 days
  dek_authorized_services    = local.dek_authorized_services

  # IAM bindings
  crypto_key_decrypters = local.crypto_key_decrypters
  crypto_key_encryptors = local.crypto_key_encryptors

  # Audit logging
  enable_audit_logging = true

  # Naming
  name_prefix = "casper"
  name_suffix = var.environment

  # Labels
  common_labels = local.common_labels

  depends_on = [module.iam, google_pubsub_topic.kms_audit_logs]
}
