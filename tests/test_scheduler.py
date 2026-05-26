"""Unit tests for ProactiveScheduler.

Tests cover skill discovery, dedupe behavior, and dedupe persistence.
We do NOT spin up actual threads in these tests — we exercise the
internal helpers directly so they stay deterministic.
"""
from notify.types import Urgency
from scheduler import ProactiveScheduler
from skills.base import ProactiveCheck, Skill, SkillContext, SkillRegistry


class _BaseStubSkill(Skill):
    """Skill that uses the default no-op check()."""
    name = "stub_default"

    def system_prompt(self, ctx):
        return "HARD RULES placeholder"

    def mcp_servers(self, ctx):
        return []

    def handle(self, q, ctx, system):
        return "ok"


class _CheckingSkill(_BaseStubSkill):
    """Skill that overrides check() — scheduler should start a loop for it."""
    name = "stub_checking"

    def __init__(self):
        self._checks_to_return: list[ProactiveCheck] = []

    def check(self) -> list[ProactiveCheck]:
        return list(self._checks_to_return)


class _NoopRouter:
    def __init__(self):
        self.calls: list[dict] = []

    def send(self, *, title, message, urgency, source_skill):
        self.calls.append({
            "title": title, "message": message,
            "urgency": urgency, "source_skill": source_skill,
        })
        return {"delivered_via": "queue", "ok": True}


# -------------------- 9. scheduler picks only overridden skills --------------------

def test_scheduler_starts_only_skills_with_check(tmp_path):
    reg = SkillRegistry()
    # Register one default and one overriding skill, plus a couple more
    # defaults so the count is meaningful.
    reg.register(_BaseStubSkill())

    class _Other(_BaseStubSkill):
        name = "stub_other"
    reg.register(_Other())

    reg.register(_CheckingSkill())

    sched = ProactiveScheduler(
        reg, _NoopRouter(),
        dedupe_path=str(tmp_path / "dedupe.json"),
    )
    started = sched.start()
    try:
        assert started == 1
    finally:
        sched.stop()


# -------------------- 10. dedupe suppresses repeat within window ----------

def test_scheduler_dedupe_suppresses_repeat(tmp_path):
    sched = ProactiveScheduler(
        SkillRegistry(), _NoopRouter(),
        dedupe_path=str(tmp_path / "d.json"),
        dedupe_window_s=3600,
    )
    key = "meeting-abc-2026-05-25"
    assert sched._should_fire(key) is True
    sched._mark_fired(key)
    # Second time within window → suppressed
    assert sched._should_fire(key) is False


# -------------------- 11. different dedupe keys both fire ------------------

def test_scheduler_different_dedupe_keys_both_fire(tmp_path):
    sched = ProactiveScheduler(
        SkillRegistry(), _NoopRouter(),
        dedupe_path=str(tmp_path / "d.json"),
    )
    assert sched._should_fire("k1") is True
    sched._mark_fired("k1")
    # A different key is not affected
    assert sched._should_fire("k2") is True
    sched._mark_fired("k2")
    # k1 still suppressed; k2 also suppressed now
    assert sched._should_fire("k1") is False
    assert sched._should_fire("k2") is False


# -------------------- 12. dedupe persists across restart -------------------

def test_scheduler_dedupe_persists_across_restart(tmp_path):
    path = str(tmp_path / "d.json")
    sched1 = ProactiveScheduler(
        SkillRegistry(), _NoopRouter(), dedupe_path=path,
    )
    sched1._mark_fired("persist-me")

    # Construct a fresh scheduler pointing at the same dedupe file
    sched2 = ProactiveScheduler(
        SkillRegistry(), _NoopRouter(), dedupe_path=path,
    )
    assert sched2._should_fire("persist-me") is False
    # An unrelated key still fires
    assert sched2._should_fire("not-yet") is True
