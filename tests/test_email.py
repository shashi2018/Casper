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
    # subjects, or "inbox" / "unread". An off-route response (e.g.
    # general skill misclassified) would say "I can't access email".
    haystack = text.lower()
    expected_any = ("email", "inbox", "unread", "message", "sender", "subject")
    assert any(k in haystack for k in expected_any), (
        f"response doesn't look like an email summary: {text!r}"
    )
