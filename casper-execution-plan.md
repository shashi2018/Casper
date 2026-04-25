# Casper — Execution Plan for Claude Code

**Owner:** Shashi
**Last updated:** 2026-04-21
**Budget:** < $20 / month
**Stack:** Node.js + TypeScript, GCP (`casper-ai-assistant`), Gemini via Vertex AI

---

## Working agreements (apply to every task)

Claude Code: read this section before starting any task. These are non-negotiable.

1. **Read before editing.** Before touching a file, view it. Before adding a feature, check `casper-phase-6-roadmap.md` and `casper-complete-reference.md` for the agreed-upon design. Don't invent architecture.
2. **No hardcoded secrets. Ever.** Always pull from Secret Manager. If a `.env` file appears anywhere with real credentials, stop and ask.
3. **Autonomy framework for any write-effect action.** Any function that moves money, sends messages, modifies user data, or calls a third-party API with side effects must route through `src/autonomy/` (`resolvePolicy` → `logAction` → `executeIfAllowed`). No shortcuts.
4. **Thin route handlers.** HTTP/WS handlers validate input, call a service function, format the response. Business logic lives in services, not handlers.
5. **No comments unless critical.** Self-documenting code. Add a comment only for non-obvious why (a workaround, a constraint, a gotcha). Never for what.
6. **Ask before deleting.** If a task seems to require removing a file, directory, or Firestore collection, confirm first with a brief summary of what would be lost.
7. **Tests alongside code.** Every new service gets a unit test. 80% coverage minimum per module. Use the existing Jest setup in `tests/`.
8. **Tone: short, no fluff, explain decisions.** When responding to me in chat, skip preamble. When a non-obvious choice is made (library, pattern, tradeoff), one-line rationale.

---

## Architecture snapshot

```
Clients → Cloud Run (scale-to-zero): bot, voice-ws, orchestrator
                    ↓
Firestore · KMS · Secret Manager · Scheduler · Speech APIs · Vertex AI (Gemini)
                    ↓
External: Plaid · Google OAuth · Fitbit · Google Fit · news sources
```

**Removed:** Cloud NAT, private subnet, live Vertex AI endpoints, Claude/OpenRouter, standalone NLP pipeline.

**LLM tiering (all Gemini via Vertex AI):**
- Flash-Lite: intent, routing, extractions
- Flash: brief composition, summaries, default brain
- Pro: complex multi-step reasoning (rare)

---

## Phase 0 — Security (URGENT, do before anything else)

From the Casper Security Audit Report, 2026-04-20.

### T0.1 — Rotate all 13 exposed credentials

**Goal:** Kill every credential that's sitting in `.env.development` before any other work.

**Do:**
1. Telegram bot token — BotFather → `/mybots` → Casper → API Token → Revoke + regenerate.
2. Google OAuth client secret — GCP Console → Credentials → Reset Secret.
3. Plaid client secret — Plaid Dashboard → Team Settings → Keys → rotate.
4. Fitbit client secret — Fitbit Dev Portal.
5. NewsAPI, Twitter API key, OpenWeatherMap, ExchangeRate-API — regenerate in each provider dashboard.
6. JWT secret — generate new random 64-byte value.
7. GCP service account key — IAM → Service Accounts → find `casper-2369` → Keys → delete exposed key → create new.

**Done when:** Every old value in `.env.development` is invalid if tested against the provider.

### T0.2 — Move credentials to Secret Manager

**Read first:** `terraform/modules/secrets/`, `src/utils/secrets/`.

**Do:**
1. Create secrets in Secret Manager for each rotated credential. Naming: `casper-{service}-{purpose}` (e.g., `casper-telegram-bot-token`).
2. Update `terraform/modules/secrets/main.tf` to declare them.
3. Grant the Cloud Run service account `roles/secretmanager.secretAccessor` on each.
4. Refactor any `process.env.XXX` reads for these credentials to go through `src/utils/secrets/` helpers.
5. Delete `.env.development` entirely.
6. Leave `.env.example` as a template (no real values).

**Done when:** `grep -r "sk_live\|eyJ\|AIza" .` returns nothing that's a real secret.

### T0.3 — Add .gitignore

**Do:** Create `.gitignore` in project root:
```
.env
.env.*
!.env.example
*.json  # catches service account keys; adjust if legitimate json configs get blocked
node_modules/
dist/
coverage/
.next/
*.log
```
Then `git rm --cached` anything already tracked that matches.

**Done when:** `git status` shows no env files or service account JSONs as tracked.

