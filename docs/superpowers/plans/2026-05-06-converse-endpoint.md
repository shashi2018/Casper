# /converse Endpoint Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `/converse` endpoint that wraps the conversation skill, strips the `<END_CONVERSATION>` token server-side, and returns a structured `{response, continue, conversation_id}` so iPhone Shortcuts can do linear actions instead of string-contains parsing.

**Architecture:** Server is the source of truth for conversation state. Server decides when the conversation ends (model emits `<END_CONVERSATION>` internally; server strips and signals via `continue=false`, then ends the conversation in the store). Client drives a linear loop and only branches on a boolean. `/ask` behavior is preserved for backward compatibility — the token is left in `/ask` responses; only `/converse` strips it.

**Tech Stack:** FastAPI, Pydantic v2, in-memory `ConversationStore`, pytest black-box suite against the running service at `:8000`. Project is **not git-tracked** (verified via `git status` and missing `.git/`), so this plan has no commit steps; verification is by re-running the pytest suite.

---

## Deviations from spec, decided up front

1. **Drop `ConverseResponse`.** The spec defines a Pydantic model with a v1-only `class Config: fields = {...}` to alias `continue_` → `continue`. Pydantic v2 (per `requirements.txt`) doesn't accept that syntax. The spec's handler returns a `dict` directly (`{"continue": ...}`), which bypasses the model anyway. Returning a plain dict with `"continue"` as a string key works in any Pydantic version and is what the spec actually emits. Keeping `ConverseRequest` for input validation.

2. **Refactor `handle_ask` to delegate to `handle_conversation` for the conv-id branch.** The spec puts conv-resolve / memory-recall / dispatch logic inline in the new `/converse` handler. The cleaner shape (also hinted at in spec Task 3): `handle_conversation` owns conv resolution, raising `ConversationExpired` if missing, populating both `ctx.conversation_turns` and `ctx.memory_turns`, and calling `_run`. Both `handle_ask` (when `conversation_id` is set) and `/converse` go through it. `/ask` keeps the raw text (token included) for back-compat; `/converse` strips and sets the flag.

3. **No commit steps.** Project isn't a git repo. Verification = "pytest green + sample curl works". If the user later initialises git, that's out of scope.

---

## File map

| File | Change |
|---|---|
| `dispatcher.py` | Add `handle_conversation`. Refactor `handle_ask` to delegate the conv-id branch to it. |
| `main.py` | Add `ConverseRequest`. Add `/converse` handler. |
| `mcp_proxy.py` | Add `"converse"` to `CASPER_PATHS`. |
| `tests/test_converse.py` | NEW — 5 black-box cases + 1 boolean-shape sanity test. |
| `tests/README.md` | Add row to the coverage table. |
| `ARCHITECTURE.md` | Update conversation row + orchestrator note. |

---

## Task 1: Refactor dispatcher — extract `handle_conversation`

**Files:**
- Modify: `dispatcher.py:48-93`

- [ ] **Step 1: Add `handle_conversation` method on `Dispatcher`**

In `dispatcher.py`, add this method between `handle_ask` (ends ~line 93) and `handle_brief` (~line 96):

```python
    # -------------------- conversation --------------------

    def handle_conversation(self, query: str, ctx: SkillContext) -> DispatchResult:
        """Run a single conversation turn.

        Caller must set ``ctx.conversation_id``. Raises ConversationExpired
        if the id is unknown or has been evicted by the store's TTL.
        Populates ``ctx.conversation_turns`` and ``ctx.memory_turns``,
        then dispatches the conversation skill.

        Returns the raw response — including the ``<END_CONVERSATION>``
        token if the model emitted it. Callers decide whether to surface
        the token (``/ask`` does, for back-compat) or strip and signal it
        out of band (``/converse``).
        """
        ctx.today = ctx.today or datetime.now().strftime("%A, %B %d, %Y")
        conv = self.conversations.get(ctx.conversation_id)
        if conv is None:
            raise ConversationExpired(ctx.conversation_id)
        ctx.conversation_turns = list(conv.turns)
        ctx.memory_turns = self.memory.recall(query, user_id=ctx.user_id, k=3)
        skill = self.registry.get("conversation")
        assert skill is not None, "conversation skill missing from registry"
        return self._run(skill, query, ctx, latency_router_ms=0)
```

