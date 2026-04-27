# Casper — Implementation Plan

**Purpose:** Working task list for Claude Code sessions. One task = roughly one focused session (5–10 turns). Tasks are ordered so dependencies flow top-to-bottom.

**Companion docs (read before starting work):**
- `plans/casper-complete-reference.md` — source of truth for architecture and scope
- `plans/casper-phase-6-roadmap.md` — phase-by-phase design
- `plans/Casper_Security_Audit_Report.docx` — security findings addressed in Phase 0

---

## How to use this file

### Autonomous mode (current default)

Invoked via `claude --dangerously-skip-permissions "Read IMPLEMENTATION_PLAN.md and execute it phase by phase."`

When running unattended, Claude Code:
1. Reads this whole file at session start, plus the referenced sections of `plans/casper-complete-reference.md`.
2. Works tasks in numeric order within a phase. Does not skip ahead.
3. Commits after every completed task with a clear message. Ticks the checkbox in the same commit.
4. Runs `npm run typecheck`, `npm run lint`, `npm test` after every task. Fixes failures before moving on.
5. For ambiguous decisions: picks the most reasonable option, documents it in the commit body, continues. Does not stop to ask.
6. Honors every `STOP` and `HOLD` marker. At a STOP, prints the marker and exits the turn. At a HOLD, prints a preview and waits for explicit confirmation in the next message.
7. Never commits secrets. `.env*` and `*.json` credential files stay untracked. `gitleaks` must pass.

### Interactive mode (when supervising)

1. Open Claude Code in the repo root: `claude`
2. Point it at one task: `Work on task 7.2 in IMPLEMENTATION_PLAN.md`
3. Approve file changes one at a time
4. `/clear` between unrelated tasks to keep context tight

### Status legend

- `[ ]` not started
- `[~]` in progress (partial work committed)
- `[x]` done and verified
- `[!]` blocked (see notes)

---

## Completed phases (summary — do not re-run)

- **Phase 0** — Security & prerequisites — DONE (8/8 tasks; 0.1 closed out-of-band in provider dashboards)
- **Phase 6.1** — Orchestrator + Workspace — DONE (8/8; 6.1.8 prompt caching complete)
- **Phase 6.2** — Closed voice loop — DONE (5/5)
- **Phase 6.3** — Autonomy framework — DONE (5/5)
- **Phase 7.1** — Cloud Scheduler jobs + cron handlers — DONE
- **Phase 7 tail** — 6.1.8 prompt caching, 7.2 real-time alerts, 7.3 memory layer — DONE
- **Phase 8** — Interface expansion (iOS Shortcut, Alexa, Raspberry Pi) — DONE (3/3)

Full historical task detail for completed phases is preserved in git history and the previous version of this file. This document now focuses on what's still open.

---

## Phase 7 tail — close out the proactive layer

**Goal:** Finish the three open items from earlier phases before adding new surfaces.

### Task 6.1.8 — Prompt caching migration
- [x] Status: done
- **Prereqs:** 6.1.6 running reliably (it is)
- **Files touched:** `src/orchestrator/llm/client.ts`, possibly `src/orchestrator/llm/tiering.ts`
- **Acceptance criteria:**
  - Switch from OpenRouter to direct Anthropic API for the orchestrator's hot path
  - Workspace prefix marked with `cache_control: {type: "ephemeral"}` on the system prompt
  - Cache hit rate >80% on repeated calls within 5 min (logged)
  - Cost per turn measured before + after; expect ~50% input token cost reduction
  - OpenRouter retained as fallback when Anthropic API errors (so the orchestrator degrades gracefully)
  - Model routing preserved: Haiku / Sonnet / Opus tiering still applies, just via Anthropic SDK
- **Verification:** Call twice within a minute with same workspace, same user. Second call logs `cache_read_input_tokens > 0`. Compare token cost lines in the action_log.
- **Reference:** `casper-complete-reference.md` Section 12.2, Appendix D

