# Casper — AI Personal Assistant

Casper is a production-ready AI personal assistant delivered through a **Telegram bot**, built entirely on Google Cloud Platform. It combines financial tracking, calendar and email management, health monitoring, travel research, news aggregation, and local recommendations into a single conversational interface.

## Features

| Category | Capabilities |
|---|---|
| **Finance** | Live bank balances, transaction history, spending analysis, budget tracking — via Plaid |
| **AI Insights** | Spending pattern analysis, investment recommendations, personalized life insights — via Vertex AI & Gemini |
| **Health** | Activity logging, Fitbit & Google Fit integration, meal tracking |
| **Calendar & Email** | Gmail and Google Calendar management via OAuth |
| **Travel** | Destination research, visa requirements, cost of living, weather |
| **News** | Curated news aggregation (tech, finance, science, world) |
| **Local** | Location-based recommendations via Google Places |

## Tech Stack

- **Runtime**: Node.js + TypeScript (`ES2020`, `commonjs`)
- **Bot interface**: Telegram (webhook-based, via Cloud Run)
- **Cloud platform**: Google Cloud Platform (`casper-2369`)
- **Database**: Firestore
- **ML**: Vertex AI + Gemini
- **Secrets**: Cloud Secret Manager + Cloud KMS (envelope encryption)
- **IaC**: Terraform
- **Financial data**: Plaid (production)
- **Health data**: Fitbit, Google Fit

## Project Structure

```
src/
  bot/              # Telegram webhook server, command handlers, session management
  financial/        # Plaid integration, PCI DSS encryption, ML categorization
  ml/               # Vertex AI models, feature store, A/B testing
  integrations/     # Google OAuth (Gmail, Calendar), Plaid SDK wrapper
  health/           # Activity & health tracking
  travel/           # Travel & immigration research
  news/             # News aggregation pipeline
  recommendations/  # Local recommendations engine
  users/            # User management (GDPR-compliant)
  utils/            # Encryption, secrets, Firestore helpers
  api/              # Express API routes and middleware
terraform/          # All GCP infrastructure (networking, IAM, KMS, Firestore, Vertex AI)
tests/              # unit/, integration/, security/, terraform/, per-feature suites
plans/              # Architecture blueprints, roadmap, security docs
docs/               # Deployment guides, cost optimization, compliance docs
```

## Bot Commands

```
/start       — Onboarding
/help        — Command reference

# Finance
/connect     — Link your bank account via Plaid
/disconnect  — Unlink your bank account
/balance     — Live account balances
/dashboard   — Full financial overview
/spending    — Spending breakdown (daily/weekly/monthly/yearly)
/analyze     — AI-powered spending insights
/budget      — Budget status
/portfolio   — Investment portfolio

# Health
/health      — Unified health dashboard
/fitbit      — Connect Fitbit or view today's stats
/googlefit   — Connect Google Fit or view today's activity
/activity    — Log a physical activity
/meals       — Log or view meals

# Travel & Info
/travel      — Destination research (visa, budget, tips)
/weather     — Weather and climate info

# AI
/ask         — Ask Casper anything in natural language
/insights    — Personalized AI insights
```

## Architecture

- **Networking**: Custom VPC, private subnets, zero-trust firewall, Cloud NAT, Private Google Access
- **IAM**: 8 custom service accounts, 5 custom roles — least-privilege throughout
- **Secrets**: Cloud KMS with automatic key rotation; separate key rings for user data, financial data, and API keys
- **Bot**: Cloud Run (`casper-bot`) serving the Telegram webhook; zero-downtime deployments
- **ML models**: Spending pattern analysis, time management optimization, investment strategy, NLP pipeline (intent classification, sentiment, summarization)
- **Compliance**: PCI DSS financial encryption, GDPR data controls, audit logging, SOC 2-aligned controls

## Performance Targets

| Metric | Target |
|---|---|
| Response time (p95) | < 200ms |
| Uptime | 99.99% |
| Error rate | < 0.1% |
| Security | Zero critical vulnerabilities |

## Getting Started

### Prerequisites

- Node.js 20+
- A GCP project with billing enabled
- Terraform 1.x
- A Telegram bot token (from [@BotFather](https://t.me/botfather))
- Plaid account (production or sandbox)

### Local Development

```bash
# 1. Clone the repo
git clone <repo-url>
cd casper

# 2. Install dependencies
npm install --legacy-peer-deps
cd src/bot && npm install --legacy-peer-deps && cd ../..

# 3. Configure environment
cp .env.example .env.development
# Fill in your credentials (see .env.example for all required vars)

# 4. Start the bot locally
npm run dev
```

### Environment Variables

Copy `.env.example` to `.env.development` and fill in the required values. Key variables:

| Variable | Description |
|---|---|
| `TELEGRAM_BOT_TOKEN` | From [@BotFather](https://t.me/botfather) |
| `GOOGLE_CLOUD_PROJECT` | Your GCP project ID |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to service account JSON |
| `PLAID_CLIENT_ID` | Plaid dashboard client ID |
| `PLAID_SECRET` | Plaid sandbox or production secret |
| `PLAID_ENVIRONMENT` | `sandbox` or `production` |
| `GEMINI_API_KEY` | Google Gemini API key |
| `WEBHOOK_URL` | Public HTTPS URL for the Telegram webhook |

### Infrastructure (Terraform)

```bash
cd terraform
terraform init
terraform plan -var-file="production.tfvars"
terraform apply
```

### Build & Deploy

```bash
# Compile TypeScript
npx tsc -p tsconfig.build.json

# Deploy to Cloud Run
gcloud run deploy casper-bot \
  --source . \
  --region=us-central1 \
  --project=<your-project-id> \
  --env-vars-file=cloudrun-env.yaml

# Register Telegram webhook
curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \
  -d "url=https://<your-cloud-run-url>/webhook"
```

### Running Tests

```bash
cd tests
npm install
npm test

# Specific suite
npx jest tests/unit/financial/
```

Minimum 80% coverage required per module. Test suites: `unit/`, `integration/`, `security/`, `terraform/`, and per-feature suites under `tests/bot/`, `tests/financial/`, `tests/ml/`, etc.

## Security

- All secrets stored in Cloud Secret Manager — never hardcoded
- Financial data encrypted at rest via Cloud KMS (PCI DSS compliant)
- GDPR-compliant user data controls with deletion and export workflows
- Audit logging across all services with tamper protection
- Zero-trust networking — deny-all default firewall
- Service accounts scoped to least privilege

## License

Private repository — all rights reserved.
