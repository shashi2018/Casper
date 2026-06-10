"""
Shared logging setup for Casper + auth proxy.

Writes to ./logs/<name>.log with rotation (5 MB x 5 rotations).
LOG_LEVEL env var overrides the default INFO.

Uses ConcurrentRotatingFileHandler (concurrent-log-handler package) instead
of the stdlib RotatingFileHandler. The stdlib handler calls os.rename() during
rotation, which fails on Windows with WinError 32 (sharing violation) when
NSSM holds the file open. ConcurrentRotatingFileHandler coordinates via a
sidecar .lock file, avoiding the rename race entirely.

Privacy: callers must never log request/response bodies, tokens, or email
contents. Log durations, status codes, tool names, and lengths only.
"""
import logging
import os
import sys
from pathlib import Path

try:
    from concurrent_log_handler import ConcurrentRotatingFileHandler as _RotatingHandler
    _HANDLER_NAME = "ConcurrentRotatingFileHandler"
except ImportError:
    from logging.handlers import RotatingFileHandler as _RotatingHandler  # type: ignore[assignment]
    _HANDLER_NAME = "RotatingFileHandler (fallback — install concurrent-log-handler)"
    print(
        "WARNING: concurrent-log-handler not installed; "
        "using stdlib RotatingFileHandler which may fail on Windows under NSSM.",
        file=sys.stderr, flush=True,
    )

LOG_DIR = Path(__file__).parent / "logs"
LOG_DIR.mkdir(exist_ok=True)

_FORMAT = "%(asctime)s | %(levelname)-7s | %(name)s | %(message)s"


def setup(name: str, filename: str) -> logging.Logger:
    """Get or configure a logger writing to logs/<filename>."""
    level = os.getenv("LOG_LEVEL", "INFO").upper()
    logger = logging.getLogger(name)
    logger.setLevel(level)
    if logger.handlers:
        return logger
    handler = _RotatingHandler(
        LOG_DIR / filename,
        maxBytes=5 * 1024 * 1024,
        backupCount=5,
        encoding="utf-8",
    )
    handler.setFormatter(logging.Formatter(_FORMAT))
    logger.addHandler(handler)
    logger.propagate = False
    print(
        f"logging: handler online [{_HANDLER_NAME}] → logs/{filename}",
        file=sys.stderr, flush=True,
    )
    return logger
