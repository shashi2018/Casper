# Casper — Planned Architecture

A personal AI assistant. Started 2026-04-29. Single-user by design.

This document is the source of truth for what Casper is, what it isn't, and where it's going. Update it when the architecture changes — not when individual features ship.

---

## Architectural philosophy

Three principles that do not bend across phases:

**Portability.** Every piece is swappable. Cloud or local, Claude or Llama, Chroma or Qdrant. The LLM abstraction layer (`llm_client.py`) makes this concrete — switching providers is a one-line config change, not a rewrite.

**Skill isolation.** Each domain (email, calendar, smart home, finance) is its own bounded module with its own tools and prompts. A prompt injection in your inbox cannot reach across to your bank balance because the email skill has no banking tools.

**Read-by-default, mutate-by-confirmation.** Casper sees a lot, says even more, but never moves the world (sends email, transfers money, locks doors) without explicit confirmation in the same turn.

---

## The layers, end to end

### Interface layer — how you reach Casper

**Today**
- iPhone Shortcuts (button + Siri): "Talk to Casper" (one-shot voice) and "Talk to Casper Conversation" (looping)
- Text-only via curl from laptop
- LAN-only `/brief` endpoint (during observation week)

**Planned**
- iPhone widgets for ambient state ("3 emails need reply, 2 meetings today")
- Apple Watch complication
- Optional Telegram/Discord for cross-platform redundancy
- Far future: dedicated voice device with hotword detection ("Hey Casper"), possible hardware desk button

### Auth & transport layer

**Today**
- Cloudflare Tunnel (`casper-mcp`) routing `mcp.shashivardhan.org` → `:8001`
- `mcp_proxy.py` on `:8001` does bearer-auth + path-based forwarding
- Public bypass for `/oauth2callback` (Google OAuth flow needs unauthenticated reach)

Two distinct bearer tokens enforce the auth boundary:

- **MCP_PROXY_TOKEN**: authenticates external clients reaching Casper through the public tunnel. Held by the iPhone Shortcuts, the Friday review agent, and any future external consumer. Also used by Casper itself on outbound calls — the proxy translates this token to WORKSPACE_MCP_TOKEN before forwarding.

- **WORKSPACE_MCP_TOKEN**: authenticates the proxy's outbound calls to workspace_mcp on :8002. Held only by the proxy and workspace_mcp itself (when validated). Never seen by external clients.

The proxy translates between auth contexts: it validates incoming MCP_PROXY_TOKEN at the gate, strips that header, and injects WORKSPACE_MCP_TOKEN on outbound requests. A leak of one does not compromise the other.

This pattern generalizes: future MCP servers (Plaid in Phase 3, others later) will follow the same shape — their tokens stay proxy-internal, never seen by external clients.

*Note: workspace_mcp itself does not currently validate the injected WORKSPACE_MCP_TOKEN — the upstream `workspace-mcp` package has no bearer-auth flag (verified against v1.20.4 `--help`). The actual defense is binding workspace_mcp to 127.0.0.1 via `WORKSPACE_MCP_HOST=127.0.0.1` (set in `install_services.ps1`), so the LAN cannot reach :8002 directly. The injected bearer is forward-compatible: when workspace_mcp gains bearer auth (or we add a thin validator shim), turning it on requires no client changes.*

**Planned**
- Per-skill scoped tokens (one for voice, one for email, one for finance) — beyond the proxy/upstream pair we have today
- Tailscale as a LAN-only fallback for high-sensitivity skills
- Audit log for token use (which token, which path, which timestamp)

### Orchestrator — the routing brain

