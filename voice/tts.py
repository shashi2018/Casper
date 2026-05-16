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
    OUTPUT_FORMAT,
    get_elevenlabs_client,
    resolve_voice_id,
)

log = logging.getLogger("casper.voice.tts")


class TTSError(Exception):
    """Synth or playback failed mid-stream."""


def synthesize(text: str) -> Iterator[bytes]:
    """Stream MP3 chunks from ElevenLabs for the given text."""
    client = get_elevenlabs_client()
    voice_id = resolve_voice_id()
    return client.text_to_speech.stream(
        voice_id=voice_id,
        text=text,
        model_id=MODEL_ID,
        output_format=OUTPUT_FORMAT,
    )


class TTSPlayer:
    """Plays an iterable of audio chunks through a sink; cancellable."""

    def __init__(self, *, sink: AudioSink):
        self._sink = sink
        self._cancel = threading.Event()
        self._lock = threading.Lock()

    def play(self, chunks: Iterable[bytes]) -> None:
        """Block until all chunks are played or cancel() is called.

        Raises:
            TTSError if the chunk iterator raises during iteration or the
            sink raises during playback.
        """
        with self._lock:
            self._cancel.clear()

        try:
            for chunk in chunks:
                if self._cancel.is_set():
                    self._sink.cancel()
                    return
                self._sink.play(chunk)
        except Exception as e:
            raise TTSError(f"playback failed: {e}") from e

    def cancel(self) -> None:
        self._cancel.set()
        self._sink.cancel()
