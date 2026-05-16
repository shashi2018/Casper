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
    # Load the fixture FIRST so pytest.skip fires before WakeListener tries
    # to instantiate the openWakeWord Model (which would fail noisily if the
    # ONNX file isn't present, masking the real "fixtures missing" signal).
    frames = _load_fixture("wake_positive.wav")
    listener = WakeListener(model_name="hey_jarvis", threshold=0.5, threshold_during_playback=0.7)
    fired = _feed(listener, frames)
    assert fired, "expected 'hey jarvis' fixture to trigger the wake word"


def test_wake_negative_speech_does_not_fire():
    frames = _load_fixture("wake_negative_speech.wav")
    listener = WakeListener(model_name="hey_jarvis", threshold=0.5, threshold_during_playback=0.7)
    fired = _feed(listener, frames)
    assert not fired, "unrelated speech should not trigger the wake word"


def test_wake_negative_silence_does_not_fire():
    frames = _load_fixture("wake_negative_silence.wav")
    listener = WakeListener(model_name="hey_jarvis", threshold=0.5, threshold_during_playback=0.7)
    fired = _feed(listener, frames)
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
