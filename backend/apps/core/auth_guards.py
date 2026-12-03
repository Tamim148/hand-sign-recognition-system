"""Fail-closed Django Ninja authentication & RBAC guards."""
from typing import Any

from django.http import HttpRequest
from ninja.errors import HttpError
from ninja.security import SessionAuth

from apps.audit.services import record_audit_event
from apps.core.middleware import set_rls_context


class RoleGuardAuth(SessionAuth):
    """Session + CSRF-verified auth guard enforcing explicit RBAC role membership."""

    def __init__(self, allowed_roles: tuple[str, ...], csrf: bool = True) -> None:
        super().__init__(csrf=csrf)
        self.allowed_roles = allowed_roles

    def authenticate(self, request: HttpRequest, key: str | None) -> Any:
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            return None
        if not user.is_active or getattr(user, "deleted_at", None) is not None:
            return None

        user_role = getattr(user, "role", "learner")
        if user_role not in self.allowed_roles and user_role != "admin":
            record_audit_event(
                request=request,
                actor=user,
                event_type="AUTHZ_DENIED",
                resource_type="endpoint",
                resource_id=request.path,
                metadata={"required_roles": list(self.allowed_roles), "user_role": user_role},
            )
            raise HttpError(403, "Insufficient permissions for this resource.")

        set_rls_context(user)
        return user


def require_roles(*roles: str, csrf: bool = True) -> RoleGuardAuth:
    return RoleGuardAuth(allowed_roles=roles, csrf=csrf)


learner_auth = require_roles("learner", "deaf_reviewer", "curriculum_editor", "admin")
reviewer_auth = require_roles("deaf_reviewer", "admin")
editor_auth = require_roles("curriculum_editor", "admin")
admin_auth = require_roles("admin")
