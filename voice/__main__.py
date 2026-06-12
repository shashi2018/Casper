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
from voice.firstrun import ensure_earcons, ensure_tts_assets
from voice.hotkey import HotkeyListener
from voice.mic import MicCapture, make_sounddevice_source, resolve_device
from voice.orchestrator import Orchestrator
from voice.recorder import Recorder
from voice.sleep import SleepController
from voice.state import State
from voice.stt import STTClient
from voice.tts import TTSPlayer, synthesize
from voice.wake import WakeListener, resolve_model_spec

log = logging_config.setup("casper.voice", "casper-voice.log")

# logging_config writes ONLY to logs/casper-voice.log with propagate=False,
# so without this handler the console shows nothing — a crash and a clean
# exit looked identical (the "silent exit" bug). Mirror voice logs (and,
# via propagation, the orchestrator/mic/tts child loggers) to stderr so the
# operator running `python -m voice` actually sees startup and errors.
_console = logging.StreamHandler(sys.stderr)
_console.setFormatter(logging.Formatter("%(asctime)s | %(levelname)-7s | %(name)s | %(message)s"))
log.addHandler(_console)


def _banner(msg: str) -> None:
    """Unmissable lifecycle line straight to the terminal (ASCII only —
    the Windows console is cp1252 and chokes on smart quotes/em dashes)."""
    print(msg, file=sys.stderr, flush=True)


def _log_audio_devices(sd) -> None:
    """Log the selectable audio devices + current defaults at startup.

    Bluetooth headsets (e.g. Shokz) come and go and shift device indices;
    seeing the live list is the fastest way to diagnose 'wrong mic' or
    'output went to the 8kHz hands-free profile'.
    """
    try:
        default_in, default_out = sd.default.device
        log.info("audio defaults: input=%s output=%s", default_in, default_out)
        for i, d in enumerate(sd.query_devices()):
            if d["max_input_channels"] or d["max_output_channels"]:
                log.info(
                    "  audio[%d] %s (in=%d out=%d @%dHz)",
                    i, d["name"], d["max_input_channels"],
                    d["max_output_channels"], int(d["default_samplerate"]),
                )
    except Exception:
        log.exception("could not enumerate audio devices")


def _pin_output_device(sd) -> None:
    """Pin playback to VOICE_OUTPUT_DEVICE (index or name substring).

    Setting sd.default.device routes BOTH the cue files and TTS playback,
    letting the user keep the mic on a Bluetooth headset while sending
    audio out the laptop speaker — avoiding the 8kHz hands-free profile
    that makes simultaneous BT mic+playback sound crackly/thin.
    """
    raw = os.getenv("VOICE_OUTPUT_DEVICE")
    if not raw:
        return
    idx = resolve_device(sd, raw, "output")
    if idx is None:
        log.warning("VOICE_OUTPUT_DEVICE=%r not found; using system default output", raw)
        return
    sd.default.device = (sd.default.device[0], idx)
    log.info("output device pinned to %r -> [%d] %s", raw, idx, sd.query_devices(idx)["name"])


