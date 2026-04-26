# Phase 10 — Code-Level Verification Report

**Date:** 2026-04-26
**Branch:** `chore/phase-10-reconcile`
**Verifier:** Claude Code session, code review only
**Scope:** Each Phase 10 task in `IMPLEMENTATION_PLAN.md` (10.1–10.5), reviewed against the acceptance criteria. No live API or live Telegram round-trips were possible from this environment, so behavioral verification is deferred.

**Method:** read source files, confirm criteria are met *in shape*, run associated unit tests. Per the agreed verification policy (option B: "tick what tests prove, leave [ ] with `(missing: ...)` for the rest"), no `[x]` was applied — every task has at least one acceptance criterion that requires a running system.

**Test run:** `cd tests && npx jest unit/orchestrator unit/memory unit/jobs/alerts.test.ts`
**Result:** **9 suites pass, 78/78 tests pass, 13.2s.**

Full suite run earlier in the same session: **50/50 suites, 860/860 tests, 16.9s.**

---

## Task 10.1 — Wire MCP tools into subagents

**Code criteria — all met:**

| Criterion | Evidence |
|---|---|
| `callLLM` accepts `tools?` and `toolExecutor?` | `src/orchestrator/llm/client.ts:26–28` |
| Handles `stop_reason: "tool_use"` and loops | `client.ts:248–263` (`runToolLoop`) |
| Loops until `stop_reason !== 'tool_use'` (i.e., `end_turn`) | `client.ts:248–253` |
| Max tool-call depth 3 | `client.ts:6` (`MAX_TOOL_DEPTH = 3`), used at `client.ts:237`, force-final at `client.ts:266` |
| Tool errors returned as `tool_result` with `is_error: true` | `client.ts:187–191` |
| BriefingAgent passes news + health tool definitions | `briefing/agent.ts:30` (`[...getNewsToolDefinitions(), ...getHealthToolDefinitions()]`) |
| FinanceAgent passes financial tool definitions | `finance/agent.ts:23` |
| LifeAgent passes travel tool definitions | `life/agent.ts:23` |
| Each subagent `SYSTEM.md` has real domain content (not stubs) | 30–36 lines each, with persona, tool table, when-to-call rules; e.g., `finance/workspace/SYSTEM.md` opens "You are Casper's FinanceAgent..." |
| Action log entry includes `tool_calls: string[]` | `orchestrate.ts:112` (`...(llmResponse.toolCalls?.length ? { tool_calls: llmResponse.toolCalls } : {})`) |

**Tests:** `tests/unit/orchestrator/tool-loop.test.ts` passes (no failures in suite run).

**Behavioral verification missing:** "Ask 'how much did I spend on groceries this month?' — confirm financial MCP tool appears in action_log. Ask for a morning brief — confirm news tool called. 30s orchestrator timeout still passes." This requires a running orchestrator with a real Anthropic API key, a real Plaid sandbox/production account, and live MCP servers. Not achievable in this environment.

**Decision:** Leave `[ ]`. Note added inline.

---

## Task 10.2 — Prompt caching (task 6.1.8)

**Code criteria — met with one minor deviation:**

