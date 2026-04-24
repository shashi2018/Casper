# Casper AI Personal Assistant - Cloud Scheduler Jobs
# Proactive layer: morning brief, news brief, meeting brief, anomaly scan

locals {
  # Cloud Run service URL — resolved from the bot module output
  jobs_base_url = module.bot.service_url
}

# ---------------------------------------------------------------------------
# Service account for Cloud Scheduler to invoke Cloud Run
# ---------------------------------------------------------------------------

resource "google_service_account" "scheduler_invoker" {
  project      = var.project_id
  account_id   = "casper-scheduler-invoker"
  display_name = "Casper Cloud Scheduler Invoker"
  description  = "Used by Cloud Scheduler to invoke Cloud Run job endpoints"
}

resource "google_cloud_run_v2_service_iam_member" "scheduler_invoker" {
  project  = var.project_id
  location = var.region
  name     = module.bot.service_name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.scheduler_invoker.email}"
}

# ---------------------------------------------------------------------------
# Scheduled jobs
# ---------------------------------------------------------------------------

resource "google_cloud_scheduler_job" "morning_brief" {
  project     = var.project_id
  region      = var.region
  name        = "casper-morning-brief"
  description = "Daily morning brief — financial, calendar, health summary"
  schedule    = "0 6 * * *"
  time_zone   = "America/New_York"

  retry_config {
    retry_count = 2
  }

  http_target {
    uri         = "${local.jobs_base_url}/jobs/morning-brief"
    http_method = "POST"

    headers = {
      "Content-Type" = "application/json"
    }

    body = base64encode("{}")

    oidc_token {
      service_account_email = google_service_account.scheduler_invoker.email
    }
  }
}

resource "google_cloud_scheduler_job" "news_brief" {
  project     = var.project_id
  region      = var.region
  name        = "casper-news-brief"
  description = "Daily news brief — top stories summary"
  schedule    = "30 7 * * *"
  time_zone   = "America/New_York"

  retry_config {
    retry_count = 2
  }

  http_target {
    uri         = "${local.jobs_base_url}/jobs/news-brief"
    http_method = "POST"

    headers = {
      "Content-Type" = "application/json"
    }

    body = base64encode("{}")

    oidc_token {
      service_account_email = google_service_account.scheduler_invoker.email
    }
  }
}

resource "google_cloud_scheduler_job" "meeting_brief" {
  project     = var.project_id
  region      = var.region
  name        = "casper-meeting-brief"
  description = "Meeting prep brief — fires every 15 min, no-ops when calendar is empty"
  schedule    = "*/15 * * * *"
  time_zone   = "America/New_York"

  retry_config {
    retry_count = 1
  }

  http_target {
    uri         = "${local.jobs_base_url}/jobs/meeting-brief"
    http_method = "POST"

    headers = {
      "Content-Type" = "application/json"
    }

    body = base64encode("{}")

    oidc_token {
      service_account_email = google_service_account.scheduler_invoker.email
    }
  }
}

resource "google_cloud_scheduler_job" "anomaly_scan" {
  project     = var.project_id
  region      = var.region
  name        = "casper-anomaly-scan"
  description = "Periodic financial anomaly scan over last 7 days of Plaid transactions"
  schedule    = "0 */6 * * *"
  time_zone   = "America/New_York"

  retry_config {
    retry_count = 1
  }

  http_target {
    uri         = "${local.jobs_base_url}/jobs/anomaly-scan"
    http_method = "POST"

    headers = {
      "Content-Type" = "application/json"
    }

    body = base64encode("{}")

    oidc_token {
      service_account_email = google_service_account.scheduler_invoker.email
    }
  }
}