### Task 7.2 — Real-time alerts
- [x] Status: done
- **Prereqs:** 7.1, 6.3.5
- **Files touched:** `src/jobs/alerts/`, `src/financial/anomalySurfacing.ts`, `src/calendar/meetingPrepCheck.ts` (new), `src/travel/disruptionWatcher.ts` (new)
- **Acceptance criteria:**
  - Three alert sources wired through the autonomy framework as `proposeAction` calls:
    1. Financial anomalies (extends 6.3.5 from batch to push)
    2. Meeting-no-prep (calendar event in <30 min, no notes/agenda attached)
    3. Travel disruptions (flight delay, traffic spike on saved commute)
  - Each alert respects the user's per-alert policy in Firestore (`observe` / `supervised` / `auto`)
  - Default posture: `supervised` (Telegram inline buttons to confirm/dismiss)
  - Rate limiting: max 1 alert per source per 30 min unless severity is high
  - All alerts written to `action_log`
- **Verification:** Trigger a synthetic anomaly via test fixture; confirm Telegram message arrives with inline buttons; confirm action_log entry.
- **Reference:** Section 6 of complete-reference

### Task 7.3 — Memory layer
- [x] Status: done
- **Prereqs:** none
- **Files touched:** `src/memory/loader.ts`, `src/memory/writer.ts`, `src/memory/types.ts`, new `src/memory/summarizer.ts`, new `src/memory/retrieval.ts`
- **Acceptance criteria:**
  - Memory write path: every orchestrator turn produces a structured memory entry (topic, salience, references)
  - Summarization: rolling daily summary written by a Cloud Scheduler job at 23:00 ET
  - Retrieval: orchestrator's workspace loader pulls top-K relevant memories (vector search via Vertex AI Matching Engine OR simple keyword + recency for v1) into the prompt
  - Salience-weighted decay: low-salience memories prunable after 90 days; high-salience kept indefinitely
  - User can ask "what do you remember about X" and get a coherent answer
- **Verification:** Manual test — have a multi-turn conversation about a specific topic, /clear, ask Casper about that topic in a new session. It should recall the gist.
- **Reference:** Section 7 of complete-reference

**STOP after Phase 7 tail.** Print `PHASE 7 TAIL COMPLETE — review and tell me to proceed to Phase 8.`

---

## Phase 8 — Interface expansion

**Goal:** Get Casper off Telegram-only. Add iOS Shortcuts, Alexa, and a Raspberry Pi wake-word device. Each surface uses the same orchestrator route — no business logic duplicated.

**Reference reading:** Section 8 of complete-reference.

**Cost note:** Phase 8 introduces new always-on surfaces. Run a cost preview before each subtask deploys (see HOLD markers).

### Task 8.1 — iOS Shortcut endpoint + JSON rendering adapter
- [x] Status: done
- **Prereqs:** Phase 7 tail complete
- **Files touched:** `src/api/routes/shortcut.ts` (new), `src/orchestrator/adapters/shortcut.ts` (new), `src/orchestrator/adapters/types.ts`
- **Acceptance criteria:**
  - New POST `/api/shortcut` endpoint accepts `{userId, input, context?}` and returns a Shortcuts-friendly JSON envelope: `{speak: string, show: string, actions?: [...]}`
  - Authenticated via per-user shared secret (stored in iOS Keychain on the phone, in Secret Manager on the server)
  - Reuses orchestrator route — no parallel business logic
  - Adapter strips Markdown that doesn't render in Shortcuts
  - Rate limit: 60 requests / hour / user
  - Documented in `docs/integrations/ios-shortcut.md` with the .shortcut file template
- **Verification:** `curl -X POST .../api/shortcut -H "X-Casper-Secret: ..." -d '{...}'` returns valid JSON. Import the .shortcut on an iPhone, run it, confirm round trip.
- **Reference:** Section 8.1

### Task 8.2 — Alexa Custom Skill + account linking
- [x] Status: done
- **Prereqs:** 8.1 (validates the adapter pattern)
- **Files touched:** `src/api/routes/alexa.ts` (new), `src/orchestrator/adapters/alexa.ts` (new), `alexa-skill/` (new directory with skill manifest + lambda)
- **Acceptance criteria:**
  - Alexa skill request handler verifies Amazon's signature on every request
  - Account linking via Google OAuth (reuse existing client) — Alexa user → Casper user mapping in Firestore
  - Adapter converts orchestrator output to SSML; trims to Alexa's 8000-char response cap
  - Three intents at minimum: `AskCasper` (catch-all), `MorningBrief`, `WhatsNext`
  - Skill passes Amazon's certification checks (privacy policy URL, invocation name, sample utterances)
  - **HOLD before submitting for certification** — print preview of skill manifest and wait for confirmation
