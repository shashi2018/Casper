"""
Provider-agnostic LLM client. Switch backends with one env var.
The orchestrator only ever sees this interface — never a vendor SDK.
"""
import os
import time
from abc import ABC, abstractmethod
from typing import Optional
from dotenv import load_dotenv

import logging_config

load_dotenv()

log = logging_config.setup("casper.llm", "casper.log")


class LLMClient(ABC):
    @abstractmethod
    def chat(self, messages: list, system: Optional[str] = None, **kwargs) -> str:
        ...


class ClaudeClient(LLMClient):
    def __init__(self, model: str = "claude-sonnet-4-6"):
        from anthropic import Anthropic
        self.client = Anthropic()
        self.model = model

    def chat(self, messages, system=None, **kwargs):
        mcp_servers = kwargs.get("mcp_servers") or None
        # Optional per-server toolset config: {<server_name>: {"default_config": {...},
        # "configs": {<tool_name>: {...}}}}. See Anthropic's MCP connector docs.
        mcp_tool_configs = kwargs.get("mcp_tool_configs") or {}
        max_tokens = kwargs.get("max_tokens", 2048)
        # model_override lets the router use Haiku for one classification call
        # without changing the configured default for the rest of the turn.
        model = kwargs.get("model_override") or self.model
        sys_prompt = system or "You are Casper, a helpful personal assistant."

        params = {
            "model": model,
            "max_tokens": max_tokens,
            "system": sys_prompt,
            "messages": messages,
        }

        if mcp_servers:
            # The 2025-11-20 beta moved tool configuration out of the server
            # dict and into a parallel `tools` array of mcp_toolset entries.
            # Every server MUST have exactly one matching toolset.
            cleaned_servers = []
            toolsets = []
            for s in mcp_servers:
                server = {k: v for k, v in s.items() if k != "tool_configuration"}
                cleaned_servers.append(server)
                toolset = {"type": "mcp_toolset", "mcp_server_name": server["name"]}
                cfg = mcp_tool_configs.get(server["name"])
                if cfg:
                    if "default_config" in cfg:
                        toolset["default_config"] = cfg["default_config"]
                    if "configs" in cfg:
                        toolset["configs"] = cfg["configs"]
                toolsets.append(toolset)

            params["extra_headers"] = {"anthropic-beta": "mcp-client-2025-11-20"}
            params["extra_body"] = {
                "mcp_servers": cleaned_servers,
                "tools": toolsets,
            }

        started = time.monotonic()
        resp = self.client.messages.create(**params)
        duration_ms = int((time.monotonic() - started) * 1000)

        tool_names = [
            getattr(b, "name", "?")
            for b in resp.content
            if getattr(b, "type", None) in ("mcp_tool_use", "tool_use")
        ]
        log.info(
            "claude call: model=%s duration_ms=%d input_tokens=%s output_tokens=%s tools_used=%s stop=%s",
            model, duration_ms,
            getattr(resp.usage, "input_tokens", "?"),
            getattr(resp.usage, "output_tokens", "?"),
            tool_names, resp.stop_reason,
        )

        # When tool use occurred, only the text *after* the last tool block
        # is the model's final answer — earlier text blocks are planning
        # narration ("I'll check your calendar...") that the user shouldn't see.
        last_tool_idx = -1
        for i, b in enumerate(resp.content):
            if getattr(b, "type", None) in ("mcp_tool_use", "tool_use",
                                             "mcp_tool_result", "tool_result"):
                last_tool_idx = i
        relevant = resp.content[last_tool_idx + 1:] if last_tool_idx >= 0 else resp.content
        text_blocks = [b.text for b in relevant if getattr(b, "type", None) == "text"]
        return "\n".join(text_blocks) if text_blocks else ""


class OllamaClient(LLMClient):
    """Local model via Ollama. Same shape as Claude — that's the point."""
    def __init__(self, model: str = "llama3.1:70b",
                 base_url: str = "http://localhost:11434"):
        import requests
        self._requests = requests
        self.model = model
        self.base_url = base_url

    def chat(self, messages, system=None, **kwargs):
        msgs = []
        if system:
            msgs.append({"role": "system", "content": system})
        msgs.extend(messages)
        resp = self._requests.post(
            f"{self.base_url}/api/chat",
            json={"model": self.model, "messages": msgs, "stream": False},
            timeout=120,
        )
        resp.raise_for_status()
        return resp.json()["message"]["content"]


class OpenAIClient(LLMClient):
    def __init__(self, model: str = "gpt-4o"):
        from openai import OpenAI
        self.client = OpenAI()
        self.model = model

    def chat(self, messages, system=None, **kwargs):
        msgs = []
        if system:
            msgs.append({"role": "system", "content": system})
        msgs.extend(messages)
        resp = self.client.chat.completions.create(
            model=self.model,
            messages=msgs,
            max_tokens=kwargs.get("max_tokens", 2048),
        )
        return resp.choices[0].message.content


def get_client() -> LLMClient:
    provider = os.getenv("LLM_PROVIDER", "claude").lower()
    if provider == "claude":
        return ClaudeClient(os.getenv("CLAUDE_MODEL", "claude-sonnet-4-6"))
    if provider == "ollama":
        return OllamaClient(
            os.getenv("OLLAMA_MODEL", "llama3.1:70b"),
            os.getenv("OLLAMA_BASE_URL", "http://localhost:11434"),
        )
    if provider == "openai":
        return OpenAIClient(os.getenv("OPENAI_MODEL", "gpt-4o"))
    raise ValueError(f"Unknown LLM_PROVIDER: {provider}")
