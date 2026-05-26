"""
Casper — personal assistant API.
Run: uvicorn main:app --host 0.0.0.0 --port 8000 --reload
"""
import os
import time
import traceback
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

# Load .env before anything else reads env vars (PUSHOVER_*, MCP urls,
# etc.). The voice service uncovered that .env wasn't loaded anywhere
# in the app; landing it here means all consumers get the same view.
load_dotenv(Path(__file__).resolve().parent / ".env")

import logging_config
from conversation import ConversationStore
from dispatcher import ConversationExpired, Dispatcher
from llm_client import get_client
from memory import Memory
from notify import NotificationQueue, NotifyRouter, PushoverClient, Urgency
from router import ROUTER_MODEL, Router
from scheduler import ProactiveScheduler
from skills import SkillRegistry
from skills.base import END_CONVERSATION_TOKEN
from skills.brief import BriefSkill
from skills.calendar import CalendarSkill
from skills.conversation import ConversationSkill
from skills.email import EmailSkill
from skills.general import GeneralSkill
from skills.memory_admin import MemoryAdminSkill
from skills.memory_store import MemoryStore
from tts import stream_speech

log = logging_config.setup("casper", "casper.log")

llm = get_client()
memory = Memory()
# Named-memory store shares the same persistent Chroma client as the
# conversation memory — separate collection, single connection.
memory_store = MemoryStore(memory.client)
conversations = ConversationStore()
# Proactive layer: queue accumulates non-urgent items, router picks
# channel from declared urgency.
notification_queue = NotificationQueue()
notify_router = NotifyRouter(
    pushover=PushoverClient(), queue=notification_queue,
)
log.info("startup: provider=%s mcp_servers=%s", type(llm).__name__, "")


def _build_mcp_servers() -> list:
    servers = []
    for name, url_var, token_var in [
        ("workspace", "CASPER_WORKSPACE_MCP_URL", "MCP_PROXY_TOKEN"),
        ("gmail", "CASPER_GMAIL_MCP_URL", "CASPER_GMAIL_MCP_TOKEN"),
        ("google_calendar", "CASPER_CALENDAR_MCP_URL", "CASPER_CALENDAR_MCP_TOKEN"),
    ]:
        url = os.getenv(url_var)
        if not url:
            continue
        entry = {"type": "url", "url": url, "name": name}
        token = os.getenv(token_var)
        if token:
            entry["authorization_token"] = token
        servers.append(entry)
    return servers


MCP_SERVERS = _build_mcp_servers()
log.info("mcp servers configured: %s", [s["name"] for s in MCP_SERVERS])


def _build_registry() -> SkillRegistry:
    reg = SkillRegistry()
    reg.register(GeneralSkill(llm))
    reg.register(EmailSkill(llm, MCP_SERVERS))
    reg.register(CalendarSkill(llm, MCP_SERVERS))
    reg.register(BriefSkill(llm))
    reg.register(ConversationSkill(llm, conversations))
    # memory_admin gets a reference to the registry itself so it can
    # build its scope-classification prompt from the current skill set.
    reg.register(MemoryAdminSkill(llm, memory_store, reg))
    return reg


registry = _build_registry()
router = Router(registry, llm)
dispatcher = Dispatcher(
    registry, router, memory, conversations,
    memory_store=memory_store,
    notification_queue=notification_queue,
)
scheduler = ProactiveScheduler(registry, notify_router)
log.info(
    "skills registered: %s; router_model=%s",
    registry.names(), ROUTER_MODEL,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    started = scheduler.start()
    log.info("lifespan: scheduler started loops=%d", started)
    try:
        yield
    finally:
        scheduler.stop()
        log.info("lifespan: scheduler stopped")


app = FastAPI(title="Casper", lifespan=lifespan)


class Query(BaseModel):
    text: str
    user_id: str = "default"
    voice_mode: bool = False
    conversation_id: str | None = None


class SpeakRequest(BaseModel):
    text: str


class ConversationEndRequest(BaseModel):
    conversation_id: str
    user_id: str = "default"


class ConverseRequest(BaseModel):
    text: str
    conversation_id: str = Field(..., min_length=1)
    user_id: str = "default"


class MemoryAddRequest(BaseModel):
    content: str = Field(..., min_length=1)
    tags: list[str] = Field(default_factory=list)
    importance: int = Field(default=1, ge=1, le=5)
    # skill_scope=None  → visible to all skills
    # skill_scope=[]    → scoped to no current skill (held for later)
    # skill_scope=[...] → visible only to listed skills
    skill_scope: list[str] | None = None


class MemorySearchRequest(BaseModel):
    query: str = Field(..., min_length=1)
    max_results: int = Field(default=5, ge=1, le=20)


class NotificationTestRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=250)
    message: str = Field(..., min_length=1, max_length=1024)
    urgency: str = Field("urgent", pattern="^(urgent|quiet)$")