- [ ] **Step 2: Refactor `handle_ask` to delegate the conv-id branch**

Replace the conversation-override block in `handle_ask` (lines ~52-64). Old:

```python
        ctx.today = ctx.today or datetime.now().strftime("%A, %B %d, %Y")

        # Conversation override: if conversation_id is set, the conversation
        # MUST exist (raise ConversationExpired so main.py can 404).
        if ctx.conversation_id:
            conv = self.conversations.get(ctx.conversation_id)
            if conv is None:
                raise ConversationExpired(ctx.conversation_id)
            ctx.conversation_turns = list(conv.turns)
            ctx.memory_turns = self.memory.recall(query, user_id=ctx.user_id, k=3)
            skill = self.registry.get("conversation")
            assert skill is not None, "conversation skill missing from registry"
            return self._run(
                skill, query, ctx,
                latency_router_ms=0,
            )
```

New:

```python
        ctx.today = ctx.today or datetime.now().strftime("%A, %B %d, %Y")

        # Conversation override: same internal path that /converse uses.
        # handle_conversation raises ConversationExpired if the id is
        # unknown — main.py turns that into a 404 for /ask callers.
        if ctx.conversation_id:
            return self.handle_conversation(query, ctx)
```

The rest of `handle_ask` (router classify + skill dispatch + memory.remember) stays unchanged.

- [ ] **Step 3: Run the existing conversation test to confirm /ask conv path is unchanged**

(Service must be running on :8000; restart it after the edit.)

```powershell
.\.venv\Scripts\Activate.ps1
pytest tests/test_conversation.py -v
```

Expected: both `test_conversation_pronoun_resolution` and `test_unknown_conversation_id_returns_404` PASS. If anything fails, the refactor regressed `/ask`. Stop and fix before moving on.

---

## Task 2: Add `/converse` endpoint to main.py

**Files:**
- Modify: `main.py:77-91` (request models), `main.py:93+` (insert new handler near `/ask`)

- [ ] **Step 1: Add `ConverseRequest` model**

In `main.py`, after `ConversationEndRequest` (line ~91), add:

```python
class ConverseRequest(BaseModel):
    text: str
    conversation_id: str
    user_id: str = "default"
```

(No `ConverseResponse` model — the handler returns a dict directly so
`"continue"` as a key is valid without Pydantic alias gymnastics.)

- [ ] **Step 2: Add the `/converse` handler**

Insert immediately after the `/ask` handler block (after line ~139, before `/conversation/start`):

```python
END_CONVERSATION_TOKEN = "<END_CONVERSATION>"


@app.post("/converse")
def converse(req: ConverseRequest):
    """Voice-mode conversation turn with structured continue flag.

    Returns {response, continue, conversation_id}. ``response`` has the
    end-token stripped. ``continue`` is False when the model signalled
    end-of-conversation OR the conversation_id has expired — in either
    case the client should stop looping.

    Always voice-mode (no flag needed). Does not log conversation
    transcripts.
    """
    log.info(
        "converse received: user_id=%s text_len=%d conversation_id=%s",
        req.user_id, len(req.text), req.conversation_id[:8],
    )
    started = time.monotonic()

    from skills import SkillContext  # local import to avoid cycles
    ctx = SkillContext(
        user_id=req.user_id,
        voice_mode=True,
        conversation_id=req.conversation_id,
    )

    try:
        result = dispatcher.handle_conversation(req.text, ctx)
    except ConversationExpired:
        log.info(
            "converse: expired conversation_id=%s",
            req.conversation_id[:8],
        )
        return {
            "response": "Your conversation expired. Start a new one.",
            "continue": False,
            "conversation_id": req.conversation_id,
        }
    except Exception:
        duration_ms = int((time.monotonic() - started) * 1000)
        log.error(
            "converse failed: user_id=%s duration_ms=%d\n%s",
            req.user_id, duration_ms, traceback.format_exc(),
        )
        raise

    raw = result.text
    if END_CONVERSATION_TOKEN in raw:
        clean_response = raw.replace(END_CONVERSATION_TOKEN, "").strip()
        should_continue = False
        # End the conversation server-side so the client doesn't have to
        # remember to call /conversation/end.
        conversations.end(req.conversation_id)
        log.info(
            "converse: ending conversation %s on token",
            req.conversation_id[:8],
        )
    else:
        clean_response = raw
        should_continue = True

    total_ms = int((time.monotonic() - started) * 1000)
    log.info(
        "converse completed: event=converse user_id=%s conv_id=%s "
        "intent=%s latency_router_ms=%d latency_skill_ms=%d total_ms=%d "
        "response_len=%d continue=%s",
        req.user_id, req.conversation_id[:8],
        result.intent, result.latency_router_ms, result.latency_skill_ms,
        total_ms, len(clean_response), should_continue,
    )
    return {
        "response": clean_response,
        "continue": should_continue,
        "conversation_id": req.conversation_id,
    }
```

