# Casper — Phase 11 prep

**Purpose:** Captures Phase 9 carry-over items that didn't land with the Phase 10 infrastructure work, plus the agreed shape of Phase 11 (first feature work since Phase 7). Phase 9 carry-over items should be cleared before Phase 11 starts.

**Renamed from:** `phase-10-prep.md` (root, untracked) on 2026-04-26 to resolve a Phase 10 numbering collision. The "Phase 10" referenced in earlier drafts of this file (productivity, research, personality) was always the *next* feature phase — the `IMPLEMENTATION_PLAN.md` Phase 10 (caching, memory, alerts, MCP loop, streaming) is a different, infrastructure-focused phase that shipped in commit `af080ee`. Numbering reconciled: infrastructure stays Phase 10, feature work becomes Phase 11.

**Companion docs:**
- `IMPLEMENTATION_PLAN.md` — main task list
- `plans/phase-10-design-notes.md` — historical design context for Phase 10 infrastructure (superseded by IMPLEMENTATION_PLAN.md Phase 10)
- `casper-complete-reference.md` (repo root) — architecture source of truth

---

## Phase 9 carry-over — clear these before Phase 11

Reordered by actual priority (not the order the follow-ups were originally listed in). Status updated 2026-04-26.

### Task 9.5 — Provision DEVICE_SHARED_SECRET in Secret Manager
- [~] Status: in progress on `chore/phase-10-reconcile`
- **Why first:** This is a Phase 0-style security prereq, not a Phase 11 follow-up. No Pi can pair without it, and we don't want it discovered as a blocker mid-Pi-deploy.
- **Files touched:** `terraform/modules/secrets/main.tf`, possibly `src/utils/secrets/`
- **Acceptance criteria:**
  - `DEVICE_SHARED_SECRET` provisioned in Secret Manager (32+ random bytes, base64)
  - Loaded via existing `loadSecret()` helper in `src/api/routes/device.ts`
  - HMAC TOTP code path verified end-to-end with a synthetic test
  - Terraform applied
- **Verification:** Unit test: HMAC over a fixed window with a known secret produces expected output. Integration test: device-pairing endpoint accepts a valid TOTP and rejects an expired one.

### Task 9.6 — Write real SYSTEM.md content for each subagent
- [x] Status: done — landed alongside IMPLEMENTATION_PLAN.md Phase 10.1 in `af080ee`
- **Why second:** Tool-use wiring (9.7) reads tool descriptions from these files. Empty stubs make 9.7 brittle.
- **Files touched:** `src/orchestrator/subagents/briefing/workspace/SYSTEM.md`, `.../finance/workspace/SYSTEM.md`, `.../life/workspace/SYSTEM.md`
- **Acceptance criteria:**
  - Each SYSTEM.md includes: persona snippet (consistent with top-level SOUL.md), domain scope, tool list with one-line descriptions per tool, output formatting rules, hard limits (e.g. finance never gives buy/sell advice)
  - Tool descriptions match the 9 MCP tools registered in `mcp-registry.ts`
  - No persona drift — read SOUL.md first, keep voice consistent
  - Markdown only, under 2000 tokens per file (workspace prefix is cached, but small wins matter)
- **Verification:** Manual eval — send 5 prompts per subagent, confirm responses match the persona and stay in scope.

### Task 9.7 — Wire MCP tools into subagent prompts and dispatch
- [x] Status: done — equivalent of IMPLEMENTATION_PLAN.md Phase 10.1, shipped in `af080ee`
- **Why third:** Closes the loop on Phase 9. Without this, 4 deployed MCP servers do nothing.
- **Files touched:** `src/orchestrator/subagents/*/agent.ts`, `src/orchestrator/llm/client.ts` (tool-use config)
- **Acceptance criteria:**
  - Each subagent's system prompt includes the relevant subset of `getAllMcpToolDefinitions()` (finance gets 3, briefing gets ~6 across domains, life gets travel + health)
  - Tool calls dispatched via `_callMcpTool` to the right MCP server
  - Tool results injected back into the conversation, model produces final answer
  - Action log entries tagged with `mcp_server` and `tool_name`
  - Latency: tool-call round trip <500ms p50 (cold start budget noted in Task 9.8 below)
