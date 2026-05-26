"""Unit tests for the notify/ package + dispatcher queue drain.

Spec tasks 1-8 from the Part A plan. PushoverClient is exercised by
patching requests.post (no real HTTP). NotificationQueue and
NotifyRouter are exercised in tmp_path so disk persistence stays
isolated.

These are import-style unit tests (like tests/test_voice_*.py); they
do NOT need the Casper service running.
"""
import os
from unittest.mock import patch, MagicMock

import pytest

from notify import (
    NotificationQueue,
    NotifyRouter,
    PushoverClient,
    QueuedNotification,
    Urgency,
)


# -------------------- 1. pushover disabled when no env --------------------

def test_pushover_disabled_when_no_keys(monkeypatch):
    monkeypatch.delenv("PUSHOVER_USER_KEY", raising=False)
    monkeypatch.delenv("PUSHOVER_API_TOKEN", raising=False)
    client = PushoverClient()
    assert client.enabled is False
    # send() must return False, not raise, when disabled
    assert client.send("title", "message") is False


# -------------------- 2. pushover send success --------------------

def test_pushover_send_success(monkeypatch):
    monkeypatch.setenv("PUSHOVER_USER_KEY", "u-key")
    monkeypatch.setenv("PUSHOVER_API_TOKEN", "t-key")
    client = PushoverClient()
    assert client.enabled is True

    mock_resp = MagicMock(status_code=200, text="ok")
    with patch("notify.pushover.requests.post", return_value=mock_resp) as p:
        ok = client.send("hello", "world", priority=1, sound="bike")
    assert ok is True

    # Inspect the form data shape
    args, kwargs = p.call_args
    assert args[0] == PushoverClient.API_URL
    data = kwargs["data"]
    assert data["user"] == "u-key"
    assert data["token"] == "t-key"
    assert data["title"] == "hello"
    assert data["message"] == "world"
    assert data["priority"] == 1
    assert data["sound"] == "bike"
    assert kwargs["timeout"] == PushoverClient.TIMEOUT_S


def test_pushover_send_failure_returns_false(monkeypatch):
    monkeypatch.setenv("PUSHOVER_USER_KEY", "u")
    monkeypatch.setenv("PUSHOVER_API_TOKEN", "t")
    client = PushoverClient()
    mock_resp = MagicMock(status_code=503, text="server error")
    with patch("notify.pushover.requests.post", return_value=mock_resp):
        assert client.send("a", "b") is False


# -------------------- 3. queue push and drain --------------------

def test_queue_push_and_drain(tmp_path):
    path = str(tmp_path / "q.json")
    q = NotificationQueue(path=path)
    assert q.count() == 0
    q.push("t1", "m1", "skill1")
    q.push("t2", "m2", "skill2")
    q.push("t3", "m3", "skill3")
    assert q.count() == 3

    drained = q.drain()
    assert len(drained) == 3
    titles = [d.title for d in drained]
    assert titles == ["t1", "t2", "t3"]
    assert q.count() == 0

    # Items persist across new instances (push, then build new queue —
    # nothing should remain since we drained, and the empty file should
    # roundtrip cleanly)
    q.push("after", "drained", "skill1")
    q2 = NotificationQueue(path=path)
    items = q2.peek()
    assert len(items) == 1
    assert items[0].title == "after"


# -------------------- 4. router urgent → pushover when enabled --------------------

def test_router_urgent_with_pushover(monkeypatch, tmp_path):
    monkeypatch.setenv("PUSHOVER_USER_KEY", "u")
    monkeypatch.setenv("PUSHOVER_API_TOKEN", "t")
    q = NotificationQueue(path=str(tmp_path / "q.json"))
    router = NotifyRouter(pushover=PushoverClient(), queue=q)

    mock_resp = MagicMock(status_code=200, text="ok")
    with patch("notify.pushover.requests.post", return_value=mock_resp):
        result = router.send(
            "Title", "Body",
            urgency=Urgency.URGENT,
            source_skill="calendar",
        )

    assert result == {"delivered_via": "pushover", "ok": True}
    assert q.count() == 0  # nothing fell back to queue


# -------------------- 5. router urgent fallback when pushover fails --------------------

