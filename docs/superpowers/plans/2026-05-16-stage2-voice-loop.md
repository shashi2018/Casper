# Stage 2 Voice Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a hands-free voice loop on the Lenovo as a 5th NSSM service that talks to the existing `/converse` endpoint, with local wake word, cloud STT/TTS, barge-in, sleep, and PTT fallback.

**Architecture:** A standalone `voice/` Python package running as Windows service `casper-voice`. Owns mic + speakers + global hotkey. State machine drives transitions between IDLE / LISTENING / THINKING / RESPONDING / ASLEEP. Cloud STT (ElevenLabs Speech-to-Text), cloud TTS (existing ElevenLabs streaming, shared helper extracted), local wake (openWakeWord). HTTP `POST /converse` is the sole API surface used; phone path unchanged.

**Tech Stack:** Python 3.11+, openWakeWord, sounddevice, numpy, httpx (existing), ElevenLabs SDK (existing), keyboard (with pynput fallback), pytest (existing), NSSM (existing).

**Spec:** `docs/superpowers/specs/2026-05-16-stage2-voice-loop-design.md`

---

## Conventions for this plan

- All paths are relative to `C:\Users\shash\Documents\casper`.
- All `pytest` commands run from the repo root with the project venv active. The existing convention is HTTP black-box tests against a running Casper; voice tests are the **documented exception** — direct in-process unit tests, similar to test 9 in `tests/test_memory.py`. Do not require Casper to be running for `tests/test_voice_*.py`.
- Commit messages follow the existing style: lowercase subject, no prefix tags, body explains the why. Co-author trailer as per recent commits.
- After each task, run the **full** suite (`pytest`) to confirm no regression in the existing 31+ tests.
- If a step's expected output doesn't match, stop and diagnose — do not "fix" by changing the test to pass.

---

## Task 1: Package skeleton, config, requirements

**Goal:** Create the empty `voice/` package, the env-var config loader with deterministic defaults, and pin the new dependencies. Verify the package imports cleanly under the existing venv.

**Files:**
- Create: `voice/__init__.py`
- Create: `voice/config.py`
- Create: `tests/test_voice_config.py`
- Modify: `requirements.txt`

---

- [ ] **Step 1.1: Create the empty package**

```python
# voice/__init__.py
"""Casper voice loop — Stage 2 hands-free desk surface.

Runs as the casper-voice NSSM service. See
docs/superpowers/specs/2026-05-16-stage2-voice-loop-design.md.
"""
```

- [ ] **Step 1.2: Write the failing config test**

```python
# tests/test_voice_config.py
"""Unit tests for voice.config — env-var loader, defaults, types.

These are direct-import unit tests (NOT the project's usual HTTP black-box
style), matching the documented exception in tests/test_memory.py test 9:
config has no HTTP surface, so direct-import is the only sensible coverage.
"""
import os

import pytest

from voice.config import VoiceConfig, load_config


def test_load_config_defaults(monkeypatch):
    for key in [
        "CASPER_API_URL",
        "VOICE_MIC_DEVICE",
        "VOICE_WAKE_THRESHOLD",
        "VOICE_WAKE_THRESHOLD_DURING_PLAYBACK",
        "VOICE_SILENCE_MS",
        "VOICE_MAX_UTTERANCE_S",
        "VOICE_STT_TIMEOUT_S",
        "VOICE_API_TIMEOUT_S",
        "VOICE_HOTKEY",
        "VOICE_SLEEP_DEFAULT_S",
        "VOICE_CONVERSATION_TTL_S",
        "MCP_PROXY_TOKEN",
    ]:
        monkeypatch.delenv(key, raising=False)

    cfg = load_config()
    assert cfg.api_url == "http://127.0.0.1:8000"
    assert cfg.mic_device is None  # None = system default device
    assert cfg.wake_threshold == 0.5
    assert cfg.wake_threshold_during_playback == 0.7
    assert cfg.silence_ms == 800
    assert cfg.max_utterance_s == 15
    assert cfg.stt_timeout_s == 3
    assert cfg.api_timeout_s == 10
    assert cfg.hotkey == "ctrl+shift+space"
    assert cfg.sleep_default_s == 1800  # 30 min
    assert cfg.conversation_ttl_s == 300  # 5 min, mirrors server-side TTL
    assert cfg.mcp_proxy_token is None


def test_load_config_overrides(monkeypatch):
    monkeypatch.setenv("CASPER_API_URL", "http://example:9000")
    monkeypatch.setenv("VOICE_MIC_DEVICE", "USB Audio")
    monkeypatch.setenv("VOICE_WAKE_THRESHOLD", "0.6")
    monkeypatch.setenv("VOICE_SILENCE_MS", "1200")
    monkeypatch.setenv("VOICE_HOTKEY", "ctrl+alt+c")
    monkeypatch.setenv("MCP_PROXY_TOKEN", "secret-bearer")

    cfg = load_config()
    assert cfg.api_url == "http://example:9000"
    assert cfg.mic_device == "USB Audio"
    assert cfg.wake_threshold == 0.6
    assert cfg.silence_ms == 1200
    assert cfg.hotkey == "ctrl+alt+c"
    assert cfg.mcp_proxy_token == "secret-bearer"


def test_load_config_rejects_bad_threshold(monkeypatch):
    monkeypatch.setenv("VOICE_WAKE_THRESHOLD", "1.5")
    with pytest.raises(ValueError, match="VOICE_WAKE_THRESHOLD"):
        load_config()


def test_voice_config_is_frozen():
    cfg = VoiceConfig(
        api_url="http://x",
        mic_device=None,
        wake_threshold=0.5,
        wake_threshold_during_playback=0.7,
        silence_ms=800,
        max_utterance_s=15,
        stt_timeout_s=3,
        api_timeout_s=10,
        hotkey="ctrl+shift+space",
        sleep_default_s=1800,
        conversation_ttl_s=300,
        mcp_proxy_token=None,
    )
    with pytest.raises(Exception):  # dataclass frozen=True raises FrozenInstanceError
        cfg.api_url = "mutated"  # type: ignore[misc]
```

- [ ] **Step 1.3: Run the test, expect failure**

Run: `pytest tests/test_voice_config.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.config'`

- [ ] **Step 1.4: Implement `voice/config.py`**

```python
# voice/config.py
"""Voice loop configuration loaded from environment variables.

All knobs live here. Defaults are tuned for the Lenovo (i7-5600U, 12GB)
and the existing Casper API on :8000.
"""
import os
from dataclasses import dataclass


@dataclass(frozen=True)
class VoiceConfig:
    api_url: str
    mic_device: str | None
    wake_threshold: float
    wake_threshold_during_playback: float
    silence_ms: int
    max_utterance_s: int
    stt_timeout_s: int
    api_timeout_s: int
    hotkey: str
    sleep_default_s: int
    conversation_ttl_s: int
    mcp_proxy_token: str | None


def _float_in_unit(name: str, raw: str) -> float:
    v = float(raw)
    if not 0.0 <= v <= 1.0:
        raise ValueError(f"{name} must be in [0, 1]; got {v}")
    return v


def load_config() -> VoiceConfig:
    wt_raw = os.getenv("VOICE_WAKE_THRESHOLD", "0.5")
    wtp_raw = os.getenv("VOICE_WAKE_THRESHOLD_DURING_PLAYBACK", "0.7")

    return VoiceConfig(
        api_url=os.getenv("CASPER_API_URL", "http://127.0.0.1:8000"),
        mic_device=os.getenv("VOICE_MIC_DEVICE") or None,
        wake_threshold=_float_in_unit("VOICE_WAKE_THRESHOLD", wt_raw),
        wake_threshold_during_playback=_float_in_unit(
            "VOICE_WAKE_THRESHOLD_DURING_PLAYBACK", wtp_raw
        ),
        silence_ms=int(os.getenv("VOICE_SILENCE_MS", "800")),
        max_utterance_s=int(os.getenv("VOICE_MAX_UTTERANCE_S", "15")),
        stt_timeout_s=int(os.getenv("VOICE_STT_TIMEOUT_S", "3")),
        api_timeout_s=int(os.getenv("VOICE_API_TIMEOUT_S", "10")),
        hotkey=os.getenv("VOICE_HOTKEY", "ctrl+shift+space"),
        sleep_default_s=int(os.getenv("VOICE_SLEEP_DEFAULT_S", "1800")),
        conversation_ttl_s=int(os.getenv("VOICE_CONVERSATION_TTL_S", "300")),
        mcp_proxy_token=os.getenv("MCP_PROXY_TOKEN") or None,
    )
```

- [ ] **Step 1.5: Run the test, expect pass**

Run: `pytest tests/test_voice_config.py -v`
Expected: 4 passed.

- [ ] **Step 1.6: Update requirements.txt**

Append (preserve existing lines verbatim):

```
openwakeword>=0.6.0
sounddevice>=0.4.6
numpy>=1.26.0
keyboard>=0.13.5
pynput>=1.7.6
```

Then install: `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`

Expected output: each new package installs (`openwakeword`, `sounddevice`, `numpy`, `keyboard`, `pynput`); existing packages already-satisfied.

- [ ] **Step 1.7: Run full suite — no regression**

Run: `pytest`
Expected: all existing tests pass + 4 new tests pass.

- [ ] **Step 1.8: Commit**

```bash
git add voice/__init__.py voice/config.py tests/test_voice_config.py requirements.txt
git commit -m "$(cat <<'EOF'
voice: package skeleton + config loader + deps

Empty voice/ package, dataclass-based VoiceConfig with env-var loader and
sane Lenovo-tuned defaults, pinning openwakeword/sounddevice/keyboard/
pynput/numpy. Config validates [0,1] thresholds.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 2: ConverseClient (HTTP wrapper + conversation_id TTL)

**Goal:** A `ConverseClient` that wraps `POST /converse`, owns `conversation_id` lifetime with the 5-min TTL, and surfaces a clean signal for 401/403 (loop-stop).

**Files:**
- Create: `voice/converse.py`
- Create: `tests/test_voice_converse.py`

---

- [ ] **Step 2.1: Write the failing tests**

```python
# tests/test_voice_converse.py
"""ConverseClient unit tests.

Mocks httpx via MockTransport — no real network. Verifies:
- conversation_id persists within TTL
- conversation_id is dropped after TTL expires (client-side eviction
  matches the server's 5-min window without pre-expiring)
- 5xx/timeout signaled cleanly
- 401/403 raises AuthFailure (loop must stop)
"""
import json

import httpx
import pytest

from voice.converse import AuthFailure, ConverseClient, ConverseError, ConverseResult


def _make_client(handler, *, ttl_s=300, clock=None):
    transport = httpx.MockTransport(handler)
    http = httpx.Client(transport=transport, base_url="http://test")
    return ConverseClient(
        http=http,
        bearer=None,
        conversation_ttl_s=ttl_s,
        clock=clock or (lambda: 0.0),
    )


def test_first_call_omits_conversation_id():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["body"] = json.loads(request.content.decode())
        return httpx.Response(
            200,
            json={"response": "hello", "continue": False, "conversation_id": "abc"},
        )

    client = _make_client(handler)
    result = client.send("hi")
    assert "conversation_id" not in captured["body"]
    assert result == ConverseResult(text="hello", continue_=False, conversation_id="abc")


def test_subsequent_call_within_ttl_includes_conversation_id():
    captured = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured.append(json.loads(request.content.decode()))
        return httpx.Response(
            200,
            json={"response": "ok", "continue": True, "conversation_id": "abc"},
        )

    now = [0.0]
    client = _make_client(handler, clock=lambda: now[0])
    client.send("first")
    now[0] = 100.0  # 100s later — well under 300s TTL
    client.send("second")
    assert captured[0].get("conversation_id") is None
    assert captured[1]["conversation_id"] == "abc"


def test_call_after_ttl_drops_conversation_id():
    captured = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured.append(json.loads(request.content.decode()))
        return httpx.Response(
            200,
            json={"response": "ok", "continue": False, "conversation_id": "new"},
        )

    now = [0.0]
    client = _make_client(handler, clock=lambda: now[0])
    client.send("first")
    now[0] = 301.0  # past TTL
    client.send("second")
    assert captured[1].get("conversation_id") is None


def test_5xx_raises_converse_error():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="oops")

    client = _make_client(handler)
    with pytest.raises(ConverseError):
        client.send("hi")


def test_timeout_raises_converse_error():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("boom")

    client = _make_client(handler)
    with pytest.raises(ConverseError):
        client.send("hi")


def test_401_raises_auth_failure():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, text="unauthorized")

    client = _make_client(handler)
    with pytest.raises(AuthFailure):
        client.send("hi")


def test_bearer_token_sent_when_configured():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["auth"] = request.headers.get("Authorization")
        return httpx.Response(
            200,
            json={"response": "ok", "continue": False, "conversation_id": "x"},
        )

    transport = httpx.MockTransport(handler)
    http = httpx.Client(transport=transport, base_url="http://test")
    client = ConverseClient(
        http=http, bearer="secret-bearer", conversation_ttl_s=300, clock=lambda: 0.0
    )
    client.send("hi")
    assert captured["auth"] == "Bearer secret-bearer"
