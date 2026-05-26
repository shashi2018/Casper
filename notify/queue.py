"""Notification queue — accumulates non-urgent items between reactive turns.

Persisted to disk so a Casper restart doesn't lose anything queued.
Drained by the dispatcher at the top of /ask and /converse (NOT /brief).

Content is not logged anywhere — only counts and skill names.
"""
import json
import logging
import os
import time
import uuid
from dataclasses import asdict, dataclass
from threading import Lock

log = logging.getLogger(__name__)

DEFAULT_PATH = "./data/notifications_queue.json"


@dataclass
class QueuedNotification:
    id: str
    title: str
    message: str
    source_skill: str
    created_at: float


class NotificationQueue:
    def __init__(self, path: str = DEFAULT_PATH):
        self.path = path
        self._lock = Lock()
        self._items: list[QueuedNotification] = []
        self._load()

    # -------------------- public --------------------

    def push(self, title: str, message: str, source_skill: str) -> str:
        """Append an item. Returns the generated id."""
        item = QueuedNotification(
            id=uuid.uuid4().hex[:12],
            title=title,
            message=message,
            source_skill=source_skill,
            created_at=time.time(),
        )
        with self._lock:
            self._items.append(item)
            self._save_locked()
        log.info(
            "queue push: id=%s source_skill=%s queue_depth=%d",
            item.id, source_skill, len(self._items),
        )
        return item.id

    def drain(self) -> list[QueuedNotification]:
        """Return all pending items and clear the queue."""
        with self._lock:
            items = list(self._items)
            self._items.clear()
            self._save_locked()
        if items:
            log.info("queue drained: count=%d", len(items))
        return items

    def peek(self) -> list[QueuedNotification]:
        """Return a snapshot of pending items without removing them."""
        with self._lock:
            return list(self._items)

    def count(self) -> int:
        with self._lock:
            return len(self._items)

    # -------------------- internal --------------------

    def _load(self) -> None:
        if not os.path.exists(self.path):
            return
        try:
            with open(self.path, "r", encoding="utf-8") as f:
                data = json.load(f)
            self._items = [QueuedNotification(**d) for d in data]
        except Exception:
            log.exception("queue load failed; starting empty")
            self._items = []

    def _save_locked(self) -> None:
        """Caller must already hold self._lock."""
        directory = os.path.dirname(self.path) or "."
        os.makedirs(directory, exist_ok=True)
        with open(self.path, "w", encoding="utf-8") as f:
            json.dump([asdict(i) for i in self._items], f, indent=2)
