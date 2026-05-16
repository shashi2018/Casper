"""Sleep / mute state + intent parser.

Sleep is detected client-side from STT transcripts BEFORE forwarding to
/converse, so the API and phone path see no impact.
"""
import re
import time
from dataclasses import dataclass
from typing import Callable


# Words → integer multipliers. Kept small on purpose; expand only if real
# usage shows we need more.
_NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "fifteen": 15, "twenty": 20, "thirty": 30, "forty-five": 45, "sixty": 60,
}

_SLEEP_VERB_RE = re.compile(r"\b(sleep|go to sleep|mute)\b")
_DURATION_RE = re.compile(
    r"\bfor\s+([0-9]+|[a-z\-]+)\s+(minute|minutes|min|mins|hour|hours|hr|hrs)\b"
)


@dataclass(frozen=True)
class SleepIntent:
    duration_s: int | None  # None = use controller default


def parse_sleep_intent(text: str) -> SleepIntent | None:
    """Return SleepIntent if `text` is a sleep command; otherwise None."""
    if not text:
        return None
    t = text.lower().strip().rstrip(".!?")

    # Require the verb to appear as a whole word: matches "sleep", "go to sleep",
    # "mute", "mute yourself"; rejects "sleeper agent".
    if not _SLEEP_VERB_RE.search(t):
        return None

    # Look for an optional "for <N> <unit>" tail.
    m = _DURATION_RE.search(t)
    if not m:
        return SleepIntent(duration_s=None)

    raw_n, unit = m.group(1), m.group(2)
    if raw_n.isdigit():
        n = int(raw_n)
    elif raw_n in _NUMBER_WORDS:
        n = _NUMBER_WORDS[raw_n]
    else:
        # Unknown number word — don't recognize this as a sleep intent at
        # all. Returning SleepIntent(duration_s=None) would default-sleep,
        # which surprises users on STT misrecognitions ("foobar minutes").
        return None

    if n <= 0:
        return None

    multiplier = 3600 if unit.startswith("hour") or unit.startswith("hr") else 60
    return SleepIntent(duration_s=n * multiplier)


class SleepController:
    def __init__(
        self,
        *,
        default_duration_s: int,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._default_s = default_duration_s
        self._clock = clock
        self._asleep_until: float | None = None  # absolute clock time

    def sleep(self, *, duration_s: int | None) -> int:
        """Enter sleep. Returns the effective duration in seconds."""
        effective = duration_s if duration_s is not None else self._default_s
        self._asleep_until = self._clock() + effective
        return effective

    def wake(self) -> None:
        self._asleep_until = None

    def is_asleep(self) -> bool:
        if self._asleep_until is None:
            return False
        if self._clock() >= self._asleep_until:
            self._asleep_until = None
            return False
        return True
