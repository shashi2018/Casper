# MCP Health Server — Cloud Run + IAM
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
  description = "Container image URL for the mcp-health service"
}

variable "main_service_account_email" {
  type        = string
  description = "Email of the main Casper service account (granted invoker role)"
}

# -----------------------------------------------------------------------
# Service Account
# -----------------------------------------------------------------------

resource "google_service_account" "mcp_health" {
  project      = var.project_id
  account_id   = "mcp-health"
  display_name = "Casper MCP Health Server"
  description  = "Service account for the health MCP server — Firestore read only"
}

# Read-only Firestore access for health_goals and calendar_events collections.
resource "google_project_iam_member" "mcp_health_firestore" {
  project = var.project_id
  role    = "roles/datastore.viewer"
  member  = "serviceAccount:${google_service_account.mcp_health.email}"
}

# -----------------------------------------------------------------------
# Cloud Run Service
# -----------------------------------------------------------------------

resource "google_cloud_run_v2_service" "mcp_health" {
  project  = var.project_id
  name     = "casper-mcp-health"
  location = var.region

  template {
    service_account = google_service_account.mcp_health.email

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

resource "google_cloud_run_v2_service_iam_member" "mcp_health_invoker" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.mcp_health.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${var.main_service_account_email}"
}

# -----------------------------------------------------------------------
# Outputs
# -----------------------------------------------------------------------

output "service_url" {
  value       = google_cloud_run_v2_service.mcp_health.uri
  description = "Base URL for the health MCP server (set as MCP_HEALTH_URL env var)"
}

output "service_account_email" {
  value = google_service_account.mcp_health.email
}
