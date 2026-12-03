"""Strict Pydantic v2 schemas for OpenSign accounts & auth (extra='forbid' blocks mass assignment)."""
from datetime import datetime
from typing import Literal
from uuid import UUID

from ninja import Schema
from pydantic import ConfigDict, EmailStr, Field


class StrictSchema(Schema):
    model_config = ConfigDict(extra="forbid")


class MessageOut(Schema):
    detail: str


class RegisterIn(StrictSchema):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9_.-]+$")
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)


class LoginIn(StrictSchema):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class VerifyEmailIn(StrictSchema):
    token: str = Field(min_length=16, max_length=256)


class PasswordResetRequestIn(StrictSchema):
    email: EmailStr


class PasswordResetConfirmIn(StrictSchema):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=10, max_length=128)


class DeleteAccountIn(StrictSchema):
    password: str = Field(min_length=1, max_length=128)


class ProfileOut(Schema):
    id: UUID
    username: str
    email: str
    role: str
    is_email_verified: bool
    preferred_language_pack_code: str | None = None
    ui_locale: str
    left_handed_mode: bool
    picture_first_mode: bool
    high_contrast_mode: bool
    reduced_motion_pref: bool
    daily_goal_minutes: int
    current_streak_days: int
    longest_streak_days: int
    total_xp: int
    leaderboard_opt_in: bool
    date_joined: datetime


class ProfilePatchIn(StrictSchema):
    """Whitelisted mutable preferences only. Role, XP, and staff flags are rejected (422)."""

    preferred_language_pack_code: str | None = Field(default=None, max_length=16)
    ui_locale: Literal["en", "bn"] | None = None
    left_handed_mode: bool | None = None
    picture_first_mode: bool | None = None
    high_contrast_mode: bool | None = None
    reduced_motion_pref: bool | None = None
    daily_goal_minutes: int | None = Field(default=None, ge=3, le=60)
    leaderboard_opt_in: bool | None = None
