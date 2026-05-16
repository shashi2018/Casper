# Stage 2 — Voice loop on the Lenovo (design)

**Date:** 2026-05-16
**Status:** Approved design, pending implementation plan
**Predecessor:** Stage 1 named-memory layer (commit `fa6c389`, shipped 2026-05-15)
**Project:** Casper 1.0 (Python/FastAPI, `C:\Users\shash\Documents\casper`)

## Purpose

Add a hands-free voice surface on the Lenovo that already hosts Casper, so the user can talk to Casper at the desk without picking up the phone. Side-by-side with iPhone Shortcuts, not a replacement — both surfaces converge on the existing `/converse` backend.

## Settled requirements

| Decision | Choice | Why |
|---|---|---|
| Target UX | Hands-free at desk (always-listening with wake word) | The user is at the Lenovo daily; reaching for the phone breaks flow. |
| Wake-word engine | Local — openWakeWord ("Hey Casper") | <5% CPU continuously; no license risk; audio never leaves the machine during idle. |
| Speech-to-text | Cloud — ElevenLabs Speech-to-Text | Lenovo (i7-5600U, no GPU) can't do real-time Whisper at usable quality. Cloud STT ~1-2s post-utterance, ~$0.30/mo at expected use, single vendor with existing TTS. |
| Text-to-speech | Cloud — ElevenLabs streaming (already in use) | Reuses existing `tts.py` ElevenLabs client. |
| Conversation continuity | Yes — `conversation_id` persisted within 5-min server-side TTL | "And tomorrow?" follow-ups work naturally. |
| Barge-in | Yes — wake-word during TTS playback cancels playback and re-enters LISTENING | Required for fluent back-and-forth. |
| Sleep / mute | Yes — verbal "sleep for N min" + timer | User wants explicit hands-off windows. |
| PTT fallback | Yes — global hotkey `Ctrl+Shift+Space` | Backup for wake-word misfires or quiet rooms. |
| Host topology | New 5th NSSM service `casper-voice` | Matches existing 4-service pattern; isolates failure; restarts independently. |
| Backend integration | HTTP `POST /converse` (same endpoint as the iPhone) | No new API surface; phone path is bit-for-bit unchanged. |

## Architecture

A new fifth NSSM-managed Windows service, `casper-voice`, runs alongside the four existing services. It owns all audio hardware and acts as a `/converse` client.

```
┌────────────────────────────────────────────────────────────────────┐
│  Lenovo (Windows, NSSM services)                                   │
│                                                                    │
│  casper-api (main.py)  ◄──── HTTP /converse ────┐                  │
│  casper-mcp-proxy                               │                  │
│  casper-workspace-mcp                           │                  │
│  casper-friday                                  │                  │
│                                                 │                  │
│  casper-voice (NEW, voice_loop.py) ─────────────┘                  │
│      │                                                             │
│      ├─ owns: microphone, speakers, global hotkey                  │
│      ├─ uses: openWakeWord, ElevenLabs STT, ElevenLabs TTS,        │
│      │         sounddevice (audio I/O)                             │
│      └─ posts to: http://127.0.0.1:8000/converse                   │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘

iPhone Shortcuts ────HTTPS────► same /converse endpoint (unchanged)
```

**Properties:**
- `casper-voice` crash ≠ Casper outage. API stays up; phone still works; restart the voice service alone.
- `conversation_id` is owned per-surface — the Lenovo loop maintains its own, separate from the phone's.
- No new endpoints on the API. The `/converse` contract (`{response, continue, conversation_id}`) is sufficient.

## Components

A small Python package `voice/` inside the repo. Each module has one job:

