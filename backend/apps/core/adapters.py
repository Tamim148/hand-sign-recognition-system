"""Clean swappable seams for $0/month external providers (Email, Media Storage, Translation)."""
from typing import Protocol

from django.conf import settings
from django.core.mail import send_mail


class EmailAdapter(Protocol):
    def send(self, *, to_email: str, subject: str, body: str) -> None: ...


class DjangoEmailAdapter:
    """Routes email through Django's configured EMAIL_BACKEND (Console, Brevo, or Resend)."""

    def send(self, *, to_email: str, subject: str, body: str) -> None:
        send_mail(
            subject=subject,
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[to_email],
            fail_silently=False,
        )


class MediaStorageAdapter(Protocol):
    def build_public_url(self, object_key: str) -> str: ...


class StaticCDNStorageAdapter:
    """Provider-agnostic public URL builder supporting R2, Hugging Face CDN, B2, or local dev."""

    def __init__(self, base_url: str | None = None) -> None:
        self.base_url = (base_url or settings.MEDIA_CDN_BASE_URL).rstrip("/")

    def build_public_url(self, object_key: str) -> str:
        clean_key = object_key.lstrip("/")
        return f"{self.base_url}/{clean_key}"


def get_email_adapter() -> EmailAdapter:
    return DjangoEmailAdapter()


def get_media_storage_adapter() -> MediaStorageAdapter:
    return StaticCDNStorageAdapter()
