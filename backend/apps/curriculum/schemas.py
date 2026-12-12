"""Pydantic v2 response schemas for OpenSign curriculum, signs, and ML bundle manifests."""
from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from ninja import Schema
from pydantic import ConfigDict, Field


class LanguagePackOut(Schema):
    id: UUID
    code: str
    name_en: str
    name_native: str
    word_order: str
    alphabet_variant_schema: dict[str, Any]
    version: str
    license: str


class LessonSummaryOut(Schema):
    id: UUID
    slug: str
    order_index: int
    lesson_type: str
    title_en: str
    title_bn: str
    estimated_minutes: int
    xp_reward: int
    is_guest_accessible: bool
    sign_ids: list[str]


class UnitTreeOut(Schema):
    id: UUID
    tier: int
    slug: str
    order_index: int
    title_en: str
    title_bn: str
    description_en: str
    description_bn: str
    icon_key: str
    is_guest_accessible: bool
    phase_tag: str
    lessons: list[LessonSummaryOut]


class SignMediaOut(Schema):
    asset_type: str
    cdn_url: str
    duration_ms: int | None
    size_bytes: int | None
    signer_attribution: str
    license: str
    is_mirrored_variant: bool


class SignSummaryOut(Schema):
    sign_id: str
    language_pack_code: str
    category: str
    gloss_en: str
    gloss_bn: str
    transliteration: str
    alphabet_variant: str
    handedness_type: str
    dialect_region: str
    is_deaf_validated: bool


class SignDetailOut(SignSummaryOut):
    ipa_or_hamnosys: str
    five_params: dict[str, Any]
    geometric_rules: dict[str, Any]
    mnemonic_en: str
    mnemonic_bn: str
    deaf_validated_at: datetime | None
    model_bundle_key: str | None
    model_class_index: int | None
    media_assets: list[SignMediaOut]


class PaginatedSignsOut(Schema):
    total: int
    limit: int
    offset: int
    items: list[SignSummaryOut]


class MLModelBundleOut(Schema):
    bundle_key: str
    language_pack_code: str
    runtime: str
    tier: str
    version: str
    sha256_checksum: str
    size_bytes: int
    cdn_url: str
    label_map: dict[str, str]
    accuracy_metrics: dict[str, Any]
    dataset_license: str


Coordinate = Annotated[float, Field(ge=-10, le=10, allow_inf_nan=False)]
Landmark = Annotated[list[Coordinate], Field(min_length=3, max_length=3)]
HandPoints = Annotated[list[Landmark], Field(min_length=21, max_length=21)]


class HandSamplesIn(Schema):
    model_config = ConfigDict(extra="forbid")

    sign_id: str = Field(max_length=100)
    samples: list[HandPoints] = Field(min_length=1, max_length=100)


class SampledSignOut(Schema):
    sign_id: str
    gloss_en: str
    gloss_bn: str
    transliteration: str
    sample_count: int


class HandSampleOut(Schema):
    sign_id: str
    points: list[list[float]]


class HandSampleSetOut(Schema):
    signs: list[SampledSignOut]
    samples: list[HandSampleOut]