CUE_DIR = Path(__file__).parent / "sounds"
TTS_CACHE_DIR = Path(__file__).parent / "sounds" / "cache"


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
    """AudioSink for a complete raw 16-bit signed LE mono PCM utterance
    at 22050 Hz.

    Plays the whole buffer in one blocking sd.play() call — the same
    path the cue files use, which plays cleanly. (A previous version
    streamed per-chunk into a RawOutputStream, but its small output
    buffer underran between network-paced writes and cracked the audio.
    TTSPlayer now buffers the full utterance and hands it here once.)
    """
    def __init__(self):
        import sounddevice as sd
        import numpy as np
        from voice.elevenlabs_shared import SAMPLE_RATE
        self._sd = sd
        self._np = np
        self._sr = SAMPLE_RATE

    def play(self, audio: bytes) -> None:
        # int16 is 2 bytes; guard against a stray odd byte so frombuffer
        # never raises (ElevenLabs PCM chunks are even, but be safe).
        usable = audio[: len(audio) - (len(audio) % 2)]
        samples = self._np.frombuffer(usable, dtype="<i2")
        self._sd.play(samples, samplerate=self._sr, blocking=True)

    def cancel(self) -> None:
        # Interrupts an in-flight sd.play() from another thread (barge-in).
        self._sd.stop()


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

    import sounddevice as sd
    _log_audio_devices(sd)
    _pin_output_device(sd)

    ensure_tts_assets(out_dir=TTS_CACHE_DIR, synth=synthesize)
    ensure_earcons(cue_dir=CUE_DIR)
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
        http.close()
        elevenlabs_http.close()
        sys.exit(1)
    stt = STTClient(http=elevenlabs_http, api_key=api_key, timeout_s=cfg.stt_timeout_s)

    sink = _SounddevicePCMSink()
    tts = TTSPlayer(sink=sink)

    sleep_ctrl = SleepController(default_duration_s=cfg.sleep_default_s)

    mic_source = make_sounddevice_source(cfg.mic_device)
    mic = MicCapture(source=mic_source)

    recorder_source = _SubscribingFrameSource(mic)
    recorder = Recorder(source=recorder_source, silence_ms=cfg.silence_ms, max_utterance_s=cfg.max_utterance_s)

    resolved = [resolve_model_spec(s) for s in cfg.wake_models]
    resolved_pairs = [(oww, key) for r in resolved if r is not None for oww, key in [r]]
    if not resolved_pairs:
        log.error("no valid wake models found; cannot start")
        sys.exit(1)
    oww_args = [oww for oww, _ in resolved_pairs]
    model_keys = [key for _, key in resolved_pairs]
    log.info("wake models: %s", model_keys)

    wake = WakeListener(
        wakeword_models=oww_args,
        model_keys=model_keys,
        thresholds=cfg.wake_model_thresholds,
        threshold_during_playback=cfg.wake_threshold_during_playback,
        cooldown_s=cfg.wake_cooldown_s,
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
        # Just request stop; the finally block below owns device release so
        # cleanup runs on every exit path (signal, clean, or crash).
        log.info("shutdown signal %s", signum)
        orch.request_stop()

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    log.info("casper-voice ready")
    _banner(f"casper-voice ready - models:[{' | '.join(model_keys)}] or press {cfg.hotkey}")
    try:
        while not orch.should_stop():
            time.sleep(0.2)
    finally:
        log.info("casper-voice shutting down; releasing mic + hotkey")
        orch.request_stop()
        try:
            mic.stop()
        except Exception:
            log.exception("mic.stop() failed during shutdown")
        try:
            hotkey.stop()
        except Exception:
            log.exception("hotkey.stop() failed during shutdown")
        for client in (http, elevenlabs_http):
            try:
                client.close()
            except Exception:
                pass


if __name__ == "__main__":
    # Required on Windows: a dependency in the import chain (openwakeword
    # / onnxruntime / ...) uses multiprocessing with the 'spawn' start
    # method, which re-imports this module in each child. Without this
    # call the child re-runs main(), grabs the same mic and audio
    # devices, and silently crashes the process tree.
    import multiprocessing
    multiprocessing.freeze_support()

    _banner("casper-voice booting...")
    try:
        main()
    except KeyboardInterrupt:
        _banner("casper-voice interrupted - shutting down.")
    except SystemExit as e:
        if e.code not in (0, None):
            _banner(f"casper-voice FAILED: exited with code {e.code} - see logs/casper-voice.log")
        raise
    except Exception as e:
        # The whole point: never die silently again. log.exception writes
        # the full traceback to BOTH logs/casper-voice.log and stderr (via
        # the console handler added above).
        log.exception("casper-voice crashed")
        _banner(f"casper-voice FAILED: {type(e).__name__}: {e}")
        sys.exit(1)
    finally:
        _banner("casper-voice stopped.")
