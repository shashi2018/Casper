"""TTS playback driver — streams ElevenLabs chunks to an AudioSink,
supports synchronous cancel() for barge-in.

Decouples 'where the bytes come from' (any iterator of bytes — production:
ElevenLabs streaming; tests: in-memory) from 'where they're played'
(any AudioSink — production: sounddevice; tests: in-memory recorder).
"""
import logging
import threading
from typing import Iterable, Iterator

from voice.audio import AudioSink
from voice.elevenlabs_shared import (
    MODEL_ID,
    PCM_OUTPUT_FORMAT,
    get_elevenlabs_client,
    resolve_voice_id,
)

log = logging.getLogger("casper.voice.tts")


class TTSError(Exception):
    """Synth or playback failed mid-stream."""


def synthesize(text: str) -> Iterator[bytes]:
    """Stream raw PCM chunks from ElevenLabs for the given text."""
    client = get_elevenlabs_client()
    voice_id = resolve_voice_id()
    return client.text_to_speech.stream(
        voice_id=voice_id,
        text=text,
        model_id=MODEL_ID,
        output_format=PCM_OUTPUT_FORMAT,
    )


class TTSPlayer:
    """Plays an iterable of audio chunks through a sink; cancellable."""

    def __init__(self, *, sink: AudioSink):
        self._sink = sink
        self._cancel = threading.Event()
        self._lock = threading.Lock()

    def play(self, chunks: Iterable[bytes]) -> None:
        """Buffer the full utterance, then play it in one sink call.

        ElevenLabs streams PCM faster than realtime but with jitter.
        Feeding small chunks straight to the audio device underran the
        output buffer between network-paced writes and cracked the audio
        throughout. Buffering the whole utterance and playing it in a
        single call removes the inter-chunk gaps entirely (same path the
        cue files use, which play cleanly).

        Blocks until playback finishes or cancel() is called. cancel()
        interrupts either the buffering loop (before playback starts) or
        the in-flight sink.play() (barge-in mid-response).

        Raises:
            TTSError if the chunk iterator raises while buffering or the
            sink raises during playback.
        """
        with self._lock:
            self._cancel.clear()

        buffer = bytearray()
        try:
            for chunk in chunks:
                if self._cancel.is_set():
                    self._sink.cancel()
                    return
                buffer.extend(chunk)
        except Exception as e:
            raise TTSError(f"synthesis failed: {e}") from e

        if self._cancel.is_set():
            self._sink.cancel()
            return
        if not buffer:
            return

        try:
            self._sink.play(bytes(buffer))
        except Exception as e:
            raise TTSError(f"playback failed: {e}") from e

    def cancel(self) -> None:
        self._cancel.set()
        self._sink.cancel()
