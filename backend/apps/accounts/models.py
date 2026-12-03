"""OpenSign custom AbstractUser with UUID PK, RBAC roles, accessibility prefs, and gamification."""
import uuid

from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q


class UserRole(models.TextChoices):
    LEARNER = "learner", "Learner"
    DEAF_REVIEWER = "deaf_reviewer", "Deaf Reviewer"
    CURRICULUM_EDITOR = "curriculum_editor", "Curriculum Editor"
    ADMIN = "admin", "Admin"


class UILocale(models.TextChoices):
    EN = "en", "English"
    BN = "bn", "বাংলা (Bangla)"


class User(AbstractUser):
    """Canonical OpenSign user model replacing GRS v1.0's custom User."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    role = models.CharField(
        max_length=24,
        choices=UserRole.choices,
        default=UserRole.LEARNER,
        db_index=True,
    )
    is_email_verified = models.BooleanField(default=False)

    # Accessibility & Learning Preferences
    preferred_language_pack = models.ForeignKey(
        "curriculum.LanguagePack",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="preferred_by_users",
        db_column="preferred_language_pack_id",
    )
    ui_locale = models.CharField(max_length=8, choices=UILocale.choices, default=UILocale.EN)
    left_handed_mode = models.BooleanField(default=False)
    picture_first_mode = models.BooleanField(default=False)
    high_contrast_mode = models.BooleanField(default=False)
    reduced_motion_pref = models.BooleanField(default=False)
    daily_goal_minutes = models.PositiveSmallIntegerField(
        default=5,
        validators=[MinValueValidator(3), MaxValueValidator(60)],
    )

    # Gamification & Privacy (opt-in leaderboard by default = False)
    current_streak_days = models.PositiveIntegerField(default=0)
    longest_streak_days = models.PositiveIntegerField(default=0)
    last_practice_date = models.DateField(null=True, blank=True)
    total_xp = models.PositiveIntegerField(default=0)
    leaderboard_opt_in = models.BooleanField(default=False)

    updated_at = models.DateTimeField(auto_now=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username"]

    class Meta:
        db_table = "users"
        indexes = [
            models.Index(
                fields=["-total_xp", "-current_streak_days"],
                condition=Q(leaderboard_opt_in=True, is_active=True, deleted_at__isnull=True),
                name="idx_users_leaderboard",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(daily_goal_minutes__gte=3, daily_goal_minutes__lte=60),
                name="chk_users_daily_goal_range",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.username} ({self.role})"


class EmailVerificationToken(models.Model):
    """Stores SHA-256 hashed single-use email verification & password-reset tokens."""

    class Purpose(models.TextChoices):
        EMAIL_VERIFY = "email_verify", "Email Verification"
        PASSWORD_RESET = "password_reset", "Password Reset"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="auth_tokens")
    purpose = models.CharField(max_length=24, choices=Purpose.choices)
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "auth_verification_tokens"
        indexes = [models.Index(fields=["user", "purpose", "expires_at"])]
