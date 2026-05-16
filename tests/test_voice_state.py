"""VoiceState — pure transition tests.

The state machine is intentionally I/O-free. Every transition in
docs/superpowers/specs/2026-05-16-stage2-voice-loop-design.md is covered.
"""
import pytest

from voice.state import Event, State, VoiceState


def test_initial_state_is_idle():
    s = VoiceState()
    assert s.state is State.IDLE


# -- IDLE transitions --

def test_idle_wake_to_listening():
    s = VoiceState()
    s.handle(Event.WAKE)
    assert s.state is State.LISTENING


def test_idle_hotkey_to_listening():
    s = VoiceState()
    s.handle(Event.HOTKEY_PRESSED)
    assert s.state is State.LISTENING


def test_idle_ignores_irrelevant_events():
    s = VoiceState()
    for e in [Event.STT_DONE, Event.TTS_DONE_CONTINUE, Event.TTS_DONE_END, Event.SLEEP_EXPIRED]:
        s.handle(e)
        assert s.state is State.IDLE


# -- LISTENING transitions --

def test_listening_stt_done_to_thinking():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    assert s.state is State.THINKING


def test_listening_silence_timeout_to_idle():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.SILENCE_TIMEOUT)
    assert s.state is State.IDLE


# -- THINKING transitions --

def test_thinking_response_ready_to_responding():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.RESPONSE_READY)
    assert s.state is State.RESPONDING


def test_thinking_error_to_idle():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.TURN_ERROR)
    assert s.state is State.IDLE


# -- RESPONDING transitions --

def test_responding_tts_done_continue_to_listening():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.RESPONSE_READY)
    s.handle(Event.TTS_DONE_CONTINUE)
    assert s.state is State.LISTENING


def test_responding_tts_done_end_to_idle():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.RESPONSE_READY)
    s.handle(Event.TTS_DONE_END)
    assert s.state is State.IDLE


def test_responding_barge_in_to_listening():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.RESPONSE_READY)
    s.handle(Event.WAKE)  # wake during RESPONDING = barge-in
    assert s.state is State.LISTENING


def test_responding_hotkey_barge_in_to_listening():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    s.handle(Event.RESPONSE_READY)
    s.handle(Event.HOTKEY_PRESSED)
    assert s.state is State.LISTENING


# -- ASLEEP transitions --

def test_idle_sleep_command_to_asleep():
    s = VoiceState()
    s.handle(Event.SLEEP_REQUESTED)
    assert s.state is State.ASLEEP


def test_asleep_ignores_wake_events():
    s = VoiceState()
    s.handle(Event.SLEEP_REQUESTED)
    s.handle(Event.WAKE)
    assert s.state is State.ASLEEP


def test_asleep_sleep_expired_to_idle():
    s = VoiceState()
    s.handle(Event.SLEEP_REQUESTED)
    s.handle(Event.SLEEP_EXPIRED)
    assert s.state is State.IDLE


def test_asleep_hotkey_to_listening():
    """PTT from sleep wakes AND immediately starts listening."""
    s = VoiceState()
    s.handle(Event.SLEEP_REQUESTED)
    s.handle(Event.HOTKEY_PRESSED)
    assert s.state is State.LISTENING


# -- Transition log (for debugging) --

def test_transition_log_records_changes():
    s = VoiceState()
    s.handle(Event.WAKE)
    s.handle(Event.STT_DONE)
    assert s.history[-2:] == [
        (State.IDLE, Event.WAKE, State.LISTENING),
        (State.LISTENING, Event.STT_DONE, State.THINKING),
    ]
