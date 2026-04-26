# Phase 10 — Design Notes (archived)

*Originally written 2026-04-25 as `phase-10-prep.md`. The five workstreams sketched here (10.1 MCP tool wiring, 10.2 prompt caching, 10.3 memory layer, 10.4 real-time alerts, 10.5 streaming) shipped in commit `af080ee`. The canonical task list is `IMPLEMENTATION_PLAN.md` Phase 10 — this file is kept as historical design context only.*

---

## What's still open

### Deferred from earlier phases (carried forward)

| ID | Item | Why deferred | Still relevant? |
|---|---|---|---|
| 6.1.8 | Prompt caching — direct Anthropic API, `cache_control: ephemeral` on workspace prefix | Wanted live production traffic first | Yes — ROI is high once calls are real |
| 7.2 | Real-time alerts (financial anomaly push, meeting-no-prep, travel disruption) | Needed autonomy framework first | Yes — framework is complete |
| 7.3 | Memory layer (write path, daily summarizer, top-K retrieval) | Stub works; not richly populated | Yes — without it memory is fake |

### Open from Phase 9

1. **MCP tools not wired into subagents.** `mcp-registry.ts` and `getAllMcpToolDefinitions()` exist. The subagent `SYSTEM.md` stub files exist. But no subagent actually calls `callFinancialTool` / `callNewsTool` / etc. during a conversation. Phase 9 built the pipes; Phase 10 uses them.

2. **Subagent `SYSTEM.md` files are stubs.** Each of `briefing/workspace/SYSTEM.md`, `finance/workspace/SYSTEM.md`, `life/workspace/SYSTEM.md` needs real content: domain scope, tool call examples, persona constraints, what the subagent should never do.

