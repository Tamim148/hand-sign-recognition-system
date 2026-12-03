"""Root URL configuration for OpenSign API (Django 5.2 LTS + Django Ninja)."""
from django.contrib import admin
from django.urls import include, path
from ninja import NinjaAPI

from apps.accounts.api import auth_router, me_router
from apps.core.api import health_router
from apps.curriculum.api import curriculum_router
from apps.learning.api import learning_router

api = NinjaAPI(
    title="OpenSign API",
    version="2.0.0",
    description=(
        "Stateless Python/Django 5.2 API for OpenSign (BdSL + ASL Open Sign Language Academy). "
        "All live webcam tracking and sign classification runs 100% locally in the user's browser."
    ),
)

api.add_router("/", health_router)
api.add_router("/auth", auth_router)
api.add_router("/me", me_router)
api.add_router("/", curriculum_router)
api.add_router("/", learning_router)

urlpatterns = [
    path("admin/", admin.site.urls),
    path("accounts/", include("allauth.urls")),
    path("api/v1/", api.urls),
]
