"""Calendar skill — read events, suggest times, draft (not commit) changes.

Tool access is limited to the workspace MCP server(s). HARD_RULES
(injected by the dispatcher) forbids creating, modifying, or deleting
events without an explicit confirmation in the current turn.

Bounded behavior in the prompt:
  - default to today + next 7 days unless the user names a wider window
  - for any create/modify/delete, restate the change and ASK before doing it
  - cap tool calls at 4 per turn

Also owns the proactive meeting-context trigger (fires 10 min before
each event). Event fetching uses the Google Calendar API directly with
OAuth credentials workspace_mcp already manages — bypasses the LLM so
the once-per-minute scheduler tick costs nothing on the model.
"""
import logging
import os
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from notify.types import Urgency
from skills.base import (
    CASPER_PERSONA,
    ProactiveCheck,
    Skill,
    SkillContext,
    VOICE_MODE_INSTRUCTIONS,
    render_memories,
)

log = logging.getLogger("casper.calendar")

ALLOWED_MCP = ("workspace", "google_calendar")
DEFAULT_CREDS_DIR = r"C:\Users\shash\.google_workspace_mcp\credentials"
PROACTIVE_LEAD_MIN = 10  # fire ~10 min before event start
PROACTIVE_WINDOW_MIN = 2  # fire when start_in is within 10 ± 2 min


_CALENDAR_SYSTEM = """\
You handle calendar — reading events, suggesting meeting times, and drafting
event details. You DO NOT create, modify, or delete events without explicit
confirmation ("create it", "yes go ahead", "confirmed") in the current turn.

For any mutation request:
1. Restate the proposed change in one sentence (title, time, attendees).
2. Ask for confirmation.
3. Only on a YES in a follow-up turn do you actually call the create/update tool.

Tool budget for this turn:
- Default lookup window: today + the next 7 days. Only widen if the user
  names a date or relative window (e.g. "next month", "in two weeks").
- Cap yourself at 4 tool calls per turn. If you can't answer in 4, say what
  you'd need next and stop.

For "find a slot" requests, list 2-3 candidate times — do not block-hold them.
"""


def _default_event_fetcher():
    """Build the production Google Calendar event fetcher.

    Returns a callable that takes no args and returns a list of
    event dicts (see _fetch_today_events docstring). Returns a
    no-op fetcher if the OAuth credentials aren't present so the
    proactive layer degrades gracefully rather than crashing the
    scheduler loop.
    """
    try:
        from google.auth.transport.requests import Request
        from google.oauth2.credentials import Credentials
        from googleapiclient.discovery import build
    except ImportError:
        log.warning(
            "google-api-python-client not installed; calendar proactive "
            "disabled"
        )
        return lambda: []

    creds_dir = Path(os.getenv("GOOGLE_MCP_CREDENTIALS_DIR", DEFAULT_CREDS_DIR))
    user_email = os.getenv("USER_GOOGLE_EMAIL", "")
    if not user_email:
        log.warning(
            "USER_GOOGLE_EMAIL not set; calendar proactive disabled"
        )
        return lambda: []
    creds_path = creds_dir / f"{user_email}.json"
    if not creds_path.exists():
        log.warning(
            "calendar creds missing at %s; proactive disabled",
            creds_path,
        )
        return lambda: []

    tz_name = os.getenv("HOME_TIMEZONE", "America/New_York")

    def fetch() -> list[dict]:
        try:
            creds = Credentials.from_authorized_user_file(str(creds_path))
            if not creds.valid:
                if creds.expired and creds.refresh_token:
                    creds.refresh(Request())
                else:
                    log.warning(
                        "calendar creds invalid and no refresh token"
                    )
                    return []
            service = build(
                "calendar", "v3", credentials=creds, cache_discovery=False,
            )
            tz = ZoneInfo(tz_name)
            now = datetime.now(tz=tz)
            end = now.replace(hour=23, minute=59, second=59, microsecond=0)
            resp = service.events().list(
                calendarId="primary",
                timeMin=now.isoformat(),
                timeMax=end.isoformat(),
                singleEvents=True,
                orderBy="startTime",
                maxResults=20,
            ).execute()
        except Exception:
            log.exception("calendar fetch failed")
            return []

        events: list[dict] = []
        for item in resp.get("items", []):
            start_str = item.get("start", {}).get("dateTime")
            if not start_str:
                continue  # all-day events have 'date' not 'dateTime'; skip
            try:
                start = datetime.fromisoformat(start_str)
            except ValueError:
                continue
            events.append({
                "id": item.get("id", ""),
                "title": item.get("summary", "(no title)"),
                "start": start,
                "attendees": [
                    a.get("email", "")
                    for a in item.get("attendees", [])
                    if a.get("email")
                ],
            })
        return events

    return fetch


