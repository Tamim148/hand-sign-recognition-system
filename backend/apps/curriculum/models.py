"""Modular Sign Language Pack, 4-Tier Curriculum, Canonical Sign Registry & ML Bundle models."""
import uuid

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q


class WordOrder(models.TextChoices):
    SOV = "SOV", "Subject-Object-Verb (BdSL)"
    TOPIC_COMMENT = "TOPIC_COMMENT", "Topic-Comment (ASL)"
    SVO = "SVO", "Subject-Verb-Object"


class LessonType(models.TextChoices):
    ALPHABET = "alphabet", "Alphabet & Numbers"
    VOCABULARY = "vocabulary", "Vocabulary"
    GRAMMAR_NMM = "grammar_nmm", "Grammar & Non-Manual Markers"
    DIALOGUE = "dialogue", "Receptive Dialogue"
    REVIEW = "review", "Review"


class SignCategory(models.TextChoices):
    ALPHABET_TWO_HAND = "alphabet_two_hand", "Two-Handed Alphabet"
    ALPHABET_ONE_HAND = "alphabet_one_hand", "One-Handed Alphabet"
    NUMBER = "number", "Number"
    STATIC_WORD = "static_word", "Static Word"
    DYNAMIC_WORD = "dynamic_word", "Dynamic Word"
    GRAMMAR_NMM = "grammar_nmm", "Grammar / NMM"
    PHRASE = "phrase", "Phrase"


class AlphabetVariant(models.TextChoices):
    TWO_HANDED_CDD = "two_handed_cdd", "BdSL 36 Two-Handed (CDD Standard)"
    ONE_HANDED_NCSE = "one_handed_ncse", "BdSL 38 One-Handed (NCSE Standard)"
    ASL_MANUAL = "asl_manual", "ASL Manual Alphabet"
    NONE = "none", "Not an Alphabet Sign"


class HandednessType(models.TextChoices):
    ONE_HANDED = "one_handed", "One-Handed"
    TWO_HANDED_SYM = "two_handed_sym", "Two-Handed Symmetrical"
    TWO_HANDED_ASYM = "two_handed_asym", "Two-Handed Asymmetrical"


class MediaAssetType(models.TextChoices):
    DEMO_FRONT_MP4 = "demo_front_mp4", "Front Demo MP4"
    DEMO_SIDE_MP4 = "demo_side_mp4", "Side Angle Demo MP4"
    NMM_CLOSEUP_MP4 = "nmm_closeup_mp4", "NMM Facial Closeup MP4"
    THUMBNAIL_WEBP = "thumbnail_webp", "Thumbnail WebP"
    GLTF_3D_POSE = "gltf_3d_pose", "3D Hand Pose GLTF"
    ONBOARDING_SIGN_MP4 = "onboarding_sign_mp4", "Onboarding Sign Language Video"


class ModelRuntime(models.TextChoices):
    LITERT_TFLITE = "litert_tflite", "LiteRT.js (.tflite)"
    ONNX_WEB = "onnx_web", "ONNX Runtime Web (.onnx)"
    DTW_JSON = "dtw_json", "DTW Reference Angles (.json)"


class ModelTier(models.TextChoices):
    TIER_A_STATIC = "tier_a_static", "Tier A — Static Alphabet & Numbers"
    TIER_B_SEQUENCE = "tier_b_sequence", "Tier B — Dynamic Word Transformer"
    TIER_B_FINGERSPELL = "tier_b_fingerspell", "Tier B — Continuous Fingerspelling"
    TIER_B_DTW = "tier_b_dtw", "Tier B — Low-Sample DTW"


class LanguagePack(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=16, unique=True)
    name_en = models.CharField(max_length=120)
    name_native = models.CharField(max_length=120)
    word_order = models.CharField(max_length=24, choices=WordOrder.choices)
    alphabet_variant_schema = models.JSONField(default=dict)
    version = models.CharField(max_length=32, default="1.0.0")
    license = models.CharField(max_length=64, default="CC-BY-4.0")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "language_packs"
        ordering = ["code"]

    def __str__(self) -> str:
        return f"{self.code.upper()} — {self.name_en}"


class MLModelBundle(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    bundle_key = models.CharField(max_length=80, unique=True)
    language_pack = models.ForeignKey(
        LanguagePack, on_delete=models.RESTRICT, related_name="model_bundles"
    )
    runtime = models.CharField(max_length=24, choices=ModelRuntime.choices)
    tier = models.CharField(max_length=24, choices=ModelTier.choices)
    version = models.CharField(max_length=32)
    sha256_checksum = models.CharField(max_length=64)
    size_bytes = models.PositiveIntegerField()
    cdn_url = models.TextField()
    label_map = models.JSONField(default=dict)
    accuracy_metrics = models.JSONField(default=dict, blank=True)
    dataset_license = models.CharField(max_length=64)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "ml_model_bundles"
        indexes = [models.Index(fields=["language_pack", "is_active"], name="idx_ml_pack_active")]

    def __str__(self) -> str:
        return f"{self.bundle_key} ({self.version})"


class Unit(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    language_pack = models.ForeignKey(LanguagePack, on_delete=models.CASCADE, related_name="units")
    tier = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(4)])
    slug = models.CharField(max_length=80)
    order_index = models.PositiveSmallIntegerField()
    title_en = models.CharField(max_length=160)
    title_bn = models.CharField(max_length=160)
    description_en = models.TextField(blank=True, default="")
    description_bn = models.TextField(blank=True, default="")
    icon_key = models.CharField(max_length=64, default="hand-sparkles")
    is_guest_accessible = models.BooleanField(default=False)
    phase_tag = models.CharField(max_length=16, default="phase_1")
    is_published = models.BooleanField(default=True)

    class Meta:
        db_table = "units"
        ordering = ["tier", "order_index"]
        constraints = [
            models.UniqueConstraint(fields=["language_pack", "slug"], name="uq_unit_pack_slug"),
            models.CheckConstraint(condition=Q(tier__gte=1, tier__lte=4), name="chk_unit_tier"),
        ]
        indexes = [
            models.Index(fields=["language_pack", "tier", "order_index"], name="idx_unit_order")
        ]

    def __str__(self) -> str:
        return f"[{self.language_pack.code}] T{self.tier}: {self.title_en}"


