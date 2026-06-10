"""Proactive scheduler.

Runs each skill's check() at the skill's configured interval, in a
dedicated background thread per skill. Skills that don't override
check() are skipped (their method is identity-equal to Skill.check).

Dedupe is persisted across restarts: each ProactiveCheck declares a
dedupe_key, and the scheduler suppresses re-firing the same key inside
a configurable window (default 1 hour).

Cancellation is cooperative — stop() sets a threading.Event the worker
loops poll between ticks. Threads are daemon, so a hung worker won't
keep the process alive past main thread exit.

Failure alerting: if a skill's check() raises exceptions on N consecutive
ticks (_FAILURE_ALERT_THRESHOLD), the scheduler fires one URGENT
notification via the router. The alert rearms after a successful tick,
so a second outage produces a second alert.
"""
import json
import logging
import os
import time
from threading import Event, Thread

from notify.router import NotifyRouter
from notify.types import Urgency
from skills.base import Skill as BaseSkill
from skills.base import SkillRegistry

log = logging.getLogger(__name__)

DEFAULT_DEDUPE_PATH = "./data/scheduler_dedupe.json"
DEFAULT_DEDUPE_WINDOW_S = 3600
DEDUPE_PRUNE_AGE_S = 7 * 86400  # entries older than 7 days are dropped
_FAILURE_ALERT_THRESHOLD = 5    # consecutive failures before paging


class ProactiveScheduler:
    def __init__(
        self,
        registry: SkillRegistry,
        notify_router: NotifyRouter,
        *,
        dedupe_path: str = DEFAULT_DEDUPE_PATH,
        dedupe_window_s: int = DEFAULT_DEDUPE_WINDOW_S,
        startup_delay_s: float = 2.0,
    ):
        self.registry = registry
        self.router = notify_router
        self.dedupe_path = dedupe_path
        self.dedupe_window_s = dedupe_window_s
        self._startup_delay_s = startup_delay_s
        self._stop = Event()
        self._threads: list[Thread] = []
        self._dedupe: dict[str, float] = self._load_dedupe()

    # -------------------- lifecycle --------------------

    def start(self) -> int:
        """Start a worker thread per skill that overrides check().
        Returns the number of loops started."""
        for name, skill in self.registry.skills.items():
            if type(skill).check is BaseSkill.check:
                continue  # default no-op — don't spin up a thread
            t = Thread(
                target=self._run_skill_loop,
                args=(skill,),
                daemon=True,
                name=f"sched-{name}",
            )
            t.start()
            self._threads.append(t)
        log.info("scheduler started: skill_loops=%d", len(self._threads))
        return len(self._threads)

    def stop(self) -> None:
        self._stop.set()
        for t in self._threads:
            t.join(timeout=5)
        log.info("scheduler stopped")

    # -------------------- internal --------------------

    def _run_skill_loop(self, skill) -> None:
        interval = skill.check_interval_seconds
        log.info(
            "scheduler loop starting: skill=%s interval_s=%d",
            skill.name, interval,
        )
        self._stop.wait(self._startup_delay_s)
        consecutive_failures = 0
        alerted = False
        while not self._stop.is_set():
            try:
                checks = skill.check()
                consecutive_failures = 0
                alerted = False
                for c in checks:
                    if self._should_fire(c.dedupe_key):
                        self.router.send(
                            title=c.title,
                            message=c.message,
                            urgency=c.urgency,
                            source_skill=skill.name,
                        )
                        self._mark_fired(c.dedupe_key)
                    else:
                        log.debug(
                            "scheduler dedupe suppressed: skill=%s key_prefix=%s",
                            skill.name, c.dedupe_key[:32],
                        )
            except Exception:
                log.exception(
                    "scheduler check failed: skill=%s", skill.name,
                )
                consecutive_failures += 1
                if consecutive_failures >= _FAILURE_ALERT_THRESHOLD and not alerted:
                    self.router.send(
                        title=f"Casper: {skill.name} failing",
                        message=(
                            f"{skill.name} check has failed {consecutive_failures} times "
                            f"in a row. Possible cause: Google auth or service issue. "
                            f"Casper itself is running."
                        ),
                        urgency=Urgency.URGENT,
                        source_skill="scheduler",
                    )
                    alerted = True
            self._stop.wait(interval)
        log.info("scheduler loop exiting: skill=%s", skill.name)

    def _should_fire(self, dedupe_key: str) -> bool:
        last = self._dedupe.get(dedupe_key, 0.0)
        return (time.time() - last) >= self.dedupe_window_s

    def _mark_fired(self, dedupe_key: str) -> None:
        self._dedupe[dedupe_key] = time.time()
        # Prune anything older than the prune horizon so the file
        # doesn't grow unbounded.
        cutoff = time.time() - DEDUPE_PRUNE_AGE_S
        self._dedupe = {k: v for k, v in self._dedupe.items() if v > cutoff}
        self._save_dedupe()

    def _load_dedupe(self) -> dict[str, float]:
        if not os.path.exists(self.dedupe_path):
            return {}
        try:
            with open(self.dedupe_path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            log.exception("scheduler dedupe load failed; starting empty")
            return {}

    def _save_dedupe(self) -> None:
        directory = os.path.dirname(self.dedupe_path) or "."
        os.makedirs(directory, exist_ok=True)
        with open(self.dedupe_path, "w", encoding="utf-8") as f:
            json.dump(self._dedupe, f)
