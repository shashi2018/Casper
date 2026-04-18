#!/bin/bash

# Casper AI Personal Assistant - Production Deployment Script
# This script automates the production deployment process

set -euo pipefail

# Configuration
PROJECT_ID="casper-2369"
REGION="us-central1"
SERVICE_NAME="casper-api"
SERVICE_URL_KNOWN="https://casper-prod-380451803469.us-central1.run.app"
VERSION="${1:-latest}"
DEPLOYMENT_ID="DEPLOY-PROD-$(date +%Y%m%d-%H%M%S)"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Error handling
cleanup() {
    log_error "Deployment failed. Cleaning up..."
    # Add cleanup logic here
    exit 1
}

trap cleanup ERR

# Pre-deployment checks
pre_deployment_checks() {
    log_info "Running pre-deployment checks..."
    
    # Check if gcloud is authenticated
    if ! gcloud auth list --filter=status:ACTIVE --format="value(account)" | grep -q .; then
        log_error "Not authenticated with gcloud. Run 'gcloud auth login'"
        exit 1
    fi
    
    # Check if correct project is set
    CURRENT_PROJECT=$(gcloud config get-value project)
    if [ "$CURRENT_PROJECT" != "$PROJECT_ID" ]; then
        log_error "Wrong project selected. Expected: $PROJECT_ID, Current: $CURRENT_PROJECT"
        exit 1
    fi
    
    # Check if Docker is running
    if ! docker info >/dev/null 2>&1; then
        log_error "Docker is not running"
        exit 1
    fi
    
    # Check required environment variables
    REQUIRED_VARS=(
        TELEGRAM_BOT_TOKEN
        WEBHOOK_SECRET_TOKEN
        PLAID_CLIENT_ID
        PLAID_SECRET
        GOOGLE_OAUTH_CLIENT_ID
        GOOGLE_OAUTH_CLIENT_SECRET
        JWT_SECRET
        ADMIN_USER_IDS
    )
    for var in "${REQUIRED_VARS[@]}"; do
        if [ -z "${!var:-}" ]; then
            log_error "Required environment variable $var is not set"
            exit 1
        fi
    done
    
    log_success "Pre-deployment checks passed"
}

# Build and push container image
build_and_push_image() {
    log_info "Building and pushing container image..."
    
    IMAGE_NAME="gcr.io/$PROJECT_ID/$SERVICE_NAME:$VERSION"
    
    # Build the image
    log_info "Building Docker image: $IMAGE_NAME"
    docker build -t "$IMAGE_NAME" .
    
    # Security scan
    log_info "Running security scan..."
    if command -v docker-scan >/dev/null 2>&1; then
        docker scan "$IMAGE_NAME" || log_warning "Security scan completed with warnings"
    else
        log_warning "Docker scan not available, skipping security scan"
    fi
    
    # Push to registry
    log_info "Pushing image to registry..."
    docker push "$IMAGE_NAME"
    
    log_success "Image built and pushed: $IMAGE_NAME"
}

# Deploy infrastructure with Terraform
deploy_infrastructure() {
    log_info "Deploying infrastructure with Terraform..."
    
    cd terraform/
    
    # Initialize Terraform
    terraform init
    
    # Plan deployment
    terraform plan -var-file="production.tfvars" -out="$DEPLOYMENT_ID.plan"
    
    # Apply infrastructure
    terraform apply "$DEPLOYMENT_ID.plan"
    
    cd ..
    
    log_success "Infrastructure deployed successfully"
}

