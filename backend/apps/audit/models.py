"""Append-only immutable security and privacy compliance audit log."""
from django.conf import settings
from django.db import models


class SecurityAuditLog(models.Model):
    id = models.BigAutoField(primary_key=True)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_events",
    )
    event_type = models.CharField(max_length=64)
    resource_type = models.CharField(max_length=64)
    resource_id = models.CharField(max_length=128)
    ip_hash = models.CharField(max_length=64, null=True, blank=True)
    user_agent_trunc = models.CharField(max_length=160, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "security_audit_logs"
        indexes = [
            models.Index(fields=["event_type", "-created_at"], name="idx_audit_event_time"),
            models.Index(fields=["actor", "-created_at"], name="idx_audit_actor_time"),
        ]

    def __str__(self) -> str:
        return f"{self.event_type} on {self.resource_type}:{self.resource_id}"