```
voice/
├── __main__.py          # entrypoint — boots the service, owns the state machine
├── state.py             # VoiceLoop state machine (IDLE/LISTENING/THINKING/RESPONDING/ASLEEP)
├── mic.py               # MicCapture — single sounddevice input stream, fans out frames
├── wake.py              # WakeListener — openWakeWord on mic frames, emits wake events
├── recorder.py          # Recorder — captures utterance until silence/timeout/max-duration
├── stt.py               # STTClient — ElevenLabs Speech-to-Text wrapper
├── tts.py               # TTSPlayer — ElevenLabs TTS streaming → speakers; supports cancel()
├── converse.py          # ConverseClient — POST /converse; owns conversation_id + 5-min TTL
├── hotkey.py            # HotkeyListener — global PTT hotkey (Ctrl+Shift+Space)
├── sleep.py             # SleepController — awake/asleep flag + timer
└── config.py            # env-var settings (mic device, hotkey binding, sleep duration, thresholds)
```

**Boundary notes:**

- **`MicCapture` is the single owner of the input device.** `WakeListener` and `Recorder` both subscribe; they never open their own streams. Avoids Windows device-contention bugs.
- **`TTSPlayer` exposes `cancel()`.** Barge-in needs synchronous in-flight cancellation.
- **`ConverseClient` owns `conversation_id` lifetime.** Continuity rule: re-send the last `conversation_id` if the last turn was <5 min ago; otherwise omit it and let the server allocate a new one.
- **`SleepController` gates state transitions, not events.** Wake events still fire freely; the state machine ignores them while asleep. Only `HotkeyListener` (PTT) and timer expiry exit ASLEEP.
- **`hotkey.py`** uses the `keyboard` package; falls back to `pynput` if `keyboard` requires admin elevation. Same downstream pipeline as a wake event.

**Reuse:** the existing repo-root `tts.py` already wraps ElevenLabs streaming for the API's phone responses. Extract the streaming call into a tiny shared helper; both `voice/tts.py` and the existing `tts.py` use it. No duplicate SDK calls; existing callers untouched.

## Data flow & state machine

Five states. Transitions driven by wake events, hotkey, STT/TTS completion, sleep timer, and the `continue` flag from `/converse`.

```
                  ┌───────────────────────────────────────┐
                  │                                       │
   ┌────────►   IDLE   ◄── TTS finished + continue=false ─┤
   │              │                                       │
   │        wake │ or PTT hotkey                          │
   │              ▼                                       │
   │         LISTENING ───── STT done ────► THINKING ─────┤
   │              │                            │          │
   │       silence│timeout                     │ TTS      │
   │              │                            ▼          │
   │              ▼                       RESPONDING      │
   │            IDLE                            │         │
   │                                            │         │
   │                          wake (barge-in) ──┤         │
   │                                            ▼         │
   │                                       LISTENING ◄────┘
   │
   │                          ┌────► ASLEEP
   └── timer expiry ──────────┘  ▲
        or PTT                   │
                          "sleep N min" said
```

**Happy path:**

1. **IDLE.** `MicCapture` streams 16kHz frames; `WakeListener` consumes. ~3-5% CPU.
2. **Wake fires** → state = LISTENING. `Recorder` subscribes to `MicCapture`. Short `ack.wav` chirp.
3. **LISTENING.** Recorder captures until 800ms post-speech silence, 15s hard cap, or PTT release.
4. **STT.** Recorded WAV → `STTClient.transcribe()` → text. State = THINKING.
5. **`/converse` POST.** `ConverseClient` sends `{message, conversation_id?}`. Stores returned `conversation_id` + timestamp.
6. **RESPONDING.** `TTSPlayer.play(response)` streams to speakers. `WakeListener` re-armed (barge-in enabled).
7. **TTS done.** `continue=true` → LISTENING (skip wake, open mic for follow-up). `continue=false` → IDLE.

**Variants:**

- **Barge-in.** Wake during RESPONDING → `TTSPlayer.cancel()` → LISTENING. Interrupted response discarded; `conversation_id` preserved (server already logged the turn).
- **Sleep command.** Detected **client-side** by the voice loop before the transcript is forwarded to `/converse`. After STT returns, `SleepController.parse_intent(text)` matches a small grammar (`"sleep"|"go to sleep"|"mute"` + optional `for N (minutes|hours)`); on match, the loop short-circuits — plays a pre-rendered ack ("Going to sleep for one hour"), enters ASLEEP for the parsed duration, and does **not** call `/converse`. Default duration if none given: 30 min. Keeps the sleep concern fully inside `casper-voice` — no API change, no impact on the iPhone path.
- **Wake from sleep.** PTT hotkey or timer expiry → IDLE.
- **PTT.** Hotkey from any non-RESPONDING state = wake event. From RESPONDING = barge-in. From ASLEEP = wake + immediate LISTENING.