- **Verification:** Telegram: "how much did I spend on groceries this month" — logs show `mcp-financial` invocation, not direct `src/financial/` import. Same check for news, health, travel.

### Task 9.8 — Decide MCP cold-start posture
- [ ] Status: not started
- **Files touched:** `terraform/modules/cloud-run-mcp/`
- **Acceptance criteria:**
  - Measure cold-start latency on each of the 4 MCP servers via load test (simulate morning brief at 06:00 ET)
  - If `mcp-financial` cold start >2s, set `min-instances=1` for that one server only (~$5/month)
  - Other 3 stay at `min-instances=0`
  - **HOLD before raising min-instances** — print cost delta and wait for confirmation
- **Verification:** Cost dashboard shows the delta. Morning brief latency p95 stays under target.

### Task 9.9 — Remove `recentContext` from /handoff response
- [ ] Status: not started
- **Why:** Reviewer flagged duplication with `turnsContext`. Easier to remove now than after iOS clients depend on it.
- **Files touched:** `src/api/routes/handoff.ts`, `src/orchestrator/sessions/types.ts`
- **Acceptance criteria:**
  - Grep `devices/pi/`, iOS Shortcut JSON, Alexa adapter for any reference to `recentContext` — if zero, safe to remove
  - Remove field from response type, route, and any tests
  - If iOS Shortcut already references it: leave as deprecated for one release, log a warning, remove next phase
- **Verification:** /handoff returns single canonical context field. No test failures.

### Task 9.10 — Verify session schema migration didn't strand prior turns
- [ ] Status: not started
- **Why:** `users/${uid}/sessions/current` is a new document. Earlier orchestrator turns lived in memory layer / action_log. Confirm "where did I leave off" works for conversations that pre-date 9.4.
- **Files touched:** read-only — `src/orchestrator/sessions/loader.ts`, `src/memory/retrieval.ts`
- **Acceptance criteria:**
  - Confirm `loadSession` falls back to memory/action_log when `sessions/current` is absent, OR
  - Document explicitly that pre-9.4 history is non-resumable and accept it
  - One-sentence note in `casper-complete-reference.md` Section 9.3 stating the chosen behavior
- **Verification:** Run "where did I leave off" against a user with no `sessions/current` doc but pre-existing memory entries. Either coherent answer or graceful "I don't have that context yet" — not a 500.

### Task 9.11 — PR review and merge to master
- [x] Status: done — Phase 9 work merged in `2941e1a` (Merge branch 'feature/phase-8-9')
- **Files touched:** branch `feature/phase-8-9` on `docs/claude-code-setup` worktree
- **Acceptance criteria:**
  - Open PR with summary of all Phase 9 deliverables
  - Self-review pass: no stray `console.log`, no commented-out code, no `any` types
  - Tests green, typecheck green, lint green
  - **HOLD before merging** — human review required

**STOP after Phase 9 carry-over.** When 9.5, 9.8, 9.9, 9.10 are clear, print `PHASE 9 CARRY-OVER COMPLETE — ready for Phase 11.`

---

## Phase 11 — Outbound productivity, research, personality

**Goal:** First feature work since Phase 7. Closes the three real gaps the Jarvis-comparison surfaced: writing email/calendar, on-demand research, and personality consistency across surfaces.

**Reference reading:** `casper-complete-reference.md` (repo root) Sections 4 (locked design decisions) and 11.2 (rendering adapters) before starting.

