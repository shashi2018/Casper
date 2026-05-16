"""Global hotkey listener with keyboard → pynput fallback.

Both libraries are passed in as binders so unit tests can simulate
permission errors without admin elevation.
"""
import logging
from typing import Callable

log = logging.getLogger("casper.voice.hotkey")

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


def _to_pynput(hotkey: str) -> str:
    # "ctrl+shift+space" -> "<ctrl>+<shift>+<space>"
    parts = hotkey.lower().split("+")
    return "+".join(f"<{p}>" for p in parts)


class HotkeyListener:
    def __init__(
        self,
        *,
        hotkey: str,
        on_pressed: Callable[[], None],
        primary_binder: Binder = _bind_with_keyboard,
        fallback_binder: Binder = _bind_with_pynput,
    ):
        self._hotkey = hotkey
        self._on_pressed = on_pressed
        self._primary = primary_binder
        self._fallback = fallback_binder
        self._unbind: Callable[[], None] | None = None

    def start(self) -> str | None:
        """Returns 'keyboard', 'pynput', or None depending on which (if any) succeeded."""
        try:
            self._unbind = self._primary(self._hotkey, self._on_pressed)
            return "keyboard"
        except Exception as e:
            log.warning("primary hotkey binder failed (%s); trying fallback", e)

        try:
            self._unbind = self._fallback(self._hotkey, self._on_pressed)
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
