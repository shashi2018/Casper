"""
In-memory rolling-buffer conversations for Casper.

A "conversation" is a short-lived back-and-forth where the model needs prior
turns in scope so pronouns ("it", "tomorrow", "the second one") resolve.

- Per conversation: up to ``max_turns`` most recent {role, content} entries.
- Conversations idle for more than ``ttl_seconds`` are evicted on the next
  access. There's no background sweeper — eviction is opportunistic.
- Thread-safe (FastAPI runs sync handlers concurrently on a worker pool).

Privacy: callers must never log the contents of ``turns``. Log the
conversation id, turn count, and durations only.
"""
import time
import uuid
from dataclasses import dataclass, field
from threading import Lock


@dataclass
class Conversation:
    id: str
    turns: list = field(default_factory=list)
    last_activity: float = field(default_factory=time.time)


class ConversationStore:
    def __init__(self, max_turns: int = 10, ttl_seconds: int = 300):
        self._convs: dict[str, Conversation] = {}
        self._lock = Lock()
        self.max_turns = max_turns
        self.ttl_seconds = ttl_seconds

    def start(self) -> str:
        cid = uuid.uuid4().hex[:12]
        with self._lock:
            self._convs[cid] = Conversation(id=cid)
        return cid

    def get(self, cid: str) -> Conversation | None:
        with self._lock:
            self._evict_expired_locked()
            return self._convs.get(cid)

    def append(self, cid: str, role: str, content: str) -> bool:
        with self._lock:
            self._evict_expired_locked()
            conv = self._convs.get(cid)
            if conv is None:
                return False
            conv.turns.append({"role": role, "content": content})
            if len(conv.turns) > self.max_turns:
                conv.turns = conv.turns[-self.max_turns:]
            conv.last_activity = time.time()
            return True

    def end(self, cid: str) -> Conversation | None:
        with self._lock:
            return self._convs.pop(cid, None)

    def _evict_expired_locked(self):
        now = time.time()
        expired = [
            cid for cid, c in self._convs.items()
            if now - c.last_activity > self.ttl_seconds
        ]
        for cid in expired:
            del self._convs[cid]
