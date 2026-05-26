"""Unit tests for CalendarSkill.check() — proactive meeting context.

Tests inject a fake event fetcher and a fake clock, so the trigger
window logic and dedupe key shape are exercised without touching
Google APIs or the system clock.
"""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from notify.types import Urgency
from skills.calendar import CalendarSkill


TZ = ZoneInfo("America/New_York")


def _make_skill(events, now):
    """Build a CalendarSkill wired with stub LLM + injected fetcher/clock."""
    return CalendarSkill(
        llm=None,            # check() doesn't call the LLM
        mcp_servers=[],
        event_fetcher=lambda: events,
        clock=lambda: now,
    )


def _event(*, id="ev-1", title="Project sync", minutes_from_now=10,
           attendees=None, now=None):
    """Build an event dict shaped like CalendarSkill's fetcher returns."""
    start = (now or datetime.now(tz=TZ)) + timedelta(minutes=minutes_from_now)
    return {
        "id": id,
        "title": title,
        "start": start,
        "attendees": attendees or ["sarah@example.com", "you@example.com"],
    }


# -------------------- 13. fires 10 min before event ------------------------

def test_calendar_check_fires_10min_before_event():
    now = datetime(2026, 5, 25, 12, 0, 0, tzinfo=TZ)
    events = [_event(id="ev-meet", minutes_from_now=10, now=now)]
    skill = _make_skill(events, now)

    checks = skill.check()
    assert len(checks) == 1
    c = checks[0]
    assert c.urgency is Urgency.URGENT
    assert "10 min" in c.title or "min" in c.title
    assert "Project sync" in c.title


# -------------------- 14. skips events outside the window ------------------

def test_calendar_check_skips_events_outside_window():
    now = datetime(2026, 5, 25, 12, 0, 0, tzinfo=TZ)
    # 30 min away — outside the 8-12 min fire window
    events = [_event(id="ev-far", minutes_from_now=30, now=now)]
    skill = _make_skill(events, now)
    assert skill.check() == []

    # 2 min away — already past the lead window
    events = [_event(id="ev-imminent", minutes_from_now=2, now=now)]
    skill = _make_skill(events, now)
    assert skill.check() == []

    # 5 min in the past — won't fire
    events = [_event(id="ev-past", minutes_from_now=-5, now=now)]
    skill = _make_skill(events, now)
    assert skill.check() == []


# -------------------- 15. dedupe key includes date -------------------------

def test_calendar_check_dedupe_key_includes_date():
    now = datetime(2026, 5, 25, 12, 0, 0, tzinfo=TZ)
    events = [_event(id="recurring-event-id", minutes_from_now=10, now=now)]
    skill = _make_skill(events, now)

    c = skill.check()[0]
    # Key format: meeting-{event_id}-{ISO date}
    assert c.dedupe_key.startswith("meeting-recurring-event-id-")
    assert "2026-05-25" in c.dedupe_key

    # Same recurring event ID, different day → different dedupe key
    next_day = now + timedelta(days=1)
    events_tomorrow = [_event(id="recurring-event-id", minutes_from_now=10, now=next_day)]
    skill2 = _make_skill(events_tomorrow, next_day)
    c2 = skill2.check()[0]
    assert c2.dedupe_key != c.dedupe_key
    assert "2026-05-26" in c2.dedupe_key
