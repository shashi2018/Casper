# Voice fixtures

Recorded on the Lenovo for openWakeWord regression coverage. Each file is
16kHz mono int16 PCM, ≤3 seconds.

- `wake_positive.wav` — user clearly speaks "Hey Jarvis"
- `wake_negative_speech.wav` — user speaks unrelated content
- `wake_negative_silence.wav` — ambient room noise, no speech

If the v1 wake word changes (e.g., when a custom "Hey Casper" model is
trained), regenerate `wake_positive.wav` accordingly.

These files are NOT generated automatically — capture them manually with
a 16kHz mono mic on the actual deployment hardware. Until they exist,
the tests in tests/test_voice_wake.py will be SKIPPED.
