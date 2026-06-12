"""Wake-word listener wrapping openWakeWord.

Supports multiple models loaded simultaneously in one inference pass.
Wake fires when ANY model crosses its threshold; cooldown is global.

Model resolution (resolve_model_spec):
  absolute path  → use as-is; skip+warn if missing
  relative .onnx → use as-is; skip+warn if missing
  bare name      → check voice/models/<name>.onnx first; if present use it;
                   else check against OWW's pretrained registry; skip+warn
                   if neither (so VOICE_WAKE_MODELS=hey_casper is safe before
                   the .onnx file arrives).

The listener is stateful (rolling buffer internally) — feed it 30ms
frames sequentially and check the return of process().
"""
import logging
import os
import time
from pathlib import Path
from typing import Callable

import numpy as np
from openwakeword.model import Model

from voice.audio import AudioFrame

log = logging.getLogger("casper.voice.wake")

_DEBUG = os.getenv("VOICE_DEBUG_WAKE", "0") == "1"
_REPORT_INTERVAL_S = 10.0

MODELS_DIR = Path(__file__).parent / "models"


def _oww_pretrained_names() -> frozenset[str]:
    try:
        import openwakeword
        return frozenset(openwakeword.MODELS.keys())
    except (ImportError, AttributeError):
        return frozenset(["hey_jarvis", "alexa", "hey_mycroft", "hey_rhasspy", "ok_nabu"])


_PRETRAINED = _oww_pretrained_names()


def resolve_model_spec(
    spec: str,
    *,
    models_dir: Path | None = None,
) -> tuple[str, str] | None:
    """Resolve a model spec to (oww_arg, model_key), or None if unavailable.

    oww_arg  — the string to pass in the openWakeWord wakeword_models list.
    model_key — the key under which scores appear in predict()'s return dict.
    """
    _dir = models_dir if models_dir is not None else MODELS_DIR
    p = Path(spec)

    if p.is_absolute() or spec.endswith(".onnx"):
        if not p.exists():
            log.warning("wake model file not found, skipping: %s", spec)
            return None
        return str(p), p.stem

    # Bare name: check voice/models/ first
    candidate = _dir / f"{spec}.onnx"
    if candidate.exists():
        return str(candidate), spec

    # Not on disk — only proceed if it's a known OWW pretrained model
    if spec in _PRETRAINED:
        return spec, spec

    log.warning(
        "wake model %r not found in %s and not a known pretrained model; skipping",
        spec,
        _dir,
    )
    return None


class WakeListener:
    def __init__(
        self,
        *,
        wakeword_models: list[str],
        model_keys: list[str],
        thresholds: dict[str, float],
        threshold_during_playback: float,
        cooldown_s: float = 1.5,
        clock: Callable[[], float] = time.monotonic,
    ):
        """Multi-model wake listener.

        Args:
            wakeword_models: Paths/names passed to openwakeword.Model.
            model_keys: Canonical keys in predict()'s return dict, one per model.
            thresholds: Normal-mode threshold keyed by model_key.
            threshold_during_playback: Raised threshold applied globally while
                TTS plays (suppresses self-feedback).
            cooldown_s: Minimum seconds between consecutive wake events.
            clock: Monotonic time source (injectable for tests).
        """
        self._model = Model(wakeword_models=wakeword_models, inference_framework="onnx")
        self._model_keys = model_keys
        self._thresholds = thresholds
        self._threshold_during_playback = threshold_during_playback
        self._cooldown_s = cooldown_s
        self._clock = clock
        self._playing = False
        self._frame_count = 0
        self._last_report = time.monotonic()
        self._last_fired: float = float("-inf")

    def set_playing(self, playing: bool) -> None:
        """Raise the wake threshold when TTS is playing to suppress self-feedback."""
        self._playing = playing

    def process(self, frame: AudioFrame) -> bool:
        """Feed one frame; return True if any model crossed its threshold."""
        self._frame_count += 1
        scores = self._model.predict(frame.samples)
        is_playing = self._playing

        fired_key: str | None = None
        fired_score: float = 0.0

        for key in self._model_keys:
            score = float(scores.get(key, 0.0))
            threshold = self._threshold_during_playback if is_playing else self._thresholds[key]

            if _DEBUG and score > 0.1:
                log.info("wake score [%s]: %.3f (threshold %.1f)", key, score, threshold)

            if score >= threshold:
                fired_key = key
                fired_score = score
                break

        if _DEBUG:
            mono = time.monotonic()
            if mono - self._last_report >= _REPORT_INTERVAL_S:
                rms = int(np.sqrt(np.mean(frame.samples.astype(np.float32) ** 2)))
                log.info("wake pipeline: %d frames processed", self._frame_count)
                log.info("mic level: rms=%d", rms)
                self._last_report = mono

        if fired_key is None:
            return False

        now = self._clock()
        if now - self._last_fired < self._cooldown_s:
            if _DEBUG:
                log.info("wake debounced (cooldown %.1fs)", self._cooldown_s)
            return False

        self._last_fired = now
        effective_threshold = (
            self._threshold_during_playback if is_playing else self._thresholds[fired_key]
        )
        log.info(
            "wake fired [%s]: score=%.3f threshold=%.3f",
            fired_key,
            fired_score,
            effective_threshold,
        )
        return True
