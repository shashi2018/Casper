"""Orchestrator wires components into the state machine.

We don't mock anything via patch — we hand-build minimal stand-ins for
each collaborator and feed events through. The point is to verify that
component-emitted events drive state transitions correctly.
"""
from unittest.mock import MagicMock

import pytest

from voice.state import State
from voice.orchestrator import Orchestrator


class _FakeConverse:
    """Stateful fake. Either fixed (`response_text`/`continue_`/`raise_`) or
    a `responses` list of (text, continue_) tuples consumed one per send().
    Last entry is repeated if more sends arrive than entries."""
    def __init__(self, *, response_text="ok", continue_=False, raise_=None, responses=None):
        self._fixed = (response_text, continue_)
        self._raise = raise_
        self._responses = list(responses) if responses else None
        self._idx = 0
        self.sent = []

    def send(self, message):
        self.sent.append(message)
        if self._raise:
            raise self._raise
        from voice.converse import ConverseResult
        if self._responses:
            i = min(self._idx, len(self._responses) - 1)
            self._idx += 1
            text, cont = self._responses[i]
        else:
            text, cont = self._fixed
        return ConverseResult(text=text, continue_=cont, conversation_id="x")

    def reset(self):
        pass


class _FakeRecorder:
    def __init__(self, *, audio=b"WAV", had_speech=True):
        self._audio = audio
        self._had_speech = had_speech

    def record(self):
        from voice.recorder import RecordResult
        return RecordResult(audio=self._audio, frames_captured=[], reason="silence", had_speech=self._had_speech)


class _FakeSTT:
    def __init__(self, *, text="hello"):
        self._text = text

    def transcribe(self, audio, content_type="audio/wav"):
        from voice.stt import STTResult
        return STTResult(text=self._text)


class _FakeTTS:
    def __init__(self):
        self.played = []
        self.cancelled = 0
    def play(self, chunks):
        for c in chunks:
            self.played.append(c)
    def cancel(self):
        self.cancelled += 1


class _FakeSleep:
    def __init__(self):
        self._asleep = False
    def sleep(self, *, duration_s=None):
        self._asleep = True
        return duration_s or 1800
    def wake(self):
        self._asleep = False
    def is_asleep(self):
        return self._asleep


def _orch(converse=None, stt=None, recorder=None, tts=None, sleep=None):
    return Orchestrator(
        recorder=recorder or _FakeRecorder(),
        stt=stt or _FakeSTT(),
        converse=converse or _FakeConverse(),
        tts=tts or _FakeTTS(),
        sleep=sleep or _FakeSleep(),
        synthesize=lambda text: [b"chunk1", b"chunk2"],
        play_cue=lambda name: None,
    )


def test_wake_runs_full_turn():
    converse = _FakeConverse(response_text="hi there", continue_=False)
    tts = _FakeTTS()
    orch = _orch(converse=converse, tts=tts)

    orch.on_wake()

    assert orch.state.state is State.IDLE  # ended back at IDLE after TTS_DONE_END
    assert converse.sent == ["hello"]
    assert tts.played == [b"chunk1", b"chunk2"]


def test_wake_continues_when_server_says_continue():
    # First reply continues; second ends. Loop should run two turns and settle at IDLE.
    converse = _FakeConverse(responses=[("first reply", True), ("second reply", False)])
    orch = _orch(converse=converse)

    orch.on_wake()

    assert len(converse.sent) == 2
    assert orch.state.state is State.IDLE


def test_sleep_intent_short_circuits_no_api_call():
    converse = _FakeConverse()
    stt = _FakeSTT(text="go to sleep for 5 minutes")
    sleep = _FakeSleep()
    orch = _orch(converse=converse, stt=stt, sleep=sleep)

    orch.on_wake()

    assert converse.sent == []  # never reached the API
    assert sleep.is_asleep()
    assert orch.state.state is State.ASLEEP


def test_wake_while_asleep_is_ignored():
    sleep = _FakeSleep()
    sleep.sleep(duration_s=60)
    converse = _FakeConverse()
    orch = _orch(converse=converse, sleep=sleep)

    orch.on_wake()
    assert converse.sent == []
    assert orch.state.state is State.ASLEEP


def test_hotkey_while_asleep_wakes_and_listens():
    sleep = _FakeSleep()
    sleep.sleep(duration_s=60)
    converse = _FakeConverse(response_text="ok", continue_=False)
    orch = _orch(converse=converse, sleep=sleep)

    orch.on_hotkey()
    # The state machine should have left ASLEEP via the hotkey path and run a turn.
    assert not sleep.is_asleep()
    assert converse.sent == ["hello"]


def test_api_failure_returns_to_idle_with_error_cue():
    from voice.converse import ConverseError
    cues_played = []
    converse = _FakeConverse(raise_=ConverseError("boom"))
    orch = Orchestrator(
        recorder=_FakeRecorder(),
        stt=_FakeSTT(),
        converse=converse,
        tts=_FakeTTS(),
        sleep=_FakeSleep(),
        synthesize=lambda text: [],
        play_cue=lambda name: cues_played.append(name),
    )
    orch.on_wake()
    assert orch.state.state is State.IDLE
    assert "tts_api_failed" in cues_played


def test_empty_stt_plays_error_no_api_call():
    cues_played = []
    converse = _FakeConverse()
    orch = Orchestrator(
        recorder=_FakeRecorder(),
        stt=_FakeSTT(text=""),
        converse=converse,
        tts=_FakeTTS(),
        sleep=_FakeSleep(),
        synthesize=lambda text: [],
        play_cue=lambda name: cues_played.append(name),
    )
    orch.on_wake()
    assert converse.sent == []
    assert "error" in cues_played
    assert orch.state.state is State.IDLE
