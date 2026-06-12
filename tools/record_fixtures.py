"""Interactive fixture recorder for openWakeWord regression tests.

Records the WAV files that tests/voice_fixtures/ requires, using the same
mic resolution as the voice loop (VOICE_MIC_DEVICE, 16kHz mono int16).

Usage:
    python tools/record_fixtures.py

Each fixture is recorded interactively with a countdown, played back for
confirmation, and written only when you approve.  Re-record and skip are
available at each step.

Fixtures produced:
  wake_positive_jarvis.wav  — say "hey jarvis"   (keeps hey_jarvis testable)
  wake_positive.wav         — say "hey casper"   (custom model positive)
  wake_negative_speech.wav  — say any unrelated sentence
  wake_negative_silence.wav — 3 s of room tone, no speech
"""
import os
import sys
import time
import wave
from pathlib import Path

# Resolve project root from this file's location (tools/ → parent)
ROOT = Path(__file__).resolve().parent.parent
FIXTURES_DIR = ROOT / "tests" / "voice_fixtures"

SAMPLE_RATE = 16000
CHANNELS = 1
DTYPE = "int16"
CHUNK_FRAMES = 480  # 30ms @ 16kHz


def _load_dotenv() -> None:
    try:
        from dotenv import load_dotenv
        load_dotenv(ROOT / ".env")
    except ImportError:
        pass


def _resolve_mic(sd) -> int | None:
    raw = os.getenv("VOICE_MIC_DEVICE")
    if not raw:
        return None
    # Try as integer index first, then as name substring
    try:
        return int(raw)
    except ValueError:
        pass
    for i, d in enumerate(sd.query_devices()):
        if raw.lower() in d["name"].lower() and d["max_input_channels"] > 0:
            return i
    print(f"[warn] VOICE_MIC_DEVICE={raw!r} not found; using system default mic")
    return None


def _beep(sd, np, count: int = 3) -> None:
    """Play `count` short 880Hz beeps as countdown."""
    sr = 22050
    t = np.linspace(0, 0.1, int(sr * 0.1), endpoint=False)
    tone = (np.sin(2 * np.pi * 880 * t) * 16000).astype(np.int16)
    silence = np.zeros(int(sr * 0.15), dtype=np.int16)
    for i in range(count):
        if i > 0:
            sd.play(silence, samplerate=sr)
            sd.wait()
        sd.play(tone, samplerate=sr)
        sd.wait()


def _record(sd, np, duration_s: float, device: int | None) -> "np.ndarray":
    frames = int(SAMPLE_RATE * duration_s)
    audio = sd.rec(
        frames,
        samplerate=SAMPLE_RATE,
        channels=CHANNELS,
        dtype=DTYPE,
        device=device,
    )
    sd.wait()
    return audio.flatten()


def _play_back(sd, np, samples: "np.ndarray") -> None:
    sd.play(samples, samplerate=SAMPLE_RATE)
    sd.wait()


def _write_wav(path: Path, samples: "np.ndarray") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(CHANNELS)
        wf.setsampwidth(2)  # int16 = 2 bytes
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(samples.tobytes())


def _ask(prompt: str, options: str) -> str:
    """Prompt until the user enters one of the accepted single-char options."""
    options_lower = options.lower()
    while True:
        raw = input(f"{prompt} [{options}]: ").strip().lower()
        if raw and raw[0] in options_lower:
            return raw[0]
        print(f"  Please enter one of: {options}")


FIXTURES = [
    {
        "filename": "wake_positive_jarvis.wav",
        "prompt": 'Say "hey jarvis" clearly after the beeps',
        "duration_s": 2.5,
    },
    {
        "filename": "wake_positive.wav",
        "prompt": 'Say "hey casper" clearly after the beeps',
        "duration_s": 2.5,
    },
    {
        "filename": "wake_negative_speech.wav",
        "prompt": "Say any unrelated sentence (e.g. 'the weather looks nice today')",
        "duration_s": 3.0,
    },
    {
        "filename": "wake_negative_silence.wav",
        "prompt": "Stay quiet — recording ambient room tone",
        "duration_s": 3.0,
    },
]


def record_fixture(sd, np, fixture: dict, device: int | None) -> None:
    filename = fixture["filename"]
    dest = FIXTURES_DIR / filename
    print(f"\n{'='*60}")
    print(f"  Recording: {filename}")
    print(f"  Instruction: {fixture['prompt']}")
    print(f"  Duration: {fixture['duration_s']}s")
    if dest.exists():
        print(f"  [exists — will overwrite if you keep the recording]")
    print()

    while True:
        print("  Get ready … beeping in 1s")
        time.sleep(1.0)
        _beep(sd, np, count=3)
        print("  Recording…")
        samples = _record(sd, np, fixture["duration_s"], device)
        print("  Done. Playing back…")
        _play_back(sd, np, samples)

        choice = _ask("  Keep this recording? (k=keep, r=redo, s=skip)", "krs")
        if choice == "k":
            _write_wav(dest, samples)
            print(f"  Saved → {dest}")
            return
        elif choice == "r":
            print("  Re-recording…")
        else:
            print("  Skipped.")
            return


def main() -> None:
    _load_dotenv()

    try:
        import sounddevice as sd
        import numpy as np
    except ImportError:
        print("sounddevice and numpy are required. Install with: pip install sounddevice numpy")
        sys.exit(1)

    device = _resolve_mic(sd)
    print(f"Mic device: {device if device is not None else 'system default'}")
    print(f"Output dir: {FIXTURES_DIR}")
    print()
    print("This tool records the voice fixtures needed for openWakeWord regression tests.")
    print("You will be guided through each fixture with a 3-beep countdown.")
    print()

    for fixture in FIXTURES:
        try:
            record_fixture(sd, np, fixture, device)
        except KeyboardInterrupt:
            print("\n\nInterrupted. Fixtures recorded so far are saved.")
            return

    print("\nAll done! Run the test suite:")
    print("  pytest tests/test_voice_wake.py -v")


if __name__ == "__main__":
    main()
