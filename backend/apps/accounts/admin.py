from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class OpenSignUserAdmin(UserAdmin):
    list_display = ("username", "email", "role", "is_email_verified", "total_xp", "is_active")
    list_filter = ("role", "is_email_verified", "leaderboard_opt_in", "left_handed_mode")
    search_fields = ("username", "email")
    fieldsets = UserAdmin.fieldsets + (
        (
            "OpenSign Profile & Accessibility",
            {
                "fields": (
                    "role",
                    "is_email_verified",
                    "preferred_language_pack",
                    "ui_locale",
                    "left_handed_mode",
                    "picture_first_mode",
                    "high_contrast_mode",
                    "reduced_motion_pref",
                    "daily_goal_minutes",
                    "current_streak_days",
                    "longest_streak_days",
                    "total_xp",
                    "leaderboard_opt_in",
                    "deleted_at",
                )
            },
        ),
    )
