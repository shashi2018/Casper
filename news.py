"""
RSS aggregator for the daily brief.

Reads NEWS_FEEDS_<BUCKET> from env (comma-separated URLs). Pulls items from
the last 24 hours, dedupes by title, biases toward bucket diversity, caps
the result list. Per-feed errors are swallowed so one broken feed cannot
break the brief. In-memory 15-minute cache keeps publishers happy.
"""
import os
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

import feedparser
from dotenv import load_dotenv

import logging_config

load_dotenv()
log = logging_config.setup("casper.news", "casper.log")


_BUCKETS = ("TECH", "BUSINESS", "WORLD", "AI", "SPACE", "INNOVATION")
_CACHE_TTL_SECONDS = 15 * 60
_FEED_TIMEOUT_SECONDS = 6
_RECENCY_HOURS = 24

# Cache: feed_url -> (fetched_at_epoch, list[item])
_cache: dict = {}


def _bucket_feeds() -> dict:
    feeds = {}
    for bucket in _BUCKETS:
        raw = os.getenv(f"NEWS_FEEDS_{bucket}", "").strip()
        if not raw:
            continue
        urls = [u.strip() for u in raw.split(",") if u.strip()]
        if urls:
            feeds[bucket.lower()] = urls
    return feeds


_TAG_RE = re.compile(r"<[^>]+>")


def _summary_from_entry(entry) -> str:
    raw = getattr(entry, "summary", "") or getattr(entry, "description", "") or ""
    text = _TAG_RE.sub(" ", raw)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > 240:
        text = text[:237].rsplit(" ", 1)[0] + "..."
    return text


def _published_at(entry) -> Optional[datetime]:
    for attr in ("published_parsed", "updated_parsed", "created_parsed"):
        t = getattr(entry, attr, None)
        if t:
            try:
                return datetime(*t[:6], tzinfo=timezone.utc)
            except Exception:
                continue
    return None


def _source_from_feed(parsed, fallback_url: str) -> str:
    feed_obj = getattr(parsed, "feed", None)
    if feed_obj:
        title = getattr(feed_obj, "title", None)
        if title:
            return title.strip()
    # Fall back to host name.
    try:
        from urllib.parse import urlparse
        host = urlparse(fallback_url).hostname or ""
        return host.replace("www.", "")
    except Exception:
        return fallback_url


def _fetch_feed(url: str, bucket: str) -> list:
    now = time.time()
    cached = _cache.get(url)
    if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    try:
        # feedparser supports request_headers + a custom agent; bare parse is
        # the simplest path and feedparser handles its own HTTP timeout via
        # socket default. We set a bounded timeout below.
        import socket
        old_timeout = socket.getdefaulttimeout()
        socket.setdefaulttimeout(_FEED_TIMEOUT_SECONDS)
        try:
            parsed = feedparser.parse(url, agent="casper-brief/1.0")
        finally:
            socket.setdefaulttimeout(old_timeout)

        if getattr(parsed, "bozo", 0) and not getattr(parsed, "entries", None):
            log.warning("feed parse failed (no entries): %s err=%s",
                        url, getattr(parsed, "bozo_exception", "unknown"))
            _cache[url] = (now, [])
            return []

        source = _source_from_feed(parsed, url)
        items = []
        for entry in parsed.entries[:25]:
            title = (getattr(entry, "title", "") or "").strip()
            if not title:
                continue
            items.append({
                "title": title,
                "source": source,
                "summary": _summary_from_entry(entry),
                "published_at": _published_at(entry),
                "bucket": bucket,
            })
        _cache[url] = (now, items)
        return items
    except Exception as e:
        log.warning("feed fetch failed: %s err=%s", url, e)
        _cache[url] = (now, [])
        return []


def _serializable(item: dict) -> dict:
    pub = item.get("published_at")
    return {
        "title": item["title"],
        "source": item["source"],
        "summary": item["summary"],
        "published_at": pub.isoformat() if isinstance(pub, datetime) else None,
        "bucket": item["bucket"],
    }


def get_top_headlines(max_total: int = 8) -> list:
    """
    Return up to max_total recent headlines, biased toward bucket diversity.
    Items are dicts with title/source/summary/published_at/bucket.
    Each call honors the per-feed 15-minute cache.
    """
    feeds = _bucket_feeds()
    if not feeds:
        return []

    cutoff = datetime.now(timezone.utc) - timedelta(hours=_RECENCY_HOURS)
    by_bucket: dict = {bucket: [] for bucket in feeds}

    for bucket, urls in feeds.items():
        for url in urls:
            for item in _fetch_feed(url, bucket):
                pub = item.get("published_at")
                if pub is None or pub < cutoff:
                    continue
                by_bucket[bucket].append(item)

    # Dedupe by lowercased title (across buckets), keep newest.
    seen = {}
    for bucket, items in by_bucket.items():
        kept = []
        for item in items:
            key = item["title"].lower().strip()
            existing = seen.get(key)
            if existing is None:
                seen[key] = (bucket, item)
                kept.append(item)
            else:
                ex_bucket, ex_item = existing
                if (item["published_at"] or datetime.min.replace(tzinfo=timezone.utc)) > (
                    ex_item["published_at"] or datetime.min.replace(tzinfo=timezone.utc)
                ):
                    seen[key] = (bucket, item)
        # We rebuild by_bucket below from `seen` so that dedupe is global.
        by_bucket[bucket] = []

    for bucket, item in seen.values():
        by_bucket.setdefault(bucket, []).append(item)

    # Sort each bucket newest-first.
    for bucket in by_bucket:
        by_bucket[bucket].sort(
            key=lambda x: x["published_at"] or datetime.min.replace(tzinfo=timezone.utc),
            reverse=True,
        )

    # Round-robin across buckets for diversity.
    bucket_order = sorted(
        [b for b in by_bucket if by_bucket[b]],
        key=lambda b: -(by_bucket[b][0]["published_at"]
                        or datetime.min.replace(tzinfo=timezone.utc)).timestamp(),
    )
    result = []
    indices = {b: 0 for b in bucket_order}
    while len(result) < max_total and bucket_order:
        progress = False
        for bucket in list(bucket_order):
            i = indices[bucket]
            if i >= len(by_bucket[bucket]):
                bucket_order.remove(bucket)
                continue
            result.append(by_bucket[bucket][i])
            indices[bucket] = i + 1
            progress = True
            if len(result) >= max_total:
                break
        if not progress:
            break

    log.info("news: returning %d headlines from %d buckets", len(result), len(feeds))
    return [_serializable(item) for item in result]
