# Casper Vertex AI ML Infrastructure

## Overview

This module provides a comprehensive Vertex AI ML infrastructure for the Casper financial assistant. It includes model training pipelines, feature store, model registry, deployment strategies, A/B testing, and monitoring for model drift and performance.

## Architecture

```
src/ml/
├── config/           # Configuration management
├── pipelines/        # Training pipelines & automated retraining
├── feature-store/    # Vertex AI Feature Store integration
├── deployment/       # Model registry & deployment
├── monitoring/       # Model drift & performance monitoring
├── ab-testing/       # A/B testing framework
├── services/         # High-level ML service API
├── types/            # TypeScript type definitions
└── utils/            # Utilities & helpers
```

## Components

### 1. Types (`src/ml/types/index.ts`)

Comprehensive TypeScript interfaces for:
- Model types (categorization, anomaly detection, spending prediction)
- Model status and deployment strategies
- Feature store entity types and value types
- A/B testing configurations and results
- Monitoring metrics and alerts

### 2. Configuration (`src/ml/config/index.ts`)

Environment-based configuration with defaults for:
- Vertex AI project and region settings
- Training pipeline hyperparameters
- Deployment strategies per model type
- Monitoring thresholds and alert channels
- Training triggers (scheduled, drift-based, performance-based)

### 3. Feature Store (`src/ml/feature-store/index.ts`)

Vertex AI Feature Store integration:
- Entity type definitions for each model type
- Feature ingestion (batch and real-time)
- Feature serving for online predictions
- Feature freshness monitoring
- Feature engineering utilities for financial data

### 4. Training Pipelines (`src/ml/pipelines/index.ts`)

Automated model training with:
- Vertex AI Pipelines orchestration
- Hyperparameter tuning configuration
- Automated retraining triggers:
  - Scheduled (cron-based)
  - Data drift detection
  - Performance degradation
  - Data volume thresholds
- Data drift detection (KS-test, PSI, Jensen-Shannon)
- Performance monitoring

### 5. Model Deployment (`src/ml/deployment/index.ts`)

Model registry and deployment:
- Model versioning with metadata
- Blue-green deployment orchestrator
- Canary deployment orchestrator
- Traffic splitting and management
- Rollback capabilities

### 6. A/B Testing (`src/ml/ab-testing/index.ts`)

Statistical A/B testing framework:
- Experiment management
- Traffic allocation
- Statistical significance tests:
  - Two-sample t-test
  - Chi-squared test
  - Mann-Whitney U test
  - Bayesian testing
- Automated winner selection
- Confidence interval computation

### 7. Monitoring (`src/ml/monitoring/index.ts`)

Comprehensive model monitoring:
- Data drift detection
- Performance degradation alerts
- Multiple alert channels (email, Pub/Sub, Cloud Monitoring)
- Alert acknowledgment and resolution
- Drift detection algorithms (KS-test, PSI, Jensen-Shannon, Wasserstein)

### 8. Services (`src/ml/services/index.ts`)

High-level ML service API:
- Unified initialization
- Model training
- Model deployment
- Prediction serving
- A/B test management
- Monitoring and alerts
- Auto-retraining orchestration

### 9. Utilities (`src/ml/utils/index.ts`)

Common utilities:
- ML encryption service wrapper
- Financial data transformation
- Feature value type conversion
- Retry with exponential backoff
- Validation utilities
- BigQuery and GCS URI utilities

## Terraform Infrastructure

The `terraform/modules/vertex-ai/` directory contains Terraform configuration for:

- Vertex AI API enablement
- Service accounts (training, prediction, pipeline)
- IAM permissions
- Cloud Storage buckets (artifacts, samples, models)
- BigQuery dataset and tables for ML data
- Vertex AI Feature Store
- Cloud Monitoring alert policies

## Quick Start

```typescript
import { createMLService, ModelType } from '@casper/ml';

// Create and initialize ML service
const mlService = createMLService({
  enableAutoRetraining: true,
  enableABTesting: true,
  enableMonitoring: true,
  alertEmails: ['ml-alerts@casper.com']
});

await mlService.initialize();

// Train a model
const result = await mlService.trainModel(ModelType.TRANSACTION_CATEGORIZATION);

// Deploy the model
const modelVersion = {
  version: '1.0.0',
  modelName: 'projects/.../models/...',
  modelId: 'transaction-categorization',
  status: ModelStatus.TRAINED,
  modelType: ModelType.TRANSACTION_CATEGORIZATION,
  trainingDataSnapshotTime: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: 'system'
};

const deployment = await mlService.deployModel(modelVersion);

// Make predictions
const prediction = await mlService.predict({
  endpointId: deployment.endpointId,
  instances: [{ amount: 50, merchant_name: 'starbucks' }],
  requestId: 'req-123'
});

// Start monitoring
await mlService.startMonitoring();

// Start auto-retraining
await mlService.startAutoRetraining();
```

## Integration Points

### Financial Categorization
- Uses `src/financial/categorization/types.ts` for transaction data
- Feature engineering for categorization models

### Plaid Integration
- Transforms Plaid transactions via `src/integrations/plaid/types/`
- Uses transaction data for training and prediction

### Encryption
- Integrates with `src/utils/encryption/` for sensitive ML data
- Encrypts model metadata and feature store values

### User Management
- Uses user profile data from `src/users/` for feature engineering

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `GCP_PROJECT_ID` | GCP project ID | Required |
| `VERTEX_AI_REGION` | Vertex AI region | `us-central1` |
| `ML_BIGQUERY_DATASET_ID` | BigQuery dataset for ML | `casper_ml_data` |
| `ML_PIPELINE_ROOT_GCS_URI` | GCS bucket for artifacts | `gs://casper-ml-pipeline-artifacts` |
| `ML_FEATURE_STORE_ID` | Feature Store ID | `casper-feature-store` |
| `ML_ENABLE_AUTO_RETRAINING` | Enable auto-retraining | `true` |
| `ML_ENABLE_AB_TESTING` | Enable A/B testing | `true` |
| `ML_ENABLE_MONITORING` | Enable monitoring | `true` |

## Model Types

| Model Type | Description | Deployment Strategy |
|------------|-------------|---------------------|
| `transaction-categorization` | Categorize financial transactions | Blue-Green |
| `anomaly-detection` | Detect fraudulent transactions | Canary |
| `spending-prediction` | Predict future spending | Blue-Green |
| `budget-recommendation` | Recommend budgets | Direct |
| `investment-suggestion` | Suggest investments | Canary |

## Monitoring Alerts

| Alert Type | Severity | Action |
|------------|----------|--------|
| Data drift | Warning | Retrain |
| Performance degraded | Warning/Critical | Alert/Retrain |
| High latency | Warning | Alert |
| High error rate | Critical | Stop serving |
| Training failed | Critical | Alert |
| Deployment failed | Critical | Alert |

## License

Internal use only - Casper Financial Assistant