### T0.4 — Fix npm vulnerabilities

**Do:**
1. `npm audit fix` at repo root and in `src/bot/`.
2. For `protobufjs` (transitive via `firebase-admin`): upgrade `firebase-admin` to latest patched version.
3. For `request` (deprecated, SSRF): identify which dep pulls it via `npm ls request`, replace that dep.
4. For `form-data`: ensure ≥ 4.0.4.
5. Re-run `npm audit`. Document any remaining low/moderate issues in `docs/security-known-issues.md`.

**Done when:** 0 critical, 0 high from `npm audit`.

### T0.5 — Fix CORS

**Read first:** `src/api/types.ts` (line ~213).

**Do:** Replace `origins: ['*']` with explicit list loaded from env:
- Production: `['https://casper-prod-380451803469.us-central1.run.app']`
- Dev: `['http://localhost:3000']`

Keep `credentials: true` only on endpoints that need it; default off.

**Done when:** Tests confirm cross-origin request from a non-allowlisted origin is rejected.

### T0.6 — Implement JWT verification

**Read first:** `src/api/middleware/auth.ts` (line ~127), `src/users/config.ts` (line ~358).

**Do:**
1. Uncomment / implement `jwt.verify()` using `jsonwebtoken`.
2. Pull signing secret from Secret Manager (not env).
3. Set algorithm explicitly — don't trust header. Use RS256 with asymmetric keys; store private key in Secret Manager, public key fetched at startup.
4. On verification failure → 401, no leak of reason.
5. Unit tests: valid token passes, expired fails, wrong-signature fails, `alg: none` fails.

**Done when:** Auth middleware actually verifies. Test suite covers the four cases above.

### T0.7 — Enable webhook IP validation

**Read first:** `src/bot/webhook/middleware.ts`.

**Do:**
1. Set `validateIP: true` in production config.
2. Ensure `TELEGRAM_WEBHOOK_SECRET` is set (from Secret Manager) and enforced.
3. Consider Cloud Armor policy restricting to Telegram IP ranges (stretch).

**Done when:** Webhook rejects requests from non-Telegram IPs in production.

---

## Phase 0.5 — Cost cuts (same week as security)

### T0.8 — Undeploy Vertex AI endpoints

**Do:**
1. `gcloud ai endpoints list --region=us-central1 --project=casper-ai-assistant`
2. For each endpoint: `gcloud ai endpoints undeploy-model ENDPOINT_ID --deployed-model-id=X` then `gcloud ai endpoints delete ENDPOINT_ID`.
3. Update `terraform/modules/vertex-ai/` to remove endpoint resources. Keep model registry entries (artifacts).
4. Document the decision in `docs/deployment/vertex-ai-endpoints-removed.md` — why (cost), what replaced them (Gemini via Vertex), how to redeploy if needed.

**Done when:** `gcloud ai endpoints list` returns empty.

### T0.9 — Remove Cloud NAT and private subnet

**Read first:** `terraform/modules/networking/`.

**Do:**
1. Confirm decision: single-user, IAM + Secret Manager handle security, no private-only services.
2. Terraform: drop `google_compute_router_nat`, `google_compute_router`, private subnet, related firewall rules.
3. Cloud Run services: ensure none have `--vpc-connector` flag.
4. `terraform plan` carefully — review every destroy.
5. Apply.

**Done when:** `gcloud compute routers list` returns empty. Cloud Run services still reach external APIs.

### T0.10 — Set min-instances=0 on all Cloud Run services

**Do:** In each Cloud Run service (Terraform or gcloud):
```
--min-instances=0 --max-instances=10
```
Accept 1–2s cold start on first voice turn after idle.

**Done when:** All services report `min-instances: 0` in `gcloud run services describe`.

### T0.11 — GCP budget alerts

**Do:** Cloud Console → Billing → Budgets → create:
- Budget 1: $15, alerts at 50% / 90% / 100%, email to owner.
- Budget 2: $20, alert at 100%, email to owner.

**Done when:** Both budgets visible in console.

### T0.12 — Reduce log retention

**Do:**
1. Identify non-audit log buckets: `gcloud logging buckets list`.
2. Set retention to 7 days on non-audit buckets: `gcloud logging buckets update _Default --retention-days=7 --location=global`.
3. Add exclusion filters for STT verbose logs and Vertex AI inference logs.
4. Keep `_Required` (audit) at default.

**Done when:** `_Default` shows 7-day retention.

---

## Phase 1 — Deploy current state

