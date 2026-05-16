"""Regenerate voice/sounds/{ack,error,boot}.wav.

Pure procedural tones — short, distinct, no copyrighted source material.
Re-runnable; output is deterministic. Run once at setup or whenever a
tone needs retuning.
"""
import wave
from pathlib import Path

import numpy as np

SAMPLE_RATE = 16000
OUT_DIR = Path(__file__).parent.parent / "voice" / "sounds"


def _tone(frequencies_hz: list[float], duration_ms: int, fade_ms: int = 15) -> np.ndarray:
    """Sum of sines with fade-in/fade-out to avoid clicks."""
    n = int(SAMPLE_RATE * duration_ms / 1000)
    t = np.arange(n, dtype=np.float32) / SAMPLE_RATE
    wave_f = np.zeros(n, dtype=np.float32)
    for f in frequencies_hz:
        wave_f += np.sin(2 * np.pi * f * t)
    wave_f /= max(len(frequencies_hz), 1)

    fade_n = int(SAMPLE_RATE * fade_ms / 1000)
    fade_n = min(fade_n, n // 2)
    if fade_n > 0:
        env = np.ones(n, dtype=np.float32)
        env[:fade_n] = np.linspace(0, 1, fade_n)
        env[-fade_n:] = np.linspace(1, 0, fade_n)
        wave_f *= env

    return (wave_f * 0.4 * 32767).astype(np.int16)


def _save(name: str, samples: np.ndarray) -> None:
    path = OUT_DIR / name
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(samples.tobytes())
    print(f"wrote {path}")


def main() -> None:
    # ack: short rising two-tone chirp
    ack = np.concatenate([_tone([880], 80), _tone([1320], 80)])
    _save("ack.wav", ack)

    # error: descending two-tone buzz
    err = np.concatenate([_tone([520], 120), _tone([330], 200)])
    _save("error.wav", err)

    # boot: three-note rising arpeggio
    boot = np.concatenate([_tone([523], 80), _tone([659], 80), _tone([784], 120)])
    _save("boot.wav", boot)


if __name__ == "__main__":
    main()