@app.post("/ask")
def ask(q: Query):
    log.info(
        "ask received: user_id=%s text_len=%d voice_mode=%s conversation_id=%s",
        q.user_id, len(q.text), q.voice_mode, q.conversation_id or "-",
    )
    started = time.monotonic()

    from skills import SkillContext  # local import to avoid cycles
    ctx = SkillContext(
        user_id=q.user_id,
        voice_mode=q.voice_mode,
        conversation_id=q.conversation_id,
    )

    try:
        result = dispatcher.handle_ask(q.text, ctx)
    except ConversationExpired:
        log.info(
            "ask rejected: conversation_id=%s not found (expired or unknown)",
            q.conversation_id,
        )
        return JSONResponse(
            status_code=404,
            content={
                "error": "conversation not found",
                "detail": "conversation_id expired or unknown; call /conversation/start",
            },
        )
    except Exception:
        duration_ms = int((time.monotonic() - started) * 1000)
        log.error(
            "ask failed: user_id=%s duration_ms=%d\n%s",
            q.user_id, duration_ms, traceback.format_exc(),
        )
        raise

    total_ms = int((time.monotonic() - started) * 1000)
    log.info(
        "ask completed: event=ask user_id=%s voice_mode=%s conv_id=%s "
        "intent=%s latency_router_ms=%d latency_skill_ms=%d total_ms=%d "
        "response_len=%d",
        q.user_id, q.voice_mode, q.conversation_id or "-",
        result.intent, result.latency_router_ms, result.latency_skill_ms,
        total_ms, len(result.text),
    )
    return {"response": result.text}


@app.post("/converse")
def converse(req: ConverseRequest):
    """Voice-mode conversation turn with structured continue flag.

    Returns {response, continue, conversation_id}. ``response`` has the
    end-token stripped. ``continue`` is False when the model signalled
    end-of-conversation OR the conversation_id has expired — in either
    case the client should stop looping.

    Always voice-mode (no flag needed). Does not log conversation
    transcripts.
    """
    log.info(
        "converse received: user_id=%s text_len=%d conversation_id=%s",
        req.user_id, len(req.text), req.conversation_id[:8],
    )
    started = time.monotonic()

    from skills import SkillContext  # local import to avoid cycles
    ctx = SkillContext(
        user_id=req.user_id,
        voice_mode=True,
        conversation_id=req.conversation_id,
    )

    try:
        result = dispatcher.handle_conversation(req.text, ctx)
    except ConversationExpired:
        log.info(
            "converse: expired conversation_id=%s",
            req.conversation_id[:8],
        )
        return {
            "response": "Your conversation expired. Start a new one.",
            "continue": False,
            "conversation_id": req.conversation_id,
        }
    except Exception:
        duration_ms = int((time.monotonic() - started) * 1000)
        log.error(
            "converse failed: user_id=%s duration_ms=%d\n%s",
            req.user_id, duration_ms, traceback.format_exc(),
        )
        raise

    raw = result.text
    if END_CONVERSATION_TOKEN in raw:
        clean_response = raw.replace(END_CONVERSATION_TOKEN, "").strip()
        if not clean_response:
            clean_response = "Take care."
        should_continue = False
        # End the conversation server-side so the client doesn't have to
        # remember to call /conversation/end.
        conversations.end(req.conversation_id)
        log.info(
            "converse: ending conversation %s on token",
            req.conversation_id[:8],
        )
    else:
        clean_response = raw
        should_continue = True

    total_ms = int((time.monotonic() - started) * 1000)
    log.info(
        "converse completed: event=converse user_id=%s conv_id=%s "
        "intent=%s latency_router_ms=%d latency_skill_ms=%d total_ms=%d "
        "response_len=%d continue=%s",
        req.user_id, req.conversation_id[:8],
        result.intent, result.latency_router_ms, result.latency_skill_ms,
        total_ms, len(clean_response), should_continue,
    )
    return {
        "response": clean_response,
        "continue": should_continue,
        "conversation_id": req.conversation_id,
    }