- [ ] **Step 3: Restart the Casper service and smoke-test the endpoint manually**

```powershell
nssm restart Casper
Start-Sleep -Seconds 3
# Confirm the new endpoint exists and rejects an unknown CID gracefully:
curl -s -X POST http://127.0.0.1:8000/converse `
  -H "Content-Type: application/json" `
  -d '{"text":"hello","conversation_id":"nope-not-real"}'
```

Expected output (single-line JSON, formatted here for readability):

```json
{"response": "Your conversation expired. Start a new one.",
 "continue": false,
 "conversation_id": "nope-not-real"}
```

If you get 404 or a Pydantic validation error, stop and fix.

---

## Task 3: Expose `/converse` through the proxy

**Files:**
- Modify: `mcp_proxy.py:45`

- [ ] **Step 1: Add `"converse"` to `CASPER_PATHS`**

In `mcp_proxy.py`, change line 45 from:

```python
CASPER_PATHS = {"ask", "speak", "health", "conversation"}
```

to:

```python
CASPER_PATHS = {"ask", "speak", "health", "conversation", "converse"}
```

(`CASPER_PATHS` is matched against the **top-level** segment of the path — `path.split("/", 1)[0]` — so `"converse"` covers `/converse` exactly. `/conversation/...` already covers `/conversation/start` and `/conversation/end`.)

- [ ] **Step 2: Restart the proxy and confirm the route is wired**

```powershell
nssm restart CasperProxy
Start-Sleep -Seconds 2
# Hit /converse via the proxy with a bogus token (expect 401, NOT 404).
# 401 = "the route exists, your bearer is wrong" — that's success here.
# 404 = "no route matches" — that's a routing bug.
curl -s -o $null -w "%{http_code}`n" -X POST http://127.0.0.1:8001/converse `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer wrong-token" `
  -d '{"text":"hi","conversation_id":"x"}'
```

Expected: `401`. Anything else = stop and investigate.

Then with the real bearer (read from `.env`):

```powershell
$bearer = (Get-Content .env | Where-Object { $_ -match "^MCP_PROXY_TOKEN=" }) -replace "^MCP_PROXY_TOKEN=", ""
curl -s -o $null -w "%{http_code}`n" -X POST http://127.0.0.1:8001/converse `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer $bearer" `
  -d '{"text":"hi","conversation_id":"unknown-cid"}'
```

Expected: `200` (with `continue=false` body, since the CID is unknown — proxy passes through, Casper returns the graceful expiry response).

---

## Task 4: Add `tests/test_converse.py`

**Files:**
- Create: `tests/test_converse.py`
- Modify: `tests/README.md` (add a row to the coverage table)

- [ ] **Step 1: Write `tests/test_converse.py`**

Create a new file `tests/test_converse.py` with this exact content:

```python
"""Smoke tests for /converse — server-side conversation with structured
continue flag.

These mirror the iOS Shortcut's flow: start a conversation, /converse
each turn, branch on the boolean ``continue`` field. Server is the
source of truth for conversation state — client never parses
<END_CONVERSATION> from the text.
"""
import json
import re
import uuid

MARKDOWN_MARKERS = ("```", "##", "* ", "- ", "**", "__")


def _start(client):
    r = client.post("/conversation/start")
    assert r.status_code == 200, r.text
    return r.json()["conversation_id"]


def test_converse_happy_path(client):
    """One turn: post a simple text, expect response + continue=true +
    same conversation_id echoed."""
    cid = _start(client)
    try:
        r = client.post(
            "/converse",
            json={"text": "Say hello.", "conversation_id": cid},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert isinstance(body.get("response"), str) and body["response"]
        # Boolean must be a real bool, not "true" or 1 — iOS Shortcuts
        # is forgiving on either, but the contract is bool.
        assert body.get("continue") is True, (
            f"continue should be the boolean True, got {body.get('continue')!r}"
        )
        assert body.get("conversation_id") == cid
        # Token must never reach the client.
        assert "<END_CONVERSATION>" not in body["response"]
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})


