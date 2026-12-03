"""Authentication, session lifecycle, profile preferences, and GDPR rights API (/api/v1/auth & /me)."""
import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import login as django_login
from django.contrib.auth import logout as django_logout
from django.contrib.auth.password_validation import validate_password
from django.contrib.sessions.models import Session
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.middleware.csrf import get_token
from django.utils import timezone
from ninja import Router
from ninja.errors import HttpError

from apps.accounts.models import EmailVerificationToken, User
from apps.accounts.schemas import (
    DeleteAccountIn,
    LoginIn,
    MessageOut,
    PasswordResetConfirmIn,
    PasswordResetRequestIn,
    ProfileOut,
    ProfilePatchIn,
    RegisterIn,
    VerifyEmailIn,
)
from apps.audit.services import record_audit_event
from apps.core.adapters import get_email_adapter
from apps.core.auth_guards import learner_auth
from apps.core.rate_limit import enforce_rate_limit, hash_client_ip
from apps.curriculum.models import LanguagePack

auth_router = Router(tags=["Authentication"])
me_router = Router(tags=["Profile & Privacy"])


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _serialize_profile(user: User) -> dict:
    pack_code = user.preferred_language_pack.code if user.preferred_language_pack_id else None
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "role": user.role,
        "is_email_verified": user.is_email_verified,
        "preferred_language_pack_code": pack_code,
        "ui_locale": user.ui_locale,
        "left_handed_mode": user.left_handed_mode,
        "picture_first_mode": user.picture_first_mode,
        "high_contrast_mode": user.high_contrast_mode,
        "reduced_motion_pref": user.reduced_motion_pref,
        "daily_goal_minutes": user.daily_goal_minutes,
        "current_streak_days": user.current_streak_days,
        "longest_streak_days": user.longest_streak_days,
        "total_xp": user.total_xp,
        "leaderboard_opt_in": user.leaderboard_opt_in,
        "date_joined": user.date_joined,
    }


def _invalidate_all_user_sessions(user: User) -> None:
    """Revoke every active DB session belonging to `user` (called on password reset & erasure)."""
    target_uid = str(user.pk)
    for session in Session.objects.filter(expire_date__gte=timezone.now()).iterator():
        if session.get_decoded().get("_auth_user_id") == target_uid:
            session.delete()


def _create_single_use_token(user: User, purpose: str, ttl_hours: int) -> str:
    raw_token = secrets.token_urlsafe(32)
    EmailVerificationToken.objects.create(
        user=user,
        purpose=purpose,
        token_hash=_hash_token(raw_token),
        expires_at=timezone.now() + timedelta(hours=ttl_hours),
    )
    return raw_token


@auth_router.get("/csrf", response=MessageOut, auth=None)
def ensure_csrf_cookie(request):
    get_token(request)
    return {"detail": "CSRF cookie set."}


@auth_router.post("/register", response=MessageOut, auth=None)
def register(request, payload: RegisterIn):
    enforce_rate_limit(request, scope="auth_register", limit=10, window_seconds=3600)

    normalized_email = payload.email.strip().lower()
    normalized_username = payload.username.strip()

    # Handle duplicate username gracefully (fixes GRS v1.0 unhandled IntegrityError)
    if User.objects.filter(username__iexact=normalized_username).exists():
        raise HttpError(409, "That username is already taken.")

    # Anti-enumeration: if email exists, return the exact same 200 response without leaking existence
    if User.objects.filter(email__iexact=normalized_email).exists():
        return {
            "detail": (
                "If this email can be registered, a verification link has been sent. "
                "Please check your inbox."
            )
        }

    # Validate password strength (NIST >=10 chars, non-common, non-numeric)
    temp_user = User(username=normalized_username, email=normalized_email)
    try:
        validate_password(payload.password, user=temp_user)
    except DjangoValidationError as exc:
        raise HttpError(422, " ".join(exc.messages)) from exc

    with transaction.atomic():
        user = User.objects.create_user(
            username=normalized_username,
            email=normalized_email,
            password=payload.password,
            is_email_verified=False,
        )
        raw_token = _create_single_use_token(
            user, EmailVerificationToken.Purpose.EMAIL_VERIFY, ttl_hours=24
        )
        record_audit_event(
            request=request,
            actor=user,
            event_type="AUTH_REGISTER",
            resource_type="user",
            resource_id=str(user.id),
        )

    verify_url = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/auth/verify?token={raw_token}"
    get_email_adapter().send(
        to_email=user.email,
        subject="Verify your OpenSign account",
        body=(
            f"Welcome to OpenSign, {user.username}!\n\n"
            f"Verify your email within 24 hours:\n{verify_url}\n\n"
            "If you did not create this account, you can safely ignore this email."
        ),
    )
    return {
        "detail": (
            "If this email can be registered, a verification link has been sent. "
            "Please check your inbox."
        )
    }