@app.post("/conversation/start")
def conversation_start():
    cid = conversations.start()
    log.info("conversation started: conversation_id=%s", cid)
    return {"conversation_id": cid}


@app.post("/conversation/end")
def conversation_end(req: ConversationEndRequest):
    started = time.monotonic()
    conv = conversations.end(req.conversation_id)
    if conv is None:
        log.info(
            "conversation end: conversation_id=%s not_found",
            req.conversation_id,
        )
        return {"ok": True}

    turn_count = len(conv.turns)
    summary_stored = False
    if turn_count >= 2:
        try:
            transcript = "\n".join(
                f"{t['role']}: {t['content']}" for t in conv.turns
            )
            summary_messages = [{
                "role": "user",
                "content": (
                    "Summarize this conversation in 1-2 sentences as if writing "
                    "a note to remember later. Focus on facts the user revealed "
                    "about themselves, decisions made, or items needing "
                    "follow-up. Skip pleasantries.\n\n" + transcript
                ),
            }]
            summary = llm.chat(
                summary_messages,
                system="You write concise memory notes.",
            )
            if summary.strip():
                memory.remember(
                    user_msg="[conversation_summary]",
                    assistant_msg=summary.strip(),
                    user_id=req.user_id,
                )
                summary_stored = True
        except Exception:
            log.exception(
                "conversation summary failed: conversation_id=%s",
                req.conversation_id,
            )

    duration_ms = int((time.monotonic() - started) * 1000)
    log.info(
        "conversation ended: conversation_id=%s turn_count=%d "
        "summary_stored=%s duration_ms=%d",
        req.conversation_id, turn_count, summary_stored, duration_ms,
    )
    return {"ok": True}


@app.post("/memory/add")
def memory_add(req: MemoryAddRequest):
    """Store a durable named memory directly (non-verbal admin path).

    The verbal path is /ask → memory_admin skill, which routes through
    the LLM intent parser. This endpoint is for CLI/scripted admin and
    is the same call the skill makes under the hood.
    """
    try:
        mem_id = memory_store.add(
            content=req.content,
            tags=req.tags,
            importance=req.importance,
            skill_scope=req.skill_scope,
        )
    except Exception as e:
        log.exception("memory add failed")
        return JSONResponse(
            status_code=500,
            content={"error": "memory add failed", "detail": str(e)},
        )
    # Log counts/scope only — never the content (HARD RULE).
    log.info(
        "memory added via api: id=%s scope=%s importance=%d tag_count=%d",
        mem_id,
        "*" if req.skill_scope is None else ",".join(req.skill_scope) or "(none)",
        req.importance, len(req.tags),
    )
    return {"memory_id": mem_id}


@app.get("/memory/list")
def memory_list():
    """List all durable memories, sorted by importance then recency.

    Returns content — these are by definition things the user wanted
    surfaced, so the privacy-of-content rule does not apply to the
    authenticated caller.
    """
    items = memory_store.list_all()
    return {
        "memories": [
            {
                "id": m.id,
                "content": m.content,
                "tags": m.tags,
                "importance": m.importance,
                "created_at": m.created_at,
                "skill_scope": m.skill_scope,
            }
            for m in items
        ],
    }


@app.delete("/memory/{memory_id}")
def memory_delete(memory_id: str):
    try:
        memory_store.delete(memory_id)
    except Exception as e:
        log.exception("memory delete failed: id=%s", memory_id)
        return JSONResponse(
            status_code=500,
            content={"error": "memory delete failed", "detail": str(e)},
        )
    log.info("memory deleted via api: id=%s", memory_id)
    return {"ok": True}


