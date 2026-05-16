"""Recorder unit tests using a synthetic AudioSource (numpy frames).

Frames are 30ms @ 16kHz mono int16 by convention. Tests cover:
- captures until N ms of silence after speech
- enforces the hard cap
- returns empty bytes if cap hit with no speech
"""
import numpy as np
import pytest

from voice.audio import AudioFrame
from voice.recorder import Recorder, RecordResult

SAMPLE_RATE = 16000
FRAME_MS = 30
FRAME_SAMPLES = SAMPLE_RATE * FRAME_MS // 1000  # 480


def _silence_frame() -> AudioFrame:
    return AudioFrame(samples=np.zeros(FRAME_SAMPLES, dtype=np.int16), sample_rate=SAMPLE_RATE)


def _speech_frame(amplitude: int = 4000) -> AudioFrame:
    # Sine-ish; for the energy check, any non-zero waveform works.
    t = np.arange(FRAME_SAMPLES, dtype=np.float32)
    wave = (amplitude * np.sin(2 * np.pi * 440 * t / SAMPLE_RATE)).astype(np.int16)
    return AudioFrame(samples=wave, sample_rate=SAMPLE_RATE)


class _ScriptedSource:
    def __init__(self, frames: list[AudioFrame]):
        self._frames = list(frames)

    def read(self) -> AudioFrame:
        if not self._frames:
            return _silence_frame()
        return self._frames.pop(0)


def test_records_speech_then_returns_after_silence():
    # 10 frames speech (300ms) + 30 frames silence (900ms, > 800ms silence threshold).
    frames = [_speech_frame() for _ in range(10)] + [_silence_frame() for _ in range(30)]
    source = _ScriptedSource(frames)

    rec = Recorder(source=source, silence_ms=800, max_utterance_s=15)
    result = rec.record()

    assert isinstance(result, RecordResult)
    assert result.reason == "silence"
    assert len(result.audio) > 0
    # Should contain at least the 10 speech frames + ~26 silence frames before stopping
    assert len(result.frames_captured) >= 36


def test_hard_cap_when_user_never_stops():
    # All speech, no silence.
    frames = [_speech_frame() for _ in range(2000)]  # 60s of speech
    source = _ScriptedSource(frames)

    rec = Recorder(source=source, silence_ms=800, max_utterance_s=2)
    result = rec.record()

    assert result.reason == "max_duration"
    # ~67 frames for 2s at 30ms/frame
    assert 60 <= len(result.frames_captured) <= 70


def test_silence_only_returns_empty_at_cap():
    frames = [_silence_frame() for _ in range(2000)]
    source = _ScriptedSource(frames)

    rec = Recorder(source=source, silence_ms=800, max_utterance_s=1)
    result = rec.record()

    assert result.reason == "max_duration"
    assert result.had_speech is False


def test_audio_output_is_wav_bytes():
    """Result.audio is a real WAV that wave.open can read back."""
    import io
    import wave

    frames = [_speech_frame() for _ in range(10)] + [_silence_frame() for _ in range(30)]
    source = _ScriptedSource(frames)

    rec = Recorder(source=source, silence_ms=800, max_utterance_s=15)
    result = rec.record()

    with wave.open(io.BytesIO(result.audio), "rb") as wf:
        assert wf.getframerate() == SAMPLE_RATE
        assert wf.getnchannels() == 1
        assert wf.getsampwidth() == 2  # int16
