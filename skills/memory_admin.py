"""Memory administration skill — handles "remember X", "forget X",
"what do you remember about Y", "list my preferences".

Hard rule: memory_admin is the ONLY skill that calls
``MemoryStore.add`` or ``MemoryStore.delete``. Every other skill is
read-only on the store via ``ctx.named_memories`` injection.

For READ paths, memory_admin uses ``MemoryStore.search_all`` (scope
bypass) — otherwise an "email preferences" query would return nothing
because no memory is scoped to memory_admin itself.

For FORGET: high-confidence one-shot deletes when there is a single
clear match, otherwise lists candidates and asks the user to narrow
the request. This keeps the flow usable from iPhone Shortcuts
(no conversation_id required) while still being safe.
"""
import json
import re
from typing import Optional

import logging_config
from skills.base import CASPER_PERSONA, Skill, SkillContext, VOICE_MODE_INSTRUCTIONS

log = logging_config.setup("casper.memory_admin", "casper.log")


# NOTE: this prompt contains literal JSON braces — do NOT pass through
# str.format(). The skill_list placeholder is substituted via .replace().
_PARSE_SYSTEM = """\
You parse a single user instruction about Casper's durable memory.
Casper stores facts and preferences the user wants remembered across
sessions.

Return ONLY a JSON object on a single line, with this shape:

{
  "intent": "add" | "query" | "forget" | "list",
  "content": "<the fact in user's words, only for add>",
  "tags": ["<short tags>", ...],
  "importance": 1-5,
  "skill_scope": ["<skill name>", ...],
  "query": "<topic to search/forget, for query/forget/list>"
}

Rules:
- intent="add" for "remember X", "note that X", "don't forget X" where
  X is a NEW fact the user is asserting.
- intent="query" for "what do you remember about Y", "list my X
  preferences".
- intent="forget" for "forget X", "stop remembering X".
- intent="list" for "list my preferences", "what do you remember"
  (with no specific topic).
- importance defaults to 1 for trivia, 2 for stated preferences,
  3 for rules ("never email after 6pm"), 4 for safety-relevant facts
  (allergies, identifiers), 5 only if user explicitly stresses
  importance ("really important", "above all else"). Use sparingly.
- skill_scope is the list of CURRENTLY REGISTERED skill names this
  memory should be visible to. Empty list [] means "applies broadly to
  none of the current skills" — saved but invisible until rescoped
  later. The currently registered skills are: __SKILL_LIST__.
  Pick conservatively — only include a skill if the memory clearly
  shapes its behavior.
- tags are 1-3 short lowercase keywords (e.g. "preference", "email",
  "schedule"). No spaces inside a tag.
- Omit any field not relevant to the intent. ALWAYS include intent.
- Output ONLY the JSON. No prose, no markdown fences.
"""


_RESP_SYSTEM = """\
You speak the result of a memory operation back to the user, briefly.
Be concise, natural, second-person. No filler ("Sure!", "Of course!").
1-2 sentences max. Spoken-friendly — no bullets, no markdown.
"""


