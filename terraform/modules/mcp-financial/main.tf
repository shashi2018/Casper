# MCP Financial Server — Cloud Run + IAM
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
  description = "Container image URL for the mcp-financial service"
}

variable "main_service_account_email" {
  type        = string
  description = "Email of the main Casper service account (granted invoker role)"
}

# -----------------------------------------------------------------------
# Service Account
# -----------------------------------------------------------------------

resource "google_service_account" "mcp_financial" {
  project      = var.project_id
  account_id   = "mcp-financial"
  display_name = "Casper MCP Financial Server"
  description  = "Service account for the financial MCP server — Firestore read + Secret Manager accessor"
}

# Firestore read access (datastore.user covers Firestore in Datastore mode;
# for native Firestore the closest predefined role is roles/datastore.user)
resource "google_project_iam_member" "mcp_financial_firestore" {
  project = var.project_id
  role    = "roles/datastore.user"
  member  = "serviceAccount:${google_service_account.mcp_financial.email}"
}

resource "google_project_iam_member" "mcp_financial_secret_accessor" {
  project = var.project_id
  role    = "roles/secretmanager.secretAccessor"
  member  = "serviceAccount:${google_service_account.mcp_financial.email}"
}

# -----------------------------------------------------------------------
# Cloud Run Service
# -----------------------------------------------------------------------

resource "google_cloud_run_v2_service" "mcp_financial" {
  project  = var.project_id
  name     = "casper-mcp-financial"
  location = var.region

  template {
    service_account = google_service_account.mcp_financial.email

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

  # Internal traffic only — not publicly reachable
  ingress = "INGRESS_TRAFFIC_INTERNAL_ONLY"
}

# Allow the main Casper service account to invoke this Cloud Run service
resource "google_cloud_run_v2_service_iam_member" "invoker" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.mcp_financial.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${var.main_service_account_email}"
}

# -----------------------------------------------------------------------
# Outputs
# -----------------------------------------------------------------------

output "service_url" {
  value       = google_cloud_run_v2_service.mcp_financial.uri
  description = "Base URL for the financial MCP server (set as MCP_FINANCIAL_URL env var)"
}

output "service_account_email" {
  value = google_service_account.mcp_financial.email
}
