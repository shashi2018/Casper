# Casper AI Personal Assistant — Architect Briefing
**Date:** 2026-04-21  
**Status:** Phases 1–5 complete + Voice Interface complete. Ready to plan next features.

---

## What Casper Is

Casper is a production-ready AI-powered personal assistant accessible via two interfaces:
- **Telegram bot** — webhook-based, deployed on Cloud Run
- **Voice interface** — real-time WebSocket audio streaming with an ambient orb UI (newly added)

It runs entirely on **Google Cloud Platform** (project: `casper-ai-assistant`, 29+ APIs enabled), written in **Node.js + TypeScript**.

---

## Completed Work

### Phase 1 — Foundation Infrastructure ✅
| Task | What Was Built |
|---|---|
| 1.1 GCP Project Setup | Project `casper-ai-assistant`, 29+ APIs enabled, billing alerts, Cloud Monitoring dashboard |
| 1.2 VPC & Network Security | Custom VPC `casper-vpc`, private subnets, zero-trust firewall (deny-all default), Cloud NAT, Private Google Access |
| 1.3 IAM & Security | 8 custom service accounts, 5 custom roles, least-privilege throughout, audit logging |
| 1.4 Cloud KMS & Secret Manager | Key rings for user data / financial data / API keys, automatic key rotation, envelope encryption pattern, utility library |
| 1.5 Telegram Bot Framework | Cloud Run webhook server, rate limiting, user session management, command routing, Firestore persistence |

**IaC:** All infra in `terraform/` with modules for networking, IAM, KMS, secrets, bot, Firestore, Vertex AI.

---

### Phase 2 — Core Data Layer ✅
| Task | What Was Built |
|---|---|
| 2.1 Firestore Schema | 4 main collections, 29 composite indexes |
| 2.2 Cloud Bigtable Setup | Time-series store, optimal row key design (later migrated to Firestore — see 5.0) |
| 2.3 User Management | GDPR-compliant user profiles, audit trail, subscription management |
| 2.4 Google OAuth | Gmail + Calendar OAuth 2.0 integration, token refresh, scoped access |
| 2.5 Data Sync Pipeline | Cloud Functions + Pub/Sub pipeline for Gmail and Calendar sync with conflict resolution |

---

### Phase 3 — Financial Integration ✅
| Task | What Was Built |
|---|---|
| 3.1 Plaid Integration | Bank account linking, transaction sync, production Plaid API |
| 3.2 Financial Data Encryption | PCI DSS-compliant encryption at rest, KMS-backed, audit logger, compliance validator |
| 3.3 Transaction Categorization | ML-based categorizer, rule engine, confidence scorer |
| 3.4 Financial Analytics Dashboard | Telegram bot commands: `/dashboard`, `/spending`, `/balance` |

**Browser flow:** `/plaid/link` → Plaid Link JS → `/plaid/callback` → Firestore → Telegram notification.

---

### Phase 4 — AI/ML Pipeline ✅
| Task | What Was Built |
|---|---|
| 4.1 Vertex AI Infrastructure | Training pipelines, feature store, model versioning, A/B testing framework, drift monitoring |
| 4.2 Spending Pattern Analysis | Time-series spending trends, anomaly detection, expense prediction, budget recommendations |
| 4.3 Time Management Model | Calendar productivity analysis, meeting optimization, task prioritization, conflict resolution |
| 4.4 Investment Strategy | Portfolio performance, risk assessment, rebalancing recommendations, market trend integration |
| 4.5 NLP Pipeline | Intent classification, sentiment analysis, content summarization, query understanding |

---

### Phase 5 — Advanced Features ✅
| Task | What Was Built |
|---|---|
| 5.0 Bigtable → Firestore Migration | Cost optimization: replaced Bigtable time-series store with Firestore |
| 5.1 Health & Activity Tracking | Fitbit + Google Fit OAuth integration, activity/sleep/heart-rate data, health metrics, goal tracking |
| 5.2 Travel & Immigration Research | Immigration policy research, visa analysis, cost-of-living comparisons, country recommendations |
| 5.3 News & Intelligence Aggregation | Multi-source news (space, politics, science, AI), relevance scoring, personalized digest, trend alerts |
| 5.4 Local Recommendations Engine | Weather-driven suggestions, event discovery, restaurant/entertainment recommendations |