def test_converse_pronoun_resolution(client):
    """Math chain — same shape as test_conversation but via /converse.
    Turn 1: 'What is 5 plus nothing?' → 5. Turn 2: 'And times four?' → 20.
    The follow-up only resolves to 20 if the rolling buffer was forwarded.
    """
    cid = _start(client)
    try:
        r1 = client.post(
            "/converse",
            json={"text": "What is 5 plus nothing?", "conversation_id": cid},
        )
        assert r1.status_code == 200, r1.text
        b1 = r1.json()
        assert b1["continue"] is True
        t1 = b1["response"].lower()
        assert "5" in t1 or "five" in t1, b1

        r2 = client.post(
            "/converse",
            json={"text": "And times four?", "conversation_id": cid},
        )
        assert r2.status_code == 200, r2.text
        b2 = r2.json()
        text2 = b2["response"].lower()
        ok = bool(re.search(r"\b20\b", text2)) or "twenty" in text2
        assert ok, (
            f"turn 2 didn't resolve the pronoun chain — expected '20' or "
            f"'twenty' in: {text2!r}"
        )
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})


def test_converse_end_signal_sets_continue_false(client):
    """An end-phrase should cause the model to emit the token, the
    server to strip it AND set continue=false AND end the conversation
    server-side. A subsequent /converse with the same CID must come back
    as expired (continue=false again, with the expiry response)."""
    cid = _start(client)
    # Defensive — if the test fails before reaching /converse, the
    # finally block still cleans up. After a successful end, /conversation/end
    # is a no-op (returns ok:true) so no harm.
    try:
        r = client.post(
            "/converse",
            json={"text": "Thanks Casper, that's all.",
                  "conversation_id": cid},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["continue"] is False, (
            f"end-phrase should set continue=false, got {body!r}"
        )
        assert "<END_CONVERSATION>" not in body["response"]

        # Server should have ended the conversation. A follow-up turn
        # must come back as expired (continue=false, expiry message).
        r2 = client.post(
            "/converse",
            json={"text": "Are you still there?", "conversation_id": cid},
        )
        assert r2.status_code == 200, r2.text
        body2 = r2.json()
        assert body2["continue"] is False
        assert "expired" in body2["response"].lower(), body2
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})


def test_converse_expired_cid_is_graceful(client):
    """An unknown conversation_id must NOT 404. /converse promises the
    client a clean linear flow — the only branching is on continue.
    Expired CID = continue=false + expiry response, no error to handle.
    """
    bogus = uuid.uuid4().hex[:12]
    r = client.post(
        "/converse",
        json={"text": "hello", "conversation_id": bogus},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["continue"] is False
    assert "expired" in body["response"].lower(), body
    assert body["conversation_id"] == bogus


def test_converse_voice_mode_discipline(client):
    """/converse is always voice-mode. Response must be brief and
    markdown-free (same shape as test_voice_mode for /ask)."""
    cid = _start(client)
    try:
        r = client.post(
            "/converse",
            json={"text": "What can you help me with today?",
                  "conversation_id": cid},
        )
        assert r.status_code == 200, r.text
        text = r.json()["response"]
        words = len(text.split())
        assert words <= 90, (
            f"/converse produced {words} words (over 90-word ceiling): {text!r}"
        )
        found = [m for m in MARKDOWN_MARKERS if m in text]
        assert not found, (
            f"/converse response contains markdown markers {found}: {text!r}"
        )
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})


