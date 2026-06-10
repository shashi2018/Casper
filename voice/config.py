"""Voice loop configuration loaded from environment variables.

All knobs live here. Defaults are tuned for the Lenovo (i7-5600U, 12GB)
and the existing Casper API on :8000.
"""
import os
from dataclasses import dataclass


@dataclass(frozen=True)
class VoiceConfig:
    api_url: str
    mic_device: str | None
    wake_threshold: float
    wake_threshold_during_playback: float
    silence_ms: int
    max_utterance_s: int
    stt_timeout_s: int
    api_timeout_s: int
    hotkey: str
    sleep_default_s: int
    conversation_ttl_s: int
    mcp_proxy_token: str | None


def _float_in_unit(name: str, raw: str) -> float:
    try:
        v = float(raw)
    except ValueError:
        raise ValueError(f"{name} must be a float in [0, 1]; got {raw!r}")
    if not 0.0 <= v <= 1.0:
        raise ValueError(f"{name} must be in [0, 1]; got {v}")
    return v


def _int_env(name: str, default: str) -> int:
    raw = os.getenv(name, default)
    try:
        return int(raw)
    except ValueError:
        raise ValueError(f"{name} must be an integer; got {raw!r}")


def load_config() -> VoiceConfig:
    wt_raw = os.getenv("VOICE_WAKE_THRESHOLD", "0.5")
    wtp_raw = os.getenv("VOICE_WAKE_THRESHOLD_DURING_PLAYBACK", "0.7")

    return VoiceConfig(
        api_url=os.getenv("CASPER_API_URL", "http://127.0.0.1:8000"),
        mic_device=os.getenv("VOICE_MIC_DEVICE") or None,
        wake_threshold=_float_in_unit("VOICE_WAKE_THRESHOLD", wt_raw),
        wake_threshold_during_playback=_float_in_unit(
            "VOICE_WAKE_THRESHOLD_DURING_PLAYBACK", wtp_raw
        ),
        silence_ms=_int_env("VOICE_SILENCE_MS", "800"),
        max_utterance_s=_int_env("VOICE_MAX_UTTERANCE_S", "15"),
        stt_timeout_s=_int_env("VOICE_STT_TIMEOUT_S", "8"),
        api_timeout_s=_int_env("VOICE_API_TIMEOUT_S", "30"),
        hotkey=os.getenv("VOICE_HOTKEY", "ctrl+shift+space"),
        sleep_default_s=_int_env("VOICE_SLEEP_DEFAULT_S", "1800"),
        conversation_ttl_s=_int_env("VOICE_CONVERSATION_TTL_S", "300"),
        mcp_proxy_token=os.getenv("MCP_PROXY_TOKEN") or None,
    )
