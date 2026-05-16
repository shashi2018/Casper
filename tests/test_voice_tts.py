"""TTSPlayer unit tests — play, cancel, sink errors."""
import threading
import time
from typing import Iterator

import pytest

from voice.tts import TTSPlayer


class _RecordingSink:
    """In-memory AudioSink that records what's played and supports cancel."""
    def __init__(self):
        self.played: bytes = b""
        self.cancelled = False

    def play(self, audio: bytes) -> None:
        for i in range(len(audio)):
            if self.cancelled:
                return
            self.played += bytes([audio[i]])

    def cancel(self) -> None:
        self.cancelled = True


def _chunks_of(data: bytes, chunk_size: int) -> Iterator[bytes]:
    for i in range(0, len(data), chunk_size):
        yield data[i : i + chunk_size]


def test_play_streams_chunks_to_sink():
    sink = _RecordingSink()
    player = TTSPlayer(sink=sink)
    player.play(_chunks_of(b"abcdefghij", 3))
    assert sink.played == b"abcdefghij"


def test_play_synthesizer_error_propagates_as_ttserror():
    sink = _RecordingSink()
    player = TTSPlayer(sink=sink)

    def bad_stream():
        yield b"abc"
        raise RuntimeError("synth failed")

    from voice.tts import TTSError
    with pytest.raises(TTSError):
        player.play(bad_stream())


def test_cancel_during_play_stops_streaming():
    sink = _RecordingSink()
    player = TTSPlayer(sink=sink)

    def slow_stream():
        for ch in b"abcdefghij":
            time.sleep(0.05)
            yield bytes([ch])

    # Run play in a background thread so we can cancel from this thread.
    t = threading.Thread(target=lambda: player.play(slow_stream()))
    t.start()
    time.sleep(0.15)  # let a few chunks through
    player.cancel()
    t.join(timeout=2)
    assert not t.is_alive()
    # We should have stopped before all 10 chunks were processed.
    assert len(sink.played) < 10
