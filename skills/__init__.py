"""Casper skill registry.

Each skill is a self-contained module with its own bounded prompt and a
declared subset of MCP servers it may call. The dispatcher composes a
skill's prompt with HARD_RULES before invoking it; a skill cannot widen
its tool access at runtime.
"""
from skills.base import (
    HARD_RULES,
    ProactiveCheck,
    Skill,
    SkillContext,
    SkillRegistry,
)

__all__ = [
    "HARD_RULES",
    "ProactiveCheck",
    "Skill",
    "SkillContext",
    "SkillRegistry",
]
