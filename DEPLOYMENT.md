# Casper AI – Deployment Guide

Single authoritative guide for deploying Casper to GCP. Covers prerequisites, Dockerfile, environment setup, infrastructure provisioning, application deployment, and post-deploy verification.

**Project ID**: `casper-2369` | **Region**: `us-central1` | **Service**: `casper-api`  
**Cloud Run URL**: `https://casper-prod-380451803469.us-central1.run.app`

---

## Prerequisites

### Tools required

| Tool | Minimum version | Install |
|---|---|---|
| Node.js | 20 LTS | https://nodejs.org |
| TypeScript | 5.x | `npm install -g typescript` |
| Google Cloud SDK (`gcloud`) | latest | https://cloud.google.com/sdk |
| Terraform | 1.5+ | https://developer.hashicorp.com/terraform/install |
| Docker | 24+ | https://docs.docker.com/get-docker/ |

### Authenticate with GCP

```bash
gcloud auth login
gcloud auth application-default login
gcloud config set project casper-2369
```

### Required external accounts

| Service | Purpose | Where |
|---|---|---|
| Telegram BotFather | Bot token | https://t.me/botfather |
| Plaid | Bank integration | https://dashboard.plaid.com |
| Google Cloud Console | OAuth 2.0 client, APIs | https://console.cloud.google.com |
| NewsAPI | News aggregation | https://newsapi.org |
| Exchange Rate API | Currency conversion | https://exchangeratesapi.io |
| WeatherAPI | Local recommendations | https://openweathermap.org |
| Twitter / X | Social news | https://developer.twitter.com |
| Fitbit | Health tracking | https://dev.fitbit.com |

---

## Dockerfile

There is no Dockerfile in the repo yet. Create one at the project root before building:

```dockerfile
# C:/Users/shash/Documents/Casper/Dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN npx tsc

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080
CMD ["node", "dist/src/bot/index.js"]
```

> If the main entry point differs, check `dist/src/api/index.js` as an alternative.

---

## Environment Variables

### Quick setup

```bash
cp .env.example .env.production
# Fill in your values — see full reference below
```

### Complete variable reference

#### GCP / Infrastructure

| Variable | Required | Value / Example | Notes |
|---|---|---|---|
| `GOOGLE_CLOUD_PROJECT` | **Yes** | `casper-2369` | GCP project ID |
| `GCP_PROJECT` | **Yes** | `casper-2369` | Same as above |
| `GCP_PROJECT_ID` | **Yes** | `casper-2369` | Same as above — used by ML module |
| `GOOGLE_CLOUD_REGION` | **Yes** | `us-central1` | Primary region |
| `GOOGLE_APPLICATION_CREDENTIALS` | Local only | `/path/to/casper-2369-key.json` | Not needed on Cloud Run (uses attached service account) |
| `FIRESTORE_DATABASE_ID` | **Yes** | `(default)` | Firestore database ID |
| `NODE_ENV` | **Yes** | `production` | `development` / `staging` / `production` |
| `PORT` | No | `8080` | Cloud Run container port |
| `API_PORT` | No | `443` | Production API port override |
| `LOG_LEVEL` | No | `info` | `debug` / `info` / `warn` / `error` |
| `DEBUG_LOGGING` | No | `false` | Verbose debug output |

#### Telegram Bot

| Variable | Required | Example | Notes |
|---|---|---|---|
| `TELEGRAM_BOT_TOKEN` | **Yes** | `123456:ABC-DEF` | From @BotFather |
| `WEBHOOK_URL` | **Yes** | `https://casper-prod-380451803469.us-central1.run.app` | Cloud Run service URL |
| `WEBHOOK_PATH` | No | `/webhook` | Webhook endpoint path |
| `WEBHOOK_SECRET_TOKEN` | **Yes** | *(generate below)* | Telegram webhook signature secret |
| `ADMIN_USER_IDS` | **Yes** | `123456789` | Comma-separated Telegram user IDs with admin access |

