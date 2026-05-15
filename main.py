"""
Casper — personal assistant API.
Run: uvicorn main:app --host 0.0.0.0 --port 8000 --reload
"""
import os
import time
import traceback

from fastapi import FastAPI
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

import logging_config
from conversation import ConversationStore
from dispatcher import ConversationExpired, Dispatcher
from llm_client import get_client
from memory import Memory
from router import ROUTER_MODEL, Router
from skills import SkillRegistry
from skills.base import END_CONVERSATION_TOKEN
from skills.brief import BriefSkill
from skills.calendar import CalendarSkill
from skills.conversation import ConversationSkill
from skills.email import EmailSkill
from skills.general import GeneralSkill
from tts import stream_speech

log = logging_config.setup("casper", "casper.log")

app = FastAPI(title="Casper")
llm = get_client()
memory = Memory()
conversations = ConversationStore()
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
    return reg


registry = _build_registry()
router = Router(registry, llm)
dispatcher = Dispatcher(registry, router, memory, conversations)
log.info(
    "skills registered: %s; router_model=%s",
    registry.names(), ROUTER_MODEL,
)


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