@auth_router.post("/verify-email", response=MessageOut, auth=None)
def verify_email(request, payload: VerifyEmailIn):
    enforce_rate_limit(request, scope="auth_verify", limit=15, window_seconds=300)
    token_obj = (
        EmailVerificationToken.objects.select_related("user")
        .filter(
            token_hash=_hash_token(payload.token),
            purpose=EmailVerificationToken.Purpose.EMAIL_VERIFY,
            used_at__isnull=True,
            expires_at__gt=timezone.now(),
        )
        .first()
    )
    if not token_obj:
        raise HttpError(400, "Verification link is invalid or has expired.")

    with transaction.atomic():
        user = token_obj.user
        user.is_email_verified = True
        user.save(update_fields=["is_email_verified", "updated_at"])
        token_obj.used_at = timezone.now()
        token_obj.save(update_fields=["used_at"])
        record_audit_event(
            request=request,
            actor=user,
            event_type="AUTH_EMAIL_VERIFIED",
            resource_type="user",
            resource_id=str(user.id),
        )
    return {"detail": "Email verified successfully. You can now sign in."}


@auth_router.post("/login", response=ProfileOut, auth=None)
def login_view(request, payload: LoginIn):
    normalized_email = payload.email.strip().lower()
    enforce_rate_limit(
        request,
        scope="auth_login",
        limit=5,
        window_seconds=60,
        identity=f"{hash_client_ip(request)}:{normalized_email}",
    )

    user = (
        User.objects.select_related("preferred_language_pack")
        .filter(email__iexact=normalized_email, is_active=True, deleted_at__isnull=True)
        .first()
    )

    # Uniform anti-enumeration error (never reveals whether email exists or is unverified)
    if not user or not user.check_password(payload.password) or not user.is_email_verified:
        record_audit_event(
            request=request,
            event_type="AUTH_LOGIN_FAIL",
            resource_type="auth",
            resource_id="login",
        )
        raise HttpError(401, "Invalid email or password.")

    django_login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    record_audit_event(
        request=request,
        actor=user,
        event_type="AUTH_LOGIN",
        resource_type="user",
        resource_id=str(user.id),
    )
    return _serialize_profile(user)


@auth_router.post("/logout", response=MessageOut, auth=learner_auth)
def logout_view(request):
    user = request.auth
    record_audit_event(
        request=request,
        actor=user,
        event_type="AUTH_LOGOUT",
        resource_type="user",
        resource_id=str(user.id),
    )
    django_logout(request)
    return {"detail": "Logged out successfully."}


@auth_router.post("/password-reset", response=MessageOut, auth=None)
def password_reset_request(request, payload: PasswordResetRequestIn):
    normalized_email = payload.email.strip().lower()
    enforce_rate_limit(
        request,
        scope="auth_pw_reset",
        limit=3,
        window_seconds=3600,
        identity=f"{hash_client_ip(request)}:{normalized_email}",
    )

    user = User.objects.filter(
        email__iexact=normalized_email, is_active=True, deleted_at__isnull=True
    ).first()
    if user:
        raw_token = _create_single_use_token(
            user, EmailVerificationToken.Purpose.PASSWORD_RESET, ttl_hours=1
        )
        reset_url = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/auth/reset?token={raw_token}"
        get_email_adapter().send(
            to_email=user.email,
            subject="Reset your OpenSign password",
            body=(
                f"Hi {user.username},\n\n"
                f"Reset your password within 1 hour:\n{reset_url}\n\n"
                "If you did not request this reset, you can safely ignore this email."
            ),
        )
        record_audit_event(
            request=request,
            actor=user,
            event_type="AUTH_PASSWORD_RESET_REQUESTED",
            resource_type="user",
            resource_id=str(user.id),
        )

    return {
        "detail": (
            "If an account matches that email address, password reset instructions have been sent."
        )
    }


