"""Capture an utterance from an AudioSource until silence/cap.

Silence detection: simple RMS energy threshold over each frame. Speech is
considered "started" once RMS crosses the threshold; after that, the
recorder counts consecutive sub-threshold frames as silence and returns
when silence_ms is reached.

Hard cap: max_utterance_s of recording total, irrespective of silence —
prevents a never-ending capture in a noisy room.
"""
import io
import wave
from dataclasses import dataclass
from typing import Literal

import numpy as np

from voice.audio import AudioFrame, AudioSource

# RMS threshold for "voiced" frames. Tuned for int16 mono at 16kHz; a
# normal-volume voice at ~30cm sits around 1500-3000. Background room
# noise on a quiet laptop fan is <200.
_RMS_THRESHOLD = 600


def _rms(samples: np.ndarray) -> float:
    if samples.size == 0:
        return 0.0
    # Cast to float to avoid int overflow on the square.
    return float(np.sqrt(np.mean(samples.astype(np.float32) ** 2)))


@dataclass
class RecordResult:
    audio: bytes  # WAV bytes (PCM int16 mono)
    frames_captured: list[AudioFrame]
    reason: Literal["silence", "max_duration"]
    had_speech: bool


class Recorder:
    def __init__(self, *, source: AudioSource, silence_ms: int, max_utterance_s: int):
        self._source = source
        self._silence_ms = silence_ms
        self._max_s = max_utterance_s

    def record(self) -> RecordResult:
        frames: list[AudioFrame] = []
        had_speech = False
        silence_run_ms = 0
        total_ms = 0

        while True:
            frame = self._source.read()
            frames.append(frame)
            frame_ms = int(1000 * len(frame.samples) / frame.sample_rate)
            total_ms += frame_ms

            energy = _rms(frame.samples)
            if energy >= _RMS_THRESHOLD:
                had_speech = True
                silence_run_ms = 0
            elif had_speech:
                silence_run_ms += frame_ms

            if had_speech and silence_run_ms >= self._silence_ms:
                return self._build_result(frames, "silence", had_speech)

            if total_ms >= self._max_s * 1000:
                return self._build_result(frames, "max_duration", had_speech)

    def _build_result(
        self,
        frames: list[AudioFrame],
        reason: Literal["silence", "max_duration"],
        had_speech: bool,
    ) -> RecordResult:
        sample_rate = frames[0].sample_rate if frames else 16000
        all_samples = np.concatenate([f.samples for f in frames]) if frames else np.array([], dtype=np.int16)

        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)  # int16
            wf.setframerate(sample_rate)
            wf.writeframes(all_samples.tobytes())

        return RecordResult(
            audio=buf.getvalue(),
            frames_captured=frames,
            reason=reason,
            had_speech=had_speech,
        )
