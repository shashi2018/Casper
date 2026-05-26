"""ConverseClient unit tests.

Mocks httpx via MockTransport — no real network. Verifies:
- first turn calls /conversation/start, then /converse with the returned id
- conversation_id persists within TTL (only one /conversation/start fires)
- TTL expiry triggers a new /conversation/start
- continue=False resets the client so the next turn starts fresh
- 5xx/timeout signaled cleanly
- 401/403 raises AuthFailure (loop must stop)
"""
import json

import httpx
import pytest

from voice.converse import AuthFailure, ConverseClient, ConverseError, ConverseResult


def _make_client(handler, *, ttl_s=300, clock=None, bearer=None):
    transport = httpx.MockTransport(handler)
    http = httpx.Client(transport=transport, base_url="http://test")
    return ConverseClient(
        http=http,
        bearer=bearer,
        conversation_ttl_s=ttl_s,
        clock=clock or (lambda: 0.0),
    )


def _router(start_id="abc", *, converse_response=None, captured=None):
    """Build a handler that routes /conversation/start vs /converse.

    captured (optional list) records each request as
    {"path": ..., "body": ...}.
    """
    converse_response = converse_response or {
        "response": "hello", "continue": False, "conversation_id": start_id,
    }

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode()) if request.content else None
        if captured is not None:
            captured.append({"path": request.url.path, "body": body})
        if request.url.path == "/conversation/start":
            return httpx.Response(200, json={"conversation_id": start_id})
        if request.url.path == "/converse":
            return httpx.Response(200, json=converse_response)
        return httpx.Response(404)

    return handler


def test_first_call_starts_conversation_then_sends_text():
    captured = []
    client = _make_client(_router(start_id="abc", captured=captured))
    result = client.send("hi")

    assert [r["path"] for r in captured] == ["/conversation/start", "/converse"]
    assert captured[1]["body"] == {"text": "hi", "conversation_id": "abc"}
    assert result == ConverseResult(text="hello", continue_=False, conversation_id="abc")


def test_subsequent_call_within_ttl_reuses_conversation_id():
    captured = []
    response = {"response": "ok", "continue": True, "conversation_id": "abc"}
    now = [0.0]
    client = _make_client(
        _router(start_id="abc", converse_response=response, captured=captured),
        clock=lambda: now[0],
    )
    client.send("first")
    now[0] = 100.0  # 100s later — well under 300s TTL
    client.send("second")

    paths = [r["path"] for r in captured]
    assert paths == ["/conversation/start", "/converse", "/converse"]
    assert captured[2]["body"]["conversation_id"] == "abc"


def test_call_after_ttl_starts_new_conversation():
    captured = []
    response = {"response": "ok", "continue": True, "conversation_id": "abc"}
    now = [0.0]
    client = _make_client(
        _router(start_id="abc", converse_response=response, captured=captured),
        clock=lambda: now[0],
    )
    client.send("first")
    now[0] = 301.0  # past TTL
    client.send("second")

    paths = [r["path"] for r in captured]
    assert paths == ["/conversation/start", "/converse", "/conversation/start", "/converse"]


def test_continue_false_resets_so_next_turn_starts_fresh():
    captured = []
    response = {"response": "bye", "continue": False, "conversation_id": "abc"}
    client = _make_client(
        _router(start_id="abc", converse_response=response, captured=captured),
    )
    client.send("first")
    client.send("second")

    paths = [r["path"] for r in captured]
    assert paths == ["/conversation/start", "/converse", "/conversation/start", "/converse"]


def test_5xx_on_converse_raises_converse_error():
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/conversation/start":
            return httpx.Response(200, json={"conversation_id": "abc"})
        return httpx.Response(503, text="oops")

    client = _make_client(handler)
    with pytest.raises(ConverseError):
        client.send("hi")


def test_5xx_on_conversation_start_raises_converse_error():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="oops")

    client = _make_client(handler)
    with pytest.raises(ConverseError):
        client.send("hi")


def test_timeout_raises_converse_error():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("boom")

    client = _make_client(handler)
    with pytest.raises(ConverseError):
        client.send("hi")


def test_401_on_conversation_start_raises_auth_failure():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, text="unauthorized")

    client = _make_client(handler)
    with pytest.raises(AuthFailure):
        client.send("hi")


def test_401_on_converse_raises_auth_failure():
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/conversation/start":
            return httpx.Response(200, json={"conversation_id": "abc"})
        return httpx.Response(401, text="unauthorized")

    client = _make_client(handler)
    with pytest.raises(AuthFailure):
        client.send("hi")


def test_bearer_token_sent_on_both_endpoints():
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((request.url.path, request.headers.get("Authorization")))
        if request.url.path == "/conversation/start":
            return httpx.Response(200, json={"conversation_id": "x"})
        return httpx.Response(
            200, json={"response": "ok", "continue": False, "conversation_id": "x"},
        )

    client = _make_client(handler, bearer="secret-bearer")
    client.send("hi")
    assert seen == [
        ("/conversation/start", "Bearer secret-bearer"),
        ("/converse", "Bearer secret-bearer"),
    ]
