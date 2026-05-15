"""General/casual chat skill — no tools.

Routed-to fallback for anything that isn't a specific domain (email,
calendar, brief). Also catches jokes, simple knowledge questions, and
"remember X about me" — the recall happens in the dispatcher (which
populates ctx.memory_turns); the skill just composes them.
"""
from skills.base import (
    CASPER_PERSONA,
    Skill,
    SkillContext,
    VOICE_MODE_INSTRUCTIONS,
    render_memories,
)


class GeneralSkill(Skill):
    name = "general"
    description = (
        "Casual conversation, simple questions, jokes, general knowledge, "
        "remembering facts about the user, anything that doesn't fit a "
        "specific skill."
    )
    examples = [
        "what's the date today",
        "tell me a joke",
        "what's the capital of France",
        "remember my favorite drink is an old fashioned",
    ]

    def __init__(self, llm):
        self.llm = llm

    def system_prompt(self, ctx: SkillContext) -> str:
        parts = [CASPER_PERSONA, f"Today is {ctx.today}."]
        if ctx.voice_mode:
            parts.append(VOICE_MODE_INSTRUCTIONS)
        mem = render_memories(ctx.named_memories)
        if mem:
            parts.append(mem)
        return "\n\n".join(parts)

    def mcp_servers(self, ctx: SkillContext) -> list:
        return []

    def handle(self, query: str, ctx: SkillContext, system: str) -> str:
        messages = [*ctx.memory_turns, {"role": "user", "content": query}]
        return self.llm.chat(messages, system=system)