- **Verification:** Test in Alexa Developer Console simulator end-to-end. Then test on a real Echo device.
- **Reference:** Section 8.2

### Task 8.3 — Raspberry Pi wake-word device
- [x] Status: done
- **Prereqs:** 8.1
- **Files touched:** `devices/pi/` (new repo subdirectory: `wake.py`, `client.py`, `install.sh`, `README.md`), `src/api/routes/device.ts` (new)
- **Acceptance criteria:**
  - Wake-word engine: Porcupine (free tier sufficient for personal use) or openWakeWord
  - On wake: stream mic audio over WebSocket to existing `src/bot/voice/websocket.ts` endpoint
  - Reuses voice loop from Phase 6.2 — no new STT/TTS paths
  - Device pairs via one-time code (Telegram message issues code, Pi enters it on first boot)
  - `install.sh` sets up systemd service, audio drivers, dependencies on Raspberry Pi OS
  - LED feedback: idle / listening / thinking / speaking states
  - Documented in `devices/pi/README.md` with hardware list (Pi 4, USB mic, speaker)
  - **HOLD before flashing the production SD card** — print device pairing flow and wait for confirmation
- **Verification:** Flash SD card, boot Pi, say wake word, get response through Pi speaker. Action appears in `action_log` with `interface: "pi"`.
- **Reference:** Section 8.3

**STOP after Phase 8.** Print `PHASE 8 COMPLETE — three new interfaces live. Tell me to proceed to Phase 9.`

---

## Phase 9 — Architecture evolution (CCA portfolio work)

**Goal:** Decompose the monolith into MCP servers and subagents. This is also the certification artifact for CCA.

**Reference reading:** Section 9 of complete-reference, plus Anthropic Academy `Intro to MCP` and `MCP Advanced Topics`.

**Risk note:** Phase 9 is a refactor, not a feature add. Test coverage must stay green at every step. Roll back on any regression.

### Task 9.1 — MCP extraction of `src/financial/`
- [ ] Status: not started
- **Prereqs:** Phase 8 complete
- **Files touched:** new `mcp-servers/financial/` (separate package), `src/financial/` (becomes thin client), `src/orchestrator/mcp-registry.ts` (new)
- **Acceptance criteria:**
  - `mcp-servers/financial/` is a standalone MCP server exposing tools: `getAccounts`, `getTransactions`, `getAnomalies`, `categorizeTransaction`
  - Server runs as its own Cloud Run service with its own service account (least privilege: only Plaid + Firestore financial collections)
  - Communication: stdio for local dev, HTTP+SSE for production
  - Orchestrator declares the MCP server in its tool config; calls go through MCP client, not direct imports
  - All existing financial tests pass against the new MCP-backed implementation
  - Latency overhead <200ms p50 vs direct call (measured)
  - Documented in `docs/mcp/financial-server.md` — protocol, tools, auth model
- **Verification:** Existing `tests/integration/financial.test.ts` passes unchanged. Manual: ask Casper "how much did I spend on groceries this month" — confirm the call goes through MCP layer (check logs).
- **Reference:** Section 9.1; CCA Tool Design & MCP domain (18% of exam)

### Task 9.2 — MCP extraction of `src/news/`, `src/health/`, `src/travel/`
- [ ] Status: not started
- **Prereqs:** 9.1 (validates the pattern)
- **Files touched:** `mcp-servers/news/`, `mcp-servers/health/`, `mcp-servers/travel/`, corresponding thin clients
- **Acceptance criteria:**
  - Same shape as 9.1 for each domain
  - Each server gets its own service account with minimal IAM
  - Orchestrator registry now lists 4 MCP servers
  - Combined cold-start latency for all 4 servers <2s (Cloud Run min-instances tuning if needed)
  - **HOLD before raising min-instances above 0** — print cost delta and wait for confirmation
- **Verification:** Full test suite green. Cost dashboard shows MCP server costs broken out per domain.

