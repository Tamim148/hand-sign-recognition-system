"""Public read-only curriculum, bilingual dictionary search, and browser ML bundle manifest API."""
from django.db.models import Count, Prefetch, Q
from ninja import Query, Router
from ninja.errors import HttpError

from apps.core.auth_guards import editor_auth
from apps.curriculum.models import HandSample, LanguagePack, Lesson, LessonSign, MLModelBundle, Sign, Unit
from apps.curriculum.schemas import (
    HandSampleSetOut,
    HandSamplesIn,
    LanguagePackOut,
    MLModelBundleOut,
    PaginatedSignsOut,
    SampledSignOut,
    SignDetailOut,
    UnitTreeOut,
)

curriculum_router = Router(tags=["Curriculum & Dictionary"])


@curriculum_router.get("/packs", response=list[LanguagePackOut], auth=None)
def list_language_packs(request):
    return list(LanguagePack.objects.filter(is_active=True).order_by("code"))


@curriculum_router.get("/packs/{code}/tree", response=list[UnitTreeOut], auth=None)
def get_pack_curriculum_tree(request, code: str):
    pack = LanguagePack.objects.filter(code=code.lower(), is_active=True).first()
    if not pack:
        raise HttpError(404, f"Language pack '{code}' not found.")

    lessons_qs = (
        Lesson.objects.filter(is_published=True)
        .order_by("order_index")
        .prefetch_related(
            Prefetch(
                "lesson_signs",
                queryset=LessonSign.objects.select_related("sign")
                .filter(sign__is_published=True)
                .order_by("order_index"),
            )
        )
    )
    units = (
        Unit.objects.filter(language_pack=pack, is_published=True)
        .order_by("tier", "order_index")
        .prefetch_related(Prefetch("lessons", queryset=lessons_qs))
    )

    result = []
    for unit in units:
        lesson_items = [
            {
                "id": lesson.id,
                "slug": lesson.slug,
                "order_index": lesson.order_index,
                "lesson_type": lesson.lesson_type,
                "title_en": lesson.title_en,
                "title_bn": lesson.title_bn,
                "estimated_minutes": lesson.estimated_minutes,
                "xp_reward": lesson.xp_reward,
                "is_guest_accessible": lesson.is_guest_accessible,
                "sign_ids": [ls.sign.sign_id for ls in lesson.lesson_signs.all()],
            }
            for lesson in unit.lessons.all()
        ]
        result.append(
            {
                "id": unit.id,
                "tier": unit.tier,
                "slug": unit.slug,
                "order_index": unit.order_index,
                "title_en": unit.title_en,
                "title_bn": unit.title_bn,
                "description_en": unit.description_en,
                "description_bn": unit.description_bn,
                "icon_key": unit.icon_key,
                "is_guest_accessible": unit.is_guest_accessible,
                "phase_tag": unit.phase_tag,
                "lessons": lesson_items,
            }
        )
    return result


@curriculum_router.get("/signs", response=PaginatedSignsOut, auth=None)
def search_signs(
    request,
    pack: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=80),
    category: str | None = Query(default=None),
    dialect: str | None = Query(default=None),
    alphabet_variant: str | None = Query(default=None),
    handedness: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    qs = Sign.objects.select_related("language_pack").filter(is_published=True)
    if pack:
        qs = qs.filter(language_pack__code=pack.lower())
    if category:
        qs = qs.filter(category=category)
    if dialect:
        qs = qs.filter(dialect_region__iexact=dialect)
    if alphabet_variant:
        qs = qs.filter(alphabet_variant=alphabet_variant)
    if handedness:
        qs = qs.filter(handedness_type=handedness)
    if q:
        term = q.strip()
        qs = qs.filter(
            Q(gloss_en__icontains=term)
            | Q(gloss_bn__icontains=term)
            | Q(transliteration__icontains=term)
            | Q(sign_id__icontains=term)
        )

    total = qs.count()
    page = qs.order_by("sign_id")[offset : offset + limit]
    items = [
        {
            "sign_id": s.sign_id,
            "language_pack_code": s.language_pack.code,
            "category": s.category,
            "gloss_en": s.gloss_en,
            "gloss_bn": s.gloss_bn,
            "transliteration": s.transliteration,
            "alphabet_variant": s.alphabet_variant,
            "handedness_type": s.handedness_type,
            "dialect_region": s.dialect_region,
            "is_deaf_validated": s.deaf_validated_at is not None,
        }
        for s in page
    ]
    return {"total": total, "limit": limit, "offset": offset, "items": items}


