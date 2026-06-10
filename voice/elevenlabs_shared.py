"""Shared ElevenLabs SDK client / voice-id resolution.

Extracted from tts.py so voice/tts.py and tts.py (the existing API
streamer) both lean on the same singleton and don't each pay setup cost
or each warn separately about default voice.
"""
import logging
import os

from elevenlabs.client import ElevenLabs

log = logging.getLogger("casper.voice.elevenlabs")

DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"  # Rachel
MODEL_ID = "eleven_turbo_v2_5"

# Two consumers, two formats — do NOT share one constant between them:
#
# - Voice loop (local playback): raw signed-16 LE mono PCM. No decoder
#   needed; the playback sink feeds bytes straight to the audio device.
#   SAMPLE_RATE MUST equal the rate baked into PCM_OUTPUT_FORMAT or the
#   audio is pitched/cracked.
# - /speak HTTP endpoint (consumed by the iOS "Play Sound" action): a
#   self-describing container. PCM-over-HTTP labelled audio/mpeg is
#   unplayable, so this path needs real MP3.
PCM_OUTPUT_FORMAT = "pcm_22050"
SAMPLE_RATE = 22050
MP3_OUTPUT_FORMAT = "mp3_44100_128"

_client: ElevenLabs | None = None
_warned_default_voice = False


def get_elevenlabs_client() -> ElevenLabs:
    global _client
    if _client is not None:
        return _client
    api_key = os.getenv("ELEVENLABS_API_KEY")
    if not api_key:
        raise RuntimeError(
            "ELEVENLABS_API_KEY is not set; add it to .env before using ElevenLabs"
        )
    _client = ElevenLabs(api_key=api_key)
    return _client


def resolve_voice_id() -> str:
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
