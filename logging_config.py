"""
Shared logging setup for Casper + auth proxy.

Writes to ./logs/<name>.log with rotation (5 MB x 5 rotations).
LOG_LEVEL env var overrides the default INFO.

Privacy: callers must never log request/response bodies, tokens, or email
contents. Log durations, status codes, tool names, and lengths only.
"""
import logging
import os
from logging.handlers import RotatingFileHandler
from pathlib import Path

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
    handler = RotatingFileHandler(
        LOG_DIR / filename,
        maxBytes=5 * 1024 * 1024,
        backupCount=5,
        encoding="utf-8",
    )
    handler.setFormatter(logging.Formatter(_FORMAT))
    logger.addHandler(handler)
    logger.propagate = False
    return logger
