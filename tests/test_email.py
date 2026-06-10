"""Smoke test 3: /ask routes email queries to the email skill.

Skipped if no MCP server is configured (mcp_required fixture). We can't
introspect intent from the response alone, but a successful email
query that doesn't error and mentions inbox-like vocabulary is good
enough for regression detection.
"""
from conftest import post_with_retry


def test_ask_email_returns_response(client, mcp_required):
    r = post_with_retry(client, "/ask", json={"text": "What unread emails do I have?"})
    assert r.status_code == 200, r.text
    text = r.json().get("response", "")
    assert text.strip(), "empty response"
    # Loose vocabulary check: real email summaries mention senders,
    # subjects, inbox-related words, or transaction/notification content.
    # The negative check catches the definitive off-route failure: general
    # skill responding "I can't access email". Positive keywords are broad
    # so the check survives varied LLM phrasing.
    haystack = text.lower()
    assert "can't access email" not in haystack, (
        f"looks like general skill handled email query: {text!r}"
    )
    expected_any = (
        "email", "inbox", "unread", "message", "sender", "subject",
        "notification", "alert", "transaction", "bank", "payment",
        "confirmation", "skipped", "newsletter", "promo",
    )
    assert any(k in haystack for k in expected_any), (
        f"response doesn't look like an email summary: {text!r}"
    )
