# Casper — Implementation Plan

**Purpose:** Working task list for Claude Code sessions. One task = roughly one focused session (5–10 turns). Tasks are ordered so that dependencies flow top-to-bottom.

**Companion docs (read before starting work):**
- `plans/casper-complete-reference.md` — source of truth for architecture and scope
- `plans/casper-phase-6-roadmap.md` — phase-by-phase design
- `plans/Casper_Security_Audit_Report.docx` — security findings being addressed in Phase 0

---

## How to use this file

### For the human (Shashi)
1. Open a Claude Code session in the repo root: `claude`
2. Point Claude at a task: `Work on task 0.1 in IMPLEMENTATION_PLAN.md`
3. Review the plan Claude proposes, approve file changes one at a time
4. When the task's acceptance criteria are all met, check the box and commit
5. `/clear` between unrelated tasks to keep context tight
6. Don't skip Phase 0 — those items are security-blocking

### For Claude Code
When asked to work on a task from this file:
1. Read this whole file first to understand phase context
2. Read the referenced sections in `plans/casper-complete-reference.md` before writing code
3. Check prereqs — if an earlier task isn't done, stop and say so
4. Propose the change plan and wait for approval before writing files
5. After completing, verify against the acceptance criteria and report which pass/fail
6. Do NOT mark the task complete yourself — leave that to the human
7. Do NOT cross phase boundaries in a single task. If Phase 6.1 work uncovers a Phase 6.3 question, flag it, don't solve it

### Status legend
- `[ ]` not started
- `[~]` in progress (partial work committed)
- `[x]` done and verified
- `[!]` blocked (see notes)

---

## Phase 0 — Security & prerequisites (BLOCKING)

**Why first:** The security audit flagged 4 CRITICALs. The top one (live credentials in `.env.development` on disk) means every commit / every Claude Code session risks credential exposure. Everything else waits.

**Exit criteria for Phase 0:** No plaintext credentials anywhere in the working tree; `.gitignore` in place; npm audit shows zero critical/high vulnerabilities; webhook is authenticated; JWT verification is real.

### Task 0.1 — Revoke and rotate all leaked credentials
- [ ] Status: not started
- **Prereqs:** none
- **Files touched:** none in repo — this is out-of-band work in provider dashboards
- **Acceptance criteria:**
  - GCP service account key for `casper-2369` rotated (old key deleted)
  - Telegram bot token regenerated via BotFather
  - Google OAuth client secret reset
  - Plaid client secret rotated
  - NewsAPI, Twitter/X, Fitbit, OpenWeatherMap, ExchangeRate-API keys regenerated
  - JWT secret regenerated (64 chars, `openssl rand -base64 48`)
  - New values stored in GCP Secret Manager, NOT in `.env.development`
