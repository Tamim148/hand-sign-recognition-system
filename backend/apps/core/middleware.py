"""Security headers and PostgreSQL Row-Level Security (RLS) session context middleware."""
import uuid
from collections.abc import Callable

from django.db import connection
from django.http import HttpRequest, HttpResponse


def set_rls_context(user) -> None:
    """Bind transaction-local PostgreSQL RLS variables (safe with Neon PgBouncer pooling)."""
    if connection.vendor != "postgresql":
        return

    is_auth = getattr(user, "is_authenticated", False)
    user_id = str(user.id) if is_auth else ""
    role = getattr(user, "role", "learner") if is_auth else "guest"

    with connection.cursor() as cursor:
        cursor.execute("SELECT set_config('app.current_user_id', %s, true);", [user_id])
        cursor.execute("SELECT set_config('app.current_user_role', %s, true);", [role])


class PostgresRLSContextMiddleware:
    """Applies PostgreSQL RLS context on every HTTP request when backed by PostgreSQL."""

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        set_rls_context(getattr(request, "user", None))
        return self.get_response(request)


class SecurityHeadersMiddleware:
    """Enforces Permissions-Policy, X-Request-ID, and strict API security headers."""

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.request_id = request_id  # type: ignore[attr-defined]
        response = self.get_response(request)
        response["X-Request-ID"] = request_id
        # Explicitly deny microphone, geolocation, payment, USB; allow camera strictly on self
        response.setdefault(
            "Permissions-Policy",
            "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
        )
        return response