def test_converse_continue_round_trips_as_bool(client):
    """The ``continue`` field must survive a JSON round-trip as a Python
    bool (which iOS Shortcuts deserializes as a number — true→1, false→0).
    If the server ever switches to returning a string ('true'/'false'),
    this test catches it before the iOS Shortcut breaks silently."""
    cid = _start(client)
    try:
        r = client.post(
            "/converse",
            json={"text": "Hi.", "conversation_id": cid},
        )
        assert r.status_code == 200, r.text
        # Re-parse the raw bytes to make sure the type that came over
        # the wire is bool, not a stringified bool.
        body = json.loads(r.content)
        assert isinstance(body["continue"], bool), (
            f"continue should be JSON bool, got {type(body['continue']).__name__}: "
            f"{body['continue']!r}"
        )
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})
```

- [ ] **Step 2: Run the new test file**

```powershell
.\.venv\Scripts\Activate.ps1
pytest tests/test_converse.py -v
```

Expected: all 6 tests PASS. The end-signal test (`test_converse_end_signal_sets_continue_false`) is the most likely to be flaky because it depends on the model reliably emitting `<END_CONVERSATION>` for "thanks Casper, that's all". The conversation prompt explicitly lists that phrase, so it should be reliable; if it flakes, document it but don't relax the assertion (the iOS Shortcut depends on this behavior).

- [ ] **Step 3: Run the full pytest suite to confirm no regressions**

```powershell
pytest tests/ -v
```

Expected: everything green that was green before. The only new file should add 6 PASSes; everything else (test_health, test_general, test_email/calendar if MCP is up, test_voice_mode, test_conversation, test_brief, test_hard_rules) should be unchanged.

- [ ] **Step 4: Update tests/README.md coverage table**

In `tests/README.md`, find the "What each test covers" table (around line 33). Add this row immediately after the `test_conversation.py` row:

```markdown
| `test_converse.py` | — | `/converse` happy path, pronoun chain, end-signal, expired CID, voice discipline, continue-bool round-trip |
```

(`Smoke #` is `—` because /converse is a new endpoint added after the original 1-11 smoke list was written.)

---

## Task 5: Update ARCHITECTURE.md

**Files:**
- Modify: `ARCHITECTURE.md` — skill table row for `Conversation` (~line 75) and orchestrator section (~lines 50-57)

- [ ] **Step 1: Update the skill table row for Conversation**

Find the Conversation row (around line 75):

```markdown
| **Conversation** | shipped | `skills/conversation.py` + `conversation.py` store; rolling buffer (10 turns, 5min TTL); summary-on-end |
```

Replace with:

```markdown
| **Conversation** | shipped | `skills/conversation.py` + `conversation.py` store; rolling buffer (10 turns, 5min TTL); summary-on-end. Voice clients should use `/converse` (structured `continue` flag) rather than parsing `<END_CONVERSATION>` from `/ask` text. |
```

- [ ] **Step 2: Add a `/converse` note to the orchestrator section**

In the **Orchestrator — the routing brain** section, after the existing "Today" bullet list (around line 56), add a new bullet at the end of the **Today** list:

```markdown
- **Conversation flow.** Voice clients call `/converse` for each turn. The server tracks conversation state and decides when to end (the model emits `<END_CONVERSATION>` internally; the server strips it and signals via `continue=false`, then ends the conversation in the store). Returns structured `{response, continue, conversation_id}`. Client logic stays linear — only one branch, on the boolean. `/ask` still accepts a `conversation_id` for back-compat and returns the raw text including any token; new voice clients should prefer `/converse`.
```

- [ ] **Step 3: Update the repo structure block to mention `/converse`**

Around line 225, in the repository structure tree:

```
├── main.py                  # FastAPI app, /ask /brief /speak /conversation endpoints
```

becomes:

```
├── main.py                  # FastAPI app, /ask /brief /speak /converse /conversation endpoints
```

---

## Task 6: Final verification + sample call

- [ ] **Step 1: Run full pytest suite one more time, end-to-end**

```powershell
.\.venv\Scripts\Activate.ps1
pytest tests/ -v
```

