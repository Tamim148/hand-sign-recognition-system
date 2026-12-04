"""Adaptive FSRS spaced repetition, privacy-safe practice attempts, and lesson progress models."""
import uuid

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone


class FSRSModality(models.TextChoices):
    EXPRESSIVE_WEBCAM = "expressive_webcam", "Expressive (Webcam)"
    RECEPTIVE_VIDEO = "receptive_video", "Receptive (Video)"


class FSRSCardState(models.TextChoices):
    NEW = "New", "New"
    LEARNING = "Learning", "Learning"
    REVIEW = "Review", "Review"
    RELEARNING = "Relearning", "Relearning"


class PracticeMode(models.TextChoices):
    GUIDED_COACH = "guided_coach", "Guided Coach"
    TIMED_QUIZ = "timed_quiz", "Timed Quiz"
    FSRS_REVIEW = "fsrs_review", "FSRS Review"
    SANDBOX = "sandbox", "Experimental Sandbox"


class InferenceBackend(models.TextChoices):
    WEBGPU = "webgpu", "WebGPU"
    WEBGL = "webgl", "WebGL2 (MediaPipe GPU delegate)"
    WASM = "wasm", "WASM XNNPACK CPU"
    WEBNN = "webnn", "WebNN"
    RECEPTIVE_ONLY = "receptive_only", "Receptive Only (No Camera)"


class LessonProgressStatus(models.TextChoices):
    NOT_STARTED = "not_started", "Not Started"
    IN_PROGRESS = "in_progress", "In Progress"
    COMPLETED = "completed", "Completed"


class FSRSCard(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="fsrs_cards"
    )
    sign = models.ForeignKey(
        "curriculum.Sign", on_delete=models.CASCADE, related_name="fsrs_cards", db_column="sign_fk"
    )
    modality = models.CharField(max_length=24, choices=FSRSModality.choices)
    due = models.DateTimeField(default=timezone.now)
    stability = models.FloatField(default=0.0)
    difficulty = models.FloatField(default=0.0)
    elapsed_days = models.IntegerField(default=0)
    scheduled_days = models.IntegerField(default=0)
    reps = models.IntegerField(default=0)
    lapses = models.IntegerField(default=0)
    state = models.CharField(
        max_length=16, choices=FSRSCardState.choices, default=FSRSCardState.NEW
    )
    last_review = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "fsrs_cards"
        constraints = [
            models.UniqueConstraint(
                fields=["user", "sign", "modality"], name="uq_fsrs_user_sign_modality"
            )
        ]
        indexes = [models.Index(fields=["user", "due"], name="idx_fsrs_cards_user_due")]


class FSRSReviewLog(models.Model):
    id = models.BigAutoField(primary_key=True)
    card = models.ForeignKey(FSRSCard, on_delete=models.CASCADE, related_name="review_logs")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="fsrs_review_logs"
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(4)]
    )
    state = models.CharField(max_length=16, choices=FSRSCardState.choices)
    due = models.DateTimeField()
    stability = models.FloatField()
    difficulty = models.FloatField()
    elapsed_days = models.IntegerField()
    last_elapsed_days = models.IntegerField()
    scheduled_days = models.IntegerField()
    review_duration_ms = models.PositiveIntegerField(null=True, blank=True)
    reviewed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "fsrs_review_logs"
        constraints = [
            models.CheckConstraint(
                condition=Q(rating__gte=1, rating__lte=4), name="chk_fsrs_rating_1_4"
            )
        ]
        indexes = [
            models.Index(fields=["card", "-reviewed_at"], name="idx_fsrs_revlogs_card"),
            models.Index(fields=["user", "-reviewed_at"], name="idx_fsrs_revlogs_user"),
        ]


class PracticeAttempt(models.Model):
    """Stores strictly scalar attempt metadata. NEVER stores raw video, images, or landmarks."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="practice_attempts"
    )
    sign = models.ForeignKey(
        "curriculum.Sign",
        on_delete=models.CASCADE,
        related_name="practice_attempts",
        db_column="sign_fk",
    )
    lesson = models.ForeignKey(
        "curriculum.Lesson",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="practice_attempts",
    )
    mode = models.CharField(max_length=24, choices=PracticeMode.choices)
    is_correct = models.BooleanField()
    confidence_score = models.FloatField(
        null=True, blank=True, validators=[MinValueValidator(0.0), MaxValueValidator(1.0)]
    )
    parameter_scores = models.JSONField(default=dict, blank=True)
    top_feedback_code = models.CharField(max_length=64, null=True, blank=True)
    left_handed_used = models.BooleanField(default=False)
    inference_backend = models.CharField(
        max_length=24, choices=InferenceBackend.choices, default=InferenceBackend.WASM
    )
    latency_ms = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "practice_attempts"
        indexes = [
            models.Index(fields=["user", "-created_at"], name="idx_attempts_user_created"),
            models.Index(fields=["sign", "is_correct"], name="idx_attempts_sign_correct"),
        ]


class UserLessonProgress(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="lesson_progress"
    )
    lesson = models.ForeignKey(
        "curriculum.Lesson", on_delete=models.CASCADE, related_name="user_progress"
    )
    status = models.CharField(
        max_length=16,
        choices=LessonProgressStatus.choices,
        default=LessonProgressStatus.NOT_STARTED,
    )
    best_accuracy_pct = models.FloatField(
        default=0.0, validators=[MinValueValidator(0.0), MaxValueValidator(100.0)]
    )
    xp_earned = models.PositiveIntegerField(default=0)
    completed_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "user_lesson_progress"
        constraints = [
            models.UniqueConstraint(fields=["user", "lesson"], name="uq_user_lesson_progress"),
            models.CheckConstraint(
                condition=Q(best_accuracy_pct__gte=0.0, best_accuracy_pct__lte=100.0),
                name="chk_lesson_progress_pct",
            ),
        ]
