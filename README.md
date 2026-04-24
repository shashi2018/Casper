# Casper — AI Personal Assistant

Casper is a production-ready AI personal assistant delivered through a **Telegram bot** and **voice interface**, built entirely on Google Cloud Platform. It combines an LLM orchestrator, financial tracking, calendar and email management, health monitoring, travel research, news aggregation, and local recommendations into a single conversational interface.

## Features

| Category | Capabilities |
|---|---|
| **Orchestrator** | LLM-backed brain (Claude via Anthropic API) — intent routing, tiered model selection (Haiku/Sonnet/Opus), workspace-driven personality |
| **Voice** | WebSocket voice loop — Google Cloud STT (Chirp 3 HD) + TTS (Neural2), ambient orb UI, Firebase-authenticated sessions |
| **Autonomy** | `executeIfAllowed` framework — three permission levels (observe/supervised/auto), action log, Telegram approval callbacks |
| **Proactive** | Scheduled memory briefs, anomaly detection, daily summaries — via Cloud Scheduler + OIDC-authenticated jobs |
| **Finance** | Live bank balances, transaction history, spending analysis, budget tracking — via Plaid (production) |
| **AI Insights** | Spending pattern analysis, investment recommendations, personalized life insights — via Vertex AI & Gemini |
| **Health** | Activity logging, Fitbit & Google Fit integration, meal tracking |
| **Calendar & Email** | Gmail and Google Calendar management via OAuth |
| **Travel** | Destination research, visa requirements, cost of living, weather |
| **News** | Curated news aggregation (tech, finance, science, world) |
| **Local** | Location-based recommendations via Google Places |

## Tech Stack

- **Runtime**: Node.js 20+ + TypeScript (`ES2020`, `commonjs`)
- **Bot interface**: Telegram (webhook-based, via Cloud Run; async 200-first processing)
- **Voice interface**: WebSocket (`ws` library) + Next.js 16 frontend (App Router)
- **LLM**: Claude via Anthropic API (direct, with prompt caching) — Haiku/Sonnet/Opus tiered
- **Cloud platform**: Google Cloud Platform (`casper-2369`)
- **Database**: Firestore
- **ML**: Vertex AI + Gemini
- **Logging**: Winston structured logging → Cloud Logging (`jsonPayload` + severity)
- **Secrets**: Cloud Secret Manager + Cloud KMS (envelope encryption)
- **IaC**: Terraform
- **Scheduling**: Cloud Scheduler + OIDC-authenticated job endpoints
- **Financial data**: Plaid (production)
- **Health data**: Fitbit, Google Fit
- **Voice STT/TTS**: Google Cloud Speech-to-Text (Chirp 3 HD) + Text-to-Speech (Neural2)

## Project Structure

```
src/
  bot/              # Telegram webhook server, command handlers, session management
  orchestrator/     # LLM brain — workspace loader, intent router, model tiering
    workspace/
      files/        # IDENTITY.md, SOUL.md, TOOLS.md, AGENTS.md, USER.md (committed)
  voice/            # WebSocket server, STT/TTS pipeline, audio streaming
  financial/        # Plaid integration, PCI DSS encryption, ML categorization
  ml/               # Vertex AI models, feature store, A/B testing
  integrations/     # Google OAuth (Gmail, Calendar), Plaid SDK wrapper
  health/           # Activity & health tracking
  travel/           # Travel & immigration research
  news/             # News aggregation pipeline
  recommendations/  # Local recommendations engine
  users/            # User management (GDPR-compliant)
  utils/            # Encryption, secrets, Firestore helpers, Winston logger
  api/              # Express API routes and middleware
web/                # Next.js 16 frontend (App Router) — voice orb UI, dashboard
terraform/          # All GCP infrastructure (networking, IAM, KMS, Firestore, Vertex AI, Scheduler)
tests/              # unit/, integration/, security/, terraform/, per-feature suites
plans/              # Architecture blueprints, roadmap, security docs
docs/               # Deployment guides, testing guide, compliance docs
```

## Bot Commands

```
/start       — Onboarding
/help        — Command reference

# AI (Orchestrator)
/ask         — Ask Casper anything — routes through LLM orchestrator
/insights    — Personalized AI insights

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
```

## Architecture

- **Networking**: Custom VPC, private subnets, zero-trust firewall, Cloud NAT, Private Google Access
- **IAM**: 8 custom service accounts, 5 custom roles — least-privilege throughout
- **Secrets**: Cloud KMS with automatic key rotation; separate key rings for user data, financial data, and API keys
- **Bot**: Cloud Run (`casper-bot`) serving the Telegram webhook; async processing (200 returned immediately), zero-downtime deployments
- **Orchestrator**: Workspace files (IDENTITY/SOUL/TOOLS/AGENTS/USER) loaded at boot; LLM calls tiered by complexity; Firestore-backed user memory
- **Autonomy**: Every world-mutating action goes through `executeIfAllowed` — policy evaluated before execution, full audit log in Firestore
- **Proactive**: Cloud Scheduler fires OIDC-authenticated jobs for daily briefs, anomaly scans, and memory consolidation
- **ML models**: Spending pattern analysis, time management optimization, investment strategy, NLP pipeline (intent classification, sentiment, summarization)
- **Security**: Webhook IP validation + secret token enforcement, strict CORS (no wildcard), JWT-verified API auth, all secrets via Secret Manager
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
