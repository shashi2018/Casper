/**
 * Casper Vertex AI Infrastructure - Variables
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