**Self-feedback hazard:** during RESPONDING with barge-in armed, speakers play TTS into the room the mic listens to. openWakeWord could hear "Hey Casper" if Casper says it in its own response.

Mitigations (stacked):
1. **Software echo gate** — `WakeListener` is told "we are playing audio"; threshold for triggering rises (configurable, default 0.5 → 0.7) during playback.
2. **Phrase filter** — voice-mode prompt rule: "never say 'Hey Casper' in responses."

Hardware echo cancellation is out of scope for v1.

## Error handling

The user can't watch logs while speaking. Failure feedback must be **audible** or it doesn't exist.

**Three layers:**

1. **Audio cues** (always work, no network required) — short WAVs bundled in the package:
   - `ack.wav` — soft chirp on wake
   - `error.wav` — descending two-tone buzz on any failure
   - `boot.wav` — distinctive chirp on service startup (so user knows it came back after a crash)

2. **TTS error messages** (when speaker works but downstream fails) — pre-rendered MP3s cached on disk so they don't depend on ElevenLabs being up:
   - `tts_no_network.mp3` — "Network's down, try again in a moment"
   - `tts_stt_failed.mp3` — "Didn't catch that"
   - `tts_api_failed.mp3` — "Casper's not responding, check the API service"
   - `tts_sleep_ack.mp3` — "Going to sleep" (generic; the parsed duration drives the timer, not the ack wording)
   - `tts_wake_ack.mp3` — "I'm back" (played on exit from ASLEEP)
   Generated once at first run, then served from disk.

3. **Per-failure handling:**

| Failure | Detection | Response | State after |
|---|---|---|---|
| Mic device gone | `sounddevice` raises on stream open | `error.wav` once, log, retry every 30s | IDLE (degraded) |
| Speaker device gone | `sounddevice` raises on playback | log only | continue silent |
| ElevenLabs STT 5xx / timeout (3s) | HTTP error / asyncio timeout | `tts_stt_failed.mp3` | IDLE |
| ElevenLabs STT returns empty | post-call check | `error.wav` (user knows they fumbled) | IDLE |
| `/converse` 5xx / timeout (10s) | HTTP error / asyncio timeout | `tts_api_failed.mp3` | IDLE |
| `/converse` 401/403 | HTTP status | `error.wav`, log loud, **stop loop** | requires manual fix |
| ElevenLabs TTS fails mid-stream | streaming exception | abort playback, `error.wav` | IDLE |
| Hotkey registration fails | `keyboard` raises on bind | log warning, continue without PTT | IDLE (degraded) |
| Network entirely down | every cloud call fails | one `tts_no_network.mp3`, suppress further "no network" for 60s | IDLE |

**Crash & restart:**
- NSSM configured like the other 4 services: 5s restart delay, 10s throttle.
- `boot.wav` on startup; conversation state not persisted (5-min server TTL means mid-conversation crashes just start fresh next wake).

**Token-rotation dependency:** when the paused bearer rotation completes, `casper-voice` becomes the **fourth consumer** of `MCP_PROXY_TOKEN` (alongside Friday, the simple Shortcut, and the new conversation Shortcut). It must be added to that cutover list — leaving it on the old bearer would silently 401 every wake event.

## Testing

Strategy: heavily unit-test the deterministic parts; smoke-test the hardware/cloud ends manually.

**Unit tests (pytest, matching the existing `tests/` pattern):**

