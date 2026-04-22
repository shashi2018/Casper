# CLAUDE.md — Casper project

This file tells Claude Code how to work on the Casper codebase. It is loaded into every Claude Code session automatically.

**Don't edit this file during a task.** If something in here is wrong, flag it and let the human fix it between sessions. CLAUDE.md changes deserve deliberate commits.

---

## What Casper is (30-second orientation)

Casper is a single-user personal AI assistant. One operator: Shashi. Runs on Google Cloud Platform (project `casper-ai-assistant`). Node.js + TypeScript backend, Next.js 14 frontend.

Currently accessible via:
- **Telegram bot** (primary, production-ready)
- **Voice interface** (WebSocket + ambient orb UI — shell complete, not wired to real STT/TTS yet)

Phases 1–5 are complete (infrastructure, data layer, Plaid financial integration, Vertex AI ML pipeline, health/travel/news/recommendations). Voice interface shell was added April 2026.

**Currently working through Phase 6:** orchestrator (LLM-backed brain), closed voice loop, and autonomy framework. See `plans/casper-phase-6-roadmap.md`.

---

## Quick reference — where things live

| If you need... | Read... |
|---|---|
| What the project is, full architecture | `plans/casper-complete-reference.md` |
| Phase 6+ design detail | `plans/casper-phase-6-roadmap.md` |
| Current task list | `IMPLEMENTATION_PLAN.md` |
| Security posture and findings | `plans/Casper_Security_Audit_Report.docx` |
| Last session context | `plans/casper-status-for-architect.md` |
| Product features list | `README.md` |

**Always:** check `plans/casper-complete-reference.md` before proposing a new feature or pattern. The scope is defined there, and "out of scope" items are called out explicitly in Section 16.

---

## How to work on a task

1. Look at `IMPLEMENTATION_PLAN.md`. Each task has an ID (e.g. `6.1.3`).
2. When asked to work on a task:
   - Read the referenced sections in the plan docs first
   - Check that prereqs are `[x]` — if not, stop and say so
   - Propose the change plan before writing any file
   - Wait for approval
   - Implement, run verification commands, report pass/fail against acceptance criteria
3. **Never mark a task `[x]` yourself.** The human verifies and checks the box.
4. If the task reveals a design gap not covered by the plan docs, flag it — don't invent an answer.
5. Stay inside the task's phase. If Phase 6.1 work surfaces a Phase 6.3 question, raise it in the response, don't solve it.

---

## Response style

- **Short. No fluff.** Don't re-explain what the human just said. Don't preface with "Great question." Don't end with "Let me know if you need anything else."
- **Casual tone is fine.** Professional but not stiff. Contractions are good.
- **Explain decisions briefly when they're non-obvious.** "Using Haiku here because this is classification, not generation" — one line, not a paragraph.
- **Paraphrase, don't re-quote.** If the human just told you what the task is, don't repeat it back before answering.
- **Ask when unsure, don't guess.** Especially about: which file to edit, which domain a capability belongs to, whether something is in scope.
- **No self-congratulation.** Don't say "I've successfully implemented..." Just say what changed and what to verify.
- **Bullet points are fine for lists. Prose is fine for reasoning.** Don't bullet-ify everything.

---

## Code style

- **No comments unless critical.** Don't summarize what the code obviously does. Comment only:
  - Non-obvious "why" (e.g. "using HS256 here because RS256 keys not yet provisioned — see issue #42")
  - Warnings / footguns ("NOTE: must call before X or Firestore throws")
  - External references (link to RFC, API doc, or security audit finding)
- **TypeScript strict.** No `any` unless explicitly justified in the comment where it's used.
- **Small functions.** If a function is over ~40 lines, look for a natural split.
- **No default exports for modules with multiple exports.** Default export is fine for single-purpose files (a single React component, a single route handler).
- **Error handling:** throw specific error types, let the Express error middleware format the response. Don't catch-and-log-and-rethrow-generically.
- **Async/await, not raw promises.** No `.then` chains in new code.
- **Tests alongside source.** Unit tests in `__tests__/` next to the module, or in `tests/unit/` mirroring the `src/` path — match existing convention in the directory.
- **No new dependencies without asking.** If you think we need a new npm package, flag it and explain why before adding to `package.json`.

---

## Workflow rules

