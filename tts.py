"""
ElevenLabs TTS streaming for Casper.

stream_speech(text) yields MP3 audio chunks as soon as ElevenLabs produces them,
suitable for piping into a FastAPI StreamingResponse and playing via iOS
Shortcuts' "Play Sound" action.

Reads ELEVENLABS_API_KEY and VOICE_ID from the environment via
voice.elevenlabs_shared (which both the API streamer and the voice loop
share).

Privacy: never log the text being synthesized (voice content can contain
anything). Caller logs length and elapsed time only.
"""
from typing import Iterator

import logging_config
from voice.elevenlabs_shared import (
    MODEL_ID,
    MP3_OUTPUT_FORMAT,
    get_elevenlabs_client,
    resolve_voice_id,
)

log = logging_config.setup("casper.tts", "casper.log")


def stream_speech(text: str) -> Iterator[bytes]:
    """Yield MP3 audio chunks for ``text``.

    Streams from ElevenLabs as bytes are produced — the first chunk should
    arrive within ~1-2s for short input on the turbo model.
    """
    client = get_elevenlabs_client()
    voice_id = resolve_voice_id()
    return client.text_to_speech.stream(
        voice_id=voice_id,
        text=text,
        model_id=MODEL_ID,
        output_format=MP3_OUTPUT_FORMAT,
    )
