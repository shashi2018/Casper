#!/bin/bash
# Deploy Travel & Immigration Intelligence Service to Cloud Run
# Usage: ./deploy.sh [environment]

set -e

ENVIRONMENT=${1:-staging}
PROJECT_ID="casper-${ENVIRONMENT}"
SERVICE_NAME="casper-travel-service"
REGION="us-central1"
IMAGE="gcr.io/${PROJECT_ID}/${SERVICE_NAME}"

echo "========================================="
echo "Deploying Travel Service to ${ENVIRONMENT}"
echo "========================================="

# Build Docker image
echo "Building Docker image..."
docker build -t ${IMAGE}:latest .

# Push to Container Registry
echo "Pushing to Container Registry..."
docker push ${IMAGE}:latest

# Deploy to Cloud Run
echo "Deploying to Cloud Run..."
gcloud run deploy ${SERVICE_NAME} \
  --image ${IMAGE}:latest \
  --platform managed \
  --region ${REGION} \
  --project ${PROJECT_ID} \
  --allow-unauthenticated \
  --min-instances 1 \
  --max-instances 10 \
  --memory 512Mi \
  --cpu 1 \
  --timeout 300 \
  --set-env-vars NODE_ENV=${ENVIRONMENT}

echo "========================================="
echo "Deployment complete!"
echo "Service URL: https://${SERVICE_NAME}-${RANDOM_HASH}.${REGION}.run.app"
echo "========================================="