### Task 9.3 — Subagent split
- [ ] Status: not started
- **Prereqs:** 9.2
- **Files touched:** `src/orchestrator/subagents/` (new), `src/orchestrator/route.ts` (refactor)
- **Acceptance criteria:**
  - Three subagents: `BriefingAgent` (composes morning/news/meeting briefs), `FinanceAgent` (handles money queries + anomaly explanations), `LifeAgent` (catch-all: scheduling, travel, household)
  - Top-level orchestrator becomes a router: classifies intent (Haiku), dispatches to subagent (Sonnet/Opus per task)
  - Each subagent has its own workspace prompt files in `src/orchestrator/subagents/<name>/workspace/`
  - Subagents share the autonomy framework — no parallel policy logic
  - Action_log entries tagged with `subagent` field for analysis
- **Verification:** Conversational quality not regressed (manual eval over 20 prompts spanning all three domains). Token cost per conversation tracked.
- **Reference:** Section 9.2; CCA Agentic Architecture domain (27% of exam)

### Task 9.4 — Multi-device handoff
- [ ] Status: not started
- **Prereqs:** 9.3, all of Phase 8
- **Files touched:** `src/orchestrator/sessions/`, `src/api/routes/handoff.ts`, frontend updates
- **Acceptance criteria:**
  - Session state lives in Firestore, keyed by user — not per-device
  - Start a conversation on Pi, continue it on Telegram, finish on iOS Shortcut — context preserved
  - Last 10 turns + active context loaded into workspace on every turn, regardless of surface
  - "Where did I leave off" intent works on any device
  - Conflict resolution if two devices send turns within 5s of each other (last-write-wins with audit log entry)
- **Verification:** Manual cross-device test. Action_log shows the same `sessionId` across surfaces.
- **Reference:** Section 9.3

**STOP after Phase 9.** Print final summary: changes per phase, deployed resources, total cost delta, CCA portfolio artifacts produced, open follow-ups.

---

## Phase 10 — Orchestrator intelligence

**Goal:** Make the subagents actually useful: wire in the MCP tools extracted in Phase 9, close the three deferred Phase 7 items, and add prompt caching to cut costs.

**Reference reading:** `plans/phase-10-design-notes.md`, Section 9 of complete-reference.

**Sequencing:** Tasks 10.2, 10.3, 10.4 are independent — run in parallel if possible. Task 10.1 benefits from all three being done first. Task 10.5 goes last.

### Task 10.1 — Wire MCP tools into subagents
- [ ] Status: code-verified 2026-04-26 (missing: live tool-call appears in action_log — needs running orchestrator + real Anthropic API key); see `plans/phase-10-verification-2026-04-26.md`
- **Prereqs:** Phase 9 complete (it is)
- **Files touched:** `src/orchestrator/subagents/briefing/agent.ts`, `src/orchestrator/subagents/finance/agent.ts`, `src/orchestrator/subagents/life/agent.ts`, `src/orchestrator/llm/client.ts`, each subagent's `workspace/SYSTEM.md`
- **Acceptance criteria:**
  - `callLLM` extended to accept `tools?: ToolDefinition[]` and handle `stop_reason: "tool_use"` — executes the tool via the MCP registry, feeds result back, loops until `stop_reason: "end_turn"`
  - BriefingAgent passes news + health tool definitions; FinanceAgent passes financial tools; LifeAgent passes travel tools
  - Each subagent `SYSTEM.md` updated with real domain instructions, tool call examples, and persona constraints (not stubs)
  - Max tool-call depth: 3 (guard against infinite loops)
  - Tool errors returned to LLM as `tool_result` with `is_error: true` rather than throwing
  - Action log entry includes `tool_calls: string[]` listing tools invoked per turn
- **Verification:** Ask "how much did I spend on groceries this month?" — confirm financial MCP tool appears in action_log. Ask for a morning brief — confirm news tool called. 30s orchestrator timeout still passes.
- **Reference:** `plans/phase-10-design-notes.md` §10.1; CCA Agentic Architecture domain

