"""Security headers, sensitive log redaction, health endpoint & PostgreSQL RLS isolation tests."""
import logging

import pytest
from django.core.management import call_command
from django.db import connection

from apps.accounts.models import User
from apps.core.logging import SensitiveDataRedactionFilter
from apps.curriculum.models import Sign
from apps.learning.models import FSRSCard, FSRSModality

pytestmark = pytest.mark.django_db


def test_health_endpoint_and_security_headers(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    assert "X-Request-ID" in res
    assert res["Permissions-Policy"] == (
        "camera=(self), microphone=(), geolocation=(), payment=(), usb=()"
    )


def test_sensitive_log_redaction_strips_passwords_and_tokens():
    redactor = SensitiveDataRedactionFilter()
    record = logging.LogRecord(
        name="opensign.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="login failed password=SuperSecret123 token=abc987xyz",
        args=(),
        exc_info=None,
    )
    assert redactor.filter(record) is True
    assert "SuperSecret123" not in record.msg
    assert "abc987xyz" not in record.msg
    assert "password=[REDACTED]" in record.msg


@pytest.mark.skipif(
    connection.vendor != "postgresql",
    reason="PostgreSQL FORCE RLS tests execute when DATABASE_URL targets PostgreSQL 16 (Neon / CI).",
)
def test_postgres_rls_cross_learner_isolation_and_role_protection():
    call_command("seed_opensign", "--env=ci")
    learner_a = User.objects.get(email="learner_a@test.opensign.local")
    learner_b = User.objects.get(email="learner_b@test.opensign.local")
    sign = Sign.objects.get(sign_id="asl_alpha_a")

    FSRSCard.objects.create(
        user=learner_b, sign=sign, modality=FSRSModality.EXPRESSIVE_WEBCAM
    )

    with connection.cursor() as cursor:
        cursor.execute("SELECT set_config('app.current_user_id', %s, true);", [str(learner_a.id)])
        cursor.execute("SELECT set_config('app.current_user_role', 'learner', true);")
        cursor.execute("SELECT COUNT(*) FROM fsrs_cards WHERE user_id = %s;", [str(learner_b.id)])
        assert cursor.fetchone()[0] == 0
