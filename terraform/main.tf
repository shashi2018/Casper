# Casper AI Personal Assistant - GCP Project Setup
# Main Terraform Configuration

locals {
  project_id   = var.project_id
  project_name = var.project_name
  environment  = var.environment
  region       = var.region
  zone         = var.zone

  common_labels = {
    project     = "casper"
    environment = var.environment
    managed-by  = "terraform"
    application = "ai-assistant"
  }
}

# -----------------------------------------------------------------------
# Project Creation
# -----------------------------------------------------------------------

resource "google_project" "casper_project" {
  name            = local.project_name
  project_id      = local.project_id
  billing_account = var.billing_account
  org_id          = var.organization_id

  labels = local.common_labels

  # Prevent accidental deletion
  deletion_policy = "PREVENT"
}

# -----------------------------------------------------------------------
# Enable Required APIs
# -----------------------------------------------------------------------

resource "google_project_service" "casper_apis" {
  for_each                   = toset(var.enable_apis)
  project                    = google_project.casper_project.project_id
  service                    = each.value
  disable_on_destroy         = false
  disable_dependent_services = false
}

# -----------------------------------------------------------------------
# Billing Budget & Alerts
# -----------------------------------------------------------------------

resource "google_billing_budget" "casper_budget" {
  billing_account = var.billing_account
  display_name    = "Casper AI Assistant - Monthly Budget"

  budget_filter {
    projects = ["projects/${google_project.casper_project.project_id}"]
  }

  amount {
    specified_amount {
      units = tostring(var.billing_alert_amount)
    }
  }

  threshold_rules {
    threshold_percent = 0.5
    spend_basis       = "CURRENT_SPEND"
  }

  threshold_rules {
    threshold_percent = 0.75
    spend_basis       = "CURRENT_SPEND"
  }

  threshold_rules {
    threshold_percent = 0.9
    spend_basis       = "CURRENT_SPEND"
  }

  threshold_rules {
    threshold_percent = 1.0
    spend_basis       = "CURRENT_SPEND"
  }

  all_updates_rule {
    pubsub_topic = google_pubsub_topic.billing_alerts.id
  }

  depends_on = [google_project_service.casper_apis]
}

# -----------------------------------------------------------------------
# Pub/Sub Topic for Billing Alerts
# -----------------------------------------------------------------------

resource "google_pubsub_topic" "billing_alerts" {
  name    = var.alert_pubsub_topic
  project = google_project.casper_project.project_id

  labels = local.common_labels
}

# -----------------------------------------------------------------------
# Cloud Monitoring - Uptime Check & Alert Policy
# -----------------------------------------------------------------------

resource "google_monitoring_notification_channel" "email_alert" {
  count        = var.alert_email != "" ? 1 : 0
  project      = google_project.casper_project.project_id
  display_name = "Casper Email Alert Channel"
  type         = "email"

  labels = {
    email_address = var.alert_email
  }
}

