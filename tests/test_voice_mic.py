"""MicCapture fan-out tests using a stub source.

The real MicCapture wraps sounddevice; the fan-out logic is tested by
substituting the source with a queue of pre-canned frames.
"""
import threading
import time

import numpy as np

from voice.audio import AudioFrame
from voice.mic import MicCapture


class _StubSource:
    """Mimics sounddevice.InputStream.read — pops frames off a list."""
    def __init__(self, frames: list[AudioFrame]):
        self._frames = list(frames)

    def read_frame(self) -> AudioFrame | None:
        if not self._frames:
            return None
        return self._frames.pop(0)


def _silence(n: int = 480) -> AudioFrame:
    return AudioFrame(samples=np.zeros(n, dtype=np.int16), sample_rate=16000)


def test_subscriber_receives_frames():
    received = []
    source = _StubSource([_silence(), _silence(), _silence()])
    cap = MicCapture(source=source.read_frame)

    cap.subscribe(received.append)
    cap.start()
    # Run until source empty + a small drain delay.
    time.sleep(0.2)
    cap.stop()

    assert len(received) == 3


def test_multiple_subscribers_each_receive_each_frame():
    a, b = [], []
    source = _StubSource([_silence(), _silence()])
    cap = MicCapture(source=source.read_frame)

    cap.subscribe(a.append)
    cap.subscribe(b.append)
    cap.start()
    time.sleep(0.2)
    cap.stop()

    assert len(a) == 2
    assert len(b) == 2


def test_unsubscribe_stops_delivery():
    received = []
    source = _StubSource([_silence() for _ in range(100)])
    cap = MicCapture(source=source.read_frame)
    sub_id = cap.subscribe(received.append)
    cap.start()
    time.sleep(0.1)
    cap.unsubscribe(sub_id)
    cap.stop()

    # We can't assert an exact count (timing-dependent), but it should be < 100.
    assert len(received) < 100
