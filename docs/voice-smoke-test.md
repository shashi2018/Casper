# Casper Voice — manual smoke test

Run after install or any voice-related upgrade. Hardware-dependent steps
cannot be CI'd.

## Prerequisites

- `MCP_PROXY_TOKEN`, `ELEVENLABS_API_KEY`, `VOICE_ID` set in `.env`
- Lenovo microphone working in Windows Sound settings
- Lenovo speakers audible
- Casper API service (`Casper`) running and healthy: `curl http://127.0.0.1:8000/health` returns 200
- openWakeWord model downloaded once on the Lenovo:
  ```
  .\.venv\Scripts\python.exe -c "from openwakeword.utils import download_models; download_models(['hey_jarvis'])"
  ```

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

## Custom wake word rollout

Follow these steps to graduate from the `hey_jarvis` stand-in to the trained
`hey_casper` model.

### 1. Drop the model file

```
voice/models/hey_casper.onnx
```

No restart needed yet — just confirm the file is there.

### 2. Enable dual-model mode

Add to `.env`:

```
VOICE_WAKE_MODELS=hey_jarvis,hey_casper
VOICE_WAKE_THRESHOLD_HEY_CASPER=0.5
```

Restart the service:

```powershell
Restart-Service CasperVoice
```

Both models are now active.  The service banner will read
`models:[hey_jarvis | hey_casper]`.

### 3. Record fixtures and run tests

```powershell
.\.venv\Scripts\python.exe tools/record_fixtures.py
pytest tests/test_voice_wake.py -v
```

Expected: `jarvis` pair and `casper` pair both green.

### 4. Calibrate the hey_casper threshold

Enable debug scoring:

```
VOICE_DEBUG_WAKE=1
```

Restart, then say "Hey Casper" 10 times at varied distance and volume.
Check the log for lines like:

```
wake score [hey_casper]: 0.61 (threshold 0.5)
```

Record the observed score range.  Set
`VOICE_WAKE_THRESHOLD_HEY_CASPER` just below the lowest reliable-hit score.
Typical starting point: **0.45**.

### 5. Dual-model observation week

Leave both phrases active.  Watch debug logs for
`wake score [hey_casper]` lines during normal computer use (false positives
from background speech or media).  Raise the threshold if false positives
appear.

### 6. Retire hey_jarvis

Once hey_casper is stable:

1. Update `.env`:
   ```
   VOICE_WAKE_MODELS=hey_casper
   ```
2. Remove `VOICE_WAKE_THRESHOLD_HEY_JARVIS` if set.
3. Restart the service.  Banner will read `models:[hey_casper]`.
4. Update smoke-test step 3 to say "Hey Casper, what time is it?"

---

## Common failures

| Symptom | Likely cause | Fix |
|---|---|---|
| Service won't start | `ELEVENLABS_API_KEY` not set in service env | Add to .env (loaded via python-dotenv? if not, set in NSSM `AppEnvironmentExtra`) |
| Wake word never fires | Mic too distant, threshold too high | Move closer; lower `VOICE_WAKE_THRESHOLD` |
| Wake fires constantly | Threshold too low or noisy environment | Raise `VOICE_WAKE_THRESHOLD` to ~0.7 |
| Loud feedback loop when Casper speaks | Echo-gate too lax | Raise `VOICE_WAKE_THRESHOLD_DURING_PLAYBACK` to ~0.9 |
| Hotkey doesn't work | `keyboard` needs admin; `pynput` fell back | Run service as admin OR live with wake-only |
| 401 in logs, loop stops | `MCP_PROXY_TOKEN` mismatch (rotation) | Re-set token to match the proxy; restart service |
