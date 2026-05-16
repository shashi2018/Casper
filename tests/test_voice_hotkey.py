"""HotkeyListener uses injectable binders so we can simulate library failure."""
from voice.hotkey import HotkeyListener


def test_uses_primary_binder():
    calls = []
    primary_calls = []

    def primary(hotkey, callback):
        primary_calls.append(hotkey)
        return lambda: None  # unbind handle

    def fallback(hotkey, callback):
        raise AssertionError("fallback should not be called when primary succeeds")

    listener = HotkeyListener(
        hotkey="ctrl+shift+space",
        on_pressed=lambda: calls.append("pressed"),
        primary_binder=primary,
        fallback_binder=fallback,
    )
    assert listener.start() == "keyboard"
    assert primary_calls == ["ctrl+shift+space"]


def test_falls_back_when_primary_raises():
    calls = []
    primary_called = []
    fallback_called = []

    def primary(hotkey, callback):
        primary_called.append(hotkey)
        raise PermissionError("admin required")

    def fallback(hotkey, callback):
        fallback_called.append(hotkey)
        return lambda: None

    listener = HotkeyListener(
        hotkey="ctrl+shift+space",
        on_pressed=lambda: calls.append("pressed"),
        primary_binder=primary,
        fallback_binder=fallback,
    )
    assert listener.start() == "pynput"
    assert primary_called == ["ctrl+shift+space"]
    assert fallback_called == ["ctrl+shift+space"]


def test_both_fail_returns_none_and_warns(caplog):
    import logging
    caplog.set_level(logging.WARNING, logger="casper.voice.hotkey")

    def primary(*a, **kw):
        raise RuntimeError("nope")

    def fallback(*a, **kw):
        raise RuntimeError("also nope")

    listener = HotkeyListener(
        hotkey="ctrl+shift+space",
        on_pressed=lambda: None,
        primary_binder=primary,
        fallback_binder=fallback,
    )
    assert listener.start() is None
    assert "continuing without PTT" in caplog.text


def test_to_pynput_handles_letter_keys():
    """pynput uses <name> only for modifiers/specials; bare letters stay bare."""
    from voice.hotkey import _to_pynput
    assert _to_pynput("ctrl+shift+space") == "<ctrl>+<shift>+<space>"
    assert _to_pynput("ctrl+shift+a") == "<ctrl>+<shift>+a"
    assert _to_pynput("ctrl+alt+f12") == "<ctrl>+<alt>+<f12>"
    assert _to_pynput("ctrl+1") == "<ctrl>+1"
