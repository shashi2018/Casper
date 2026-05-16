"""VoiceLoop state machine.

I/O-free. The orchestrator (voice/__main__.py) feeds events; this module
just decides the next state.
"""
from enum import Enum, auto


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


class VoiceState:
    def __init__(self) -> None:
        self.state: State = State.IDLE
        self.history: list[tuple[State, Event, State]] = []

    def handle(self, event: Event) -> State:
        next_state = _TRANSITIONS.get((self.state, event), self.state)
        if next_state is not self.state:
            self.history.append((self.state, event, next_state))
            self.state = next_state
        return self.state
