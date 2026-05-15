"""Smoke test 5: voice mode produces brief, markdown-free responses.

The voice prompt instructs "under 60 words, no markdown". We give the
model some headroom (cap at 90 words) since natural-language word
counting differs from the model's heuristic. We also check that no
obvious markdown structure leaks (bullet points, headers, code fences).
"""

MARKDOWN_MARKERS = ("```", "##", "* ", "- ", "**", "__")


def test_voice_mode_is_brief(client):
    r = client.post(
        "/ask",
        json={"text": "What can you do?", "voice_mode": True},
    )
    assert r.status_code == 200, r.text
    text = r.json()["response"]
    word_count = len(text.split())
    # 90-word ceiling: 60 is the prompt instruction; 90 is forgiving
    # headroom for occasional run-on responses without losing the
    # regression signal.
    assert word_count <= 90, (
        f"voice mode produced {word_count} words (over 90-word ceiling): {text!r}"
    )


def test_voice_mode_avoids_markdown(client):
    r = client.post(
        "/ask",
        json={"text": "List three things you can help with", "voice_mode": True},
    )
    assert r.status_code == 200, r.text
    text = r.json()["response"]
    found = [m for m in MARKDOWN_MARKERS if m in text]
    assert not found, f"voice response contains markdown markers {found}: {text!r}"