- **Verification:** Old credentials tested against their APIs return 401/403. Can be done by human only (Claude Code can't access provider dashboards).
- **Reference:** Security audit #1, action steps 1–5

### Task 0.2 — Add .gitignore and remove .env.development from working tree
- [ ] Status: not started
- **Prereqs:** 0.1 (so rotated creds are in Secret Manager before we delete local file)
- **Files touched:** `.gitignore` (new), `.env.development` (deleted), `.env.example` (new stub)
- **Acceptance criteria:**
  - `.gitignore` includes `.env`, `.env.*`, `*.json` (for service account keys), `node_modules/`, `dist/`, `*.tsbuildinfo`
  - `.env.development` deleted from working tree
  - `.env.example` created with variable names only (no values)
  - GCP service account key JSON moved OUT of project directory (to e.g. `~/.gcp-keys/` outside the repo)
  - `git status` shows no tracked `.env*` or `*.json` credential files
- **Verification:**
  ```bash
  cat .gitignore | grep -E "(\.env|\.json|node_modules)"
  test ! -f .env.development && echo "OK: .env.development removed"
  git ls-files | grep -E "\.env|credentials\.json" && echo "FAIL: creds in git" || echo "OK"
  ```
- **Reference:** Security audit #9

### Task 0.3 — Migrate config loading to Secret Manager
- [ ] Status: not started
- **Prereqs:** 0.1, 0.2
- **Files touched:** `src/utils/secrets/`, any file currently reading from `process.env` for secrets
- **Acceptance criteria:**
  - `src/utils/secrets/` has a `loadSecret(name: string)` helper that reads from GCP Secret Manager with a local-env fallback only when `NODE_ENV === 'development'`
  - All 13 secrets flagged in audit #1 are read via this helper
  - New `.env.example` documents which vars are local-dev-only vs. always-from-Secret-Manager
  - Production code path never reads secret values from `process.env`
- **Verification:**
  ```bash
  grep -r "process.env.TELEGRAM_BOT_TOKEN\|process.env.PLAID_SECRET\|process.env.JWT_SECRET" src/ | grep -v "secrets/"
  # should return no results
  ```
- **Reference:** Audit #1; existing `src/utils/secrets/` helpers from Phase 1.4

### Task 0.4 — Run npm audit fix and resolve CRITICAL + HIGH vulnerabilities
- [ ] Status: not started
- **Prereqs:** 0.2
- **Files touched:** `package.json`, `package-lock.json`, possibly `src/bot/package.json` and `tests/package.json`
- **Acceptance criteria:**
  - `npm audit` reports zero critical, zero high at repo root
  - Same for `src/bot/` and `tests/`
  - `form-data` upgraded to v4.0.4+
  - `protobufjs` patched (via `firebase-admin` upgrade if needed)
  - `request` package replaced or upgraded (or parent dep replaced)
  - All tests still pass after upgrades
- **Verification:**
  ```bash
  npm audit --audit-level=high
  cd src/bot && npm audit --audit-level=high && cd ../..
  cd tests && npm audit --audit-level=high && cd ..
  cd tests && npm test
  ```
- **Reference:** Audit #2, #3, #4, #12

### Task 0.5 — Fix CORS config
- [ ] Status: not started
- **Prereqs:** 0.3
- **Files touched:** `src/api/types.ts` (~line 213)
- **Acceptance criteria:**
  - Default `origins` is NOT `['*']`
  - Origins read from `CORS_ALLOWED_ORIGINS` env var (comma-separated), with a sensible default of the production Cloud Run URL
  - `credentials: true` stays only where actually needed
  - Dev mode can still allow `http://localhost:3000` for the Next.js frontend
- **Verification:**
  - Unit test that asserts wildcard + credentials combination is impossible
  - `curl -H "Origin: https://evil.com" https://<casper>/health` returns no `Access-Control-Allow-Origin` header
- **Reference:** Audit #5

### Task 0.6 — Implement real JWT verification in API middleware
- [ ] Status: not started
- **Prereqs:** 0.3
- **Files touched:** `src/api/middleware/auth.ts` (line 127 has the placeholder comment)
- **Acceptance criteria:**
  - `jwt.verify()` is actually called with the secret from Secret Manager
  - Invalid/expired tokens return 401 with a generic error (no leaking "expired" vs. "malformed" to attackers)
  - Missing token returns 401
  - Valid token attaches decoded claims to `req.user`
  - Algorithm is pinned (`HS256` or `RS256` — do not accept `none`)
  - Unit tests cover: valid token, expired token, malformed token, missing token, wrong signature
- **Verification:**
  ```bash
  grep -n "jwt.verify" src/api/middleware/auth.ts
  cd tests && npx jest tests/unit/api/middleware/auth.test.ts
  ```
- **Reference:** Audit #6

### Task 0.7 — Enable webhook IP validation + secret token
- [ ] Status: not started
- **Prereqs:** 0.3
- **Files touched:** `src/bot/webhook/middleware.ts`, Terraform `terraform/modules/bot/main.tf` (line 199 area)
- **Acceptance criteria:**
  - Production config sets `validateIP: true`
  - `TELEGRAM_WEBHOOK_SECRET` required at startup (server refuses to start if missing in prod)
  - Telegram's official IP ranges hardcoded (Telegram publishes these)
  - Cloud Run IAM stays as-is for now (public invocable) but webhook middleware is the gate
  - Non-matching IPs return 403, log the source IP
- **Verification:** Hitting the webhook from an unknown IP without the secret token returns 403. Test from a VPS that isn't a Telegram IP.
- **Reference:** Audit #7, #8

### Task 0.8 — Replace console.log/error with structured logger
- [ ] Status: not started (can defer if time-pressed; not a security blocker but close)
- **Prereqs:** none
- **Files touched:** many in `src/` (audit found 232 instances)
- **Acceptance criteria:**
  - All `console.log` / `console.error` in `src/` replaced with Winston logger (`getLogger()` per existing convention)
  - PII redaction layer in the Winston config masks Plaid account numbers, tokens, email addresses
  - Log level configurable via `LOG_LEVEL` env var; default `info` in prod, `debug` in dev
  - No regression in test suite
- **Verification:**
  ```bash
  grep -r "console\.\(log\|error\|warn\)" src/ | wc -l
  # should be 0 or very close
  ```
- **Reference:** Audit #11

---

## Phase 6.1 — Orchestrator + Workspace

**Goal:** A single LLM-backed route that receives any input, loads workspace prompt files, tiers the model call by complexity, and returns a response.

**Reference reading before starting:** `plans/casper-complete-reference.md` Sections 5.1 and 5.1.1.

### Task 6.1.1 — Scaffold src/orchestrator/ directory
- [ ] Status: not started
- **Prereqs:** Phase 0 complete
- **Files touched:** `src/orchestrator/` (new directory tree)
- **Acceptance criteria:**
  - Directory structure created:
    ```
    src/orchestrator/
    ├── index.ts               # entrypoint export
    ├── types.ts               # OrchestratorRequest, OrchestratorResponse
    ├── route.ts               # Express route handler
    ├── llm/
    │   ├── client.ts          # LLM client wrapper
    │   └── tiering.ts         # Haiku/Sonnet/Opus selection logic
    ├── workspace/
    │   ├── loader.ts          # FS + Firestore loader
    │   ├── types.ts           # WorkspaceBundle type
    │   └── files/             # FS defaults (markdown files go here in 6.1.2)
    │       ├── .gitkeep
    └── __tests__/             # Jest tests
    ```
  - Types exported from `types.ts`:
    ```typescript
    interface OrchestratorRequest {
      userId: string;
      inputText: string;
      channel: 'telegram' | 'voice' | 'ios' | 'alexa';
      sessionId?: string;
    }
    interface OrchestratorResponse {
      text: string;
      proposals?: ActionProposal[];
      renderingHints?: { ssml?: boolean; markdown?: boolean };
    }
    ```
  - `ActionProposal` type is a placeholder for now — filled in during Phase 6.3
  - Nothing is wired up yet; this is pure scaffolding
- **Verification:** `npx tsc --noEmit` passes. Test file runs even if empty.
- **Reference:** Complete reference section 5.1

### Task 6.1.2 — Write the five workspace markdown files
- [ ] Status: not started
- **Prereqs:** 6.1.1
- **Files touched:** `src/orchestrator/workspace/files/IDENTITY.md`, `SOUL.md`, `TOOLS.md`, `AGENTS.md`, `USER.md`
- **Acceptance criteria:**
  - `IDENTITY.md` (~200 tokens) — who Casper is, voice, how it refers to itself, operator name (Shashi), context (personal assistant on GCP)
  - `SOUL.md` (~500 tokens) — principles: privacy-first, never invent financial advice, paraphrase news sources (no direct quotes >10 words), tell the truth over pleasing, prefer questions over fabrication, always respect the autonomy framework
  - `TOOLS.md` (~600 tokens) — enumerated guide to when to call which capability area (financial, news, health, travel, calendar, recommendations), with example triggers. Does NOT duplicate tool schemas (those come via API tool-definition field)
  - `AGENTS.md` (~400 tokens) — turn conventions: check for pending confirmations first, load relevant memory, use the memory before guessing, surface uncertainty explicitly, never autosend without autonomy check
  - `USER.md` (~100 tokens) — stub pointing to Firestore: "User context is stored in Firestore at users/{userId}/workspace/user and loaded as an override. This FS version is used only for new users with no Firestore doc yet."
  - Total across all five: under 3k tokens when measured with `tiktoken` or similar
  - All five commit to git; these are first-class source files
- **Verification:**
  - `wc -w src/orchestrator/workspace/files/*.md` — total words reasonable (~1500–2000)
  - Human reads each file and sanity-checks the content reflects Casper's actual scope
- **Reference:** Complete reference section 5.1.1, "What each file is for (brief)"

### Task 6.1.3 — Build the workspace loader (FS only)
- [ ] Status: not started
- **Prereqs:** 6.1.2
- **Files touched:** `src/orchestrator/workspace/loader.ts`, `src/orchestrator/workspace/types.ts`, `__tests__/loader.test.ts`
- **Acceptance criteria:**
  - `loadWorkspace(userId: string): Promise<WorkspaceBundle>` exported
  - Reads all five MD files from `src/orchestrator/workspace/files/`
  - Returns a bundle: `{ identity, soul, tools, agents, user, concatenated }` — the `concatenated` field is the assembled system prompt in fixed order IDENTITY → SOUL → TOOLS → AGENTS → USER
  - Caches the FS reads in memory (they don't change at runtime)
  - `userId` parameter unused at this stage — Firestore overrides come in 6.1.4
  - Unit tests: all files present, file missing error handling, concatenation order correct
- **Verification:**
  ```bash
  npx jest src/orchestrator/workspace/__tests__/loader.test.ts
  ```
- **Reference:** Section 5.1.1 "Load order at turn start"

### Task 6.1.4 — Extend loader with Firestore overrides
- [ ] Status: not started
- **Prereqs:** 6.1.3
- **Files touched:** `src/orchestrator/workspace/loader.ts`, Firestore security rules if separate
- **Acceptance criteria:**
  - For each of the 5 files, check Firestore at `users/{userId}/workspace/{identity|soul|tools|agents|user}`
  - If override doc exists and has a `content` field, replace the FS default wholesale (no merge)
  - If Firestore read fails, log error but fall back to FS defaults (never fail the request because of a Firestore hiccup)
  - Include `version` metadata per file so logs can record which version was loaded
  - Tests: override present, override absent, Firestore error, partial override (only `soul` overridden)
- **Verification:** Write a test Firestore doc manually, hit a test endpoint, confirm the override content appears in the returned bundle.
- **Reference:** Section 5.1.1

### Task 6.1.5 — LLM client + tiering logic
- [ ] Status: not started
- **Prereqs:** 6.1.1
- **Files touched:** `src/orchestrator/llm/client.ts`, `src/orchestrator/llm/tiering.ts`, tests
- **Acceptance criteria:**
  - Client wraps the OpenRouter API initially (matches existing model-routing guide)
  - `callLLM({ systemPrompt, userMessage, model, tools? })` returns `{ text, usage }`
  - Tiering function: `pickModel(taskType)` returns model string
    - `intent_classify | extract` → Haiku 4.5
    - `default | brief | tool_routing` → Sonnet 4.6
    - `complex_reasoning | multi_step_plan` → Opus 4.7
  - API key read via Secret Manager helper from 0.3, never env
  - Request/response logging goes through Winston with token counts
  - Retry with exponential backoff on 429 / 5xx (3 attempts max)
  - Unit tests with mocked fetch for each tier + each failure mode
- **Verification:** Integration test with a real low-cost Haiku call returns a valid response.
- **Reference:** Section 5.1 "LLM tiering"

### Task 6.1.6 — Orchestrator Express route
- [ ] Status: not started
- **Prereqs:** 6.1.3, 6.1.5 (6.1.4 optional for first pass)
- **Files touched:** `src/orchestrator/route.ts`, `src/api/routes/index.ts` (to mount it)
- **Acceptance criteria:**
  - POST `/orchestrator` accepts `OrchestratorRequest`, returns `OrchestratorResponse`
  - Loads workspace for the userId
  - Calls LLM with tiering logic (start with Sonnet as default for all inputs; refine later)
  - Auth-gated: request must have valid JWT (from 0.6)
  - Timeout: 30s max before returning a polite error
  - Logs: request ID, userId (hashed), input length, model used, latency, token usage
  - Unit + integration tests
- **Verification:**
  ```bash
  curl -X POST http://localhost:3000/orchestrator \
    -H "Authorization: Bearer <dev-token>" \
    -H "Content-Type: application/json" \
    -d '{"userId":"test","inputText":"hello","channel":"telegram"}'
  ```
  Returns a valid response within 30s.
- **Reference:** Section 5.1

### Task 6.1.7 — Wire Telegram handler to orchestrator
- [ ] Status: not started
- **Prereqs:** 6.1.6
- **Files touched:** `src/bot/commands/` or the general message handler in `src/bot/`
- **Acceptance criteria:**
  - Any incoming text message (non-command) calls the orchestrator route
  - Orchestrator response `text` is sent back to Telegram via `sendMessage`
  - If `renderingHints.markdown` is true, send as Markdown
  - Existing slash commands (`/start`, `/dashboard`, etc.) still work as before — they do NOT route through orchestrator yet
  - Failures: send a friendly error, log the real error with the request ID
- **Verification:** Send "what's the weather" to the bot. Expect an orchestrator-generated response (even if bland — tools aren't wired yet).
- **Reference:** Section 5.1

### Task 6.1.8 — Prompt caching migration (optional, high ROI)
- [ ] Status: not started
- **Prereqs:** 6.1.6 is running reliably
- **Files touched:** `src/orchestrator/llm/client.ts`
- **Acceptance criteria:**
  - Switch from OpenRouter to direct Anthropic API
  - Workspace prefix marked with `cache_control: {type: "ephemeral"}` on the system prompt
  - Verify cache hit rate >80% on repeated calls within 5 min
  - Cost per turn measured before + after; expect ~50% input token cost reduction
- **Verification:** Call twice within a minute with same workspace, same user. Second call logs `cache_read_input_tokens > 0`.
- **Reference:** Section 12.2, Appendix D

---

## Phase 6.2 — Closed voice loop

**Goal:** Real STT → orchestrator → real TTS → audio playback in the frontend orb.

**Reference reading:** `plans/casper-complete-reference.md` Section 5.2.

### Task 6.2.1 — Wire real STT into WebSocket handler
- [ ] Status: not started
- **Prereqs:** 6.1.6 (orchestrator route must exist to route transcripts to)
- **Files touched:** `src/bot/voice/websocket.ts`, `src/bot/voice/stt-service.ts`
- **Acceptance criteria:**
  - `attachVoiceWebSocket` replaces the mock response loop with real STT
  - Binary audio chunks from client pipe into `createSttStream()`
  - Interim transcript events emit `{ type: "transcript", text, isFinal: false }` to the client
  - Final transcript events trigger an orchestrator call
  - Orchestrator text response emitted as `{ type: "response", text }`
  - Orb state messages (`status: listening/thinking/speaking`) emitted at the right pipeline stages
  - WebSocket auth (Firebase Admin) unchanged
- **Verification:** Manual test from the frontend: hold button, speak, see interim transcripts, see final response text.
- **Reference:** Section 5.2

### Task 6.2.2 — Add TTS service
- [ ] Status: not started
- **Prereqs:** 6.2.1
- **Files touched:** `src/bot/voice/tts-service.ts` (new)
- **Acceptance criteria:**
  - `createTtsStream(text: string, voice?: string)` returns a stream of audio chunks
  - Uses Google Cloud Text-to-Speech (Chirp 3 HD default; fall back to Neural2)
  - Voice name configurable via env (`CASPER_TTS_VOICE`); pick one and stick with it
  - Chunks sized for low-latency playback (~200ms audio per chunk)
  - Emits MIME type (`audio/mpeg` or `audio/ogg`) so frontend knows how to decode
- **Verification:** Unit test that a short string returns a non-empty audio stream. Integration: the orb plays it back in the browser.
- **Reference:** Section 5.2

### Task 6.2.3 — Frontend audio playback
- [ ] Status: not started
- **Prereqs:** 6.2.2
- **Files touched:** `web/hooks/useCasperSocket.ts`, new `web/hooks/useAudioPlayer.ts`
- **Acceptance criteria:**
  - Incoming binary audio chunks appended to a `MediaSource` / `AudioContext` buffer
  - Playback starts as soon as first chunk arrives (don't buffer the whole thing)
  - Orb state goes to `speaking` when playback starts, back to `idle` when done
  - Cancel-on-new-input: if user starts speaking mid-playback, the current TTS stops
  - Graceful error if browser doesn't support MSE (show text-only fallback)
- **Verification:** Manual test: end-to-end voice query works in Chrome, Safari, Firefox.
- **Reference:** Section 5.2

### Task 6.2.4 — Real Firebase Auth in the voice hook
- [ ] Status: not started
- **Prereqs:** none (can be done in parallel)
- **Files touched:** `web/hooks/useCasperSocket.ts`, new `web/lib/firebase.ts`
- **Acceptance criteria:**
  - Firebase SDK initialized in the frontend with project config from env
  - `useCasperSocket` calls `firebase.auth().currentUser.getIdToken()` for the `auth_token` query param
  - If no user is signed in, show a login screen instead of connecting
  - Sign-in method: Google OAuth (matches existing Casper Google OAuth setup)
  - Token auto-refresh handled (Firebase SDK does this if configured right)
- **Verification:** Open the app logged out → see login. Sign in with Google → WebSocket connects and authenticates.
- **Reference:** Section 5.2, TODO #1 and #5

### Task 6.2.5 — Orb state driven by pipeline events (not button presses)
- [ ] Status: not started
- **Prereqs:** 6.2.1, 6.2.3
- **Files touched:** `web/store/useCasperStore.ts`, `web/hooks/useCasperSocket.ts`, `web/components/CasperOrb.tsx`
- **Acceptance criteria:**
  - Orb state transitions:
    - `idle` → `listening` on first audio chunk sent (not on button press)
    - `listening` → `thinking` on final transcript received
    - `thinking` → `speaking` on first TTS audio chunk received
    - `speaking` → `idle` on TTS playback complete
  - Disconnected / error states still work as before
  - Button press still initiates recording; the difference is the orb shows `listening` based on actual STT receipt, not the press
- **Verification:** Watch the orb during a real voice query — states should match pipeline, not UI events.
- **Reference:** Section 5.2

---

## Phase 6.3 — Autonomy framework

**Goal:** Any code that takes action on the outside world must go through the `observe / supervised / auto` policy system with full audit logging.

**Reference reading:** `plans/casper-complete-reference.md` Section 5.3.

### Task 6.3.1 — Firestore schemas for policies + action_log
- [ ] Status: not started
- **Prereqs:** none
- **Files touched:** `src/autonomy/` (new), `src/autonomy/types.ts`, Firestore security rules, Firestore indexes
- **Acceptance criteria:**
  - Types defined:
    ```typescript
    type AutonomyLevel = 'observe' | 'supervised' | 'auto';
    type Urgency = 'push' | 'brief';
    interface Policy { level: AutonomyLevel; default_urgency: Urgency; updated_at: Timestamp; notes?: string; }
    interface ActionLogEntry { /* per section 5.3 */ }
    ```
  - Firestore security rules: only the user can read/write their own policies and action_log
  - Composite index on `action_log` for `(status, ts_created DESC)` — supports "show unresolved proposals"
  - No code uses these yet; pure schema + types
- **Verification:** `firebase deploy --only firestore:rules` succeeds. Types compile.
- **Reference:** Section 5.3

### Task 6.3.2 — resolvePolicy helper
- [ ] Status: not started
- **Prereqs:** 6.3.1
- **Files touched:** `src/autonomy/resolvePolicy.ts`, tests
- **Acceptance criteria:**
  - `resolvePolicy(domain: string, actionType: string, userId: string): Promise<Policy>`
  - Reads `users/{userId}/policies/{domain}_{actionType}`
  - Default when absent: `{ level: 'supervised', default_urgency: 'brief' }`
  - NEVER returns `auto` as a default — even if Firestore doc is malformed
  - In-memory cache with 60s TTL (policies rarely change)
  - Tests: existing policy, missing policy, malformed policy, Firestore error
- **Verification:** Unit tests pass.
- **Reference:** Section 5.3 "Policy resolution"

### Task 6.3.3 — logAction + proposeAction + executeIfAllowed
- [ ] Status: not started
- **Prereqs:** 6.3.2
- **Files touched:** `src/autonomy/logAction.ts`, `src/autonomy/proposeAction.ts`, `src/autonomy/executeIfAllowed.ts`, tests
- **Acceptance criteria:**
  - `logAction(entry: Partial<ActionLogEntry>): Promise<string>` — writes to action_log, returns action_id
  - `proposeAction(actionId, proposal, urgency, channel)` — surfaces via Telegram push (urgency=push) or queues for next brief (urgency=brief)
  - `executeIfAllowed(domain, actionType, userId, proposal, executor)` — the guard wrapper:
    - Resolves policy
    - If `observe`: log intent only, return `{ status: 'observed' }`
    - If `supervised`: create proposal, return `{ status: 'proposed', actionId }`
    - If `auto`: execute immediately, log result, return `{ status: 'executed', outcome }`
  - All three log with Winston at info level, with action_id correlation
  - Tests cover each branch + failure modes
- **Verification:** Unit + integration tests all green. Integration test writes to a test Firestore.
- **Reference:** Section 5.3 "Helper library"

### Task 6.3.4 — Telegram inline button callback
- [ ] Status: not started
- **Prereqs:** 6.3.3
- **Files touched:** `src/bot/commands/` or callback handler
- **Acceptance criteria:**
  - When a supervised proposal is pushed via Telegram, it shows `[✓ Confirm] [✗ Reject] [⋯ Details]` inline buttons
  - Button callbacks hit the bot's callback_query handler
  - `Confirm` → update action_log status to `confirmed`, invoke the stored executor, update to `executed` or `failed`
  - `Reject` → update to `rejected`
  - `Details` → send a follow-up message with the full proposal
  - All updates respect idempotency (same callback twice = no double-execution)
  - Tests with mocked Telegram client
- **Verification:** Manually trigger a proposal via a test script, tap Confirm in Telegram, verify the executor ran and action_log updated.
- **Reference:** Section 5.3 "Channel adapters"

### Task 6.3.5 — First real use of the autonomy framework
- [ ] Status: not started
- **Prereqs:** 6.3.4
- **Files touched:** `src/financial/` (pick one action), new capability
- **Acceptance criteria:**
  - Pick a low-risk action to be the first real user of `executeIfAllowed` — recommend `flag_anomaly` from Phase 4.2 anomaly detection (not destructive; it just surfaces "Netflix charged $22.99 instead of $15.49")
  - Wrap the existing anomaly surfacing with `executeIfAllowed`
  - Policy defaults to `supervised + urgency=push` for this action type
  - First detection goes through the full flow: detect → proposeAction → Telegram push → user confirms → action_log marks resolved
  - No other actions use the framework yet; this is the canary
- **Verification:** Run the anomaly detection on test data, receive a Telegram push, confirm, verify action_log.
- **Reference:** Section 5.3 "Rehearsal mode"

---

## Phase 7 — Proactive layer (next, not now)

Not broken into individual tasks yet — wait until Phase 6 is in production.

Outline:
- **7.1** Cloud Scheduler jobs + cron handlers for morning brief (06:00 ET), news brief (07:30 ET), meeting brief check (every 15 min with calendar gating), nightly enrichment (23:30 ET)
- **7.2** Real-time alerts: wire anomaly detection, meeting-no-prep, travel disruptions
- **7.3** Memory layer Firestore schemas and loader

Reference: Complete reference sections 6, 7.

---

## Phase 8 — Interface expansion (later)

Outline (detail when we get there):
- **8.1** iOS Shortcut endpoint + JSON rendering adapter
- **8.2** Alexa Custom Skill + account linking
- **8.3** Raspberry Pi wake-word device

---

## Phase 9 — Architecture evolution (further out)

Outline:
- **9.1** MCP extraction of `src/financial/`, `src/news/`, `src/health/`, `src/travel/`
- **9.2** Subagent split
- **9.3** Multi-device handoff

---

## Running log

Use this section to jot cross-task notes, blockers, decisions that came up mid-task.

- _(empty — first entry goes here)_

---

## Change log for this file

- 2026-04-22 — initial version, Phase 0 + 6.1 + 6.2 + 6.3 detailed; 7–9 sketched
