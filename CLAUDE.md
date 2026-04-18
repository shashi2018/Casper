# Casper AI Personal Assistant

## Project Overview

Casper is a production-ready AI-powered personal assistant delivered via a **Telegram bot**, built on Google Cloud Platform. It integrates financial tracking, calendar/email management, AI/ML-driven insights, health tracking, travel research, news aggregation, and local recommendations into a single conversational interface.

All 5 development phases are complete. The project is ready for deployment.

## Tech Stack

- **Runtime**: Node.js with TypeScript (`ES2020`, `commonjs`)
- **Framework**: Express 5
- **Cloud Platform**: Google Cloud Platform (GCP)
- **Bot Interface**: Telegram (webhook-based, via Cloud Run)
- **Primary Database**: Firestore (migrated from Bigtable for cost optimization)
- **ML Platform**: Vertex AI
- **Key dependencies**: `plaid`, `@google-cloud/bigtable`, `@google-cloud/kms`, `@google-cloud/secret-manager`, `jsonwebtoken`, `dotenv`
- **Testing**: Jest
- **IaC**: Terraform

## Project Structure

```
src/
  api/              # Express API (routes, middleware, config, types)
  bot/              # Telegram bot (webhook, commands, session, rate-limiting)
  users/            # User management (GDPR-compliant)
  financial/        # Plaid integration, encryption (PCI DSS), categorization, analytics
  ml/               # Vertex AI models, feature store, A/B testing, monitoring
  integrations/     # Google OAuth (Gmail, Calendar), Plaid
  pipelines/        # Data sync pipeline (Cloud Functions + Pub/Sub)
  health/           # Health & activity tracking
  travel/           # Travel & immigration research
  news/             # News aggregation
  recommendations/  # Local recommendations engine
  utils/            # Shared: encryption, secrets, Firestore helpers
  cache/            # Caching layer
  events/           # Event bus
terraform/          # All IaC modules (networking, IAM, KMS, secrets, Firestore, Vertex AI)
tests/              # unit/, integration/, security/, terraform/, and per-feature suites
plans/              # Architecture blueprints, roadmap, security docs
docs/               # Deployment guides, checklists, cost-optimization docs
```

## Path Aliases

Defined in `tsconfig.json` — use these in imports:

| Alias | Path |
|---|---|
| `@casper/bot/*` | `src/bot/*` |
| `@casper/users/*` | `src/users/*` |
| `@casper/financial/*` | `src/financial/*` |
| `@casper/ml/*` | `src/ml/*` |
| `@casper/encryption/*` | `src/utils/encryption/*` |
| `@casper/secrets/*` | `src/utils/secrets/*` |
| `@casper/integrations/*` | `src/integrations/*` |
| `@casper/travel/*` | `src/travel/*` |
| `@casper/health/*` | `src/health/*` |
| `@casper/recommendations/*` | `src/recommendations/*` |
| `@/*` | `src/*` |

## Architecture Highlights

- **GCP project**: `casper-ai-assistant` with 29+ enabled APIs
- **Networking**: Custom VPC (`casper-vpc`), private subnets, zero-trust firewall (deny-all default), Cloud NAT, Private Google Access
- **IAM**: 8 custom service accounts, 5 custom roles — least-privilege throughout
- **Secrets**: Cloud KMS with automatic key rotation; separate key rings for user data, financial data, and API keys; envelope encryption pattern
- **Database**: Firestore as the primary store (migrated from Bigtable in Task 5.0 for cost savings)
- **Bot**: Cloud Run webhook server; rate-limiting, session management, command routing
- **ML models** (Vertex AI): Spending pattern analysis, time management optimization, investment strategy recommendations, NLP pipeline (intent classification, sentiment, summarization)
- **Financial**: Plaid bank linking + transaction sync; PCI DSS-compliant encryption; ML-based categorization

## Development Commands

```bash
# Compile TypeScript
npx tsc

# Run tests (from tests/ directory — has its own package.json)
cd tests && npm test

# Run a specific test file
npx jest tests/unit/financial/...

# Terraform (from terraform/)
terraform init
terraform plan
terraform apply
```

## Testing Standards

- Minimum **80% coverage** required per module
- Test suites: `tests/unit/`, `tests/integration/`, `tests/security/`, `tests/terraform/`
- Per-feature suites: `tests/bot/`, `tests/users/`, `tests/financial/`, `tests/ml/`, `tests/health/`, `tests/travel/`, `tests/phase-5/`

## Performance Targets

| Metric | Target |
|---|---|
| Response time (p95) | < 200ms |
| Uptime | 99.99% |
| Error rate | < 0.1% |
| Security | Zero critical vulnerabilities |

## Security Requirements

- All secrets via Cloud Secret Manager — never hardcoded
- Financial data encrypted at rest (PCI DSS)
- User data with GDPR compliance controls
- Audit logging enabled across all services
- Service accounts scoped to least privilege

## Key Documentation

- `plans/casper-architecture-blueprint.md` — overall architecture
- `plans/implementation-roadmap.md` — phased build plan
- `plans/iam-security-best-practices.md` — IAM guidance
- `plans/key-management-best-practices.md` — KMS patterns
- `docs/deployment/production-deployment-checklist.md` — pre-deploy checklist
- `docs/deployment/cost-optimized-architecture.md` — Bigtable → Firestore migration rationale
- `docs/deployment/security-compliance-validation.md` — compliance validation
- `sprint_board.md` — full task history and phase completion status
- `session_summary.json` — machine-readable project state

## Current Status

All 5 phases complete (as of 2026-04-10). Phase 5 advanced features (Health, Travel, News, Local Recommendations) are implemented. Next steps are production deployment and post-launch monitoring.

## Project Context: 
When asked to create new features, always check plans/implementation-roadmap.md first to ensure alignment.
## Style Rule: 
Keep Express route handlers thin by delegating all business logic to the appropriate module (e.g., @casper/financial), utilize path aliases for all imports, and include JSDoc comments for every public function."