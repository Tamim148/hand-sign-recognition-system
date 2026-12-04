"""Tests for idempotent seed_opensign command and public bilingual curriculum/dictionary API."""
import pytest
from django.core.management import call_command

from apps.curriculum.models import LanguagePack, Sign, SignCategory

pytestmark = pytest.mark.django_db


def test_seed_opensign_is_idempotent():
    call_command("seed_opensign", "--env=ci")
    counts_first = (LanguagePack.objects.count(), Sign.objects.count())
    call_command("seed_opensign", "--env=ci")
    counts_second = (LanguagePack.objects.count(), Sign.objects.count())
    assert counts_first == counts_second
    assert counts_first[0] >= 2
    assert counts_first[1] >= 4


def test_public_curriculum_and_bilingual_dictionary_search(client):
    call_command("seed_opensign", "--env=ci")

    # Packs list (public, guest-accessible)
    res_packs = client.get("/api/v1/packs")
    assert res_packs.status_code == 200
    codes = [p["code"] for p in res_packs.json()]
    assert "bdsl" in codes and "asl" in codes

    # BdSL curriculum tree unlocks Guest Lesson 1
    res_tree = client.get("/api/v1/packs/bdsl/tree")
    assert res_tree.status_code == 200
    units = res_tree.json()
    assert units[0]["is_guest_accessible"] is True
    assert units[0]["lessons"][0]["is_guest_accessible"] is True

    # Bangla script search works cleanly
    res_bn = client.get("/api/v1/signs?q=ধন্যবাদ")
    assert res_bn.status_code == 200
    assert res_bn.json()["total"] == 1
    assert res_bn.json()["items"][0]["sign_id"] == "bdsl_word_dhonnobad"

    # Handedness filter narrows the dictionary
    res_two = client.get("/api/v1/signs?handedness=two_handed_asym")
    assert [i["sign_id"] for i in res_two.json()["items"]] == ["bdsl_alpha_o"]

    # Canonical sign detail exposes geometric rules & 5 parameters
    res_detail = client.get("/api/v1/signs/asl_alpha_a")
    assert res_detail.status_code == 200
    assert res_detail.json()["geometric_rules"]["dwell_ms"] == 600

    # Unpublished draft sign stays hidden from public dictionary
    bdsl = LanguagePack.objects.get(code="bdsl")
    Sign.objects.create(
        sign_id="bdsl_draft_secret",
        language_pack=bdsl,
        category=SignCategory.STATIC_WORD,
        gloss_en="Draft Sign",
        gloss_bn="খসড়া",
        is_published=False,
    )
    assert client.get("/api/v1/signs/bdsl_draft_secret").status_code == 404

    # Models manifest returns SHA-256 checksums
    res_models = client.get("/api/v1/models/manifest?pack=bdsl")
    assert res_models.status_code == 200
    assert len(res_models.json()[0]["sha256_checksum"]) == 64
