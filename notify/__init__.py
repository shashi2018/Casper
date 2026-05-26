"""Proactive notification delivery layer.

Two channels:
- PushoverClient: push to phone via pushover.net (urgent only).
- NotificationQueue: in-memory queue, persisted to disk, drained on the
  next reactive /ask or /converse turn (non-urgent accumulation).

NotifyRouter picks the channel from a declared Urgency level; triggers
declare urgency, not channel. This keeps the policy in one place.
"""
from notify.pushover import PushoverClient
from notify.queue import NotificationQueue, QueuedNotification
from notify.router import NotifyRouter
from notify.types import Urgency

__all__ = [
    "NotificationQueue",
    "NotifyRouter",
    "PushoverClient",
    "QueuedNotification",
    "Urgency",
]
