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
        assert (tmp_path / f"{name}.pcm").exists()
    assert len(calls) == len(TTS_CUES)


def test_skips_existing_files(tmp_path):
    for name in TTS_CUES:
        (tmp_path / f"{name}.pcm").write_bytes(b"already here")

    calls = []
    def synth_stub(text: str):
        calls.append(text)
        yield b"x"

    ensure_tts_assets(out_dir=tmp_path, synth=synth_stub)
    assert calls == []  # no re-synthesis


def test_partial_synth_failure_does_not_leave_complete_file(tmp_path):
    """If synth raises mid-stream, the failed cue must be retried next run."""
    import pytest
    target_name = next(iter(TTS_CUES))

    def flaky_synth(text):
        yield b"partial"
        raise RuntimeError("synth broke")

    with pytest.raises(RuntimeError):
        ensure_tts_assets(out_dir=tmp_path, synth=flaky_synth)

    target_path = tmp_path / f"{target_name}.pcm"
    assert not target_path.exists(), "partial file must not appear as completed"
    tmp_leftover = tmp_path / f"{target_name}.pcm.tmp"
    assert not tmp_leftover.exists(), "temp file must be cleaned up on error"


def test_partial_existing_renders_only_missing(tmp_path):
    target = next(iter(TTS_CUES))
    for name in TTS_CUES:
        if name == target:
            continue
        (tmp_path / f"{name}.pcm").write_bytes(b"already here")

    calls = []
    def synth_stub(text: str):
        calls.append(text)
        yield b"x"

    ensure_tts_assets(out_dir=tmp_path, synth=synth_stub)
    assert len(calls) == 1