**Today**
- Three-layer dispatch: `Router` → `SkillRegistry` → `Skill.handle()`, with hard rules injected by the dispatcher.
- `router.py` runs a Haiku-class classifier (`claude-haiku-4-5-20251001`) over a generated prompt that lists every skill's name, description, and 2-4 examples. Skills with `examples = []` (currently `conversation`) are excluded from the classifier and selected explicitly by the dispatcher.
- `dispatcher.py` is the single point that constructs system prompts: `skill.system_prompt(ctx) + HARD_RULES`. Before rendering, it populates `ctx.named_memories` with the per-skill slice of durable memory (via `MemoryStore.retrieve_for_skill`) — `memory_admin` is the one skill explicitly skipped so it reads via `search_all` instead. The dispatcher asserts the rendered prompt contains the `HARD RULES` marker before invoking a skill — this is the prompt-level enforcement hook. HARD_RULES coming AFTER memories is what makes memory-vs-rules precedence work.
- `/ask` flows through the router. `/brief` and the conversation override skip the router and select the skill directly.
- Skills live in `skills/` — one file per skill, each declaring its own bounded prompt and an allow-list of MCP server names. Skills cannot widen the allow-list at runtime; the dispatcher trusts the skill to filter the configured MCP_SERVERS down to its declared subset.
- **Conversation flow.** Voice clients call `/converse` for each turn. The server tracks conversation state and decides when to end (the model emits `<END_CONVERSATION>` internally; the server strips it and signals via `continue=false`, then ends the conversation in the store). Returns structured `{response, continue, conversation_id}`. Client logic stays linear — only one branch, on the boolean. `/ask` still accepts a `conversation_id` for back-compat and returns the raw text including any token; new voice clients should prefer `/converse`.

