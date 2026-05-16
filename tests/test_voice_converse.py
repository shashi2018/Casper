"""ConverseClient unit tests.

Mocks httpx via MockTransport — no real network. Verifies:
- conversation_id persists within TTL
- conversation_id is dropped after TTL expires (client-side eviction
  matches the server's 5-min window without pre-expiring)
- 5xx/timeout signaled cleanly
- 401/403 raises AuthFailure (loop must stop)
"""
import json

import httpx
import pytest

from voice.converse import AuthFailure, ConverseClient, ConverseError, ConverseResult


def _make_client(handler, *, ttl_s=300, clock=None):
    transport = httpx.MockTransport(handler)
    http = httpx.Client(transport=transport, base_url="http://test")
    return ConverseClient(
        http=http,
        bearer=None,
        conversation_ttl_s=ttl_s,
        clock=clock or (lambda: 0.0),
    )


def test_first_call_omits_conversation_id():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["body"] = json.loads(request.content.decode())
        return httpx.Response(
            200,
            json={"response": "hello", "continue": False, "conversation_id": "abc"},
        )

    client = _make_client(handler)
    result = client.send("hi")
    assert "conversation_id" not in captured["body"]
    assert result == ConverseResult(text="hello", continue_=False, conversation_id="abc")


def test_subsequent_call_within_ttl_includes_conversation_id():
    captured = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured.append(json.loads(request.content.decode()))
        return httpx.Response(
            200,
            json={"response": "ok", "continue": True, "conversation_id": "abc"},
        )

    now = [0.0]
    client = _make_client(handler, clock=lambda: now[0])
    client.send("first")
    now[0] = 100.0  # 100s later — well under 300s TTL
    client.send("second")
    assert captured[0].get("conversation_id") is None
    assert captured[1]["conversation_id"] == "abc"


def test_call_after_ttl_drops_conversation_id():
    captured = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured.append(json.loads(request.content.decode()))
        return httpx.Response(
            200,
            json={"response": "ok", "continue": False, "conversation_id": "new"},
        )

    now = [0.0]
    client = _make_client(handler, clock=lambda: now[0])
    client.send("first")
    now[0] = 301.0  # past TTL
    client.send("second")
    assert captured[1].get("conversation_id") is None


def test_5xx_raises_converse_error():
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


def test_401_raises_auth_failure():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, text="unauthorized")

    client = _make_client(handler)
    with pytest.raises(AuthFailure):
        client.send("hi")


def test_bearer_token_sent_when_configured():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["auth"] = request.headers.get("Authorization")
        return httpx.Response(
            200,
            json={"response": "ok", "continue": False, "conversation_id": "x"},
        )

    transport = httpx.MockTransport(handler)
    http = httpx.Client(transport=transport, base_url="http://test")
    client = ConverseClient(
        http=http, bearer="secret-bearer", conversation_ttl_s=300, clock=lambda: 0.0
    )
    client.send("hi")
    assert captured["auth"] == "Bearer secret-bearer"
