"""casper-voice service entrypoint — wires real components and runs forever."""
import logging
import os
import signal
import sys
import threading
import time
import wave
from pathlib import Path

import httpx
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

import logging_config
from voice.audio import AudioFrame
from voice.config import load_config
from voice.converse import ConverseClient
from voice.firstrun import ensure_tts_assets
from voice.hotkey import HotkeyListener
from voice.mic import MicCapture, make_sounddevice_source
from voice.orchestrator import Orchestrator
from voice.recorder import Recorder
from voice.sleep import SleepController
from voice.state import State
from voice.stt import STTClient
from voice.tts import TTSPlayer, synthesize
from voice.wake import WakeListener

log = logging_config.setup("casper.voice", "casper-voice.log")

CUE_DIR = Path(__file__).parent / "sounds"
TTS_CACHE_DIR = Path(__file__).parent / "sounds" / "cache"
WAKE_MODEL_NAME = os.getenv("VOICE_WAKE_MODEL", "hey_jarvis")


def _play_wav_file(path: Path) -> None:
    """Synchronous WAV playback via sounddevice."""
    import sounddevice as sd
    import numpy as np
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    samples = np.frombuffer(raw, dtype=np.int16)
    sd.play(samples, samplerate=sr)
    sd.wait()


class _SounddevicePCMSink:
    """AudioSink for raw 16-bit signed LE mono PCM chunks at 22050 Hz.

    Holds one sounddevice.RawOutputStream open across chunks for gap-free
    playback. The stream is torn down on cancel() and lazily reopened on
    the next play().
    """
    def __init__(self):
        import sounddevice as sd
        from voice.elevenlabs_shared import SAMPLE_RATE
        self._sd = sd
        self._sr = SAMPLE_RATE
        self._stream = None

    def play(self, audio: bytes) -> None:
        if self._stream is None:
            self._stream = self._sd.RawOutputStream(
                samplerate=self._sr, channels=1, dtype="int16",
            )
            self._stream.start()
        self._stream.write(audio)

    def cancel(self) -> None:
        if self._stream is not None:
            try:
                self._stream.abort()
                self._stream.close()
            finally:
                self._stream = None


def _play_pcm_file(path: Path) -> None:
    import sounddevice as sd
    import numpy as np
    from voice.elevenlabs_shared import SAMPLE_RATE
    samples = np.frombuffer(path.read_bytes(), dtype=np.int16)
    sd.play(samples, samplerate=SAMPLE_RATE, blocking=True)


def _make_play_cue(cue_dir: Path, tts_cache_dir: Path):
    wav_cues = {p.stem for p in cue_dir.glob("*.wav")}

    def play(name: str) -> None:
        try:
            if name in wav_cues:
                _play_wav_file(cue_dir / f"{name}.wav")
            else:
                _play_pcm_file(tts_cache_dir / f"{name}.pcm")
        except Exception:
            log.exception("cue %s failed", name)

    return play


class _SubscribingFrameSource:
    """Adapter: MicCapture pushes frames; Recorder pulls.

    Maintains a small FIFO of frames captured while Recorder is consuming.
    """
    def __init__(self, mic: MicCapture):
        import queue
        self._queue: queue.Queue = queue.Queue(maxsize=200)
        self._sub_id = None
        self._mic = mic

    def _enqueue(self, frame: AudioFrame) -> None:
        try:
            self._queue.put_nowait(frame)
        except Exception:
            pass  # drop on full

    def read(self) -> AudioFrame:
        # Lazy-subscribe; Recorder.record() calls read() in a tight loop.
        if self._sub_id is None:
            self._sub_id = self._mic.subscribe(self._enqueue)
        try:
            return self._queue.get(timeout=2)
        except Exception:
            import numpy as np
            return AudioFrame(samples=np.zeros(480, dtype=np.int16), sample_rate=16000)


