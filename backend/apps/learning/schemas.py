"""Strict Pydantic v2 schemas for practice attempts (zero biometrics), guest sync & leaderboard."""
from typing import Literal
from uuid import UUID

from ninja import Schema
from pydantic import ConfigDict, Field


class StrictSchema(Schema):
    model_config = ConfigDict(extra="forbid")


class ParameterScoresIn(StrictSchema):
    handshape: float | None = Field(default=None, ge=0.0, le=1.0)
    orientation: float | None = Field(default=None, ge=0.0, le=1.0)
    location: float | None = Field(default=None, ge=0.0, le=1.0)
    movement: float | None = Field(default=None, ge=0.0, le=1.0)
    nmm: float | None = Field(default=None, ge=0.0, le=1.0)


class PracticeAttemptIn(StrictSchema):
    """Strictly scalar telemetry. Rejects any unexpected image/video/landmark payloads."""

    sign_id: str = Field(min_length=2, max_length=100, pattern=r"^[a-z0-9_]+$")
    lesson_slug: str | None = Field(default=None, max_length=80)
    mode: Literal["guided_coach", "timed_quiz", "fsrs_review", "sandbox"]
    is_correct: bool
    confidence_score: float | None = Field(default=None, ge=0.0, le=1.0)
    parameter_scores: ParameterScoresIn = Field(default_factory=ParameterScoresIn)
    top_feedback_code: str | None = Field(default=None, max_length=64)
    left_handed_used: bool = False
    inference_backend: Literal["webgpu", "webgl", "wasm", "webnn", "receptive_only"] = "wasm"
    latency_ms: int | None = Field(default=None, ge=0, le=30000)


class PracticeAttemptOut(Schema):
    attempt_id: UUID
    xp_awarded: int
    total_xp: int
    current_streak_days: int


class GuestLessonItemIn(StrictSchema):
    lesson_slug: str = Field(max_length=80)
    best_accuracy_pct: float = Field(ge=0.0, le=100.0)
    completed: bool = False


class GuestSyncIn(StrictSchema):
    """Bounded guest IndexedDB payload (max 10 lessons; server recomputes authoritative XP)."""

    lessons: list[GuestLessonItemIn] = Field(default_factory=list, max_length=10)
    left_handed_mode: bool | None = None
    ui_locale: Literal["en", "bn"] | None = None


class GuestSyncOut(Schema):
    merged_lessons: int
    xp_awarded: int
    total_xp: int


class LeaderboardEntryOut(Schema):
    rank: int
    username: str
    total_xp: int
    current_streak_days: int