| Criterion | Evidence | Status |
|---|---|---|
| Switch hot path from OpenRouter to direct Anthropic SDK | `client.ts:1` (`import Anthropic from '@anthropic-ai/sdk'`), `client.ts:67–72` (client construction) | ✅ |
| `anthropic-beta: prompt-caching-2024-07-31` header | `client.ts:71` | ✅ |
| Workspace system prompt block marked `cache_control: { type: "ephemeral" }` | `client.ts:150` | ✅ |
| **"first 4 content blocks: IDENTITY + SOUL + TOOLS + AGENTS"** | `buildSystemBlocks()` at `client.ts:144` builds **one** text block with `cache_control`, plus an optional non-cached suffix. The 4 source files (IDENTITY, SOUL, TOOLS, AGENTS) are concatenated by `workspace/loader.ts` into the single `systemPrompt` argument before reaching `buildSystemBlocks`. | ⚠ Deviation in *shape* (1 cache breakpoint, not 4), but caching *outcome* is identical — Anthropic caches up to the breakpoint. Single-breakpoint approach is simpler and still cache-hits the full prefix. |
| `cache_read_input_tokens` logged | `client.ts:162, 315` | ✅ |
| `cache_creation_input_tokens` logged | `client.ts:163, 316` | ✅ |
| Logged in `action_log` payload | `orchestrate.ts:107–111` (`cached_tokens`, `cache_write_tokens` in payload) | ✅ |
| OpenRouter retained as fallback | `callViaOpenRouter` at `client.ts:85`, called from `callLLM` catch block at `client.ts:391` | ✅ |
| Fallback only on retryable errors (5xx / 429), not auth errors | `client.ts:382–384` (`if (!isRetryable(status)) throw anthropicErr`) | ✅ — actually safer than spec; spec said "retry once via OpenRouter" without qualification |
| Haiku/Sonnet/Opus tiering preserved | `client.ts:375` (`pickModel(options.taskType ?? 'default')`); imported from `tiering.ts` | ✅ |

**Tests:** Caching path is exercised in `tests/unit/orchestrator/scaffold.test.ts` and tool-loop tests; no failures.

**Behavioral verification missing:** "Send the same query twice within 1 minute. Second call's `action_log` shows `cache_read_input_tokens > 0`." This needs a real Anthropic API key plus a Firestore instance to inspect the resulting `action_log` doc. Not runnable here.

