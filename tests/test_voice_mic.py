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


class _ClosableSource:
    """Callable source that records whether close() was called."""
    def __init__(self, frames: list[AudioFrame]):
        self._frames = list(frames)
        self.closed = False

    def __call__(self) -> AudioFrame | None:
        return self._frames.pop(0) if self._frames else None

    def close(self) -> None:
        self.closed = True


def test_stop_closes_source_to_release_device():
    # A crashed/stopped loop must release the mic so the next launch can
    # open it; MicCapture.stop() forwards to source.close() when present.
    source = _ClosableSource([_silence() for _ in range(5)])
    cap = MicCapture(source=source)
    cap.start()
    time.sleep(0.05)
    cap.stop()

    assert source.closed is True


def test_stop_tolerates_source_without_close():
    # Stub sources (bound methods) have no close(); stop() must not raise.
    source = _StubSource([_silence()])
    cap = MicCapture(source=source.read_frame)
    cap.start()
    time.sleep(0.05)
    cap.stop()  # should not raise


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