### T1.1 — Production deploy

**Read first:** `docs/deployment/production-deployment-checklist.md`.

**Do:**
1. Terraform apply (post-security, post-cost-cuts).
2. Build & push images for `casper-bot`, `casper-voice-ws` (if separate).
3. Deploy Cloud Run services with env vars pointing at Secret Manager.
4. Set Telegram webhook to prod URL.
5. Smoke test: `/start`, `/balance`, `/spending`, `/dashboard`, `/health`, `/ask hello`.

**Done when:** All listed commands return valid responses in production Telegram.

---

## Phase 2 — Orchestrator (Pillar 1)

### T2.1 — Scaffold src/orchestrator/

**Read first:** `casper-complete-reference.md` section 5.1, `casper-phase-6-roadmap.md` section 6.1.

**Do:** Create:
```
src/orchestrator/
├── index.ts              # entry: handle(input) → response
├── llm/
│   ├── vertex-client.ts  # Vertex AI Gemini wrapper
│   ├── routing.ts        # pick model tier by task
│   └── types.ts
├── tools/
│   ├── registry.ts       # tool catalog
│   ├── dispatch.ts       # invoke by name
│   └── schemas.ts        # JSON schemas per tool
├── prompts/
│   ├── system.ts         # base system prompt
│   └── adapters.ts       # telegram / voice / json renderers
├── state/
│   └── session.ts        # Firestore-backed short-term context
└── index.test.ts
```

Keep files small. One responsibility each.

**Done when:** `src/orchestrator/index.ts` exports `handle({ userId, input, channel })` that returns a mock string. Tests pass.

### T2.2 — Vertex AI Gemini client with tiering

**Read first:** `src/utils/secrets/`, existing Vertex AI setup in `src/ml/`.

**Do:**
1. Use `@google-cloud/vertexai` SDK.
2. `vertex-client.ts`: single function `generate({ model, system, messages, tools?, maxTokens? })`. Wraps SDK, handles retries with exponential backoff on retriable errors.
3. `routing.ts`: function `pickModel(task: TaskKind)` returning model ID.
   - `intent | extract | classify | summarize_short` → `gemini-2.5-flash-lite`
   - `brief | summarize_long | default` → `gemini-2.5-flash`
   - `complex_reasoning | multi_step` → `gemini-2.5-pro`
4. Log every call: model used, input tokens, output tokens, latency. Goes into Firestore `llm_usage` for cost tracking.

**Done when:** Unit test calls `generate()` with mocked Vertex and verifies model selection, retry, logging.

### T2.3 — Tool registry + schemas

**Read first:** every `src/financial/`, `src/news/`, `src/health/`, `src/travel/`, `src/recommendations/` module to understand existing surface.

**Do:**
1. For each existing capability, define a tool schema (name, description, JSON Schema for params, handler reference).
2. Start small: `get_account_balances`, `get_transactions`, `get_pending_bills`, `detect_anomalies`, `fetch_topic_items`, `get_fitbit_today`, `get_weather`.
3. Register in `tools/registry.ts`. Dispatch function calls the right service module.
4. All handlers return `{ ok: true, data } | { ok: false, error: {code, retriable, detail} }` (error taxonomy from reference doc Appendix C).

**Done when:** Each registered tool callable from a test, returns valid shape.

### T2.4 — Wire Telegram handler to orchestrator

**Read first:** `src/bot/commands/`, message-dispatch logic in `src/bot/`.

