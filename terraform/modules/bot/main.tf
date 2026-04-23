# Casper Telegram Bot - Cloud Run Terraform Module
# Deploys the Telegram bot as a Cloud Run service

# -----------------------------------------------------------------------
# Locals
# -----------------------------------------------------------------------

locals {
  name = var.name_suffix != "" ? "${var.name_prefix}-${var.name_suffix}" : var.name_prefix
  
  common_labels = merge(var.common_labels, {
    component = "telegram-bot"
    managed-by = "terraform"
  })
}

# -----------------------------------------------------------------------
# Cloud Run Service
# -----------------------------------------------------------------------

resource "google_cloud_run_v2_service" "bot_service" {
  name     = "${local.name}-bot"
  location = var.region
  project  = var.project_id

  labels = local.common_labels

  template {
    service_account = var.service_account_email

    # Container configuration
    containers {
      image = var.container_image

      # Environment variables
      env {
        name  = "NODE_ENV"
        value = var.environment
      }

      env {
        name  = "GOOGLE_CLOUD_PROJECT"
        value = var.project_id
      }

      env {
        name  = "TELEGRAM_BOT_TOKEN"
        value_source {
          secret_key_ref {
            secret  = var.bot_token_secret_name
            version = "latest"
          }
        }
      }

      env {
        name  = "WEBHOOK_URL"
        value = var.webhook_url
      }

      env {
        name  = "WEBHOOK_PATH"
        value = var.webhook_path
      }

      env {
        name  = "TELEGRAM_WEBHOOK_SECRET"
        value_source {
          secret_key_ref {
            secret  = var.webhook_secret_name
            version = "latest"
          }
        }
      }

      env {
        name  = "ADMIN_USER_IDS"
        value_source {
          secret_key_ref {
            secret  = var.admin_user_ids_secret_name
            version = "latest"
          }
        }
      }

      dynamic "env" {
        for_each = var.additional_env_vars
        content {
          name  = env.key
          value = env.value
        }
      }

      dynamic "env" {
        for_each = var.additional_secrets
        content {
          name = env.key
          value_source {
            secret_key_ref {
              secret  = env.value
              version = "latest"
            }
          }
        }
      }

      # Resource limits
      resources {
        limits = {
          cpu    = var.cpu_limit
          memory = var.memory_limit
        }
      }

      # Health check
      liveness_probe {
        http_get {
          path = "/health"
        }
        initial_delay_seconds = 10
        timeout_seconds       = 5
        period_seconds        = 30
        failure_threshold     = 3
      }

    }

    # Scaling configuration
    scaling {
      min_instance_count = var.min_instances
      max_instance_count = var.max_instances
    }

    # VPC connector (optional)
    dynamic "vpc_access" {
      for_each = var.vpc_connector_name != "" ? [1] : []
      content {
        connector = var.vpc_connector_name
        egress    = var.vpc_egress_setting
      }
    }

    # Timeout
    timeout = var.timeout

  }

  # Traffic configuration
  traffic {
    type    = "TRAFFIC_TARGET_ALLOCATION_TYPE_LATEST"
    percent = 100
  }


  depends_on = [
    google_secret_manager_secret_iam_member.bot_token_accessor,
    google_secret_manager_secret_iam_member.webhook_secret_accessor,
    google_secret_manager_secret_iam_member.admin_ids_accessor
  ]
}

# -----------------------------------------------------------------------
# IAM Bindings
# -----------------------------------------------------------------------

# Allow Cloud Run service account to access bot token secret
resource "google_secret_manager_secret_iam_member" "bot_token_accessor" {
  project   = var.project_id
  secret_id = var.bot_token_secret_name
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${var.service_account_email}"
}

# Allow Cloud Run service account to access webhook secret
resource "google_secret_manager_secret_iam_member" "webhook_secret_accessor" {
  project   = var.project_id
  secret_id = var.webhook_secret_name
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${var.service_account_email}"
}

# Allow Cloud Run service account to access admin user IDs secret
resource "google_secret_manager_secret_iam_member" "admin_ids_accessor" {
  project   = var.project_id
  secret_id = var.admin_user_ids_secret_name
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${var.service_account_email}"
}

# -----------------------------------------------------------------------
# Cloud Run IAM - Allow unauthenticated invocations (for webhook)
# -----------------------------------------------------------------------

resource "google_cloud_run_v2_service_iam_member" "webhook_invoker" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.bot_service.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# -----------------------------------------------------------------------
# Logging Configuration
# -----------------------------------------------------------------------

# Log sink for Cloud Run logs
resource "google_logging_project_sink" "bot_logs" {
  count   = var.enable_logging ? 1 : 0
  project = var.project_id
  name    = "${local.name}-bot-logs"

  destination            = "logging.googleapis.com/projects/${var.project_id}/locations/global/buckets/_Default"
  filter                 = "resource.type=\"cloud_run_revision\" resource.labels.service_name=\"${google_cloud_run_v2_service.bot_service.name}\""
  unique_writer_identity = true
}

# -----------------------------------------------------------------------
# Monitoring - Alert Policies
# -----------------------------------------------------------------------

# Alert on high error rate
resource "google_monitoring_alert_policy" "high_error_rate" {
  count   = var.enable_monitoring ? 1 : 0
  project = var.project_id

  display_name = "${local.name} - Bot High Error Rate"
  combiner     = "OR"

  conditions {
    display_name = "Bot Error Rate > 5%"

    condition_threshold {
      filter = "resource.type=\"cloud_run_revision\" AND metric.type=\"run.googleapis.com/request_count\" AND metric.label.response_code!=\"200\""
      duration   = "300s"
      comparison = "COMPARISON_GT"
      threshold_value = 0.05

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_RATE"
        cross_series_reducer = "REDUCE_MEAN"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = var.notification_channels
  user_labels           = local.common_labels
}

# Alert on high latency
resource "google_monitoring_alert_policy" "high_latency" {
  count   = var.enable_monitoring ? 1 : 0
  project = var.project_id

  display_name = "${local.name} - Bot High Latency"
  combiner     = "OR"

  conditions {
    display_name = "Bot p95 Latency > 1s"

    condition_threshold {
      filter = "resource.type=\"cloud_run_revision\" AND metric.type=\"run.googleapis.com/request_latencies\""
      duration   = "300s"
      comparison = "COMPARISON_GT"
      threshold_value = 1000

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_PERCENTILE_95"
        cross_series_reducer = "REDUCE_MEAN"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = var.notification_channels
  user_labels           = local.common_labels
}

# -----------------------------------------------------------------------
# Telegram Webhook Configuration (via HTTP request)
# -----------------------------------------------------------------------

resource "null_resource" "set_telegram_webhook" {
  count = var.set_webhook ? 1 : 0

  triggers = {
    webhook_url = "${var.webhook_url}${var.webhook_path}"
    bot_token_secret = var.bot_token_secret_name
  }

  provisioner "local-exec" {
    command = <<-EOT
      WEBHOOK_URL="${var.webhook_url}${var.webhook_path}"
      SECRET_TOKEN=$(gcloud secrets versions access latest --secret="${var.webhook_secret_name}" --project="${var.project_id}")
      curl -s -X POST "https://api.telegram.org/bot${var.bot_token_for_setup}/setWebhook" \
        -H "Content-Type: application/json" \
        -d "{\"url\": \"$${WEBHOOK_URL}\", \"secret_token\": \"$${SECRET_TOKEN}\", \"allowed_updates\": [\"message\", \"callback_query\"]}"
    EOT
  }

  depends_on = [google_cloud_run_v2_service.bot_service]
}