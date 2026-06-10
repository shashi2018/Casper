"""Tests for ProactiveScheduler consecutive-failure alerting.

These spin up real threads (with startup_delay_s=0 and check_interval_seconds=0)
and use a threading.Event to synchronise deterministically — no fixed sleeps.
"""
import threading

import pytest

from notify.types import Urgency
from scheduler import ProactiveScheduler
from skills.base import Skill, SkillContext, SkillRegistry


class _BaseStub(Skill):
    name = "stub"

    def system_prompt(self, ctx):
        return "HARD RULES placeholder"

    def mcp_servers(self, ctx):
        return []

    def handle(self, q, ctx, system):
        return "ok"


class _NoopRouter:
    def __init__(self):
        self.calls: list[dict] = []

    def send(self, *, title, message, urgency, source_skill):
        self.calls.append({
            "title": title,
            "message": message,
            "urgency": urgency,
            "source_skill": source_skill,
        })
        return {"delivered_via": "queue", "ok": True}


def _urgent(calls):
    return [c for c in calls if c["urgency"] == Urgency.URGENT]


# -------------------- alert fires after N consecutive failures --------------------

def test_scheduler_alerts_after_n_consecutive_failures(tmp_path):
    router = _NoopRouter()
    reg = SkillRegistry()
    done = threading.Event()

    class _FailingSkill(_BaseStub):
        name = "stub_failing"
        _calls = 0

        @property
        def check_interval_seconds(self):
            return 0

        def check(self):
            _FailingSkill._calls += 1
            if _FailingSkill._calls >= 8:
                done.set()
            raise RuntimeError("boom")

    reg.register(_FailingSkill())
    sched = ProactiveScheduler(
        reg, router,
        dedupe_path=str(tmp_path / "d.json"),
        startup_delay_s=0,
    )
    sched.start()
    assert done.wait(timeout=5), "skill loop never reached 8 iterations"
    sched.stop()

    urgent = _urgent(router.calls)
    assert len(urgent) == 1, f"expected 1 urgent alert, got {len(urgent)}: {urgent}"
    assert "stub_failing" in urgent[0]["title"]
    assert "5 times" in urgent[0]["message"]
    assert urgent[0]["source_skill"] == "scheduler"


# -------------------- alert resets after recovery, second outage re-alerts ------

def test_scheduler_alert_resets_on_recovery(tmp_path):
    router = _NoopRouter()
    reg = SkillRegistry()
    done = threading.Event()

    class _RecoveringSkill(_BaseStub):
        name = "stub_recovering"
        _calls = 0

        @property
        def check_interval_seconds(self):
            return 0

        def check(self):
            _RecoveringSkill._calls += 1
            c = _RecoveringSkill._calls
            if c <= 5:
                raise RuntimeError("first outage")
            elif c == 6:
                return []                          # one successful tick → reset
            elif c <= 11:
                raise RuntimeError("second outage")
            else:
                done.set()
                return []

    reg.register(_RecoveringSkill())
    sched = ProactiveScheduler(
        reg, router,
        dedupe_path=str(tmp_path / "d.json"),
        startup_delay_s=0,
    )
    sched.start()
    assert done.wait(timeout=5), "skill loop never completed two outage cycles"
    sched.stop()

    urgent = _urgent(router.calls)
    assert len(urgent) == 2, f"expected 2 urgent alerts (one per outage), got {len(urgent)}"


# -------------------- no alert when failures stay below threshold ---------------

def test_scheduler_no_alert_below_threshold(tmp_path):
    router = _NoopRouter()
    reg = SkillRegistry()
    done = threading.Event()

    class _AlmostFailingSkill(_BaseStub):
        name = "stub_almost"
        _calls = 0

        @property
        def check_interval_seconds(self):
            return 0

        def check(self):
            _AlmostFailingSkill._calls += 1
            c = _AlmostFailingSkill._calls
            if c <= 4:
                raise RuntimeError("below threshold")
            done.set()   # 5th call succeeds
            return []

    reg.register(_AlmostFailingSkill())
    sched = ProactiveScheduler(
        reg, router,
        dedupe_path=str(tmp_path / "d.json"),
        startup_delay_s=0,
    )
    sched.start()
    assert done.wait(timeout=5), "skill loop never recovered"
    sched.stop()

    assert len(_urgent(router.calls)) == 0, "unexpected alert fired below threshold"