Expected: all green (modulo MCP-skipped tests if MCP isn't running).

- [ ] **Step 2: Capture a sanitized sample /converse call**

```powershell
$cid = (Invoke-RestMethod -Method Post http://127.0.0.1:8000/conversation/start).conversation_id
Write-Host "CID: $cid"
$body = @{ text = "What's a good lunch idea?"; conversation_id = $cid } | ConvertTo-Json
Invoke-RestMethod -Method Post http://127.0.0.1:8000/converse `
  -ContentType "application/json" -Body $body | ConvertTo-Json
Invoke-RestMethod -Method Post http://127.0.0.1:8000/conversation/end `
  -ContentType "application/json" `
  -Body (@{ conversation_id = $cid } | ConvertTo-Json) | Out-Null
```

Expected output shape:

```json
{
  "response": "<some short reply>",
  "continue": true,
  "conversation_id": "<the cid>"
}
```

Save the actual output (sanitized — short cid prefix only) for the deliverable report.

- [ ] **Step 3: Confirm boolean shape on the wire**

The pytest case `test_converse_continue_round_trips_as_bool` already covers this, but for the final report, manually confirm with a one-liner:

```powershell
python -c "import json,httpx; r=httpx.post('http://127.0.0.1:8000/conversation/start'); cid=r.json()['conversation_id']; r=httpx.post('http://127.0.0.1:8000/converse', json={'text':'hi','conversation_id':cid}); b=json.loads(r.content); print('continue:', repr(b['continue']), 'type:', type(b['continue']).__name__)"
```

Expected: `continue: True type: bool`

That confirms the JSON serializer emits a true JSON bool (not `"true"`, not `1`), which iOS Shortcuts will deserialize cleanly.

---

## Task 7: Deliver iPhone Shortcut walkthrough (separate message)

This is documentation, not code. After Tasks 1-6 land green, deliver to the user a verbatim, action-by-action walkthrough for building "Talk to Casper Conversation" using `/converse`. Per the spec, the structure is:

- 1 outer `Get Contents of URL` to `/conversation/start`
- 1 `Set Variable` for the CID
- 1 `Repeat 12` (safety cap)
  - `Dictate Text` (Stop Listening: After Pause)
  - `If` Dictated Text has any value
    - `Get Contents of URL` POST `/converse` (with `text` + `conversation_id`)
    - `Get Dictionary Value` (response) → Set Variable ResponseText
    - `Get Dictionary Value` (continue) → Set Variable ShouldContinue
    - `Get Contents of URL` POST `/speak` (body: `text` = ResponseText)
    - `Play Sound` (input: previous URL contents)
    - `If` ShouldContinue is 0 → Exit Shortcut
  - `Otherwise` (silence)
    - `Get Contents of URL` POST `/conversation/end`
    - `Speak Text`: "Goodbye"
    - Exit Shortcut
- After Repeat: `Get Contents of URL` POST `/conversation/end` + `Speak Text`: "Conversation timed out"

Insert the current `MCP_PROXY_TOKEN` (read from `.env` at delivery time, not embedded in the plan) into the `Authorization: Bearer <token>` header line for each `Get Contents of URL` action.

Note for the user: **iOS Shortcuts deserializes JSON booleans to numbers** (true→1, false→0). The condition picker on a numeric variable shows "is", "is not", etc. — no type-cast workaround. If the variable shows up as a string instead, "is" with value "true" works the same way. The point is: **no `contains` check is needed**, which is the whole reason for this refactor.

---

## Self-review

**Spec coverage:**
- ✅ Task 1 (new endpoint) — covered by plan Task 2
- ✅ Task 2 (proxy CASPER_PATHS) — covered by plan Task 3
- ✅ Task 3 (handle_conversation refactor) — covered by plan Task 1
- ✅ Task 4 (5 pytest cases) — covered by plan Task 4 (with a 6th boolean-shape test added)
- ✅ Task 5 (Shortcut walkthrough) — covered by plan Task 7 (delivered as message, not code)
- ✅ Task 6 (ARCHITECTURE.md) — covered by plan Task 5
- ✅ Hard rules (voice-mode, transcript privacy, ≤60 words) — voice-mode discipline covered by test_converse_voice_mode_discipline; transcript privacy preserved (logs use `text_len` not text); /converse is voice-mode by default

**Placeholder scan:** No "TBD", no "implement later", every code step has the actual code.

**Type/name consistency:** `handle_conversation` is the same name in dispatcher.py (Task 1), in main.py call (Task 2), in ARCHITECTURE.md (Task 5). `END_CONVERSATION_TOKEN` defined once in main.py. `ConverseRequest` defined once. `CASPER_PATHS` set membership matches existing pattern.

**Risk notes:**
- `test_converse_end_signal_sets_continue_false` depends on model behavior (must emit token for "thanks Casper, that's all"). The CONVERSATION_INSTRUCTIONS prompt lists exactly that phrase, so reliability should be high — but if it flakes in CI, the right fix is to investigate the prompt, not to relax the test.
- Restart order matters: edit `dispatcher.py` and `main.py` → restart `Casper` service. Edit `mcp_proxy.py` → restart `CasperProxy` service. Don't try to test through the proxy without restarting the proxy first.
