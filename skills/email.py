"""Email skill — read/search/summarize/draft.

Tool access is limited to the workspace MCP server(s). The skill never
sends — HARD_RULES (injected by the dispatcher) enforces that.

Bounded behavior in the prompt:
  - search at most 10 unread/starred from last 18h
  - fetch full bodies only when the snippet is insufficient
  - cap tool calls at 4 per turn so a confused model can't loop on Gmail
"""
from skills.base import (
    CASPER_PERSONA,
    Skill,
    SkillContext,
    VOICE_MODE_INSTRUCTIONS,
    render_memories,
)

# The dispatcher's MCP_SERVERS list may name the workspace server as
# "workspace" (unified Gmail+Calendar) or "gmail" (split). Email accepts
# either; calendar accepts "workspace" or "google_calendar".
ALLOWED_MCP = ("workspace", "gmail")


_EMAIL_SYSTEM = """\
You handle email — reading, searching, summarizing, and drafting only.
You DO NOT send. You DO NOT modify labels, archive, or delete.

Tool budget for this turn:
- Search at most 10 messages, scoped to unread or starred in the last 18 hours
  unless the user explicitly asks for older mail.
- Use snippet/metadata first. Fetch the full body only when the snippet is
  not enough to answer.
- Cap yourself at 4 tool calls per turn. If you can't answer in 4, say what
  you'd need next and stop.

When asked to "reply to" or "respond to" an email, draft the response and
show it. Do not send. Wait for explicit "send" in a future turn.

Skip newsletters, promotions, and pure-FYI mail when summarizing inbox
state — the user wants what needs their attention, not a manifest.
"""


class EmailSkill(Skill):
    name = "email"
    description = (
        "Reading, searching, summarizing, drafting (NOT sending) emails. "
        "Inbox triage. Surfacing items needing reply."
    )
    examples = [
        "summarize my unread emails",
        "did Sarah reply yet",
        "draft a response to the Stripe email",
        "what needs my attention in my inbox",
    ]

    def __init__(self, llm, mcp_servers: list):
        self.llm = llm
        # Full configured list; we filter to ALLOWED_MCP before each call.
        self._all_mcp = mcp_servers

    def mcp_servers(self, ctx: SkillContext) -> list:
        return [s for s in self._all_mcp if s.get("name") in ALLOWED_MCP]

    def system_prompt(self, ctx: SkillContext) -> str:
        parts = [
            CASPER_PERSONA,
            f"Today is {ctx.today}.",
            _EMAIL_SYSTEM,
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