class MemoryAdminSkill(Skill):
    name = "memory_admin"
    description = (
        "Remembering facts and preferences durably ('remember X', "
        "'note that X'), recalling stored memories ('what do you "
        "remember about Y'), listing preferences, and forgetting "
        "specific memories."
    )
    examples = [
        "remember that I prefer concise email drafts",
        "note that my dog's name is Rocky",
        "what do you remember about my preferences",
        "forget about the Tokyo trip",
        "list my preferences",
    ]

    # Thresholds for one-shot delete. The default chroma embedder
    # (all-MiniLM-L6-v2) returns L2 distances; empirically:
    #   - clear semantic match  → top_dist ~0.7-1.1
    #   - weak/wrong match      → top_dist ~1.5+
    #   - obvious mismatch      → top_dist ~1.8+
    # The gap between the top and second hit is what really matters —
    # a clear winner is almost always > 0.5 ahead of the runner-up,
    # while ambiguous queries collapse the gap to <0.4.
    FORGET_DISTANCE_AUTO = 1.10
    FORGET_GAP_MIN = 0.50

    def __init__(self, llm, memory_store, registry):
        self.llm = llm
        self.store = memory_store
        # We resolve the registry's skill names at handle-time so newly
        # registered skills are picked up without a restart.
        self.registry = registry

    def mcp_servers(self, ctx: SkillContext) -> list:
        return []

    def system_prompt(self, ctx: SkillContext) -> str:
        # memory_admin does NOT receive named-memory injection — it is
        # the writer/reader of the store, not a consumer of its content
        # via context. (The dispatcher leaves ctx.named_memories empty
        # for this skill; see dispatcher._populate_named_memories.)
        parts = [
            CASPER_PERSONA,
            f"Today is {ctx.today}.",
            "You administer the user's durable memory store.",
        ]
        if ctx.voice_mode:
            parts.append(VOICE_MODE_INSTRUCTIONS)
        return "\n\n".join(parts)

    def handle(self, query: str, ctx: SkillContext, system: str) -> str:
        parsed = self._parse_instruction(query)
        intent = parsed.get("intent", "list")

        if intent == "add":
            return self._handle_add(parsed, ctx, system)
        if intent == "forget":
            return self._handle_forget(parsed, ctx, system)
        if intent == "list":
            return self._handle_list(ctx, system)
        # default + "query"
        return self._handle_query(parsed, ctx, system)

    # -------------------- intent parsing --------------------

    def _parse_instruction(self, query: str) -> dict:
        skill_list = ", ".join(
            n for n in self.registry.names() if n != "memory_admin"
        )
        # Plain replace — _PARSE_SYSTEM contains literal JSON braces that
        # str.format() would treat as placeholders. See note above _PARSE_SYSTEM.
        parse_prompt = _PARSE_SYSTEM.replace("__SKILL_LIST__", skill_list)
        try:
            raw = self.llm.chat(
                [{"role": "user", "content": query}],
                system=parse_prompt,
                max_tokens=300,
            )
        except Exception:
            log.exception("memory_admin: parse LLM call failed")
            return {"intent": "list"}

        return self._safe_json(raw)

    @staticmethod
    def _safe_json(raw: str) -> dict:
        """Tolerant JSON parse — the model sometimes wraps in fences."""
        if not raw:
            return {"intent": "list"}
        text = raw.strip()
        # Strip ``` fences if present.
        fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text,
                         flags=re.DOTALL)
        if fence:
            text = fence.group(1).strip()
        try:
            obj = json.loads(text)
            if not isinstance(obj, dict):
                return {"intent": "list"}
            return obj
        except Exception:
            return {"intent": "list"}

    # -------------------- handlers --------------------

    def _handle_add(self, parsed: dict, ctx: SkillContext, system: str) -> str:
        content = (parsed.get("content") or "").strip()
        if not content:
            return "I didn't catch what to remember. Say it again?"

        tags = self._sanitize_tags(parsed.get("tags"))
        importance = self._sanitize_importance(parsed.get("importance"))
        scope = self._sanitize_scope(parsed.get("skill_scope"))

        mem_id = self.store.add(
            content=content,
            tags=tags,
            importance=importance,
            skill_scope=scope,
        )
        # Avoid logging content (HARD RULES: do not log memory content).
        log.info(
            "memory added: id=%s scope=%s importance=%d tag_count=%d",
            mem_id,
            "*" if scope is None else ",".join(scope) or "(none)",
            importance, len(tags),
        )
        return self._speak(
            "User asked me to remember a fact. I stored it. Confirm "
            "briefly that I'll keep it in mind.",
            ctx, system,
        )

    def _handle_query(self, parsed: dict, ctx: SkillContext, system: str) -> str:
        q = (parsed.get("query") or "").strip()
        if not q:
            return self._handle_list(ctx, system)

        hits = self.store.search_all(q, max_results=5)
        if not hits:
            return "I don't have anything on that yet."

        # Render the memories as a compact list and let the LLM phrase
        # the reply. We pass content directly — that's the whole point.
        items = "\n".join(f"- {m.content}" for m in hits)
        prompt = (
            f"The user asked: '{q}'. From memory, the relevant facts "
            f"are:\n{items}\n\nReply naturally, weaving these into a "
            f"short answer."
        )
        return self._speak(prompt, ctx, system)

    def _handle_forget(self, parsed: dict, ctx: SkillContext, system: str) -> str:
        q = (parsed.get("query") or "").strip()
        if not q:
            return "What should I forget?"

        # Pull semantic neighbors with their distances so we can pick the
        # high-confidence one-shot path versus the candidate-list path.
        try:
            raw = self.store.collection.query(
                query_texts=[q],
                n_results=4,
            )
        except Exception:
            log.exception("memory_admin: forget search failed")
            return "I couldn't search memory just now. Try again."

        ids = (raw.get("ids") or [[]])[0]
        docs = (raw.get("documents") or [[]])[0]
        distances = (raw.get("distances") or [[]])[0]
        if not ids:
            return "I don't have anything matching that."

        top_id = ids[0]
        top_doc = docs[0] if docs else ""
        top_dist = float(distances[0]) if distances else 1.0
        second_dist = float(distances[1]) if len(distances) > 1 else 1.0

        # One-shot delete only when the top match is clearly closer than
        # the next neighbor AND meets the absolute threshold.
        if top_dist <= self.FORGET_DISTANCE_AUTO and (second_dist - top_dist) > self.FORGET_GAP_MIN:
            self.store.delete(top_id)
            log.info(
                "memory deleted: id=%s top_dist=%.3f second_dist=%.3f",
                top_id, top_dist, second_dist,
            )
            return self._speak(
                f"Confirm in one short sentence that I've forgotten: "
                f"'{top_doc}'.",
                ctx, system,
            )

        # Candidate-list path: present up to 3 and ask the user to be
        # specific. We DO surface content here — memories are by
        # definition things the user wanted spoken back.
        cands = list(zip(ids[:3], docs[:3]))
        listing = "\n".join(f"{i + 1}. {d}" for i, (_, d) in enumerate(cands))
        log.info(
            "memory forget ambiguous: top_dist=%.3f second_dist=%.3f "
            "candidate_count=%d",
            top_dist, second_dist, len(cands),
        )
        return (
            f"I found a few possibilities. Which one should I forget?\n"
            f"{listing}\n\n"
            f"Reply with part of the exact wording and I'll forget that one."
        )

    def _handle_list(self, ctx: SkillContext, system: str) -> str:
        memories = self.store.list_all()
        if not memories:
            return "I don't have any saved memories yet."
        # Cap at top 12 by importance/recency (list_all already sorted).
        top = memories[:12]
        items = "\n".join(f"- {m.content}" for m in top)
        prompt = (
            "The user asked what I remember. Read back these stored "
            f"facts and preferences concisely:\n{items}"
        )
        return self._speak(prompt, ctx, system)

    # -------------------- shared utilities --------------------

    def _speak(self, user_prompt: str, ctx: SkillContext, system: str) -> str:
        """Compose a natural-language reply via a second LLM call.

        ``system`` is the FULL system string from the dispatcher (skill
        prompt + HARD_RULES). We use it verbatim — the skill cannot
        strip out the hard rules.
        """
        # We replace the parse-time tail with a response-style tail by
        # appending. HARD_RULES is already at the end of ``system``;
        # adding a softer style note above it does not weaken the rules.
        full_system = system + "\n\n" + _RESP_SYSTEM
        try:
            return self.llm.chat(
                [{"role": "user", "content": user_prompt}],
                system=full_system,
                max_tokens=300,
            )
        except Exception:
            log.exception("memory_admin: response LLM call failed")
            return "Memory done. (Response generation hiccuped — but the change is saved.)"

    # ---- input sanitization ----

    @staticmethod
    def _sanitize_tags(tags) -> list:
        if not isinstance(tags, list):
            return []
        out = []
        for t in tags:
            if not isinstance(t, str):
                continue
            t = t.strip().lower().replace(" ", "_")
            if t and t not in out:
                out.append(t)
        return out[:5]

    @staticmethod
    def _sanitize_importance(value) -> int:
        try:
            n = int(value)
        except (TypeError, ValueError):
            return 1
        return max(1, min(5, n))

    def _sanitize_scope(self, scope) -> Optional[list]:
        """Normalize a scope list against the live registry. Drop any
        skill name that isn't currently registered. The classifier
        prompt already restricts choices, but we defend in depth.

        Returns:
          - ``None`` if scope is ``None`` (visible to all)
          - ``[]`` if scope is an empty list or contains no recognized skills
          - filtered list otherwise
        """
        if scope is None:
            return None
        if not isinstance(scope, list):
            return []
        known = set(self.registry.names())
        # memory_admin should never appear in a memory's scope —
        # admin reads via search_all, never via the scoped path.
        return [s for s in scope if isinstance(s, str)
                and s in known and s != "memory_admin"]
