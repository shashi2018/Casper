"""STTClient unit tests with httpx.MockTransport — no real network."""
import httpx
import pytest

from voice.stt import STTClient, STTError, STTResult


def _client(handler):
    transport = httpx.MockTransport(handler)
    http = httpx.Client(transport=transport, base_url="https://api.elevenlabs.io")
    return STTClient(http=http, api_key="test-key", timeout_s=3)


def test_transcribe_happy_path():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("xi-api-key") == "test-key"
        return httpx.Response(200, json={"text": "hello casper"})

    c = _client(handler)
    result = c.transcribe(b"\x00\x00" * 16000)  # 1s of silence WAV-ish bytes
    assert result == STTResult(text="hello casper")


def test_transcribe_empty_text():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"text": "  "})

    c = _client(handler)
    result = c.transcribe(b"\x00")
    assert result.text == ""  # whitespace stripped


def test_transcribe_5xx_raises():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="server error")

    c = _client(handler)
    with pytest.raises(STTError):
        c.transcribe(b"\x00")


def test_transcribe_timeout_raises():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("boom")

    c = _client(handler)
    with pytest.raises(STTError):
        c.transcribe(b"\x00")
