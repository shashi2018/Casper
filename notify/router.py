"""Route a notification to Pushover or the queue based on declared urgency.

Triggers declare urgency, not channel — that keeps the policy here. If
later we want "between 10pm and 7am route everything to queue", it
lives in one method and every trigger inherits the change.
"""
import logging

from notify.pushover import PushoverClient
from notify.queue import NotificationQueue
from notify.types import Urgency

log = logging.getLogger(__name__)


class NotifyRouter:
    def __init__(
        self,
        *,
        pushover: PushoverClient | None = None,
        queue: NotificationQueue | None = None,
    ):
        self.pushover = pushover or PushoverClient()
        self.queue = queue or NotificationQueue()

    def send(
        self,
        title: str,
        message: str,
        *,
        urgency: Urgency,
        source_skill: str,
    ) -> dict:
        """Route the notification. Returns delivery metadata.

        Shape:
            {"delivered_via": "pushover"|"queue", "ok": True,
             "fallback_reason": "..."}  # fallback_reason only on fallback
        """
        if urgency is Urgency.URGENT and self.pushover.enabled:
            if self.pushover.send(title, message):
                log.info(
                    "notify: delivered_via=pushover source_skill=%s",
                    source_skill,
                )
                return {"delivered_via": "pushover", "ok": True}
            # Pushover transport failed — fall back to the queue so we
            # don't drop the notification entirely.
            self.queue.push(title, message, source_skill)
            log.warning(
                "notify: pushover failed, fell back to queue "
                "source_skill=%s",
                source_skill,
            )
            return {
                "delivered_via": "queue",
                "ok": True,
                "fallback_reason": "pushover_failed",
            }

        self.queue.push(title, message, source_skill)
        log.info(
            "notify: delivered_via=queue source_skill=%s urgency=%s",
            source_skill, urgency.value,
        )
        return {"delivered_via": "queue", "ok": True}