### Task 11.1 — Productivity capabilities in LifeAgent (email + calendar writes)
- [ ] Status: not started
- **Prereqs:** IMPLEMENTATION_PLAN.md Phase 10 complete (the agentic tool loop) and Phase 9 carry-over cleared
- **Why LifeAgent and not a new subagent:** scheduling is already in scope for Life; email is scheduling-adjacent; spinning up a fourth subagent for two capabilities is overkill until usage proves otherwise.
- **Files touched:** `mcp-servers/productivity/` (new), `src/orchestrator/subagents/life/workspace/SYSTEM.md`, `src/orchestrator/mcp-registry.ts`
- **Acceptance criteria:**
  - New MCP server `mcp-productivity` exposes: `draftEmailReply`, `sendEmail` (autonomy-gated), `scheduleEvent`, `updateEvent`, `cancelEvent`
  - Reuses existing Gmail + Calendar OAuth tokens from Phase 2.4 — no new auth flows
  - Every write action goes through `executeIfAllowed` from the autonomy framework
  - Default policy for all 5 actions: `supervised`. Never `auto`.
  - Telegram inline buttons for confirm/reject on every drafted action
  - Action log entries include the proposed payload (subject + first 200 chars for email; event title + time + attendees for calendar)
- **Verification:** "Reply to mom's email saying I'll be there for dinner Saturday" — drafts the reply, surfaces in Telegram, sends only on confirm. "Schedule a 30-min sync with Alex tomorrow afternoon" — proposes 3 time options, creates on confirm.
- **Reference:** Section 6 (autonomy) + Section 8 (interface adapters)

### Task 11.2 — On-demand research tool
- [ ] Status: not started
- **Prereqs:** 11.1 (validates the new-MCP-server pattern again)
- **Decision deferred:** new `mcp-knowledge` server vs. extending `mcp-news` — pick after seeing 11.1 settle. Default: extend `mcp-news` to add `researchTopic(query)`.
- **Files touched:** `mcp-servers/news/` (extend), `src/orchestrator/subagents/briefing/workspace/SYSTEM.md`
- **Acceptance criteria:**
  - `researchTopic` does web search + summarization through orchestrator copyright rules (paraphrase only, source links, no quotes >10 words)
  - Results capped at 5 sources per query
  - Article bodies fetched only at summarization time, never persisted (matches existing news copyright discipline)
  - Caching: same query within 1 hour returns cached result
  - Available to all three subagents, not just Briefing — sometimes finance asks "what is X" mid-conversation
- **Verification:** "Research the new EU AI Act provisions taking effect this year" — returns paraphrased multi-source summary with citations.
- **Reference:** Section 10.4 (copyright discipline)

### Task 11.3 — Cross-surface personality eval + SOUL.md tuning
- [ ] Status: not started
- **Prereqs:** 11.1, 11.2
- **Why now:** Phase 9.4 made handoff real. Now you can actually test whether a conversation feels like one entity across Telegram → iOS → Alexa → Pi.
- **Files touched:** `src/orchestrator/workspace/SOUL.md`, eval files in `tests/orchestrator/persona/`
- **Acceptance criteria:**
  - 20-prompt eval set covering: morning brief, finance query, ad-hoc question, scheduling, news request, casual chat
  - Each prompt run on all 4 surfaces (Telegram, iOS, Alexa simulator, Pi)
  - Subjective scoring rubric: voice consistency, tone match to surface (formal vs. casual), persona adherence
  - Tune SOUL.md based on findings — single-pass, no per-surface forking
  - Document final SOUL.md decisions in `casper-complete-reference.md` Appendix
- **Verification:** Read 5 transcripts from each surface — feels like the same Casper.

**STOP after Phase 11.** Print `PHASE 11 COMPLETE — outbound productivity live, research tool live, personality consistent across all surfaces.`

---

## Out of scope for Phase 11 (called out so they don't creep in)

- Contact CRUD — handled fine in any UI, low value
- Calculator agent — LLMs do math inline
- Personal expense tracking beyond Plaid — Plaid already does this
- New Cloud Run surfaces beyond `mcp-productivity`
- Multi-user / family support — still single-user per Section 16

---

## Change log

- 2026-04-25 — initial version (as `phase-10-prep.md` at repo root) capturing Phase 9 close-out (9.5–9.11) and a feature-work Phase 10 sketch (10.1–10.3)
- 2026-04-26 — renamed to `plans/phase-11-prep.md` to resolve Phase 10 numbering collision with the infrastructure work merged in `af080ee`. Internal task numbers 10.x → 11.x. Phase 9 close-out section retained as "Phase 9 carry-over" with status updated per session investigation.