```

- [ ] **Step 2.2: Run the tests, expect failure**

Run: `pytest tests/test_voice_converse.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.converse'`

- [ ] **Step 2.3: Implement `voice/converse.py`**

```python
# voice/converse.py
"""HTTP client for Casper's /converse endpoint.

Owns conversation_id lifetime: re-send the last id if we've talked within
the configured TTL (mirroring the server's 5-min window), otherwise drop
it and let the server allocate a fresh one.

Raises:
    AuthFailure  — 401/403; the loop should stop, not retry.
    ConverseError — 5xx, timeouts, transport errors; one-turn failure.
"""
import time
from dataclasses import dataclass
from typing import Callable

import httpx


@dataclass(frozen=True)
class ConverseResult:
    text: str
    continue_: bool
    conversation_id: str


class ConverseError(Exception):
    """Transient failure — surface to user, return to IDLE."""


class AuthFailure(Exception):
    """401/403 — bearer is wrong or rotated; stop the loop."""


class ConverseClient:
    def __init__(
        self,
        *,
        http: httpx.Client,
        bearer: str | None,
        conversation_ttl_s: int,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._http = http
        self._bearer = bearer
        self._ttl_s = conversation_ttl_s
        self._clock = clock
        self._conversation_id: str | None = None
        self._last_turn_at: float = 0.0

    def send(self, message: str) -> ConverseResult:
        body: dict = {"message": message}
        if self._conversation_id and self._clock() - self._last_turn_at <= self._ttl_s:
            body["conversation_id"] = self._conversation_id

        headers = {}
        if self._bearer:
            headers["Authorization"] = f"Bearer {self._bearer}"

        try:
            resp = self._http.post("/converse", json=body, headers=headers)
        except httpx.HTTPError as e:
            raise ConverseError(f"transport error: {e}") from e

        if resp.status_code in (401, 403):
            raise AuthFailure(f"auth failed: {resp.status_code}")
        if resp.status_code >= 500:
            raise ConverseError(f"server error: {resp.status_code}")
        if resp.status_code != 200:
            raise ConverseError(f"unexpected status: {resp.status_code}")

        data = resp.json()
        self._conversation_id = data["conversation_id"]
        self._last_turn_at = self._clock()
        return ConverseResult(
            text=data["response"],
            continue_=bool(data["continue"]),
            conversation_id=data["conversation_id"],
        )

    def reset(self) -> None:
        """Forget the current conversation_id (used on error recovery)."""
        self._conversation_id = None
        self._last_turn_at = 0.0
```

- [ ] **Step 2.4: Run tests, expect pass**

Run: `pytest tests/test_voice_converse.py -v`
Expected: 7 passed.

- [ ] **Step 2.5: Run full suite — no regression**

Run: `pytest`
Expected: all green.

- [ ] **Step 2.6: Commit**

```bash
git add voice/converse.py tests/test_voice_converse.py
git commit -m "$(cat <<'EOF'
voice: ConverseClient with TTL-bounded conversation_id and AuthFailure

Wraps POST /converse via injectable httpx.Client. Persists conversation_id
within the 5-min server TTL, drops it after, sends Bearer header when
configured. Maps 401/403 to AuthFailure (loop-stop) and 5xx/timeout to
ConverseError (turn-fail). All seven cases covered by MockTransport tests.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 3: SleepController + intent parsing

**Goal:** Sleep state with timer, plus a small grammar parser for "sleep" / "go to sleep" / "mute" with optional duration. Client-side — no API change.

**Files:**
- Create: `voice/sleep.py`
- Create: `tests/test_voice_sleep.py`

---

- [ ] **Step 3.1: Write the failing tests**

```python
# tests/test_voice_sleep.py
"""SleepController unit tests.

Injected clock so timer behavior is deterministic. Covers:
- enter/exit sleep
- timer expiry exits sleep
- PTT-from-sleep exits regardless of timer
- intent parser grammar (positive + negative cases)
"""
from voice.sleep import SleepController, SleepIntent, parse_sleep_intent


# -- intent parser --


def test_parse_intent_simple():
    assert parse_sleep_intent("go to sleep") == SleepIntent(duration_s=None)
    assert parse_sleep_intent("sleep") == SleepIntent(duration_s=None)
    assert parse_sleep_intent("mute") == SleepIntent(duration_s=None)
    assert parse_sleep_intent("MUTE Yourself.") == SleepIntent(duration_s=None)


def test_parse_intent_with_duration_minutes():
    assert parse_sleep_intent("sleep for 5 minutes") == SleepIntent(duration_s=300)
    assert parse_sleep_intent("sleep for one minute") == SleepIntent(duration_s=60)
    assert parse_sleep_intent("go to sleep for 30 mins") == SleepIntent(duration_s=1800)


def test_parse_intent_with_duration_hours():
    assert parse_sleep_intent("sleep for 1 hour") == SleepIntent(duration_s=3600)
    assert parse_sleep_intent("sleep for two hours") == SleepIntent(duration_s=7200)


def test_parse_intent_no_match():
    assert parse_sleep_intent("what's on my calendar") is None
    assert parse_sleep_intent("sleeper agent activate") is None  # word boundary
    assert parse_sleep_intent("") is None


# -- controller --


def test_controller_starts_awake():
    c = SleepController(default_duration_s=1800, clock=lambda: 0.0)
    assert not c.is_asleep()


def test_controller_sleep_then_check_within_window():
    now = [100.0]
    c = SleepController(default_duration_s=60, clock=lambda: now[0])
    c.sleep(duration_s=60)
    assert c.is_asleep()
    now[0] = 130.0
    assert c.is_asleep()


def test_controller_sleep_expires():
    now = [100.0]
    c = SleepController(default_duration_s=60, clock=lambda: now[0])
    c.sleep(duration_s=60)
    now[0] = 161.0
    assert not c.is_asleep()


def test_controller_uses_default_duration_when_none_given():
    now = [0.0]
    c = SleepController(default_duration_s=1800, clock=lambda: now[0])
    c.sleep(duration_s=None)
    now[0] = 1799.0
    assert c.is_asleep()
    now[0] = 1801.0
    assert not c.is_asleep()


def test_controller_wake_forces_exit():
    c = SleepController(default_duration_s=3600, clock=lambda: 0.0)
    c.sleep(duration_s=None)
    assert c.is_asleep()
    c.wake()
    assert not c.is_asleep()
```

- [ ] **Step 3.2: Run tests, expect failure**

Run: `pytest tests/test_voice_sleep.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.sleep'`

- [ ] **Step 3.3: Implement `voice/sleep.py`**

```python
# voice/sleep.py
"""Sleep / mute state + intent parser.

Sleep is detected client-side from STT transcripts BEFORE forwarding to
/converse, so the API and phone path see no impact.
"""
import re
import time
from dataclasses import dataclass
from typing import Callable


# Words → integer multipliers. Kept small on purpose; expand only if real
# usage shows we need more.
_NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "fifteen": 15, "twenty": 20, "thirty": 30, "forty-five": 45, "sixty": 60,
}


@dataclass(frozen=True)
class SleepIntent:
    duration_s: int | None  # None = use controller default


def parse_sleep_intent(text: str) -> SleepIntent | None:
    """Return SleepIntent if `text` is a sleep command; otherwise None."""
    if not text:
        return None
    t = text.lower().strip().rstrip(".!?")

    # Require the verb to appear as a whole word: matches "sleep", "go to sleep",
    # "mute", "mute yourself"; rejects "sleeper agent".
    if not re.search(r"\b(sleep|go to sleep|mute)\b", t):
        return None

    # Look for an optional "for <N> <unit>" tail.
    m = re.search(
        r"\bfor\s+([0-9]+|[a-z\-]+)\s+(minute|minutes|min|mins|hour|hours|hr|hrs)\b",
        t,
    )
    if not m:
        return SleepIntent(duration_s=None)

    raw_n, unit = m.group(1), m.group(2)
    if raw_n.isdigit():
        n = int(raw_n)
    elif raw_n in _NUMBER_WORDS:
        n = _NUMBER_WORDS[raw_n]
    else:
        # Unknown number word — treat as no-duration to be safe.
        return SleepIntent(duration_s=None)

    multiplier = 3600 if unit.startswith("hour") or unit.startswith("hr") else 60
    return SleepIntent(duration_s=n * multiplier)


class SleepController:
    def __init__(
        self,
        *,
        default_duration_s: int,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._default_s = default_duration_s
        self._clock = clock
        self._asleep_until: float | None = None  # absolute clock time

    def sleep(self, *, duration_s: int | None) -> int:
        """Enter sleep. Returns the effective duration in seconds."""
        effective = duration_s if duration_s is not None else self._default_s
        self._asleep_until = self._clock() + effective
        return effective

    def wake(self) -> None:
        self._asleep_until = None

    def is_asleep(self) -> bool:
        if self._asleep_until is None:
            return False
        if self._clock() >= self._asleep_until:
            self._asleep_until = None
            return False
        return True
```

- [ ] **Step 3.4: Run tests, expect pass**

Run: `pytest tests/test_voice_sleep.py -v`
Expected: 10 passed.

- [ ] **Step 3.5: Run full suite — no regression**

Run: `pytest`
Expected: all green.

- [ ] **Step 3.6: Commit**

```bash
git add voice/sleep.py tests/test_voice_sleep.py
git commit -m "$(cat <<'EOF'
voice: SleepController + client-side sleep-intent parser

Parser matches sleep|go to sleep|mute with word boundaries (rejects
"sleeper"), optional "for N minutes|hours" with digit or number-word.
Controller takes injectable clock; expiry self-clears on next is_asleep()
check. No API change — sleep is detected before forwarding to /converse,
so the phone path is untouched.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 4: VoiceState (state machine)

**Goal:** Pure state machine with no I/O — just transitions. Drives the loop's behavior given external events (wake, stt_done, tts_done, barge_in, hotkey, sleep_expired). Easy to test exhaustively.

**Files:**
- Create: `voice/state.py`
- Create: `tests/test_voice_state.py`

---

- [ ] **Step 4.1: Write the failing tests**

```python
# tests/test_voice_state.py
"""VoiceState — pure transition tests.

The state machine is intentionally I/O-free. Every transition in
docs/superpowers/specs/2026-05-16-stage2-voice-loop-design.md is covered.
"""
import pytest

from voice.state import Event, State, VoiceState


def test_initial_state_is_idle():
    s = VoiceState()
    assert s.state is State.IDLE


# -- IDLE transitions --

def test_idle_wake_to_listening():
    s = VoiceState()
    s.handle(Event.WAKE)
    assert s.state is State.LISTENING


def test_idle_hotkey_to_listening():
    s = VoiceState()
    s.handle(Event.HOTKEY_PRESSED)
    assert s.state is State.LISTENING


def test_idle_ignores_irrelevant_events():
    s = VoiceState()
    for e in [Event.STT_DONE, Event.TTS_DONE_CONTINUE, Event.TTS_DONE_END, Event.SLEEP_EXPIRED]:
        s.handle(e)
        assert s.state is State.IDLE


# -- LISTENING transitions --

def test_listening_stt_done_to_thinking():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    assert s.state is State.THINKING


def test_listening_silence_timeout_to_idle():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.SILENCE_TIMEOUT)
    assert s.state is State.IDLE


# -- THINKING transitions --

def test_thinking_response_ready_to_responding():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.RESPONSE_READY)
    assert s.state is State.RESPONDING


def test_thinking_error_to_idle():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.TURN_ERROR)
    assert s.state is State.IDLE


# -- RESPONDING transitions --

def test_responding_tts_done_continue_to_listening():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.RESPONSE_READY)
    s.handle(Event.TTS_DONE_CONTINUE)
    assert s.state is State.LISTENING


def test_responding_tts_done_end_to_idle():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.RESPONSE_READY)
    s.handle(Event.TTS_DONE_END)
    assert s.state is State.IDLE


def test_responding_barge_in_to_listening():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.RESPONSE_READY)
    s.handle(Event.WAKE)  # wake during RESPONDING = barge-in
    assert s.state is State.LISTENING


def test_responding_hotkey_barge_in_to_listening():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.RESPONSE_READY)
    s.handle(Event.HOTKEY_PRESSED)
    assert s.state is State.LISTENING


# -- ASLEEP transitions --

def test_idle_sleep_command_to_asleep():
    s = VoiceState()
    s.handle(Event.SLEEP_REQUESTED)
    assert s.state is State.ASLEEP


def test_asleep_ignores_wake_events():
    s = VoiceState()
    s.handle(Event.SLEEP_REQUESTED)
    s.handle(Event.WAKE)
    assert s.state is State.ASLEEP


def test_asleep_sleep_expired_to_idle():
    s = VoiceState()
    s.handle(Event.SLEEP_REQUESTED)
    s.handle(Event.SLEEP_EXPIRED)
    assert s.state is State.IDLE


