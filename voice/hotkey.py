"""Global hotkey listener with keyboard → pynput fallback.

Both libraries are passed in as binders so unit tests can simulate
permission errors without admin elevation.
"""
import logging
import os
import threading
import time
from typing import Callable

log = logging.getLogger("casper.voice.hotkey")

_DEBUG = os.getenv("VOICE_DEBUG_WAKE", "0") == "1"

Binder = Callable[[str, Callable[[], None]], Callable[[], None]]


def _bind_with_keyboard(hotkey: str, on_pressed: Callable[[], None]) -> Callable[[], None]:
    import keyboard
    handle = keyboard.add_hotkey(hotkey, on_pressed)
    return lambda: keyboard.remove_hotkey(handle)


def _bind_with_pynput(hotkey: str, on_pressed: Callable[[], None]) -> Callable[[], None]:
    from pynput.keyboard import GlobalHotKeys
    listener = GlobalHotKeys({_to_pynput(hotkey): on_pressed})
    listener.start()
    return listener.stop


# pynput's GlobalHotKeys uses `<name>` syntax only for modifier/special keys;
# regular character keys (letters, digits) are written bare. Build the set
# from what's actually supported by pynput.keyboard.Key — anything in that
# enum gets angle-bracketed; everything else is left bare.
_PYNPUT_SPECIAL_KEYS = frozenset({
    "alt", "alt_l", "alt_r", "alt_gr",
    "backspace", "caps_lock",
    "cmd", "cmd_l", "cmd_r",
    "ctrl", "ctrl_l", "ctrl_r",
    "delete", "down", "end", "enter", "esc",
    "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10",
    "f11", "f12", "f13", "f14", "f15", "f16", "f17", "f18", "f19", "f20",
    "home", "insert", "left",
    "media_next", "media_play_pause", "media_previous", "media_volume_down",
    "media_volume_mute", "media_volume_up",
    "menu", "num_lock", "page_down", "page_up", "pause",
    "print_screen", "right", "scroll_lock", "shift", "shift_l", "shift_r",
    "space", "tab", "up",
})


def _to_pynput(hotkey: str) -> str:
    """Convert keyboard-library hotkey string to pynput.GlobalHotKeys syntax.

    Examples:
        "ctrl+shift+space" -> "<ctrl>+<shift>+<space>"
        "ctrl+shift+a"     -> "<ctrl>+<shift>+a"   (regular letter — bare)
    """
    parts = hotkey.lower().split("+")
    return "+".join(f"<{p}>" if p in _PYNPUT_SPECIAL_KEYS else p for p in parts)


class HotkeyListener:
    def __init__(
        self,
        *,
        hotkey: str,
        on_pressed: Callable[[], None],
        primary_binder: Binder = _bind_with_keyboard,
        fallback_binder: Binder = _bind_with_pynput,
        debounce_s: float = 0.5,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._hotkey = hotkey
        self._on_pressed = on_pressed
        self._primary = primary_binder
        self._fallback = fallback_binder
        self._debounce_s = debounce_s
        self._clock = clock
        self._unbind: Callable[[], None] | None = None

    def start(self) -> str | None:
        """Returns 'keyboard', 'pynput', or None depending on which (if any) succeeded."""
        on_pressed = self._on_pressed
        debounce_s = self._debounce_s
        clock = self._clock
        hotkey = self._hotkey
        debug = _DEBUG
        last_accepted: list[float] = [float("-inf")]
        lock = threading.Lock()

        def _wrapped() -> None:
            now = clock()
            with lock:
                if now - last_accepted[0] < debounce_s:
                    if debug:
                        log.info("hotkey debounced")
                    return
                last_accepted[0] = now
            if debug:
                log.info("hotkey fired: %s", hotkey)
            on_pressed()

        log.info("binding hotkey: %s", self._hotkey)
        try:
            self._unbind = self._primary(self._hotkey, _wrapped)
            return "keyboard"
        except Exception as e:
            log.warning("primary hotkey binder failed (%s); trying fallback", e)

        try:
            self._unbind = self._fallback(self._hotkey, _wrapped)
            return "pynput"
        except Exception as e:
            log.warning("fallback hotkey binder also failed (%s); continuing without PTT", e)
            return None

    def stop(self) -> None:
        if self._unbind:
            try:
                self._unbind()
            except Exception:
                log.exception("hotkey unbind failed")
            self._unbind = None