def test_router_urgent_pushover_fails_falls_back(monkeypatch, tmp_path):
    monkeypatch.setenv("PUSHOVER_USER_KEY", "u")
    monkeypatch.setenv("PUSHOVER_API_TOKEN", "t")
    q = NotificationQueue(path=str(tmp_path / "q.json"))
    router = NotifyRouter(pushover=PushoverClient(), queue=q)

    mock_resp = MagicMock(status_code=503, text="boom")
    with patch("notify.pushover.requests.post", return_value=mock_resp):
        result = router.send(
            "Title", "Body",
            urgency=Urgency.URGENT,
            source_skill="calendar",
        )

    assert result["delivered_via"] == "queue"
    assert result["ok"] is True
    assert result["fallback_reason"] == "pushover_failed"
    assert q.count() == 1


# -------------------- 6. router quiet always queues --------------------

def test_router_quiet_always_queues(monkeypatch, tmp_path):
    # Even with Pushover enabled, quiet items go to the queue.
    monkeypatch.setenv("PUSHOVER_USER_KEY", "u")
    monkeypatch.setenv("PUSHOVER_API_TOKEN", "t")
    q = NotificationQueue(path=str(tmp_path / "q.json"))
    router = NotifyRouter(pushover=PushoverClient(), queue=q)

    with patch("notify.pushover.requests.post") as p:
        result = router.send(
            "T", "M",
            urgency=Urgency.QUIET,
            source_skill="email",
        )

    assert result == {"delivered_via": "queue", "ok": True}
    assert q.count() == 1
    p.assert_not_called()  # never tried to push


# -------------------- 7-8. dispatcher drain on /ask but not /brief --------------------

def _stub_dispatcher(notification_queue):
    """Build a Dispatcher with stub collaborators so handle_ask / handle_brief
    can be driven without LLM, memory, or router calls."""
    from dispatcher import Dispatcher
    from skills.base import SkillRegistry, SkillContext

    class StubSkill:
        name = "general"

        def system_prompt(self, ctx):
            return "stub HARD RULES placeholder"

        def mcp_servers(self, ctx):
            return []

        def handle(self, query, ctx, system):
            return "ACTUAL_RESPONSE"

        # Patch in HARD_RULES marker via system_prompt above; the
        # dispatcher checks the rendered string only.

    class StubBriefSkill(StubSkill):
        name = "brief"

        def handle(self, query, ctx, system):
            return "BRIEF_RESPONSE"

    class StubRouter:
        def classify(self, query):
            return "general"

    class StubMemory:
        def recall(self, q, user_id, k):
            return []

        def remember(self, *a, **kw):
            pass

    class StubConversations:
        def get(self, cid):
            return None

    registry = SkillRegistry()
    registry.register(StubSkill())
    registry.register(StubBriefSkill())

    disp = Dispatcher(
        registry, StubRouter(), StubMemory(), StubConversations(),
        notification_queue=notification_queue,
    )
    return disp, SkillContext


def test_dispatcher_drains_queue_on_ask(tmp_path):
    q = NotificationQueue(path=str(tmp_path / "q.json"))
    q.push("Lunch", "12:30", "calendar")
    q.push("Email", "from boss", "email")

    disp, SkillContext = _stub_dispatcher(q)
    ctx = SkillContext()
    result = disp.handle_ask("hi", ctx)

    # The preamble must be prepended to the skill's response
    assert "While you were away" in result.text
    assert "Lunch" in result.text
    assert "Email" in result.text
    assert "ACTUAL_RESPONSE" in result.text
    # Queue should be empty afterward
    assert q.count() == 0


def test_dispatcher_does_not_drain_on_brief(tmp_path):
    q = NotificationQueue(path=str(tmp_path / "q.json"))
    q.push("Lunch", "12:30", "calendar")
    q.push("Email", "from boss", "email")

    disp, SkillContext = _stub_dispatcher(q)
    ctx = SkillContext()
    result = disp.handle_brief("short", ctx)

    # /brief output is byte-identical to the skill's own response
    assert result.text == "BRIEF_RESPONSE"
    assert "While you were away" not in result.text
    # Queue must NOT have been drained
    assert q.count() == 2
