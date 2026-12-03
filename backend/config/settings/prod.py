"""Hardened production settings for OpenSign ($0 Koyeb/Render + Neon PostgreSQL)."""
from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F401, F403

DEBUG = False

if not SECRET_KEY or len(SECRET_KEY) < 50 or SECRET_KEY.startswith("django-insecure-"):  # noqa: F405
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY must be set to a strong >=50 character secret in production."
    )

if not env("DATABASE_URL", default=""):  # noqa: F405
    raise ImproperlyConfigured("DATABASE_URL (Neon/Supabase PostgreSQL) is required in production.")

# Enforce TLS on PostgreSQL connections
DATABASES["default"].setdefault("OPTIONS", {})["sslmode"] = "require"  # noqa: F405

# HTTPS & Security Hardening (passes `manage.py check --deploy --fail-level WARNING`)
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = False  # Frontend SPA reads X-CSRFToken cookie to send header

# Transactional Email ($0 Free Tier via Brevo or Resend)
if EMAIL_PROVIDER == "brevo":  # noqa: F405
    EMAIL_BACKEND = "anymail.backends.brevo.EmailBackend"
    ANYMAIL = {"BREVO_API_KEY": env("BREVO_API_KEY")}  # noqa: F405
elif EMAIL_PROVIDER == "resend":  # noqa: F405
    EMAIL_BACKEND = "anymail.backends.resend.EmailBackend"
    ANYMAIL = {"RESEND_API_KEY": env("RESEND_API_KEY")}  # noqa: F405
else:
    EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