**OAuth flows added:** Fitbit (`/fitbit/callback`) and Google Fit (`/auth/google/callback`) handled in the Express server.

---

### Voice Interface ✅ (New — added April 2026)

Six tasks completed this session. This is a new interaction channel layered on top of the existing Telegram bot.

#### Backend (Node.js / TypeScript)

**`src/bot/voice/websocket.ts`**
- `attachVoiceWebSocket(server: http.Server)` — called inside `startServer()` after the HTTP server starts
- Intercepts the HTTP `upgrade` event; only handles `/voice` path
- Extracts `?auth_token=` from query params, verifies via `firebase-admin` before upgrading — rejects with HTTP 401 otherwise
- Stores `uid` on the socket via `AuthenticatedSocket` interface
- Accepts binary audio chunks, routes to mock STT, responds with `{ type: "status", status: "thinking" }` then `{ type: "transcript", text: "mock text" }`

**`src/bot/voice/stt-service.ts`**
- `createSttStream()` — returns an `SttStream` (Node.js `Transform`)
- Pipes binary audio chunks into `@google-cloud/speech` streaming recognition
- Emits `transcript` events: `{ isFinal: boolean, text: string }`
- Emits `error` events on failure
- Config: `en-US`, `LINEAR16`, `16000 Hz`, interim results enabled
- TODO block marking where Vertex AI NLP pipeline (intent classification from `src/ml/`) hooks in post-recognition

#### Frontend (`web/` — Next.js 14 App Router + TypeScript)

**`web/store/useCasperStore.ts`** — Zustand store with `subscribeWithSelector`
- `OrbState`: `'idle' | 'listening' | 'thinking' | 'speaking' | 'error' | 'disconnected'`
- State: `orbState`, `transcript`, `sessionUid`
- Actions: `setOrbState`, `setTranscript`, `setSessionUid`, `reset`

**`web/hooks/useCasperSocket.ts`** — raw WebSocket hook (no socket.io)
- Connects to `NEXT_PUBLIC_CASPER_WS_URL/voice?auth_token=<token>`
- Auth token: currently mocked, TODO to replace with `firebase/auth` `getIdToken()`
- Message routing: `transcript` → `setTranscript` + `setOrbState('speaking')`; `status:thinking` → `setOrbState('thinking')`
- Exponential backoff on close: 1s → 2s → 4s → 8s → capped at 30s; resets on successful open
- Sets `orbState` to `'disconnected'` while reconnecting
- Exposes: `{ sendAudioChunk(buffer: ArrayBuffer): void, isConnected: boolean }`
- Cleans up socket and timers on unmount

**`web/components/CasperOrb.tsx`** — ambient orb UI
- 200×200px circle, subscribes only to `orbState` via selector
- Dynamic CSS class per state; `role="img"` with descriptive `aria-label`
- No transcript text rendered inside the orb

**`web/components/Orb.module.css`** — CSS animations per state:
- `idle` — soft indigo, 3s breathing scale (`ease-in-out infinite alternate`)
- `listening` — bright blue, 0.8s expanding box-shadow pulse
- `thinking` — spinning conic-gradient blue/purple/cyan, 2s linear
- `speaking` — emerald green, 0.3s modulated glow
- `error`/`disconnected` — static dim red glow, no animation

**`web/app/page.tsx`** — main page
- Calls `useCasperSocket()` at top level
- Renders `<CasperOrb />` centered on `#0f0f0f` background
- Renders `<TranscriptDisplay />` below (separate component, subscribes only to `transcript`)
- Hold-to-speak microphone button using `MediaRecorder` API (250ms chunks)
- Record start → `setOrbState('listening')`; record stop → `setOrbState('thinking')`

