# Vertex AI Terraform Module

This Terraform module provisions the complete Vertex AI infrastructure for the Casper financial assistant ML platform.

## Resources Created

| Resource | Description |
|----------|-------------|
| `google_project_service.vertex_ai` | Vertex AI API |
| `google_project_service.bigquery` | BigQuery API |
| `google_project_service.storage` | Cloud Storage API |
| `google_service_account.ml_training` | Service account for model training |
| `google_service_account.ml_prediction` | Service account for model prediction |
| `google_service_account.ml_pipeline` | Service account for pipeline orchestration |
| `google_storage_bucket.pipeline_artifacts` | GCS bucket for pipeline artifacts |
| `google_storage_bucket.prediction_samples` | GCS bucket for prediction samples |
| `google_storage_bucket.model_artifacts` | GCS bucket for model artifacts |
| `google_bigquery_dataset.ml_data` | BigQuery dataset for ML data |
| `google_bigquery_table.training_tables` | Training/validation/test tables |
| `google_bigquery_table.predictions_log` | Predictions logging table |
| `google_vertex_ai_featurestore.ml_featurestore` | Vertex AI Feature Store |
| `google_vertex_ai_featurestore_entitytype.*` | Entity types for each model |
| `google_monitoring_alert_policy.*` | Cloud Monitoring alert policies |

## Usage

```hcl
module "vertex_ai" {
  source = "./modules/vertex-ai"

  project_id                     = var.project_id
  region                         = "us-central1"
  environment                    = "prod"
  enable_feature_store           = true
  feature_store_online_serving_nodes = 2
  ml_bigquery_dataset_id         = "casper_ml_data"
  kms_key_ring_id                = module.kms.key_ring_id
}
```

## Variables

| Name | Description | Type | Default |
|------|-------------|------|---------|
| `project_id` | GCP project ID | `string` | Required |
| `region` | GCP region | `string` | `"us-central1"` |
| `environment` | Environment name | `string` | `"dev"` |
| `enable_feature_store` | Enable Feature Store | `bool` | `true` |
| `feature_store_online_serving_nodes` | Online serving nodes | `number` | `1` |
| `pipeline_artifacts_bucket` | Pipeline artifacts bucket | `string` | `""` |
| `ml_bigquery_dataset_id` | BigQuery dataset ID | `string` | `"casper_ml_data"` |
| `kms_key_ring_id` | KMS key ring ID | `string` | `""` |

## Outputs

| Name | Description |
|------|-------------|
| `training_service_account` | ML Training SA email |
| `prediction_service_account` | ML Prediction SA email |
| `pipeline_service_account` | ML Pipeline SA email |
| `pipeline_artifacts_bucket` | Pipeline artifacts bucket name |
| `prediction_samples_bucket` | Prediction samples bucket name |
| `model_artifacts_bucket` | Model artifacts bucket name |
| `ml_bigquery_dataset` | BigQuery dataset ID |
| `feature_store_id` | Feature Store ID |
| `vertex_ai_region` | Vertex AI region |

## IAM Roles Granted

### Training Service Account
- `roles/aiplatform.user`
- `roles/bigquery.dataViewer`
- `roles/bigquery.jobUser`
- `roles/storage.admin`

### Prediction Service Account
- `roles/aiplatform.user`
- `roles/bigquery.dataViewer`

### Pipeline Service Account
- `roles/aiplatform.user`
- `roles/bigquery.admin`
- `roles/storage.admin`
- `roles/iam.serviceAccountUser`