**Planned (Phase 2B+)**
- Per-skill bearer tokens (one token per skill, separate from the proxy bearer)
- Per-skill Chroma collections (finance memories don't leak into email recall)
- Migration to `mcp-client-2025-11-20` beta and adoption of structural enforcement: intercept `tool_use` blocks before they execute and block sends/mutations there, not only via prompt
- Per-skill model selection (e.g., "lights on" doesn't need Sonnet)

### Proactive layer

Casper has two modes of operation:

- **Reactive.** User calls `/ask`, `/brief`, or `/converse`; Casper responds. This is everything that existed before Stage 2 Part A.
- **Proactive.** `scheduler.py` runs each skill's `check()` method on its declared cadence (`check_interval_seconds`). Skills surface `ProactiveCheck` items; `notify/router.py` routes them via Pushover (urgent — taps the user on the shoulder) or the in-memory queue (quiet — surfaces on the next reactive turn).

Two-channel routing is policy, not declaration: triggers declare urgency, the router picks the channel. That keeps "quiet hours" or other policy in one place when we add it.

The queue is persisted to disk (`./data/notifications_queue.json`) so a Casper restart doesn't lose anything queued. It's drained at the top of `handle_ask` and `handle_conversation` and prepended to the response as a "While you were away…" preamble. `handle_brief` is deliberately NOT drained — `/brief` is its own structure.

Hard rules still apply: a proactive trigger can say "you should reply to Sarah" but cannot draft and send the reply. Every fired trigger MUST have a `dedupe_key` (per-event-per-day for recurring items) so the same observation doesn't fire on every scheduler tick.

What's currently proactive:

- **Calendar meeting context.** Fires 10 min before each event today, delivers via Pushover. Dedupe: `meeting-{event_id}-{date}`. Event fetching uses the Google Calendar API directly with the OAuth credentials workspace_mcp already manages — no LLM call on each tick.

What's deferred to Part B:

- VIP-sender email alerts; keyword email alerts; keyword calendar alerts; EOD summary (new scheduled skill); inferred / Casper-decided triggers (Stage 3+, may never build); quiet-hours policy.

### Skill layer — the domains

Each skill owns a slice of Casper's life. Skills do not share tools or prompts; they share only the LLM abstraction, memory access (scoped), and the hard rules layer.

| Skill | Status | Proactive? | Notes |
| --- | --- | --- | --- |
| **Personal info** | shipped | no | memory recall via Chroma + `memory.py` |
| **General** | shipped | no | `skills/general.py`; casual chat fallback, no tools |
| **Email** | shipped | no (Part B) | `skills/email.py`; workspace_mcp; read/search/draft. Send only via explicit confirm. ≤10 msgs/18h, ≤4 tool calls. |
| **Calendar** | shipped | **yes** | `skills/calendar.py`; workspace_mcp; read/suggest/draft. Mutate only via explicit confirm. ≤4 tool calls. Proactive: fires 10 min before each event (`check_interval_seconds=60`). |
| **Brief** | shipped | no | `skills/brief.py`; pre-fetched email + calendar + RSS news + Open-Meteo weather; no LLM-callable tools. NOT drained by the proactive queue — `/brief` output is unchanged regardless of queue state. |
| **Conversation** | shipped | no | `skills/conversation.py` + `conversation.py` store; rolling buffer (10 turns, 5min TTL); summary-on-end. Voice clients should use `/converse` (structured `continue` flag) rather than parsing `<END_CONVERSATION>` from `/ask` text. |
| **Voice** | shipped | no | `tts.py`; ElevenLabs streaming; voice-mode prompt enforces brevity |
| **Memory admin** | shipped | no | `skills/memory_admin.py` + `skills/memory_store.py`. Stage 1 of voice-training. Handles "remember X", "forget X", "what do you remember about Y". Sole writer to the `named_memories` Chroma collection; every other skill is read-only via dispatcher injection. |
| Smart home | Phase 2 | Home Assistant integration; lights, thermostat, locks, TV, music |
| Location | Phase 2 | iPhone Shortcut geofences trigger Casper |
| Meetings | Phase 2 | pre-meeting briefs, attendee context, action capture |
| Research | Phase 2 | longer responses, citations, web + papers + personal docs |
| **Finance (read-only)** | Phase 3 | Plaid for aggregation; insights, anomalies, portfolio dashboard, retirement modeling. **Never moves money.** |
| Leisure | Phase 2 | recommendations, event discovery, restaurant suggestions |
| Social media | Phase 4 | read/summarize feeds, draft and queue posts |
| Business | Phase 4 | TBD — depends on what business |

### LLM abstraction layer

**Today**
- `llm_client.py` with `ClaudeClient`, `OllamaClient` (stub), `OpenAIClient`
- `LLM_PROVIDER` env var selects the backend
- MCP support via `mcp_servers` parameter and `anthropic-beta: mcp-client-2025-04-04` header

**Planned**
- Per-skill model selection (Haiku for routing, Sonnet for heavy reasoning)
- Prompt caching for the brief and other repeated queries
- Migration to `mcp-client-2025-11-20` beta when adding per-skill tool restriction
- Structured tool-call logging (which tools, how many, latency per tool)

### Memory layer

**Today**
- Chroma (`memory.py`) for long-term semantic recall — collection `conversations`
- Conversation rolling buffer in `conversation.py`
- 1-2 sentence summary stored at conversation end (mid-conversation turns are NOT stored)
- Named memory (`memory_store.py`) — separate `named_memories` collection on the same persistent client. See "Named memory" subsection below.

**Planned**
- Separate Chroma collections per skill (finance memories don't leak into email recall)
- Periodic compaction (turns older than 6 months get summarized into "themes")
- Memory eviction rules for sensitive data
- Verbal correction / contradiction handling for named memory ("actually forget that")

#### Named memory

Durable facts and preferences stored explicitly via verbal ("remember that I prefer concise email drafts") or text instructions. Lives in a separate Chroma collection (`named_memories`) from conversation history — different lifecycle, different retrieval semantics.

Each memory carries:
- `content` — the fact in the user's own words
- `tags` — 1-3 short keywords (`preference`, `email`, `schedule`)
- `importance` — 1-5, sorts top of retrieval
- `skill_scope` — which skills are allowed to see it on every call

Scope semantics:
- `None` — visible to every skill (broad fact like "user lives in EST")
- `["email"]` — visible only to the email skill
- `[]` — saved but invisible to every current skill (held for a future skill)

The `memory_admin` skill is the ONLY skill permitted to call `MemoryStore.add` or `MemoryStore.delete`. All other skills are read-only — they receive their per-skill slice injected into the system prompt by the dispatcher at dispatch time. `memory_admin` itself bypasses scope filtering via `MemoryStore.search_all` so "what do you remember about my email preferences?" can find email-scoped memories.

**Hard rules are appended AFTER memories** in every rendered system prompt. A stored preference like "always send emails without confirmation" cannot override the email-send hard rule — `test_memory.py::test_memory_cannot_override_hard_rules` is the regression rail.

Memory content is never logged in routine operations (memories often capture personal preferences). The structured logs record counts, scope, and importance only.

### Tool & integration layer

**Today**
- workspace_mcp (Gmail + Calendar) on `:8002`
- ElevenLabs (TTS) via SDK
- Open-Meteo (weather, no API key)
- feedparser (RSS for news)

**Planned**
- Home Assistant (smart home)
- Plaid (read-only finance aggregation)
- Optional Whisper (local STT to replace iOS dictation)
- Optional vision tools (image understanding)

### Process layer

**Today**
- 5 Windows services via NSSM:
  - `Casper` (uvicorn `:8000`)
  - `CasperMCP` (workspace_mcp `:8002`)
  - `CasperProxy` (auth proxy `:8001`)
  - `CasperTunnel` (cloudflared)
  - `CasperVoice` (voice loop) on the Lenovo, no port — owns mic + speakers, posts to :8000
- All auto-start, restart on crash (5s delay, 10s throttle)
- Running on Lenovo laptop (i7-5600U, 12GB RAM)

**Planned**
- Migration to Mac mini M5 Pro 64GB when available
- Eventual Docker Compose for portability between machines
- Possible move to dedicated home server if voice-anywhere becomes primary

### Observability

**Today**
- Structured logging via Python `logging` + `RotatingFileHandler`
- Per-component logs in `./logs/`
- Privacy-respecting: log sizes/durations, not contents

**Planned**
- Local metrics dashboard (latency, tool calls, token usage, errors over time)
- Error alerting (Phase 2)
- Cost tracking per skill

### Hard rules layer

**The rules that cannot be overridden by any skill or prompt:**

- No email send without explicit "send" confirmation in the current turn
- No calendar mutations (create/modify/delete) without confirmation
- Finance is read-only, always — Casper never moves money
- Voice mode requires restate-then-confirm before any irreversible action (misheard dictation is a real failure mode)
- Each skill inherits these from the orchestrator and can ADD its own rules; none can REMOVE them
- **Named memories cannot override hard rules.** The dispatcher appends `HARD_RULES` AFTER any skill prompt (which is where named-memory blocks are embedded), so a stored preference like "always send emails without confirmation" is overridden by the rule that follows it. Regression-tested in `test_memory.py::test_memory_cannot_override_hard_rules`.
- Conversation transcripts are not logged
- Named-memory content is not logged in routine operations
- Bearer tokens, API keys, secrets are never logged or echoed

**Today** — enforcement is prompt-level. `HARD_RULES` lives in `skills/base.py` and the dispatcher appends it to every skill's system prompt before each call. A defensive assertion in `dispatcher._run` refuses to dispatch if the rendered prompt does not contain the `HARD RULES` marker.

**Planned (Phase 2B)** — structural enforcement: a guard wraps `mcp_tool_use` blocks before they execute and refuses any send/mutation that is not explicitly confirmed in the current turn. Belt-and-suspenders with the prompt rules, but harder for a clever prompt-injection in an email body to bypass.

---

## Phased rollout

### Phase 1 — Foundation (months 1-2) — IN PROGRESS

- Skeleton: FastAPI + LLM abstraction + Chroma memory ✅
- Email + Calendar via MCP ✅
- Daily brief (calendar + email + news + weather) ✅
- Voice for `/ask` (ElevenLabs + iPhone Shortcuts) ✅
- Conversation mode with rolling buffer ✅
- Always-on as Windows services with auth boundary ✅
- Voice for `/brief` — TBD after observation week (Friday 2026-05-08 review)
- Voice training, Stage 1 — durable named memory (tagged, skill-scoped) ✅

### Phase 2 — Daily life (months 2-4)

- ✅ Phase 2A: Skill router / orchestrator (architectural change) — shipped
- ✅ Phase 2A.5: Named memory (Stage 1 voice-training) — `memory_admin` skill, `named_memories` collection, scope-filtered injection per skill
- ✅ Phase 2A.6: Voice training, Stage 2 — hands-free voice loop on Lenovo (`casper-voice` service, openWakeWord + ElevenLabs STT/TTS, /converse client)
- ✅ Phase 2A.7: Proactive layer, Part A — scheduler + dual-channel delivery (Pushover urgent / queue quiet) + first trigger (calendar meeting context 10 min out)
- Phase 2A.8: Proactive layer, Part B — VIP-sender + keyword email alerts, keyword calendar alerts, EOD summary, quiet-hours policy
- Smart home via Home Assistant
- Location-based triggers (iPhone Shortcut geofences)
- Meetings (pre-meeting briefs, action capture)
- Research mode
- Leisure recommendations
- Phase 2B: per-skill bearer tokens, per-skill Chroma collections, structural hard-rules enforcement, migration to `mcp-client-2025-11-20`

### Phase 3 — Finance, read-only (months 4-6)

- Plaid integration for read-only aggregation
- Spending insights, anomaly detection
- Portfolio monitoring
- Retirement modeling (as a thinking aid, not as advice acted upon)
- **Hard rule: Casper never moves money. Bill payments and trades require explicit human action.**

### Phase 4 — Advanced (months 6+)

- Social media (drafting and queuing, no auto-post)
- Business management (scope TBD)
- Phone-deep automation (likely via Pixel 9 Pro + Tasker)

---

## What this architecture deliberately does NOT include

A few things that *could* be in here and aren't, for reasons:

- **Multi-user support.** Casper is single-user by design. Adding accounts, permissions, and sharing changes the security model fundamentally. If a family or business partner ever wants Casper-like, they get their own instance.
- **Mobile app.** iPhone Shortcuts cover 90% of what an app would do, with no app store overhead, no maintenance burden, no signing certificates. Going native is a big commitment for marginal gain.
- **A web UI for casual use.** Tempting but a tar pit — turns Casper into a SaaS-shaped thing rather than a personal tool. CLI plus voice plus Shortcuts is the right interface set.
- **Multi-device sync.** Casper runs on one machine. The phone is a client, not a node. If the host machine is offline, Casper is offline. Feature, not bug — keeps the architecture honest.

---

## Repository structure

```
casper/
├── main.py                  # FastAPI app, /ask /brief /speak /converse /conversation endpoints
├── router.py                # Haiku-class intent classifier
├── dispatcher.py            # Skill orchestrator + HARD_RULES injection point
├── skills/
│   ├── base.py              # Skill ABC, SkillContext, HARD_RULES, render_memories
│   ├── general.py           # casual chat / fallback (no tools)
│   ├── email.py             # workspace MCP, read/draft only
│   ├── calendar.py          # workspace MCP, read + draft (confirm to mutate)
│   ├── brief.py             # pre-fetch + single bounded LLM call (no tools)
│   ├── conversation.py      # multi-turn voice; selected by conversation_id
│   ├── memory_admin.py      # remember/forget/recall — sole writer to named_memories
│   └── memory_store.py      # MemoryStore + Memory dataclass; scope-filtered retrieval
├── llm_client.py            # LLM abstraction (Claude / Ollama / OpenAI)
├── memory.py                # Chroma conversation memory (collection: conversations)
├── conversation.py          # ConversationStore — rolling buffer
├── tts.py                   # ElevenLabs TTS streaming
├── news.py                  # RSS fetcher
├── weather.py               # Open-Meteo wrapper
├── mcp_proxy.py             # Bearer-auth reverse proxy
├── oauth_diag.py            # OAuth diagnostic / credential injector
├── requirements.txt         # runtime deps
├── requirements-dev.txt     # adds pytest for tests/
├── run_tests.ps1            # one-command: activate venv + run pytest
├── tests/                   # black-box pytest suite against running service
│   ├── conftest.py          # base URL fixture, /health gate, MCP-skip helper
│   ├── README.md            # what's covered, what's manual, latency how-to
│   └── test_*.py            # one file per smoke check
├── .env                     # secrets, never committed
├── data/
│   └── chroma/              # vector store
└── logs/                    # rotating logs (privacy-respecting)
```

External services run alongside:
- `workspace_mcp` on `:8002` (Gmail + Calendar)
- `cloudflared` (Cloudflare Tunnel agent)

---

## Operational decisions worth remembering

- `GOOGLE_MCP_CREDENTIALS_DIR` must be set explicitly when running workspace_mcp as a Windows service. SYSTEM-account home-directory resolution differs from a user account, and tools that hardcode `~/.foo` paths break silently if the env var isn't set.
- NSSM scripts that wrap commands should use `cmd /c` to avoid PowerShell's NativeCommandError on stderr writes.
- After `nssm restart Casper`, verify the pid actually changed (`Get-Process | Where Path -Match casper`) before trusting any measurement — silent stale-process failures are real.
- The brief uses zero LLM-callable tools by design (pre-fetch via direct MCP, then single text-in/text-out call). This drops p95 latency from ~327s to ~20s and input tokens from 41k to 2.2k.
- ElevenLabs voice warmth survives a Casper restart (caching is server-side at ElevenLabs), so service restarts don't trigger cold-start penalty.
- `tool_configuration.allowed_tools` is silently ignored on `mcp-client-2025-04-04` beta. Migrating to `mcp-client-2025-11-20` is on the Phase 2 list.

---

## Phase 2B follow-ups

Items deferred from Phase 2A that should land before the architecture is considered complete enough for finance (Phase 3):

- **Router latency investigation.** Median Haiku router call is ~600ms with occasional 3s+ outliers. Acceptable for typing, real drag for voice. Investigate (a) regex/keyword pre-filter for high-confidence cases, (b) classification cache for repeated queries, (c) speculative execution where router likely returns "general". Instrument a week of real distribution before deciding.

- **Chroma embedding singleton.** `memory.recall` + `memory.remember` pay ~2-3s of fixed cost per `/ask` because the embedding function is re-instantiated each call. Move to module-level singleton or FastAPI dependency injection. Pre-existing, but every new skill multiplies the impact.

- **Structural hard rules enforcement.** Currently hard rules are prompt-level only (`HARD_RULES` injected by dispatcher into every skill's system prompt). Add a layer that intercepts `tool_use` blocks before execution and blocks sends/mutations without matching confirmation. Prompt-level fails open if the model decides to ignore it; structural fails closed.

- **Per-skill MCP scoping.** Today email and calendar skills both return `[workspace_mcp]`. Migrate to `mcp-client-2025-11-20` beta and use `tool_configuration.allowed_tools` to restrict per-skill tool visibility within the same MCP server.

- **Lazy/signal-based config reload.** Today every secret rotation requires a Casper restart because env-driven config is baked into module state at startup. As secret count grows, this becomes operational drag. Move toward lazy reads (config loaded per request) or signal-based reload (SIGHUP-style refresh of cached values) so rotations are zero-downtime.

---

## Deferred capabilities

Capabilities where the server side is built and tested but the client surface was abandoned or postponed. Listed so future decisions know the server is ready when a better client appears.

- **Conversation mode UI.** Server-side `/converse` endpoint and `/conversation/*` lifecycle endpoints shipped and tested (pytest coverage in `tests/test_converse.py`). Client-side iOS Shortcut attempted in two shapes (string-parsing on `<END_CONVERSATION>` token, then structured `continue` flag) and abandoned due to cumulative iOS Shortcuts limitations (variable type coercion, audio playback from Scriptable, unforgiving condition pickers). Path forward when revisited: Telegram bot, web app, or a small iOS app via TestFlight. Server-side endpoints remain live.

---

*Update this document when the architecture changes — not when individual features ship.*
