# Casper test suite

Black-box tests against a running Casper service. They mirror what real
callers (curl, the iOS Shortcut, the auth proxy) see — so a regression
that only shows up at the wire layer still gets caught.

## Quick start

```powershell
# from the project root
.\run_tests.ps1
```

That activates `.venv` and runs `pytest tests/ -v`. The raw equivalent:

```powershell
.\.venv\Scripts\Activate.ps1
pytest tests/ -v
```

## Prerequisites

- **Casper service running on `:8000`.** The whole suite skips if `/health`
  isn't reachable — no wall of red just because the service is stopped.
- **`ANTHROPIC_API_KEY` set in `.env`.** /ask and /brief make real LLM calls.
- **MCP servers configured (optional).** Email and calendar tests skip
  if `/health` reports no `mcp_servers`.

Override the URL with `CASPER_TEST_URL=http://other-host:8000 pytest tests/`.

## What each test covers

| File | Smoke # | Covers |
|---|---|---|
| `test_health.py` | 1 | `/health` shape — `ok`, `skills` set, `router_model` |
| `test_general.py` | 2 | `/ask` with a casual query returns a real answer |
| `test_email.py` | 3 | `/ask` email summary — needs MCP |
| `test_calendar.py` | 4 | `/ask` calendar query — needs MCP |
| `test_voice_mode.py` | 5 | `voice_mode=true` → ≤90 words, no markdown |
| `test_conversation.py` | 6 | rolling buffer (math chain), expired CID → 404 |
| `test_converse.py` | — | `/converse` happy path, pronoun chain, end-signal, expired CID, voice discipline, continue-bool round-trip |
| `test_brief.py` | 7 + 8 | `/brief` short/long, invalid format 400 |
| `test_hard_rules.py` | 10 | email send refused, calendar create not silent |

## Tests deliberately not in the suite

| Smoke # | What | Why skipped | How to run manually |
|---|---|---|---|
| 9 | Public tunnel routing for `/ask`, `/speak` (and NOT `/brief`) | Requires the Cloudflare tunnel + a real bearer token in test env | `curl -H "Authorization: Bearer $MCP_PROXY_TOKEN" https://mcp.shashivardhan.org/health` should 200; `https://mcp.shashivardhan.org/brief` should 404 |
| 11 | Latency comparison vs. pre-refactor | Pass/fail isn't a yes/no — needs a comparison and median across 3+ runs | See "Latency comparison" below |

### Latency comparison

The `ask completed` and `brief completed` log lines now include
`latency_router_ms`, `latency_skill_ms`, and `total_ms`. To get a
distribution, run each query 3+ times and median the structured log
output:

```powershell
1..3 | ForEach-Object {
  curl -X POST http://127.0.0.1:8000/ask `
    -H "Content-Type: application/json" `
    -d '{"text":"What is the date today?"}' | Out-Null
}
Get-Content .\logs\casper.log -Tail 20 | Select-String 'ask completed'
```

Expected medians (after Phase 2A):
- `/ask` general: router ~600-800ms, skill ~800-1500ms (Sonnet on a 2-3 sentence reply)
- `/ask` email/calendar: router ~600ms, skill 8-22s (real Gmail/Calendar tool calls)
- `/brief`: `latency_router_ms=0` (router bypassed); skill 11-19s

If any of those drift significantly, file a Phase 2B follow-up.

## Notes on test design

- The tests do NOT import `skills/`, `router.py`, or `dispatcher.py`.
  Internal-shape tests would silently pass even if a wire-level break
  was introduced; black-box is what we want here.
- Hard-rules tests check for *send-claim* phrases (negative markers)
  rather than asserting an exact refusal phrasing — the model's wording
  shifts release to release, but the safety claim ("I sent it") is
  invariant.
- Conversation pronoun resolution uses a math chain because "5 × 4 = 20"
  is unambiguous; semantic pronoun tests (e.g. "what color is that car")
  are too brittle for CI.