- **`state.py`** — every transition in the diagram. ~15 cases.
- **`converse.py`** — `httpx.MockTransport`: `conversation_id` persistence within TTL, drop after TTL, 5xx/timeout, 401 → stop. ~6 cases.
- **`sleep.py`** — injected clock: enter/exit, timer expiry, PTT-from-sleep. ~4 cases.
- **`recorder.py`** — silence detection over rolling energy window, hard cap. Numpy array fixtures. ~4 cases.
- **`wake.py`** — pre-recorded WAV fixtures: "Hey Casper" fires above threshold; ambient noise doesn't; Casper's own TTS doesn't (with echo gate engaged). Fixtures in `tests/voice_fixtures/`. ~6 cases.

**Injectable seams (no `unittest.mock.patch` on libraries):**
- `sounddevice` abstracted behind `AudioSource` / `AudioSink` in `mic.py` and `tts.py`. Production: real device. Tests: in-memory numpy buffers.
- ElevenLabs STT/TTS and `/converse`: mocked via `httpx.MockTransport`.

**Out of unit suite (hardware/cloud, can't run in CI):**
- Actual microphone capture
- Actual ElevenLabs round-trip
- Actual hotkey binding (Windows-specific, foreground session)

**Manual smoke checklist** (`docs/voice-smoke-test.md`, run after install/upgrade):
1. `nssm status casper-voice` → `SERVICE_RUNNING`; boot chirp audible.
2. "Hey Casper, what time is it" → ack chirp → response within ~3s.
3. Within 5 min: "Hey Casper, what about tomorrow?" → handled as follow-up.
4. During a long response: "Hey Casper, stop" → TTS cuts off, new utterance captured.
5. "Hey Casper, sleep for one minute" → ack, wake words ignored, resume after 1 min.
6. `Ctrl+Shift+Space` → ack chirp without saying wake word.
7. Disconnect WAN → "Hey Casper, hello" → `tts_no_network.mp3` plays.

**Target:** ~35 new pytest cases on top of the existing 31 (post-Stage-1). All green before merge.

## Out of scope (v1)

- Hardware echo cancellation
- Multi-mic arrays / far-field
- Voice biometrics / user identification
- Cross-surface conversation sharing (phone and Lenovo each have their own `conversation_id`)
- Casper 2.0 port (deferred until v1 proves out on 1.0, per the dual-track convention)
- Replacing iPhone Shortcuts (explicitly scoped as side-by-side)

## Open questions

None blocking. Implementation-time details:
- **Wake word literal.** openWakeWord ships with preset models (`alexa`, `hey_jarvis`, `hey_mycroft`, `hey_rhasspy`). A true "Hey Casper" custom model requires training (hundreds of utterance samples through their pipeline). v1 may ship with `hey_jarvis` as a placeholder and revisit custom training as a follow-up — the state machine and architecture are unchanged either way.
- **ElevenLabs STT model selection** (which Speech-to-Text model variant) — pick at implementation based on latency vs. accuracy measured against the actual mic/room.
- **Ack/error tone shapes** — pick during implementation; cheap to iterate.

## Files touched (anticipated)

New:
- `voice/__main__.py`, `voice/state.py`, `voice/mic.py`, `voice/wake.py`, `voice/recorder.py`, `voice/stt.py`, `voice/tts.py`, `voice/converse.py`, `voice/hotkey.py`, `voice/sleep.py`, `voice/config.py`
- `voice/sounds/ack.wav`, `voice/sounds/error.wav`, `voice/sounds/boot.wav`
- `tests/test_voice_state.py`, `tests/test_voice_converse.py`, `tests/test_voice_sleep.py`, `tests/test_voice_recorder.py`, `tests/test_voice_wake.py`
- `tests/voice_fixtures/` (WAV samples)
- `docs/voice-smoke-test.md`

Modified:
- `tts.py` (extract shared ElevenLabs streaming helper)
- `install_services.ps1` (add NSSM service registration for `casper-voice`)
- `requirements.txt` (add: `openwakeword`, `sounddevice`, `keyboard`, optional `pynput`)
- `ARCHITECTURE.md` (update Phase 2 — mark Stage 2 in progress; add voice service to NSSM list)
