"""Wires components into the state machine.

Pure policy — owns no I/O. Construct it with already-built collaborators
(recorder, stt, converse, tts, sleep, synthesize, play_cue). The entry
points (on_wake, on_hotkey) run a full turn synchronously; the caller
(voice/__main__.py) decides threading.
"""
import logging
from typing import Callable, Iterable

from voice.converse import AuthFailure, ConverseClient, ConverseError
from voice.recorder import Recorder
from voice.sleep import SleepController, parse_sleep_intent
from voice.state import Event, State, VoiceState
from voice.stt import STTClient, STTError
from voice.tts import TTSError, TTSPlayer

log = logging.getLogger("casper.voice.orchestrator")


class Orchestrator:
    def __init__(
        self,
        *,
        recorder: Recorder,
        stt: STTClient,
        converse: ConverseClient,
        tts: TTSPlayer,
        sleep: SleepController,
        synthesize: Callable[[str], Iterable[bytes]],
        play_cue: Callable[[str], None],  # e.g. "ack", "error", "tts_api_failed"
    ):
        self._recorder = recorder
        self._stt = stt
        self._converse = converse
        self._tts = tts
        self._sleep = sleep
        self._synthesize = synthesize
        self._play_cue = play_cue
        self.state = VoiceState()
        self._stop = False

    def request_stop(self) -> None:
        self._stop = True

    def should_stop(self) -> bool:
        return self._stop

    # ---- entry points called from outside threads -------------------------

    def on_wake(self) -> None:
        if self._sleep.is_asleep():
            # Ensure VoiceState reflects the sleep we entered externally.
            if self.state.state is not State.ASLEEP:
                self.state.handle(Event.SLEEP_REQUESTED)
            return  # wake noise ignored while sleeping
        was_responding = self.state.state is State.RESPONDING
        self.state.handle(Event.WAKE)
        if self.state.state is State.LISTENING:
            if was_responding:
                # Barge-in: cancel the in-flight TTS so the previous turn's
                # play() unblocks and exits. The state machine ignores the
                # stale TTS_DONE event that thread emits afterwards.
                self._tts.cancel()
            self._run_turn()

    def on_hotkey(self) -> None:
        # Hotkey wakes from sleep regardless of timer
        if self._sleep.is_asleep():
            self._sleep.wake()
        was_responding = self.state.state is State.RESPONDING
        self.state.handle(Event.HOTKEY_PRESSED)
        if self.state.state is State.LISTENING:
            if was_responding:
                self._tts.cancel()  # PTT barge-in
            self._run_turn()

    def on_sleep_expired(self) -> None:
        self.state.handle(Event.SLEEP_EXPIRED)

    # ---- one full turn (iterative; loops while server says continue=True) -

    def _run_turn(self) -> None:
        while True:
            self._play_cue("listen")  # rising blip: "I'm recording"

            rec_result = self._recorder.record()
            if not rec_result.had_speech:
                self._play_cue("error")
                self.state.handle(Event.SILENCE_TIMEOUT)
                return
            self._play_cue("thinking")  # neutral blip: "got it, working"

            try:
                stt_result = self._stt.transcribe(rec_result.audio)
            except STTError as e:
                log.warning("STT failed: %s", e)
                self._play_cue("tts_stt_failed")
                self.state.handle(Event.SILENCE_TIMEOUT)
                return

            if not stt_result.text:
                self._play_cue("error")
                self.state.handle(Event.SILENCE_TIMEOUT)
                return

            # Client-side sleep intent — short-circuits before /converse and
            # before emitting STT_DONE (so we stay in LISTENING → ASLEEP, not
            # THINKING → unknown).
            sleep_intent = parse_sleep_intent(stt_result.text)
            if sleep_intent is not None:
                self._play_cue("tts_sleep_ack")
                self._sleep.sleep(duration_s=sleep_intent.duration_s)
                self.state.handle(Event.SLEEP_REQUESTED)
                return

            self.state.handle(Event.STT_DONE)

            try:
                result = self._converse.send(stt_result.text)
            except AuthFailure:
                log.error("auth failure — stopping loop; rotate MCP_PROXY_TOKEN")
                self._play_cue("error")
                self.state.handle(Event.TURN_ERROR)
                self._stop = True
                return
            except ConverseError as e:
                log.warning("/converse failed: %s", e)
                self._play_cue("tts_api_failed")
                self.state.handle(Event.TURN_ERROR)
                return

            self.state.handle(Event.RESPONSE_READY)

            try:
                self._tts.play(self._synthesize(result.text))
            except TTSError as e:
                log.warning("TTS playback failed: %s", e)
                self._play_cue("error")
                self.state.handle(Event.TURN_ERROR)
                return

            if result.continue_:
                self.state.handle(Event.TTS_DONE_CONTINUE)
                continue  # loop and run another turn
            else:
                self.state.handle(Event.TTS_DONE_END)
                return
