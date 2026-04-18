/**
 * Casper Vertex AI Infrastructure - Terraform Module
 * 
 * Terraform configuration for Vertex AI resources including:
 * - Vertex AI API enablement
 * - Feature Store
 * - Model registry storage
 * - Service accounts and IAM
 * - Cloud Storage buckets for artifacts
 * - BigQuery datasets for ML data
 * 
 * @module terraform/modules/vertex-ai
 */

variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region for Vertex AI resources"
  type        = string
  default     = "us-central1"
}

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
  default     = "dev"
}

variable "enable_feature_store" {
  description = "Whether to create Vertex AI Feature Store"
  type        = bool
  default     = true
}

variable "feature_store_online_serving_nodes" {
  description = "Number of online serving nodes for Feature Store"
  type        = number
  default     = 1
}

variable "pipeline_artifacts_bucket" {
  description = "GCS bucket name for pipeline artifacts"
  type        = string
  default     = ""
}

variable "ml_bigquery_dataset_id" {
  description = "BigQuery dataset ID for ML data"
  type        = string
  default     = "casper_ml_data"
}

variable "kms_key_ring_id" {
  description = "KMS key ring ID for encrypting ML data"
  type        = string
  default     = ""
}

locals {
  name_prefix = "casper-${var.environment}"
  
  # Service account names
  training_sa_name    = "${local.name_prefix}-ml-training"
  prediction_sa_name  = "${local.name_prefix}-ml-prediction"
  pipeline_sa_name    = "${local.name_prefix}-ml-pipeline"
  
  # Feature Store
  feature_store_id = "${local.name_prefix}-feature-store"
  
  # Storage buckets
  pipeline_artifacts_bucket = var.pipeline_artifacts_bucket != "" ? var.pipeline_artifacts_bucket : "${local.name_prefix}-ml-pipeline-artifacts"
  prediction_samples_bucket = "${local.name_prefix}-ml-prediction-samples"
  model_artifacts_bucket    = "${local.name_prefix}-ml-model-artifacts"
}

# Enable Vertex AI API
resource "google_project_service" "vertex_ai" {
  project            = var.project_id
  service            = "aiplatform.googleapis.com"
  disable_on_destroy = false
}

# Enable BigQuery API
resource "google_project_service" "bigquery" {
  project            = var.project_id
  service            = "bigquery.googleapis.com"
  disable_on_destroy = false
}

# Enable Cloud Storage API
resource "google_project_service" "storage" {
  project            = var.project_id
  service            = "storage-api.googleapis.com"
  disable_on_destroy = false
}

# ============================================================
# Service Accounts
# ============================================================

# ML Training Service Account
resource "google_service_account" "ml_training" {
  project      = var.project_id
  account_id   = local.training_sa_name
  display_name = "Casper ML Training Service Account"
  description  = "Service account for Vertex AI model training jobs"

  depends_on = [google_project_service.vertex_ai]
}

# ML Prediction Service Account
resource "google_service_account" "ml_prediction" {
  project      = var.project_id
  account_id   = local.prediction_sa_name
  display_name = "Casper ML Prediction Service Account"
  description  = "Service account for Vertex AI model prediction endpoints"

  depends_on = [google_project_service.vertex_ai]
}

# ML Pipeline Service Account
resource "google_service_account" "ml_pipeline" {
  project      = var.project_id
  account_id   = local.pipeline_sa_name
  display_name = "Casper ML Pipeline Service Account"
  description  = "Service account for Vertex AI Pipelines orchestration"

  depends_on = [google_project_service.vertex_ai]
}

# ============================================================
# IAM Bindings for Service Accounts
# ============================================================

# Training SA permissions
resource "google_project_iam_member" "training_sa_vertex_user" {
  project = var.project_id
  role    = "roles/aiplatform.user"
  member  = "serviceAccount:${google_service_account.ml_training.email}"
}

resource "google_project_iam_member" "training_sa_bigquery_user" {
  project = var.project_id
  role    = "roles/bigquery.dataViewer"
  member  = "serviceAccount:${google_service_account.ml_training.email}"
}

resource "google_project_iam_member" "training_sa_bigquery_job_user" {
  project = var.project_id
  role    = "roles/bigquery.jobUser"
  member  = "serviceAccount:${google_service_account.ml_training.email}"
}

resource "google_project_iam_member" "training_sa_storage_admin" {
  project = var.project_id
  role    = "roles/storage.admin"
  member  = "serviceAccount:${google_service_account.ml_training.email}"
}

# Prediction SA permissions
resource "google_project_iam_member" "prediction_sa_vertex_user" {
  project = var.project_id
  role    = "roles/aiplatform.user"
  member  = "serviceAccount:${google_service_account.ml_prediction.email}"
}

resource "google_project_iam_member" "prediction_sa_bigquery_user" {
  project = var.project_id
  role    = "roles/bigquery.dataViewer"
  member  = "serviceAccount:${google_service_account.ml_prediction.email}"
}

