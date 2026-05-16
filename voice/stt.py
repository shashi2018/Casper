"""ElevenLabs Speech-to-Text client.

Uses ElevenLabs' /v1/speech-to-text endpoint via httpx (rather than the
SDK) so we can inject a MockTransport in tests and keep timeout control.

Send a WAV/MP3/etc as multipart form data; receive {text: "..."} JSON back.
"""
from dataclasses import dataclass

import httpx


@dataclass(frozen=True)
class STTResult:
    text: str


class STTError(Exception):
    """STT request failed (5xx, timeout, bad payload)."""


class STTClient:
    def __init__(self, *, http: httpx.Client, api_key: str, timeout_s: float):
        self._http = http
        self._api_key = api_key
        self._timeout_s = timeout_s

    def transcribe(self, audio: bytes, *, content_type: str = "audio/wav") -> STTResult:
        files = {"file": ("utterance.wav", audio, content_type)}
        data = {"model_id": "scribe_v1"}
        headers = {"xi-api-key": self._api_key}

        try:
            resp = self._http.post(
                "/v1/speech-to-text",
                files=files,
                data=data,
                headers=headers,
                timeout=self._timeout_s,
            )
        except httpx.HTTPError as e:
            raise STTError(f"transport error: {e}") from e

        if resp.status_code >= 500 or resp.status_code in (408, 429):
            raise STTError(f"server error: {resp.status_code}")
        if resp.status_code != 200:
            raise STTError(f"unexpected status: {resp.status_code} {resp.text[:200]}")

        text = (resp.json().get("text") or "").strip()
        return STTResult(text=text)
