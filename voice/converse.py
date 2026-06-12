"""HTTP client for Casper's /converse endpoint.

Owns conversation_id lifetime: re-send the last id if we've talked within
the configured TTL (mirroring the server's 5-min window), otherwise drop
it and let the server allocate a fresh one.

Raises:
    AuthFailure  — 401/403; the loop should stop, not retry.
    ConverseError — 5xx, timeouts, transport errors; one-turn failure.
"""
import logging
import time
from dataclasses import dataclass
from typing import Callable

import httpx

log = logging.getLogger("casper.voice.converse")

_SLOW_THRESHOLD_S = 15.0


@dataclass(frozen=True)
class ConverseResult:
    text: str
    continue_: bool
    conversation_id: str


class ConverseError(Exception):
    """Transient failure — surface to user, return to IDLE."""


class AuthFailure(Exception):
    """401/403 — bearer is wrong or rotated; stop the loop."""


class ConverseClient:
    def __init__(
        self,
        *,
        http: httpx.Client,
        bearer: str | None,
        conversation_ttl_s: int,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._http = http
        self._bearer = bearer
        self._ttl_s = conversation_ttl_s
        self._clock = clock
        self._conversation_id: str | None = None
        self._last_turn_at: float = 0.0

    def send(self, message: str) -> ConverseResult:
        headers = {}
        if self._bearer:
            headers["Authorization"] = f"Bearer {self._bearer}"

        if not self._conversation_id or self._clock() - self._last_turn_at > self._ttl_s:
            self._conversation_id = self._start_conversation(headers)

        body = {"text": message, "conversation_id": self._conversation_id}

        t0 = time.monotonic()
        try:
            resp = self._http.post("/converse", json=body, headers=headers)
        except httpx.HTTPError as e:
            raise ConverseError(f"transport error: {e}") from e
        elapsed = time.monotonic() - t0
        if elapsed > _SLOW_THRESHOLD_S:
            log.warning("converse slow: %.1fs", elapsed)
        else:
            log.info("converse: %.1fs", elapsed)

        if resp.status_code in (401, 403):
            raise AuthFailure(f"auth failed: {resp.status_code}")
        if resp.status_code >= 500:
            raise ConverseError(f"server error: {resp.status_code}")
        if resp.status_code != 200:
            raise ConverseError(f"unexpected status: {resp.status_code}")

        data = resp.json()
        continue_ = bool(data["continue"])
        result = ConverseResult(
            text=data["response"],
            continue_=continue_,
            conversation_id=data["conversation_id"],
        )

        if not continue_:
            self._conversation_id = None
            self._last_turn_at = 0.0
        else:
            self._last_turn_at = self._clock()

        return result

    def _start_conversation(self, headers: dict) -> str:
        try:
            resp = self._http.post("/conversation/start", headers=headers)
        except httpx.HTTPError as e:
            raise ConverseError(f"transport error starting conversation: {e}") from e
        if resp.status_code in (401, 403):
            raise AuthFailure(f"auth failed starting conversation: {resp.status_code}")
        if resp.status_code >= 500:
            raise ConverseError(f"server error starting conversation: {resp.status_code}")
        if resp.status_code != 200:
            raise ConverseError(f"unexpected status starting conversation: {resp.status_code}")
        return resp.json()["conversation_id"]

    def reset(self) -> None:
        """Forget the current conversation_id (used on error recovery)."""
        self._conversation_id = None
        self._last_turn_at = 0.0