```bash
# Generate WEBHOOK_SECRET_TOKEN
openssl rand -hex 32
```

#### Google OAuth 2.0

| Variable | Required | Example | Notes |
|---|---|---|---|
| `GOOGLE_OAUTH_CLIENT_ID` | **Yes** | `380451803469-xxx.apps.googleusercontent.com` | OAuth client ID |
| `GOOGLE_OAUTH_CLIENT_SECRET` | **Yes** | `GOCSPX-xxx` | OAuth client secret |
| `GOOGLE_OAUTH_REDIRECT_URI` | **Yes** | `https://casper-prod-380451803469.us-central1.run.app/auth/google/callback` | Must match Google Console |
| `GOOGLE_TOKEN_ENCRYPTION_KEY_ID` | No | `projects/casper-2369/locations/global/keyRings/user-data-keyring/cryptoKeys/user-data-key` | KMS key for stored tokens |
| `GOOGLE_TOKEN_COLLECTION` | No | `google_oauth_tokens` | Firestore collection |
| `GOOGLE_PLACES_API_KEY` | No | `AIza...` | For local recommendations |
| `GOOGLE_FIT_CLIENT_ID` | No | *(reuse OAuth client ID)* | |
| `GOOGLE_FIT_CLIENT_SECRET` | No | *(reuse OAuth client secret)* | |
| `GOOGLE_FIT_REDIRECT_URI` | No | `https://casper-prod-380451803469.us-central1.run.app/auth/google-fit` | |

#### Plaid (Financial)

| Variable | Required | Example | Notes |
|---|---|---|---|
| `PLAID_CLIENT_ID` | **Yes** | `y69d...` | Plaid client ID |
| `PLAID_SECRET` | **Yes** | `4c6e...` | Plaid secret — use sandbox key for testing |
| `PLAID_ENVIRONMENT` | **Yes** | `production` | `sandbox` / `development` / `production` |
| `PLAID_WEBHOOK_BASE_URL` | **Yes** | `https://casper-prod-380451803469.us-central1.run.app` | Must be HTTPS |
| `PLAID_WEBHOOK_SECRET` | **Yes** | *(generate: `openssl rand -hex 32`)* | Webhook signature verification |
| `PLAID_CLIENT_NAME` | No | `Casper` | Shown in Plaid Link UI |
| `PLAID_DEFAULT_COUNTRY_CODES` | No | `US` | Comma-separated |
| `PLAID_DEFAULT_LANGUAGE` | No | `en` | |
| `PLAID_TRANSACTION_SYNC_BATCH_SIZE` | No | `100` | 1–500 |
| `PLAID_MAX_RETRIES` | No | `5` | |
| `PLAID_TOKEN_COLLECTION` | No | `plaid_tokens` | Firestore collection |
| `PLAID_ENCRYPTION_KEY_ID` | No | `projects/casper-2369/locations/global/keyRings/user-data-keyring/cryptoKeys/user-data-key` | KMS key for tokens |

#### JWT Authentication

| Variable | Required | Notes |
|---|---|---|
| `JWT_SECRET` | **Yes** | 64-char hex — `openssl rand -hex 64`. In production, use `JWT_SECRET_NAME` instead. |
| `JWT_SECRET_NAME` | Prod recommended | Full Secret Manager path e.g. `projects/casper-2369/secrets/casper-jwt-secret/versions/latest` |
| `JWT_ALGORITHM` | No | Default `HS256` |
| `JWT_ISSUER` | No | Default `casper-ai` |
| `JWT_AUDIENCE` | No | Default `casper-users` |
| `JWT_ACCESS_TOKEN_EXPIRY` | No | Default `15m` |
| `JWT_REFRESH_TOKEN_EXPIRY` | No | Default `7d` |

#### KMS & Encryption

