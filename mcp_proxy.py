"""
Bearer-auth reverse proxy for workspace_mcp + Casper.

cloudflared → :8001 (this) → :8002 (workspace_mcp, default)
                          → :8000 (casper, only for /ask, /speak, /health,
                                   /conversation/*)

Validates Authorization: Bearer <MCP_PROXY_TOKEN> on the gate, strips it
(hop-by-hop filter), and injects Authorization: Bearer <WORKSPACE_MCP_TOKEN>
on requests routed to workspace_mcp on :8002. Casper-bound paths
(CASPER_PATHS) receive no injected auth -- the proxy is their gate.
SSE-safe (no buffering).

Routing:
- /oauth2callback → workspace_mcp, no auth (Google OAuth redirect)
- /ask, /speak, /health, /conversation/* → Casper origin (requires bearer)
- everything else → workspace_mcp (requires bearer)

/brief is intentionally NOT routed here — it stays LAN-only this week so the
brief observation period is unaffected by remote traffic.

Run: uvicorn mcp_proxy:app --host 127.0.0.1 --port 8001
"""
import os
import time
import traceback

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse

import logging_config

load_dotenv()

log = logging_config.setup("casper.proxy", "mcp_proxy.log")

UPSTREAM = os.getenv("MCP_PROXY_UPSTREAM", "http://localhost:8002").rstrip("/")
CASPER_UPSTREAM = os.getenv("CASPER_UPSTREAM", "http://localhost:8000").rstrip("/")
TOKEN = os.environ["MCP_PROXY_TOKEN"]
EXPECTED = f"Bearer {TOKEN}"
WORKSPACE_TOKEN = os.environ["WORKSPACE_MCP_TOKEN"]
WORKSPACE_BEARER = f"Bearer {WORKSPACE_TOKEN}"
HOP_BY_HOP = {"host", "authorization", "content-length", "connection",
              "transfer-encoding", "upgrade"}

# Top-level paths routed to Casper instead of workspace_mcp. /brief is
# deliberately NOT in this set — see module docstring.
CASPER_PATHS = {"ask", "speak", "health", "conversation", "converse",
                "memory", "notifications"}

app = FastAPI(title="Casper MCP Auth Proxy")
log.info("startup: upstream=%s casper=%s", UPSTREAM, CASPER_UPSTREAM)


def _client_ip(req: Request) -> str:
    fwd = req.headers.get("x-forwarded-for") or req.headers.get("cf-connecting-ip")
    if fwd:
        return fwd.split(",")[0].strip()
    return req.client.host if req.client else "?"


@app.get("/healthz")
def healthz():
    return {"ok": True, "upstream": UPSTREAM}


PUBLIC_PATHS = {"oauth2callback"}


@app.api_route("/{path:path}",
               methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
async def proxy(path: str, request: Request):
    src_ip = _client_ip(request)
    started = time.monotonic()

    if path not in PUBLIC_PATHS:
        if request.headers.get("authorization") != EXPECTED:
            log.warning("auth failed: ip=%s path=/%s method=%s",
                        src_ip, path, request.method)
            raise HTTPException(status_code=401, detail="invalid bearer token")

    fwd_headers = {k: v for k, v in request.headers.items()
                   if k.lower() not in HOP_BY_HOP}
    body = await request.body()
    top = path.split("/", 1)[0]
    upstream = CASPER_UPSTREAM if top in CASPER_PATHS else UPSTREAM
    url = f"{upstream}/{path}"

    # Outbound to workspace_mcp: inject the workspace bearer.
    # Casper's own endpoints don't validate bearer -- the proxy is their gate.
    if upstream == UPSTREAM:
        fwd_headers["Authorization"] = WORKSPACE_BEARER

    try:
        client = httpx.AsyncClient(timeout=None)
        upstream_req = client.build_request(
            method=request.method,
            url=url,
            params=request.query_params,
            headers=fwd_headers,
            content=body,
        )
        upstream_resp = await client.send(upstream_req, stream=True)
    except Exception:
        duration_ms = int((time.monotonic() - started) * 1000)
        log.error("upstream connect failed: ip=%s path=/%s duration_ms=%d\n%s",
                  src_ip, path, duration_ms, traceback.format_exc())
        raise

    log.info("proxy: ip=%s method=%s path=/%s upstream_status=%d",
             src_ip, request.method, path, upstream_resp.status_code)

    async def body_iter():
        try:
            async for chunk in upstream_resp.aiter_raw():
                yield chunk
        finally:
            await upstream_resp.aclose()
            await client.aclose()

    resp_headers = {k: v for k, v in upstream_resp.headers.items()
                    if k.lower() not in HOP_BY_HOP}
    return StreamingResponse(
        body_iter(),
        status_code=upstream_resp.status_code,
        headers=resp_headers,
        media_type=upstream_resp.headers.get("content-type"),
    )