### Task 10.2 — Prompt caching (task 6.1.8)
- [ ] Status: code-verified 2026-04-26 (missing: `cache_read_input_tokens > 0` on second-call against live Anthropic API); see verification report
- **Prereqs:** None
- **Files touched:** `src/orchestrator/llm/client.ts`, `src/orchestrator/llm/tiering.ts`
- **Acceptance criteria:**
  - Switch hot path from OpenRouter to direct Anthropic SDK (`@anthropic-ai/sdk`)
  - Single ephemeral cache breakpoint (`cache_control: { type: "ephemeral" }`) on the concatenated workspace prefix (IDENTITY + SOUL + TOOLS + AGENTS + USER assembled into one text block by `workspace/loader.ts`, then marked in `buildSystemBlocks` at `src/orchestrator/llm/client.ts:144`). Per-turn dynamic content (memory slice, turns context) is appended as a non-cached `systemSuffix` text block. Single-breakpoint covers the full prefix; equivalent caching outcome to a multi-breakpoint shape, simpler code.
  - `cache_read_input_tokens` and `cache_creation_input_tokens` logged in action_log payload
  - OpenRouter retained as fallback: if Anthropic API throws a retryable error (5xx / 429 after exhausting retries), fall through to OpenRouter once
  - Haiku / Sonnet / Opus tiering preserved — just pointing at Anthropic SDK instead of OpenRouter
  - Cost per turn measured in action_log before (OpenRouter) vs. after (Anthropic cached); expect ≥40% input token reduction on warm calls
- **Verification:** Send the same query twice within 1 minute. Second call's action_log shows `cache_read_input_tokens > 0`.
- **Reference:** `plans/phase-10-design-notes.md` §10.2; Anthropic prompt caching docs

### Task 10.3 — Memory layer (task 7.3)
- [ ] Status: code-verified 2026-04-26 (missing: cross-session recall test — multi-turn convo, /clear, ask in new session; needs live system); summarizer is implemented but daily Cloud Scheduler trigger needs to be deployed; see verification report
- **Prereqs:** None
- **Files touched:** `src/memory/extractor.ts`, `src/memory/loader.ts`, new `src/memory/summarizer.ts`, new `src/memory/retrieval.ts`, `src/memory/types.ts`, `src/jobs/` (new daily summarizer job)
- **Acceptance criteria:**
  - Write path: `extractor.ts` produces structured entries — `{ topic, salience: 1–5, references: string[], ts }` — written to `users/${userId}/memory` subcollection; existing stub replaced with real implementation
  - Retrieval: `retrieval.ts` returns top-10 entries by recency + salience; no vector search in v1 (keyword match on topic)
  - `loader.ts` calls retrieval; result injected into subagent `systemSuffix` (already wired as `memory?.compiled`)
  - Daily summarizer: Cloud Scheduler at 23:00 ET; rolls yesterday's raw entries into one compressed summary entry with salience=5; writes back to same collection
  - Decay: entries with salience ≤ 2 and age > 90 days deleted by the same scheduler job
  - User can ask "what do you remember about X" and get a coherent answer from retrieved entries
- **Verification:** Multi-turn conversation about a specific topic, then `/clear`. In a new session, ask about that topic. Casper recalls the gist from memory, not from session turns.
- **Reference:** `plans/phase-10-design-notes.md` §10.3; Section 7 of complete-reference

### Task 10.4 — Real-time alerts (task 7.2)
- [ ] Status: code-verified 2026-04-26 (missing: synthetic anomaly fixture trigger end-to-end — confirm Telegram inline buttons + action_log proposed/rejected entries); see verification report
- **Prereqs:** Phase 7.1 (Cloud Scheduler, done), Phase 6.3 autonomy framework (done)
- **Files touched:** `src/jobs/alerts/healthGoalAlert.ts`, `src/jobs/alerts/travelAlert.ts`, new `src/financial/anomalySurfacing.ts`, new `src/calendar/meetingPrepCheck.ts`, new `src/travel/disruptionWatcher.ts`, `src/jobs/router.ts`
- **Acceptance criteria:**
  - Three alert sources wired through `proposeAction` / `executeIfAllowed`:
    1. **Financial anomaly push** — new Plaid transaction triggers anomaly check; if flagged, fires Telegram message with inline confirm/dismiss buttons
    2. **Meeting-no-prep** — Cloud Scheduler every 15 min; flags calendar event starting in <30 min with no notes/agenda attached
    3. **Travel disruption** — polls saved flights/commutes; flags delays or traffic spikes
  - Each alert has a per-alert Firestore policy (`observe` / `supervised` / `auto`); default is `supervised`
  - Rate limiting: max 1 alert per source per 30 min; severity=high bypasses rate limit
  - All alerts (including dismissed ones) written to `action_log`
