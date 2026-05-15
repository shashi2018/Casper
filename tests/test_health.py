"""Smoke test 1: /health returns the new shape.

Confirms the Phase 2A refactor is live (skills array + router_model
field) and lists all 6 expected skills (5 from Phase 2A + memory_admin
from Stage 1 voice-training).
"""

EXPECTED_SKILLS = {"general", "email", "calendar", "brief", "conversation",
                   "memory_admin"}


def test_health_ok(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body.get("ok") is True


def test_health_lists_skills(client):
    body = client.get("/health").json()
    skills = set(body.get("skills") or [])
    assert skills == EXPECTED_SKILLS, (
        f"unexpected skill set: missing={EXPECTED_SKILLS - skills} "
        f"extra={skills - EXPECTED_SKILLS}"
    )


def test_health_router_model(client):
    body = client.get("/health").json()
    model = body.get("router_model")
    assert model and "haiku" in model.lower(), (
        f"router_model should be a Haiku-class model; got {model!r}"
    )
