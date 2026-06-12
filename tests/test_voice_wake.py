"""WakeListener — fixture-driven openWakeWord regression coverage.

Parametrized over (model_spec, fixture) pairs so both hey_jarvis and
hey_casper can be tested independently.  Each pair skips automatically
when its fixture WAV or model file is absent — jarvis tests pass today,
casper tests activate once both hey_casper.onnx and wake_positive.wav exist.
"""
import wave
from pathlib import Path

import numpy as np
import pytest

from voice.audio import AudioFrame
from voice.wake import MODELS_DIR, WakeListener, resolve_model_spec

FIXTURE_DIR = Path(__file__).parent / "voice_fixtures"
FRAME_SAMPLES = 480  # 30ms @ 16kHz

# (model_spec, positive_fixture)
_POSITIVE_PAIRS = [
    pytest.param("hey_jarvis", "wake_positive_jarvis.wav", id="jarvis"),
    pytest.param("hey_casper", "wake_positive.wav", id="casper"),
]


def _load_fixture(name: str) -> list[AudioFrame]:
    path = FIXTURE_DIR / name
    if not path.exists():
        pytest.skip(f"fixture missing: {path}")
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    samples = np.frombuffer(raw, dtype=np.int16)
    frames = []
    for i in range(0, len(samples) - FRAME_SAMPLES + 1, FRAME_SAMPLES):
        chunk = samples[i : i + FRAME_SAMPLES]
        frames.append(AudioFrame(samples=chunk, sample_rate=sr))
    return frames


def _resolve_or_skip(model_spec: str) -> tuple[str, str]:
    """Return (oww_arg, model_key) or pytest.skip() if model unavailable."""
    resolved = resolve_model_spec(model_spec)
    if resolved is None:
        pytest.skip(f"model not available: {model_spec}")
    return resolved


def _feed(listener: WakeListener, frames: list[AudioFrame]) -> bool:
    for f in frames:
        if listener.process(f):
            return True
    return False


@pytest.mark.parametrize("model_spec,fixture_name", _POSITIVE_PAIRS)
def test_wake_positive_fires(model_spec, fixture_name):
    # Fixture check first — gives cleaner skip message if both are missing.
    frames = _load_fixture(fixture_name)
    oww_arg, key = _resolve_or_skip(model_spec)
    listener = WakeListener(
        wakeword_models=[oww_arg],
        model_keys=[key],
        thresholds={key: 0.5},
        threshold_during_playback=0.7,
    )
    assert _feed(listener, frames), f"expected {model_spec} fixture to trigger wake word"


@pytest.mark.parametrize("model_spec,fixture_name", _POSITIVE_PAIRS)
def test_higher_threshold_during_playback_suppresses_positive(model_spec, fixture_name):
    """The same audio that fires at threshold=0.5 must not fire at threshold=0.95."""
    frames = _load_fixture(fixture_name)
    oww_arg, key = _resolve_or_skip(model_spec)

    listener_normal = WakeListener(
        wakeword_models=[oww_arg],
        model_keys=[key],
        thresholds={key: 0.5},
        threshold_during_playback=0.95,
    )
    listener_normal.set_playing(False)
    assert _feed(listener_normal, frames)

    listener_playing = WakeListener(
        wakeword_models=[oww_arg],
        model_keys=[key],
        thresholds={key: 0.5},
        threshold_during_playback=0.95,
    )
    listener_playing.set_playing(True)
    assert not _feed(listener_playing, frames)


def test_wake_negative_speech_does_not_fire():
    frames = _load_fixture("wake_negative_speech.wav")
    oww_arg, key = _resolve_or_skip("hey_jarvis")
    listener = WakeListener(
        wakeword_models=[oww_arg],
        model_keys=[key],
        thresholds={key: 0.5},
        threshold_during_playback=0.7,
    )
    assert not _feed(listener, frames), "unrelated speech should not trigger wake word"


def test_wake_negative_silence_does_not_fire():
    frames = _load_fixture("wake_negative_silence.wav")
    oww_arg, key = _resolve_or_skip("hey_jarvis")
    listener = WakeListener(
        wakeword_models=[oww_arg],
        model_keys=[key],
        thresholds={key: 0.5},
        threshold_during_playback=0.7,
    )
    assert not _feed(listener, frames), "silence should not trigger wake word"
