"""Helper for recording append-only security and privacy audit events."""
from typing import Any

from django.http import HttpRequest

from apps.audit.models import SecurityAuditLog
from apps.core.rate_limit import hash_client_ip


def record_audit_event(
    *,
    event_type: str,
    resource_type: str,
    resource_id: str,
    actor: Any = None,
    request: HttpRequest | None = None,
    metadata: dict[str, Any] | None = None,
) -> SecurityAuditLog:
    ip_hash = hash_client_ip(request) if request is not None else None
    ua = (request.META.get("HTTP_USER_AGENT", "")[:160]) if request is not None else ""
    actor_obj = actor if (actor is not None and getattr(actor, "is_authenticated", False)) else None
    return SecurityAuditLog.objects.create(
        actor=actor_obj,
        event_type=event_type,
        resource_type=resource_type,
        resource_id=str(resource_id),
        ip_hash=ip_hash,
        user_agent_trunc=ua,
        metadata=metadata or {},
    )
