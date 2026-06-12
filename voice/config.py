"""Voice loop configuration loaded from environment variables.

All knobs live here. Defaults are tuned for the Lenovo (i7-5600U, 12GB)
and the existing Casper API on :8000.
"""
import os
from dataclasses import dataclass, field
from pathlib import Path


@dataclass(frozen=True)
class VoiceConfig:
    api_url: str
    mic_device: str | None
    wake_threshold: float
    wake_threshold_during_playback: float
    wake_cooldown_s: float
    silence_ms: int
    max_utterance_s: int
    stt_timeout_s: int
    api_timeout_s: int
    hotkey: str
    sleep_default_s: int
    conversation_ttl_s: int
    mcp_proxy_token: str | None
    # Multi-model wake support — defaults preserve backward compat with direct
    # VoiceConfig construction in tests.
    wake_models: tuple[str, ...] = ("hey_jarvis",)
    wake_model_thresholds: dict[str, float] = field(default_factory=dict)


def _float_in_unit(name: str, raw: str) -> float:
    try:
        v = float(raw)
    except ValueError:
        raise ValueError(f"{name} must be a float in [0, 1]; got {raw!r}")
    if not 0.0 <= v <= 1.0:
        raise ValueError(f"{name} must be in [0, 1]; got {v}")
    return v


def _float_env(name: str, default: str) -> float:
    raw = os.getenv(name, default)
    try:
        return float(raw)
    except ValueError:
        raise ValueError(f"{name} must be a float; got {raw!r}")


def _int_env(name: str, default: str) -> int:
    raw = os.getenv(name, default)
    try:
        return int(raw)
    except ValueError:
        raise ValueError(f"{name} must be an integer; got {raw!r}")


def _model_key_from_spec(spec: str) -> str:
    """Derive the canonical model key (predict() dict key) from a spec string.

    Paths (absolute or ending in .onnx) → stem.  Bare names → the name itself.
    """
    p = Path(spec)
    if p.suffix.lower() == ".onnx" or p.is_absolute():
        return p.stem
    return spec


def _parse_wake_models(raw: str) -> tuple[str, ...]:
    return tuple(s.strip() for s in raw.split(",") if s.strip())


def _load_wake_model_thresholds(specs: tuple[str, ...], default: float) -> dict[str, float]:
    thresholds: dict[str, float] = {}
    for spec in specs:
        key = _model_key_from_spec(spec)
        env_var = f"VOICE_WAKE_THRESHOLD_{key.upper().replace('-', '_')}"
        raw = os.getenv(env_var)
        if raw is not None:
            thresholds[key] = _float_in_unit(env_var, raw)
        else:
            thresholds[key] = default
    return thresholds


def load_config() -> VoiceConfig:
    wt_raw = os.getenv("VOICE_WAKE_THRESHOLD", "0.5")
    wtp_raw = os.getenv("VOICE_WAKE_THRESHOLD_DURING_PLAYBACK", "0.7")
    wake_threshold = _float_in_unit("VOICE_WAKE_THRESHOLD", wt_raw)
    wake_models = _parse_wake_models(os.getenv("VOICE_WAKE_MODELS", "hey_jarvis"))

    return VoiceConfig(
        api_url=os.getenv("VOICE_CASPER_URL") or os.getenv("CASPER_API_URL", "http://127.0.0.1:8000"),
        mic_device=os.getenv("VOICE_MIC_DEVICE") or None,
        wake_threshold=wake_threshold,
        wake_threshold_during_playback=_float_in_unit(
            "VOICE_WAKE_THRESHOLD_DURING_PLAYBACK", wtp_raw
        ),
        wake_cooldown_s=_float_env("VOICE_WAKE_COOLDOWN", "1.5"),
        silence_ms=_int_env("VOICE_SILENCE_MS", "800"),
        max_utterance_s=_int_env("VOICE_MAX_UTTERANCE_S", "15"),
        stt_timeout_s=_int_env("VOICE_STT_TIMEOUT_S", "8"),
        api_timeout_s=_int_env("VOICE_API_TIMEOUT_S", "30"),
        hotkey=os.getenv("VOICE_HOTKEY", "ctrl+alt+space"),
        sleep_default_s=_int_env("VOICE_SLEEP_DEFAULT_S", "1800"),
        conversation_ttl_s=_int_env("VOICE_CONVERSATION_TTL_S", "300"),
        mcp_proxy_token=os.getenv("MCP_PROXY_TOKEN") or None,
        wake_models=wake_models,
        wake_model_thresholds=_load_wake_model_thresholds(wake_models, wake_threshold),
    )
