# Casper Phase 5 - Deployment Guide

## Overview

This guide provides comprehensive instructions for deploying the Casper Phase 5 system, including performance optimization, mobile API layer, deployment orchestration, load balancing, and testing framework.

## Prerequisites

- Node.js 18+ installed
- TypeScript 5+ installed
- Redis instance for caching
- Google Cloud Platform account with billing enabled
- Terraform 1.5+ installed
- Docker installed (for containerized deployments)

## Architecture Overview

Phase 5 consists of five main modules:

1. **Performance Optimization Engine** (`src/optimization/`)
2. **Mobile API Layer** (`src/mobile/`)
3. **Deployment Orchestration** (`src/deployment/`)
4. **Load Balancing System** (`src/load-balancer/`)
5. **Testing and Validation Framework** (`src/testing/`)

## Deployment Steps

### 1. Environment Setup

```bash
# Clone the repository
git clone <repository-url>
cd casper

# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env.production
```

### 2. Configure Environment Variables

Edit `.env.production` with your production values:

```env
# Optimization
OPTIMIZATION_ENABLED=true
OPTIMIZATION_STRATEGY=aggressive
CACHE_TARGET_HIT_RATE=0.95
MEMORY_MAX_USAGE_PERCENT=75

# Mobile API
MOBILE_API_ENABLED=true
MOBILE_COMPRESSION_ENABLED=true
MOBILE_COMPRESSION_ALGORITHM=brotli

# Load Balancing
LB_STRATEGY=round-robin
LB_HEALTH_CHECK_ENABLED=true
LB_CIRCUIT_BREAKER_ENABLED=true

# Deployment
DEPLOYMENT_STRATEGY=blue-green
DEPLOYMENT_ENVIRONMENT=production
AUTOSCALING_ENABLED=true
```

### 3. Build the Project

```bash
# Compile TypeScript
npx tsc --build

# Run tests
npm test
```

### 4. Deploy Infrastructure

```bash
cd terraform
terraform init
terraform plan -var-file=production.tfvars
terraform apply -var-file=production.tfvars
```

### 5. Deploy Application

```bash
# Build Docker image
docker build -t gcr.io/casper-api:latest .

# Push to registry
docker push gcr.io/casper-api:latest

# Deploy using orchestrator
node dist/deployment/deploy.js
```

## Deployment Strategies

### Blue-Green Deployment

Recommended for production environments:

```typescript
import { createDeploymentOrchestrator } from '@casper/deployment';

const orchestrator = createDeploymentOrchestrator({
  strategy: DeploymentStrategy.BLUE_GREEN,
  environment: 'production',
  replicas: 3,
  minReplicas: 2,
  maxReplicas: 20
});

await orchestrator.deploy();
```

### Canary Deployment

For gradual rollouts:

```typescript
const orchestrator = createDeploymentOrchestrator({
  strategy: DeploymentStrategy.CANARY,
  environment: 'production'
});

await orchestrator.deploy();
```

### Rolling Deployment

For zero-downtime updates:

```typescript
const orchestrator = createDeploymentOrchestrator({
  strategy: DeploymentStrategy.ROLLING,
  environment: 'production'
});

await orchestrator.deploy();
```

## Post-Deployment Verification

### 1. Health Check

```bash
curl https://api.casper.app/health
```

Expected response:
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "version": "1.0.0"
}
```

### 2. Performance Check

```bash
curl https://api.casper.app/api/mobile/health
```

### 3. Load Balancer Status

```bash
curl https://api.casper.app/lb/status
```

## Rollback Procedures

### Automatic Rollback

The system automatically rolls back if:
- Error rate exceeds 5%
- Latency exceeds 2000ms
- Health check failures exceed threshold

### Manual Rollback

```typescript
import { createRollbackManager } from '@casper/deployment';

const rollbackManager = createRollbackManager();
await rollbackManager.executeRollback(
  'deployment-id',
  'previous-version',
  'MANUAL'
);
```

## Monitoring Setup

See [Monitoring Setup Guide](./monitoring-setup.md) for detailed monitoring configuration.

## Troubleshooting

See [Troubleshooting Guide](./troubleshooting.md) for common issues and solutions.
