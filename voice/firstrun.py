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


def ensure_tts_assets(*, out_dir: Path, synth: Synth, ext: str = ".pcm") -> None:
    """Render any missing cue to {out_dir}/{name}{ext}.

    Writes to {name}{ext}.tmp then atomically renames so a synth failure
    mid-stream doesn't leave a partial file that the size>0 skip guard
    would mistake for a complete render.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp_ext = ext + ".tmp"
    for name, text in TTS_CUES.items():
        path = out_dir / f"{name}{ext}"
        if path.exists() and path.stat().st_size > 0:
            continue
        tmp = path.with_suffix(tmp_ext)
        log.info("rendering %s", path.name)
        try:
            with open(tmp, "wb") as f:
                for chunk in synth(text):
                    f.write(chunk)
            tmp.replace(path)
        except Exception:
            tmp.unlink(missing_ok=True)
            raise
