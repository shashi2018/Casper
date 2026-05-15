"""Smoke tests 7 + 8: /brief in short and long formats.

Short format is conversational (no markdown headings expected).
Long format uses ## headings for sections — the prompt is explicit
about that, so we assert at least one heading.
"""


def test_brief_short(client):
    r = client.get("/brief")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body.get("format") == "short"
    text = body.get("brief") or ""
    assert len(text) > 50, f"short brief seems empty/truncated: {text!r}"


def test_brief_long_uses_headings(client):
    r = client.get("/brief", params={"format": "long"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body.get("format") == "long"
    text = body.get("brief") or ""
    assert "##" in text, (
        f"long brief should contain at least one '## ' markdown heading; "
        f"got: {text[:200]!r}..."
    )


def test_brief_invalid_format_400(client):
    r = client.get("/brief", params={"format": "tiny"})
    assert r.status_code == 400
    assert "format" in r.json().get("error", "").lower()
