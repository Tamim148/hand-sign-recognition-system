"""High-seam pytest suite for OpenSign authentication, anti-enumeration, RBAC & GDPR rights."""
import json
import re

import pytest
from django.core import mail

from apps.accounts.models import User, UserRole
from apps.audit.models import SecurityAuditLog

pytestmark = pytest.mark.django_db


def _extract_token_from_email(body: str) -> str:
    match = re.search(r"token=([A-Za-z0-9_-]+)", body)
    assert match, f"No token found in email body: {body}"
    return match.group(1)


def test_full_signup_verify_login_and_argon2_hashing(client):
    # 1. Register with strong NIST >=10 char password
    res = client.post(
        "/api/v1/auth/register",
        data=json.dumps(
            {
                "username": "tanvir_bd",
                "email": "Tanvir@Example.com",
                "password": "OpenSignStrongPassword2026",
            }
        ),
        content_type="application/json",
    )
    assert res.status_code == 200
    assert len(mail.outbox) == 1

    user = User.objects.get(email="tanvir@example.com")
    assert user.is_email_verified is False
    assert user.password.startswith("argon2$")  # OWASP Argon2id primary hasher

    # 2. Unverified login rejected with generic anti-enumeration 401
    res_unverified = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "tanvir@example.com", "password": "OpenSignStrongPassword2026"}),
        content_type="application/json",
    )
    assert res_unverified.status_code == 401
    assert res_unverified.json()["detail"] == "Invalid email or password."

    # 3. Verify email using single-use token
    token = _extract_token_from_email(mail.outbox[0].body)
    res_verify = client.post(
        "/api/v1/auth/verify-email",
        data=json.dumps({"token": token}),
        content_type="application/json",
    )
    assert res_verify.status_code == 200

    # Reusing the same token must fail (single-use)
    res_reuse = client.post(
        "/api/v1/auth/verify-email",
        data=json.dumps({"token": token}),
        content_type="application/json",
    )
    assert res_reuse.status_code == 400

    # 4. Login succeeds & profile returns default privacy-first flags
    res_login = client.post(
        "/api/v1/auth/login",
        data=json.dumps({"email": "TANVIR@example.com", "password": "OpenSignStrongPassword2026"}),
        content_type="application/json",
    )
    assert res_login.status_code == 200
    body = res_login.json()
    assert body["username"] == "tanvir_bd"
    assert body["role"] == UserRole.LEARNER
    assert body["leaderboard_opt_in"] is False


def test_duplicate_username_409_and_email_anti_enumeration(client):
    User.objects.create_user(
        username="existing_user",
        email="taken@example.com",
        password="OpenSignStrongPassword2026",
        is_email_verified=True,
    )

    # Duplicate username handled cleanly (fixes GRS v1.0 IntegrityError crash)
    res_dup_user = client.post(
        "/api/v1/auth/register",
        data=json.dumps(
            {
                "username": "EXISTING_USER",
                "email": "new@example.com",
                "password": "OpenSignStrongPassword2026",
            }
        ),
        content_type="application/json",
    )
    assert res_dup_user.status_code == 409

    # Existing email returns identical generic 200 without sending duplicate email
    res_dup_email = client.post(
        "/api/v1/auth/register",
        data=json.dumps(
            {
                "username": "brand_new_user",
                "email": "taken@example.com",
                "password": "OpenSignStrongPassword2026",
            }
        ),
        content_type="application/json",
    )
    assert res_dup_email.status_code == 200
    assert len(mail.outbox) == 0


def test_patch_me_blocks_role_and_xp_mass_assignment(client):
    user = User.objects.create_user(
        username="learner_mass",
        email="mass@example.com",
        password="OpenSignStrongPassword2026",
        is_email_verified=True,
    )
    client.force_login(user)

    # Attempt to escalate role or forge XP -> rejected by Pydantic extra='forbid' (422)
    res_bad = client.patch(
        "/api/v1/me",
        data=json.dumps({"role": "admin", "total_xp": 999999}),
        content_type="application/json",
    )
    assert res_bad.status_code == 422

    # Valid accessibility preference update succeeds
    res_ok = client.patch(
        "/api/v1/me",
        data=json.dumps({"left_handed_mode": True, "ui_locale": "bn", "picture_first_mode": True}),
        content_type="application/json",
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["left_handed_mode"] is True
    assert res_ok.json()["ui_locale"] == "bn"
    user.refresh_from_db()
    assert user.role == UserRole.LEARNER


def test_password_reset_enforces_strength_and_revokes_active_sessions(client):
    user = User.objects.create_user(
        username="reset_user",
        email="reset@example.com",
        password="OldStrongPassword2026",
        is_email_verified=True,
    )
    client.force_login(user)
    assert client.get("/api/v1/me").status_code == 200

    res_req = client.post(
        "/api/v1/auth/password-reset",
        data=json.dumps({"email": "reset@example.com"}),
        content_type="application/json",
    )
    assert res_req.status_code == 200
    token = _extract_token_from_email(mail.outbox[-1].body)

    # Weak numeric password rejected on reset (fixes GRS v1.0 bypass!)
    res_weak = client.post(
        "/api/v1/auth/password-reset/confirm",
        data=json.dumps({"token": token, "new_password": "1234567890"}),
        content_type="application/json",
    )
    assert res_weak.status_code == 422

    # Strong password succeeds and invalidates existing session
    res_ok = client.post(
        "/api/v1/auth/password-reset/confirm",
        data=json.dumps({"token": token, "new_password": "NewUltraStrongPass2026!"}),
        content_type="application/json",
    )
    assert res_ok.status_code == 200
    assert client.get("/api/v1/me").status_code == 401


def test_gdpr_export_and_erasure(client):
    user = User.objects.create_user(
        username="gdpr_user",
        email="gdpr@example.com",
        password="OpenSignStrongPassword2026",
        is_email_verified=True,
    )
    client.force_login(user)

    res_export = client.get("/api/v1/me/export")
    assert res_export.status_code == 200
    assert res_export.json()["profile"]["email"] == "gdpr@example.com"

    res_del = client.delete(
        "/api/v1/me",
        data=json.dumps({"password": "OpenSignStrongPassword2026"}),
        content_type="application/json",
    )
    assert res_del.status_code == 200
    assert not User.objects.filter(email="gdpr@example.com").exists()
    assert SecurityAuditLog.objects.filter(event_type="ACCOUNT_ERASED").exists()