# Deploy application to Cloud Run
deploy_application() {
    log_info "Deploying application to Cloud Run..."
    
    IMAGE_NAME="gcr.io/$PROJECT_ID/$SERVICE_NAME:$VERSION"
    
    # Deploy to Cloud Run
    gcloud run deploy "$SERVICE_NAME" \
        --image="$IMAGE_NAME" \
        --platform=managed \
        --region="$REGION" \
        --project="$PROJECT_ID" \
        --allow-unauthenticated \
        --memory=512Mi \
        --cpu=1 \
        --concurrency=100 \
        --min-instances=1 \
        --max-instances=20 \
        --timeout=300 \
        --port=8080 \
        --set-env-vars="NODE_ENV=production" \
        --set-env-vars="GOOGLE_CLOUD_PROJECT=${PROJECT_ID}" \
        --set-env-vars="GCP_PROJECT=${PROJECT_ID}" \
        --set-env-vars="GCP_PROJECT_ID=${PROJECT_ID}" \
        --set-env-vars="GOOGLE_CLOUD_REGION=${REGION}" \
        --set-env-vars="VERTEX_AI_REGION=${REGION}" \
        --set-env-vars="VERTEX_AI_API_ENDPOINT=${REGION}-aiplatform.googleapis.com" \
        --set-env-vars="FIRESTORE_DATABASE_ID=(default)" \
        --set-env-vars="WEBHOOK_URL=${SERVICE_URL_KNOWN}" \
        --set-env-vars="WEBHOOK_PATH=/webhook" \
        --set-env-vars="PLAID_ENVIRONMENT=production" \
        --set-env-vars="PLAID_CLIENT_NAME=Casper" \
        --set-env-vars="PLAID_DEFAULT_COUNTRY_CODES=US" \
        --set-env-vars="PLAID_WEBHOOK_BASE_URL=${SERVICE_URL_KNOWN}" \
        --set-env-vars="GOOGLE_OAUTH_CLIENT_ID=${GOOGLE_OAUTH_CLIENT_ID}" \
        --set-env-vars="GOOGLE_OAUTH_REDIRECT_URI=${SERVICE_URL_KNOWN}/auth/google/callback" \
        --set-env-vars="ADMIN_USER_IDS=${ADMIN_USER_IDS}" \
        --set-env-vars="KMS_LOCATION=global" \
        --set-env-vars="ENCRYPTION_KEY_RING=user-data-keyring" \
        --set-env-vars="ENCRYPTION_KEY_NAME=user-data-key" \
        --set-env-vars="LOG_LEVEL=info" \
        --set-env-vars="AUDIT_LOG_ENABLED=true" \
        --set-env-vars="GDPR_ENABLED=true" \
        --set-env-vars="MFA_ENABLED=true" \
        --set-secrets="TELEGRAM_BOT_TOKEN=casper-telegram-bot-token:latest" \
        --set-secrets="WEBHOOK_SECRET_TOKEN=casper-webhook-secret-token:latest" \
        --set-secrets="JWT_SECRET=casper-jwt-secret:latest" \
        --set-secrets="PLAID_CLIENT_ID=casper-plaid-client-id:latest" \
        --set-secrets="PLAID_SECRET=casper-plaid-secret:latest" \
        --set-secrets="PLAID_WEBHOOK_SECRET=casper-plaid-webhook-secret:latest" \
        --set-secrets="GOOGLE_OAUTH_CLIENT_SECRET=casper-google-oauth-client-secret:latest"
    
    # Get service URL
    SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --format="value(status.url)")
    
    log_success "Application deployed to: $SERVICE_URL"
}

# Run health checks
run_health_checks() {
    log_info "Running health checks..."
    
    SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --format="value(status.url)")
    
    # Wait for service to be ready
    log_info "Waiting for service to be ready..."
    sleep 30
    
    # Health check endpoint
    HEALTH_URL="$SERVICE_URL/health"
    
    # Retry health check up to 10 times
    for i in {1..10}; do
        log_info "Health check attempt $i/10..."
        
        if curl -f -s "$HEALTH_URL" >/dev/null; then
            log_success "Health check passed"
            return 0
        fi
        
        if [ $i -eq 10 ]; then
            log_error "Health check failed after 10 attempts"
            return 1
        fi
        
        sleep 10
    done
}

# Run smoke tests
run_smoke_tests() {
    log_info "Running smoke tests..."
    
    # Set environment for testing
    export NODE_ENV=production
    export API_BASE_URL=$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --format="value(status.url)")
    
    # Run smoke tests
    npm run test:smoke:production
    
    log_success "Smoke tests passed"
}