**`web/app/layout.tsx`** — title: `Casper`, description: `AI Personal Assistant`  
**`web/.env.local.example`** — `NEXT_PUBLIC_CASPER_WS_URL`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`

---

## Project Structure

```
casper/
├── src/
│   ├── api/              # Express API (routes, middleware, types)
│   ├── bot/              # Telegram bot + voice WebSocket
│   │   ├── voice/
│   │   │   ├── websocket.ts    # WS server, Firebase auth, mock STT
│   │   │   └── stt-service.ts  # Google Cloud Speech Transform stream
│   │   ├── commands/     # /start, /help, /dashboard, /spending, /balance, /health, /fitbit, /googlefit...
│   │   ├── session/      # Session manager + Firestore storage
│   │   ├── rate-limiting/
│   │   ├── webhook/
│   │   └── services/     # plaid, fitbit, googlefit
│   ├── users/            # GDPR-compliant user management
│   ├── financial/        # Encryption, categorization, analytics
│   ├── ml/               # Vertex AI models + NLP pipeline
│   ├── integrations/     # Google OAuth, Plaid SDK wrappers
│   ├── pipelines/        # Cloud Functions + Pub/Sub data sync
│   ├── health/           # Health & activity tracking
│   ├── travel/           # Travel & immigration research
│   ├── news/             # News aggregation
│   ├── recommendations/  # Local recommendations engine
│   └── utils/            # Encryption, secrets, Firestore helpers
├── web/                  # Next.js 14 — voice/orb frontend
│   ├── app/              # App Router (page.tsx, layout.tsx)
│   ├── store/            # Zustand (useCasperStore)
│   ├── hooks/            # useCasperSocket
│   └── components/       # CasperOrb, TranscriptDisplay
├── terraform/            # IaC — networking, IAM, KMS, secrets, Firestore, Vertex AI
├── tests/                # unit/, integration/, security/, terraform/, per-feature suites
├── plans/                # Architecture blueprints, roadmap, security docs
└── docs/                 # Deployment guides, cost optimization, compliance validation
```

---

## Tech Stack Summary

| Layer | Technology |
|---|---|
| Runtime | Node.js + TypeScript (ES2020, commonjs) |
| Bot framework | Express 5 + node-telegram-bot-api |
| Frontend | Next.js 14 App Router + TypeScript |
| State management | Zustand + subscribeWithSelector |
| Cloud platform | GCP (project: `casper-ai-assistant`) |
| Database | Firestore (primary), Cloud Bigtable (legacy time-series) |
| ML | Vertex AI |
| Auth | Firebase Admin SDK (WebSocket), Google OAuth 2.0 (Gmail/Calendar) |
| Financial | Plaid (production), PCI DSS encryption via Cloud KMS |
| Health | Fitbit API, Google Fit API |
| Speech | Google Cloud Speech-to-Text (streaming) |
| Real-time | Native WebSocket (`ws` library) |
| Secrets | Cloud Secret Manager + Cloud KMS envelope encryption |
| IaC | Terraform |
| Testing | Jest, 80% coverage minimum |

---

## Performance & Quality Targets

| Metric | Target |
|---|---|
| Response time (p95) | < 200ms |
| Uptime | 99.99% |
| Error rate | < 0.1% |
| Security | Zero critical vulnerabilities |
| Test coverage | ≥ 80% per module |

---

## Known TODOs / Open Items

1. **Real Firebase auth in voice hook** — `useCasperSocket` uses a mock token; needs `firebase/auth` `getIdToken()` wired in
2. **STT → WebSocket wiring** — `stt-service.ts` (real Speech-to-Text) is not yet connected to the WebSocket handler; still using the mock response loop
3. **Vertex AI NLP post-processing** — `stt-service.ts` has a TODO block to pipe final transcripts into `src/ml/` intent classification
4. **Production deployment** — Cloud Run services, Terraform apply, environment variables in Secret Manager
5. **Voice frontend Firebase init** — `web/` has no Firebase SDK initialized yet; needed for real auth token retrieval

---

## How to Run

```bash
# Backend
npx tsc           # compile TypeScript
npm start         # start bot + WebSocket server

# Frontend (voice UI)
cd web
cp .env.local.example .env.local   # fill in values
npm run dev       # Next.js dev server at localhost:3000

# Tests
cd tests && npm test

# Infrastructure
cd terraform && terraform init && terraform plan
```