class Lesson(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    unit = models.ForeignKey(Unit, on_delete=models.CASCADE, related_name="lessons")
    slug = models.CharField(max_length=80)
    order_index = models.PositiveSmallIntegerField()
    lesson_type = models.CharField(max_length=24, choices=LessonType.choices)
    title_en = models.CharField(max_length=160)
    title_bn = models.CharField(max_length=160)
    estimated_minutes = models.PositiveSmallIntegerField(default=5)
    xp_reward = models.PositiveSmallIntegerField(default=25)
    is_guest_accessible = models.BooleanField(default=False)
    is_published = models.BooleanField(default=True)

    class Meta:
        db_table = "lessons"
        ordering = ["order_index"]
        constraints = [
            models.UniqueConstraint(fields=["unit", "slug"], name="uq_lesson_unit_slug")
        ]
        indexes = [models.Index(fields=["unit", "order_index"], name="idx_lesson_order")]

    def __str__(self) -> str:
        return f"{self.unit.slug}/{self.slug}"


class Sign(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sign_id = models.CharField(max_length=100, unique=True)
    language_pack = models.ForeignKey(
        LanguagePack, on_delete=models.RESTRICT, related_name="signs"
    )
    category = models.CharField(max_length=24, choices=SignCategory.choices)
    gloss_en = models.CharField(max_length=120)
    gloss_bn = models.CharField(max_length=120)
    transliteration = models.CharField(max_length=120, blank=True, default="")
    ipa_or_hamnosys = models.CharField(max_length=255, blank=True, default="")
    alphabet_variant = models.CharField(
        max_length=24, choices=AlphabetVariant.choices, default=AlphabetVariant.NONE
    )
    handedness_type = models.CharField(
        max_length=24, choices=HandednessType.choices, default=HandednessType.ONE_HANDED
    )
    five_params = models.JSONField(default=dict, blank=True)
    geometric_rules = models.JSONField(default=dict, blank=True)
    mnemonic_en = models.TextField(blank=True, default="")
    mnemonic_bn = models.TextField(blank=True, default="")
    dialect_region = models.CharField(max_length=64, default="standard")
    deaf_validated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="validated_signs",
        db_column="deaf_validated_by",
    )
    deaf_validated_at = models.DateTimeField(null=True, blank=True)
    model_bundle = models.ForeignKey(
        MLModelBundle, on_delete=models.SET_NULL, null=True, blank=True, related_name="signs"
    )
    model_class_index = models.SmallIntegerField(null=True, blank=True)
    is_published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "signs"
        ordering = ["sign_id"]
        indexes = [
            models.Index(
                fields=["language_pack", "category"],
                condition=Q(is_published=True),
                name="idx_signs_pack_category_pub",
            )
        ]

    def __str__(self) -> str:
        return f"{self.sign_id} ({self.gloss_en} / {self.gloss_bn})"


class LessonSign(models.Model):
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name="lesson_signs")
    sign = models.ForeignKey(
        Sign, on_delete=models.CASCADE, related_name="lesson_links", db_column="sign_fk"
    )
    order_index = models.PositiveSmallIntegerField(default=0)
    is_primary = models.BooleanField(default=True)

    class Meta:
        db_table = "lesson_signs"
        ordering = ["order_index"]
        constraints = [
            models.UniqueConstraint(fields=["lesson", "sign"], name="uq_lesson_sign")
        ]


class SignMediaAsset(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sign = models.ForeignKey(
        Sign, on_delete=models.CASCADE, related_name="media_assets", db_column="sign_fk"
    )
    asset_type = models.CharField(max_length=24, choices=MediaAssetType.choices)
    storage_provider = models.CharField(max_length=32, default="r2")
    object_key = models.TextField()
    cdn_url = models.TextField()
    duration_ms = models.PositiveIntegerField(null=True, blank=True)
    size_bytes = models.PositiveIntegerField(null=True, blank=True)
    signer_attribution = models.CharField(max_length=160, default="OpenSign Deaf Advisory Team")
    license = models.CharField(max_length=64, default="CC-BY-4.0")
    is_mirrored_variant = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sign_media_assets"
        indexes = [models.Index(fields=["sign", "asset_type"], name="idx_sign_media_type")]


class HandSample(models.Model):
    """One labelled hand shape: 21 [x, y, z] landmarks in units of image height. Never an image."""

    class Source(models.TextChoices):
        ASL_NOW = "asl_now", "ASLNow! dataset (MIT)"
        CAPTURE = "capture", "Captured in OpenSign"

    sign = models.ForeignKey(Sign, on_delete=models.CASCADE, related_name="hand_samples")
    points = models.JSONField()
    source = models.CharField(max_length=16, choices=Source.choices, default=Source.CAPTURE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "hand_samples"
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return f"{self.sign.sign_id} #{self.pk} ({self.source})"