# Configure monitoring and alerting
setup_monitoring() {
    log_info "Setting up monitoring and alerting..."
    
    # Create uptime check
    gcloud alpha monitoring uptime create \
        --display-name="Casper API Uptime Check" \
        --http-check-path="/health" \
        --http-check-port=443 \
        --http-check-use-ssl \
        --monitored-resource-type="uptime_url" \
        --monitored-resource-labels="host=$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --format="value(status.url)" | sed 's|https://||')" \
        --period=60s \
        --timeout=10s
    
    # Create alert policy for uptime
    gcloud alpha monitoring policies create \
        --policy-from-file=monitoring/uptime-alert-policy.yaml
    
    log_success "Monitoring and alerting configured"
}

# Update DNS and SSL
update_dns_ssl() {
    log_info "Updating DNS and SSL configuration..."
    
    SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --format="value(status.url)")
    
    # Map custom domain (if configured)
    if [ -n "${CUSTOM_DOMAIN:-}" ]; then
        gcloud run domain-mappings create \
            --service="$SERVICE_NAME" \
            --domain="$CUSTOM_DOMAIN" \
            --region="$REGION"
        
        log_success "Custom domain mapped: $CUSTOM_DOMAIN"
    fi
}

# Post-deployment validation
post_deployment_validation() {
    log_info "Running post-deployment validation..."
    
    # Run integration tests
    npm run test:integration:production
    
    # Validate critical user journeys
    npm run test:e2e:critical
    
    # Check performance metrics
    npm run test:performance:production
    
    log_success "Post-deployment validation completed"
}

# Send deployment notification
send_notification() {
    log_info "Sending deployment notification..."
    
    SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --format="value(status.url)")
    
    # Send Slack notification (if webhook configured)
    if [ -n "${SLACK_WEBHOOK_URL:-}" ]; then
        curl -X POST -H 'Content-type: application/json' \
            --data "{\"text\":\"🚀 Casper AI Production Deployment Successful\\n• Version: $VERSION\\n• URL: $SERVICE_URL\\n• Deployment ID: $DEPLOYMENT_ID\"}" \
            "$SLACK_WEBHOOK_URL"
    fi
    
    log_success "Deployment notification sent"
}

# Main deployment function
main() {
    log_info "Starting Casper AI production deployment..."
    log_info "Deployment ID: $DEPLOYMENT_ID"
    log_info "Version: $VERSION"
    log_info "Project: $PROJECT_ID"
    log_info "Region: $REGION"
    
    # Record deployment start time
    DEPLOYMENT_START=$(date +%s)
    
    # Execute deployment steps
    pre_deployment_checks
    build_and_push_image
    deploy_infrastructure
    deploy_application
    run_health_checks
    run_smoke_tests
    setup_monitoring
    update_dns_ssl
    post_deployment_validation
    send_notification
    
    # Calculate deployment duration
    DEPLOYMENT_END=$(date +%s)
    DEPLOYMENT_DURATION=$((DEPLOYMENT_END - DEPLOYMENT_START))
    
    log_success "🎉 Deployment completed successfully!"
    log_info "Deployment Duration: ${DEPLOYMENT_DURATION}s"
    log_info "Service URL: $(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --format="value(status.url)")"
    log_info "Deployment ID: $DEPLOYMENT_ID"
    
    # Save deployment info
    cat > "deployment-$DEPLOYMENT_ID.json" << EOF
{
  "deploymentId": "$DEPLOYMENT_ID",
  "version": "$VERSION",
  "projectId": "$PROJECT_ID",
  "region": "$REGION",
  "serviceName": "$SERVICE_NAME",
  "startTime": "$DEPLOYMENT_START",
  "endTime": "$DEPLOYMENT_END",
  "duration": "$DEPLOYMENT_DURATION",
  "serviceUrl": "$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --format="value(status.url)")",
  "status": "success"
}
EOF
    
    log_success "Deployment information saved to deployment-$DEPLOYMENT_ID.json"
}

# Script usage
usage() {
    echo "Usage: $0 [VERSION]"
    echo "  VERSION: Docker image version tag (default: latest)"
    echo ""
    echo "Environment variables:"
    echo "  TELEGRAM_BOT_TOKEN: Required - Telegram bot token"
    echo "  SLACK_WEBHOOK_URL: Optional - Slack notification webhook"
    echo "  CUSTOM_DOMAIN: Optional - Custom domain to map"
    echo ""
    echo "Example:"
    echo "  $0 v1.0.0"
}

# Check for help flag
if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
    usage
    exit 0
fi

# Run main function
