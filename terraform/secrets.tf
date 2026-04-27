# Casper AI Personal Assistant - Secret Manager Configuration
# Uses the modular Secret Manager module for secure credential management

# -----------------------------------------------------------------------
# Locals for Secret Manager Module Configuration
# -----------------------------------------------------------------------

locals {
  # Custom secrets for the application
  custom_secrets = {
    # Example: Add custom secrets as needed
    # jwt-signing-key = {
    #   name        = "jwt-signing-key"
    #   description = "JWT token signing key for authentication"
    #   labels = {
    #     secret-type = "signing"
    #   }
    #   rotation_period = "2592000s"  # 30 days
    # }
  }

  # IAM bindings for secret access
  secret_accessors = {
    api-gateway-db-access = {
      secret = "database-credentials"
      member = "serviceAccount:casper-${var.environment}-api-gateway@${var.project_id}.iam.gserviceaccount.com"
    }
    data-pipeline-db-access = {
      secret = "database-credentials"
      member = "serviceAccount:casper-${var.environment}-data-pipeline@${var.project_id}.iam.gserviceaccount.com"
    }
    api-gateway-api-keys-access = {
      secret = "api-keys"
      member = "serviceAccount:casper-${var.environment}-api-gateway@${var.project_id}.iam.gserviceaccount.com"
    }
    ml-service-encryption-access = {
      secret = "encryption-keys"
      member = "serviceAccount:casper-${var.environment}-ml-service@${var.project_id}.iam.gserviceaccount.com"
    }
  }

  # IAM bindings for secret viewing (read metadata but not values)
  secret_viewers = {
    monitoring-secret-viewer = {
      secret = "database-credentials"
      member = "serviceAccount:casper-${var.environment}-monitoring@${var.project_id}.iam.gserviceaccount.com"
    }
  }
}

# -----------------------------------------------------------------------
# Bot-Specific Secrets (referenced by the bot module)
# -----------------------------------------------------------------------

resource "google_secret_manager_secret" "telegram_bot_token" {
  secret_id = "casper-telegram-bot-token"
  project   = var.project_id

  replication {
    auto {}
  }

  labels = merge(local.common_labels, { secret-type = "bot-token" })

  depends_on = [google_project_service.casper_apis]
}

resource "google_secret_manager_secret" "webhook_secret_token" {
  secret_id = "casper-webhook-secret-token"
  project   = var.project_id

  replication {
    auto {}
  }

  labels = merge(local.common_labels, { secret-type = "webhook" })

  depends_on = [google_project_service.casper_apis]
}

resource "google_secret_manager_secret" "admin_user_ids" {
  secret_id = "casper-admin-user-ids"
  project   = var.project_id

  replication {
    auto {}
  }

  labels = merge(local.common_labels, { secret-type = "admin" })

  depends_on = [google_project_service.casper_apis]
}

# Pi-pairing flow secrets (Task 9.5).
# - shortcut_secret: gates POST /api/device/generate-code via the X-Casper-Secret
#   header (also used by the iOS Shortcut endpoint).
# - device_jwt_signing_key: HS256 signing key for the device JWT issued at
#   POST /api/device/pair and verified by the /voice WebSocket.
#
# This file declares the secret containers only. Versions (the actual values)
# are added out-of-band — see the operator notes in plans/phase-11-prep.md
# Task 9.5. Secret values must NEVER live in Terraform state.

resource "google_secret_manager_secret" "shortcut_secret" {
  secret_id = "casper-shortcut-secret"
  project   = var.project_id

  replication {
    auto {}
  }

  labels = merge(local.common_labels, { secret-type = "shortcut-gate" })

  depends_on = [google_project_service.casper_apis]
}

resource "google_secret_manager_secret" "device_jwt_signing_key" {
  secret_id = "casper-device-jwt-secret"
  project   = var.project_id

  replication {
    auto {}
  }

  labels = merge(local.common_labels, { secret-type = "device-jwt" })

  depends_on = [google_project_service.casper_apis]
}

# -----------------------------------------------------------------------
# Secret Manager Module
# -----------------------------------------------------------------------

module "secrets" {
  source = "./modules/secrets"

  project_id  = var.project_id
  environment = var.environment

  # Custom secrets
  custom_secrets = local.custom_secrets

  # Secret rotation configuration
  # SM service agent SA (service-380451803469@gcp-sa-secretmanager.iam.gserviceaccount.com)
  # has been created and granted pubsub.publisher on the billing-alerts topic.
  enable_rotation             = true
  rotation_notification_topic = "projects/${var.project_id}/topics/billing-alerts"
  rotation_period             = "7776000s"  # 90 days
  enable_version_expiration = true
  default_secret_ttl        = "7776000s"  # 90 days
  prevent_secret_destruction = true

  # IAM bindings
  secret_accessors = local.secret_accessors
  secret_viewers   = local.secret_viewers

  # Audit logging
  enable_audit_logging = true

  # Naming
  name_prefix = "casper"
  name_suffix = var.environment

  # Labels
  common_labels = local.common_labels

  # Dependencies
  depends_on = [module.kms]
}