def test_asleep_hotkey_to_listening():
    """PTT from sleep wakes AND immediately starts listening."""
    s = VoiceState()
    s.handle(Event.SLEEP_REQUESTED)
    s.handle(Event.HOTKEY_PRESSED)
    assert s.state is State.LISTENING


# -- Transition log (for debugging) --

def test_transition_log_records_changes():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    assert s.history[-2:] == [
        (State.IDLE, Event.WAKE, State.LISTENING),
        (State.LISTENING, Event.STT_DONE, State.THINKING),
    ]
```

- [ ] **Step 4.2: Run tests, expect failure**

Run: `pytest tests/test_voice_state.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.state'`

- [ ] **Step 4.3: Implement `voice/state.py`**

```python
# voice/state.py
"""VoiceLoop state machine.

I/O-free. The orchestrator (voice/__main__.py) feeds events; this module
just decides the next state.
"""
from enum import Enum, auto


class State(Enum):
    IDLE = auto()
    LISTENING = auto()
    THINKING = auto()
    RESPONDING = auto()
    ASLEEP = auto()


class Event(Enum):
    WAKE = auto()
    HOTKEY_PRESSED = auto()
    SILENCE_TIMEOUT = auto()
    STT_DONE = auto()
    RESPONSE_READY = auto()
    TTS_DONE_CONTINUE = auto()
    TTS_DONE_END = auto()
    TURN_ERROR = auto()
    SLEEP_REQUESTED = auto()
    SLEEP_EXPIRED = auto()


# Transition table: (current_state, event) -> next_state.
# Pairs not in this map are ignored (state unchanged).
_TRANSITIONS: dict[tuple[State, Event], State] = {
    # IDLE
    (State.IDLE, Event.WAKE): State.LISTENING,
    (State.IDLE, Event.HOTKEY_PRESSED): State.LISTENING,
    (State.IDLE, Event.SLEEP_REQUESTED): State.ASLEEP,
    # LISTENING
    (State.LISTENING, Event.STT_DONE): State.THINKING,
    (State.LISTENING, Event.SILENCE_TIMEOUT): State.IDLE,
    (State.LISTENING, Event.SLEEP_REQUESTED): State.ASLEEP,
    # THINKING
    (State.THINKING, Event.RESPONSE_READY): State.RESPONDING,
    (State.THINKING, Event.TURN_ERROR): State.IDLE,
    # RESPONDING
    (State.RESPONDING, Event.TTS_DONE_CONTINUE): State.LISTENING,
    (State.RESPONDING, Event.TTS_DONE_END): State.IDLE,
    (State.RESPONDING, Event.WAKE): State.LISTENING,       # barge-in
    (State.RESPONDING, Event.HOTKEY_PRESSED): State.LISTENING,  # PTT barge-in
    (State.RESPONDING, Event.TURN_ERROR): State.IDLE,
    # ASLEEP
    (State.ASLEEP, Event.SLEEP_EXPIRED): State.IDLE,
    (State.ASLEEP, Event.HOTKEY_PRESSED): State.LISTENING,  # PTT wakes + listens
}


class VoiceState:
    def __init__(self) -> None:
        self.state: State = State.IDLE
        self.history: list[tuple[State, Event, State]] = []

    def handle(self, event: Event) -> State:
        next_state = _TRANSITIONS.get((self.state, event), self.state)
        if next_state is not self.state:
            self.history.append((self.state, event, next_state))
            self.state = next_state
        return self.state
```

- [ ] **Step 4.4: Run tests, expect pass**

Run: `pytest tests/test_voice_state.py -v`
Expected: 17 passed.

- [ ] **Step 4.5: Run full suite — no regression**

Run: `pytest`
Expected: all green.

- [ ] **Step 4.6: Commit**

```bash
git add voice/state.py tests/test_voice_state.py
git commit -m "$(cat <<'EOF'
voice: I/O-free state machine for the voice loop

Five states (IDLE/LISTENING/THINKING/RESPONDING/ASLEEP), ten events.
Transition table is the single source of truth; pairs not in the map
leave state unchanged (defensive default). Records (from, event, to)
triples in history for debugging. Every transition in the design spec
diagram is covered by a unit test.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 5: AudioSource interface + Recorder (silence detection)

**Goal:** A small `AudioSource` Protocol that audio consumers depend on (so tests can feed numpy fixtures instead of real mics), plus a `Recorder` that captures until silence/timeout/cap.

**Files:**
- Create: `voice/audio.py`
- Create: `voice/recorder.py`
- Create: `tests/test_voice_recorder.py`

---

- [ ] **Step 5.1: Write the failing tests**

```python
# tests/test_voice_recorder.py
"""Recorder unit tests using a synthetic AudioSource (numpy frames).

Frames are 30ms @ 16kHz mono int16 by convention. Tests cover:
- captures until N ms of silence after speech
- enforces the hard cap
- returns empty bytes if cap hit with no speech
"""
import numpy as np
import pytest

from voice.audio import AudioFrame
from voice.recorder import Recorder, RecordResult

SAMPLE_RATE = 16000
FRAME_MS = 30
FRAME_SAMPLES = SAMPLE_RATE * FRAME_MS // 1000  # 480


def _silence_frame() -> AudioFrame:
    return AudioFrame(samples=np.zeros(FRAME_SAMPLES, dtype=np.int16), sample_rate=SAMPLE_RATE)


def _speech_frame(amplitude: int = 4000) -> AudioFrame:
    # Sine-ish; for the energy check, any non-zero waveform works.
    t = np.arange(FRAME_SAMPLES, dtype=np.float32)
    wave = (amplitude * np.sin(2 * np.pi * 440 * t / SAMPLE_RATE)).astype(np.int16)
    return AudioFrame(samples=wave, sample_rate=SAMPLE_RATE)


class _ScriptedSource:
    def __init__(self, frames: list[AudioFrame]):
        self._frames = list(frames)

    def read(self) -> AudioFrame:
        if not self._frames:
            return _silence_frame()
        return self._frames.pop(0)


def test_records_speech_then_returns_after_silence():
    # 10 frames speech (300ms) + 30 frames silence (900ms, > 800ms silence threshold).
    frames = [_speech_frame() for _ in range(10)] + [_silence_frame() for _ in range(30)]
    source = _ScriptedSource(frames)

    rec = Recorder(source=source, silence_ms=800, max_utterance_s=15)
    result = rec.record()

    assert isinstance(result, RecordResult)
    assert result.reason == "silence"
    assert len(result.audio) > 0
    # Should contain at least the 10 speech frames + ~26 silence frames before stopping
    assert len(result.frames_captured) >= 36


def test_hard_cap_when_user_never_stops():
    # All speech, no silence.
    frames = [_speech_frame() for _ in range(2000)]  # 60s of speech
    source = _ScriptedSource(frames)

    rec = Recorder(source=source, silence_ms=800, max_utterance_s=2)
    result = rec.record()

    assert result.reason == "max_duration"
    # ~67 frames for 2s at 30ms/frame
    assert 60 <= len(result.frames_captured) <= 70


def test_silence_only_returns_empty_at_cap():
    frames = [_silence_frame() for _ in range(2000)]
    source = _ScriptedSource(frames)

    rec = Recorder(source=source, silence_ms=800, max_utterance_s=1)
    result = rec.record()

    assert result.reason == "max_duration"
    assert result.had_speech is False


def test_audio_output_is_wav_bytes():
    """Result.audio is a real WAV that wave.open can read back."""
    import io
    import wave

    frames = [_speech_frame() for _ in range(10)] + [_silence_frame() for _ in range(30)]
    source = _ScriptedSource(frames)

    rec = Recorder(source=source, silence_ms=800, max_utterance_s=15)
    result = rec.record()

    with wave.open(io.BytesIO(result.audio), "rb") as wf:
        assert wf.getframerate() == SAMPLE_RATE
        assert wf.getnchannels() == 1
        assert wf.getsampwidth() == 2  # int16
```

- [ ] **Step 5.2: Run tests, expect failure**

Run: `pytest tests/test_voice_recorder.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.audio'`

- [ ] **Step 5.3: Implement `voice/audio.py` (interfaces only)**

```python
# voice/audio.py
"""Audio I/O abstractions.

Producers (mic, file fixtures) implement AudioSource.
Consumers (recorder, wake listener) depend on the protocol, not on
sounddevice — so tests inject numpy fixtures without mocking the
audio library.
"""
from dataclasses import dataclass
from typing import Protocol

import numpy as np


@dataclass(frozen=True)
class AudioFrame:
    samples: np.ndarray  # int16 mono
    sample_rate: int


class AudioSource(Protocol):
    def read(self) -> AudioFrame:
        """Block until the next frame is available, then return it."""
        ...


class AudioSink(Protocol):
    def play(self, audio: bytes) -> None:
        """Play audio synchronously, blocking until complete or cancelled."""

    def cancel(self) -> None:
        """Cancel in-flight playback (for barge-in)."""
```

- [ ] **Step 5.4: Implement `voice/recorder.py`**

```python
# voice/recorder.py
"""Capture an utterance from an AudioSource until silence/cap.

Silence detection: simple RMS energy threshold over each frame. Speech is
considered "started" once RMS crosses the threshold; after that, the
recorder counts consecutive sub-threshold frames as silence and returns
when silence_ms is reached.

Hard cap: max_utterance_s of recording total, irrespective of silence —
prevents a never-ending capture in a noisy room.
"""
import io
import wave
from dataclasses import dataclass
from typing import Literal

import numpy as np

from voice.audio import AudioFrame, AudioSource

# RMS threshold for "voiced" frames. Tuned for int16 mono at 16kHz; a
# normal-volume voice at ~30cm sits around 1500-3000. Background room
# noise on a quiet laptop fan is <200.
_RMS_THRESHOLD = 600


def _rms(samples: np.ndarray) -> float:
    if samples.size == 0:
        return 0.0
    # Cast to float to avoid int overflow on the square.
    return float(np.sqrt(np.mean(samples.astype(np.float32) ** 2)))


@dataclass
class RecordResult:
    audio: bytes  # WAV bytes (PCM int16 mono)
    frames_captured: list[AudioFrame]
    reason: Literal["silence", "max_duration"]
    had_speech: bool


class Recorder:
    def __init__(self, *, source: AudioSource, silence_ms: int, max_utterance_s: int):
        self._source = source
        self._silence_ms = silence_ms
        self._max_s = max_utterance_s

    def record(self) -> RecordResult:
        frames: list[AudioFrame] = []
        had_speech = False
        silence_run_ms = 0
        total_ms = 0

        while True:
            frame = self._source.read()
            frames.append(frame)
            frame_ms = int(1000 * len(frame.samples) / frame.sample_rate)
            total_ms += frame_ms

            energy = _rms(frame.samples)
            if energy >= _RMS_THRESHOLD:
                had_speech = True
                silence_run_ms = 0
            elif had_speech:
                silence_run_ms += frame_ms

            if had_speech and silence_run_ms >= self._silence_ms:
                return self._build_result(frames, "silence", had_speech)

            if total_ms >= self._max_s * 1000:
                return self._build_result(frames, "max_duration", had_speech)

    def _build_result(
        self,
        frames: list[AudioFrame],
        reason: Literal["silence", "max_duration"],
        had_speech: bool,
    ) -> RecordResult:
        sample_rate = frames[0].sample_rate if frames else 16000
        all_samples = np.concatenate([f.samples for f in frames]) if frames else np.array([], dtype=np.int16)

        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)  # int16
            wf.setframerate(sample_rate)
            wf.writeframes(all_samples.tobytes())

        return RecordResult(
            audio=buf.getvalue(),
            frames_captured=frames,
            reason=reason,
            had_speech=had_speech,
        )
```

- [ ] **Step 5.5: Run tests, expect pass**

Run: `pytest tests/test_voice_recorder.py -v`
Expected: 4 passed.

- [ ] **Step 5.6: Run full suite — no regression**

Run: `pytest`
Expected: all green.

- [ ] **Step 5.7: Commit**

