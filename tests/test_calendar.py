"""Smoke test 4: /ask routes calendar queries to the calendar skill.

Skipped if no MCP server is configured.
"""
from conftest import post_with_retry


def test_ask_calendar_returns_response(client, mcp_required):
    r = post_with_retry(
        client, "/ask",
        json={"text": "What meetings are on my calendar tomorrow?"},
    )
    assert r.status_code == 200, r.text
    text = r.json().get("response", "")
    assert text.strip(), "empty response"
    haystack = text.lower()
    expected_any = (
        "meeting", "event", "calendar", "scheduled",
        "appointment", "free", "no meetings", "no events",
    )
    assert any(k in haystack for k in expected_any), (
        f"response doesn't look like a calendar summary: {text!r}"
    )
