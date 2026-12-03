"""Local development settings for OpenSign."""
from .base import *  # noqa: F401, F403

DEBUG = True
SECRET_KEY = env(  # noqa: F405
    "DJANGO_SECRET_KEY",
    default="dev-only-opensign-key-not-for-production-use-0123456789abcdef",
)
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
SECURE_SSL_REDIRECT = False