def main() -> None:
    cfg = load_config()
    log.info("casper-voice starting; api=%s mic=%s hotkey=%s",
             cfg.api_url, cfg.mic_device or "default", cfg.hotkey)

    ensure_tts_assets(out_dir=TTS_CACHE_DIR, synth=synthesize)
    _play_wav_file(CUE_DIR / "boot.wav")

    http = httpx.Client(base_url=cfg.api_url, timeout=cfg.api_timeout_s)
    converse = ConverseClient(
        http=http,
        bearer=cfg.mcp_proxy_token,
        conversation_ttl_s=cfg.conversation_ttl_s,
    )

    elevenlabs_http = httpx.Client(base_url="https://api.elevenlabs.io", timeout=cfg.stt_timeout_s)
    api_key = os.getenv("ELEVENLABS_API_KEY")
    if not api_key:
        log.error("ELEVENLABS_API_KEY not set; cannot start")
        sys.exit(1)
    stt = STTClient(http=elevenlabs_http, api_key=api_key, timeout_s=cfg.stt_timeout_s)

    sink = _SounddevicePCMSink()
    tts = TTSPlayer(sink=sink)

    sleep_ctrl = SleepController(default_duration_s=cfg.sleep_default_s)

    mic_source = make_sounddevice_source(cfg.mic_device)
    mic = MicCapture(source=mic_source)

    recorder_source = _SubscribingFrameSource(mic)
    recorder = Recorder(source=recorder_source, silence_ms=cfg.silence_ms, max_utterance_s=cfg.max_utterance_s)

    wake = WakeListener(
        model_name=WAKE_MODEL_NAME,
        threshold=cfg.wake_threshold,
        threshold_during_playback=cfg.wake_threshold_during_playback,
    )

    orch = Orchestrator(
        recorder=recorder,
        stt=stt,
        converse=converse,
        tts=tts,
        sleep=sleep_ctrl,
        synthesize=synthesize,
        play_cue=_make_play_cue(CUE_DIR, TTS_CACHE_DIR),
    )

    # Hotkey callback must not block the keyboard library's event thread —
    # a full turn (record/STT/converse/TTS) would freeze further hotkeys
    # for 5-10s. Offload to a daemon thread, same as the wake-word path.
    def _on_hotkey_pressed() -> None:
        threading.Thread(target=orch.on_hotkey, daemon=True).start()

    hotkey = HotkeyListener(hotkey=cfg.hotkey, on_pressed=_on_hotkey_pressed)
    backend = hotkey.start()
    log.info("hotkey backend: %s", backend or "DISABLED")

    def on_mic_frame(frame: AudioFrame) -> None:
        wake.set_playing(orch.state.state is State.RESPONDING)
        if wake.process(frame):
            threading.Thread(target=orch.on_wake, daemon=True).start()

    mic.subscribe(on_mic_frame)
    mic.start()

    def sleep_pump() -> None:
        # Emit SLEEP_EXPIRED only on the asleep -> awake edge, not every
        # tick we're awake. (State machine has no IDLE,SLEEP_EXPIRED
        # transition today so the no-op was harmless, but it's a footgun.)
        was_asleep = False
        while not orch.should_stop():
            is_asleep = sleep_ctrl.is_asleep()
            if was_asleep and not is_asleep:
                orch.on_sleep_expired()
            was_asleep = is_asleep
            time.sleep(1)

    threading.Thread(target=sleep_pump, daemon=True).start()

    def shutdown(signum, frame):
        log.info("shutdown signal %s", signum)
        orch.request_stop()
        mic.stop()
        hotkey.stop()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    log.info("casper-voice ready")
    while not orch.should_stop():
        time.sleep(0.2)


if __name__ == "__main__":
    # Required on Windows: a dependency in the import chain (openwakeword
    # / onnxruntime / ...) uses multiprocessing with the 'spawn' start
    # method, which re-imports this module in each child. Without this
    # call the child re-runs main(), grabs the same mic and audio
    # devices, and silently crashes the process tree.
    import multiprocessing
    multiprocessing.freeze_support()
    main()