@auth_router.post("/password-reset/confirm", response=MessageOut, auth=None)
def password_reset_confirm(request, payload: PasswordResetConfirmIn):
    enforce_rate_limit(request, scope="auth_pw_reset_confirm", limit=10, window_seconds=300)
    token_obj = (
        EmailVerificationToken.objects.select_related("user")
        .filter(
            token_hash=_hash_token(payload.token),
            purpose=EmailVerificationToken.Purpose.PASSWORD_RESET,
            used_at__isnull=True,
            expires_at__gt=timezone.now(),
        )
        .first()
    )
    if not token_obj:
        raise HttpError(400, "Reset token is invalid or has expired.")

    user = token_obj.user
    # Enforce the EXACT same password complexity policy on reset (fixes GRS v1.0 defect!)
    try:
        validate_password(payload.new_password, user=user)
    except DjangoValidationError as exc:
        raise HttpError(422, " ".join(exc.messages)) from exc

    with transaction.atomic():
        user.set_password(payload.new_password)
        user.save(update_fields=["password", "updated_at"])
        token_obj.used_at = timezone.now()
        token_obj.save(update_fields=["used_at"])
        _invalidate_all_user_sessions(user)
        record_audit_event(
            request=request,
            actor=user,
            event_type="AUTH_PASSWORD_RESET",
            resource_type="user",
            resource_id=str(user.id),
        )

    return {"detail": "Password updated successfully. Please sign in with your new password."}


@me_router.get("", response=ProfileOut, auth=learner_auth)
def get_me(request):
    user = User.objects.select_related("preferred_language_pack").get(pk=request.auth.pk)
    return _serialize_profile(user)


@me_router.patch("", response=ProfileOut, auth=learner_auth)
def patch_me(request, payload: ProfilePatchIn):
    user = request.auth
    update_fields: list[str] = ["updated_at"]

    data = payload.model_dump(exclude_unset=True)
    if "preferred_language_pack_code" in data:
        pack_code = data.pop("preferred_language_pack_code")
        if pack_code is None:
            user.preferred_language_pack = None
        else:
            pack = LanguagePack.objects.filter(code=pack_code, is_active=True).first()
            if not pack:
                raise HttpError(404, f"Unknown language pack '{pack_code}'.")
            user.preferred_language_pack = pack
        update_fields.append("preferred_language_pack")

    for field, value in data.items():
        setattr(user, field, value)
        update_fields.append(field)

    user.save(update_fields=update_fields)
    return _serialize_profile(user)


@me_router.get("/export", auth=learner_auth)
def export_my_data(request):
    """GDPR Right of Access & Portability JSON export."""
    user = request.auth
    progress_rows = list(
        user.lesson_progress.select_related("lesson").values(
            "lesson__slug", "status", "best_accuracy_pct", "xp_earned", "completed_at"
        )
    )
    fsrs_rows = list(
        user.fsrs_cards.select_related("sign").values(
            "sign__sign_id", "modality", "due", "stability", "difficulty", "reps", "lapses", "state"
        )
    )
    attempt_count = user.practice_attempts.count()
    return {
        "profile": _serialize_profile(user),
        "lesson_progress": progress_rows,
        "fsrs_cards": fsrs_rows,
        "total_practice_attempts": attempt_count,
    }


@me_router.delete("", response=MessageOut, auth=learner_auth)
def delete_my_account(request, payload: DeleteAccountIn):
    """GDPR Right to Erasure: permanently deletes user account, sessions, and learning rows."""
    user = request.auth
    if not user.check_password(payload.password):
        raise HttpError(403, "Password confirmation failed.")

    user_id_str = str(user.id)
    with transaction.atomic():
        record_audit_event(
            request=request,
            actor=None,
            event_type="ACCOUNT_ERASED",
            resource_type="user",
            resource_id=user_id_str,
        )
        _invalidate_all_user_sessions(user)
        django_logout(request)
        user.delete()

    return {"detail": "Your account and all associated learning data have been permanently deleted."}