@app.post("/memory/search")
def memory_search(req: MemorySearchRequest, skill: str | None = None):
    """Search memories. With ?skill=NAME, applies scope filtering as
    that skill would see it. Without ?skill, returns scope-agnostic
    matches (the same path memory_admin uses).
    """
    if skill:
        if skill not in registry.skills:
            return JSONResponse(
                status_code=400,
                content={"error": f"unknown skill: {skill}"},
            )
        items = memory_store.retrieve_for_skill(
            skill, req.query, max_results=req.max_results,
        )
    else:
        items = memory_store.search_all(req.query, max_results=req.max_results)
    return {
        "memories": [
            {
                "id": m.id,
                "content": m.content,
                "tags": m.tags,
                "importance": m.importance,
                "skill_scope": m.skill_scope,
            }
            for m in items
        ],
    }


@app.get("/notifications/pending")
def notifications_pending():
    """List queued proactive notifications without draining them."""
    items = notification_queue.peek()
    now = time.time()
    return {
        "count": len(items),
        "items": [
            {
                "id": i.id,
                "title": i.title,
                "message": i.message,
                "source_skill": i.source_skill,
                "created_at": i.created_at,
                "age_seconds": int(now - i.created_at),
            }
            for i in items
        ],
    }


@app.post("/notifications/drain")
def notifications_drain():
    """Drain and return all queued items. Empties the queue."""
    items = notification_queue.drain()
    log.info("notifications drained via api: count=%d", len(items))
    return {
        "drained": len(items),
        "items": [
            {
                "id": i.id,
                "title": i.title,
                "message": i.message,
                "source_skill": i.source_skill,
                "created_at": i.created_at,
            }
            for i in items
        ],
    }


@app.post("/notifications/test")
def notifications_test(req: NotificationTestRequest):
    """Manually fire a notification through the router. Test/debug only.

    Behavior matches a real proactive trigger: urgent → Pushover (with
    queue fallback if Pushover fails), quiet → queue.
    """
    urgency = Urgency(req.urgency)
    log.info(
        "notifications test received: urgency=%s title_len=%d",
        req.urgency, len(req.title),
    )
    result = notify_router.send(
        title=req.title,
        message=req.message,
        urgency=urgency,
        source_skill="api_test",
    )
    return result


@app.get("/brief")
def brief(format: str = "short"):
    log.info("brief received: format=%s", format)
    started = time.monotonic()
    if format not in ("short", "long"):
        return JSONResponse(
            status_code=400,
            content={"error": "format must be 'short' or 'long'"},
        )
    try:
        from skills import SkillContext
        ctx = SkillContext()
        result = dispatcher.handle_brief(format, ctx)
        total_ms = int((time.monotonic() - started) * 1000)
        log.info(
            "brief completed: event=brief intent=%s format=%s "
            "latency_router_ms=%d latency_skill_ms=%d total_ms=%d "
            "response_len=%d",
            result.intent, format, result.latency_router_ms,
            result.latency_skill_ms, total_ms, len(result.text),
        )
        return {"brief": result.text, "format": format}
    except Exception as e:
        total_ms = int((time.monotonic() - started) * 1000)
        log.exception("brief failed: format=%s total_ms=%d", format, total_ms)
        return JSONResponse(
            status_code=500,
            content={"error": "brief generation failed", "detail": str(e)},
        )


@app.post("/speak")
def speak(req: SpeakRequest):
    text_len = len(req.text)
    log.info("speak received: text_len=%d", text_len)
    started = time.monotonic()
    try:
        audio_iter = stream_speech(req.text)

        def _instrumented():
            first = True
            try:
                for chunk in audio_iter:
                    if first:
                        ttfb_ms = int((time.monotonic() - started) * 1000)
                        log.info(
                            "speak first-byte: text_len=%d ttfb_ms=%d",
                            text_len, ttfb_ms,
                        )
                        first = False
                    yield chunk
            finally:
                duration_ms = int((time.monotonic() - started) * 1000)
                log.info(
                    "speak completed: text_len=%d duration_ms=%d",
                    text_len, duration_ms,
                )

        return StreamingResponse(_instrumented(), media_type="audio/mpeg")
    except Exception as e:
        duration_ms = int((time.monotonic() - started) * 1000)
        log.exception("speak failed: text_len=%d duration_ms=%d", text_len, duration_ms)
        return JSONResponse(
            status_code=500,
            content={"error": "tts failed", "detail": str(e)},
        )


@app.get("/health")
def health():
    return {
        "ok": True,
        "provider": type(llm).__name__,
        "mcp_servers": [s["name"] for s in MCP_SERVERS],
        "skills": registry.names(),
        "router_model": ROUTER_MODEL,
    }