**Do:**
1. Existing slash commands keep working (don't break `/balance`, `/spending`, etc.).
2. Free-text messages (no slash) route to `orchestrator.handle()`.
3. Response formatted for Telegram via `adapters.ts` (markdown).
4. `/ask <anything>` also routes to orchestrator (even though technically a slash command).

**Done when:** Sending "what's my balance?" as free text returns a sensible answer via the orchestrator path, not the hardcoded command.

---

## Phase 3 — Closed voice loop (Pillar 2)

### T3.1 — Wire real STT into WebSocket

**Read first:** `src/bot/voice/websocket.ts`, `src/bot/voice/stt-service.ts`.

**Do:**
1. Remove mock response loop in `websocket.ts`.
2. On WS audio chunk → write to `createSttStream()`.
3. On `transcript` event where `isFinal: true` → pass to `orchestrator.handle({ userId, input, channel: 'voice' })`.
4. On interim transcripts → emit `{ type: 'interim_transcript', text }` to client for display.

**Done when:** Speaking into the orb produces a real transcription and orchestrator response.

### T3.2 — TTS service

**Do:**
1. Create `src/bot/voice/tts-service.ts` using `@google-cloud/text-to-speech`.
2. Use Neural2 voice (cheaper than Chirp 3). Pick one voice, stick with it (consistency across channels per design doc).
3. Function: `synthesize(text: string) → AsyncIterable<Buffer>` streaming audio chunks.
4. SSML wrapping for voice-specific output from orchestrator (pauses, emphasis).

**Done when:** Passing text returns playable LINEAR16 audio chunks.

### T3.3 — Stream TTS back to frontend

**Read first:** `web/hooks/useCasperSocket.ts`.

**Do:**
1. Backend: on orchestrator response for voice channel, pipe `synthesize(response)` chunks over WS as binary frames with a `{ type: 'audio_chunk', seq: n }` JSON header before each.
2. Frontend: extend `useCasperSocket` to buffer chunks into a `MediaSource` and play via `<audio>` or `AudioContext`.
3. On stream end marker, set `orbState` back to `idle`.

**Done when:** Speaking produces audible response from the orb.

### T3.4 — Pipeline-driven orb state

**Do:** Replace button-driven state changes with pipeline events:
- STT receiving first chunk → `listening`
- Final transcript sent to orchestrator → `thinking`
- First TTS chunk arrives → `speaking`
- Audio playback finishes → `idle`

**Done when:** Holding the button no longer directly sets state; pipeline does.

### T3.5 — Firebase Auth in frontend

**Read first:** `web/hooks/useCasperSocket.ts`.

**Do:**
1. Initialize Firebase SDK in `web/lib/firebase.ts`.
2. Sign-in page (minimal — email link or Google).
3. `useCasperSocket` pulls token via `getIdToken()` instead of mock.
4. Backend already verifies via Firebase Admin — should just work.

**Done when:** Unauthenticated user can't open WS; authenticated user can.

---

## Phase 4 — Autonomy framework (Pillar 3)

### T4.1 — Firestore schemas

**Read first:** `casper-complete-reference.md` section 5.3 and 11.1.

**Do:** Create collections under `users/{userId}`:
- `policies/{domain}_{action_type}` — `{ level, updated_at, updated_by, notes }`
- `action_log/{actionId}` — `{ domain, action_type, proposal, level_at_invocation, status, user_response, outcome, ts_created, ts_resolved }`

Add Firestore security rules: user can read own policies, write only via backend admin SDK.

**Done when:** Schema documented, rules deployed, collections visible (empty) in console.

### T4.2 — src/autonomy/ helper library

**Do:** Create:
```
src/autonomy/
├── index.ts
├── resolve-policy.ts      # (domain, action_type, userId) → level
├── log-action.ts          # write to action_log
├── request-confirmation.ts # surface proposal via channel
├── execute-if-allowed.ts  # guard wrapper
├── types.ts
└── *.test.ts
```

Default level when no policy exists: `draft`. Never default to `auto`.

**Done when:** Unit tests cover all four levels × (policy exists / missing) matrix.

### T4.3 — Telegram confirm adapter

**Do:**
1. Inline keyboard: `[✓ Confirm] [✗ Reject] [⋯ Details]`.
2. Callback data: `action_id`.
3. On callback → update `action_log.user_response`, call `executeIfAllowed` if confirmed.
4. Timeout: if no response in 24h, mark `status: expired`.

**Done when:** A draft action surfaces as interactive message; buttons work; log reflects outcome.

### T4.4 — Voice confirm adapter

**Do:** When orchestrator produces a `confirm`-level action in voice channel:
1. TTS: "I'd like to [action description]. Confirm, reject, or skip?"
2. STT on response → match "confirm" / "reject" / "skip" keywords.
3. Ambiguous → re-prompt once; then default to skip + log.

**Done when:** Voice confirmation flow works end-to-end on at least one test action.

---

## Phase 5 — Proactive layer

### T5.1 — Morning brief job (06:00 ET)

**Read first:** `casper-complete-reference.md` sections 9.3 and 11.3.

**Do:**
1. Cloud Scheduler job → Cloud Run `casper-briefs` service → orchestrator with system prompt `MORNING_BRIEF`.
2. Orchestrator calls tools: `get_account_balances`, `detect_anomalies`, `get_pending_bills`, `get_portfolio_snapshot`, `get_allocation_drift`, `get_cash_drag`, calendar peek, weather.
3. Compose payload per section 9.3 format.
4. Cache in `users/{userId}/finance/morning_briefs/{yyyy-mm-dd}`.
5. Push to Telegram (formatted via adapter).
6. User timezone: pull from profile; default to ET.

**Done when:** Scheduled job produces and pushes brief at 06:00 local. Cached payload readable for future voice/iOS rendering.

### T5.2 — News brief job (07:30 ET)

**Read first:** `casper-complete-reference.md` section 10.

**Do:**
1. Same scheduler pattern.
2. Tools: `fetch_topic_items` per topic (Politics, Research, AI, Space) → `dedupe_and_rank` → `summarize_items` → `generate_news_brief`.
3. Dedup via Vertex AI Text Embeddings + cosine similarity > 0.85.
4. Summaries strictly via Gemini Flash with copyright-safe system prompt (original wording, no direct quotes > 10 words, link to source).
5. Cache in `users/{userId}/news/briefs/{yyyy-mm-dd}`.

**Done when:** Scheduled job delivers news brief at 07:30, topics categorized, no duplicates within a topic.

### T5.3 — Memory layer

**Read first:** `casper-complete-reference.md` section 7.3.

**Do:**
1. Collections under `users/{userId}/memory/`: `facts/`, `people/`, `decisions/`.
2. Orchestrator: at turn start, load ~20 most-relevant facts via embedding similarity against current input.
3. Memory writes go through autonomy framework — LLM proposes `draft_memory_write`, policy decides auto-apply or confirm.
4. TTL / pruning: facts with confidence < 0.5 after 30 days → archived.

**Done when:** Telling Casper "I'm training for a half-marathon in June" results in a logged fact that surfaces in later turns.

### T5.4 — Proactive alerts

**Do:**
1. Pub/Sub topic `casper-proactive-events`.
2. Publishers: Plaid webhook (new transaction), Cloud Scheduler (pre-meeting), Gmail sync (flight disruptions).
3. Subscriber Cloud Function → orchestrator with alert context → autonomy framework → channel push.

**Done when:** Test transaction publishes event; alert reaches Telegram within 30s.

---

## Phase 6 — Interface expansion

### T6.1 — iOS Shortcut endpoint

**Do:**
1. New orchestrator route: `POST /shortcut` — `{ user_id, input }` → `{ response, cached_briefs? }`.
2. API key auth (per-user, stored in Secret Manager) — iOS Shortcut can't do OAuth cleanly.
3. Response adapter returns plain text for Siri TTS + structured JSON for Shortcut to branch on.
4. Example Shortcut file provided in `docs/shortcuts/casper.shortcut`.

**Done when:** Siri invocation "Hey Siri, ask Casper what's my balance" returns spoken answer.

### T6.2 — Alexa Custom Skill

**Do:**
1. Amazon Developer Console → Custom Skill (private, your account only).
2. Intents: `MorningBriefIntent`, `NewsBriefIntent`, `BalanceIntent`, `QueryIntent` (fallback, passes slot to orchestrator).
3. Endpoint: Cloud Run orchestrator (skip Lambda).
4. Account linking: reuse Google OAuth flow.
5. SSML renderer in `prompts/adapters.ts`.
6. Invocation: "Alexa, ask Casper [...]".

**Done when:** Skill certified for personal use, all four intents functional on an Echo device.

---

## Phase 7 — Architecture evolution (defer until Phase 6 proven)

Not tasks yet — prerequisites need to land and iteration patterns need to surface before starting.

- **T7.1** MCP extraction: refactor `src/financial/`, `src/news/`, `src/health/`, `src/travel/` into standalone MCP servers.
- **T7.2** Subagent split: financial / knowledge / productivity / health agents with orchestrator as router.
- **T7.3** Multi-device handoff: unified conversation state across voice / Telegram / iOS.

Revisit when orchestrator system prompt crowds 4k+ tokens or tool count exceeds ~20.

---

## Progress tracking

Mark a task done with a commit message prefix `[T2.1]` etc. Keep a short note in `docs/execution-log.md` per task:
```
## T2.1 — Scaffold src/orchestrator/ (2026-04-22)
- Decisions: used Vertex AI SDK directly, skipped abstraction layer for now.
- Gotchas: SDK default region is us-central1, fine for now.
- Followups: add retry budget when we hit real traffic.
```

---

## Deferred / out of scope

- Smart home integration
- Computer use / browser automation
- Image generation
- Multi-user / family mode
- Barge-in voice (stretch for Phase 3)
- Options expiry / earnings calendar in investment intelligence (v2)
- Pi device with wake word (defer until Alexa validated)
