"""Calendar skill — read events, suggest times, draft (not commit) changes.

Tool access is limited to the workspace MCP server(s). HARD_RULES
(injected by the dispatcher) forbids creating, modifying, or deleting
events without an explicit confirmation in the current turn.

Bounded behavior in the prompt:
  - default to today + next 7 days unless the user names a wider window
  - for any create/modify/delete, restate the change and ASK before doing it
  - cap tool calls at 4 per turn
"""
from skills.base import (
    CASPER_PERSONA,
    Skill,
    SkillContext,
    VOICE_MODE_INSTRUCTIONS,
    render_memories,
)

ALLOWED_MCP = ("workspace", "google_calendar")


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

    def __init__(self, llm, mcp_servers: list):
        self.llm = llm
        self._all_mcp = mcp_servers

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
