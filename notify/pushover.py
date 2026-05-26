"""Pushover client.

Configured via PUSHOVER_USER_KEY + PUSHOVER_API_TOKEN env vars. When
either is missing the client is disabled and send() returns False;
NotifyRouter falls back to the queue in that case.

Logs only lengths and status — notification content is sensitive
(it's the text the user sees on their watch, often personal context).
"""
import logging
import os

import requests

log = logging.getLogger(__name__)


class PushoverClient:
    API_URL = "https://api.pushover.net/1/messages.json"
    TITLE_LIMIT = 250    # pushover field limits
    MESSAGE_LIMIT = 1024
    TIMEOUT_S = 8

    def __init__(self):
        self.user_key = os.getenv("PUSHOVER_USER_KEY")
        self.api_token = os.getenv("PUSHOVER_API_TOKEN")
        if not (self.user_key and self.api_token):
            log.warning(
                "pushover not configured; urgent notifications will "
                "fall through to queue"
            )

    @property
    def enabled(self) -> bool:
        return bool(self.user_key and self.api_token)

    def send(
        self,
        title: str,
        message: str,
        *,
        priority: int = 0,
        sound: str = "pushover",
    ) -> bool:
        """Send a push notification. Returns True on success.

        priority: -2 silent, -1 quiet, 0 default, 1 high, 2 emergency.
        sound:    'pushover', 'bike', 'cosmic', etc. — see pushover docs.
        """
        if not self.enabled:
            return False
        try:
            resp = requests.post(
                self.API_URL,
                data={
                    "token": self.api_token,
                    "user": self.user_key,
                    "title": title[: self.TITLE_LIMIT],
                    "message": message[: self.MESSAGE_LIMIT],
                    "priority": priority,
                    "sound": sound,
                },
                timeout=self.TIMEOUT_S,
            )
        except Exception as e:
            log.exception("pushover exception: %s", type(e).__name__)
            return False

        if resp.status_code == 200:
            log.info(
                "pushover sent: title_len=%d msg_len=%d",
                len(title), len(message),
            )
            return True

        # Never log resp.text in full — it can echo our payload back.
        log.error("pushover failed: status=%d", resp.status_code)
        return False
