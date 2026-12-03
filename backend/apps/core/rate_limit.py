"""Zero-cost cache-backed rate limiter using HMAC-hashed client IP addresses."""
import hashlib
import hmac

from django.conf import settings
from django.core.cache import cache
from django.http import HttpRequest
from ninja.errors import HttpError


def hash_client_ip(request: HttpRequest) -> str:
    """Return non-reversible HMAC-SHA256 digest of the client's IP address."""
    forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR", "")
    raw_ip = forwarded_for.split(",")[0].strip() if forwarded_for else request.META.get(
        "REMOTE_ADDR", "unknown"
    )
    salt = settings.AUDIT_IP_HASH_SALT.encode("utf-8")
    return hmac.new(salt, raw_ip.encode("utf-8"), hashlib.sha256).hexdigest()


def enforce_rate_limit(
    request: HttpRequest,
    *,
    scope: str,
    limit: int,
    window_seconds: int,
    identity: str | None = None,
) -> None:
    """Enforce a fixed-window rate limit backed by Django's cache (zero paid Redis required)."""
    key_subject = identity or hash_client_ip(request)
    cache_key = f"rl:{scope}:{key_subject}"
    current = cache.get(cache_key)
    if current is None:
        cache.set(cache_key, 1, timeout=window_seconds)
        return
    if int(current) >= limit:
        raise HttpError(429, "Too many requests. Please slow down and try again shortly.")
    try:
        cache.incr(cache_key)
    except ValueError:
        cache.set(cache_key, int(current) + 1, timeout=window_seconds)
