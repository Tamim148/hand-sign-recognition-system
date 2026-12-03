"""Tests for zero-biometric attempt validation, idempotent guest sync & opt-in leaderboard."""
import json

import pytest
from django.core.management import call_command

from apps.accounts.models import User

pytestmark = pytest.mark.django_db


def test_attempts_reject_raw_biometric_fields_and_award_bounded_xp(client):
    call_command("seed_opensign", "--env=ci")
    user = User.objects.get(email="learner_a@test.opensign.local")
    client.force_login(user)

    # Any payload containing raw video/image/landmark fields MUST be rejected (422)
    res_biometric = client.post(
        "/api/v1/attempts",
        data=json.dumps(
            {
                "sign_id": "asl_alpha_a",
                "mode": "guided_coach",
                "is_correct": True,
                "raw_frame_b64": "data:image/jpeg;base64,/9j/4AAQ",
            }
        ),
        content_type="application/json",
    )
    assert res_biometric.status_code == 422

    # Valid scalar attempt succeeds and updates XP & streak server-side
    res_ok = client.post(
        "/api/v1/attempts",
        data=json.dumps(
            {
                "sign_id": "asl_alpha_a",
                "lesson_slug": "asl-letters-a-c",
                "mode": "guided_coach",
                "is_correct": True,
                "confidence_score": 0.96,
                "parameter_scores": {"handshape": 0.97, "orientation": 0.94},
                "inference_backend": "webgpu",
                "latency_ms": 18,
            }
        ),
        content_type="application/json",
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["xp_awarded"] == 10
    assert res_ok.json()["current_streak_days"] == 1


def test_guest_sync_idempotency_and_leaderboard_opt_in_privacy(client):
    call_command("seed_opensign", "--env=ci")
    learner_a = User.objects.get(email="learner_a@test.opensign.local")  # opt_in=True
    learner_b = User.objects.get(email="learner_b@test.opensign.local")  # opt_in=False

    client.force_login(learner_a)
    payload = {
        "lessons": [{"lesson_slug": "bdsl-vowels-1", "best_accuracy_pct": 94.0, "completed": True}],
        "left_handed_mode": True,
    }
    res1 = client.post(
        "/api/v1/progress/sync-guest", data=json.dumps(payload), content_type="application/json"
    )
    assert res1.status_code == 200
    assert res1.json()["xp_awarded"] == 25

    # Re-syncing identical guest lesson awards 0 duplicate XP (idempotent!)
    res2 = client.post(
        "/api/v1/progress/sync-guest", data=json.dumps(payload), content_type="application/json"
    )
    assert res2.status_code == 200
    assert res2.json()["xp_awarded"] == 0

    # Leaderboard exposes ONLY opted-in usernames (learner_b is excluded by privacy default)
    res_lb = client.get("/api/v1/leaderboard")
    assert res_lb.status_code == 200
    usernames = [row["username"] for row in res_lb.json()]
    assert learner_a.username in usernames
    assert learner_b.username not in usernames
