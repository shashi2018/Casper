"""Cross-module types for the notify package.

Lives here (not in router.py) so skills/base.py can depend on Urgency
without pulling in PushoverClient + the requests dependency.
"""
from enum import Enum


class Urgency(Enum):
    URGENT = "urgent"  # Pushover (taps the user on the shoulder)
    QUIET = "quiet"    # queue, surfaced on next reactive turn
