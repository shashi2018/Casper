# Casper — Path to Jarvis (Phase 6+ Roadmap)

**Status:** Phases 1–5 + Voice Interface shell complete. Not yet deployed.
**Goal:** Close the gap between "capable assistant with many features" and "Jarvis."
**Scope:** Single-user personal assistant, GCP-hosted, Node.js/TypeScript.
**Last updated:** 2026-04-22

---

## Guiding principle

The gap to Jarvis is not more features — it's **orchestration, closed voice loop, and safe autonomy.** Build these three pillars before anything else. Every existing capability (Plaid, Fitbit, news, Vertex AI models) gets dramatically more valuable once they're behind a single intelligent brain with agency.

---

## Phase 6 — The Three Pillars (P0)

### 6.1 Orchestrator (the "brain")

A single LLM-backed service that receives every input (Telegram message, voice transcript, future channels) and is responsible for:

- Intent classification (when Vertex AI NLP can't confidently classify, route to LLM)
- Tool selection across existing services (financial, news, calendar, health, travel, recommendations)
- Multi-step composition (e.g., "plan my Friday" = calendar + weather + traffic + restaurant recs)
- Conversational state (short-term context, references to prior turns)
- Response formatting adapter (text for Telegram, SSML for voice, JSON for future iOS Shortcut)
- **Workspace prompt assembly** (see 6.1.1)

**Placement:** `src/orchestrator/` — peer to `src/bot/`, `src/ml/`.

**LLM routing (tiered by task complexity):**

| Task | Model | Why |
|---|---|---|
| Intent classify + simple extract | Haiku 4.5 | Cheap, fast, often Vertex AI handles first |
| Most user queries, brief generation, tool routing | Sonnet 4.6 | Default brain |
| Complex reasoning, multi-step plans, code analysis | Opus 4.7 | Reserve for the hard 5% |

Use OpenRouter for now (matches your existing model routing guide). Migrate to direct Anthropic API when you want prompt caching savings — the workspace prefix becomes the cache-hit prefix, saving ~50% on input tokens.

**Key design decision:** orchestrator talks to existing `src/financial/`, `src/news/`, `src/ml/`, etc. as **local service calls initially** — don't refactor to MCP yet. MCP extraction is Phase 9.

### 6.1.1 Workspace — the prompt layer

Borrowed from OpenClaw (and Claude Code's `CLAUDE.md` convention). Casper's identity, operating principles, tool guide, and user context live in **human-editable markdown files** rather than TypeScript string literals. This makes behaviour transparent, tunable without a redeploy, and naturally cacheable.

**Two-layer design — FS defaults + Firestore overrides.**

```
src/orchestrator/workspace/         # FS defaults (shipped with code)
├── IDENTITY.md                     # Who Casper is
├── SOUL.md                         # Operating principles
├── TOOLS.md                        # Tool-use guide
├── AGENTS.md                       # Session / turn conventions
└── USER.md                         # Stub (real content in Firestore)

Firestore:  users/{userId}/workspace/{identity|soul|tools|agents|user}
```

**Load order per orchestrator turn:**

1. Read FS defaults.
2. For each file, if Firestore has an override doc, **replace wholesale** (no paragraph-level merge).
3. Concatenate in fixed order: `IDENTITY → SOUL → TOOLS → AGENTS → USER → [relevant memory slice]`.
4. Use as system prompt. Mark as `cache_control: ephemeral` once on direct Anthropic API.

**File purpose (brief):**

- `IDENTITY.md` — one-paragraph definition, voice, how Casper refers to itself.
- `SOUL.md` — principles: privacy-first, never fabricate financial advice, paraphrase news, tell the truth, etc.
- `TOOLS.md` — *when* and *why* to call each capability. Not the full tool schemas (those come via the API tool-definition field).
- `AGENTS.md` — per-turn conventions: check for active confirmations, load relevant memory, ask vs. fabricate.
- `USER.md` — timezone, primary accounts, comms prefs, active goals. Mostly Firestore.

**Size budget:** ~2–3k tokens total across all five files. Anything larger belongs in memory (6.3).

**Observability:** log which version of each workspace file was used per turn (Firestore or Cloud Logging). Makes prompt-regression debugging tractable.

### 6.2 Closed voice loop

Currently: orb UI → WebSocket → mock STT → mock response. Needs to become: microphone → real STT → orchestrator → LLM → TTS → audio back through WebSocket → orb state changes.

**Concrete tasks:**

1. Wire `src/bot/voice/stt-service.ts` into `src/bot/voice/websocket.ts` (replaces mock response loop). Final transcripts go to orchestrator.
2. Add `src/bot/voice/tts-service.ts` using Google Cloud Text-to-Speech (Chirp 3 HD voices for natural quality, or Neural2 for cheaper).
3. Stream TTS audio back to frontend in chunks; frontend plays via `AudioContext` / `MediaSource`.
4. `orbState` transitions driven by actual pipeline state, not button presses:
   - `listening` = STT receiving audio
   - `thinking` = orchestrator working
   - `speaking` = TTS audio streaming
   - `idle` = quiet
5. Frontend Firebase Auth integration — replace mock `auth_token` in `useCasperSocket`.

**Stretch goal for 6.2:** barge-in (user interrupts while Casper is speaking). Requires VAD on the client and cancel-token on the orchestrator turn.

### 6.3 Autonomy framework

Generic scaffolding every future agentic feature depends on. Build once, reuse forever. The 3-level model below is adapted from ZeroClaw's `ReadOnly / Supervised / Full` taxonomy — the distinction between "draft into brief" and "push for approval" becomes a *presentation choice* on a supervised proposal, not a separate policy level.

**Action levels (3):**

| Level | Behavior |
|---|---|
| `observe` | Dry-run only. Log what *would* have been done to `action_log`. Nothing surfaces. Used during rehearsal for new capabilities. |
| `supervised` | Generate proposal, log it, route to the user for explicit yes/no before executing. Default for anything that acts externally. |
| `auto` | Execute immediately, log, then notify. Explicit opt-in — never a default. |

**Proposal urgency** (property on the supervised proposal, not the policy):

- `push` — surface immediately (Telegram message / voice prompt). For time-sensitive / high-impact actions.
- `brief` — bundle into the next scheduled brief. For low-urgency suggestions.

This collapses the original four-level model (`observe / draft / confirm / auto`) into three levels plus a flag. `draft` is just "supervised with urgency=brief"; `confirm` is "supervised with urgency=push."

**Firestore collections:**

```
users/{userId}/policies/{domain}_{action_type}
  { level: "observe" | "supervised" | "auto",
    default_urgency: "push" | "brief",
    updated_at, updated_by, notes }

users/{userId}/action_log/{actionId}
  { domain, action_type, proposal,
    level_at_invocation, urgency,
    status: "proposed" | "confirmed" | "rejected" | "executed" | "failed",
    user_response, outcome,
    ts_created, ts_resolved }
```

Default when no policy doc exists: `{level: "supervised", default_urgency: "brief"}`. `auto` is never a default.

**Helper library** — `src/autonomy/`:

- `resolvePolicy(domain, actionType, userId)` → `{level, default_urgency}`
- `logAction(actionId, details)` → writes to action_log
- `proposeAction(actionId, proposal, urgency)` → surfaces per urgency
- `executeIfAllowed(actionId, fn)` → guard wrapper: reads policy, executes or proposes

**Channel adapters:**

- Telegram: inline buttons `[✓ Confirm]  [✗ Reject]  [⋯ Details]` for `push`; plain list item inside the next brief for `brief`.
- Voice: "I'd like to [action]. Confirm, reject, or skip?" for `push`; silent until next brief for `brief`.

**Rehearsal mode:** new capabilities start at `observe`. They log what they *would* have done but don't surface. After 2–4 weeks of clean logs, promote to `supervised` by flipping a Firestore field. Graduation to `auto` is individual per action type — never a blanket flip.

---

## Phase 7 — Proactive Layer (P1)

Once 6.1–6.3 are live, Casper can start *initiating* interactions instead of only responding.

### 7.1 Scheduled briefs

- **06:00 ET — Morning Brief:** net worth delta, account balances, anomalies, pending bills, cashflow snapshot, today's calendar, weather, top 3 emails requiring response. Composes existing `src/financial/` analytics + Gmail/Calendar data. Flushes any queued `supervised + urgency=brief` proposals.
- **07:30 ET — News Brief:** consumes existing `src/news/` aggregator output; categorized (Politics, Research, AI, Space); 2-sentence paraphrased summaries; source links.
- **Meeting brief** (Inbox Zero pattern): 15–30 minutes before each meeting, push a brief with attendee context from Gmail/Calendar. Run the cron every 15 min but gate the LLM call on actual calendar content — keeps cost flat when you have no meetings.
- **Evening Wind-down (optional):** tomorrow's schedule, bills due next 7 days, unresolved action_log items.

**Infra:** Cloud Scheduler → Cloud Run job → orchestrator with scheduled system prompt → Telegram push + Firestore cache. Same cache is served to voice (Alexa, Pi) and iOS Shortcut when those exist.

### 7.2 Real-time proactive alerts

Event-driven, not scheduled. Uses existing anomaly detection from Phase 4.2:

- Unusual transaction → push to Telegram immediately
- Upcoming meeting with no prep → covered by 7.1 meeting brief
- Flight/travel disruption → pull from Gmail, notify with alternatives
- Health goal falling behind → end-of-day nudge

All alerts route through the autonomy framework. Actions default to `supervised + push`; informational nudges default to `supervised + brief`.

### 7.3 Memory layer

Existing Vertex AI pipeline handles per-query NLP but there's no long-term user-knowledge store. Add:

- `users/{userId}/memory/facts/{factId}` — user preferences, commitments, context ("I'm training for a half-marathon in June")
- `users/{userId}/memory/people/{personId}` — people you interact with, relationship context, last interactions
- `users/{userId}/memory/decisions/{decisionId}` — important choices made, reasoning, outcomes

Orchestrator loads a relevant memory slice at turn start and appends it after `USER.md` in workspace assembly. Updates go through the autonomy framework (LLM proposes a memory write; policy decides auto-write vs. ask).

---

## Phase 8 — Interface Expansion (P2)

### 8.1 iOS Shortcut

Simplest win. Shortcut hits an HTTPS endpoint on your Cloud Run orchestrator, passes user input, receives text response, speaks it via native TTS or displays it. Siri invocation: "Hey Siri, ask Casper."

Near-zero implementation cost, high daily utility. Build once 6.1 and 6.2 are stable.

### 8.2 Alexa Custom Skill

Private publish to your Amazon developer account. Invocation: "Alexa, ask Casper."

Intents to define: `MorningBriefIntent`, `NewsBriefIntent`, `BalanceIntent`, `QueryIntent` (fallback). Endpoint: Cloud Run directly (skip Lambda). Account linking via existing Google OAuth.

Voice rendering adapter lives in orchestrator response layer.

### 8.3 Custom Pi device (later)

Raspberry Pi 5 + ReSpeaker mic + openWakeWord ("Hey Casper") + your Cloud Run endpoint. Full voice loop locally-initiated, cloud-processed. Deferred until Alexa is validated.

---

## Phase 9 — Architecture Evolution (P3)

### 9.1 MCP extraction

Refactor `src/financial/`, `src/news/`, `src/health/`, `src/travel/` into standalone MCP servers (separate Cloud Run services). Benefits:

- Cleaner orchestrator — tool discovery and invocation via MCP protocol
- Each MCP server independently deployable, testable, reusable in Claude Desktop / Claude Code
- Strong CCA portfolio artifacts (direct hit on Tool Design / MCP domain)
- Natural boundary for future subagent specialization

Do this once the monolith starts feeling slow to iterate on, not before.

### 9.2 Subagent architecture

When orchestrator's system prompt gets too crowded (many tools, many personas), split into specialists:

- `financial-agent` — owns Plaid, spending, investment
- `knowledge-agent` — owns news, research, travel
- `productivity-agent` — owns calendar, email, tasks
- `health-agent` — owns Fitbit, Google Fit

Top-level orchestrator becomes a router + composer. Pairs with MCP extraction naturally.

### 9.3 Multi-device handoff

Start a conversation on voice, continue on Telegram, finish in iOS Shortcut. Orchestrator already has unified state — this is mostly a channel-identity resolution problem.

---

## Immediate next 1–2 weeks

Tactical sequence to unblock Phase 6:

1. **Deploy what you have.** Terraform apply, push Cloud Run services, hook up Telegram webhook to production URL. Nothing in Phase 6+ can validate without a live target.
2. **Scaffold `src/orchestrator/workspace/`** — five stub markdown files (`IDENTITY.md`, `SOUL.md`, `TOOLS.md`, `AGENTS.md`, `USER.md`). Write the real content as part of step 3 once you can see the shape of the orchestrator request/response.
3. **Stub the orchestrator service** in `src/orchestrator/` — minimal Express route that takes `{ user_id, input_text, channel }`, loads workspace (FS defaults + Firestore overrides, concatenated in fixed order), calls an LLM with tiering logic, returns a response. Wire Telegram message handler to call it.
4. **Close the voice loop to real STT** (open TODO #2). Swap the mock in `websocket.ts` for the real `createSttStream()`. Final transcripts go to the orchestrator stub.
5. **Add TTS and stream audio back.** Frontend plays chunks. Now voice is end-to-end real even if the orchestrator is barely doing anything yet.
6. **Wire Firebase Auth frontend** (open TODOs #1, #5) — removes the last mock from the voice path.
7. **Build autonomy framework scaffolding** — `policies` (3-level schema), `action_log`, helper library (`resolvePolicy`, `proposeAction`, `executeIfAllowed`), Telegram confirm-button callback. No actions use it yet, but Phase 7 will.

After these seven, Casper is a working voice+text assistant in production with the scaffolding to safely become agentic. Everything else is compounding on that base.

---

## Open architectural questions

1. **Orchestrator state persistence** — in-memory per-session, Firestore per-user, or Redis? Start Firestore, move to Redis if latency targets slip.
2. **LLM streaming** — stream tokens to user as they generate (Jarvis-like responsiveness) vs. buffer until complete. Strongly recommend streaming from day one; it changes perceived quality dramatically.
3. **Prompt caching** — move to Anthropic direct API once workspace files stabilize. Caching the workspace prefix + memory context saves ~50% on input tokens.
4. **Workspace override editor** — CLI, Telegram `/workspace edit soul`, or a simple web form? Defer until you actually want to edit something at runtime.
5. **Wake word for voice** — browser-based orb doesn't need one; Alexa has its own; Pi needs openWakeWord. Defer until Pi phase.
6. **Persona/voice character** — pick a TTS voice and stick with it. Casper should sound the same on Telegram (voice messages if added), voice UI, Alexa, and Pi. Consistency is what makes it feel like a single entity.

---

## What this roadmap does NOT add

Deliberately out of scope for now:
- Smart home (lights, thermostat) — separate project, can integrate later via MCP
- Computer use / browser automation — Anthropic's Claude for Chrome handles this elsewhere; don't reinvent
- Image generation / creative tools — tangential to assistant mission
- Multi-user / family support — single-user project per scope
- DM pairing / allowlist — not needed for single-user bot; Telegram webhook secret + IP validation are sufficient

---

## Reference implementations

Patterns adopted from surveyed projects (full mapping in `casper-complete-reference.md` Appendix D):

- **[OpenClaw](https://github.com/openclaw/openclaw)** — workspace prompt-file pattern (`IDENTITY.md`, `SOUL.md`, `AGENTS.md`, `TOOLS.md`, `USER.md`). Section 6.1.1 above.
- **[ZeroClaw](https://github.com/zeroclaw-labs/zeroclaw)** — 3-level autonomy (`observe`/`supervised`/`auto`), collapsing the original 4-level model. Section 6.3 above.
- **[Inbox Zero](https://github.com/elie222/inbox-zero)** — meeting-brief cadence gated on calendar content. Section 7.1 above.

---

## CCA Portfolio Mapping

This roadmap aligns tightly with CCA domains:

- **Agentic Architecture:** orchestrator + subagents + tool-using design (Phase 6, 9)
- **Tool Design / MCP:** MCP server extraction with clean tool surfaces (Phase 9.1)
- **Context Management:** workspace prompt layer + memory layer + scheduled brief caching (Phase 6.1.1, 7)
- **Prompt Engineering:** workspace files (IDENTITY/SOUL/TOOLS/AGENTS), voice vs. text adapters, copyright-safe summarization
- **Claude Code:** primary implementation environment

Relevant Anthropic Academy courses: *Intro to MCP* (Phase 9.1), *MCP Advanced Topics* (Phase 9.1), *Intro to Subagents* (Phase 9.2), *Intro to Agent Skills* (workspace patterns), *Building with the Claude API* (prompt caching on the workspace prefix, streaming).
