"""Multi-model wake support unit tests.

Tests: multi-model loading, per-model threshold override, missing-model-file
graceful skip with warning, cooldown unchanged across models.

No ONNX files or mic hardware required — openwakeword.Model is mocked.
"""
import logging
from pathlib import Path
from unittest.mock import MagicMock, patch

import numpy as np
import pytest

from voice.audio import AudioFrame


@pytest.fixture
def frame():
    return AudioFrame(samples=np.zeros(480, dtype=np.int16), sample_rate=16000)


def _make_listener(scores: dict, *, thresholds: dict, cooldown_s: float = 1.5, now: list):
    """Build a WakeListener with a mocked Model that returns `scores` every call."""
    with patch("voice.wake.Model") as MockModel:
        MockModel.return_value.predict.return_value = scores
        from voice.wake import WakeListener
        keys = list(scores.keys())
        listener = WakeListener(
            wakeword_models=keys,
            model_keys=keys,
            thresholds=thresholds,
            threshold_during_playback=0.9,
            cooldown_s=cooldown_s,
            clock=lambda: now[0],
        )
    listener._model.predict.return_value = scores
    return listener


# ---------------------------------------------------------------------------
# Multi-model loading
# ---------------------------------------------------------------------------

def test_model_constructed_with_all_listed_models():
    """openWakeWord Model receives all model names/paths in one call."""
    with patch("voice.wake.Model") as MockModel:
        MockModel.return_value.predict.return_value = {}
        from voice.wake import WakeListener
        WakeListener(
            wakeword_models=["hey_jarvis", "/fake/hey_casper.onnx"],
            model_keys=["hey_jarvis", "hey_casper"],
            thresholds={"hey_jarvis": 0.5, "hey_casper": 0.45},
            threshold_during_playback=0.9,
        )
    MockModel.assert_called_once_with(
        wakeword_models=["hey_jarvis", "/fake/hey_casper.onnx"],
        inference_framework="onnx",
    )


def test_second_model_fires_when_first_below_threshold(frame):
    """A frame where only the second model exceeds its threshold triggers wake."""
    now = [0.0]
    listener = _make_listener(
        scores={"hey_jarvis": 0.3, "hey_casper": 0.7},
        thresholds={"hey_jarvis": 0.5, "hey_casper": 0.5},
        now=now,
    )
    assert listener.process(frame) is True


def test_neither_model_fires_when_both_below_threshold(frame):
    now = [0.0]
    listener = _make_listener(
        scores={"hey_jarvis": 0.3, "hey_casper": 0.3},
        thresholds={"hey_jarvis": 0.5, "hey_casper": 0.5},
        now=now,
    )
    assert listener.process(frame) is False


# ---------------------------------------------------------------------------
# Per-model threshold override
# ---------------------------------------------------------------------------

def test_per_model_threshold_higher_suppresses_model(frame):
    """Model B with threshold 0.8 does not fire when score is 0.6."""
    now = [0.0]
    listener = _make_listener(
        scores={"hey_jarvis": 0.3, "hey_casper": 0.6},
        thresholds={"hey_jarvis": 0.5, "hey_casper": 0.8},
        now=now,
    )
    assert listener.process(frame) is False


def test_per_model_threshold_lower_fires_at_lower_score(frame):
    """Model B with threshold 0.4 fires when score is 0.45."""
    now = [0.0]
    listener = _make_listener(
        scores={"hey_jarvis": 0.3, "hey_casper": 0.45},
        thresholds={"hey_jarvis": 0.5, "hey_casper": 0.4},
        now=now,
    )
    assert listener.process(frame) is True


# ---------------------------------------------------------------------------
# Missing model file — graceful skip with warning
# ---------------------------------------------------------------------------

def test_resolve_missing_absolute_path_returns_none_and_warns(tmp_path, caplog):
    from voice.wake import resolve_model_spec
    missing = tmp_path / "no_such_model.onnx"
    with caplog.at_level(logging.WARNING, logger="casper.voice.wake"):
        result = resolve_model_spec(str(missing))
    assert result is None
    assert "not found" in caplog.text.lower()


def test_resolve_missing_relative_onnx_returns_none_and_warns(tmp_path, caplog):
    from voice.wake import resolve_model_spec
    with caplog.at_level(logging.WARNING, logger="casper.voice.wake"):
        result = resolve_model_spec("no_such_model.onnx")
    assert result is None
    assert "not found" in caplog.text.lower()


def test_resolve_bare_name_not_pretrained_no_file_returns_none_and_warns(tmp_path, caplog):
    """A bare name that isn't pretrained OWW and has no .onnx in models_dir is skipped."""
    from voice.wake import resolve_model_spec
    with caplog.at_level(logging.WARNING, logger="casper.voice.wake"):
        result = resolve_model_spec("hey_casper", models_dir=tmp_path)
    assert result is None
    assert "skipping" in caplog.text.lower()


def test_resolve_bare_name_uses_file_when_present(tmp_path):
    """A bare name with a matching .onnx in models_dir resolves to that file."""
    from voice.wake import resolve_model_spec
    model_file = tmp_path / "hey_casper.onnx"
    model_file.write_bytes(b"")
    oww_arg, key = resolve_model_spec("hey_casper", models_dir=tmp_path)
    assert key == "hey_casper"
    assert oww_arg == str(model_file)


def test_resolve_pretrained_name_always_resolves(tmp_path):
    """hey_jarvis (OWW pretrained) resolves even when no file is in models_dir."""
    from voice.wake import resolve_model_spec
    result = resolve_model_spec("hey_jarvis", models_dir=tmp_path)
    assert result == ("hey_jarvis", "hey_jarvis")


# ---------------------------------------------------------------------------
# Cooldown unchanged across models
# ---------------------------------------------------------------------------

def test_cooldown_blocks_second_model_after_first_fires(frame):
    """After model A fires, model B is blocked by the global cooldown."""
    now = [0.0]
    # Start: A fires
    listener = _make_listener(
        scores={"hey_jarvis": 0.9, "hey_casper": 0.0},
        thresholds={"hey_jarvis": 0.5, "hey_casper": 0.5},
        now=now,
    )
    assert listener.process(frame) is True

    # Immediately after: only B scores high — still in cooldown
    listener._model.predict.return_value = {"hey_jarvis": 0.0, "hey_casper": 0.9}
    assert listener.process(frame) is False


def test_cooldown_resets_for_any_model_after_window(frame):
    """After cooldown window, either model can fire again."""
    now = [0.0]
    listener = _make_listener(
        scores={"hey_jarvis": 0.9, "hey_casper": 0.0},
        thresholds={"hey_jarvis": 0.5, "hey_casper": 0.5},
        now=now,
    )
    assert listener.process(frame) is True  # A fires at t=0

    now[0] = 2.0  # past 1.5s cooldown
    listener._model.predict.return_value = {"hey_jarvis": 0.0, "hey_casper": 0.9}
    assert listener.process(frame) is True  # B fires at t=2