- **Always read the file before editing it.** Even if you "know" what's in it. `view` first, then `str_replace` or edits.
- **Ask before destructive operations.** Deleting files, dropping collections, `git reset --hard`, `rm -rf`, anything irreversible — confirm first.
- **Ask before large refactors.** If you're about to touch more than 5 files for a single task, pause and describe the scope before starting.
- **Commit boundaries match task boundaries.** One task in `IMPLEMENTATION_PLAN.md` = one commit (or a small tight series). Don't mix Phase 0 security fixes with Phase 6.1 orchestrator work in a single commit.
- **Run tests after changes.** `cd tests && npm test` or the narrower `npx jest <path>` from repo root. If tests fail, fix the breakage or flag it — don't ignore.
- **Never push to main.** Work on feature branches. The human handles merges.
- **Don't touch `.env*` files, credentials, or secret paths.** Ever. Read from Secret Manager via `src/utils/secrets/` only.

---

## Casper-specific rules

### Secrets
- **NEVER hardcode secrets.** Not in source, not in tests, not in comments as examples, not in mocks.
- **All secrets via Secret Manager.** Use `loadSecret(name)` from `src/utils/secrets/`. If that helper doesn't exist yet, flag it before doing anything else.
- **Dev-mode fallback is the only exception:** `loadSecret` may read from `process.env` when `NODE_ENV === 'development'`, but never in prod code paths.
- **Never log secret values.** Log the name ("loaded TELEGRAM_BOT_TOKEN from Secret Manager"), never the content.

### Autonomy framework
- **Any code that takes action on the outside world goes through `executeIfAllowed`.** This includes: sending messages on behalf of the user, making API calls that change state, writing to external services, scheduling future actions. Read-only stuff (balance checks, news fetches) does not need it.
- **3 levels: `observe`, `supervised`, `auto`.** Default for any new capability is `supervised + urgency=brief`. Never default to `auto`.
- **Log every attempted action to `action_log`,** even rejected ones. This is the audit trail.
- See `plans/casper-phase-6-roadmap.md` Section 6.3 for details.

### Route handlers
- **Thin.** Express routes are glue — parse the request, call a service, format the response. All business logic lives in `src/<domain>/` (financial, news, health, etc.).
- **Single responsibility.** One route = one thing. If you're tempted to add `if (body.type === 'x') else if (body.type === 'y')` across five cases, that's five routes.
- **Validated at the edge.** Use the existing Zod validation in `src/users/middleware/validation.ts`. Don't reimplement.
- **Auth at the edge.** Use the auth middleware, don't re-check auth inside the handler.

### Orchestrator
- **Workspace files are source, not config.** `src/orchestrator/workspace/files/*.md` are committed to git and code-reviewed. Don't treat them as runtime data.
- **Firestore overrides replace, don't merge.** Wholesale replacement by file; no paragraph-level merging.
- **Load order is fixed:** IDENTITY → SOUL → TOOLS → AGENTS → USER → [memory]. Don't shuffle.
- **Tier LLM calls.** Haiku for classification/extraction, Sonnet default, Opus only when explicitly needed. Don't default to Opus "to be safe" — it's 5x the cost and rarely 5x the quality for Casper's tasks.

### Copyright (news + summaries)
- **Never persist article bodies.** Fetch only when summarizing; don't cache the full text.
- **Summaries are paraphrases.** Casper's own words. Never direct quotes longer than ~10 words, never without a link to the source.
- **Firestore stores:** URL, headline as published, publication timestamp, source name, Casper's summary. Nothing else from the article.

### Frontend
- **No localStorage or sessionStorage for anything sensitive.** Auth tokens via Firebase SDK's built-in handling. Application state via Zustand (in-memory).
- **Orb state is derived from pipeline events,** not user button presses. If STT is receiving audio, orb is `listening` — regardless of whether the button is currently held.
- **Use `subscribeWithSelector`** on the Zustand store. Component subscriptions should be narrow (only the state they actually use).

---

## Stack facts (things Claude might get wrong from training data)