- **Verification:** Trigger a synthetic financial anomaly via test fixture; confirm Telegram message with inline buttons arrives; confirm action_log entry with `status: "proposed"`. Dismiss it; confirm `status: "rejected"` written.
- **Reference:** `plans/phase-10-design-notes.md` §10.4; Section 6 of complete-reference

### Task 10.5 — LLM streaming
- [ ] Status: code-verified 2026-04-26; **all code criteria met**. Code-level gaps closed across two follow-up branches: stream-error fallback in `feat/phase-10-5b-stream-error-fallback` (pre-stream / first-chunk errors fall back to buffered `callLLM`; mid-stream errors after partial yields rethrow to avoid duplicating content), and agentic tool-loop streaming in `feat/phase-10-5a-stream-toolloop` (`runToolLoopStream` yields text_deltas across iterations, awaits `stream.finalMessage()` for assembled blocks, executes tools via the existing `executeToolUseBlocks` helper, max-depth uses `forceFinalResponse` to mirror the buffered close). Behavioral missing: voice round-trip latency ≥30% improvement measurement (needs live voice round-trip with timing instrumentation). See verification report.
- **Prereqs:** 10.1 (stable agentic loop)
- **Files touched:** `src/orchestrator/llm/client.ts`, `src/bot/voice/websocket.ts`, `src/bot/webhook/handler.ts`
- **Acceptance criteria:**
  - `callLLMStream(params)` returns `AsyncIterable<string>` using Anthropic SDK streaming
  - Voice WebSocket: streams audio chunks to frontend as TTS generates — orb transitions to `speaking` on first chunk, not after full response
  - Telegram: sends `typing` action, then delivers final buffered message (Telegram doesn't support token streaming); latency improvement comes from earlier TTS start for voice
  - Agentic loop (tool_use) handled correctly — tool calls accumulate from stream events before execution; streaming resumes after tool result
  - Graceful fallback to buffered `callLLM` if stream errors mid-response
- **Verification:** Voice round-trip latency measured before vs. after. Expect ≥30% reduction in time-to-first-audio.
- **Reference:** `plans/phase-10-design-notes.md` §10.5

**STOP after Phase 10.** Print final summary: tasks completed, cost delta (before/after prompt caching), memory quality assessment, open follow-ups.

---

## Cost guardrails (apply to all phases)

- Run `gcloud ai endpoints list --region=us-central1` before any phase that touches Vertex AI. Audit any always-on endpoints.
- Cloud Run services default to `min-instances=0`. Raising this requires a HOLD.
- Cloud Scheduler jobs default to once-daily unless the task explicitly requires higher frequency.
- New Cloud NAT, load balancers, or persistent disks require a HOLD before provisioning.
- Monthly cost target stays under $50 unless a task explicitly increases the budget with sign-off.

---

## Running log

- 2026-04-24 — Plan reconciled with git history. Phases 0–6.3 and 7.1 complete. Phase 7.3 memory layer is a functional stub. 6.1.8 (prompt caching) deferred — high ROI when ready. 81 failing tests fixed (4 suites: travel, encryption service, ML categorizer, financial encryption).
- 2026-04-25 — Plan updated for autonomous mode. Phase 7 tail (6.1.8, 7.2, 7.3) consolidated. Phase 8 (iOS Shortcut, Alexa, Pi) and Phase 9 (MCP extraction, subagents, multi-device) detailed with full acceptance criteria. Cost guardrails added.

---

## Change log for this file

- 2026-04-22 — initial version, Phase 0 + 6.1 + 6.2 + 6.3 detailed; 7–9 sketched
- 2026-04-24 — reconciled with git history; marked completed tasks [x]; added Phase 7 tasks
- 2026-04-25 — autonomous mode added; completed phases collapsed to summary; Phase 8 and Phase 9 fully detailed; cost guardrails section added; HOLD markers added at deployment + cost-impacting steps
- 2026-04-25 — Phase 8 + 9 complete and merged to master. Phase 10 tasks added (MCP tool wiring, prompt caching, memory layer, real-time alerts, streaming).
