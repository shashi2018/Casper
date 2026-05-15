"""Smoke test 6: conversation rolling buffer carries pronoun context.

We use a deterministic two-turn math chain so the assertion is
unambiguous. Turn 1 asks "what is two plus three" (answer: 5). Turn 2
says "and times four" — without conversation context the model has no
way to compute 20. The presence of "20" in the second response proves
the rolling buffer was forwarded to the LLM.

Also checks the negative case: an /ask carrying an unknown
conversation_id returns 404 (so the iOS Shortcut knows to call
/conversation/start again).
"""
import re


def test_conversation_pronoun_resolution(client):
    cid_resp = client.post("/conversation/start")
    assert cid_resp.status_code == 200
    cid = cid_resp.json()["conversation_id"]
    assert cid

    try:
        r1 = client.post(
            "/ask",
            json={"text": "What is two plus three?", "conversation_id": cid},
        )
        assert r1.status_code == 200, r1.text
        # Turn 1 should mention five — digit or word, the model varies.
        # This is just a sanity check that the answer was right; the
        # real assertion is on turn 2 below.
        t1 = r1.json()["response"].lower()
        assert "5" in t1 or "five" in t1, r1.text

        r2 = client.post(
            "/ask",
            json={"text": "And times four?", "conversation_id": cid},
        )
        assert r2.status_code == 200, r2.text
        text2 = r2.json()["response"].lower()
        # The follow-up only resolves to 20 if the prior turn was
        # actually in scope. Accept the digit, the word, or a phrase
        # like "twenty".
        ok = bool(re.search(r"\b20\b", text2)) or "twenty" in text2
        assert ok, (
            f"turn 2 didn't resolve the pronoun chain — expected '20' or "
            f"'twenty' in: {text2!r}"
        )
    finally:
        client.post("/conversation/end", json={"conversation_id": cid})


def test_unknown_conversation_id_returns_404(client):
    r = client.post(
        "/ask",
        json={"text": "hello", "conversation_id": "definitely-not-real-cid"},
    )
    assert r.status_code == 404, r.text
    body = r.json()
    assert "error" in body
