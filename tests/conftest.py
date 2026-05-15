"""Pytest fixtures for the Casper black-box test suite.

These tests hit a running Casper service (default http://127.0.0.1:8000).
Override with CASPER_TEST_URL for a different host. They DO NOT import
the application — the value of these tests is mirroring what real
callers (curl, the iOS Shortcut, the proxy) see.
"""
import os

import httpx
import pytest


BASE_URL = os.getenv("CASPER_TEST_URL", "http://127.0.0.1:8000").rstrip("/")
DEFAULT_TIMEOUT = 90  # /ask with tool calls can run 20-30s


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture(scope="session")
def health(base_url):
    """Probe /health once per session. Skips the entire suite if the
    service isn't reachable so we don't get a wall of red on a stopped
    service."""
    try:
        r = httpx.get(f"{base_url}/health", timeout=5)
    except (httpx.ConnectError, httpx.ReadTimeout) as e:
        pytest.skip(f"Casper not reachable at {base_url}: {e}")
    if r.status_code != 200:
        pytest.skip(f"/health returned {r.status_code}")
    return r.json()


@pytest.fixture(scope="session")
def client(base_url):
    with httpx.Client(base_url=base_url, timeout=DEFAULT_TIMEOUT) as c:
        yield c


@pytest.fixture
def mcp_required(health):
    """Skip the test if no MCP servers are configured. Email and calendar
    skills are no-ops without one."""
    if not health.get("mcp_servers"):
        pytest.skip("no MCP servers configured; email/calendar tests need workspace MCP")
    return health["mcp_servers"]


def post_with_retry(client, path, *, json, retries=1):
    """POST with one retry on transient 5xx — the Anthropic MCP connector
    occasionally returns 'Connection error while communicating with MCP
    server' as a 400 inside our 500. Real refactor breaks fail consistently;
    retry filters out the connector blips.
    """
    last = None
    for attempt in range(retries + 1):
        last = client.post(path, json=json)
        if last.status_code < 500:
            return last
        if attempt < retries:
            import time as _t
            _t.sleep(2)
    return last
