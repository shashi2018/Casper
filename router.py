"""Intent router — classifies an /ask query into a skill name.

Uses a small fast model (Haiku-class) to keep router latency in the
~200-400ms range. The skill itself runs on the configured default
(Sonnet by default) so the router add is the only marginal cost.

Skills with ``examples = []`` (e.g. conversation) are excluded from the
classifier prompt — they are selected explicitly by the dispatcher.
"""
import logging_config
from skills.base import SkillRegistry

log = logging_config.setup("casper.router", "casper.log")

ROUTER_MODEL = "claude-haiku-4-5-20251001"


class Router:
    def __init__(self, registry: SkillRegistry, llm):
        self.registry = registry
        self.llm = llm
        self.model = ROUTER_MODEL
        self._prompt = self._build_router_prompt()

    def _build_router_prompt(self) -> str:
        lines = []
        for s in self.registry.skills.values():
            if not s.examples:
                continue  # conversation et al. — selected explicitly
            ex = "; ".join(f'"{e}"' for e in s.examples)
            lines.append(f"- {s.name}: {s.description}\n  examples: {ex}")
        skills_block = "\n".join(lines)
        return (
            "You are a fast intent classifier for a personal assistant "
            "called Casper. Classify the user's query into exactly one "
            "of these skills:\n\n"
            f"{skills_block}\n\n"
            "Respond with ONLY the skill name on a single line. No "
            "explanation, no punctuation, just the name. If genuinely "
            'ambiguous, default to "general".'
        )

    def classify(self, query: str) -> str:
        try:
            resp = self.llm.chat(
                [{"role": "user", "content": query}],
                system=self._prompt,
                max_tokens=10,
                model_override=self.model,
            )
        except Exception:
            log.exception("router classify failed; defaulting to general")
            return "general"

        first = (resp or "").strip().splitlines()[:1]
        name = first[0].strip().lower() if first else ""
        # Strip trailing punctuation/quotes the model sometimes adds.
        name = name.strip(".,;:!?\"' ").split()[0] if name else ""

        if name not in self.registry.skills:
            log.warning("router returned unknown skill: %r; defaulting to general", name)
            return "general"
        if name == "conversation":
            # Conversation is selection-only; treat router output as a miss.
            log.warning("router selected conversation; defaulting to general")
            return "general"
        return name