# Pipeline SA permissions
resource "google_project_iam_member" "pipeline_sa_vertex_user" {
  project = var.project_id
  role    = "roles/aiplatform.user"
  member  = "serviceAccount:${google_service_account.ml_pipeline.email}"
}

resource "google_project_iam_member" "pipeline_sa_bigquery_admin" {
  project = var.project_id
  role    = "roles/bigquery.admin"
  member  = "serviceAccount:${google_service_account.ml_pipeline.email}"
}

resource "google_project_iam_member" "pipeline_sa_storage_admin" {
  project = var.project_id
  role    = "roles/storage.admin"
  member  = "serviceAccount:${google_service_account.ml_pipeline.email}"
}

resource "google_project_iam_member" "pipeline_sa_service_account_user" {
  project = var.project_id
  role    = "roles/iam.serviceAccountUser"
  member  = "serviceAccount:${google_service_account.ml_pipeline.email}"
}

# ============================================================
# Cloud Storage Buckets
# ============================================================

# Pipeline artifacts bucket
resource "google_storage_bucket" "pipeline_artifacts" {
  project                     = var.project_id
  name                        = local.pipeline_artifacts_bucket
  location                    = var.region
  uniform_bucket_level_access = true
  versioning {
    enabled = true
  }
  lifecycle_rule {
    condition {
      age = 90
    }
    action {
      type = "Delete"
    }
  }
  encryption {
    default_kms_key_name = var.kms_key_ring_id != "" ? "${var.kms_key_ring_id}/cryptoKeys/ml-storage-key" : ""
  }

  depends_on = [google_project_service.storage]
}

# Prediction samples bucket
resource "google_storage_bucket" "prediction_samples" {
  project                     = var.project_id
  name                        = local.prediction_samples_bucket
  location                    = var.region
  uniform_bucket_level_access = true
  versioning {
    enabled = false
  }
  lifecycle_rule {
    condition {
      age = 30
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.storage]
}

# Model artifacts bucket
resource "google_storage_bucket" "model_artifacts" {
  project                     = var.project_id
  name                        = local.model_artifacts_bucket
  location                    = var.region
  uniform_bucket_level_access = true
  versioning {
    enabled = true
  }
  encryption {
    default_kms_key_name = var.kms_key_ring_id != "" ? "${var.kms_key_ring_id}/cryptoKeys/ml-model-key" : ""
  }

  depends_on = [google_project_service.storage]
}

# ============================================================
# BigQuery Dataset for ML Data
# ============================================================

resource "google_bigquery_dataset" "ml_data" {
  project                    = var.project_id
  dataset_id                 = var.ml_bigquery_dataset_id
  friendly_name              = "Casper ML Data"
  description                = "Dataset for ML training data and predictions"
  location                   = var.region
  delete_contents_on_destroy = false

  depends_on = [google_project_service.bigquery]
}

# ML Training tables
resource "google_bigquery_table" "training_tables" {
  for_each = {
    for table in [
      "transaction_categorization_train",
      "transaction_categorization_validation",
      "transaction_categorization_test",
      "anomaly_detection_train",
      "anomaly_detection_validation",
      "anomaly_detection_test",
      "spending_prediction_train",
      "spending_prediction_validation",
      "spending_prediction_test"
    ] : table => table
  }

  project    = var.project_id
  dataset_id = google_bigquery_dataset.ml_data.dataset_id
  table_id   = each.key

  schema = jsonencode([
    {
      name = "timestamp"
      type = "TIMESTAMP"
      mode = "REQUIRED"
    },
    {
      name = "user_id"
      type = "STRING"
      mode = "REQUIRED"
    },
    {
      name = "features"
      type = "JSON"
      mode = "NULLABLE"
    },
    {
      name = "label"
      type = "STRING"
      mode = "NULLABLE"
    }
  ])

  depends_on = [google_bigquery_dataset.ml_data]
}

# Predictions logging table
resource "google_bigquery_table" "predictions_log" {
  project    = var.project_id
  dataset_id = google_bigquery_dataset.ml_data.dataset_id
  table_id   = "predictions_log"

  schema = jsonencode([
    {
      name = "timestamp"
      type = "TIMESTAMP"
      mode = "REQUIRED"
    },
    {
      name = "request_id"
      type = "STRING"
      mode = "REQUIRED"
    },
    {
      name = "user_id"
      type = "STRING"
      mode = "NULLABLE"
    },
    {
      name = "endpoint_id"
      type = "STRING"
      mode = "REQUIRED"
    },
    {
      name = "model_version"
      type = "STRING"
      mode = "REQUIRED"
    },
    {
      name = "prediction"
      type = "JSON"
      mode = "NULLABLE"
    },
    {
      name = "latency_ms"
      type = "INTEGER"
      mode = "NULLABLE"
    }
  ])

  time_partitioning {
    type  = "DAY"
    field = "timestamp"
  }

  depends_on = [google_bigquery_dataset.ml_data]
}

# ============================================================
# Vertex AI Feature Store
# ============================================================

resource "google_vertex_ai_featurestore" "ml_featurestore" {
  count      = var.enable_feature_store ? 1 : 0
  project    = var.project_id
  region     = var.region
  name       = local.feature_store_id
  online_serving_config {
    fixed_node_count = var.feature_store_online_serving_nodes
  }

  labels = {
    environment = var.environment
    managed-by  = "terraform"
    project     = "casper"
  }

  depends_on = [google_project_service.vertex_ai]
}

# Entity types for Feature Store
resource "google_vertex_ai_featurestore_entitytype" "transaction_features" {
  count        = var.enable_feature_store ? 1 : 0
  project      = var.project_id
  region       = var.region
  featurestore = google_vertex_ai_featurestore.ml_featurestore[0].name
  name         = "transaction_categorization_features"
  description  = "Features for transaction categorization model"

  labels = {
    model-type = "transaction-categorization"
  }

  depends_on = [google_vertex_ai_featurestore.ml_featurestore]
}

resource "google_vertex_ai_featurestore_entitytype" "anomaly_features" {
  count        = var.enable_feature_store ? 1 : 0
  project      = var.project_id
  region       = var.region
  featurestore = google_vertex_ai_featurestore.ml_featurestore[0].name
  name         = "anomaly_detection_features"
  description  = "Features for anomaly detection model"

  labels = {
    model-type = "anomaly-detection"
  }

  depends_on = [google_vertex_ai_featurestore.ml_featurestore]
}

resource "google_vertex_ai_featurestore_entitytype" "spending_features" {
  count        = var.enable_feature_store ? 1 : 0
  project      = var.project_id
  region       = var.region
  featurestore = google_vertex_ai_featurestore.ml_featurestore[0].name
  name         = "spending_prediction_features"
  description  = "Features for spending prediction model"

  labels = {
    model-type = "spending-prediction"
  }

  depends_on = [google_vertex_ai_featurestore.ml_featurestore]
}

# ============================================================
# Cloud Monitoring Alert Policies
# ============================================================

# Model performance degradation alert
resource "google_monitoring_alert_policy" "model_performance" {
  project      = var.project_id
  display_name = "Casper ML Model Performance Degradation"
  combiner     = "OR"

  conditions {
    display_name = "Model accuracy below threshold"
    condition_threshold {
      filter     = "resource.type = \"ml_model\" AND metric.type = \"custom.googleapis.com/ml/model/accuracy\""
      duration   = "300s"
      comparison = "COMPARISON_LT"
      threshold_value = 0.85

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_MEAN"
        cross_series_reducer = "REDUCE_MEAN"
      }
    }
  }

  documentation {
    content   = "ML model accuracy has dropped below 85%. Investigate data drift and consider retraining."
    mime_type = "text/markdown"
    subject   = "ML Model Performance Alert - ${var.environment}"
  }

  alert_strategy {
    auto_close = "86400s" # 24 hours
  }
}

