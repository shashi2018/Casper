"""Pre-render the long TTS cues once at first start and cache to disk.

Network-down cues need to play even when network is down — so they have
to exist as files before the failure scenario arrives.
"""
import logging
import math
import struct
import wave as _wave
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


def ensure_earcons(cue_dir: Path) -> None:
    """Generate listen and thinking earcon WAVs if not already present."""
    cue_dir.mkdir(parents=True, exist_ok=True)
    for name, gen_fn in [("listen", _gen_listen), ("thinking", _gen_thinking)]:
        path = cue_dir / f"{name}.wav"
        if path.exists() and path.stat().st_size > 0:
            continue
        _write_earcon_wav(path, gen_fn())
        log.info("generated earcon %s", path.name)


def _write_earcon_wav(path: Path, samples: list, sample_rate: int = 22050) -> None:
    with _wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(struct.pack(f"<{len(samples)}h", *samples))


def _gen_listen(sample_rate: int = 22050) -> list:
    """Rising chirp 800→1200 Hz, 150ms, with fade envelope."""
    n = int(sample_rate * 0.15)
    phase = 0.0
    samples = []
    for i in range(n):
        ratio = i / n
        f = 800.0 + 400.0 * ratio
        env = _fade(ratio)
        samples.append(int(16384 * env * math.sin(phase)))
        phase += 2 * math.pi * f / sample_rate
    return samples


def _gen_thinking(sample_rate: int = 22050) -> list:
    """Neutral blip at 900 Hz, 150ms, with fade envelope."""
    n = int(sample_rate * 0.15)
    samples = []
    for i in range(n):
        ratio = i / n
        env = _fade(ratio)
        samples.append(int(14000 * env * math.sin(2 * math.pi * 900.0 * i / sample_rate)))
    return samples


def _fade(ratio: float, ramp: float = 0.15) -> float:
    if ratio < ramp:
        return ratio / ramp
    if ratio > 1.0 - ramp:
        return (1.0 - ratio) / ramp
    return 1.0
