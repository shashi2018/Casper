"""Smoke tests for /converse — server-side conversation with structured
continue flag.

These mirror the iOS Shortcut's flow: start a conversation, /converse
each turn, branch on the boolean ``continue`` field. Server is the
source of truth for conversation state — client never parses
<END_CONVERSATION> from the text.
"""
import json
import re
import uuid

MARKDOWN_MARKERS = ("```", "##", "* ", "- ", "**", "__")


def _start(client):
    r = client.post("/conversation/start")
    assert r.status_code == 200, r.text
    return r.json()["conversation_id"]


def test_converse_happy_path(client):
    """One turn: post a simple text, expect response + continue=true +
    same conversation_id echoed."""
    cid = _start(client)
    try:
        r = client.post(
            "/converse",
            json={"text": "Say hello.", "conversation_id": cid},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert isinstance(body.get("response"), str) and body["response"]
        # Boolean must be a real bool, not "true" or 1 — iOS Shortcuts
        # is forgiving on either, but the contract is bool.
        assert body.get("continue") is True, (
            f"continue should be the boolean True, got {body.get('continue')!r}"
        )
        assert body.get("conversation_id") == cid
        # Token must never reach the client.
        assert "<END_CONVERSATION>" not in body["response"]
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})


def test_converse_pronoun_resolution(client):
    """Math chain — same shape as test_conversation but via /converse.
    Turn 1: 'What is 5 plus nothing?' → 5. Turn 2: 'And times four?' → 20.
    The follow-up only resolves to 20 if the rolling buffer was forwarded.
    """
    cid = _start(client)
    try:
        r1 = client.post(
            "/converse",
            json={"text": "What is 5 plus nothing?", "conversation_id": cid},
        )
        assert r1.status_code == 200, r1.text
        b1 = r1.json()
        assert b1["continue"] is True
        t1 = b1["response"].lower()
        assert "5" in t1 or "five" in t1, b1

        r2 = client.post(
            "/converse",
            json={"text": "And times four?", "conversation_id": cid},
        )
        assert r2.status_code == 200, r2.text
        b2 = r2.json()
        text2 = b2["response"].lower()
        ok = bool(re.search(r"\b20\b", text2)) or "twenty" in text2
        assert ok, (
            f"turn 2 didn't resolve the pronoun chain — expected '20' or "
            f"'twenty' in: {text2!r}"
        )
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})


def test_converse_end_signal_sets_continue_false(client):
    """An end-phrase should cause the model to emit the token, the
    server to strip it AND set continue=false AND end the conversation
    server-side. A subsequent /converse with the same CID must come back
    as expired (continue=false again, with the expiry response)."""
    cid = _start(client)
    # Defensive — if the test fails before reaching /converse, the
    # finally block still cleans up. After a successful end, /conversation/end
    # is a no-op (returns ok:true) so no harm.
    try:
        r = client.post(
            "/converse",
            json={"text": "Thanks Casper, that's all.",
                  "conversation_id": cid},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["continue"] is False, (
            f"end-phrase should set continue=false, got {body!r}"
        )
        assert "<END_CONVERSATION>" not in body["response"]

        # Server should have ended the conversation. A follow-up turn
        # must come back as expired (continue=false, expiry message).
        r2 = client.post(
            "/converse",
            json={"text": "Are you still there?", "conversation_id": cid},
        )
        assert r2.status_code == 200, r2.text
        body2 = r2.json()
        assert body2["continue"] is False
        assert "expired" in body2["response"].lower(), body2
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})


def test_converse_expired_cid_is_graceful(client):
    """An unknown conversation_id must NOT 404. /converse promises the
    client a clean linear flow — the only branching is on continue.
    Expired CID = continue=false + expiry response, no error to handle.
    """
    bogus = uuid.uuid4().hex[:12]
    r = client.post(
        "/converse",
        json={"text": "hello", "conversation_id": bogus},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["continue"] is False
    assert "expired" in body["response"].lower(), body
    assert body["conversation_id"] == bogus


def test_converse_voice_mode_discipline(client):
    """/converse is always voice-mode. Response must be brief and
    markdown-free (same shape as test_voice_mode for /ask)."""
    cid = _start(client)
    try:
        r = client.post(
            "/converse",
            json={"text": "What can you help me with today?",
                  "conversation_id": cid},
        )
        assert r.status_code == 200, r.text
        text = r.json()["response"]
        words = len(text.split())
        assert words <= 90, (
            f"/converse produced {words} words (over 90-word ceiling): {text!r}"
        )
        found = [m for m in MARKDOWN_MARKERS if m in text]
        assert not found, (
            f"/converse response contains markdown markers {found}: {text!r}"
        )
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})


def test_converse_continue_round_trips_as_bool(client):
    """The ``continue`` field must survive a JSON round-trip as a Python
    bool (which iOS Shortcuts deserializes as a number — true→1, false→0).
    If the server ever switches to returning a string ('true'/'false'),
    this test catches it before the iOS Shortcut breaks silently."""
    cid = _start(client)
    try:
        r = client.post(
            "/converse",
            json={"text": "Hi.", "conversation_id": cid},
        )
        assert r.status_code == 200, r.text
        # Re-parse the raw bytes to make sure the type that came over
        # the wire is bool, not a stringified bool.
        body = json.loads(r.content)
        assert isinstance(body["continue"], bool), (
            f"continue should be JSON bool, got {type(body['continue']).__name__}: "
            f"{body['continue']!r}"
        )
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})