# Data drift alert
resource "google_monitoring_alert_policy" "data_drift" {
  project      = var.project_id
  display_name = "Casper ML Data Drift Detected"
  combiner     = "OR"

  conditions {
    display_name = "Data drift score above threshold"
    condition_threshold {
      filter     = "resource.type = \"ml_model\" AND metric.type = \"custom.googleapis.com/ml/drift/score\""
      duration   = "600s"
      comparison = "COMPARISON_GT"
      threshold_value = 0.1

      aggregations {
        alignment_period     = "600s"
        per_series_aligner   = "ALIGN_MEAN"
        cross_series_reducer = "REDUCE_MEAN"
      }
    }
  }

  documentation {
    content   = "Data drift detected for ML model. Drift score exceeds threshold. Consider retraining."
    mime_type = "text/markdown"
    subject   = "ML Data Drift Alert - ${var.environment}"
  }

  alert_strategy {
    auto_close = "86400s"
  }
}

# ============================================================
# Outputs
# ============================================================

output "training_service_account" {
  description = "ML Training service account email"
  value       = google_service_account.ml_training.email
}

output "prediction_service_account" {
  description = "ML Prediction service account email"
  value       = google_service_account.ml_prediction.email
}

output "pipeline_service_account" {
  description = "ML Pipeline service account email"
  value       = google_service_account.ml_pipeline.email
}

output "pipeline_artifacts_bucket" {
  description = "GCS bucket for pipeline artifacts"
  value       = google_storage_bucket.pipeline_artifacts.name
}

output "prediction_samples_bucket" {
  description = "GCS bucket for prediction samples"
  value       = google_storage_bucket.prediction_samples.name
}

output "model_artifacts_bucket" {
  description = "GCS bucket for model artifacts"
  value       = google_storage_bucket.model_artifacts.name
}

output "ml_bigquery_dataset" {
  description = "BigQuery dataset for ML data"
  value       = google_bigquery_dataset.ml_data.dataset_id
}

output "feature_store_id" {
  description = "Vertex AI Feature Store ID"
  value       = var.enable_feature_store ? google_vertex_ai_featurestore.ml_featurestore[0].name : null
}

output "vertex_ai_region" {
  description = "Vertex AI region"
  value       = var.region
}
