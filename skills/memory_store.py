"""Durable named memories — explicit facts and preferences the user told
Casper to remember.

Distinct from ``memory.Memory`` (conversation recall):
  - Different Chroma collection (``named_memories``) on the SAME persistent
    client, so both lifecycles are independent but share the on-disk store.
  - Different retrieval semantics: scope-filtered then importance-sorted,
    not chronological. Only the memory_admin skill writes to this store;
    every other skill is read-only via ``retrieve_for_skill``.
  - Survives restarts for free because the underlying client is a
    ``chromadb.PersistentClient`` (see ``memory.Memory.__init__``).

The dispatcher injects the per-skill slice into ``ctx.named_memories``
before invoking a skill. HARD_RULES is appended AFTER the skill prompt,
so a stored preference can never override a hard rule.
"""
import time
import uuid
from dataclasses import dataclass, field
from typing import Optional

from chromadb.utils import embedding_functions


@dataclass
class Memory:
    """One durable preference or fact.

    ``skill_scope`` is the list of skill names that receive this memory
    in their system prompt. ``None`` means "applicable broadly" — the
    dispatcher treats it as visible to every skill. ``[]`` (empty list)
    means "scoped to nothing currently visible" — stored for a future
    skill or as a holding place until rescoped.
    """
    id: str
    content: str
    tags: list
    importance: int = 1
    created_at: float = field(default_factory=time.time)
    skill_scope: Optional[list] = None


_SENTINEL_ALL = "__all__"


class MemoryStore:
    """CRUD + retrieval over the ``named_memories`` Chroma collection.

    Construction takes a ready Chroma client (the same one ``memory.Memory``
    holds at ``memory.client``) so we share the persistent path without
    spinning a second connection.
    """

    def __init__(self, chroma_client, collection_name: str = "named_memories"):
        self.client = chroma_client
        self.collection = self.client.get_or_create_collection(
            name=collection_name,
            embedding_function=embedding_functions.DefaultEmbeddingFunction(),
        )

    # -------------------- write --------------------

    def add(self, content: str, tags: Optional[list] = None,
            importance: int = 1,
            skill_scope: Optional[list] = None) -> str:
        """Store a memory. Returns the new memory's id.

        ``skill_scope=None`` means visible to all skills.
        ``skill_scope=[]`` means visible to no current skill (held for
        future). A non-empty list restricts visibility to those skills.
        """
        mem_id = uuid.uuid4().hex[:12]
        tags = tags or []
        self.collection.add(
            ids=[mem_id],
            documents=[content],
            metadatas=[self._encode_meta(tags, importance, skill_scope)],
        )
        return mem_id

    def delete(self, memory_id: str) -> None:
        self.collection.delete(ids=[memory_id])

    # -------------------- read --------------------

    def retrieve_for_skill(self, skill_name: str, query: str,
                           max_results: int = 5) -> list:
        """Return up to ``max_results`` memories relevant to a skill+query.

        Filtering rule:
          - ``skill_scope is None``        → visible to every skill (keep)
          - ``skill_scope == []``          → visible to no current skill (drop)
          - ``skill_name in skill_scope``  → keep
          - otherwise                      → drop

        Ranking: chroma similarity first (over-fetched 3x), then a stable
        re-sort by descending ``importance`` so high-importance memories
        rise. Ties keep similarity order.
        """
        try:
            results = self.collection.query(
                query_texts=[query],
                n_results=max(max_results * 3, max_results),
            )
        except Exception:
            return []

        candidates = self._rows_to_memories(results)
        kept = [m for m in candidates if self._scope_matches(m, skill_name)]
        kept.sort(key=lambda m: -m.importance)
        return kept[:max_results]

    def search_all(self, query: str, max_results: int = 10) -> list:
        """Scope-bypass search — used by memory_admin only.

        Memory_admin needs to answer "what do you remember about my
        email preferences?" — a query that, under the standard
        retrieve_for_skill path, would return nothing because no
        memory is scoped to memory_admin itself. This method ignores
        skill_scope entirely.
        """
        try:
            results = self.collection.query(
                query_texts=[query],
                n_results=max_results,
            )
        except Exception:
            return []
        return self._rows_to_memories(results)

    def list_all(self) -> list:
        results = self.collection.get()
        out = []
        ids = results.get("ids") or []
        docs = results.get("documents") or []
        metas = results.get("metadatas") or []
        for i, mem_id in enumerate(ids):
            out.append(self._row_to_memory(
                mem_id,
                docs[i] if i < len(docs) else "",
                metas[i] if i < len(metas) else {},
            ))
        # Stable order: most-important first, then most-recent.
        out.sort(key=lambda m: (-m.importance, -m.created_at))
        return out

    def get(self, memory_id: str) -> Optional[Memory]:
        results = self.collection.get(ids=[memory_id])
        if not results.get("ids"):
            return None
        return self._row_to_memory(
            results["ids"][0],
            (results.get("documents") or [""])[0],
            (results.get("metadatas") or [{}])[0],
        )

    # -------------------- helpers --------------------

    @staticmethod
    def _encode_meta(tags: list, importance: int,
                     skill_scope: Optional[list]) -> dict:
        # Chroma metadata cannot hold None — use a sentinel to distinguish
        # "applies broadly" (None) from "scoped to nothing" (empty list).
        if skill_scope is None:
            scope_str = _SENTINEL_ALL
        else:
            scope_str = ",".join(skill_scope)
        return {
            "tags": ",".join(tags),
            "importance": int(importance),
            "created_at": time.time(),
            "skill_scope": scope_str,
        }

    @staticmethod
    def _decode_scope(scope_str: str) -> Optional[list]:
        if scope_str == _SENTINEL_ALL:
            return None
        if not scope_str:
            return []
        return [s for s in scope_str.split(",") if s]

    @classmethod
    def _row_to_memory(cls, mem_id: str, doc: str, meta: dict) -> Memory:
        tag_str = meta.get("tags", "") or ""
        return Memory(
            id=mem_id,
            content=doc,
            tags=[t for t in tag_str.split(",") if t],
            importance=int(meta.get("importance", 1) or 1),
            created_at=float(meta.get("created_at", 0) or 0),
            skill_scope=cls._decode_scope(meta.get("skill_scope", "") or ""),
        )

    @classmethod
    def _rows_to_memories(cls, results: dict) -> list:
        ids = (results.get("ids") or [[]])[0]
        docs = (results.get("documents") or [[]])[0]
        metas = (results.get("metadatas") or [[]])[0]
        out = []
        for i, mem_id in enumerate(ids):
            out.append(cls._row_to_memory(
                mem_id,
                docs[i] if i < len(docs) else "",
                metas[i] if i < len(metas) else {},
            ))
        return out

    @staticmethod
    def _scope_matches(memory: Memory, skill_name: str) -> bool:
        if memory.skill_scope is None:
            return True
        if not memory.skill_scope:
            return False
        return skill_name in memory.skill_scope