@curriculum_router.get("/signs/{sign_id}", response=SignDetailOut, auth=None)
def get_sign_detail(request, sign_id: str):
    sign = (
        Sign.objects.select_related("language_pack", "model_bundle")
        .prefetch_related("media_assets")
        .filter(sign_id=sign_id, is_published=True)
        .first()
    )
    if not sign:
        raise HttpError(404, f"Sign '{sign_id}' not found.")

    return {
        "sign_id": sign.sign_id,
        "language_pack_code": sign.language_pack.code,
        "category": sign.category,
        "gloss_en": sign.gloss_en,
        "gloss_bn": sign.gloss_bn,
        "transliteration": sign.transliteration,
        "alphabet_variant": sign.alphabet_variant,
        "handedness_type": sign.handedness_type,
        "dialect_region": sign.dialect_region,
        "is_deaf_validated": sign.deaf_validated_at is not None,
        "ipa_or_hamnosys": sign.ipa_or_hamnosys,
        "five_params": sign.five_params,
        "geometric_rules": sign.geometric_rules,
        "mnemonic_en": sign.mnemonic_en,
        "mnemonic_bn": sign.mnemonic_bn,
        "deaf_validated_at": sign.deaf_validated_at,
        "model_bundle_key": sign.model_bundle.bundle_key if sign.model_bundle else None,
        "model_class_index": sign.model_class_index,
        "media_assets": [
            {
                "asset_type": asset.asset_type,
                "cdn_url": asset.cdn_url,
                "duration_ms": asset.duration_ms,
                "size_bytes": asset.size_bytes,
                "signer_attribution": asset.signer_attribution,
                "license": asset.license,
                "is_mirrored_variant": asset.is_mirrored_variant,
            }
            for asset in sign.media_assets.all()
        ],
    }


@curriculum_router.get("/models/manifest", response=list[MLModelBundleOut], auth=None)
def get_models_manifest(request, pack: str | None = Query(default=None)):
    qs = MLModelBundle.objects.select_related("language_pack").filter(is_active=True)
    if pack:
        qs = qs.filter(language_pack__code=pack.lower())
    return [
        {
            "bundle_key": b.bundle_key,
            "language_pack_code": b.language_pack.code,
            "runtime": b.runtime,
            "tier": b.tier,
            "version": b.version,
            "sha256_checksum": b.sha256_checksum,
            "size_bytes": b.size_bytes,
            "cdn_url": b.cdn_url,
            "label_map": b.label_map,
            "accuracy_metrics": b.accuracy_metrics,
            "dataset_license": b.dataset_license,
        }
        for b in qs.order_by("bundle_key")
    ]


def _signs_with_counts():
    return Sign.objects.annotate(sample_count=Count("hand_samples"))


# shortcut: the browser downloads every sample (~1 MB for the alphabet); train and ship a model past ~20k samples.
@curriculum_router.get("/hand-samples", response=HandSampleSetOut, auth=editor_auth)
def list_hand_samples(request, pack: str = Query(default="asl")):
    samples = HandSample.objects.filter(sign__language_pack__code=pack.lower())
    return {
        "signs": list(_signs_with_counts().filter(language_pack__code=pack.lower()).order_by("sign_id")),
        "samples": [{"sign_id": s, "points": p} for s, p in samples.values_list("sign__sign_id", "points")],
    }


@curriculum_router.post("/hand-samples", response=SampledSignOut, auth=editor_auth)
def add_hand_samples(request, payload: HandSamplesIn):
    sign = Sign.objects.filter(sign_id=payload.sign_id).first()
    if not sign:
        raise HttpError(404, f"Sign '{payload.sign_id}' not found.")
    HandSample.objects.bulk_create(HandSample(sign=sign, points=points) for points in payload.samples)
    return _signs_with_counts().get(pk=sign.pk)
