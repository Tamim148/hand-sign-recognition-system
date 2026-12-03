"""Privacy-safe practice telemetry, bounded guest progress sync, and opt-in leaderboard API."""
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from ninja import Query, Router
from ninja.errors import HttpError

from apps.accounts.models import User
from apps.core.auth_guards import learner_auth
from apps.core.rate_limit import enforce_rate_limit
from apps.curriculum.models import Lesson, Sign
from apps.learning.models import LessonProgressStatus, PracticeAttempt, UserLessonProgress
from apps.learning.schemas import (
    GuestSyncIn,
    GuestSyncOut,
    LeaderboardEntryOut,
    PracticeAttemptIn,
    PracticeAttemptOut,
)

learning_router = Router(tags=["Learning & Gamification"])


def _update_user_streak_and_xp(user: User, xp_delta: int) -> None:
    today = timezone.localdate()
    if user.last_practice_date is None:
        user.current_streak_days = 1
    elif user.last_practice_date == today:
        pass
    elif user.last_practice_date == today - timedelta(days=1):
        user.current_streak_days += 1
    else:
        user.current_streak_days = 1

    if user.current_streak_days > user.longest_streak_days:
        user.longest_streak_days = user.current_streak_days

    user.last_practice_date = today
    user.total_xp += max(0, xp_delta)
    user.save(
        update_fields=[
            "current_streak_days",
            "longest_streak_days",
            "last_practice_date",
            "total_xp",
            "updated_at",
        ]
    )


@learning_router.post("/attempts", response=PracticeAttemptOut, auth=learner_auth)
def create_practice_attempt(request, payload: PracticeAttemptIn):
    user = request.auth
    enforce_rate_limit(
        request, scope="learning_attempts", limit=60, window_seconds=60, identity=str(user.id)
    )

    sign = Sign.objects.filter(sign_id=payload.sign_id, is_published=True).first()
    if not sign:
        raise HttpError(404, f"Sign '{payload.sign_id}' not found.")

    lesson = None
    if payload.lesson_slug:
        lesson = Lesson.objects.filter(slug=payload.lesson_slug, is_published=True).first()

    # Server-controlled bounded XP (client can never inject arbitrary XP)
    xp_awarded = 10 if payload.is_correct else 2

    with transaction.atomic():
        attempt = PracticeAttempt.objects.create(
            user=user,
            sign=sign,
            lesson=lesson,
            mode=payload.mode,
            is_correct=payload.is_correct,
            confidence_score=payload.confidence_score,
            parameter_scores=payload.parameter_scores.model_dump(),
            top_feedback_code=payload.top_feedback_code,
            left_handed_used=payload.left_handed_used,
            inference_backend=payload.inference_backend,
            latency_ms=payload.latency_ms,
        )
        _update_user_streak_and_xp(user, xp_awarded)

    return {
        "attempt_id": attempt.id,
        "xp_awarded": xp_awarded,
        "total_xp": user.total_xp,
        "current_streak_days": user.current_streak_days,
    }


@learning_router.post("/progress/sync-guest", response=GuestSyncOut, auth=learner_auth)
def sync_guest_progress(request, payload: GuestSyncIn):
    """Idempotently merge local Guest IndexedDB progress into authenticated account."""
    user = request.auth
    enforce_rate_limit(
        request, scope="guest_sync", limit=5, window_seconds=300, identity=str(user.id)
    )

    merged_count = 0
    xp_awarded = 0

    with transaction.atomic():
        pref_updates: list[str] = []
        if payload.left_handed_mode is not None:
            user.left_handed_mode = payload.left_handed_mode
            pref_updates.append("left_handed_mode")
        if payload.ui_locale is not None:
            user.ui_locale = payload.ui_locale
            pref_updates.append("ui_locale")
        if pref_updates:
            user.save(update_fields=[*pref_updates, "updated_at"])

        for item in payload.lessons:
            lesson = Lesson.objects.filter(slug=item.lesson_slug, is_published=True).first()
            if not lesson:
                continue

            progress, created = UserLessonProgress.objects.get_or_create(
                user=user,
                lesson=lesson,
                defaults={
                    "status": (
                        LessonProgressStatus.COMPLETED
                        if item.completed
                        else LessonProgressStatus.IN_PROGRESS
                    ),
                    "best_accuracy_pct": item.best_accuracy_pct,
                    "xp_earned": lesson.xp_reward if item.completed else 0,
                    "completed_at": timezone.now() if item.completed else None,
                },
            )
            if created:
                merged_count += 1
                if item.completed:
                    xp_awarded += lesson.xp_reward
            else:
                changed = False
                if item.best_accuracy_pct > progress.best_accuracy_pct:
                    progress.best_accuracy_pct = item.best_accuracy_pct
                    changed = True
                if item.completed and progress.status != LessonProgressStatus.COMPLETED:
                    progress.status = LessonProgressStatus.COMPLETED
                    progress.xp_earned = lesson.xp_reward
                    progress.completed_at = timezone.now()
                    xp_awarded += lesson.xp_reward
                    changed = True
                if changed:
                    progress.save()
                    merged_count += 1

        if xp_awarded > 0:
            _update_user_streak_and_xp(user, xp_awarded)

    return {
        "merged_lessons": merged_count,
        "xp_awarded": xp_awarded,
        "total_xp": user.total_xp,
    }


@learning_router.get("/leaderboard", response=list[LeaderboardEntryOut], auth=learner_auth)
def get_leaderboard(request, limit: int = Query(default=25, ge=1, le=100)):
    """Privacy-safe leaderboard strictly restricted to opted-in active users."""
    opted_in_users = (
        User.objects.filter(
            leaderboard_opt_in=True,
            is_active=True,
            deleted_at__isnull=True,
        )
        .only("username", "total_xp", "current_streak_days")
        .order_by("-total_xp", "-current_streak_days", "username")[:limit]
    )
    return [
        {
            "rank": idx,
            "username": u.username,
            "total_xp": u.total_xp,
            "current_streak_days": u.current_streak_days,
        }
        for idx, u in enumerate(opted_in_users, start=1)
    ]
