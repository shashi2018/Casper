"""SleepController unit tests.

Injected clock so timer behavior is deterministic. Covers:
- enter/exit sleep
- timer expiry exits sleep
- wake() forces exit regardless of timer
- intent parser grammar (positive + negative cases)
"""
from voice.sleep import SleepController, SleepIntent, parse_sleep_intent


# -- intent parser --


def test_parse_intent_simple():
    assert parse_sleep_intent("go to sleep") == SleepIntent(duration_s=None)
    assert parse_sleep_intent("sleep") == SleepIntent(duration_s=None)
    assert parse_sleep_intent("mute") == SleepIntent(duration_s=None)
    assert parse_sleep_intent("MUTE Yourself.") == SleepIntent(duration_s=None)


def test_parse_intent_with_duration_minutes():
    assert parse_sleep_intent("sleep for 5 minutes") == SleepIntent(duration_s=300)
    assert parse_sleep_intent("sleep for one minute") == SleepIntent(duration_s=60)
    assert parse_sleep_intent("go to sleep for 30 mins") == SleepIntent(duration_s=1800)


def test_parse_intent_with_duration_hours():
    assert parse_sleep_intent("sleep for 1 hour") == SleepIntent(duration_s=3600)
    assert parse_sleep_intent("sleep for two hours") == SleepIntent(duration_s=7200)


def test_parse_intent_no_match():
    assert parse_sleep_intent("what's on my calendar") is None
    assert parse_sleep_intent("sleeper agent activate") is None  # word boundary
    assert parse_sleep_intent("") is None


def test_parse_intent_unknown_number_word_returns_none():
    # STT garbage like "foobar minutes" should NOT be recognized as sleep —
    # otherwise the user gets a surprise default-30-min mute.
    assert parse_sleep_intent("sleep for foobar minutes") is None
    assert parse_sleep_intent("go to sleep for asdf hours") is None


def test_parse_intent_zero_duration_returns_none():
    # Don't enter a zero-duration sleep that self-clears immediately.
    assert parse_sleep_intent("sleep for 0 minutes") is None
    assert parse_sleep_intent("sleep for 0 hours") is None


# -- controller --


def test_controller_starts_awake():
    c = SleepController(default_duration_s=1800, clock=lambda: 0.0)
    assert not c.is_asleep()


def test_controller_sleep_then_check_within_window():
    now = [100.0]
    c = SleepController(default_duration_s=60, clock=lambda: now[0])
    c.sleep(duration_s=60)
    assert c.is_asleep()
    now[0] = 130.0
    assert c.is_asleep()


def test_controller_sleep_expires():
    now = [100.0]
    c = SleepController(default_duration_s=60, clock=lambda: now[0])
    c.sleep(duration_s=60)
    now[0] = 161.0
    assert not c.is_asleep()


def test_controller_uses_default_duration_when_none_given():
    now = [0.0]
    c = SleepController(default_duration_s=1800, clock=lambda: now[0])
    c.sleep(duration_s=None)
    now[0] = 1799.0
    assert c.is_asleep()
    now[0] = 1801.0
    assert not c.is_asleep()


def test_controller_wake_forces_exit():
    c = SleepController(default_duration_s=3600, clock=lambda: 0.0)
    c.sleep(duration_s=None)
    assert c.is_asleep()
    c.wake()
    assert not c.is_asleep()