```bash
git add voice/audio.py voice/recorder.py tests/test_voice_recorder.py
git commit -m "$(cat <<'EOF'
voice: AudioSource/AudioSink protocols + Recorder with silence detection

Audio I/O abstracted behind Protocols so producers (mic, fixtures) and
consumers (recorder, wake) don't reach for sounddevice in unit tests —
no library mocking needed.

Recorder uses RMS energy threshold to detect speech onset, then counts
consecutive low-energy frames as silence, returning when silence_ms is
reached or the hard cap fires. Output is real WAV bytes (PCM int16 mono),
readable by wave.open.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 6: WakeListener (openWakeWord) — with downloaded model + ambient fixtures

**Goal:** A `WakeListener` that feeds AudioFrames into openWakeWord and emits boolean wake events. v1 uses the bundled `hey_jarvis` model (per spec — custom "Hey Casper" training is a follow-up).

**Files:**
- Create: `voice/wake.py`
- Create: `tests/test_voice_wake.py`
- Create: `tests/voice_fixtures/README.md`
- Create: `tests/voice_fixtures/` (3-5 WAV files, see step 6.1)

---

- [ ] **Step 6.1: Capture / source the test fixtures**

Recording these has to happen on the actual machine — not generatable in code. Capture three 16kHz mono int16 WAV files of ≤3 seconds each:

1. `tests/voice_fixtures/wake_positive.wav` — clearly speaking "Hey Jarvis" (the v1 wake word per spec)
2. `tests/voice_fixtures/wake_negative_speech.wav` — speaking unrelated content ("what's the weather today")
3. `tests/voice_fixtures/wake_negative_silence.wav` — ambient room noise, no speech

Quick capture script (run once):

```python
# scripts/record_wake_fixtures.py  -- DO NOT COMMIT, this is a one-shot
import sounddevice as sd, scipy.io.wavfile as wavf, sys
SR = 16000
dur = 3
print(f"Recording {sys.argv[1]} for {dur}s...")
audio = sd.rec(int(dur * SR), samplerate=SR, channels=1, dtype="int16")
sd.wait()
wavf.write(sys.argv[1], SR, audio)
print("done")
```

Then capture each file:
```powershell
.\.venv\Scripts\python.exe scripts/record_wake_fixtures.py tests/voice_fixtures/wake_positive.wav
.\.venv\Scripts\python.exe scripts/record_wake_fixtures.py tests/voice_fixtures/wake_negative_speech.wav
.\.venv\Scripts\python.exe scripts/record_wake_fixtures.py tests/voice_fixtures/wake_negative_silence.wav
```

Write `tests/voice_fixtures/README.md`:

```markdown
# Voice fixtures

Recorded on the Lenovo for openWakeWord regression coverage. Each file is
16kHz mono int16 PCM, ≤3 seconds.

- `wake_positive.wav` — user clearly speaks "Hey Jarvis"
- `wake_negative_speech.wav` — user speaks unrelated content
- `wake_negative_silence.wav` — ambient room noise, no speech

If the v1 wake word changes (e.g., when a custom "Hey Casper" model is
trained), regenerate `wake_positive.wav` accordingly.
```

Delete `scripts/record_wake_fixtures.py` after capturing — it's a one-shot.

- [ ] **Step 6.2: Write the failing tests**

```python
# tests/test_voice_wake.py
"""WakeListener — fixture-driven openWakeWord regression coverage.

Skipped automatically if fixtures or models aren't present (so CI without
mic hardware doesn't false-fail). On the Lenovo, fixtures should exist
and these tests guard against threshold/model regressions.
"""
import wave
from pathlib import Path

import numpy as np
import pytest

from voice.audio import AudioFrame
from voice.wake import WakeListener

FIXTURE_DIR = Path(__file__).parent / "voice_fixtures"
FRAME_SAMPLES = 480  # 30ms @ 16kHz


def _load_fixture(name: str) -> list[AudioFrame]:
    path = FIXTURE_DIR / name
    if not path.exists():
        pytest.skip(f"fixture missing: {path}")
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    samples = np.frombuffer(raw, dtype=np.int16)
    # Chunk into 30ms frames
    frames = []
    for i in range(0, len(samples) - FRAME_SAMPLES + 1, FRAME_SAMPLES):
        chunk = samples[i : i + FRAME_SAMPLES]
        frames.append(AudioFrame(samples=chunk, sample_rate=sr))
    return frames


def _feed(listener: WakeListener, frames: list[AudioFrame]) -> bool:
    for f in frames:
        if listener.process(f):
            return True
    return False


def test_wake_positive_fires():
    listener = WakeListener(model_name="hey_jarvis", threshold=0.5, threshold_during_playback=0.7)
    fired = _feed(listener, _load_fixture("wake_positive.wav"))
    assert fired, "expected 'hey jarvis' fixture to trigger the wake word"


def test_wake_negative_speech_does_not_fire():
    listener = WakeListener(model_name="hey_jarvis", threshold=0.5, threshold_during_playback=0.7)
    fired = _feed(listener, _load_fixture("wake_negative_speech.wav"))
    assert not fired, "unrelated speech should not trigger the wake word"


def test_wake_negative_silence_does_not_fire():
    listener = WakeListener(model_name="hey_jarvis", threshold=0.5, threshold_during_playback=0.7)
    fired = _feed(listener, _load_fixture("wake_negative_silence.wav"))
    assert not fired, "silence should not trigger the wake word"


def test_higher_threshold_during_playback_is_stricter():
    """The same audio that fires at threshold=0.5 may not fire at 0.95."""
    frames = _load_fixture("wake_positive.wav")

    listener_normal = WakeListener(model_name="hey_jarvis", threshold=0.5, threshold_during_playback=0.95)
    listener_normal.set_playing(False)
    assert _feed(listener_normal, frames)

    listener_playing = WakeListener(model_name="hey_jarvis", threshold=0.5, threshold_during_playback=0.95)
    listener_playing.set_playing(True)
    # With a near-impossible threshold during "playback", the same positive
    # fixture should not exceed it.
    assert not _feed(listener_playing, frames)
```

- [ ] **Step 6.3: Run tests, expect failure**

Run: `pytest tests/test_voice_wake.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.wake'`

- [ ] **Step 6.4: Implement `voice/wake.py`**

```python
# voice/wake.py
"""Wake-word listener wrapping openWakeWord.

openWakeWord ships with several pretrained models; v1 uses 'hey_jarvis'
as a stand-in for "Hey Casper" until a custom model is trained.
Architecture is unchanged for either.

The listener is stateful (rolling buffer internally) — feed it 30ms
frames sequentially and check the return of process().
"""
import logging

import numpy as np
from openwakeword.model import Model

from voice.audio import AudioFrame

log = logging.getLogger("casper.voice.wake")


class WakeListener:
    def __init__(
        self,
        *,
        model_name: str,
        threshold: float,
        threshold_during_playback: float,
    ):
        self._model = Model(wakeword_models=[model_name], inference_framework="onnx")
        self._model_name = model_name
        self._threshold = threshold
        self._threshold_during_playback = threshold_during_playback
        self._playing = False

    def set_playing(self, playing: bool) -> None:
        """Tell the listener whether TTS is currently being played to
        speakers. When True, raises the wake threshold to suppress
        self-feedback."""
        self._playing = playing

    def process(self, frame: AudioFrame) -> bool:
        """Feed one frame; return True if the wake word was detected
        on this frame."""
        scores = self._model.predict(frame.samples)
        score = float(scores.get(self._model_name, 0.0))
        threshold = self._threshold_during_playback if self._playing else self._threshold
        return score >= threshold
```

- [ ] **Step 6.5: Run tests, expect pass**

Run: `pytest tests/test_voice_wake.py -v`
Expected: 4 passed (assuming fixtures captured in step 6.1; otherwise SKIPPED with a clear message).

If `test_wake_positive_fires` fails, the recording was too quiet/distant; re-record with the mic closer.
If `test_wake_negative_speech_does_not_fire` fails, the threshold is too low — investigate the score, then tune the default in `voice/config.py` and re-run.

- [ ] **Step 6.6: Run full suite — no regression**

Run: `pytest`
Expected: all green (or wake tests skipped if fixtures missing).

- [ ] **Step 6.7: Commit**

```bash
git add voice/wake.py tests/test_voice_wake.py tests/voice_fixtures/
git commit -m "$(cat <<'EOF'
voice: WakeListener over openWakeWord with playback-time threshold gate

Wraps the openWakeWord Model with a per-frame process() API matching
the AudioSource/Recorder convention. Holds a 'playing' flag that raises
the threshold during TTS playback, mitigating self-feedback when Casper's
own voice carries the wake word.

v1 uses the ships-with 'hey_jarvis' model as a placeholder for a custom
'Hey Casper' model trained later. Fixtures recorded on the Lenovo cover
the three regression cases (positive, unrelated speech, silence).

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 7: Extract shared ElevenLabs client helper, then STTClient

**Goal:** Refactor `tts.py` (repo root) so the ElevenLabs client construction is shared, then build `voice/stt.py` on top of ElevenLabs Speech-to-Text. Existing API callers of `stream_speech()` must keep working.

**Files:**
- Create: `voice/elevenlabs_shared.py`
- Modify: `tts.py` (use the shared client; keep public API identical)
- Create: `voice/stt.py`
- Create: `tests/test_voice_stt.py`

---

- [ ] **Step 7.1: Write the failing STT test**

```python
# tests/test_voice_stt.py
"""STTClient unit tests with httpx.MockTransport — no real network."""
import httpx
import pytest

from voice.stt import STTClient, STTError, STTResult


def _client(handler):
    transport = httpx.MockTransport(handler)
    http = httpx.Client(transport=transport, base_url="https://api.elevenlabs.io")
    return STTClient(http=http, api_key="test-key", timeout_s=3)


def test_transcribe_happy_path():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("xi-api-key") == "test-key"
        return httpx.Response(200, json={"text": "hello casper"})

    c = _client(handler)
    result = c.transcribe(b"\x00\x00" * 16000)  # 1s of silence WAV-ish bytes
    assert result == STTResult(text="hello casper")


def test_transcribe_empty_text():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"text": "  "})

    c = _client(handler)
    result = c.transcribe(b"\x00")
    assert result.text == ""  # whitespace stripped


def test_transcribe_5xx_raises():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="server error")

    c = _client(handler)
    with pytest.raises(STTError):
        c.transcribe(b"\x00")


def test_transcribe_timeout_raises():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("boom")

    c = _client(handler)
    with pytest.raises(STTError):
        c.transcribe(b"\x00")
```

- [ ] **Step 7.2: Run, expect failure**

Run: `pytest tests/test_voice_stt.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.stt'`

- [ ] **Step 7.3: Create shared helper**

```python
# voice/elevenlabs_shared.py
"""Shared ElevenLabs SDK client / voice-id resolution.

Extracted from tts.py so voice/tts.py and tts.py (the existing API
streamer) both lean on the same singleton and don't each pay setup cost
or each warn separately about default voice.
"""
import logging
import os

from elevenlabs.client import ElevenLabs

log = logging.getLogger("casper.voice.elevenlabs")

DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"  # Rachel
MODEL_ID = "eleven_turbo_v2_5"
OUTPUT_FORMAT = "mp3_44100_128"

_client: ElevenLabs | None = None
_warned_default_voice = False


def get_elevenlabs_client() -> ElevenLabs:
    global _client
    if _client is not None:
        return _client
    api_key = os.getenv("ELEVENLABS_API_KEY")
    if not api_key:
        raise RuntimeError(
            "ELEVENLABS_API_KEY is not set; add it to .env before using ElevenLabs"
        )
    _client = ElevenLabs(api_key=api_key)
    return _client


def resolve_voice_id() -> str:
    global _warned_default_voice
    voice_id = os.getenv("VOICE_ID")
    if voice_id:
        return voice_id
    if not _warned_default_voice:
        log.warning(
            "VOICE_ID not set; falling back to default Rachel (%s)",
            DEFAULT_VOICE_ID,
        )
        _warned_default_voice = True
    return DEFAULT_VOICE_ID
```

- [ ] **Step 7.4: Refactor `tts.py` (repo root) to use the shared helper**

Replace the file with:

```python
# tts.py
"""
ElevenLabs TTS streaming for Casper.

stream_speech(text) yields MP3 audio chunks as soon as ElevenLabs produces them,
suitable for piping into a FastAPI StreamingResponse and playing via iOS
Shortcuts' "Play Sound" action.

Reads ELEVENLABS_API_KEY and VOICE_ID from the environment via
voice.elevenlabs_shared (which both the API streamer and the voice loop
share).

Privacy: never log the text being synthesized (voice content can contain
anything). Caller logs length and elapsed time only.
"""
from typing import Iterator

import logging_config
from voice.elevenlabs_shared import (
    MODEL_ID,
    OUTPUT_FORMAT,
    get_elevenlabs_client,
    resolve_voice_id,
)

log = logging_config.setup("casper.tts", "casper.log")


def stream_speech(text: str) -> Iterator[bytes]:
    """Yield MP3 audio chunks for ``text``.

    Streams from ElevenLabs as bytes are produced — the first chunk should
    arrive within ~1-2s for short input on the turbo model.
    """
    client = get_elevenlabs_client()
    voice_id = resolve_voice_id()
    return client.text_to_speech.stream(
        voice_id=voice_id,
        text=text,
        model_id=MODEL_ID,
        output_format=OUTPUT_FORMAT,
    )
```

Note: the public API of `tts.py` (`stream_speech`) is byte-for-byte unchanged for existing callers (`main.py` and any tests of the `/speak` endpoint).

- [ ] **Step 7.5: Run full suite — verify no API regression**

Run: `pytest`
Expected: all existing 31+ tests green; the new `test_voice_stt.py` still fails (no module yet).

If any existing test fails here, the refactor broke a caller — fix before continuing.

- [ ] **Step 7.6: Implement `voice/stt.py`**