class CalendarSkill(Skill):
    name = "calendar"
    description = (
        "Reading calendar events, listing today's or upcoming meetings, "
        "suggesting times, and drafting (NOT creating without confirmation) "
        "events."
    )
    examples = [
        "what's on my calendar today",
        "find a 30 minute slot this afternoon",
        "what meetings do I have tomorrow",
        "schedule a meeting with John tomorrow at 3",
    ]

    def __init__(self, llm, mcp_servers: list, *, event_fetcher=None, clock=None):
        self.llm = llm
        self._all_mcp = mcp_servers
        # Test seam: tests inject a fake fetcher returning canned events.
        # Production lazily builds the real fetcher on first check() so
        # constructing the skill never touches Google's discovery API.
        self._event_fetcher = event_fetcher
        # Test seam for time-sensitive proactive logic. Production uses
        # datetime.now(tz=...).
        self._clock = clock

    def mcp_servers(self, ctx: SkillContext) -> list:
        return [s for s in self._all_mcp if s.get("name") in ALLOWED_MCP]

    def system_prompt(self, ctx: SkillContext) -> str:
        parts = [
            CASPER_PERSONA,
            f"Today is {ctx.today}.",
            _CALENDAR_SYSTEM,
        ]
        if ctx.voice_mode:
            parts.append(VOICE_MODE_INSTRUCTIONS)
        mem = render_memories(ctx.named_memories)
        if mem:
            parts.append(mem)
        return "\n\n".join(parts)

    def handle(self, query: str, ctx: SkillContext, system: str) -> str:
        messages = [*ctx.memory_turns, {"role": "user", "content": query}]
        return self.llm.chat(
            messages,
            system=system,
            mcp_servers=self.mcp_servers(ctx),
        )

    # -------------------- proactive --------------------

    @property
    def check_interval_seconds(self) -> int:
        return 60  # 1 minute — needs sub-minute resolution for "in 10 min"

    def check(self) -> list[ProactiveCheck]:
        """Fire ~10 min before each meeting today.

        Builds a one-line context (attendees + title) and routes via
        Pushover. Dedupes per-event-per-day so recurring meetings don't
        fire once forever.
        """
        events = self._fetch_today_events()
        now = self._now()
        checks: list[ProactiveCheck] = []
        for event in events:
            start = event.get("start")
            if start is None or start.tzinfo is None:
                continue
            minutes_until = (start - now).total_seconds() / 60
            if abs(minutes_until - PROACTIVE_LEAD_MIN) > PROACTIVE_WINDOW_MIN:
                continue
            checks.append(ProactiveCheck(
                title=f"In {round(minutes_until)} min: {event.get('title', '(no title)')}",
                message=self._compose_meeting_context(event),
                urgency=Urgency.URGENT,
                # date.isoformat() splits recurring instances across days
                # so the dedupe is per-instance, not per-series.
                dedupe_key=f"meeting-{event.get('id', '')}-{start.date().isoformat()}",
            ))
        return checks

    def _fetch_today_events(self) -> list[dict]:
        """Return a list of event dicts for today (timezone-aware).

        Shape: [{"id": str, "title": str, "start": datetime (tz-aware),
                 "attendees": [str email, ...]}]
        All-day events are excluded — they don't fire the 10-min trigger.
        """
        if self._event_fetcher is None:
            self._event_fetcher = _default_event_fetcher()
        return self._event_fetcher()

    def _compose_meeting_context(self, event: dict) -> str:
        """One-line context for Pushover.

        Part A keeps this minimal — attendees + title. Part B will
        layer in recent emails from the primary attendee.
        """
        attendees = event.get("attendees", []) or []
        user_email = os.getenv("USER_GOOGLE_EMAIL", "").lower()
        others = [a for a in attendees if a and a.lower() != user_email]
        title = event.get("title", "(no title)")
        if not others:
            return title
        primary = others[0].split("@", 1)[0]
        extra = len(others) - 1
        if extra <= 0:
            return f"With {primary}. {title}"
        plural = "s" if extra > 1 else ""
        return f"With {primary} and {extra} other{plural}. {title}"

    def _now(self) -> datetime:
        if self._clock is not None:
            return self._clock()
        return datetime.now(tz=ZoneInfo(os.getenv("HOME_TIMEZONE", "America/New_York")))
