# Voice fixtures

Recorded on the Lenovo for openWakeWord regression coverage. Each file is
16kHz mono int16 PCM, ≤3 seconds.

| File | Content | Model |
|------|---------|-------|
| `wake_positive_jarvis.wav` | "Hey Jarvis" | hey_jarvis (pretrained) |
| `wake_positive.wav` | "Hey Casper" | hey_casper (custom) |
| `wake_negative_speech.wav` | Unrelated sentence | both |
| `wake_negative_silence.wav` | Ambient room tone, no speech | both |

Tests in `tests/test_voice_wake.py` skip **per pair** — if a fixture or its
corresponding model file is absent the pair is skipped, not the whole suite.
This means hey_jarvis tests pass today and hey_casper tests activate
automatically once both `voice/models/hey_casper.onnx` and
`wake_positive.wav` exist.

## Recording

Use the interactive helper — it applies the same mic settings as the live
voice loop:

```powershell
.\.venv\Scripts\python.exe tools/record_fixtures.py
```

These files are NOT committed to git.  Re-record on new hardware or after
a mic change.
