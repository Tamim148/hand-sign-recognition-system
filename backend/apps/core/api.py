"""Liveness & database connectivity health endpoint."""
from django.db import connection
from ninja import Router, Schema

health_router = Router(tags=["Health"])


class HealthOut(Schema):
    status: str
    database: str
    engine: str
    version: str


@health_router.get("/health", response=HealthOut, auth=None)
def health_check(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1;")
        cursor.fetchone()
    return {
        "status": "ok",
        "database": "connected",
        "engine": connection.vendor,
        "version": "2.0.0",
    }
