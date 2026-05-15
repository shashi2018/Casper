"""
ElevenLabs TTS streaming for Casper.

stream_speech(text) yields MP3 audio chunks as soon as ElevenLabs produces them,
suitable for piping into a FastAPI StreamingResponse and playing via iOS
Shortcuts' "Play Sound" action.

Reads ELEVENLABS_API_KEY and VOICE_ID from the environment. If VOICE_ID is
unset, falls back to ElevenLabs' default "Rachel" voice and warns once.

Privacy: never log the text being synthesized (voice content can contain
anything). Caller logs length and elapsed time only.
"""
import os
from typing import Iterator

from elevenlabs.client import ElevenLabs

import logging_config

log = logging_config.setup("casper.tts", "casper.log")

DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"  # Rachel
MODEL_ID = "eleven_turbo_v2_5"
OUTPUT_FORMAT = "mp3_44100_128"

_client: ElevenLabs | None = None
_warned_default_voice = False


def _get_client() -> ElevenLabs:
    global _client
    if _client is not None:
        return _client
    api_key = os.getenv("ELEVENLABS_API_KEY")
    if not api_key:
        raise RuntimeError(
            "ELEVENLABS_API_KEY is not set; add it to .env before calling /speak"
        )
    _client = ElevenLabs(api_key=api_key)
    return _client


def _resolve_voice_id() -> str:
    global _warned_default_voice
    voice_id = os.getenv("VOICE_ID")
    if voice_id:
        return voice_id
    if not _warned_default_voice:
        log.warning(
            "VOICE_ID not set; falling back to default Rachel (%s)",
            DEFAULT_VOICE_ID,
        )
        _warned_default_voice = True
    return DEFAULT_VOICE_ID


def stream_speech(text: str) -> Iterator[bytes]:
    """Yield MP3 audio chunks for ``text``.

    Streams from ElevenLabs as bytes are produced — the first chunk should
    arrive within ~1-2s for short input on the turbo model.
    """
    client = _get_client()
    voice_id = _resolve_voice_id()
    return client.text_to_speech.stream(
        voice_id=voice_id,
        text=text,
        model_id=MODEL_ID,
        output_format=OUTPUT_FORMAT,
    )