- **Node.js 20+, TypeScript ES2020, commonjs.** Not ESM.
- **Database: Firestore.** Not Bigtable. Bigtable was used in Phase 2.2 for time-series but was migrated to Firestore in Phase 5.0 for cost reasons. Anything that reads time-series data now reads from Firestore.
- **Frontend: Next.js 14 App Router.** Not Pages Router. Files live in `web/app/`, not `web/pages/`.
- **State: Zustand with `subscribeWithSelector`.** Not Redux, not React Context for global state.
- **WebSocket: native `ws` library.** Not socket.io. Don't suggest socket.io.
- **LLM: Claude via OpenRouter, migrating to direct Anthropic API for prompt caching.** Don't suggest OpenAI, Gemini, or local models for orchestrator work.
- **Voice: Google Cloud Speech-to-Text + Text-to-Speech (Chirp 3 HD or Neural2).** Not Whisper, not ElevenLabs.
- **Auth: Firebase Admin SDK for WebSocket; Google OAuth for Gmail/Calendar.** JWT for API-to-API.
- **Financial: Plaid (production environment, not sandbox).** PCI DSS encryption via Cloud KMS.
- **Bot framework: Express 5 + `node-telegram-bot-api`.** Webhook mode, not polling.
- **Tests: Jest.** Coverage minimum 80%.
- **IaC: Terraform.** Modules under `terraform/modules/`.

### Separate package.json files
- `/package.json` — main project
- `/src/bot/package.json` — bot subproject (yes, really — it has its own deps)
- `/tests/package.json` — tests subproject

When running `npm install`, know which directory you're in. When writing new code, the dep should go in the package.json closest to the code using it.

---

## Common commands

```bash
# Build
npx tsc -p tsconfig.build.json

# Dev (bot + WebSocket server)
npm run dev

# Frontend dev
cd web && npm run dev

# Tests (full suite)
cd tests && npm test

# Tests (specific)
cd tests && npx jest tests/unit/orchestrator/

# Type check without emitting
npx tsc --noEmit

# Audit
npm audit --audit-level=high

# Terraform
cd terraform && terraform plan -var-file="production.tfvars"

# Deploy bot
gcloud run deploy casper-bot --source . --region=us-central1 \
  --project=casper-ai-assistant

# Register Telegram webhook
curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \
  -d "url=https://<cloud-run-url>/webhook"
```

---

## Things to refuse / flag

Push back (politely) if asked to:
- Hardcode a secret, API key, or credential anywhere in source
- Add a dependency without justification (especially one that duplicates an existing capability)
- Bypass the autonomy framework for "just this once"
- Commit `.env*` or `*.json` service-account keys
- Disable tests to "get unblocked"
- Push directly to `main`
- Use `any` type to paper over a real type error
- Add features not listed in `plans/casper-complete-reference.md` Section 16 (or add features explicitly called out as out-of-scope there: smart home, browser automation, image generation, multi-user)
- Reintroduce Bigtable, socket.io, or any deprecated stack element
- Reproduce copyrighted text beyond what fair-use summaries allow

If any of the above come up, stop and discuss. "I'd push back on X because Y. Want me to do X anyway, or find another approach?"

---

## When unsure

In order of preference:
1. **Check the plans docs** (`plans/casper-complete-reference.md`, roadmap, implementation plan) — the answer is usually there
2. **Check existing code** for patterns — if there's already a way to do X, match it
3. **Ask the human** — a quick clarifying question beats a wrong implementation
4. **Don't invent.** If you're about to write a new convention, pattern, or design decision that isn't in the docs, pause and ask first

Especially don't invent:
- New Firestore collections or schemas
- New service account / IAM roles
- New phase boundaries or scope expansions
- New external dependencies
- New config keys or environment variables

---

## CLAUDE.md vs workspace/*.md — don't confuse them

This file (`CLAUDE.md`) is for **Claude Code** — the developer assistant helping build Casper's code.

The files in `src/orchestrator/workspace/files/` (`IDENTITY.md`, `SOUL.md`, `TOOLS.md`, `AGENTS.md`, `USER.md`) are for **Casper's orchestrator** — the production LLM that talks to the end-user via Telegram/voice.

Different LLMs, different audiences, different concerns. Don't copy rules from one into the other. If you're editing one, check that you're in the right file.

---

## Meta

- **Last updated:** 2026-04-22
- **When this file changes:** commit with a clear message (`docs(claude): add copyright rule for news summaries`). Treat CLAUDE.md changes like any other source change — code-reviewed, purposeful.
- **If a rule here is wrong or outdated:** flag it in the session, don't quietly violate it. The human decides whether to update the file.