| Variable | Required | Example | Notes |
|---|---|---|---|
| `KMS_LOCATION` | No | `global` | |
| `ENCRYPTION_KEY_RING` | No | `user-data-keyring` | |
| `ENCRYPTION_KEY_NAME` | No | `user-data-key` | |
| `DEK_KEK_RESOURCE_ID` | No | `projects/casper-2369/locations/global/keyRings/user-data-keyring/cryptoKeys/user-data-key` | Required for envelope encryption of financial data |
| `SECRET_PREFIX` | No | `casper-prod` | Prefix for Secret Manager secret names |

#### Vertex AI / ML

| Variable | Required | Example | Notes |
|---|---|---|---|
| `VERTEX_AI_REGION` | **Yes** | `us-central1` | Required for all ML operations |
| `VERTEX_AI_API_ENDPOINT` | No | `us-central1-aiplatform.googleapis.com` | |
| `ML_BIGQUERY_DATASET_ID` | No | `casper_ml_data` | BigQuery dataset for feature store |
| `ML_PIPELINE_ROOT_GCS_URI` | No | `gs://casper-2369-ml-artifacts/pipelines` | Required for pipeline runs |
| `ML_FEATURE_STORE_ID` | No | `casper_feature_store` | |
| `ML_TRAINING_SERVICE_ACCOUNT` | No | `ml-training@casper-2369.iam.gserviceaccount.com` | |
| `ML_PREDICTION_SERVICE_ACCOUNT` | No | `ml-prediction@casper-2369.iam.gserviceaccount.com` | |
| `ML_ENCRYPTION_KEY_ID` | No | `projects/casper-2369/.../cryptoKeys/ml-key` | |
| `ML_LOG_LEVEL` | No | `info` | |

#### Redis / Caching

| Variable | Required | Example | Notes |
|---|---|---|---|
| `REDIS_URL` | **Yes** (production) | `redis://10.x.x.x:6379` | Use Cloud Memorystore in production. Set up in `terraform/` or manually via GCP console. |

#### WebSocket / Realtime

| Variable | Default | Notes |
|---|---|---|
| `WS_PORT` | `8081` | WebSocket server port |
| `WS_HOST` | `0.0.0.0` | |
| `REALTIME_WS_PORT` | `8082` | Realtime processing WebSocket |

#### External APIs

| Variable | Service | Notes |
|---|---|---|
| `NEWS_API_KEY` | NewsAPI.org | News aggregation |
| `TWITTER_API_KEY` | Twitter / X | Social news |
| `TWITTER_BEARER_TOKEN` | Twitter / X | Required for Twitter API v2 — different from API key |
| `EXCHANGE_RATE_API_KEY` | ExchangeRatesAPI | Currency conversion |
| `NUMBEO_API_KEY` | Numbeo | Cost of living |
| `EXPATISTAN_API_KEY` | Expatistan | Cost of living comparisons |
| `IATA_API_KEY` | IATA | Flight / travel data |
| `WEATHER_API_KEY` | WeatherAPI | Local recommendations |
| `EVENTS_API_KEY` | Ticketmaster / Eventbrite | Local events |
| `FITBIT_CLIENT_ID` | Fitbit | Health tracking |
| `FITBIT_CLIENT_SECRET` | Fitbit | |

#### Rate Limiting

| Variable | Default | Notes |
|---|---|---|
| `RATE_LIMIT_DEFAULT` | `30` | Requests per window — regular users |
| `RATE_LIMIT_ADMIN` | `100` | Requests per window — admin users |
| `RATE_LIMIT_WEBHOOK` | `1000` | Requests per window — webhooks |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Window size in milliseconds |
| `RATE_LIMIT_MESSAGE` | built-in | Custom rate limit error message |

#### Session

