"""Wake-word cooldown: one utterance = exactly one fire.

Mocks openwakeword.Model so no ONNX model files are required. Verifies
that consecutive above-threshold frames only produce a single True return
within the cooldown window, and that a second utterance fires correctly
after the window expires.
"""
from unittest.mock import MagicMock, patch

import numpy as np
import pytest

from voice.audio import AudioFrame


@pytest.fixture
def frame():
    return AudioFrame(samples=np.zeros(480, dtype=np.int16), sample_rate=16000)


def _make_listener(score: float, *, cooldown_s: float = 1.5, now: list):
    with patch("voice.wake.Model") as MockModel:
        MockModel.return_value.predict.return_value = {"hey_jarvis": score}
        from voice.wake import WakeListener
        listener = WakeListener(
            wakeword_models=["hey_jarvis"],
            model_keys=["hey_jarvis"],
            thresholds={"hey_jarvis": 0.5},
            threshold_during_playback=0.7,
            cooldown_s=cooldown_s,
            clock=lambda: now[0],
        )
    # patch predict on the already-created instance so it survives the context exit
    listener._model.predict.return_value = {"hey_jarvis": score}
    return listener


def test_consecutive_frames_fire_exactly_once(frame):
    now = [0.0]
    listener = _make_listener(score=0.9, now=now)

    results = [listener.process(frame) for _ in range(10)]

    assert results[0] is True
    assert all(r is False for r in results[1:])


def test_below_threshold_never_starts_cooldown(frame):
    now = [0.0]
    listener = _make_listener(score=0.3, now=now)  # below 0.5

    assert listener.process(frame) is False  # doesn't fire
    # raise score above threshold — should fire immediately (cooldown not running)
    listener._model.predict.return_value = {"hey_jarvis": 0.9}
    assert listener.process(frame) is True


def test_fires_again_after_cooldown_expires(frame):
    now = [0.0]
    listener = _make_listener(score=0.9, now=now)

    assert listener.process(frame) is True   # t=0.0, fires
    assert listener.process(frame) is False  # t=0.0, in cooldown

    now[0] = 2.0                             # 2s later, past 1.5s window
    assert listener.process(frame) is True   # fires again


def test_cooldown_boundary_exact(frame):
    """The gate uses strict <: at exactly cooldown_s elapsed it re-opens."""
    now = [0.0]
    listener = _make_listener(score=0.9, cooldown_s=1.0, now=now)

    assert listener.process(frame) is True   # t=0.0, fires → last_fired=0.0

    now[0] = 0.999  # strictly within cooldown (0.999 < 1.0)
    assert listener.process(frame) is False  # suppressed

    now[0] = 1.0  # elapsed == cooldown_s: 1.0 < 1.0 is False → gate opens
    assert listener.process(frame) is True   # fires again


def test_high_score_during_playback_respects_higher_threshold(frame):
    """During playback the threshold rises to 0.7; score 0.6 must not fire."""
    now = [0.0]
    listener = _make_listener(score=0.6, now=now)
    listener.set_playing(True)

    assert listener.process(frame) is False  # 0.6 < 0.7 playback threshold
