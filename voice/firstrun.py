"""Pre-render the long TTS cues once at first start and cache to disk.

Network-down cues need to play even when network is down — so they have
to exist as files before the failure scenario arrives.
"""
import logging
from pathlib import Path
from typing import Callable, Iterable

log = logging.getLogger("casper.voice.firstrun")


# Filename stem → text to synthesize. If you add a cue, add it here.
TTS_CUES: dict[str, str] = {
    "tts_no_network": "Network's down, try again in a moment.",
    "tts_stt_failed": "Didn't catch that.",
    "tts_api_failed": "Casper's not responding, check the API service.",
    "tts_sleep_ack": "Going to sleep.",
    "tts_wake_ack": "I'm back.",
}


Synth = Callable[[str], Iterable[bytes]]


def ensure_tts_assets(*, out_dir: Path, synth: Synth) -> None:
    """Render any missing cue to {out_dir}/{name}.mp3."""
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, text in TTS_CUES.items():
        path = out_dir / f"{name}.mp3"
        if path.exists() and path.stat().st_size > 0:
            continue
        log.info("rendering %s", path.name)
        with open(path, "wb") as f:
            for chunk in synth(text):
                f.write(chunk)
