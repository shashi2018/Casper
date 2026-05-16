"""ensure_tts_assets is idempotent and skips re-rendering when files exist."""
from pathlib import Path

from voice.firstrun import TTS_CUES, ensure_tts_assets


def test_renders_missing_files(tmp_path):
    calls = []
    def synth_stub(text: str):
        calls.append(text)
        yield b"\xff\xfb"  # garbage 'MP3' magic for the test
        yield b"more"

    ensure_tts_assets(out_dir=tmp_path, synth=synth_stub)
    for name in TTS_CUES:
        assert (tmp_path / f"{name}.mp3").exists()
    assert len(calls) == len(TTS_CUES)


def test_skips_existing_files(tmp_path):
    for name in TTS_CUES:
        (tmp_path / f"{name}.mp3").write_bytes(b"already here")

    calls = []
    def synth_stub(text: str):
        calls.append(text)
        yield b"x"

    ensure_tts_assets(out_dir=tmp_path, synth=synth_stub)
    assert calls == []  # no re-synthesis


def test_partial_existing_renders_only_missing(tmp_path):
    target = next(iter(TTS_CUES))
    for name in TTS_CUES:
        if name == target:
            continue
        (tmp_path / f"{name}.mp3").write_bytes(b"already here")

    calls = []
    def synth_stub(text: str):
        calls.append(text)
        yield b"x"

    ensure_tts_assets(out_dir=tmp_path, synth=synth_stub)
    assert len(calls) == 1
