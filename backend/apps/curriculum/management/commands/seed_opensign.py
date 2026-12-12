"""Idempotent database seed command for OpenSign (BdSL + ASL packs, Tier 1-3 curriculum, CI fixtures)."""
import gzip
import json
import string
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import UILocale, User, UserRole
from apps.curriculum.models import (
    AlphabetVariant,
    HandednessType,
    HandSample,
    LanguagePack,
    Lesson,
    LessonSign,
    LessonType,
    MLModelBundle,
    ModelRuntime,
    ModelTier,
    Sign,
    SignCategory,
    Unit,
    WordOrder,
)

ASL_NOW_FILE = Path(__file__).resolve().parents[2] / "data" / "asl_now.json.gz"


class Command(BaseCommand):
    help = "Idempotently seed OpenSign language packs, curriculum, canonical signs, and dev/CI fixtures."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--env",
            choices=["dev", "ci", "prod"],
            default="dev",
            help="Target environment. Dev/CI users are strictly blocked when --env=prod.",
        )

    @transaction.atomic
    def handle(self, *args, **options) -> None:
        env_mode = options["env"]
        if env_mode == "dev" and not settings.DEBUG:
            raise CommandError("Refusing to seed dev test users while DEBUG is False.")

        bdsl, _ = LanguagePack.objects.update_or_create(
            code="bdsl",
            defaults={
                "name_en": "Bangla Sign Language (BdSL)",
                "name_native": "বাংলা ইশারা ভাষা",
                "word_order": WordOrder.SOV,
                "alphabet_variant_schema": {
                    "variants": ["two_handed_cdd", "one_handed_ncse"],
                    "default": "two_handed_cdd",
                    "numerals": 10,
                },
                "version": "1.0.0",
                "license": "CC-BY-4.0",
                "is_active": True,
            },
        )

        asl, _ = LanguagePack.objects.update_or_create(
            code="asl",
            defaults={
                "name_en": "American Sign Language (ASL)",
                "name_native": "American Sign Language",
                "word_order": WordOrder.TOPIC_COMMENT,
                "alphabet_variant_schema": {
                    "variants": ["asl_manual"],
                    "default": "asl_manual",
                    "motion_letters": ["asl_alpha_j", "asl_alpha_z"],
                    "numerals": 10,
                },
                "version": "1.0.0",
                "license": "CC-BY-4.0",
                "is_active": True,
            },
        )

        # Active Tier A Model Bundle Manifests (placeholder checksums updated upon Phase 1 export)
        bdsl_bundle, _ = MLModelBundle.objects.update_or_create(
            bundle_key="bdsl_alpha_mlp_v1",
            defaults={
                "language_pack": bdsl,
                "runtime": ModelRuntime.LITERT_TFLITE,
                "tier": ModelTier.TIER_A_STATIC,
                "version": "0.1.0-alpha",
                "sha256_checksum": "0" * 64,
                "size_bytes": 148000,
                "cdn_url": f"{settings.MEDIA_CDN_BASE_URL.rstrip('/')}/models/bdsl_alpha_mlp_v1.tflite",
                "label_map": {"0": "bdsl_alpha_o", "1": "bdsl_alpha_aa", "2": "bdsl_alpha_ka"},
                "accuracy_metrics": {"dataset": "BdSL47+IsharaLipi", "top1_target": 0.95},
                "dataset_license": "CC0",
                "is_active": True,
            },
        )

        asl_bundle, _ = MLModelBundle.objects.update_or_create(
            bundle_key="asl_alpha_mlp_v1",
            defaults={
                "language_pack": asl,
                "runtime": ModelRuntime.LITERT_TFLITE,
                "tier": ModelTier.TIER_A_STATIC,
                "version": "0.1.0-alpha",
                "sha256_checksum": "1" * 64,
                "size_bytes": 142000,
                "cdn_url": f"{settings.MEDIA_CDN_BASE_URL.rstrip('/')}/models/asl_alpha_mlp_v1.tflite",
                "label_map": {"0": "asl_alpha_a", "1": "asl_alpha_b", "2": "asl_alpha_c"},
                "accuracy_metrics": {"dataset": "ASL-Open-Alpha", "top1_target": 0.96},
                "dataset_license": "Apache-2.0",
                "is_active": True,
            },
        )

        # Tier 1-3 Curriculum Units (with Guest Lesson 1 unlocked!)
        bdsl_u1, _ = Unit.objects.update_or_create(
            language_pack=bdsl,
            slug="bdsl-t1-vowels",
            defaults={
                "tier": 1,
                "order_index": 1,
                "title_en": "BdSL Vowels (6 Signs)",
                "title_bn": "বাংলা ইশারা স্বরবর্ণ (৬টি ইশারা)",
                "description_en": "Master the standardized CDD two-handed Bangla vowels with live geometric coaching.",
                "description_bn": "সিডিডি মানক দুই হাতের স্বরবর্ণ লাইভ কোচিং সহ শিখুন।",
                "icon_key": "hand-vowels",
                "is_guest_accessible": True,
                "phase_tag": "phase_1",
                "is_published": True,
            },
        )

        asl_u1, _ = Unit.objects.update_or_create(
            language_pack=asl,
            slug="asl-t1-alphabet-az",
            defaults={
                "tier": 1,
                "order_index": 1,
                "title_en": "ASL Alphabet A–Z (incl. J & Z)",
                "title_bn": "এএসএল বর্ণমালা A–Z",
                "description_en": "Learn manual fingerspelling A through Z with One-Fix-at-a-Time finger angle tips.",
                "description_bn": "ধাপে ধাপে এএসএল বর্ণমালা শিখুন।",
                "icon_key": "hand-alpha",
                "is_guest_accessible": True,
                "phase_tag": "phase_1",
                "is_published": True,
            },
        )

        bdsl_l1, _ = Lesson.objects.update_or_create(
            unit=bdsl_u1,
            slug="bdsl-vowels-1",
            defaults={
                "order_index": 1,
                "lesson_type": LessonType.ALPHABET,
                "title_en": "First Vowels: অ, আ, ক",
                "title_bn": "প্রথম স্বরবর্ণ: অ, আ, ক",
                "estimated_minutes": 5,
                "xp_reward": 25,
                "is_guest_accessible": True,
                "is_published": True,
            },
        )

        asl_l1, _ = Lesson.objects.update_or_create(
            unit=asl_u1,
            slug="asl-letters-a-c",
            defaults={
                "order_index": 1,
                "lesson_type": LessonType.ALPHABET,
                "title_en": "Starter Letters: A, B, C",
                "title_bn": "প্রাথমিক বর্ণ: A, B, C",
                "estimated_minutes": 5,
                "xp_reward": 25,
                "is_guest_accessible": True,
                "is_published": True,
            },
        )

        # Canonical Signs
        starter_signs = [
            (
                "bdsl_alpha_o",
                bdsl,
                SignCategory.ALPHABET_TWO_HAND,
                "Bangla Vowel O (অ)",
                "অ",
                "o / aw",
                AlphabetVariant.TWO_HANDED_CDD,
                HandednessType.TWO_HANDED_ASYM,
                bdsl_bundle,
                0,
                bdsl_l1,
                1,
                {
                    "handshape": {"en": "CDD two-handed vowel shape", "bn": "সিডিডি দুই হাতের স্বরবর্ণ আকৃতি"},
                    "orientation": {"en": "Palms facing viewer", "bn": "তালু সামনের দিকে"},
                    "location": {"en": "Neutral chest space", "bn": "বুকের সামনে"},
                    "movement": {"en": "Steady 600ms hold", "bn": "স্থির অবস্থান (৬০০ মি.সে.)"},
                    "nmm_rules": {"required": False, "eyebrows": "neutral"},
                },
                {"schema_version": 1, "handedness_required": 2, "dwell_ms": 600},
            ),
            (
                "bdsl_word_dhonnobad",
                bdsl,
                SignCategory.DYNAMIC_WORD,
                "Thank You",
                "ধন্যবাদ",
                "dhonnobad",
                AlphabetVariant.NONE,
                HandednessType.ONE_HANDED,
                bdsl_bundle,
                1,
                bdsl_l1,
                2,
                {
                    "handshape": {"en": "Flat open palm", "bn": "সমতল খোলা হাত"},
                    "orientation": {"en": "Palm inward near chin", "bn": "তালু চিবুকের দিকে"},
                    "location": {"en": "Chin outward to neutral space", "bn": "চিবুক থেকে সামনে"},
                    "movement": {"en": "Smooth forward arc", "bn": "সামনে মসৃণ গতি"},
                    "nmm_rules": {"required": False, "head_motion": "slight_nod"},
                },
                {"schema_version": 1, "handedness_required": 1, "dwell_ms": 600},
            ),
            (
                "asl_alpha_a",
                asl,
                SignCategory.ALPHABET_ONE_HAND,
                "Letter A",
                "ইংরেজি বর্ণ A",
                "A",
                AlphabetVariant.ASL_MANUAL,
                HandednessType.ONE_HANDED,
                asl_bundle,
                0,
                asl_l1,
                1,
                {
                    "handshape": {"en": "Closed fist with thumb resting alongside index", "bn": "মুষ্টিবদ্ধ হাত, বুড়ো আঙুল পাশে"},
                    "orientation": {"en": "Palm facing forward", "bn": "তালু সামনের দিকে"},
                    "location": {"en": "Neutral chest space", "bn": "বুকের সামনে"},
                    "movement": {"en": "Static hold (600ms)", "bn": "স্থির অবস্থান"},
                    "nmm_rules": {"required": False, "eyebrows": "neutral"},
                },
                {
                    "schema_version": 1,
                    "handedness_required": 1,
                    "dwell_ms": 600,
                    "finger_flexion_deg": {
                        "thumb": {"min": 0, "max": 35, "fix_code": "THUMB_ALONGSIDE_INDEX"},
                        "index": {"min": 145, "max": 180, "fix_code": "CURL_INDEX_TIGHT"},
                    },
                },
            ),
            (
                "asl_alpha_b",
                asl,
                SignCategory.ALPHABET_ONE_HAND,
                "Letter B",
                "ইংরেজি বর্ণ B",
                "B",
                AlphabetVariant.ASL_MANUAL,
                HandednessType.ONE_HANDED,
                asl_bundle,
                1,
                asl_l1,
                2,
                {
                    "handshape": {"en": "Four fingers straight together, thumb tucked across palm", "bn": "চার আঙুল সোজা একসাথে, বুড়ো আঙুল ভেতরে"},
                    "orientation": {"en": "Palm facing forward", "bn": "তালু সামনের দিকে"},
                    "location": {"en": "Neutral chest space", "bn": "বুকের সামনে"},
                    "movement": {"en": "Static hold (600ms)", "bn": "স্থির অবস্থান"},
                    "nmm_rules": {"required": False, "eyebrows": "neutral"},
                },
                {
                    "schema_version": 1,
                    "handedness_required": 1,
                    "dwell_ms": 600,
                    "finger_flexion_deg": {
                        "thumb": {"min": 90, "max": 170, "fix_code": "TUCK_THUMB_ACROSS_PALM"},
                    },
                },
            ),
        ]

        now = timezone.now()
        for (
            sign_id,
            pack,
            category,
            gloss_en,
            gloss_bn,
            translit,
            variant,
            handedness,
            bundle,
            cls_idx,
            lesson,
            order_idx,
            five_params,
            geo_rules,
        ) in starter_signs:
            sign_obj, _ = Sign.objects.update_or_create(
                sign_id=sign_id,
                defaults={
                    "language_pack": pack,
                    "category": category,
                    "gloss_en": gloss_en,
                    "gloss_bn": gloss_bn,
                    "transliteration": translit,
                    "alphabet_variant": variant,
                    "handedness_type": handedness,
                    "model_bundle": bundle,
                    "model_class_index": cls_idx,
                    "five_params": five_params,
                    "geometric_rules": geo_rules,
                    "deaf_validated_at": now,
                    "is_published": True,
                },
            )
            LessonSign.objects.update_or_create(
                lesson=lesson,
                sign=sign_obj,
                defaults={"order_index": order_idx, "is_primary": True},
            )

        # The rest of A-Z: labels for hand samples. Unpublished until each letter has reviewed teaching content.
        letters = {}
        for letter in string.ascii_uppercase:
            letters[letter], _ = Sign.objects.get_or_create(
                sign_id=f"asl_alpha_{letter.lower()}",
                defaults={
                    "language_pack": asl,
                    "category": SignCategory.ALPHABET_ONE_HAND,
                    "gloss_en": f"Letter {letter}",
                    "gloss_bn": f"ইংরেজি বর্ণ {letter}",
                    "transliteration": letter,
                    "alphabet_variant": AlphabetVariant.ASL_MANUAL,
                },
            )
        if not HandSample.objects.filter(source=HandSample.Source.ASL_NOW).exists():
            dataset = json.loads(gzip.decompress(ASL_NOW_FILE.read_bytes()))
            HandSample.objects.bulk_create(
                [
                    HandSample(sign=letters[letter], points=points, source=HandSample.Source.ASL_NOW)
                    for letter, samples in dataset["samples"].items()
                    for points in samples
                ],
                batch_size=500,
            )

        # Synthetic RBAC test accounts (ONLY for dev/ci, NEVER prod)
        if env_mode in ("dev", "ci"):
            test_accounts = [
                ("anika_bdsl", "learner_a@example.com", UserRole.LEARNER, UILocale.BN, False, True),
                ("rafi_left", "learner_b@example.com", UserRole.LEARNER, UILocale.EN, True, False),
                ("deaf_educator_1", "reviewer@example.com", UserRole.DEAF_REVIEWER, UILocale.BN, False, False),
                ("curriculum_lead", "editor@example.com", UserRole.CURRICULUM_EDITOR, UILocale.EN, False, False),
                ("opensign_admin", "admin@example.com", UserRole.ADMIN, UILocale.EN, False, False),
            ]
            for uname, email, role, locale, left_hand, lb_opt in test_accounts:
                user, created = User.objects.get_or_create(
                    email=email,
                    defaults={
                        "username": uname,
                        "role": role,
                        "is_email_verified": True,
                        "ui_locale": locale,
                        "left_handed_mode": left_hand,
                        "leaderboard_opt_in": lb_opt,
                        "preferred_language_pack": bdsl,
                        "is_staff": role == UserRole.ADMIN,
                        "is_superuser": role == UserRole.ADMIN,
                    },
                )
                if created:
                    user.set_password("OpenSignDevPass2026!")
                    user.save(update_fields=["password"])

        self.stdout.write(
            self.style.SUCCESS(
                f"OpenSign seed complete ({env_mode}): "
                f"{LanguagePack.objects.count()} packs, "
                f"{Unit.objects.count()} units, "
                f"{Lesson.objects.count()} lessons, "
                f"{Sign.objects.count()} signs, "
                f"{HandSample.objects.count()} hand samples."
            )
        )