resource "google_monitoring_alert_policy" "high_error_rate" {
  project      = google_project.casper_project.project_id
  display_name = "Casper - High Error Rate Alert"
  combiner     = "OR"

  conditions {
    display_name = "Cloud Run High Error Rate"

    condition_threshold {
      filter          = "resource.type=\"cloud_run_revision\" AND metric.type=\"run.googleapis.com/request_count\" AND metric.label.response_code_class!=\"2xx\""
      duration        = "300s"
      comparison      = "COMPARISON_GT"
      threshold_value = 10

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_RATE"
        cross_series_reducer = "REDUCE_SUM"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = length(google_monitoring_notification_channel.email_alert) > 0 ? [google_monitoring_notification_channel.email_alert[0].name] : []

  user_labels = local.common_labels
}

resource "google_monitoring_alert_policy" "high_latency" {
  project      = google_project.casper_project.project_id
  display_name = "Casper - High API Latency Alert"
  combiner     = "OR"

  conditions {
    display_name = "Cloud Run High Latency"

    condition_threshold {
      filter          = "resource.type=\"cloud_run_revision\" AND metric.type=\"run.googleapis.com/request_latencies\""
      duration        = "300s"
      comparison      = "COMPARISON_GT"
      threshold_value = 500

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_PERCENTILE_99"
        cross_series_reducer = "REDUCE_MEAN"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = length(google_monitoring_notification_channel.email_alert) > 0 ? [google_monitoring_notification_channel.email_alert[0].name] : []

  user_labels = local.common_labels
}

# -----------------------------------------------------------------------
# Cloud Monitoring - Custom Dashboard
# -----------------------------------------------------------------------

resource "google_monitoring_dashboard" "casper_dashboard" {
  project = google_project.casper_project.project_id

  dashboard_json = jsonencode({
    displayName = "Casper AI Assistant - Overview"
    labels      = local.common_labels
    gridLayout = {
      columns = 2
      widgets = [
        {
          title = "API Request Count"
          xyChart = {
            dataSets = [{
              timeSeriesQuery = {
                timeSeriesFilter = {
                  filter = "resource.type=\"global\" metric.type=\"serviceruntime.googleapis.com/api/request_count\""
                  aggregation = {
                    alignmentPeriod    = "300s"
                    perSeriesAligner   = "ALIGN_RATE"
                    crossSeriesReducer = "REDUCE_SUM"
                  }
                }
              }
            }]
            chartOptions = {
              mode = "COLOR"
            }
          }
        },
        {
          title = "API Latency (p95)"
          xyChart = {
            dataSets = [{
              timeSeriesQuery = {
                timeSeriesFilter = {
                  filter = "resource.type=\"global\" metric.type=\"serviceruntime.googleapis.com/api/request_latencies\""
                  aggregation = {
                    alignmentPeriod    = "300s"
                    perSeriesAligner   = "ALIGN_PERCENTILE_95"
                    crossSeriesReducer = "REDUCE_MEAN"
                  }
                }
              }
            }]
            chartOptions = {
              mode = "COLOR"
            }
          }
        },
        {
          title = "Budget Status"
          xyChart = {
            dataSets = [{
              timeSeriesQuery = {
                timeSeriesFilter = {
                  filter = "resource.type=\"billing_account\" metric.type=\"billing.googleapis.com/budget/alert\""
                  aggregation = {
                    alignmentPeriod    = "60s"
                    perSeriesAligner   = "ALIGN_MEAN"
                    crossSeriesReducer = "REDUCE_MEAN"
                  }
                }
              }
            }]
            chartOptions = {
              mode = "COLOR"
            }
          }
        },
        {
          title = "Error Rate"
          xyChart = {
            dataSets = [{
              timeSeriesQuery = {
                timeSeriesFilter = {
                  filter = "resource.type=\"global\" metric.type=\"serviceruntime.googleapis.com/api/request_count\" metric.label.response_code!=\"0\""
                  aggregation = {
                    alignmentPeriod    = "300s"
                    perSeriesAligner   = "ALIGN_RATE"
                    crossSeriesReducer = "REDUCE_SUM"
                  }
                }
              }
            }]
            chartOptions = {
              mode = "COLOR"
            }
          }
        }
      ]
    }
  })
}

# -----------------------------------------------------------------------
# KMS Module
# -----------------------------------------------------------------------

module "kms" {
  source      = "./modules/kms"
  project_id  = local.project_id
  environment = local.environment

  common_labels = local.common_labels

  depends_on = [google_project_service.casper_apis]
}

# -----------------------------------------------------------------------
# Secrets Module
# -----------------------------------------------------------------------

module "secrets" {
  source      = "./modules/secrets"
  project_id  = local.project_id
  environment = local.environment

  depends_on = [google_project_service.casper_apis]
}

# -----------------------------------------------------------------------
# Outputs moved to outputs.tf to avoid duplication
# -----------------------------------------------------------------------