| Variable | Default | Notes |
|---|---|---|
| `SESSION_TIMEOUT_MS` | `1800000` | 30 minutes |
| `SESSION_MAX_DATA_SIZE` | `10240` | Bytes |
| `SESSION_CLEANUP_INTERVAL_MS` | `300000` | 5 minutes |
| `MAX_SESSIONS_PER_USER` | built-in | Max concurrent sessions |
| `MAX_CONCURRENT_SYNCS` | `5` | Parallel data sync operations |

#### GDPR / Compliance

| Variable | Default | Notes |
|---|---|---|
| `GDPR_ENABLED` | `true` | |
| `GDPR_DATA_RETENTION_DAYS` | `365` | |
| `GDPR_DELETION_GRACE_PERIOD_DAYS` | `30` | |
| `GDPR_CONSENT_VERSION` | — | Set to current consent version string |
| `GDPR_EXPORT_TIMEOUT_SECONDS` | `300` | |
| `GDPR_EXPORT_URL_EXPIRY_HOURS` | `24` | |

#### Security / User Management

| Variable | Default | Notes |
|---|---|---|
| `MFA_ENABLED` | `true` | |
| `MFA_SMS_ENABLED` | `false` | |
| `MFA_SETUP_GRACE_PERIOD_DAYS` | `7` | |
| `PASSWORD_MIN_LENGTH` | `12` | |
| `PASSWORD_MAX_LENGTH` | `128` | |
| `PASSWORD_EXPIRY_DAYS` | `90` | |
| `PASSWORD_HISTORY_COUNT` | `10` | |
| `PASSWORD_MAX_FAILED_ATTEMPTS` | `5` | |
| `PASSWORD_LOCKOUT_DURATION_MS` | `900000` | 15 minutes |
| `EMAIL_VERIFICATION_TOKEN_EXPIRY` | `86400` | Seconds |
| `USER_MGMT_COLLECTION_PREFIX` | `users` | Firestore collection prefix |

#### Audit Logging

| Variable | Default | Notes |
|---|---|---|
| `AUDIT_LOG_ENABLED` | `true` | |
| `AUDIT_LOG_COLLECTION` | `audit_logs` | |
| `AUDIT_LOG_RETENTION_DAYS` | `2555` | ~7 years (compliance requirement) |
| `AUDIT_LOG_TAMPER_PROTECTION` | `true` | |
| `AUDIT_LOG_BATCH_SIZE` | `100` | |
| `AUDIT_LOG_FLUSH_INTERVAL_MS` | `5000` | |

---

## Step-by-step Deployment

### Step 1 — Infrastructure (Terraform)

```bash
cd terraform/

cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with:
#   project_id           = "casper-2369"
#   billing_account      = "<your-billing-account-id>"
#   organization_id      = ""          # leave empty for personal accounts
#   environment          = "prod"
#   alert_email          = "your@email.com"
#   billing_alert_amount = 200.0

terraform init
terraform plan -out=prod.plan
terraform show prod.plan    # review before applying
terraform apply prod.plan
```

> **Cost note**: Estimated ~$130/month (Bigtable removed — Firestore-only architecture).
> See `docs/deployment/cost-optimized-architecture.md` for breakdown.

### Step 2 — Store secrets in Secret Manager

```bash
# JWT secret
echo -n "$(openssl rand -hex 64)" | \
  gcloud secrets create casper-jwt-secret \
    --project casper-2369 --data-file=-

# Telegram
echo -n "YOUR_BOT_TOKEN" | \
  gcloud secrets create casper-telegram-bot-token \
    --project casper-2369 --data-file=-

echo -n "$(openssl rand -hex 32)" | \
  gcloud secrets create casper-webhook-secret-token \
    --project casper-2369 --data-file=-

# Plaid
echo -n "YOUR_PLAID_CLIENT_ID" | \
  gcloud secrets create casper-plaid-client-id \
    --project casper-2369 --data-file=-

echo -n "YOUR_PLAID_SECRET" | \
  gcloud secrets create casper-plaid-secret \
    --project casper-2369 --data-file=-

echo -n "$(openssl rand -hex 32)" | \
  gcloud secrets create casper-plaid-webhook-secret \
    --project casper-2369 --data-file=-

# Google OAuth
echo -n "YOUR_OAUTH_CLIENT_SECRET" | \
  gcloud secrets create casper-google-oauth-client-secret \
    --project casper-2369 --data-file=-
```