```python
# voice/stt.py
"""ElevenLabs Speech-to-Text client.

Uses ElevenLabs' /v1/speech-to-text endpoint via httpx (rather than the
SDK) so we can inject a MockTransport in tests and keep timeout control.

Send a WAV/MP3/etc as multipart form data; receive {text: "..."} JSON back.
"""
from dataclasses import dataclass

import httpx


@dataclass(frozen=True)
class STTResult:
    text: str


class STTError(Exception):
    """STT request failed (5xx, timeout, bad payload)."""


class STTClient:
    def __init__(self, *, http: httpx.Client, api_key: str, timeout_s: float):
        self._http = http
        self._api_key = api_key
        self._timeout_s = timeout_s

    def transcribe(self, audio: bytes, *, content_type: str = "audio/wav") -> STTResult:
        files = {"file": ("utterance.wav", audio, content_type)}
        data = {"model_id": "scribe_v1"}
        headers = {"xi-api-key": self._api_key}

        try:
            resp = self._http.post(
                "/v1/speech-to-text",
                files=files,
                data=data,
                headers=headers,
                timeout=self._timeout_s,
            )
        except httpx.HTTPError as e:
            raise STTError(f"transport error: {e}") from e

        if resp.status_code >= 500 or resp.status_code in (408, 429):
            raise STTError(f"server error: {resp.status_code}")
        if resp.status_code != 200:
            raise STTError(f"unexpected status: {resp.status_code} {resp.text[:200]}")

        text = (resp.json().get("text") or "").strip()
        return STTResult(text=text)
```

- [ ] **Step 7.7: Run STT tests, expect pass**

Run: `pytest tests/test_voice_stt.py -v`
Expected: 4 passed.

- [ ] **Step 7.8: Run full suite — no regression**

Run: `pytest`
Expected: all green.

- [ ] **Step 7.9: Commit**

```bash
git add voice/elevenlabs_shared.py voice/stt.py tts.py tests/test_voice_stt.py
git commit -m "$(cat <<'EOF'
voice: shared ElevenLabs helper + STTClient

Extract get_elevenlabs_client() and resolve_voice_id() out of tts.py into
voice/elevenlabs_shared.py so both the existing /speak streamer and the
new voice loop share one SDK singleton and one default-voice warning.

tts.py public surface (stream_speech) is byte-for-byte unchanged for
existing callers.

STTClient hits ElevenLabs scribe_v1 via httpx (not SDK) so tests inject
MockTransport for full coverage of 200/5xx/timeout paths. Whitespace-only
transcripts collapse to empty string for the recorder/state machine to
treat uniformly.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 8: TTSPlayer (cancellable) + bundled sound assets

**Goal:** Stream ElevenLabs TTS to speakers via `sounddevice`, with synchronous `cancel()` for barge-in. Ship the three short PCM tones used for ack/error/boot signals.

**Files:**
- Create: `voice/tts.py`
- Create: `voice/sounds/__init__.py`
- Create: `voice/sounds/ack.wav` (generated by script in step 8.1)
- Create: `voice/sounds/error.wav` (generated)
- Create: `voice/sounds/boot.wav` (generated)
- Create: `scripts/generate_voice_tones.py` (committed, can re-run)
- Create: `tests/test_voice_tts.py`

---

- [ ] **Step 8.1: Create tone-generation script + run it**

```python
# scripts/generate_voice_tones.py
"""Regenerate voice/sounds/{ack,error,boot}.wav.

Pure procedural tones — short, distinct, no copyrighted source material.
Re-runnable; output is deterministic. Run once at setup or whenever a
tone needs retuning.
"""
import wave
from pathlib import Path

import numpy as np

SAMPLE_RATE = 16000
OUT_DIR = Path(__file__).parent.parent / "voice" / "sounds"


