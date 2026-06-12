"""Unit tests for voice.config — env-var loader, defaults, types.

These are direct-import unit tests (NOT the project's usual HTTP black-box
style), matching the documented exception in tests/test_memory.py test 9:
config has no HTTP surface, so direct-import is the only sensible coverage.
"""
import dataclasses

import pytest

from voice.config import VoiceConfig, load_config


def test_load_config_defaults(monkeypatch):
    for key in [
        "VOICE_CASPER_URL",
        "CASPER_API_URL",
        "VOICE_MIC_DEVICE",
        "VOICE_WAKE_THRESHOLD",
        "VOICE_WAKE_THRESHOLD_DURING_PLAYBACK",
        "VOICE_WAKE_COOLDOWN",
        "VOICE_WAKE_MODELS",
        "VOICE_WAKE_THRESHOLD_HEY_JARVIS",
        "VOICE_SILENCE_MS",
        "VOICE_MAX_UTTERANCE_S",
        "VOICE_STT_TIMEOUT_S",
        "VOICE_API_TIMEOUT_S",
        "VOICE_HOTKEY",
        "VOICE_SLEEP_DEFAULT_S",
        "VOICE_CONVERSATION_TTL_S",
        "MCP_PROXY_TOKEN",
    ]:
        monkeypatch.delenv(key, raising=False)

    cfg = load_config()
    assert cfg.api_url == "http://127.0.0.1:8000"
    assert cfg.mic_device is None  # None = system default device
    assert cfg.wake_threshold == 0.5
    assert cfg.wake_threshold_during_playback == 0.7
    assert cfg.wake_cooldown_s == 1.5
    assert cfg.wake_models == ("hey_jarvis",)
    assert cfg.wake_model_thresholds == {"hey_jarvis": 0.5}
    assert cfg.silence_ms == 800
    assert cfg.max_utterance_s == 15
    assert cfg.stt_timeout_s == 8
    assert cfg.api_timeout_s == 30
    assert cfg.hotkey == "ctrl+alt+space"
    assert cfg.sleep_default_s == 1800  # 30 min
    assert cfg.conversation_ttl_s == 300  # 5 min, mirrors server-side TTL
    assert cfg.mcp_proxy_token is None


def test_load_config_overrides(monkeypatch):
    monkeypatch.setenv("CASPER_API_URL", "http://example:9000")
    monkeypatch.setenv("VOICE_MIC_DEVICE", "USB Audio")
    monkeypatch.setenv("VOICE_WAKE_THRESHOLD", "0.6")
    monkeypatch.setenv("VOICE_SILENCE_MS", "1200")
    monkeypatch.setenv("VOICE_HOTKEY", "ctrl+alt+c")
    monkeypatch.setenv("MCP_PROXY_TOKEN", "secret-bearer")

    cfg = load_config()
    assert cfg.api_url == "http://example:9000"
    assert cfg.mic_device == "USB Audio"
    assert cfg.wake_threshold == 0.6
    assert cfg.silence_ms == 1200
    assert cfg.hotkey == "ctrl+alt+c"
    assert cfg.mcp_proxy_token == "secret-bearer"


def test_voice_casper_url_takes_priority_over_casper_api_url(monkeypatch):
    monkeypatch.setenv("VOICE_CASPER_URL", "http://127.0.0.1:8000")
    monkeypatch.setenv("CASPER_API_URL", "https://mcp.example.org")
    cfg = load_config()
    assert cfg.api_url == "http://127.0.0.1:8000"


def test_load_config_rejects_bad_threshold(monkeypatch):
    monkeypatch.setenv("VOICE_WAKE_THRESHOLD", "1.5")
    with pytest.raises(ValueError, match="VOICE_WAKE_THRESHOLD"):
        load_config()


def test_load_config_rejects_bad_threshold_during_playback(monkeypatch):
    monkeypatch.setenv("VOICE_WAKE_THRESHOLD_DURING_PLAYBACK", "1.5")
    with pytest.raises(ValueError, match="VOICE_WAKE_THRESHOLD_DURING_PLAYBACK"):
        load_config()


def test_load_config_rejects_non_numeric_threshold(monkeypatch):
    monkeypatch.setenv("VOICE_WAKE_THRESHOLD", "yes")
    with pytest.raises(ValueError, match="VOICE_WAKE_THRESHOLD"):
        load_config()


def test_load_config_rejects_non_numeric_int_env(monkeypatch):
    monkeypatch.setenv("VOICE_SILENCE_MS", "lots")
    with pytest.raises(ValueError, match="VOICE_SILENCE_MS"):
        load_config()


def test_load_config_wake_models_override(monkeypatch):
    monkeypatch.setenv("VOICE_WAKE_MODELS", "hey_jarvis,hey_casper")
    monkeypatch.setenv("VOICE_WAKE_THRESHOLD", "0.5")
    monkeypatch.delenv("VOICE_WAKE_THRESHOLD_HEY_JARVIS", raising=False)
    monkeypatch.delenv("VOICE_WAKE_THRESHOLD_HEY_CASPER", raising=False)
    cfg = load_config()
    assert cfg.wake_models == ("hey_jarvis", "hey_casper")
    assert cfg.wake_model_thresholds == {"hey_jarvis": 0.5, "hey_casper": 0.5}


def test_load_config_per_model_threshold_override(monkeypatch):
    monkeypatch.setenv("VOICE_WAKE_MODELS", "hey_jarvis,hey_casper")
    monkeypatch.setenv("VOICE_WAKE_THRESHOLD", "0.5")
    monkeypatch.setenv("VOICE_WAKE_THRESHOLD_HEY_CASPER", "0.45")
    monkeypatch.delenv("VOICE_WAKE_THRESHOLD_HEY_JARVIS", raising=False)
    cfg = load_config()
    assert cfg.wake_model_thresholds["hey_jarvis"] == 0.5
    assert cfg.wake_model_thresholds["hey_casper"] == 0.45


def test_load_config_per_model_threshold_rejects_out_of_range(monkeypatch):
    monkeypatch.setenv("VOICE_WAKE_MODELS", "hey_casper")
    monkeypatch.setenv("VOICE_WAKE_THRESHOLD_HEY_CASPER", "1.5")
    with pytest.raises(ValueError, match="VOICE_WAKE_THRESHOLD_HEY_CASPER"):
        load_config()


def test_load_config_wake_models_whitespace_stripped(monkeypatch):
    monkeypatch.setenv("VOICE_WAKE_MODELS", " hey_jarvis , hey_casper ")
    cfg = load_config()
    assert cfg.wake_models == ("hey_jarvis", "hey_casper")


def test_voice_config_is_frozen():
    cfg = VoiceConfig(
        api_url="http://x",
        mic_device=None,
        wake_threshold=0.5,
        wake_threshold_during_playback=0.7,
        wake_cooldown_s=1.5,
        silence_ms=800,
        max_utterance_s=15,
        stt_timeout_s=3,
        api_timeout_s=10,
        hotkey="ctrl+shift+space",
        sleep_default_s=1800,
        conversation_ttl_s=300,
        mcp_proxy_token=None,
    )
    with pytest.raises(dataclasses.FrozenInstanceError):
        cfg.api_url = "mutated"  # type: ignore[misc]
