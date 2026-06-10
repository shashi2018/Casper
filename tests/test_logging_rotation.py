"""Test that ConcurrentRotatingFileHandler survives log rotation.

The stdlib RotatingFileHandler fails on Windows under NSSM with
WinError 32 (sharing violation) when the log file is held open by
another process. ConcurrentRotatingFileHandler uses a sidecar .lock
file, avoiding the rename-while-open race.

This test fills a tiny handler past its maxBytes threshold multiple
times to trigger several rollovers, asserting no exception is raised
and the log file remains writable afterward.
"""
import logging

import pytest


def test_concurrent_rotating_handler_survives_rotation(tmp_path):
    pytest.importorskip("concurrent_log_handler", reason="concurrent-log-handler not installed")
    from concurrent_log_handler import ConcurrentRotatingFileHandler

    log_path = tmp_path / "rotation_test.log"
    handler = ConcurrentRotatingFileHandler(
        str(log_path),
        maxBytes=200,   # tiny: triggers rotation after a few lines
        backupCount=3,
        encoding="utf-8",
    )
    logger = logging.getLogger("test_concurrent_rotation")
    logger.setLevel(logging.DEBUG)
    logger.addHandler(handler)
    logger.propagate = False

    try:
        # Write 30 lines — should trigger multiple rollovers without raising
        for i in range(30):
            logger.info("rotation stress line %03d: %s", i, "x" * 30)
    finally:
        handler.close()
        logger.removeHandler(handler)

    # Primary log file must still exist; backup files should have been created
    assert log_path.exists(), "log file missing after rotation"
    backup = tmp_path / "rotation_test.log.1"
    assert backup.exists(), "no backup file created — rotation may not have run"


def test_logging_config_uses_concurrent_handler(tmp_path, monkeypatch):
    """logging_config.setup() must produce a ConcurrentRotatingFileHandler,
    not the stdlib RotatingFileHandler."""
    pytest.importorskip("concurrent_log_handler", reason="concurrent-log-handler not installed")
    from concurrent_log_handler import ConcurrentRotatingFileHandler

    import logging_config as lc
    monkeypatch.setattr(lc, "LOG_DIR", tmp_path)

    # Use a unique logger name to avoid polluting other tests
    logger = lc.setup("test_config_handler", "test_config.log")
    try:
        assert any(
            isinstance(h, ConcurrentRotatingFileHandler)
            for h in logger.handlers
        ), "logging_config.setup() did not attach a ConcurrentRotatingFileHandler"
        logger.info("liveness check")
        assert (tmp_path / "test_config.log").exists()
    finally:
        for h in list(logger.handlers):
            h.close()
            logger.removeHandler(h)
