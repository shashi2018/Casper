/**
 * Casper Vertex AI Infrastructure - Outputs
 */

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