### Step 3 — Create the Dockerfile

Create `Dockerfile` at the project root (see the [Dockerfile section](#dockerfile) above).

### Step 4 — Build and push Docker image

```bash
cd /c/Users/shash/Documents/Casper

# Compile TypeScript
npx tsc

# Build image
docker build -t gcr.io/casper-2369/casper-api:v1.0.0 .

# Authenticate Docker with GCR
gcloud auth configure-docker

# Push
docker push gcr.io/casper-2369/casper-api:v1.0.0
```

### Step 5 — Deploy to Cloud Run

```bash
gcloud run deploy casper-api \
  --image gcr.io/casper-2369/casper-api:v1.0.0 \
  --region us-central1 \
  --platform managed \
  --allow-unauthenticated \
  --port 8080 \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 1 \
  --max-instances 20 \
  --set-env-vars "NODE_ENV=production" \
  --set-env-vars "GOOGLE_CLOUD_PROJECT=casper-2369" \
  --set-env-vars "GCP_PROJECT=casper-2369" \
  --set-env-vars "GCP_PROJECT_ID=casper-2369" \
  --set-env-vars "GOOGLE_CLOUD_REGION=us-central1" \
  --set-env-vars "FIRESTORE_DATABASE_ID=(default)" \
  --set-env-vars "VERTEX_AI_REGION=us-central1" \
  --set-env-vars "VERTEX_AI_API_ENDPOINT=us-central1-aiplatform.googleapis.com" \
  --set-env-vars "PLAID_ENVIRONMENT=production" \
  --set-env-vars "PLAID_CLIENT_NAME=Casper" \
  --set-env-vars "PLAID_DEFAULT_COUNTRY_CODES=US" \
  --set-env-vars "WEBHOOK_URL=https://casper-prod-380451803469.us-central1.run.app" \
  --set-env-vars "WEBHOOK_PATH=/webhook" \
  --set-env-vars "PLAID_WEBHOOK_BASE_URL=https://casper-prod-380451803469.us-central1.run.app" \
  --set-env-vars "GOOGLE_OAUTH_REDIRECT_URI=https://casper-prod-380451803469.us-central1.run.app/auth/google/callback" \
  --set-env-vars "KMS_LOCATION=global" \
  --set-env-vars "ENCRYPTION_KEY_RING=user-data-keyring" \
  --set-env-vars "ENCRYPTION_KEY_NAME=user-data-key" \
  --set-env-vars "LOG_LEVEL=info" \
  --set-env-vars "AUDIT_LOG_ENABLED=true" \
  --set-env-vars "GDPR_ENABLED=true" \
  --set-env-vars "MFA_ENABLED=true" \
  --set-secrets "TELEGRAM_BOT_TOKEN=casper-telegram-bot-token:latest" \
  --set-secrets "WEBHOOK_SECRET_TOKEN=casper-webhook-secret-token:latest" \
  --set-secrets "JWT_SECRET=casper-jwt-secret:latest" \
  --set-secrets "PLAID_CLIENT_ID=casper-plaid-client-id:latest" \
  --set-secrets "PLAID_SECRET=casper-plaid-secret:latest" \
  --set-secrets "PLAID_WEBHOOK_SECRET=casper-plaid-webhook-secret:latest" \
  --set-secrets "GOOGLE_OAUTH_CLIENT_SECRET=casper-google-oauth-client-secret:latest"
```

> Set `ADMIN_USER_IDS`, `GOOGLE_OAUTH_CLIENT_ID`, `REDIS_URL`, and any external API keys (`NEWS_API_KEY`, `WEATHER_API_KEY`, etc.) via `--set-env-vars` or additional `--set-secrets` entries as needed.

### Step 6 — Register Telegram webhook

```bash
BOT_TOKEN="YOUR_TELEGRAM_BOT_TOKEN"
WEBHOOK_SECRET="YOUR_WEBHOOK_SECRET_TOKEN"   # value stored in casper-webhook-secret-token
SERVICE_URL="https://casper-prod-380451803469.us-central1.run.app"

curl -X POST "https://api.telegram.org/bot${BOT_TOKEN}/setWebhook" \
  -H "Content-Type: application/json" \
  -d "{
    \"url\": \"${SERVICE_URL}/webhook\",
    \"secret_token\": \"${WEBHOOK_SECRET}\",
    \"allowed_updates\": [\"message\", \"callback_query\", \"inline_query\"]
  }"

# Confirm registration
curl "https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo"
```

### Step 7 — Verify deployment

```bash
SERVICE_URL="https://casper-prod-380451803469.us-central1.run.app"

curl -f "${SERVICE_URL}/health" && echo "Health OK"
curl -f "${SERVICE_URL}/ready"  && echo "Ready OK"

# Tail live logs
gcloud run services logs tail casper-api --region us-central1
```

---

## Running tests

```bash
cd tests
npm install
npm test                      # all tests
npm run test:unit             # unit only
npm run test:integration      # integration only
npm run test:security         # security checks
```

Minimum coverage requirement: **80%** per module.

---

## Blue-green rollout (updates)

```bash
# 1. Build and push new version
docker build -t gcr.io/casper-2369/casper-api:v1.1.0 .
docker push gcr.io/casper-2369/casper-api:v1.1.0

# 2. Deploy new revision — no traffic yet
gcloud run deploy casper-api \
  --image gcr.io/casper-2369/casper-api:v1.1.0 \
  --region us-central1 \
  --no-traffic

# 3. Send 10% canary traffic
gcloud run services update-traffic casper-api \
  --region us-central1 \
  --to-revisions LATEST=10

# 4. Promote to 100% after validation
gcloud run services update-traffic casper-api \
  --region us-central1 \
  --to-latest
```

---

## Rollback

```bash
# List all revisions
gcloud run revisions list --service casper-api --region us-central1

# Route 100% to a stable revision
gcloud run services update-traffic casper-api \
  --region us-central1 \
  --to-revisions REVISION_NAME=100
```

Automatic rollback triggers:
- Error rate > 5% for 5 consecutive minutes
- p95 response time > 500ms for 5 consecutive minutes
- Health check failures ≥ 3 consecutive

---

## Post-deployment monitoring

```bash
# Error logs
gcloud logging read \
  'resource.type="cloud_run_revision" severity>=ERROR' \
  --project casper-2369 --limit 50

# Cloud Monitoring dashboard
# https://console.cloud.google.com/monitoring/dashboards?project=casper-2369
```

Key metrics to watch (first 24 hours):

| Metric | Target |
|---|---|
| Request latency p95 | < 200ms |
| Error rate | < 0.1% |
| Telegram webhook delivery | > 99% |
| Plaid sync completion | No failures |
| Firestore read/write latency | < 50ms |

---

## Related docs

| File | Purpose |
|---|---|
| `docs/deployment/production-deployment-checklist.md` | Sign-off checklist before go-live |
| `docs/deployment/security-compliance-validation.md` | PCI DSS / GDPR compliance steps |
| `docs/deployment/production-monitoring-maintenance.md` | Ongoing ops and alerting |
| `docs/deployment/cost-optimized-architecture.md` | Firestore-only cost breakdown |
| `plans/iam-security-best-practices.md` | Service account permission design |
| `plans/key-management-best-practices.md` | KMS key rotation procedures |
| `terraform/terraform.tfvars.example` | Terraform variable reference |
| `.env.example` | Full environment variable template |
