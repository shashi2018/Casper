"""Audio I/O abstractions.

Producers (mic, file fixtures) implement AudioSource.
Consumers (recorder, wake listener) depend on the protocol, not on
sounddevice — so tests inject numpy fixtures without mocking the
audio library.
"""
from dataclasses import dataclass
from typing import Protocol

import numpy as np


@dataclass(frozen=True)
class AudioFrame:
    samples: np.ndarray  # int16 mono
    sample_rate: int


class AudioSource(Protocol):
    def read(self) -> AudioFrame:
        """Block until the next frame is available, then return it."""
        ...


class AudioSink(Protocol):
    def play(self, audio: bytes) -> None:
        """Play audio synchronously, blocking until complete or cancelled."""

    def cancel(self) -> None:
        """Cancel in-flight playback (for barge-in)."""
