"""Conversation skill — multi-turn voice with rolling context.

Selected explicitly by the dispatcher when ``ctx.conversation_id`` resolves
to an active conversation, NOT by the router. ``examples = []`` excludes it
from the classifier prompt.

The skill takes responsibility for persisting both the user and assistant
turns to the conversation store after the LLM call — pre-refactor, that
lived inline in the /ask handler.
"""
from skills.base import (
    CASPER_PERSONA,
    CONVERSATION_INSTRUCTIONS,
    Skill,
    SkillContext,
    VOICE_MODE_INSTRUCTIONS,
    render_memories,
)


class ConversationSkill(Skill):
    name = "conversation"
    description = (
        "Multi-turn voice conversations using a rolling context buffer. "
        "Selected when conversation_id is set on the request — not chosen "
        "by the router."
    )
    examples = []  # router skips skills with empty examples

    def __init__(self, llm, conversations):
        self.llm = llm
        self.conversations = conversations

    def mcp_servers(self, ctx: SkillContext) -> list:
        return []

    def system_prompt(self, ctx: SkillContext) -> str:
        parts = [CASPER_PERSONA, f"Today is {ctx.today}."]
        if ctx.voice_mode:
            parts.append(VOICE_MODE_INSTRUCTIONS)
        # Conversation rules always apply when this skill is selected —
        # END_CONVERSATION matters whether the client is voice or text.
        parts.append(CONVERSATION_INSTRUCTIONS)
        mem = render_memories(ctx.named_memories)
        if mem:
            parts.append(mem)
        return "\n\n".join(parts)

    def handle(self, query: str, ctx: SkillContext, system: str) -> str:
        messages = [
            *ctx.memory_turns,
            *ctx.conversation_turns,
            {"role": "user", "content": query},
        ]
        answer = self.llm.chat(messages, system=system)

        if ctx.conversation_id:
            self.conversations.append(ctx.conversation_id, "user", query)
            self.conversations.append(ctx.conversation_id, "assistant", answer)

        return answer