def _tone(frequencies_hz: list[float], duration_ms: int, fade_ms: int = 15) -> np.ndarray:
    """Sum of sines with fade-in/fade-out to avoid clicks."""
    n = int(SAMPLE_RATE * duration_ms / 1000)
    t = np.arange(n, dtype=np.float32) / SAMPLE_RATE
    wave_f = np.zeros(n, dtype=np.float32)
    for f in frequencies_hz:
        wave_f += np.sin(2 * np.pi * f * t)
    wave_f /= max(len(frequencies_hz), 1)

    fade_n = int(SAMPLE_RATE * fade_ms / 1000)
    fade_n = min(fade_n, n // 2)
    if fade_n > 0:
        env = np.ones(n, dtype=np.float32)
        env[:fade_n] = np.linspace(0, 1, fade_n)
        env[-fade_n:] = np.linspace(1, 0, fade_n)
        wave_f *= env

    return (wave_f * 0.4 * 32767).astype(np.int16)


def _save(name: str, samples: np.ndarray) -> None:
    path = OUT_DIR / name
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(samples.tobytes())
    print(f"wrote {path}")


def main() -> None:
    # ack: short rising two-tone chirp
    ack = np.concatenate([_tone([880], 80), _tone([1320], 80)])
    _save("ack.wav", ack)

    # error: descending two-tone buzz
    err = np.concatenate([_tone([520], 120), _tone([330], 200)])
    _save("error.wav", err)

    # boot: three-note rising arpeggio
    boot = np.concatenate([_tone([523], 80), _tone([659], 80), _tone([784], 120)])
    _save("boot.wav", boot)


if __name__ == "__main__":
    main()
```

Generate the assets:

```powershell
.\.venv\Scripts\python.exe scripts/generate_voice_tones.py
```

Expected output: three "wrote ..." lines confirming the WAVs were written.

- [ ] **Step 8.2: Write the failing TTSPlayer tests**

```python
# tests/test_voice_tts.py
"""TTSPlayer unit tests — play, cancel, sink errors."""
import threading
import time
from typing import Iterator

import pytest

from voice.tts import TTSPlayer


class _RecordingSink:
    """In-memory AudioSink that records what's played and supports cancel."""
    def __init__(self):
        self.played: bytes = b""
        self.cancelled = False

    def play(self, audio: bytes) -> None:
        for i in range(len(audio)):
            if self.cancelled:
                return
            self.played += bytes([audio[i]])

    def cancel(self) -> None:
        self.cancelled = True


def _chunks_of(data: bytes, chunk_size: int) -> Iterator[bytes]:
    for i in range(0, len(data), chunk_size):
        yield data[i : i + chunk_size]


def test_play_streams_chunks_to_sink():
    sink = _RecordingSink()
    player = TTSPlayer(sink=sink)
    player.play(_chunks_of(b"abcdefghij", 3))
    assert sink.played == b"abcdefghij"


def test_play_synthesizer_error_propagates_as_ttserror():
    sink = _RecordingSink()
    player = TTSPlayer(sink=sink)

    def bad_stream():
        yield b"abc"
        raise RuntimeError("synth failed")

    from voice.tts import TTSError
    with pytest.raises(TTSError):
        player.play(bad_stream())


def test_cancel_during_play_stops_streaming():
    sink = _RecordingSink()
    player = TTSPlayer(sink=sink)

    def slow_stream():
        for ch in b"abcdefghij":
            time.sleep(0.05)
            yield bytes([ch])

    # Run play in a background thread so we can cancel from this thread.
    t = threading.Thread(target=lambda: player.play(slow_stream()))
    t.start()
    time.sleep(0.15)  # let a few chunks through
    player.cancel()
    t.join(timeout=2)
    assert not t.is_alive()
    # We should have stopped before all 10 chunks were processed.
    assert len(sink.played) < 10
```

- [ ] **Step 8.3: Run, expect failure**

Run: `pytest tests/test_voice_tts.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.tts'`

- [ ] **Step 8.4: Implement `voice/tts.py`**

```python
# voice/tts.py
"""TTS playback driver — streams ElevenLabs chunks to an AudioSink,
supports synchronous cancel() for barge-in.

Decouples 'where the bytes come from' (any iterator of bytes — production:
ElevenLabs streaming; tests: in-memory) from 'where they're played'
(any AudioSink — production: sounddevice; tests: in-memory recorder).
"""
import logging
import threading
from typing import Iterable, Iterator

from voice.audio import AudioSink
from voice.elevenlabs_shared import (
    MODEL_ID,
    OUTPUT_FORMAT,
    get_elevenlabs_client,
    resolve_voice_id,
)

log = logging.getLogger("casper.voice.tts")


class TTSError(Exception):
    """Synth or playback failed mid-stream."""


def synthesize(text: str) -> Iterator[bytes]:
    """Stream MP3 chunks from ElevenLabs for the given text."""
    client = get_elevenlabs_client()
    voice_id = resolve_voice_id()
    return client.text_to_speech.stream(
        voice_id=voice_id,
        text=text,
        model_id=MODEL_ID,
        output_format=OUTPUT_FORMAT,
    )


class TTSPlayer:
    """Plays an iterable of audio chunks through a sink; cancellable."""

    def __init__(self, *, sink: AudioSink):
        self._sink = sink
        self._cancel = threading.Event()
        self._lock = threading.Lock()

    def play(self, chunks: Iterable[bytes]) -> None:
        """Block until all chunks are played or cancel() is called.

        Raises:
            TTSError if the chunk iterator raises during iteration or the
            sink raises during playback.
        """
        with self._lock:
            self._cancel.clear()

        try:
            for chunk in chunks:
                if self._cancel.is_set():
                    self._sink.cancel()
                    return
                self._sink.play(chunk)
        except Exception as e:
            raise TTSError(f"playback failed: {e}") from e

    def cancel(self) -> None:
        self._cancel.set()
        self._sink.cancel()
```

- [ ] **Step 8.5: Run TTS tests, expect pass**

Run: `pytest tests/test_voice_tts.py -v`
Expected: 3 passed.

- [ ] **Step 8.6: Run full suite — no regression**

Run: `pytest`
Expected: all green.

- [ ] **Step 8.7: Commit**

```bash
git add voice/tts.py voice/sounds/ scripts/generate_voice_tones.py tests/test_voice_tts.py
git commit -m "$(cat <<'EOF'
voice: cancellable TTSPlayer + bundled ack/error/boot tones

TTSPlayer streams an iterable of bytes through an AudioSink and stops
synchronously when cancel() is called — the seam barge-in needs. synthesize()
is the production source (ElevenLabs streaming via shared helper); tests
inject in-memory chunk iterators.

Three short procedural WAV tones (ack: rising chirp, error: descending
buzz, boot: rising arpeggio) generated by scripts/generate_voice_tones.py
(re-runnable, deterministic) — used for cues that must work even when
ElevenLabs is unreachable.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 9: MicCapture (sounddevice fan-out)

**Goal:** Single owner of the input device. Reads 30ms frames continuously, fans them out to subscribers (WakeListener, Recorder).

**Files:**
- Create: `voice/mic.py`
- Create: `tests/test_voice_mic.py`

---

- [ ] **Step 9.1: Write the failing tests**

```python
# tests/test_voice_mic.py
"""MicCapture fan-out tests using a stub source.

The real MicCapture wraps sounddevice; the fan-out logic is tested by
substituting the source with a queue of pre-canned frames.
"""
import threading
import time

import numpy as np

from voice.audio import AudioFrame
from voice.mic import MicCapture


class _StubSource:
    """Mimics sounddevice.InputStream.read — pops frames off a list."""
    def __init__(self, frames: list[AudioFrame]):
        self._frames = list(frames)

    def read_frame(self) -> AudioFrame | None:
        if not self._frames:
            return None
        return self._frames.pop(0)


def _silence(n: int = 480) -> AudioFrame:
    return AudioFrame(samples=np.zeros(n, dtype=np.int16), sample_rate=16000)


def test_subscriber_receives_frames():
    received = []
    source = _StubSource([_silence(), _silence(), _silence()])
    cap = MicCapture(source=source.read_frame)

    cap.subscribe(received.append)
    cap.start()
    # Run until source empty + a small drain delay.
    time.sleep(0.2)
    cap.stop()

    assert len(received) == 3


def test_multiple_subscribers_each_receive_each_frame():
    a, b = [], []
    source = _StubSource([_silence(), _silence()])
    cap = MicCapture(source=source.read_frame)

    cap.subscribe(a.append)
    cap.subscribe(b.append)
    cap.start()
    time.sleep(0.2)
    cap.stop()

    assert len(a) == 2
    assert len(b) == 2


def test_unsubscribe_stops_delivery():
    received = []
    source = _StubSource([_silence() for _ in range(20)])
    cap = MicCapture(source=source.read_frame)
    sub_id = cap.subscribe(received.append)
    cap.start()
    time.sleep(0.05)
    cap.unsubscribe(sub_id)
    cap.stop()

    # We can't assert an exact count (timing-dependent), but it should be < 20.
    assert len(received) < 20
```

- [ ] **Step 9.2: Run, expect failure**

Run: `pytest tests/test_voice_mic.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.mic'`

- [ ] **Step 9.3: Implement `voice/mic.py`**

```python
# voice/mic.py
"""Single owner of the microphone device. Fans 30ms frames out to subscribers.

Production source: sounddevice.InputStream blocking reads. Tests inject
a callable returning AudioFrame|None so no real device is touched.
"""
import logging
import threading
from typing import Callable

import numpy as np

from voice.audio import AudioFrame

log = logging.getLogger("casper.voice.mic")

SAMPLE_RATE = 16000
FRAME_MS = 30
FRAME_SAMPLES = SAMPLE_RATE * FRAME_MS // 1000


def make_sounddevice_source(mic_device: str | None) -> Callable[[], AudioFrame | None]:
    """Build a frame-reader bound to a real microphone via sounddevice.

    Lazy-imports sounddevice so unit tests can import voice.mic without
    needing PortAudio installed in CI.
    """
    import sounddevice as sd

    stream = sd.InputStream(
        samplerate=SAMPLE_RATE,
        channels=1,
        dtype="int16",
        blocksize=FRAME_SAMPLES,
        device=mic_device,
    )
    stream.start()

    def read_frame() -> AudioFrame | None:
        data, overflowed = stream.read(FRAME_SAMPLES)
        if overflowed:
            log.warning("mic input overflowed")
        return AudioFrame(samples=data[:, 0].copy(), sample_rate=SAMPLE_RATE)

    return read_frame


Subscriber = Callable[[AudioFrame], None]


class MicCapture:
    """Background thread reads frames and calls every subscriber per frame."""

    def __init__(self, *, source: Callable[[], AudioFrame | None]):
        self._source = source
        self._subscribers: dict[int, Subscriber] = {}
        self._next_id = 0
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

    def subscribe(self, callback: Subscriber) -> int:
        with self._lock:
            sub_id = self._next_id
            self._next_id += 1
            self._subscribers[sub_id] = callback
        return sub_id

    def unsubscribe(self, sub_id: int) -> None:
        with self._lock:
            self._subscribers.pop(sub_id, None)

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="mic-capture", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=1)

    def _run(self) -> None:
        while not self._stop.is_set():
            frame = self._source()
            if frame is None:
                # Source exhausted (test) or transient gap.
                # Loop in tests is short-lived; sleep briefly to avoid spin.
                self._stop.wait(0.01)
                continue
            with self._lock:
                callbacks = list(self._subscribers.values())
            for cb in callbacks:
                try:
                    cb(frame)
                except Exception:
                    log.exception("mic subscriber raised")
```

- [ ] **Step 9.4: Run tests, expect pass**

Run: `pytest tests/test_voice_mic.py -v`
Expected: 3 passed.

- [ ] **Step 9.5: Run full suite — no regression**

Run: `pytest`
Expected: all green.

- [ ] **Step 9.6: Commit**

```bash
git add voice/mic.py tests/test_voice_mic.py
git commit -m "$(cat <<'EOF'
voice: MicCapture single-device-owner with subscriber fan-out

Background thread reads 30ms frames and dispatches to every subscriber,
guarded by a lock so subscribe/unsubscribe can race the reader safely.
sounddevice import is lazy (in make_sounddevice_source) so unit tests
don't need PortAudio in CI. Subscriber exceptions are logged but don't
take down the loop — one bad consumer can't silence the mic.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 10: HotkeyListener with fallback

**Goal:** Bind a Windows global hotkey via `keyboard`; on registration failure (admin-elevation issue), warn and try `pynput`; on both failures, warn and continue without PTT.

**Files:**
- Create: `voice/hotkey.py`
- Create: `tests/test_voice_hotkey.py`

---

- [ ] **Step 10.1: Write the failing tests**

```python
# tests/test_voice_hotkey.py
"""HotkeyListener uses injectable binders so we can simulate library failure."""
from voice.hotkey import HotkeyListener


def test_uses_primary_binder():
    calls = []
    primary_calls = []

    def primary(hotkey, callback):
        primary_calls.append(hotkey)
        return lambda: None  # unbind handle

    def fallback(hotkey, callback):
        raise AssertionError("fallback should not be called when primary succeeds")

    listener = HotkeyListener(
        hotkey="ctrl+shift+space",
        on_pressed=lambda: calls.append("pressed"),
        primary_binder=primary,
        fallback_binder=fallback,
    )
    assert listener.start() == "keyboard"
    assert primary_calls == ["ctrl+shift+space"]


def test_falls_back_when_primary_raises():
    calls = []
    primary_called = []
    fallback_called = []

    def primary(hotkey, callback):
        primary_called.append(hotkey)
        raise PermissionError("admin required")

    def fallback(hotkey, callback):
        fallback_called.append(hotkey)
        return lambda: None

    listener = HotkeyListener(
        hotkey="ctrl+shift+space",
        on_pressed=lambda: calls.append("pressed"),
        primary_binder=primary,
        fallback_binder=fallback,
    )
    assert listener.start() == "pynput"
    assert primary_called == ["ctrl+shift+space"]
    assert fallback_called == ["ctrl+shift+space"]


def test_both_fail_returns_none_and_warns(caplog):
    def primary(*a, **kw):
        raise RuntimeError("nope")

    def fallback(*a, **kw):
        raise RuntimeError("also nope")

    listener = HotkeyListener(
        hotkey="ctrl+shift+space",
        on_pressed=lambda: None,
        primary_binder=primary,
        fallback_binder=fallback,
    )
    assert listener.start() is None
```

- [ ] **Step 10.2: Run, expect failure**

Run: `pytest tests/test_voice_hotkey.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.hotkey'`

- [ ] **Step 10.3: Implement `voice/hotkey.py`**

```python
# voice/hotkey.py
"""Global hotkey listener with keyboard → pynput fallback.

Both libraries are passed in as binders so unit tests can simulate
permission errors without admin elevation.
"""
import logging
from typing import Callable

log = logging.getLogger("casper.voice.hotkey")

Binder = Callable[[str, Callable[[], None]], Callable[[], None]]


def _bind_with_keyboard(hotkey: str, on_pressed: Callable[[], None]) -> Callable[[], None]:
    import keyboard
    handle = keyboard.add_hotkey(hotkey, on_pressed)
    return lambda: keyboard.remove_hotkey(handle)


def _bind_with_pynput(hotkey: str, on_pressed: Callable[[], None]) -> Callable[[], None]:
    from pynput.keyboard import GlobalHotKeys
    listener = GlobalHotKeys({_to_pynput(hotkey): on_pressed})
    listener.start()
    return listener.stop


def _to_pynput(hotkey: str) -> str:
    # "ctrl+shift+space" -> "<ctrl>+<shift>+<space>"
    parts = hotkey.lower().split("+")
    return "+".join(f"<{p}>" for p in parts)


class HotkeyListener:
    def __init__(
        self,
        *,
        hotkey: str,
        on_pressed: Callable[[], None],
        primary_binder: Binder = _bind_with_keyboard,
        fallback_binder: Binder = _bind_with_pynput,
    ):
        self._hotkey = hotkey
        self._on_pressed = on_pressed
        self._primary = primary_binder
        self._fallback = fallback_binder
        self._unbind: Callable[[], None] | None = None

    def start(self) -> str | None:
        """Returns 'keyboard', 'pynput', or None depending on which (if any) succeeded."""
        try:
            self._unbind = self._primary(self._hotkey, self._on_pressed)
            return "keyboard"
        except Exception as e:
            log.warning("primary hotkey binder failed (%s); trying fallback", e)

        try:
            self._unbind = self._fallback(self._hotkey, self._on_pressed)
            return "pynput"
        except Exception as e:
            log.warning("fallback hotkey binder also failed (%s); continuing without PTT", e)
            return None

    def stop(self) -> None:
        if self._unbind:
            try:
                self._unbind()
            except Exception:
                log.exception("hotkey unbind failed")
            self._unbind = None
```

- [ ] **Step 10.4: Run tests, expect pass**

Run: `pytest tests/test_voice_hotkey.py -v`
Expected: 3 passed.

- [ ] **Step 10.5: Run full suite — no regression**

Run: `pytest`
Expected: all green.

- [ ] **Step 10.6: Commit**

```bash
git add voice/hotkey.py tests/test_voice_hotkey.py
git commit -m "$(cat <<'EOF'
voice: HotkeyListener with keyboard→pynput fallback, no admin required

Binders are injected so tests can simulate permission failure without
real elevation. start() returns which backend won ('keyboard', 'pynput',
or None for soft-degrade with PTT disabled). Service continues running
without PTT when both fail — wake word still works.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 11: First-run TTS-cue pre-rendering

**Goal:** On first start, pre-render the longer TTS error/ack MP3s once and cache them on disk so they don't depend on ElevenLabs being up at runtime.

**Files:**
- Create: `voice/firstrun.py`
- Create: `tests/test_voice_firstrun.py`

---

- [ ] **Step 11.1: Write the failing tests**

```python
# tests/test_voice_firstrun.py
"""ensure_tts_assets is idempotent and skips re-rendering when files exist."""
from pathlib import Path

from voice.firstrun import TTS_CUES, ensure_tts_assets


def test_renders_missing_files(tmp_path):
    calls = []
    def synth_stub(text: str):
        calls.append(text)
        yield b"\xff\xfb"  # garbage 'MP3' magic for the test
        yield b"more"

    ensure_tts_assets(out_dir=tmp_path, synth=synth_stub)
    for name in TTS_CUES:
        assert (tmp_path / f"{name}.mp3").exists()
    assert len(calls) == len(TTS_CUES)


def test_skips_existing_files(tmp_path):
    for name in TTS_CUES:
        (tmp_path / f"{name}.mp3").write_bytes(b"already here")

    calls = []
    def synth_stub(text: str):
        calls.append(text)
        yield b"x"

    ensure_tts_assets(out_dir=tmp_path, synth=synth_stub)
    assert calls == []  # no re-synthesis


def test_partial_existing_renders_only_missing(tmp_path):
    # Drop one of the cues; expect that one to be re-rendered.
    target = next(iter(TTS_CUES))
    for name in TTS_CUES:
        if name == target:
            continue
        (tmp_path / f"{name}.mp3").write_bytes(b"already here")

    calls = []
    def synth_stub(text: str):
        calls.append(text)
        yield b"x"

    ensure_tts_assets(out_dir=tmp_path, synth=synth_stub)
    assert len(calls) == 1
```

- [ ] **Step 11.2: Run, expect failure**

Run: `pytest tests/test_voice_firstrun.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.firstrun'`

- [ ] **Step 11.3: Implement `voice/firstrun.py`**

```python
# voice/firstrun.py
"""Pre-render the long TTS cues once at first start and cache to disk.

Network-down cues need to play even when network is down — so they have
to exist as files before the failure scenario arrives.
"""
import logging
from pathlib import Path
from typing import Callable, Iterable

log = logging.getLogger("casper.voice.firstrun")


# Filename stem → text to synthesize. If you add a cue, add it here.
TTS_CUES: dict[str, str] = {
    "tts_no_network": "Network's down, try again in a moment.",
    "tts_stt_failed": "Didn't catch that.",
    "tts_api_failed": "Casper's not responding, check the API service.",
    "tts_sleep_ack": "Going to sleep.",
    "tts_wake_ack": "I'm back.",
}


Synth = Callable[[str], Iterable[bytes]]


def ensure_tts_assets(*, out_dir: Path, synth: Synth) -> None:
    """Render any missing cue to {out_dir}/{name}.mp3."""
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, text in TTS_CUES.items():
        path = out_dir / f"{name}.mp3"
        if path.exists() and path.stat().st_size > 0:
            continue
        log.info("rendering %s", path.name)
        with open(path, "wb") as f:
            for chunk in synth(text):
                f.write(chunk)
```

- [ ] **Step 11.4: Run tests, expect pass**

Run: `pytest tests/test_voice_firstrun.py -v`
Expected: 3 passed.

- [ ] **Step 11.5: Run full suite — no regression**

Run: `pytest`
Expected: all green.

- [ ] **Step 11.6: Commit**

```bash
git add voice/firstrun.py tests/test_voice_firstrun.py
git commit -m "$(cat <<'EOF'
voice: first-run pre-rendering of TTS cue MP3s, idempotent per file

Five cues (network down / STT failed / API failed / sleep ack / wake ack)
synthesized once and cached on disk so they play even when ElevenLabs is
unreachable. Renders only files that are missing or zero-byte; safe to
call on every startup.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 12: Orchestrator (`voice/__main__.py`)

**Goal:** Wire everything into a runnable service. No new logic — just instantiation, event plumbing, signal handling.

**Files:**
- Create: `voice/__main__.py`
- Create: `voice/orchestrator.py` (extracted to be unit-testable)
- Create: `tests/test_voice_orchestrator.py`

Splitting the orchestration logic into `orchestrator.py` keeps `__main__.py` to dependency-construction only (which is hard to test) and the orchestration policy (which is unit-testable).

---

- [ ] **Step 12.1: Write the failing orchestrator tests**

```python
# tests/test_voice_orchestrator.py
"""Orchestrator wires components into the state machine.

We don't mock anything via patch — we hand-build minimal stand-ins for
each collaborator and feed events through. The point is to verify that
component-emitted events drive state transitions correctly.
"""
from unittest.mock import MagicMock

import pytest

from voice.state import State
from voice.orchestrator import Orchestrator


class _FakeConverse:
    """Stateful fake. Either fixed (`response_text`/`continue_`/`raise_`) or
    a `responses` list of (text, continue_) tuples consumed one per send().
    Last entry is repeated if more sends arrive than entries."""
    def __init__(self, *, response_text="ok", continue_=False, raise_=None, responses=None):
        self._fixed = (response_text, continue_)
        self._raise = raise_
        self._responses = list(responses) if responses else None
        self._idx = 0
        self.sent = []

    def send(self, message):
        self.sent.append(message)
        if self._raise:
            raise self._raise
        from voice.converse import ConverseResult
        if self._responses:
            i = min(self._idx, len(self._responses) - 1)
            self._idx += 1
            text, cont = self._responses[i]
        else:
            text, cont = self._fixed
        return ConverseResult(text=text, continue_=cont, conversation_id="x")

    def reset(self):
        pass


class _FakeRecorder:
    def __init__(self, *, audio=b"WAV", had_speech=True):
        self._audio = audio
        self._had_speech = had_speech

    def record(self):
        from voice.recorder import RecordResult
        return RecordResult(audio=self._audio, frames_captured=[], reason="silence", had_speech=self._had_speech)


class _FakeSTT:
    def __init__(self, *, text="hello"):
        self._text = text

    def transcribe(self, audio, content_type="audio/wav"):
        from voice.stt import STTResult
        return STTResult(text=self._text)


class _FakeTTS:
    def __init__(self):
        self.played = []
        self.cancelled = 0
    def play(self, chunks):
        for c in chunks:
            self.played.append(c)
    def cancel(self):
        self.cancelled += 1


class _FakeSleep:
    def __init__(self):
        self._asleep = False
    def sleep(self, *, duration_s=None):
        self._asleep = True
        return duration_s or 1800
    def wake(self):
        self._asleep = False
    def is_asleep(self):
        return self._asleep


def _orch(converse=None, stt=None, recorder=None, tts=None, sleep=None):
    return Orchestrator(
        recorder=recorder or _FakeRecorder(),
        stt=stt or _FakeSTT(),
        converse=converse or _FakeConverse(),
        tts=tts or _FakeTTS(),
        sleep=sleep or _FakeSleep(),
        synthesize=lambda text: [b"chunk1", b"chunk2"],
        play_cue=lambda name: None,
    )


def test_wake_runs_full_turn():
    converse = _FakeConverse(response_text="hi there", continue_=False)
    tts = _FakeTTS()
    orch = _orch(converse=converse, tts=tts)

    orch.on_wake()

    assert orch.state.state is State.IDLE  # ended back at IDLE after TTS_DONE_END
    assert converse.sent == ["hello"]
    assert tts.played == [b"chunk1", b"chunk2"]


def test_wake_continues_when_server_says_continue():
    # First reply continues; second ends. Loop should run two turns and settle at IDLE.
    converse = _FakeConverse(responses=[("first reply", True), ("second reply", False)])
    orch = _orch(converse=converse)

    orch.on_wake()

    assert len(converse.sent) == 2
    assert orch.state.state is State.IDLE


def test_sleep_intent_short_circuits_no_api_call():
    converse = _FakeConverse()
    stt = _FakeSTT(text="go to sleep for 5 minutes")
    sleep = _FakeSleep()
    orch = _orch(converse=converse, stt=stt, sleep=sleep)

    orch.on_wake()

    assert converse.sent == []  # never reached the API
    assert sleep.is_asleep()
    assert orch.state.state is State.ASLEEP


def test_wake_while_asleep_is_ignored():
    sleep = _FakeSleep()
    sleep.sleep(duration_s=60)
    converse = _FakeConverse()
    orch = _orch(converse=converse, sleep=sleep)

    orch.on_wake()
    assert converse.sent == []
    assert orch.state.state is State.ASLEEP


def test_hotkey_while_asleep_wakes_and_listens():
    sleep = _FakeSleep()
    sleep.sleep(duration_s=60)
    converse = _FakeConverse(response_text="ok", continue_=False)
    orch = _orch(converse=converse, sleep=sleep)

    orch.on_hotkey()
    # The state machine should have left ASLEEP via the hotkey path and run a turn.
    assert not sleep.is_asleep()
    assert converse.sent == ["hello"]


def test_api_failure_returns_to_idle_with_error_cue():
    from voice.converse import ConverseError
    cues_played = []
    converse = _FakeConverse(raise_=ConverseError("boom"))
    orch = Orchestrator(
        recorder=_FakeRecorder(),
        stt=_FakeSTT(),
        converse=converse,
        tts=_FakeTTS(),
        sleep=_FakeSleep(),
        synthesize=lambda text: [],
        play_cue=lambda name: cues_played.append(name),
    )
    orch.on_wake()
    assert orch.state.state is State.IDLE
    assert "tts_api_failed" in cues_played


def test_empty_stt_plays_error_no_api_call():
    cues_played = []
    converse = _FakeConverse()
    orch = Orchestrator(
        recorder=_FakeRecorder(),
        stt=_FakeSTT(text=""),
        converse=converse,
        tts=_FakeTTS(),
        sleep=_FakeSleep(),
        synthesize=lambda text: [],
        play_cue=lambda name: cues_played.append(name),
    )
    orch.on_wake()
    assert converse.sent == []
    assert "error" in cues_played
    assert orch.state.state is State.IDLE
```

- [ ] **Step 12.2: Run, expect failure**

Run: `pytest tests/test_voice_orchestrator.py -v`
Expected: ERROR — `ModuleNotFoundError: No module named 'voice.orchestrator'`

- [ ] **Step 12.3: Implement `voice/orchestrator.py`**

```python
# voice/orchestrator.py
"""Wires components into the state machine.

Pure policy — owns no I/O. Construct it with already-built collaborators
(recorder, stt, converse, tts, sleep, synthesize, play_cue). The entry
points (on_wake, on_hotkey) run a full turn synchronously; the caller
(voice/__main__.py) decides threading.
"""
import logging
from typing import Callable, Iterable

from voice.converse import AuthFailure, ConverseClient, ConverseError
from voice.recorder import Recorder
from voice.sleep import SleepController, parse_sleep_intent
from voice.state import Event, State, VoiceState
from voice.stt import STTClient, STTError
from voice.tts import TTSError, TTSPlayer

log = logging.getLogger("casper.voice.orchestrator")


class Orchestrator:
    def __init__(
        self,
        *,
        recorder: Recorder,
        stt: STTClient,
        converse: ConverseClient,
        tts: TTSPlayer,
        sleep: SleepController,
        synthesize: Callable[[str], Iterable[bytes]],
        play_cue: Callable[[str], None],  # e.g. "ack", "error", "tts_api_failed"
    ):
        self._recorder = recorder
        self._stt = stt
        self._converse = converse
        self._tts = tts
        self._sleep = sleep
        self._synthesize = synthesize
        self._play_cue = play_cue
        self.state = VoiceState()
        self._stop = False

    def request_stop(self) -> None:
        self._stop = True

    def should_stop(self) -> bool:
        return self._stop

    # ---- entry points called from outside threads -------------------------

    def on_wake(self) -> None:
        if self._sleep.is_asleep():
            return  # sleep-controller-level gate; wake noise ignored
        self.state.handle(Event.WAKE)
        if self.state.state is State.LISTENING:
            self._run_turn()

    def on_hotkey(self) -> None:
        # Hotkey wakes from sleep regardless of timer
        if self._sleep.is_asleep():
            self._sleep.wake()
        self.state.handle(Event.HOTKEY_PRESSED)
        if self.state.state is State.LISTENING:
            self._run_turn()

    def on_sleep_expired(self) -> None:
        self.state.handle(Event.SLEEP_EXPIRED)

    # ---- one full turn (iterative; loops while server says continue=True) -

    def _run_turn(self) -> None:
        while True:
            self._play_cue("ack")

            rec_result = self._recorder.record()
            if not rec_result.had_speech:
                self._play_cue("error")
                self.state.handle(Event.SILENCE_TIMEOUT)
                return

            try:
                stt_result = self._stt.transcribe(rec_result.audio)
            except STTError as e:
                log.warning("STT failed: %s", e)
                self._play_cue("tts_stt_failed")
                self.state.handle(Event.SILENCE_TIMEOUT)
                return

            if not stt_result.text:
                self._play_cue("error")
                self.state.handle(Event.SILENCE_TIMEOUT)
                return

            self.state.handle(Event.STT_DONE)

            # Client-side sleep intent — short-circuits before /converse.
            sleep_intent = parse_sleep_intent(stt_result.text)
            if sleep_intent is not None:
                self._play_cue("tts_sleep_ack")
                self._sleep.sleep(duration_s=sleep_intent.duration_s)
                self.state.handle(Event.SLEEP_REQUESTED)
                return

            try:
                result = self._converse.send(stt_result.text)
            except AuthFailure:
                log.error("auth failure — stopping loop; rotate MCP_PROXY_TOKEN")
                self._play_cue("error")
                self.state.handle(Event.TURN_ERROR)
                self._stop = True
                return
            except ConverseError as e:
                log.warning("/converse failed: %s", e)
                self._play_cue("tts_api_failed")
                self.state.handle(Event.TURN_ERROR)
                return

            self.state.handle(Event.RESPONSE_READY)

            try:
                self._tts.play(self._synthesize(result.text))
            except TTSError as e:
                log.warning("TTS playback failed: %s", e)
                self._play_cue("error")
                self.state.handle(Event.TURN_ERROR)
                return

            if result.continue_:
                self.state.handle(Event.TTS_DONE_CONTINUE)
                # loop and run another turn
                continue
            else:
                self.state.handle(Event.TTS_DONE_END)
                return
```

- [ ] **Step 12.4: Run orchestrator tests, expect pass**

Run: `pytest tests/test_voice_orchestrator.py -v`
Expected: 7 passed.

- [ ] **Step 12.5: Implement `voice/__main__.py` (dependency construction only)**

```python
# voice/__main__.py
"""casper-voice service entrypoint — wires real components and runs forever."""
import logging
import os
import signal
import sys
import threading
import time
import wave
from pathlib import Path
from typing import Iterable

import httpx

import logging_config
from voice.config import load_config
from voice.converse import ConverseClient
from voice.elevenlabs_shared import (
    MODEL_ID,
    OUTPUT_FORMAT,
    get_elevenlabs_client,
    resolve_voice_id,
)
from voice.firstrun import ensure_tts_assets
from voice.hotkey import HotkeyListener
from voice.mic import MicCapture, make_sounddevice_source
from voice.orchestrator import Orchestrator
from voice.recorder import Recorder
from voice.sleep import SleepController
from voice.stt import STTClient
from voice.tts import TTSPlayer, synthesize
from voice.wake import WakeListener
from voice.audio import AudioFrame

log = logging_config.setup("casper.voice", "casper-voice.log")

CUE_DIR = Path(__file__).parent / "sounds"
TTS_CACHE_DIR = Path(__file__).parent / "sounds" / "cache"
WAKE_MODEL_NAME = os.getenv("VOICE_WAKE_MODEL", "hey_jarvis")


def _play_wav_file(path: Path) -> None:
    """Synchronous fire-and-forget WAV playback via sounddevice."""
    import sounddevice as sd
    import numpy as np
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    samples = np.frombuffer(raw, dtype=np.int16)
    sd.play(samples, samplerate=sr)
    sd.wait()


def _play_mp3_file(path: Path) -> None:
    """Synchronous MP3 playback via the same code path as TTS chunks."""
    # Delegate to MP3-capable backend; reuse the TTSPlayer/AudioSink with
    # the pre-rendered file fed as one chunk.
    sink = _SounddeviceMp3Sink()
    sink.play(path.read_bytes())


class _SounddeviceMp3Sink:
    """AudioSink for MP3 chunks via miniaudio (PortAudio backend)."""
    def __init__(self):
        self._cancelled = False

    def play(self, audio: bytes) -> None:
        import miniaudio  # bundled with elevenlabs; pulls portaudio backend
        # Decode in-memory then play synchronously.
        decoded = miniaudio.decode(audio, output_format=miniaudio.SampleFormat.SIGNED16, nchannels=1, sample_rate=22050)
        import sounddevice as sd
        import numpy as np
        samples = np.frombuffer(decoded.samples, dtype=np.int16)
        sd.play(samples, samplerate=decoded.sample_rate, blocking=True)

    def cancel(self) -> None:
        import sounddevice as sd
        sd.stop()
        self._cancelled = True


def _make_play_cue(cue_dir: Path, tts_cache_dir: Path):
    """Returns a play_cue(name) function that resolves to WAV or MP3 file."""
    wav_cues = {p.stem for p in cue_dir.glob("*.wav")}

    def play(name: str) -> None:
        try:
            if name in wav_cues:
                _play_wav_file(cue_dir / f"{name}.wav")
            else:
                _play_mp3_file(tts_cache_dir / f"{name}.mp3")
        except Exception:
            log.exception("cue %s failed", name)

    return play


def main() -> None:
    cfg = load_config()
    log.info("casper-voice starting; api=%s mic=%s hotkey=%s",
             cfg.api_url, cfg.mic_device or "default", cfg.hotkey)

    # First-run TTS rendering
    ensure_tts_assets(out_dir=TTS_CACHE_DIR, synth=synthesize)

    # Boot chirp
    _play_wav_file(CUE_DIR / "boot.wav")

    # Build components
    http = httpx.Client(base_url=cfg.api_url, timeout=cfg.api_timeout_s)
    converse = ConverseClient(
        http=http,
        bearer=cfg.mcp_proxy_token,
        conversation_ttl_s=cfg.conversation_ttl_s,
    )

    elevenlabs_http = httpx.Client(base_url="https://api.elevenlabs.io", timeout=cfg.stt_timeout_s)
    api_key = os.getenv("ELEVENLABS_API_KEY")
    if not api_key:
        log.error("ELEVENLABS_API_KEY not set; cannot start")
        sys.exit(1)
    stt = STTClient(http=elevenlabs_http, api_key=api_key, timeout_s=cfg.stt_timeout_s)

    sink = _SounddeviceMp3Sink()
    tts = TTSPlayer(sink=sink)

    sleep_ctrl = SleepController(default_duration_s=cfg.sleep_default_s)

    mic_source = make_sounddevice_source(cfg.mic_device)
    mic = MicCapture(source=mic_source)

    recorder_source = _SubscribingFrameSource(mic)
    recorder = Recorder(source=recorder_source, silence_ms=cfg.silence_ms, max_utterance_s=cfg.max_utterance_s)

    wake = WakeListener(
        model_name=WAKE_MODEL_NAME,
        threshold=cfg.wake_threshold,
        threshold_during_playback=cfg.wake_threshold_during_playback,
    )

    orch = Orchestrator(
        recorder=recorder,
        stt=stt,
        converse=converse,
        tts=tts,
        sleep=sleep_ctrl,
        synthesize=synthesize,
        play_cue=_make_play_cue(CUE_DIR, TTS_CACHE_DIR),
    )

    # Hotkey -> orchestrator
    hotkey = HotkeyListener(
        hotkey=cfg.hotkey,
        on_pressed=orch.on_hotkey,
    )
    backend = hotkey.start()
    log.info("hotkey backend: %s", backend or "DISABLED")

    # Wake fanout -> orchestrator
    def on_mic_frame(frame: AudioFrame) -> None:
        # Tell wake whether we're currently playing TTS
        wake.set_playing(orch.state.state is State.RESPONDING)
        if wake.process(frame):
            # Fire in a thread so we don't block the mic reader
            threading.Thread(target=orch.on_wake, daemon=True).start()

    mic.subscribe(on_mic_frame)
    mic.start()

    # Sleep-timer-expiry pump (cheap)
    def sleep_pump() -> None:
        while not orch.should_stop():
            if not sleep_ctrl.is_asleep():
                orch.on_sleep_expired()
            time.sleep(1)

    threading.Thread(target=sleep_pump, daemon=True).start()

    # Signal handling
    def shutdown(signum, frame):
        log.info("shutdown signal %s", signum)
        orch.request_stop()
        mic.stop()
        hotkey.stop()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    log.info("casper-voice ready")
    while not orch.should_stop():
        time.sleep(0.2)


class _SubscribingFrameSource:
    """Adapter: MicCapture pushes frames; Recorder pulls.

    Maintains a small FIFO of frames captured while Recorder is consuming.
    """
    def __init__(self, mic: MicCapture):
        import queue
        self._queue: queue.Queue[AudioFrame] = queue.Queue(maxsize=200)
        self._sub_id: int | None = None
        self._mic = mic

    def _enqueue(self, frame: AudioFrame) -> None:
        try:
            self._queue.put_nowait(frame)
        except Exception:
            pass  # drop on full — recorder is far behind, nothing useful to do

    def read(self) -> AudioFrame:
        # Lazy-subscribe so we only buffer frames while a recording is active.
        # Recorder.record() calls read() in a tight loop until it returns.
        if self._sub_id is None:
            self._sub_id = self._mic.subscribe(self._enqueue)
        try:
            return self._queue.get(timeout=2)
        except Exception:
            # Timeout: synthesize a silence frame so Recorder's silence
            # counter advances and the loop doesn't deadlock.
            import numpy as np
            return AudioFrame(samples=np.zeros(480, dtype=np.int16), sample_rate=16000)


if __name__ == "__main__":
    main()
```

(No unit test for `__main__.py` — it's wiring + Windows-specific I/O. The smoke test in Task 13 exercises it.)

- [ ] **Step 12.6: Smoke-import the module**

Run: `.\.venv\Scripts\python.exe -c "import voice.orchestrator; import voice.__main__; print('ok')"`
Expected: `ok` (no import errors).

If `import voice.__main__` errors on `miniaudio`, install it: `.\.venv\Scripts\python.exe -m pip install miniaudio`, then add `miniaudio>=1.59` to `requirements.txt` and re-stage.

- [ ] **Step 12.7: Run full suite — no regression**

Run: `pytest`
Expected: all green.

- [ ] **Step 12.8: Commit**

```bash
git add voice/orchestrator.py voice/__main__.py tests/test_voice_orchestrator.py requirements.txt
git commit -m "$(cat <<'EOF'
voice: orchestrator (testable policy) + __main__ (wiring)

orchestrator.py is pure policy: takes already-built collaborators, owns
the state machine, drives one full turn per wake/hotkey. Unit-tested
exhaustively with fakes — no patching, no real I/O.

__main__.py constructs production components (httpx, sounddevice,
miniaudio decode + sounddevice playback, MicCapture fan-out, openWakeWord
listener, hotkey listener) and runs the service forever. Boot chirp on
start; signal-handled shutdown.

The _SubscribingFrameSource adapter bridges MicCapture's push model and
Recorder's pull model with a bounded queue; silence-fallback on timeout
prevents deadlock if the mic stalls mid-utterance.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 13: NSSM service registration, smoke checklist, ARCHITECTURE.md

**Goal:** Make `casper-voice` installable alongside the other 4 services. Document the smoke test. Update the architecture doc so the next reader knows Stage 2 is shipped.

**Files:**
- Modify: `install_services.ps1`
- Create: `docs/voice-smoke-test.md`
- Modify: `ARCHITECTURE.md`

---

- [ ] **Step 13.1: Add `casper-voice` to `install_services.ps1`**

Append the following entry inside the `$Services = @(...)` array, after the `CasperTunnel` block. The trailing comma on the existing `CasperTunnel` block must be added if not present, and the new block ends without a comma:

```powershell
    @{
        Name        = 'CasperVoice'
        Description = 'Casper hands-free voice loop on the Lenovo'
        Exe         = $VENV_PY
        Args        = '-m voice'
        Env         = @{}
    }
```

(`-m voice` resolves to `voice/__main__.py` via Python's `-m` flag.)

- [ ] **Step 13.2: Sanity-check the script syntax (do not execute)**

Run: `powershell -NoProfile -Command "& { . { Get-Content install_services.ps1 -Raw | Invoke-Expression } } 2>&1 | Select-Object -First 1"`

Better: simply parse it:

```powershell
$tokens = $null; $errors = $null
[void][System.Management.Automation.Language.Parser]::ParseFile("install_services.ps1", [ref]$tokens, [ref]$errors)
$errors
```

Expected: no parse errors (empty `$errors`).

Do NOT run `install_services.ps1` from this plan step — that requires elevated PowerShell and is a manual step.

- [ ] **Step 13.3: Write the smoke-test checklist**

Create `docs/voice-smoke-test.md`:

```markdown
# Casper Voice — manual smoke test

Run after install or any voice-related upgrade. Hardware-dependent steps
cannot be CI'd.

## Prerequisites

- `MCP_PROXY_TOKEN`, `ELEVENLABS_API_KEY`, `VOICE_ID` set in `.env`
- Lenovo microphone working in Windows Sound settings
- Lenovo speakers audible
- Casper API service (`Casper`) running and healthy: `curl http://127.0.0.1:8000/health` returns 200

## Install

In an elevated PowerShell:
```
cd C:\Users\shash\Documents\casper
.\install_services.ps1
```

Expected: `CasperVoice` appears in the status table at the bottom, status `Running`.

## Smoke steps

| # | Action | Expected |
|---|---|---|
| 1 | `Get-Service CasperVoice` | Status: Running |
| 2 | Listen for the boot chirp (rising 3-note arpeggio) | Heard within ~5s of service start |
| 3 | Say: "Hey Jarvis, what time is it?" (substitute the configured wake word if changed) | Ack chirp → Casper response audible within ~3-4s |
| 4 | Within 5 min: "Hey Jarvis, what about tomorrow?" | Treated as follow-up (Casper response references prior turn) |
| 5 | During a long response, say: "Hey Jarvis, stop" | TTS cuts off mid-sentence; loop captures the new utterance |
| 6 | "Hey Jarvis, sleep for one minute" | Sleep-ack TTS plays; wake words ignored; after ~60s loop is responsive again |
| 7 | Press Ctrl+Shift+Space | Ack chirp without saying the wake word |
| 8 | Disconnect WAN, then say: "Hey Jarvis, hello" | `tts_no_network.mp3` plays ("Network's down...") |

## Logs

- `C:\Users\shash\Documents\casper\logs\service-CasperVoice.stdout.log`
- `C:\Users\shash\Documents\casper\logs\service-CasperVoice.stderr.log`
- `C:\Users\shash\Documents\casper\logs\casper-voice.log` (app log via logging_config)

## Common failures

| Symptom | Likely cause | Fix |
|---|---|---|
| Service won't start | `ELEVENLABS_API_KEY` not set in service env | Add to .env (loaded via python-dotenv? if not, set in NSSM `AppEnvironmentExtra`) |
| Wake word never fires | Mic too distant, threshold too high | Move closer; lower `VOICE_WAKE_THRESHOLD` |
| Wake fires constantly | Threshold too low or noisy environment | Raise `VOICE_WAKE_THRESHOLD` to ~0.7 |
| Loud feedback loop when Casper speaks | Echo-gate too lax | Raise `VOICE_WAKE_THRESHOLD_DURING_PLAYBACK` to ~0.9 |
| Hotkey doesn't work | `keyboard` needs admin; `pynput` fell back | Run service as admin OR live with wake-only |
| 401 in logs, loop stops | `MCP_PROXY_TOKEN` mismatch (rotation) | Re-set token to match the proxy; restart service |
```

- [ ] **Step 13.4: Update `ARCHITECTURE.md`**

Two edits:

1. In the NSSM services list (around line 147-150), add a fifth bullet:

```markdown
- casper-voice (voice loop) on the Lenovo, no port — owns mic + speakers, posts to :8000
```

2. In the Phase 2 roadmap (around line 226), replace the existing Stage 2 bullet:

Find:
```markdown
- Voice training, Stage 2 — voice loop on Lenovo (Part B)
```

Replace with:
```markdown
- ✅ Phase 2A.6: Voice training, Stage 2 — hands-free voice loop on Lenovo (`casper-voice` service, openWakeWord + ElevenLabs STT/TTS, /converse client)
```

Confirm the exact text matches before editing (line numbers may have drifted slightly).

- [ ] **Step 13.5: Run the full suite one last time**

Run: `pytest`
Expected: all green. Total should be original 31 + 4 (config) + 7 (converse) + 10 (sleep) + 17 (state) + 4 (recorder) + 4 (wake, may skip without fixtures) + 4 (stt) + 3 (tts) + 3 (mic) + 3 (hotkey) + 3 (firstrun) + 7 (orchestrator) = ~96 tests.

- [ ] **Step 13.6: Commit (final)**

```bash
git add install_services.ps1 docs/voice-smoke-test.md ARCHITECTURE.md
git commit -m "$(cat <<'EOF'
voice: NSSM service registration + smoke checklist + architecture update

CasperVoice added to install_services.ps1 (5th service, no port, owns
mic/speakers, posts to :8000). Smoke-test checklist documents the
hardware-dependent verification path with audio cues, log paths, and a
common-failures table. ARCHITECTURE.md marks Stage 2 shipped.

Token-rotation note carries over: when the paused MCP_PROXY_TOKEN
rotation completes, CasperVoice is the fourth consumer to flip together
with Friday, the simple Shortcut, and the new conversation Shortcut.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

- [ ] **Step 13.7: Manual deployment (out of plan scope; user-driven)**

Document for the user, do NOT execute automatically:

```
Run in elevated PowerShell:
    cd C:\Users\shash\Documents\casper
    .\install_services.ps1

Then walk through docs/voice-smoke-test.md.
```

---

## Plan complete

Final test count target: original 31 + ~65 new = ~96 tests, all green. All commits incremental, each leaving the tree green.

Total tasks: 13. Per-task time estimate (rough): Tasks 1-4 (~20 min each), Tasks 5-11 (~30-40 min each), Task 12 (~60 min, biggest wiring), Task 13 (~20 min including manual smoke).
