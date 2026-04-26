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
- [!] Status: blocked — re-scoped 2026-04-26 after finding the original spec was based on an abandoned architecture. Provisioning intentionally deferred to a follow-up branch with human-in-the-loop for `terraform apply`.

**Re-scoping note (2026-04-26).** This task originally specified `DEVICE_SHARED_SECRET` for an HMAC-TOTP pairing scheme. The actual shipped Pi-pairing flow (per `src/api/routes/device.ts` and `src/bot/voice/websocket.ts`) is a different design: Firestore-stored 6-digit pairing code, exchanged for an HS256 JWT. The shipped flow uses two secrets, not one, and **neither is provisioned**:

| Code path | Env var read | Expected Secret Manager id | Currently in `casper-2369` Secret Manager? | Currently bound on Cloud Run `casper-bot`? |
|---|---|---|---|---|
| `/api/device/generate-code` (X-Casper-Secret gate) | `CASPER_SHORTCUT_SECRET` | `casper-shortcut-secret` | **No** | **No** |
| `/api/device/pair` (HS256 JWT signing) | `CASPER_DEVICE_JWT_SECRET` | `casper-device-jwt-secret` | **No** | **No** |
| `/voice` WebSocket (`verifyDeviceToken`) | `CASPER_DEVICE_JWT_SECRET` | `casper-device-jwt-secret` | **No** | **No** |

**Empirical state (verified 2026-04-26 against project `casper-2369` via `gcloud secrets list` and `gcloud run services describe casper-bot --region=us-central1`):**
- `gcloud secrets list` returns 15 entries; the only JWT-related one is `casper-jwt-secret` (a separate, general-purpose secret used as `JWT_SECRET` env-var on Cloud Run). It is **not** the device JWT signing key — sharing it would muddy the security boundary.
- Cloud Run env shows `JWT_SECRET → casper-jwt-secret` and nothing else matching `device|shortcut|shared`.
- Result: **Pi pairing is shipped-but-broken in production today.** `loadSecret('CASPER_DEVICE_JWT_SECRET')` falls through to Secret Manager, which 5xxs because the secret does not exist. `verifyDeviceToken` on the `/voice` WS rejects every Pi connection. The Phase 8.3 acceptance criterion ("flash SD card, boot Pi, say wake word, get response") is not currently achievable against the deployed service.

**Updated acceptance criteria (replaces the HMAC-TOTP version above):**
- `casper-shortcut-secret` provisioned in Secret Manager (32 random hex bytes, generated via `openssl rand -hex 32`).
- `casper-device-jwt-secret` provisioned in Secret Manager (same generation).
- Both secrets bound as Cloud Run env vars on `casper-bot` (and any future MCP servers that need them — currently none): `CASPER_SHORTCUT_SECRET → casper-shortcut-secret`, `CASPER_DEVICE_JWT_SECRET → casper-device-jwt-secret`.
- Both managed in Terraform under `terraform/secrets.tf` matching the existing `casper-<purpose>` convention. Use `terraform import` for the gcloud-created resources before the next `terraform apply`, or apply will conflict.
- `casper-bot` service redeployed (`gcloud run deploy casper-bot ...`) so the new env-var bindings take effect.

**Verification (post-provision):**
- `curl -X POST .../api/device/generate-code -H "X-Casper-Secret: <shortcut-secret>" -d '{"userId":"<uid>"}'` returns `{code, expiresAt}`.
- `curl -X POST .../api/device/pair -d '{"deviceId":"<id>","code":"<code>"}'` returns `{token, endpoint}`.
- WebSocket connection to `/voice?auth_token=<token>` succeeds (HTTP 101) instead of HTTP 401.

**Why this branch defers provisioning:**
Creating production secrets and triggering a Terraform apply both fall under the `chore/phase-10-reconcile` ASK BEFORE rules ("rotating or overwriting any existing secret", "terraform apply"). Path 2 was chosen on this branch — document the gap, defer the provisioning work to a follow-up branch where the operator can supervise the apply. **Owner: Shashi.**

**Owner action when picking this up:** see the "Operator next steps" section at the bottom of `plans/phase-10-verification-2026-04-26.md` style — for this task, the steps are roughly:
1. `gcloud secrets create casper-shortcut-secret --replication-policy=automatic --project=casper-2369`
2. `openssl rand -hex 32 | gcloud secrets versions add casper-shortcut-secret --data-file=- --project=casper-2369`
3. Same two commands for `casper-device-jwt-secret`.
4. Add `resource "google_secret_manager_secret" ...` blocks to `terraform/secrets.tf`; `terraform import` each one against the gcloud-created resource.
5. Add env-var bindings to `terraform/cloudrun.tf` (alongside existing `bot_token_secret_name`, etc.).
6. `terraform plan`, sanity-check the diff is *only* the two new env-var bindings (no secret recreation), then `terraform apply`.
7. `gcloud run deploy casper-bot --source . --region=us-central1 --project=casper-2369` to pick up the new bindings.
8. Run the three verification curls above. Tick this box.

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
