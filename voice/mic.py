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


class _SounddeviceMicSource:
    """Callable mic frame source backed by a live sounddevice InputStream.

    Callable (one AudioFrame per call) plus .close() to release the
    device. A crashed loop that never closes the stream leaks the mic, so
    the *next* launch can't open it and dies — which is exactly the
    instant-exit failure mode this guards against.
    """

    def __init__(self, stream):
        self._stream = stream

    def __call__(self) -> AudioFrame | None:
        data, overflowed = self._stream.read(FRAME_SAMPLES)
        if overflowed:
            log.warning("mic input overflowed")
        return AudioFrame(samples=data[:, 0].copy(), sample_rate=SAMPLE_RATE)

    def close(self) -> None:
        try:
            self._stream.stop()
            self._stream.close()
        except Exception:
            log.exception("error closing mic stream")


def resolve_device(sd, value: str | None, kind: str) -> int | None:
    """Resolve a VOICE_*_DEVICE value to a device index, or None for default.

    `value` may be an index ("2") or a name substring ("Realtek"). We do
    our own substring match instead of letting sounddevice resolve names:
    sounddevice raises on an *ambiguous* substring, and on Windows every
    device is exposed once per host API (MME/DirectSound/WASAPI/WDM-KS), so
    a plain name like "Realtek" or "CODi" is always ambiguous. First match
    = lowest index = the MME alias, the most broadly compatible on Windows.
    """
    if not value:
        return None
    if value.isdigit():
        return int(value)
    chan_key = "max_input_channels" if kind == "input" else "max_output_channels"
    needle = value.lower()
    for i, d in enumerate(sd.query_devices()):
        if d[chan_key] > 0 and needle in d["name"].lower():
            return i
    return None


def make_sounddevice_source(mic_device: str | None) -> _SounddeviceMicSource:
    """Build a frame-reader bound to a real microphone via sounddevice.

    Lazy-imports sounddevice so unit tests can import voice.mic without
    needing PortAudio installed in CI. VOICE_MIC_DEVICE may be a device
    index ("2") or a name substring; an invalid value falls back to the
    system default rather than crashing.
    """
    import sounddevice as sd

    device: int | None = None
    if mic_device:
        device = resolve_device(sd, mic_device, "input")
        if device is None:
            log.warning(
                "VOICE_MIC_DEVICE=%r not found; using system default input", mic_device
            )
        else:
            log.info("mic device pinned to %r -> [%d] %s",
                     mic_device, device, sd.query_devices(device)["name"])

    try:
        stream = sd.InputStream(
            samplerate=SAMPLE_RATE,
            channels=1,
            dtype="int16",
            blocksize=FRAME_SAMPLES,
            device=device,
        )
        stream.start()
    except Exception as e:
        # Most common on Windows: the device is held by another process (a
        # previous loop that crashed without releasing it) or the chosen
        # index moved when a Bluetooth device connected/disconnected.
        raise RuntimeError(f"could not open microphone (device={device!r}): {e}") from e

    log.info("mic open: %d Hz mono int16", SAMPLE_RATE)
    return _SounddeviceMicSource(stream)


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
        # Release the underlying device so a clean/forced shutdown doesn't
        # leave the mic locked for the next launch. Stub sources in tests
        # have no .close() — skip them.
        close = getattr(self._source, "close", None)
        if callable(close):
            close()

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
