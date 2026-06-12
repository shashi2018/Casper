"""VoiceLoop state machine.

I/O-free. The orchestrator (voice/__main__.py) feeds events; this module
just decides the next state.
"""
import time
from enum import Enum, auto
from typing import Callable


class State(Enum):
    IDLE = auto()
    LISTENING = auto()
    THINKING = auto()
    RESPONDING = auto()
    ASLEEP = auto()


class Event(Enum):
    WAKE = auto()
    HOTKEY_PRESSED = auto()
    SILENCE_TIMEOUT = auto()
    STT_DONE = auto()
    RESPONSE_READY = auto()
    TTS_DONE_CONTINUE = auto()
    TTS_DONE_END = auto()
    TURN_ERROR = auto()
    SLEEP_REQUESTED = auto()
    SLEEP_EXPIRED = auto()


# Transition table: (current_state, event) -> next_state.
# Pairs not in this map are ignored (state unchanged).
_TRANSITIONS: dict[tuple[State, Event], State] = {
    # IDLE
    (State.IDLE, Event.WAKE): State.LISTENING,
    (State.IDLE, Event.HOTKEY_PRESSED): State.LISTENING,
    (State.IDLE, Event.SLEEP_REQUESTED): State.ASLEEP,
    # LISTENING
    (State.LISTENING, Event.STT_DONE): State.THINKING,
    (State.LISTENING, Event.SILENCE_TIMEOUT): State.IDLE,
    (State.LISTENING, Event.SLEEP_REQUESTED): State.ASLEEP,
    # THINKING
    (State.THINKING, Event.RESPONSE_READY): State.RESPONDING,
    (State.THINKING, Event.TURN_ERROR): State.IDLE,
    # RESPONDING
    (State.RESPONDING, Event.TTS_DONE_CONTINUE): State.LISTENING,
    (State.RESPONDING, Event.TTS_DONE_END): State.IDLE,
    (State.RESPONDING, Event.WAKE): State.LISTENING,       # barge-in
    (State.RESPONDING, Event.HOTKEY_PRESSED): State.LISTENING,  # PTT barge-in
    (State.RESPONDING, Event.TURN_ERROR): State.IDLE,
    # ASLEEP
    (State.ASLEEP, Event.SLEEP_EXPIRED): State.IDLE,
    (State.ASLEEP, Event.HOTKEY_PRESSED): State.LISTENING,  # PTT wakes + listens
}


_BARGE_IN_GRACE_S = 1.5
_BARGE_IN_EVENTS = frozenset({Event.WAKE, Event.HOTKEY_PRESSED})


class VoiceState:
    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self.state: State = State.IDLE
        self.history: list[tuple[State, Event, State]] = []
        self._clock = clock
        self._responding_since: float = 0.0

    def handle(self, event: Event) -> State:
        # Suppress barge-in for the first 1.5s of RESPONDING — lets the reply
        # start before an impatient re-press can cancel it.
        if (self.state is State.RESPONDING
                and event in _BARGE_IN_EVENTS
                and self._clock() - self._responding_since < _BARGE_IN_GRACE_S):
            return self.state

        next_state = _TRANSITIONS.get((self.state, event), self.state)
        if next_state is not self.state:
            if next_state is State.RESPONDING:
                self._responding_since = self._clock()
            self.history.append((self.state, event, next_state))
            self.state = next_state
        return self.state
