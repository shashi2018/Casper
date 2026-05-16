"""Single owner of the microphone device. Fans 30ms frames out to subscribers.

Production source: sounddevice.InputStream blocking reads. Tests inject
a callable returning AudioFrame|None so no real device is touched.
"""
import logging
import threading
from typing import Callable

import numpy as np

from voice.audio import AudioFrame

log = logging.getLogger("casper.voice.mic")

SAMPLE_RATE = 16000
FRAME_MS = 30
FRAME_SAMPLES = SAMPLE_RATE * FRAME_MS // 1000


def make_sounddevice_source(mic_device: str | None) -> Callable[[], AudioFrame | None]:
    """Build a frame-reader bound to a real microphone via sounddevice.

    Lazy-imports sounddevice so unit tests can import voice.mic without
    needing PortAudio installed in CI.
    """
    import sounddevice as sd

    stream = sd.InputStream(
        samplerate=SAMPLE_RATE,
        channels=1,
        dtype="int16",
        blocksize=FRAME_SAMPLES,
        device=mic_device,
    )
    stream.start()

    def read_frame() -> AudioFrame | None:
        data, overflowed = stream.read(FRAME_SAMPLES)
        if overflowed:
            log.warning("mic input overflowed")
        return AudioFrame(samples=data[:, 0].copy(), sample_rate=SAMPLE_RATE)

    return read_frame


Subscriber = Callable[[AudioFrame], None]


class MicCapture:
    """Background thread reads frames and calls every subscriber per frame."""

    def __init__(self, *, source: Callable[[], AudioFrame | None]):
        self._source = source
        self._subscribers: dict[int, Subscriber] = {}
        self._next_id = 0
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

    def subscribe(self, callback: Subscriber) -> int:
        with self._lock:
            sub_id = self._next_id
            self._next_id += 1
            self._subscribers[sub_id] = callback
        return sub_id

    def unsubscribe(self, sub_id: int) -> None:
        with self._lock:
            self._subscribers.pop(sub_id, None)

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="mic-capture", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=1)

    def _run(self) -> None:
        while not self._stop.is_set():
            frame = self._source()
            if frame is None:
                # Source exhausted (test) or transient gap.
                self._stop.wait(0.01)
                continue
            with self._lock:
                callbacks = list(self._subscribers.values())
            for cb in callbacks:
                try:
                    cb(frame)
                except Exception:
                    log.exception("mic subscriber raised")
            # Small delay to allow unsubscribe/stop to take effect in tests.
            self._stop.wait(0.001)
