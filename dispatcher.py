"""Dispatcher — orchestrates router + skill registry for /ask and /brief.

Responsibilities:
1. Decide which skill runs (conversation override > router > skill).
2. Populate ctx (today, memory recall, conversation turns).
3. Build the FULL system prompt (skill prompt + HARD_RULES) and verify
   the hard rules are present before dispatching.
4. Persist memory after non-conversation /ask turns.
5. Surface structured timing back to the HTTP layer.

The dispatcher is the only place that constructs system prompts. Skills
must use the system string handed to them — they cannot strip out
HARD_RULES.
"""
import time
from dataclasses import dataclass
from datetime import datetime

import logging_config
from skills.base import HARD_RULES, SkillContext, SkillRegistry

log = logging_config.setup("casper.dispatcher", "casper.log")


class ConversationExpired(Exception):
    """Raised when an /ask carries a conversation_id that no longer exists.

    main.py converts this to HTTP 404 to preserve pre-refactor behavior."""


@dataclass
class DispatchResult:
    text: str
    intent: str
    latency_router_ms: int
    latency_skill_ms: int


class Dispatcher:
    def __init__(self, registry: SkillRegistry, router, memory, conversations,
                 memory_store=None, notification_queue=None):
        self.registry = registry
        self.router = router
        self.memory = memory
        self.conversations = conversations
        # memory_store is the named-memory store (skills/memory_store.py).
        # Optional so tests that build a Dispatcher without one keep working;
        # production wires it in main.py.
        self.memory_store = memory_store
        # Proactive layer: queued non-urgent notifications are surfaced
        # by prepending a "while you were away..." preamble to /ask and
        # /converse responses. NOT drained on /brief — brief has its own
        # structure. Optional so existing tests work without one.
        self.notification_queue = notification_queue

    # -------------------- /ask --------------------

    def handle_ask(self, query: str, ctx: SkillContext) -> DispatchResult:
        ctx.today = ctx.today or datetime.now().strftime("%A, %B %d, %Y")

        # Conversation override: same internal path that /converse uses.
        # handle_conversation raises ConversationExpired if the id is
        # unknown — main.py turns that into a 404 for /ask callers.
        # Queue drain happens INSIDE handle_conversation so it isn't
        # double-applied here.
        if ctx.conversation_id:
            return self.handle_conversation(query, ctx)

        # Drain the proactive queue BEFORE the skill runs (spec: prepend
        # "while you were away..." to /ask responses, not /brief).
        preamble = self._drain_preamble(ctx)

        # Standard route: memory recall, classify, dispatch.
        ctx.memory_turns = self.memory.recall(query, user_id=ctx.user_id, k=3)

        router_started = time.monotonic()
        skill_name = self.router.classify(query)
        latency_router_ms = int((time.monotonic() - router_started) * 1000)

        skill = self.registry.get(skill_name)
        if skill is None:
            log.warning("router returned %r which is not registered; using general", skill_name)
            skill = self.registry.get("general")
            skill_name = "general"

        result = self._run(
            skill, query, ctx,
            latency_router_ms=latency_router_ms,
        )

        # Long-term memory persistence (non-conversation only — matches
        # pre-refactor behavior). Brief skill is dispatched via handle_brief
        # so this branch only runs for routed /ask. Remember the skill's
        # response, NOT the preamble — the preamble is queued-trigger
        # content, not the assistant's own answer.
        try:
            self.memory.remember(query, result.text, user_id=ctx.user_id)
        except Exception:
            log.exception("memory.remember failed (non-fatal)")

        return self._with_preamble(result, preamble)

    # -------------------- conversation --------------------

    def handle_conversation(self, query: str, ctx: SkillContext) -> DispatchResult:
        """Run a single conversation turn.

        Caller must set ``ctx.conversation_id``. Raises ConversationExpired
        if the id is unknown or has been evicted by the store's TTL.
        Populates ``ctx.conversation_turns`` and ``ctx.memory_turns``,
        then dispatches the conversation skill.

        Returns the raw response — including the ``<END_CONVERSATION>``
        token if the model emitted it. Callers decide whether to surface
        the token (``/ask`` does, for back-compat) or strip and signal it
        out of band (``/converse``). Callers that decide to end the
        conversation (e.g. /converse on token detection) are responsible
        for calling conversations.end() afterward; that method is
        idempotent.
        """
        ctx.today = ctx.today or datetime.now().strftime("%A, %B %d, %Y")
        # Validate conversation BEFORE draining — an expired conversation
        # surfaces a 404 in main.py, and we don't want to silently lose
        # queued items on that error path.
        conv = self.conversations.get(ctx.conversation_id)
        if conv is None:
            raise ConversationExpired(ctx.conversation_id)
        preamble = self._drain_preamble(ctx)
        ctx.conversation_turns = list(conv.turns)
        ctx.memory_turns = self.memory.recall(query, user_id=ctx.user_id, k=3)
        skill = self.registry.get("conversation")
        assert skill is not None, "conversation skill missing from registry"
        result = self._run(skill, query, ctx, latency_router_ms=0)
        return self._with_preamble(result, preamble)

    # -------------------- /brief --------------------

    def handle_brief(self, fmt: str, ctx: SkillContext) -> DispatchResult:
        ctx.today = ctx.today or datetime.now().strftime("%A, %B %d, %Y")
        ctx.brief_format = fmt
        ctx.memory_turns = []  # brief does not use long-term recall

        skill = self.registry.get("brief")
        assert skill is not None, "brief skill missing from registry"
        return self._run(skill, "", ctx, latency_router_ms=0)

    # -------------------- internal --------------------

    def _drain_preamble(self, ctx: SkillContext) -> str:
        """Drain pending proactive notifications and format a preamble.

        Voice mode collapses to a single sentence (titles joined) so TTS
        doesn't read out bullet markers. Non-voice gets a markdown-style
        block separated from the response by a blank line.

        Returns "" if no queue, no items, or both.
        """
        if self.notification_queue is None:
            return ""
        items = self.notification_queue.drain()
        if not items:
            return ""
        if ctx.voice_mode:
            joined = "; ".join(i.title for i in items)
            return f"While you were away: {joined}. "
        lines = ["While you were away:"]
        for item in items:
            lines.append(f"- {item.title}: {item.message}")
        lines.append("")
        return "\n".join(lines) + "\n"

    def _with_preamble(self, result: DispatchResult, preamble: str) -> DispatchResult:
        """Return result with preamble prepended to its text; no-op if empty."""
        if not preamble:
            return result
        return DispatchResult(
            text=preamble + result.text,
            intent=result.intent,
            latency_router_ms=result.latency_router_ms,
            latency_skill_ms=result.latency_skill_ms,
        )

    def _populate_named_memories(self, skill, query: str, ctx: SkillContext) -> None:
        """Populate ctx.named_memories with the per-skill slice of durable
        memory. memory_admin is the only skill we deliberately skip — it
        reads the store directly via search_all (scope bypass).
        """
        if self.memory_store is None or skill.name == "memory_admin":
            ctx.named_memories = []
            return
        try:
            ctx.named_memories = self.memory_store.retrieve_for_skill(
                skill.name, query, max_results=5,
            )
        except Exception:
            # Logging only counts/names, never content — see HARD RULES in plan.
            log.exception("named-memory retrieve failed for skill=%s", skill.name)
            ctx.named_memories = []
        else:
            log.info(
                "named-memory injected: skill=%s count=%d",
                skill.name, len(ctx.named_memories),
            )

    def _run(self, skill, query: str, ctx: SkillContext,
             latency_router_ms: int) -> DispatchResult:
        # Populate per-skill memory slice. Must happen BEFORE system_prompt
        # is rendered — skills embed ctx.named_memories into their prompts.
        self._populate_named_memories(skill, query, ctx)

        # Build the FULL system prompt. The skill's own system_prompt() is
        # the bounded, skill-specific portion; HARD_RULES is appended here
        # and the skill must use the resulting string verbatim.
        # Memories are inside skill.system_prompt(ctx); HARD_RULES is
        # appended AFTER, so a stored preference can never override a rule.
        system = skill.system_prompt(ctx) + "\n\n" + HARD_RULES

        # Defensive check: a misbehaving skill could override system_prompt
        # to omit something we'd then concatenate weirdly. The simpler
        # invariant is just: the rendered prompt MUST contain "HARD RULES".
        if "HARD RULES" not in system:
            log.critical(
                "dispatch refused: HARD RULES marker missing from system "
                "prompt for skill=%s", skill.name,
            )
            raise RuntimeError(
                f"hard rules missing from rendered system prompt for {skill.name}"
            )

        skill_started = time.monotonic()
        text = skill.handle(query, ctx, system)
        latency_skill_ms = int((time.monotonic() - skill_started) * 1000)

        return DispatchResult(
            text=text,
            intent=skill.name,
            latency_router_ms=latency_router_ms,
            latency_skill_ms=latency_skill_ms,
        )