3. **No LLM streaming.** Responses are fully buffered before sending to Telegram/voice. The open question from the complete-reference (Section 14 #2) is still open. For voice this is especially painful — perceived latency is bad without streaming.

4. **`recentContext` field in `/handoff`** partially duplicates `turnsContext`. Minor — decide whether iOS actually uses it before the next iOS deployment.

---

## Logical groupings for Phase 10

### 10.1 — Wire MCP tools into subagents

**What it means:** Each subagent's `callLLM` invocation currently sends a system prompt + memory + turns context. Phase 10 adds tool definitions to that call, handles `tool_use` response blocks, executes the tool via the registry, feeds the result back, and lets the LLM produce a final answer. Standard agentic loop.

**Scope:**
- `src/orchestrator/subagents/briefing/agent.ts` — add agentic loop (BriefingAgent uses news + health tools)
- `src/orchestrator/subagents/finance/agent.ts` — FinanceAgent uses financial tools
- `src/orchestrator/subagents/life/agent.ts` — LifeAgent uses travel tools
- Update each `SYSTEM.md` with real domain instructions and tool call examples
- Add tool definitions to `callLLM` invocations
- Handle `stop_reason: "tool_use"` in `llm/client.ts`

**Prereqs:** Phase 9 complete (it is).

**Risk:** The agentic loop adds latency. Each tool round-trip is a Cloud Run cold-start (if MCP servers are at min=0) plus network + LLM time. Budget for 1–3 seconds per tool call. The 30s orchestrator timeout may need tuning.

**CCA coverage:** Agentic Architecture domain (27% of exam). This is the primary Phase 10 portfolio artifact.

---

### 10.2 — Prompt caching (task 6.1.8)

**What it means:** Switch orchestrator LLM calls from OpenRouter to direct Anthropic API. Mark the workspace system prompt block with `cache_control: { type: "ephemeral" }`. Expect ~50% reduction in input token cost on repeated calls within 5 minutes (same workspace, same user).

**Scope:**
- `src/orchestrator/llm/client.ts` — Anthropic SDK client, beta header `anthropic-beta: prompt-caching-2024-07-31`
- Mark workspace prefix (IDENTITY + SOUL + TOOLS + AGENTS + USER) as the cacheable block
- Log `cache_read_input_tokens` from the API response; expose in action_log
- Keep OpenRouter as fallback on `AnthropicError`
- Measure before/after cost per turn

**Prereqs:** None (independent of 10.1).

**CCA coverage:** Building with the Claude API domain — prompt caching is explicitly called out.

---

### 10.3 — Memory layer (task 7.3)

**What it means:** Replace the memory stub with a real write + retrieval path.

**Scope:**
- `src/memory/extractor.ts` — already extracts; verify it's actually writing structured entries (topic, salience, references)
- `src/memory/summarizer.ts` (new) — Cloud Scheduler job at 23:00 ET: roll yesterday's turns into a compressed daily summary entry
- `src/memory/retrieval.ts` (new) — top-K retrieval on read: keyword + recency for v1 (no Vertex AI Matching Engine yet — defer vector search to v2)
- `src/memory/loader.ts` — replace stub with real retrieval; feed result into `systemSuffix`
- Salience-weighted decay: low-salience entries prunable after 90 days (`src/jobs/` scheduled cleanup)

**Prereqs:** None (independent). But 10.1 makes it more valuable (tools + memory = richer context).

**CCA coverage:** Context Management domain.

---

### 10.4 — Real-time alerts (task 7.2)

**What it means:** Push-based anomaly detection that fires during the day, not just in the morning brief.

**Scope:**
- `src/jobs/alerts/healthGoalAlert.ts` + `src/jobs/alerts/travelAlert.ts` — already exist (Phase 9 scaffolded them, check current state)
- `src/financial/anomalySurfacing.ts` — extend from batch scan to push: triggered when a new transaction lands in `plaid_transactions`
- `src/calendar/meetingPrepCheck.ts` (new) — Cloud Scheduler every 15 min; flags calendar events starting in <30 min with no agenda/notes
- `src/travel/disruptionWatcher.ts` (new) — polls saved flights/commutes; flags disruptions
- All three go through `executeIfAllowed` / `proposeAction` — default `supervised` posture
- Rate limiting: max 1 alert per source per 30 min (except `severity: high`)

**Prereqs:** 7.1 (Cloud Scheduler jobs — done), 6.3.5 autonomy framework (done).

**CCA coverage:** Agentic Architecture — proactive + supervised action patterns.

---

### 10.5 — LLM streaming

**What it means:** Stream tokens from the LLM to the Telegram/voice output channel as they arrive, instead of buffering the full response.

**Scope:**
- `src/orchestrator/llm/client.ts` — add `callLLMStream` returning an `AsyncIterable<string>`
- Telegram: send `typing` action, then edit-in-place as chunks arrive (or send a single message after stream complete — Telegram doesn't support true streaming, so "typing indicator + fast reply" is the UX)
- Voice WebSocket: stream audio chunks to the frontend as TTS generates them (the voice loop is already designed for this — `src/bot/voice/websocket.ts`)
- `OrchestratorResponse` may need a `stream?: AsyncIterable<string>` variant for voice

**Prereqs:** Agentic loop (10.1) must be streaming-aware — tool_use blocks can't be streamed mid-loop.

**Risk:** Adds complexity to the agentic loop. Do 10.1 first with buffered responses, add streaming in a second pass.

---

## Suggested sequencing

```
10.2 (prompt caching)   ──┐
10.3 (memory layer)     ──┤──> all can run in parallel
10.4 (real-time alerts) ──┘

10.1 (wire MCP tools)   ──> after the above, since it benefits from
                             caching (10.2) and memory (10.3)

10.5 (streaming)        ──> last; depends on 10.1 being stable
```

---

## Cost impact

| Item | Delta |
|---|---|
| Prompt caching (10.2) | −40–50% input token cost on hot calls |
| MCP tool calls (10.1) | +$0.01–0.05/conversation (tool round-trips) |
| Memory retrieval (10.3) | Negligible (Firestore reads) |
| Real-time alerts (10.4) | +$2–5/month (Scheduler + LLM for alert drafts) |
| Streaming (10.5) | No cost change — same tokens, different delivery |

Net: prompt caching savings likely offset tool-call overhead. Stay under the $50/month target.

---

## Before starting Phase 10

1. Merge the Phase 8–9 branch (`feature/phase-8-9`) to master. Get human sign-off on the PR.
2. Check `IMPLEMENTATION_PLAN.md` running log — add a 2026-04-25 entry noting Phase 9 complete.
3. Add Phase 10 task blocks to `IMPLEMENTATION_PLAN.md` (one task per section above, with acceptance criteria matching the patterns already established).
4. Run Vertex AI endpoint audit (`gcloud ai endpoints list --region=us-central1`) — some ML pipeline endpoints may be running idle.
5. Decide on GCP budget alerts ($75 and $150) before 10.1 (tool calls add billable LLM calls).
