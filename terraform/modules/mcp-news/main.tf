# MCP News Server — Cloud Run + IAM
# NOT wired into terraform/main.tf yet: hold for cost review before activating.

variable "project_id" {
  type        = string
  description = "GCP project ID"
}

variable "region" {
  type        = string
  default     = "us-central1"
  description = "Cloud Run region"
}

variable "image" {
  type        = string
  description = "Container image URL for the mcp-news service"
}

variable "main_service_account_email" {
  type        = string
  description = "Email of the main Casper service account (granted invoker role)"
}

# -----------------------------------------------------------------------
# Service Account
# -----------------------------------------------------------------------

resource "google_service_account" "mcp_news" {
  project      = var.project_id
  account_id   = "mcp-news"
  display_name = "Casper MCP News Server"
  description  = "Service account for the news MCP server — Firestore read only"
}

# Read-only Firestore access for news_articles collection.
resource "google_project_iam_member" "mcp_news_firestore" {
  project = var.project_id
  role    = "roles/datastore.viewer"
  member  = "serviceAccount:${google_service_account.mcp_news.email}"
}

# -----------------------------------------------------------------------
# Cloud Run Service
# -----------------------------------------------------------------------

resource "google_cloud_run_v2_service" "mcp_news" {
  project  = var.project_id
  name     = "casper-mcp-news"
  location = var.region

  template {
    service_account = google_service_account.mcp_news.email

    containers {
      image = var.image

      env {
        name  = "GOOGLE_CLOUD_PROJECT"
        value = var.project_id
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }
    }

    scaling {
      min_instance_count = 0
      max_instance_count = 2
    }
  }

  ingress = "INGRESS_TRAFFIC_INTERNAL_ONLY"
}

resource "google_cloud_run_v2_service_iam_member" "mcp_news_invoker" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.mcp_news.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${var.main_service_account_email}"
}

# -----------------------------------------------------------------------
# Outputs
# -----------------------------------------------------------------------

output "service_url" {
  value       = google_cloud_run_v2_service.mcp_news.uri
  description = "Base URL for the news MCP server (set as MCP_NEWS_URL env var)"
}

output "service_account_email" {
  value = google_service_account.mcp_news.email
}
