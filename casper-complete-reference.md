# Casper — The Complete Jarvis Roadmap

**Single-source reference doc consolidating the full design discussion**
**Project:** Casper — Personal AI Assistant (single-user)
**Owner:** Shashi
**Last updated:** 2026-04-22
**Environment:** GCP project `casper-ai-assistant`, Node.js + TypeScript, Telegram + Voice (WebSocket/orb UI)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Current State of Casper (April 2026)](#2-current-state-of-casper-april-2026)
3. [The Jarvis Vision](#3-the-jarvis-vision)
4. [Locked Design Decisions](#4-locked-design-decisions)
5. [The Three Pillars (Phase 6)](#5-the-three-pillars-phase-6)
6. [Phase 7 — Proactive Layer](#6-phase-7--proactive-layer)
7. [Phase 8 — Interface Expansion](#7-phase-8--interface-expansion)
8. [Phase 9 — Architecture Evolution](#8-phase-9--architecture-evolution)
9. [Finance Intelligence — Detailed Design](#9-finance-intelligence--detailed-design)
10. [News Intelligence — Detailed Design](#10-news-intelligence--detailed-design)
11. [Schemas & Data Model](#11-schemas--data-model)
12. [Cost Analysis](#12-cost-analysis)
13. [Immediate Next Actions](#13-immediate-next-actions)
14. [Open Questions](#14-open-questions)
15. [CCA Portfolio Alignment](#15-cca-portfolio-alignment)
16. [What's Deliberately Out of Scope](#16-whats-deliberately-out-of-scope)

---

## 1. Executive Summary

Casper is a personal AI assistant already further along than most Jarvis-clones ever get. Phases 1–5 are complete: infrastructure, data layer, Plaid integration, Vertex AI ML pipeline, health tracking, news aggregation, travel research, local recommendations. A voice interface shell (WebSocket + orb UI) was added in April 2026.

The gap between Casper today and a Jarvis-class assistant is **not more features** — it's three foundational pieces:

1. **An orchestrator** — a single LLM-backed brain that glues existing services together, with a workspace prompt layer that gives it identity and context.
2. **A closed voice loop** — real STT + TTS streamed end-to-end, replacing current mocks.
3. **An autonomy framework** — policies, action log, rehearsal mode, so Casper can safely do things on your behalf.

Once those land, everything else (iOS Shortcut, Alexa Skill, proactive briefs, MCP extraction, subagents) compounds quickly on top.

**Realistic monthly cost: $110–150** at current architecture with one Vertex AI endpoint. **$50–70** if Vertex AI models stay in the Model Registry (no live endpoints) and LLM calls are tiered (Haiku for simple, Sonnet default, Opus sparingly).

---

## 2. Current State of Casper (April 2026)

### What's built

**Phase 1 — Foundation:** GCP project, VPC with zero-trust firewall, 8 custom service accounts, Cloud KMS with key rotation, Secret Manager, Telegram bot on Cloud Run.

**Phase 2 — Data Layer:** Firestore schema with 29 composite indexes, Google OAuth (Gmail/Calendar), Cloud Functions + Pub/Sub sync pipeline.

**Phase 3 — Financial:** Plaid integration (production), PCI DSS encryption via Cloud KMS, ML-based transaction categorization, Telegram commands `/dashboard`, `/spending`, `/balance`.

**Phase 4 — AI/ML:** Vertex AI training pipelines, feature store, spending pattern analysis with anomaly detection, time management / calendar optimization, investment strategy models, NLP pipeline (intent, sentiment, summarization).

**Phase 5 — Advanced:** Bigtable → Firestore migration completed, Fitbit + Google Fit integration, travel/immigration research, multi-source news aggregation (Politics/Research/AI/Space/other), local recommendations.

**Voice Interface (April 2026):** Next.js 14 frontend, Zustand store, `useCasperSocket` WebSocket hook with exponential backoff, `CasperOrb` animated UI with 6 states, `MediaRecorder`-based hold-to-speak. Backend: WebSocket server on `/voice` with Firebase Admin auth, `createSttStream()` Transform wrapping Google Cloud Speech.

### Open TODOs

1. Real Firebase auth in voice hook (currently mocked token)
2. STT service not yet wired to WebSocket handler (still using mock response loop)
3. Vertex AI NLP post-processing not connected to final transcripts
4. Production deployment — Terraform apply, Cloud Run deploy, environment variables in Secret Manager
5. Frontend Firebase SDK initialization for real auth token retrieval

### What's missing to reach Jarvis

- Central orchestrator (LLM routing layer that glues services)
- Workspace prompt layer (identity, principles, user context)
- Closed voice loop (STT → orchestrator → TTS, streaming both ways)
- TTS service (frontend has `speaking` state but no audio playback wired)
- Autonomy framework (policies, action log, rehearsal mode)
- Scheduled brief delivery (morning, news)
- Long-term memory layer (user facts, people, decisions)
- Channel adapters (iOS Shortcut, Alexa Skill)

---

## 3. The Jarvis Vision

Jarvis isn't just a chatbot — it's four things working together:

1. **Ambient presence** — always reachable, aware of context (time, location, calendar state, recent activity).
2. **Domain command centers** — finance, health, news, productivity each as first-class modules, not afterthoughts.
3. **Agency** — it doesn't just answer; it *does things* (drafts, books, sends, schedules) within guardrails you set.
4. **Memory + judgment** — it remembers decisions, preferences, people, and gets sharper over time.

### Ideas brainstormed across life domains

**Financial command center** — morning briefs, cashflow forecasting, anomaly detection, subscription audit, investment intelligence (signals not advice), tax-deduction radar, bill prediction.

**Productivity & work** — email triage and draft replies, meeting prep briefs, project tracking, document summarization and Q&A over Drive.

**Health & wellness** — medication reminders, symptom journaling, Fitbit/Google Fit trend summaries, pre-appointment prep.

**News & information** — personalized morning briefing, topic tracking, deep research on demand.

**Travel & leisure** — travel planning, immigration research, restaurant/event discovery, hobby tracking.

**Agentic actions** — book appointments, make reservations, draft replies autonomously for routine categories, shop with constraints.

---

## 4. Locked Design Decisions

From the clarifying-question exchanges:

| Question | Decision |
|---|---|
| Priority domain to expand | Financial intelligence beyond basic Plaid |
| Autonomy levels | **3-level — `observe` / `supervised` / `auto`** |
| Autonomy posture (now) | Everything defaults to `supervised` |
| Autonomy posture (target) | Graduate well-behaved actions to `auto` individually |
| Channels (beyond Telegram) | iOS Shortcut first, then Alexa, then custom Pi later |
| Day-one financial feature | Morning brief + investment intelligence (signals, not advice) |
| Voice path | Start with Alexa; Pi device deferred |
| News topics | Politics, Research, AI, Space |
| News arrival | Separate delivery at 07:30 ET (not bundled with money brief) |
| News curation (day one) | Broad "what's big today" algorithmic ranking; follow-lists come later via feedback loop |
| Architecture for Casper | Orchestrator + local service calls first; MCP extraction is Phase 9, not day one |
| Workspace files | **FS defaults in `src/orchestrator/workspace/` + Firestore overrides per user** |
| DM pairing (Telegram) | **Skipped — single-user bot, one operator** |
| Scope | Single-user (not family hub) |
| Reference implementations | **OpenClaw** (workspace + gateway patterns), **ZeroClaw** (3-level autonomy model), **Inbox Zero** (rules engine + meeting-brief cadence) — see Appendix D |

---

## 5. The Three Pillars (Phase 6)

### 5.1 Orchestrator — the "brain"

A single LLM-backed service that receives every input (Telegram message, voice transcript, future iOS/Alexa) and handles:

- Intent classification (falls back from Vertex AI NLP when confidence is low)
- Tool selection across `src/financial/`, `src/news/`, `src/ml/`, `src/health/`, `src/travel/`, `src/recommendations/`
- Multi-step composition ("plan my Friday" = calendar + weather + traffic + restaurants)
- Conversational state (short-term context, references to prior turns)
- Response formatting adapters (text for Telegram, SSML for voice, JSON for iOS Shortcut)
- **Workspace prompt assembly** (identity, principles, tools guide, user context) — see 5.1.1

**Placement:** `src/orchestrator/` — peer to `src/bot/`, `src/ml/`.

**LLM tiering (critical for cost):**

| Task | Model | Rationale |
|---|---|---|
| Intent classification, simple extraction | Haiku 4.5 ($1/$5 per M tokens) | Cheap, fast, often Vertex AI handles first |
| Default query handling, brief generation, tool routing | Sonnet 4.6 ($3/$15) | Main brain |
| Complex multi-step reasoning, code analysis | Opus 4.7 ($5/$25) | Reserve for the hard 5% |

Start via OpenRouter (matches existing model-routing guide). Migrate to direct Anthropic API to unlock prompt caching (cuts input token costs ~90% on cached system prompts — workspace files become the cached prefix).

**Key decision:** talk to existing services as **local service calls initially**. Don't refactor to MCP until Phase 9.

### 5.1.1 Workspace — the prompt layer for the orchestrator

Every orchestrator turn starts with a system prompt assembled from a small set of prompt files. This pattern is borrowed directly from OpenClaw (and Claude Code's `CLAUDE.md` convention): keep Casper's identity, operating principles, tool usage guide, and user context in **human-editable markdown files** rather than baked into TypeScript strings. This makes behaviour transparent, tunable without a deploy, and naturally cacheable once on direct Anthropic API.

**Two-layer design — FS defaults + Firestore overrides:**

```
src/orchestrator/workspace/        # FS defaults (shipped with code)
├── IDENTITY.md                    # Who Casper is, personality, voice
├── SOUL.md                        # Operating principles, ethics, when to refuse
├── TOOLS.md                       # Tool-use guide: when to call what, when to chain
├── AGENTS.md                      # Session conventions, turn init rules
└── USER.md                        # Stub; real content in Firestore

users/{userId}/workspace/          # Firestore overrides (runtime-editable)
├── identity                       # Optional override
├── soul                           # Optional override
├── tools                          # Optional override
├── agents                         # Optional override
└── user                           # Primary source for user context
```

**Load order at turn start:**

1. Read all FS defaults (fast — packaged with container).
2. For each file, if a Firestore override exists for this user, **replace** it wholesale (no paragraph-level merging — keeps semantics predictable).
3. Concatenate in fixed order: `IDENTITY → SOUL → TOOLS → AGENTS → USER → [relevant memory slice]`.
4. Use as the `system` prompt for the LLM call. Once on direct Anthropic API, mark the concatenated prefix as `cache_control: ephemeral` so repeated turns hit cache.

**What each file is for (brief):**

- **`IDENTITY.md`** — one paragraph on who Casper is ("a personal AI assistant for Shashi, running on GCP, reachable via Telegram and voice…"), voice/tone guidance, how to refer to itself. Rarely changes.
- **`SOUL.md`** — core principles: privacy-first, never invent financial advice, always paraphrase news sources, tell the truth over pleasing the user, etc. Changes when your values around Casper evolve.
- **`TOOLS.md`** — high-level guide to when the orchestrator should call which capability (`get_account_balances`, `generate_morning_brief`, `fetch_topic_items`, etc.). Not the full tool schemas — those are passed as API tool definitions. This file is for *when* and *why*.
- **`AGENTS.md`** — per-turn conventions: "check for active confirmations before starting a new action," "load memory facts relevant to the input before generating a response," "if unsure, ask rather than fabricate."
- **`USER.md`** — user context: timezone, primary accounts, communication preferences, active goals. Mostly lives in Firestore; FS version is a "new user" stub.

**Size budget:** aim for ~2–3k tokens total across all five files. Anything larger should be offloaded into memory (section 6.3) and loaded contextually.

**Observability:** log (to Firestore or Cloud Logging) which version of each workspace file was used for each orchestrator turn. Enables attributing behaviour changes to prompt-file edits.

### 5.2 Closed voice loop

Current state: orb UI → WebSocket → mock STT → mock response.
Target state: mic → real STT → orchestrator → LLM → TTS → audio back → orb state driven by pipeline events.

**Concrete tasks:**

1. Wire `src/bot/voice/stt-service.ts` into `src/bot/voice/websocket.ts`, replacing mock response loop. Final transcripts feed the orchestrator.
2. Add `src/bot/voice/tts-service.ts` using Google Cloud TTS (Chirp 3 HD for natural quality, or Neural2 for lower cost).
3. Stream TTS audio back to frontend in chunks; frontend plays via `AudioContext` / `MediaSource`.
4. Orb state transitions driven by actual pipeline events, not button presses:
   - `listening` = STT receiving audio
   - `thinking` = orchestrator working
   - `speaking` = TTS audio streaming
   - `idle` = quiet
5. Replace mock `auth_token` in `useCasperSocket` with real `firebase/auth` `getIdToken()`.

**Stretch goal:** barge-in (user interrupts while Casper is speaking). Requires VAD on client + cancel-token on orchestrator turn.

### 5.3 Autonomy framework

Generic scaffolding every future agentic capability depends on. Build once, reuse everywhere. The 3-level model below is adapted from ZeroClaw's `ReadOnly / Supervised / Full` taxonomy — the distinction between "draft into brief" and "push for approval" becomes a *presentation choice* on the supervised proposal, not a separate policy level.

**Action levels (3):**

| Level | Behavior |
|---|---|
| `observe` | Dry-run only. Log what *would* have been done to `action_log`. Nothing surfaces to the user. Used during rehearsal mode for new capabilities. |
| `supervised` | Generate proposal, log it, route to the user for explicit yes/no before executing. Default for anything that acts on the outside world. |
| `auto` | Execute immediately, log, then notify. Explicit opt-in only — never a default. |

**Proposal urgency** (property on the supervised proposal, not the policy):

- `push` — surface immediately as a Telegram message / voice prompt. Used for time-sensitive or high-impact actions.
- `brief` — bundle into the next scheduled brief (morning / evening). Used for low-urgency suggestions that don't need interrupting attention.

This collapses the old four-level model (`observe / draft / confirm / auto`) into three levels plus a presentation flag. `draft` was just "supervised with urgency=brief," and `confirm` was "supervised with urgency=push."

**Policy resolution** at Firestore read time:

```
users/{userId}/policies/{domain}_{action_type}
  → {
      level: "observe" | "supervised" | "auto",
      default_urgency: "push" | "brief",   # only meaningful when level = supervised
      updated_at,
      updated_by,
      notes
    }
```

Default when no policy doc exists: `{level: "supervised", default_urgency: "brief"}`. `auto` is never a default — it must be explicitly set by the user.

**Action log** — the audit trail, training signal, and undo substrate:

```
users/{userId}/action_log/{actionId}
  → {
      domain, action_type, proposal,
      level_at_invocation, urgency,
      status: "proposed" | "confirmed" | "rejected" | "executed" | "failed",
      user_response, outcome,
      ts_created, ts_resolved
    }
```

**Rehearsal mode** — new capabilities start at `observe`. After 2–4 weeks of clean logs, promote to `supervised` by flipping the Firestore field. No redeploy required.

**Helper library** (`src/autonomy/`):

- `resolvePolicy(domain, actionType, userId)` → `{level, default_urgency}`
- `logAction(actionId, details)` → write to action_log
- `proposeAction(actionId, proposal, urgency)` → surface per urgency
- `executeIfAllowed(actionId, fn)` → guard wrapper that checks policy, executes or proposes

**Channel adapters:**

- Telegram: inline buttons `[✓ Confirm] [✗ Reject] [⋯ Details]` for push; plain text in bundled brief for brief.
- Voice: "I'd like to [action]. Confirm, reject, or skip?" for push; quiet until next brief for brief.

---

## 6. Phase 7 — Proactive Layer

Once Phase 6 is live, Casper can initiate interactions, not just respond.

### 7.1 Scheduled briefs

**06:00 ET — Morning Brief:** net worth delta, account balances, anomalies, pending bills, cashflow snapshot, today's calendar, weather, top 3 emails requiring response. Composes existing `src/financial/` analytics + Gmail/Calendar data. Also flushes any queued `supervised + urgency=brief` proposals.

**07:30 ET — News Brief:** consumes existing `src/news/` aggregator; categorized (Politics, Research, AI, Space); 2-sentence paraphrased summaries; source links.

**Meeting brief (Inbox Zero pattern):** 15–30 minutes before each meeting, push a brief with attendee context pulled from Gmail/Calendar history. Gated by a cheap calendar-check before any LLM call (Inbox Zero runs this every 15 minutes; we match that cadence but only invoke the LLM when a meeting is actually upcoming — keeps cost flat).

**Evening Wind-down (optional):** tomorrow's schedule, bills due next 7 days, unresolved action_log items.

**Infra:** Cloud Scheduler → Cloud Run job → orchestrator with scheduled system prompt → Telegram push + Firestore cache. Same cache served to future voice/iOS channels without regeneration.

### 7.2 Real-time proactive alerts

Event-driven, not scheduled. Uses existing Phase 4.2 anomaly detection:

- Unusual transaction → immediate Telegram push
- Upcoming meeting with no prep → covered by 7.1 meeting brief
- Flight/travel disruption → pull from Gmail, notify with alternatives
- Health goal falling behind → end-of-day nudge

All alerts route through the autonomy framework. Actions default to `supervised + push`; informational nudges default to `supervised + brief`.

### 7.3 Memory layer

Vertex AI handles per-query NLP; there's no long-term user-knowledge store yet. Add:

```
users/{userId}/memory/facts/{factId}       # preferences, commitments
users/{userId}/memory/people/{personId}    # people you interact with
users/{userId}/memory/decisions/{decisionId}  # important choices + reasoning
```

Orchestrator loads a relevant memory slice at turn start and appends it after `USER.md` in the workspace assembly. Updates to memory go through the autonomy framework (LLM proposes a memory write, policy decides auto-write vs. ask).

---

## 7. Phase 8 — Interface Expansion

### 8.1 iOS Shortcut

Simplest win. Shortcut hits HTTPS endpoint on Cloud Run orchestrator, passes user input, receives text response, speaks via native TTS or displays it. Siri invocation: "Hey Siri, ask Casper."

Near-zero implementation cost, high daily utility. Build once Phase 6.1 + 6.2 stable.

### 8.2 Alexa Custom Skill

Private publish to your Amazon developer account. Invocation: "Alexa, ask Casper."

Intents: `MorningBriefIntent`, `NewsBriefIntent`, `BalanceIntent`, `QueryIntent` (fallback to orchestrator for anything not matched). Endpoint: Cloud Run directly (skip Lambda). Account linking via existing Google OAuth.

Voice rendering adapter lives in orchestrator response layer — same payload, different format.

### 8.3 Custom Pi device (later)

Raspberry Pi 5 + ReSpeaker mic array + openWakeWord ("Hey Casper") + your Cloud Run endpoint. Full voice loop locally-initiated, cloud-processed. Deferred until Alexa is validated and the voice stack is proven.

---

## 8. Phase 9 — Architecture Evolution

### 9.1 MCP extraction

Refactor `src/financial/`, `src/news/`, `src/health/`, `src/travel/` into standalone MCP servers (separate Cloud Run services). Benefits:

- Cleaner orchestrator — tool discovery and invocation via MCP protocol
- Each MCP server independently deployable, testable, reusable in Claude Desktop / Claude Code
- Strong CCA portfolio artifacts (direct hit on Tool Design / MCP domain)
- Natural boundary for future subagent specialization

Do this when the monolith starts slowing iteration, not before. Premature MCP extraction is just overhead.

### 9.2 Subagent architecture

When orchestrator system prompt gets too crowded (many tools, many personas), split into specialists:

- `financial-agent` — owns Plaid, spending, investment
- `knowledge-agent` — owns news, research, travel
- `productivity-agent` — owns calendar, email, tasks
- `health-agent` — owns Fitbit, Google Fit

Top-level orchestrator becomes a router + composer. Pairs with MCP extraction naturally.

### 9.3 Multi-device handoff

Start a conversation on voice, continue on Telegram, finish in iOS Shortcut. Orchestrator already has unified state — this is mostly a channel-identity resolution problem.

---

## 9. Finance Intelligence — Detailed Design

Casper already has Plaid, categorization, spending analysis, investment models. The "intelligence layer" sits on top of all that — exposed to the orchestrator as callable capabilities.

### 9.1 Capability surface

**Observation (read-only, no policy required):**

```
get_account_balances()              → balances, delta_24h
get_transactions(start, end, ...)   → filtered transactions
get_net_worth()                     → snapshot + 7d/30d/YTD deltas
get_pending_bills(horizon_days=14)  → from recurring-pattern model
get_portfolio_snapshot()            → holdings, cost basis, unrealized g/l
```

**Analysis:**

```
detect_anomalies(lookback_days=7)       → unusual merchants, duplicates, spikes
audit_subscriptions()                    → active + dormant + price-increased
get_allocation_drift()                   → actual vs target + breaches
get_cash_drag(buffer_multiplier?)        → idle cash + opportunity cost
get_tax_loss_candidates(min_threshold?)  → wash-sale-aware
forecast_cashflow(horizon_days=90)       → daily projection + min balance
can_i_afford(amount, timeline)           → verdict + reasoning + impact
```

**Composition:**
```
generate_morning_brief(date)  → structured payload (see section 9.3)
```

**Draft actions (write to action_log via supervised policy, do not execute):**
```
draft_transfer(from, to, amount, reason)
draft_rebalance(target_allocation?)
draft_subscription_cancel(subscription_id)
```

Each returns an `action_id`; confirmation comes via Telegram reply / voice / iOS per the proposal's urgency.

### 9.2 Investment intelligence — reframed

LLMs picking stocks is a bad idea. Casper surfaces **factual, decision-ready signals** and the user decides:

- Allocation drift from target ("you're 8% overweight tech")
- Cash drag ("$6,400 in checking above your buffer; HYSA would earn ~$22/mo more")
- Tax-loss harvesting candidates
- Concentration risk flags
- Idle 401k/IRA contribution room remaining
- Dividend/income calendar
- Rebalancing opportunities per your rules

No tool named `recommend_buy` exists by design. This is "investment intelligence," not "investment advice."

### 9.3 Morning brief payload

```
Good morning, Shashi — Tuesday, April 21

💰 Money
• Net worth: $XXX,XXX (+$412 overnight, mostly VTI)
• Checking: $8,420  ·  HYSA: $42,100  ·  Credit used: $1,847 / $30k
• Nothing unusual in overnight transactions

📅 Today
• $184 Georgia Power autopay hits (matches pattern)
• Amazon subscription renewal: Prime $14.99

⚠️ Flags (1)
• Netflix charged $22.99 — your plan was $15.49. Investigate?

📈 Investments
• Portfolio drift: US equities 73% vs 70% target (within 5% band)
• 💡 $6,400 in checking above $2k buffer — HYSA would earn ~$22/mo more
• 1 tax-loss candidate: VXUS down 11% ($340 realizable loss)

Reply 'details [item]' or 'dismiss [item]'.
```

Same underlying object rendered differently per channel (section 11 covers rendering).

---

## 10. News Intelligence — Detailed Design

Casper already aggregates news; the intelligence layer adds brief composition, smarter curation, and voice/text rendering.

### 10.1 Topics (v1)

| Topic | Digest | Primary sources |
|---|---|---|
| Politics | 2 items | Reuters, AP, BBC News (factual only; no commentary) |
| Research | 2 items | Nature, Science, arXiv (user-configured subfields) |
| AI | 3 items | arXiv cs.AI/cs.LG/cs.CL, Anthropic/OpenAI/DeepMind/Meta blogs, HN |
| Space | 2 items | NASA APIs, SpaceNews, Ars Technica Space, ESA, NASASpaceflight |

### 10.2 Capability surface

```
fetch_topic_items(topic, horizon_hours=24, max_items=20)  → headlines + metadata
dedupe_and_rank(items, topic)                              → ranked items
summarize_items(items, max_sentences=2)                    → paraphrased originals
generate_news_brief(date)                                  → full brief payload
track_story(story_id, topic)                               → follow evolving cluster
update_feedback(item_id, signal)                           → feeds ranker weights
```

### 10.3 Ranking (v1: broad + algorithmic)

```
score(item) =
    0.35 · source_quality_score         # tier 1/2/3 outlet
  + 0.25 · recency_score                # exp decay, half-life 12h
  + 0.20 · cross_source_corroboration   # # of other outlets on same cluster
  + 0.10 · topic_match_score            # keyword + embedding similarity
  + 0.10 · novelty_score                # penalize if covered in last 7d

  − penalty_if_opinion_or_editorial     # politics topic only
  − penalty_if_duplicate_cluster
```

Dedup clusters via headline embedding similarity (threshold ~0.85). Keep highest-quality source per cluster; include cluster size as metadata ("covered by 7 outlets").

Feedback loop (👍/👎/open/dismiss/save) updates weights over time. After 3–4 weeks of use, the brief materially personalizes without config changes.

### 10.4 Copyright discipline (enforced in code)

1. Article bodies fetched only inside `summarize_items`, never persisted.
2. Summaries generated by Claude with a system prompt enforcing original wording, no direct quotes > 10 words, links to source.
3. Firestore stores only: URL, headline (as published), publication timestamp, source name, and Casper's *own* summary.
4. Brief always displays source name + link; user reads full article at source.

### 10.5 News brief payload

```
📰 Briefing — Tuesday, April 21  (9 items · 4 topics)

🏛️ Policy (2)
• FTC finalizes new data-broker rule — effective July.  [reuters.com]
• GA legislature passes HB421 on [topic] — affects [thing].  [ajc.com]

🔬 Research (2)
• Method for protein–ligand binding beats AlphaFold on kinase benchmarks. [Nature, arXiv]
• Fusion team reports 22s plasma confinement at test scale. [Science]

🤖 AI (3)
• Anthropic releases new agent-skill framework — relevant to your Casper work. [anthropic.com]
• Paper: "Memory compression for long-context agents" — your queue. [arXiv 2604.xxxxx]
• MCP spec v1.2 adds streaming tool results. [modelcontextprotocol.io]

🚀 Space (2)
• Starship Flight 12 scheduled for Thursday — first full reuse attempt. [SpaceNews]
• JWST detects water vapor on [planet]. [NASA]

Reply 'read #3' · 'more AI' · 'skip politics today' · 'follow [x]'
```

Delivered at 07:30 ET, separate from the 06:00 money brief.

---

## 11. Schemas & Data Model

### 11.1 Firestore (additions to existing schema)

```
users/{userId}/
  workspace/                         # prompt layer overrides — see 5.1.1
    identity                         # optional
    soul                             # optional
    tools                            # optional
    agents                           # optional
    user                             # primary source (timezone, goals, prefs)

  policies/{domain}_{action_type}    # autonomy — 3-level model
    { level: "observe" | "supervised" | "auto",
      default_urgency: "push" | "brief",
      updated_at, updated_by, notes }

  action_log/{actionId}              # audit trail
    { domain, action_type, proposal,
      level_at_invocation, urgency,
      status, user_response, outcome,
      ts_created, ts_resolved }

  finance/
    baselines/{categoryId}           # 6-mo rolling avg + stddev
    subscriptions/{subId}            # detected recurring charges
    portfolio_targets/{id}           # allocation target + drift threshold
    portfolio_holdings_cache/{sym}   # refreshed nightly
    anomaly_rules/{ruleId}           # user-tuned thresholds
    morning_briefs/{yyyy-mm-dd}      # cached brief

  news/
    topics/{topicId}                 # Politics, Research, AI, Space
    follows/{followId}               # optional, v2 personalization
    feedback/{itemId}                # 👍/👎 signals
    served_log/{yyyy-mm-dd}          # items shown that day (dedup)
    briefs/{yyyy-mm-dd}              # cached brief

  memory/
    facts/{factId}                   # preferences, commitments
    people/{personId}                # contacts + context
    decisions/{decisionId}           # important choices + reasoning
```

All data scoped under `users/{userId}` — single-user project, but schema ready for future multi-user if ever needed.

### 11.2 Rendering adapters

One payload, three renderers. Renderers are pure functions: `(payload) → channel-specific format`.

**Telegram (markdown + inline buttons):** standard markdown. `supervised + push` proposals get `[✓ Confirm] [✗ Reject] [⋯ Details]` buttons. Callbacks hit orchestrator with `action_id`.

**Voice (SSML for Alexa/Pi):** shorter and more conversational.
> "Good morning. Your net worth is up $412 overnight. One flag: Netflix charged twenty-two ninety-nine instead of your fifteen forty-nine plan. Should I look into it? Investment-wise, you've got sixty-four hundred idle in checking — your HYSA would earn about twenty-two a month more. Want the news now or later?"

Alexa `FallbackIntent` routes anything not matched to the orchestrator LLM router, keeping voice open-ended.

**iOS Shortcut (JSON):** raw payload. Shortcut can display, speak via native TTS, push items to Reminders/Notes, or trigger follow-up Siri phrases.

### 11.3 Scheduling

| Job | Time (user TZ) | Action |
|---|---|---|
| `money_brief_gen` | 06:00 ET | `generate_morning_brief` → cache → Telegram push |
| `news_brief_gen` | 07:30 ET | `generate_news_brief` → cache → Telegram push |
| `meeting_brief_check` | every 15 min | Cheap calendar check; if meeting in 15–30 min, call orchestrator for brief |
| `nightly_enrichment` | 23:30 ET | Refresh baselines, subscription detection, portfolio cache |
| `feedback_decay` | weekly | Roll up news feedback into updated weights |

Cached briefs served by Alexa and iOS on pull without regeneration.

---

## 12. Cost Analysis

### 12.1 The two cost bombs

**Vertex AI endpoints** — the single biggest variable. Custom endpoints bill by the hour whether idle or not (~$55/month per e2-standard-2 endpoint, ~$800/month if deployed to GPU). If your 5 Phase 4 models are each on their own live endpoint, that's $275+/month alone. **First audit action:** run `gcloud ai endpoints list --region=us-central1` to see what's actually deployed.

**Cloud NAT for your private VPC** — ~$32/month gateway fee + $0.045/GB processed. Architecture-tax from the zero-trust design in Phase 1.2. Enterprise-grade; arguably over-engineered for a single-user personal project.

### 12.2 Monthly cost breakdown

**Fixed infrastructure (runs at zero activity):**

| Service | Notes | Monthly |
|---|---|---|
| Cloud NAT | Private subnet egress | ~$32 |
| Cloud Run voice WS (min-instances=1) | For voice latency | $5–15 |
| Cloud Run orchestrator + Telegram + APIs | Scales to zero | $0–3 |
| Cloud KMS | 3 key rings + rotation + ops | $1–3 |
| Secret Manager | ~8 active secrets | $0.50 |
| Cloud Scheduler | 5 jobs (incl. meeting brief check) | $0.10 |
| Cloud Logging/Monitoring | 29+ APIs | $1–5 |
| Artifact Registry + Cloud Build | Low CI volume | $0.50 |
| Firestore | Well within free tier; +workspace docs negligible | $0–3 |
| Cloud Functions + Pub/Sub | Sync pipelines, low volume | $0–2 |
| **Fixed subtotal** | | **~$40–65** |

**Vertex AI (depends on deployment choices):**

| Choice | Monthly |
|---|---|
| Model Registry only (no live endpoints) | $0 |
| 1 consolidated endpoint, 24/7 | ~$55 |
| 5 separate endpoints | ~$275 |
| Batch predictions only | $0–10 |

**Voice (active use, ~10 min/day):**

| Service | Rate | Monthly |
|---|---|---|
| Speech-to-Text V2 | $0.016/min, 60 min free | ~$4 |
| Text-to-Speech Chirp 3 HD | $30/1M chars, 1M free | $0 (free tier) |
| Text-to-Speech Neural2 | $16/1M chars, 4M free | $0 |

**LLM (single user, ~10 queries/day):**

Workspace files add ~2k tokens to every system prompt. Without prompt caching, this is ~$1–2/month extra at Sonnet rates. With caching (on direct Anthropic API), ~$0.20/month. The numbers below assume the workspace prefix is cached.

| Workload | Sonnet default | With Haiku tiering |
|---|---|---|
| Morning brief | ~$1.50 | ~$0.50 |
| News brief | ~$2.50 | ~$1 |
| ~10 text queries/day | ~$7 | ~$3 |
| ~10 voice queries/day | ~$3 | ~$1.50 |
| Meeting briefs (gated, ~2–3/day) | ~$1 | ~$0.40 |
| Opus for hard tasks | ~$3 | ~$3 |
| **LLM total** | **~$18** | **~$9–10** |

**Third-party APIs:** Plaid Trial plan ($0), Telegram ($0), Fitbit ($0), Google Fit ($0), news sources ($0).

### 12.3 Scenario totals

| Scenario | Monthly | Assumptions |
|---|---|---|
| Best case | **$50–72** | Models in Registry only, tiered LLM, voice active, workspace cached |
| Realistic | **$112–152** | 1 consolidated Vertex endpoint, Cloud NAT, Sonnet default |
| Current architecture unconstrained | **$322–382** | All 5 models as separate live endpoints |

Updated from prior estimates to account for workspace prompt layer and meeting-brief cadence — increase is rounding-error magnitude.

### 12.4 Optimization actions (ranked by savings)

1. **Audit Vertex AI endpoints.** Undeploy anything with < 100 req/day. Consolidate into one multi-model endpoint if possible. **Potential savings: $100–275/month.**
2. **Decide on Cloud NAT.** Single-user Casper doesn't strictly need a private subnet with NAT gateway. **Potential savings: $32/month.**
3. **Tier LLM calls from day one.** Haiku for intent/extraction/summarization, Sonnet default, Opus sparingly. **Potential savings: ~40% of LLM spend.**
4. **Enable prompt caching** when you move to direct Anthropic API. Workspace files become the cacheable prefix. **Potential savings: ~30–90% of LLM input tokens on cached portion.**
5. **Gate meeting briefs on actual calendar content.** Inbox Zero runs the cron every 15 min but skips the LLM call when there's nothing to brief. Cost stays flat.
6. **Reconsider `min-instances=1` on voice WS.** Cold starts of 1–2s may be acceptable. **Potential savings: $10–15/month.**
7. **Budget alerts.** GCP budget alerts at 50%, 90%, 100% of whatever cap you choose ($75 and $150 recommended).

---

## 13. Immediate Next Actions

### This week

1. **Run Vertex AI endpoint audit.** `gcloud ai endpoints list --region=us-central1`. Know what's deployed before deploying anything else.
2. **Set GCP budget alerts** at $75 and $150.
3. **Decide on Cloud NAT** — keep or drop (requires network refactor if dropping, so decide consciously).
4. **Deploy Casper to production** (open TODO #4) — Terraform apply, Cloud Run services live, Telegram webhook connected. Nothing else validates without a live target.

### Next 1–2 weeks (unblock Phase 6)

1. **Scaffold `src/orchestrator/workspace/`** — create the five stub markdown files (`IDENTITY.md`, `SOUL.md`, `TOOLS.md`, `AGENTS.md`, `USER.md`). Treat them as first-class source files — they live in git, are code-reviewed, and change deliberately.
2. **Stub orchestrator service** in `src/orchestrator/` — minimal Express route that takes `{ user_id, input_text, channel }`, loads workspace (FS defaults + Firestore overrides), calls an LLM with tiering logic, returns a response. Wire Telegram handler to call it.
3. **Close voice loop to real STT** (open TODO #2). Swap mock in `websocket.ts` for real `createSttStream()`. Final transcripts route to orchestrator stub.
4. **Add TTS + audio playback** (new). Frontend plays streamed chunks. Now voice is end-to-end real, even if orchestrator is barely doing anything yet.
5. **Wire Firebase Auth frontend** (open TODOs #1, #5) — removes the last mock from voice path.
6. **Build autonomy framework scaffolding** — `policies` (3-level schema), `action_log`, helper library (`resolvePolicy`, `proposeAction`, `executeIfAllowed`), Telegram confirm-button callback. No actions use it yet; Phase 7 will.
7. **NLP post-processing hook** (open TODO #3) — route final transcripts through orchestrator, not directly from STT to `src/ml/`.

After these seven tasks: Casper is a working voice + text assistant in production with scaffolding ready for proactive/agentic features. Everything after compounds on this base.

---

## 14. Open Questions

**Architectural:**
1. Orchestrator state persistence — Firestore per-user, in-memory per-session, or Redis? Start Firestore; move to Redis if latency targets slip.
2. LLM streaming — stream tokens to user as they generate vs. buffer. Strongly recommend streaming from day one (dramatically changes perceived quality).
3. Persona/voice character — pick one TTS voice and keep it consistent across Telegram/voice/Alexa. Consistency is what makes it feel like a single entity.
4. Workspace override editor — CLI? Telegram `/workspace edit soul`? Simple web form? Defer until first time you actually want to edit something at runtime.

**Product:**
5. Should investment intelligence surface options-expiry and earnings calendar in v1 or v2?
6. How aggressively should subscription audit flag "dormant"? Suggested: 60 days with no related activity.
7. Politics topic — does the factual-only filter hold up across outlets, or do you want an opinion-pieces section separately?

**Infra:**
8. Which outlets count as tier 1 for politics ranking? Proposed: Reuters, AP, BBC — revisit after first week of use.
9. Embedding model for news dedup — Gemini embeddings (same project) or OpenAI?
10. Alexa account-linking UX — web flow vs. companion app deep link?

---

## 15. CCA Portfolio Alignment

This roadmap exercises each CCA domain:

| CCA Domain | Mapped to |
|---|---|
| Agentic Architecture | Orchestrator + future subagents (Phase 6, 9) |
| Tool Design / MCP | MCP server extraction with clean tool surfaces (Phase 9.1) |
| Context Management | Workspace prompt layer + memory + scheduled brief caching (Phase 6.1.1, 7) |
| Prompt Engineering | Workspace files (IDENTITY/SOUL/TOOLS/AGENTS), voice vs. text adapters, copyright-safe summarization |
| Claude Code | Primary implementation environment |

**Anthropic Academy courses most relevant:**
- *Intro to MCP* — Phase 9.1
- *MCP Advanced Topics* — Phase 9.1
- *Intro to Subagents* — Phase 9.2
- *Intro to Agent Skills* — workspace patterns, brief composition
- *Building with the Claude API* — prompt caching (workspace as cache prefix), streaming, cost optimization

The Phase 9.1 MCP extraction work specifically doubles as your portfolio artifact — once finance and news are standalone MCP servers, you have concrete, working implementations to point to in the Tool Design domain.

---

## 16. What's Deliberately Out of Scope

Called out so they don't creep back in:

- **Smart home** (lights, thermostat) — separate project; integrate later via MCP if wanted.
- **Computer use / browser automation** — Claude for Chrome handles this elsewhere; don't reinvent.
- **Image generation / creative tools** — tangential to the assistant mission.
- **Multi-user / family support** — single-user project per current scope. Schema supports multi-user later without refactor.
- **DM pairing / allowlist** — pattern borrowed from OpenClaw/ZeroClaw for multi-user bots; not needed for Casper since there's exactly one operator. Telegram's existing `TELEGRAM_WEBHOOK_SECRET` + webhook IP validation (security finding #8) is sufficient.
- **Premature MCP extraction** — not until Phase 9, after the orchestrator and autonomy framework prove themselves.
- **Full Agent autonomy on day one** — start with everything at `supervised`; graduate actions to `auto` individually based on action_log rehearsal data.

---

## Appendix A — Tech Stack Summary

| Layer | Technology |
|---|---|
| Runtime | Node.js + TypeScript (ES2020, commonjs) |
| Bot framework | Express 5 + node-telegram-bot-api |
| Frontend | Next.js 14 App Router + TypeScript |
| State | Zustand + `subscribeWithSelector` |
| Cloud | GCP (project `casper-ai-assistant`) |
| Database | Firestore (primary, post-migration) |
| ML | Vertex AI (models, feature store, NLP pipeline) |
| Auth | Firebase Admin SDK (WebSocket), Google OAuth 2.0 (Gmail/Calendar) |
| Financial | Plaid (production), PCI DSS encryption via Cloud KMS |
| Health | Fitbit API, Google Fit API |
| Speech | Google Cloud Speech-to-Text, Text-to-Speech (Chirp 3 HD or Neural2) |
| LLM | Claude via OpenRouter → direct Anthropic API (for caching) |
| Real-time | Native WebSocket (`ws` library) |
| Secrets | Cloud Secret Manager + Cloud KMS envelope encryption |
| IaC | Terraform |
| Testing | Jest, 80% coverage minimum |

## Appendix B — Naming Conventions

- MCP services (Phase 9): `casper-{domain}-mcp`
- Cloud Run jobs: `{thing}_gen` or `{thing}_job`
- Firestore: lowercase snake_case, domain-scoped under `users/{userId}/{domain}/`
- Action types: `{verb}_{noun}` (e.g., `draft_transfer`, `flag_anomaly`)
- Workspace files: UPPERCASE.md in FS, lowercase in Firestore (e.g., `IDENTITY.md` ↔ `workspace/identity`)

## Appendix C — Error Taxonomy (orchestrator + future MCP)

```
{
  error: {
    code: "plaid_rate_limit" | "stale_cache" | "policy_blocked" | ...,
    retriable: boolean,
    detail: string
  }
}
```

Orchestrator handles `retriable` automatically with exponential backoff. Non-retriable errors surface to user via the active channel.

## Appendix D — Reference implementations

These projects were surveyed and specific patterns adopted. Casper does **not** fork any of them; we borrow design choices and keep our codebase clean.

| Project | What we're borrowing | Why |
|---|---|---|
| [**OpenClaw**](https://github.com/openclaw/openclaw) (TypeScript, single-user personal assistant) | Workspace prompt-file pattern (`IDENTITY.md`, `SOUL.md`, `AGENTS.md`, `TOOLS.md`, `USER.md`); gateway-as-control-plane concept for future unification of Telegram/voice/iOS channels | Closest existing analog to Casper. Solves "how does an LLM-based assistant have consistent identity and context across channels" directly. |
| [**ZeroClaw**](https://github.com/zeroclaw-labs/zeroclaw) (Rust rewrite of OpenClaw) | 3-level autonomy model (`ReadOnly` / `Supervised` / `Full`) — we use `observe` / `supervised` / `auto` with urgency as a proposal property rather than a separate level | Cleaner than the 4-level model (`observe`/`draft`/`confirm`/`auto`) originally specced. Urgency is about presentation, not permission. |
| [**Inbox Zero**](https://github.com/elie222/inbox-zero) (production Next.js + TS email assistant) | Meeting-brief cadence (every 15 min cron, gated by calendar content before LLM call); "Cursor Rules for email" concept for user-editable natural-language rules on `policies` | Production example of confirm-gated agentic actions in same stack. Their gating pattern is the reason our meeting-brief cost stays flat. |

Patterns we explicitly did **not** adopt: OpenClaw/ZeroClaw DM pairing (we're single-user), any of the multi-channel inbox plumbing (Casper is Telegram + voice + planned iOS/Alexa only), Inbox Zero's Upstash/QStash stack (Firestore + Cloud Scheduler covers it for us).

---

**End of document.**
