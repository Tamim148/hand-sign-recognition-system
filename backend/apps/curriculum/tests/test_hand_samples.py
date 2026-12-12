"""Hand-sample capture: staff only, strictly validated, labelled with an existing sign."""
import pytest
from django.core.cache import cache
from django.core.management import call_command

from apps.curriculum.models import HandSample

pytestmark = pytest.mark.django_db
URL = "/api/v1/hand-samples"
HAND = [[0.1 * i, 0.5, 0.0] for i in range(21)]


@pytest.fixture
def login(client):
    cache.clear()  # the login rate limit outlives a test
    call_command("seed_opensign", "--env=ci")

    def _login(name):
        # Through the real endpoint: seeded accounts must be able to sign in.
        res = client.post(
            "/api/v1/auth/login",
            {"email": f"{name}@example.com", "password": "OpenSignDevPass2026!"},
            content_type="application/json",
        )
        assert res.status_code == 200, res.content
        return client

    return _login


def test_seed_loads_the_24_still_letters_once(login):
    total = HandSample.objects.count()
    assert total == 1874
    assert set(HandSample.objects.values_list("sign__transliteration", flat=True)) == set("ABCDEFGHIKLMNOPQRSTUVWXY")
    call_command("seed_opensign", "--env=ci")
    assert HandSample.objects.count() == total


@pytest.mark.parametrize("name", ["editor", "admin"])
def test_staff_capture_is_stored_and_returned(login, name):
    client = login(name)
    res = client.post(URL, {"sign_id": "asl_alpha_j", "samples": [HAND, HAND]}, content_type="application/json")
    assert res.status_code == 200
    assert res.json()["sample_count"] == 2

    body = client.get(URL).json()
    assert len(body["signs"]) == 26
    assert [s["points"] for s in body["samples"] if s["sign_id"] == "asl_alpha_j"] == [HAND, HAND]


def test_guests_and_learners_are_refused(client, login):
    body = {"sign_id": "asl_alpha_a", "samples": [HAND]}
    assert client.get(URL).status_code == 401
    assert client.post(URL, body, content_type="application/json").status_code == 401
    login("learner_a")
    assert client.get(URL).status_code == 403
    assert client.post(URL, body, content_type="application/json").status_code == 403
    assert HandSample.objects.filter(source="capture").count() == 0


@pytest.mark.parametrize(
    "samples", [[], [HAND[:20]], [[[0, 0]] * 21], [[[99, 0, 0]] * 21], [HAND] * 101]
)
def test_malformed_samples_are_rejected(login, samples):
    res = login("admin").post(URL, {"sign_id": "asl_alpha_a", "samples": samples}, content_type="application/json")
    assert res.status_code == 422


def test_unknown_sign_is_404(login):
    res = login("admin").post(URL, {"sign_id": "nope", "samples": [HAND]}, content_type="application/json")
    assert res.status_code == 404