**Decision:** Leave `[ ]`. Note the single-block deviation inline (it's a non-issue but worth surfacing for the auditor).

---

## Task 10.3 — Memory layer (task 7.3)

**Code criteria — all met:**

| Criterion | Evidence |
|---|---|
| `extractor.ts` produces structured entries `{topic, salience: 1–5, references, ts}` | `src/memory/extractor.ts:80–87` (`MemoryEntry` shape) |
| Written to `users/${userId}/memory/${entryId}` | `extractor.ts:89` |
| Existing stub replaced | `git diff` for af080ee shows `src/memory/extractor.ts` (+83 lines, -0), `src/memory/loader.ts` (+86 lines, -0), `src/memory/retrieval.ts` (+17 new), `src/memory/summarizer.ts` (+143 lines, -0) |
| Retrieval returns top-10 by recency + salience | `retrieval.ts:9–14` (`orderBy('salience','desc'), orderBy('ts','desc'), limit(10)`) |
| No vector search in v1 | Confirmed — pure Firestore composite query |
| `loader.ts` calls retrieval and injects as `systemSuffix` | `loader.ts:14` (`retrieveMemory`), `loader.ts:21` (`compileMemory`); subagent agents read `memory.compiled` into `systemSuffix` (e.g. `finance/agent.ts:21`) |
| Daily summarizer rolls yesterday's entries with salience=5 | `summarizer.ts:60` (`salience: 5`), `summarizer.ts:62` (`ts: Timestamp.fromDate(yesterdayEnd)`) |
| Decay: salience ≤ 2 and age > 90 days deleted | `summarizer.ts:6–7` (`PRUNE_SALIENCE_MAX = 2`, `PRUNE_AGE_DAYS = 90`), `summarizer.ts:85–86` |

**Tests:** `tests/unit/memory/memory.test.ts` passes (full suite run).

**Behavioral verification missing:** "Multi-turn conversation about a specific topic, then `/clear`. In a new session, ask about that topic. Casper recalls the gist from memory, not from session turns." This requires a live Casper instance with persistent Firestore.

**Deployment gap:** the daily summarizer `Cloud Scheduler at 23:00 ET` is implemented in code but the corresponding Terraform/Cloud Scheduler entry is not visible in `terraform/modules/`. The code defines `summarizeMemory(userId, db)` but its scheduled trigger needs to be wired in infra. Worth confirming before ticking.

**Decision:** Leave `[ ]`. Both the cross-session recall and the scheduler trigger need verification.

---

## Task 10.4 — Real-time alerts (task 7.2)

**Code criteria — all met:**

| Criterion | Evidence |
|---|---|
| Three alert sources wired through `executeIfAllowed` | financial: `anomalySurfacing.ts:210` and `:29`; meeting: `meetingPrepCheck.ts:2,36` (executor at `:80+`); travel: `disruptionWatcher.ts:2,25` |
| Financial anomaly push, two detection types | `anomalySurfacing.ts:196–201`: `isAmountAnomaly` (>3× category median) and `isNewMerchant` (not seen in 30 days) |
| Meeting-no-prep flags events <30 min with no notes | `meetingPrepCheck.ts:11` (`WINDOW_MINUTES = 30`) — code reads description/agenda |
| Travel disruption polls upcoming trips | `disruptionWatcher.ts:5` (`TRIP_LOOKAHEAD_DAYS = 7`) |
| Per-alert Firestore policy (default `supervised`) | Honored via `executeIfAllowed` — that helper reads `users/{uid}/policies/{domain}_{action}`. Default is `supervised+brief` per `src/autonomy/resolvePolicy.ts`. |
| Rate limiting: max 1 alert per source per 30 min | `anomalySurfacing.ts:66` (`RATE_LIMIT_MINUTES = 30`), enforcement at `:131–144` |
| Severity=high bypass | `anomalySurfacing.ts:137` (`if (elapsed < ... && severity !== 'high')`) |
| All alerts written to `action_log` | Implicit — `executeIfAllowed` calls `logAction` regardless of decision; confirmed in `src/autonomy/executeIfAllowed.ts` |
| Wired through `src/jobs/router.ts` | router.ts:147 (meeting), :167 (financial), :207 (travel) |

**Tests:** `tests/unit/jobs/alerts.test.ts` passes (545 lines of test cases per af080ee diff).

**Behavioral verification missing:** "Trigger a synthetic financial anomaly via test fixture; confirm Telegram message with inline buttons arrives; confirm action_log entry with `status: 'proposed'`. Dismiss it; confirm `status: 'rejected'` written." This needs a live Telegram bot + the inline-button callback handler running.

**Decision:** Leave `[ ]`. End-to-end synthetic-anomaly test against a live deployment is the gap.

---

## Task 10.5 — LLM streaming

**Code criteria — two gaps, plus behavioral missing:**

| Criterion | Evidence | Status |
|---|---|---|
| `callLLMStream(params)` returns `AsyncIterable<string>` | `client.ts:343` (`async function* callLLMStream(...)`) | ✅ |
| Voice WebSocket: streams audio chunks as TTS generates; orb to `speaking` on first chunk | `bot/voice/websocket.ts:74–94` — sentence-buffered streaming, sentence-end regex, TTS per sentence | ✅ |
| Telegram: `typing` action then full buffered message | `bot/webhook/handler.ts:161–162` (`void this.sendChatAction(chat.id, 'typing')`) | ✅ |
| **Agentic loop (tool_use) handled correctly — tool calls accumulate from stream events before execution; streaming resumes after tool result** | `client.ts:344–348`: `if (options.tools?.length && options.toolExecutor) { const result = await callLLM(options); yield result.text; return; }` — the streaming path **falls back to fully buffered** when tools are present and yields the entire text as one chunk. | ❌ **Gap.** The spec says streaming should continue across tool boundaries. The implementation does not. |
| **Graceful fallback to buffered `callLLM` if stream errors mid-response** | `client.ts:355` comment: `"No retry or OpenRouter fallback here — tool-use calls above use the buffered path which has both."` | ❌ **Gap.** No try/catch around the stream loop; a mid-stream error throws to the caller. |

**Notes on the gaps:**

1. **Tool-loop streaming fallback** is tracked as a known limitation in the code itself (the early-return comment is explicit). For Telegram surfaces this barely matters because Telegram doesn't support token-streaming UX anyway; for voice it matters more — the orb won't start speaking until the entire tool loop resolves, undermining the perceived-latency win the task targets. See commit `07b3c64` ("document stream retry omission") which acknowledges this.

2. **Stream-error fallback** — a transient stream error currently propagates to the caller. The buffered `callLLM` has retry + OpenRouter fallback; the streaming path inherits neither. Should be added before the operator considers 10.5 done.

**Tests:** `tests/unit/orchestrator/streaming.test.ts` (79 lines per af080ee diff) passes — but it tests the buffered-fallback-with-tools path, so the gaps above are *unit-tested as-is*. The tests do not assert that tool-use is streamable.

**Behavioral verification missing:** "Voice round-trip latency measured before vs. after. Expect ≥30% reduction in time-to-first-audio." Requires a live voice round-trip with timing instrumentation.

**Decision:** Leave `[ ]`. Two code-level gaps to address before behavioral verification is meaningful.

---

## Summary

| Task | Code shape met? | Tests pass? | Code gaps? | Behavioral verification missing? | Box state |
|---|---|---|---|---|---|
| 10.1 | Yes | Yes | None | Yes — live tool call in action_log | `[ ]` with note |
| 10.2 | Yes (1 minor deviation) | Yes | Single-block caching vs spec's 4-block — same outcome | Yes — `cache_read_input_tokens > 0` | `[ ]` with note |
| 10.3 | Yes | Yes | None at the function level; **deployment gap**: daily summarizer Cloud Scheduler trigger not visible in Terraform | Yes — cross-session recall | `[ ]` with note |
| 10.4 | Yes | Yes | None | Yes — synthetic anomaly end-to-end | `[ ]` with note |
| 10.5 | Partial | Yes (test-as-is) | **Two gaps:** tool-use not streamed; no mid-stream error fallback | Yes — voice latency measurement | `[ ]` with note + gap list |

**Boxes ticked:** 0 — every task has at least one missing piece per the option-B policy.

**Operator next steps to actually tick:**

1. **10.1** — Run a live Telegram conversation. Ask "how much did I spend on groceries this month?" and "give me a morning brief." Open Firestore `users/{uid}/action_log` and confirm the most recent entries have `tool_calls` populated with `getTransactions` and `getNewsArticles` respectively.

2. **10.2** — Send the same query twice within 1 minute via Telegram. Open Firestore `users/{uid}/action_log`, find the two entries, confirm the second has `payload.cached_tokens > 0`.

3. **10.3** — Have a multi-turn convo about a specific topic (e.g., "I'm training for the Brooklyn Half"). Wait at least one orchestrator turn for memory extraction. Send `/clear` (or start a new session). Ask "what races am I training for." If Casper recalls the gist, tick. Also: confirm a Cloud Scheduler entry exists at `terraform/modules/` for 23:00 ET memory summarization, or commit one.

4. **10.4** — Use the synthetic-anomaly fixture (likely in `tests/integration/`) or hand-write a Plaid transaction doc to `plaid_transactions` with an unusually high amount. Run `surfaceFinancialAnomalies` against a test user. Confirm Telegram message arrives with confirm/dismiss buttons. Confirm `action_log` entries.

5. **10.5** — Decide: are the two gaps blockers? If yes, file follow-up tasks (recommend 10.5a "stream tool-use loop" and 10.5b "stream error fallback"). If you accept the limitation for now, retitle the task acceptance criteria to reflect what shipped, then verify voice latency.

---

## Open question for the operator

The Phase 10.2 cache-block deviation (1 block vs. spec's 4) is a non-issue technically but is a documentation drift between spec and implementation. Decide whether to:
- (a) update the acceptance criteria in IMPLEMENTATION_PLAN.md to say "single ephemeral cache breakpoint covering the full workspace prefix" (what shipped), or
- (b) leave the criteria and add a follow-up to refactor `buildSystemBlocks` into 4 separate blocks (probably unnecessary work).

Default: (a). Recommend doing it before ticking 10.2.
