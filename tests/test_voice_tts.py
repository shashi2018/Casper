"""TTSPlayer unit tests — buffering, cancel, sink errors.

The voice loop buffers the full ElevenLabs utterance and plays it in a
single sink.play() call. Per-chunk streaming was abandoned: feeding
small network-paced PCM chunks straight to the output device underran
the buffer and cracked the audio. These tests pin the buffered
behavior so the regression can't silently come back.
"""
import threading
import time
from typing import Iterator

import pytest

from voice.tts import TTSError, TTSPlayer


class _RecordingSink:
    """In-memory AudioSink that records bytes played and counts calls."""
    def __init__(self):
        self.played: bytes = b""
        self.calls: list[bytes] = []
        self.cancelled = False

    def play(self, audio: bytes) -> None:
        self.calls.append(audio)
        self.played += audio

    def cancel(self) -> None:
        self.cancelled = True


def _chunks_of(data: bytes, chunk_size: int) -> Iterator[bytes]:
    for i in range(0, len(data), chunk_size):
        yield data[i : i + chunk_size]


def test_play_buffers_into_single_sink_call():
    """The fix: N chunks become ONE sink.play() with the whole buffer.

    Fails on the old per-chunk streaming sink (which underran/cracked).
    """
    sink = _RecordingSink()
    player = TTSPlayer(sink=sink)
    player.play(_chunks_of(b"abcdefghij", 3))  # 4 chunks
    assert len(sink.calls) == 1, f"expected 1 buffered play call, got {len(sink.calls)}"
    assert sink.calls[0] == b"abcdefghij"
    assert sink.played == b"abcdefghij"


def test_play_empty_stream_no_sink_call():
    sink = _RecordingSink()
    player = TTSPlayer(sink=sink)
    player.play(iter(()))
    assert sink.calls == []


def test_play_synthesizer_error_propagates_as_ttserror():
    sink = _RecordingSink()
    player = TTSPlayer(sink=sink)

    def bad_stream():
        yield b"abc"
        raise RuntimeError("synth failed")

    with pytest.raises(TTSError):
        player.play(bad_stream())
    # Synthesis blew up mid-stream — nothing should have been played.
    assert sink.calls == []


def test_cancel_during_buffering_skips_playback():
    sink = _RecordingSink()
    player = TTSPlayer(sink=sink)

    def slow_stream():
        for ch in b"abcdefghij":
            time.sleep(0.05)
            yield bytes([ch])

    t = threading.Thread(target=lambda: player.play(slow_stream()))
    t.start()
    time.sleep(0.15)  # let a few chunks buffer
    player.cancel()
    t.join(timeout=2)
    assert not t.is_alive()
    # Cancel landed during buffering: playback never started.
    assert sink.calls == []
    assert sink.cancelled is True


def test_sink_samplerate_matches_pcm_format():
    """Structural guard: the PCM output format's rate and the sink's
    playback rate must be identical, or playback is pitched/cracked.

    This is the assertion the old test suite was missing — it mocked the
    sink and never checked that the requested ElevenLabs rate equalled
    the rate the device plays at.
    """
    from voice.elevenlabs_shared import PCM_OUTPUT_FORMAT, SAMPLE_RATE

    # PCM_OUTPUT_FORMAT is like "pcm_22050" — the trailing int is the rate.
    rate_in_format = int(PCM_OUTPUT_FORMAT.rsplit("_", 1)[1])
    assert rate_in_format == SAMPLE_RATE, (
        f"format {PCM_OUTPUT_FORMAT} implies {rate_in_format} Hz but "
        f"SAMPLE_RATE is {SAMPLE_RATE}"
    )

    # And the concrete sink must play at exactly SAMPLE_RATE.
    from voice.__main__ import _SounddevicePCMSink
    sink = _SounddevicePCMSink()
    assert sink._sr == SAMPLE_RATE
