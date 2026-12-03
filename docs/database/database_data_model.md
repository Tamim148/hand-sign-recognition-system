# Database Data Model (`database_data_model.md`) — OpenSign

> **Purpose**: Conceptual and logical data model defining OpenSign's entities, cardinality, domain invariants, JSONB contracts, retention policies, and anti-patterns.
> **Related Docs**: [SQL & ORM Schema](./database_schema_prisma_sql.md) · [Migrations Playbook](./database_migrations_strategy_playbook.md) · [Seed Fixtures](./database_seed_data_fixtures.md) · [RLS & RBAC Policies](./row_level_security_rls_policies_rbac.md) · [Backend DB Overview](../backend_database_schema.md)

---

## 1. Domain Modeling Principles

1. **Canonical Sign Slug (`sign_id`) as Universal Key**: Every sign across the PostgreSQL database, Cloudflare R2 media objects, `.tflite`/`.onnx` model label maps, FSRS cards, and frontend routes shares one immutable slug (e.g., `bdsl_alpha_ka`, `asl_alpha_a`, `bdsl_word_dhonnobad`). Display names (`gloss_en`, `gloss_bn`) can be refined without breaking history or classifiers.
2. **Zero Biometric Storage in Practice Tables**: Live webcam frames, snapshots, and raw facial mesh arrays are **never** stored in `practice_attempts` or any learner table. Only numeric aggregate scores (`confidence_score`, `parameter_scores`) and error codes (`top_feedback_code`) are persisted.
3. **Strict Consent Isolation for Community Data**: Voluntary Phase 3 dataset contributions live in a dedicated `community_recordings` domain governed by `consent_version`, `consent_granted_at`, and a revocable human-readable `record_code` (`OS-YYYY-XXXXXX`) that enables instant cascading deletion.
4. **Immutable Audit & Review Trails**: Both `fsrs_review_logs` (needed for FSRS parameter personalization) and `security_audit_logs` (needed for incident forensics and COAAST deletion proof) are append-only.
5. **Dual-Script Bilingual First**: Every user-facing curriculum entity (`units`, `lessons`, `signs`) natively stores paired English (`*_en`) and Bangla (`*_bn`) text columns rather than relying on fragile runtime machine translation.

---

## 2. Conceptual Bounded Contexts & Entity Catalog

### Context A: Identity & Accessibility (`accounts`)
- **`users`**: One row per registered individual. Stores authentication credentials (handled by Django `AbstractUser` with Argon2id/PBKDF2), authorization `role`, accessibility preferences (`left_handed_mode`, `picture_first_mode`, `high_contrast_mode`, `reduced_motion_pref`), active `preferred_language_pack_id`, gamification counters (`current_streak_days`, `longest_streak_days`, `total_xp`), privacy opt-in (`leaderboard_opt_in`), and soft-delete marker (`deleted_at`).
- **`oauth_identities`**: Zero-to-many external OAuth links per user (`google` provider managed via `django-allauth`).

### Context B: Modular Curriculum & ML Registry (`curriculum`)
- **`language_packs`**: Plug-in root for each sign language (`bdsl`, `asl`, future `isl`, `bsl`). Defines linguistic word-order (`SOV`, `TOPIC_COMMENT`, `SVO`) and supported alphabet variant schemas.
- **`units`**: Ordered thematic groups spanning **4 Pedagogical Tiers**:
  - `Tier 1`: Foundations, Alphabets & Numbers
  - `Tier 2`: Themed Everyday Vocabulary
  - `Tier 3`: Grammar, Signing Space & Non-Manual Markers (NMMs)
  - `Tier 4`: Receptive Immersion & Multi-Signer Dialogues
- **`lessons`**: 5-minute bite-sized instructional modules belonging to one `unit`.
- **`signs`**: Core linguistic dictionary entry linked to one `language_pack`, one optional `ml_model_bundles` record, and one validating Deaf educator (`deaf_validated_by`).
- **`lesson_signs`**: Ordered join entity allowing a sign to be taught as a primary item in one lesson (`is_primary = true`) and reinforced in later review/dialogue lessons (`is_primary = false`).
- **`sign_media_assets`**: Multi-angle video and 3D pose media (`demo_front_mp4`, `demo_side_mp4`, `nmm_closeup_mp4`, `thumbnail_webp`, `gltf_3d_pose`, `onboarding_sign_mp4`) decoupled from any single storage provider.
- **`ml_model_bundles`**: Immutable versioned browser model manifests (`.tflite`, `.onnx`, or DTW JSON) including SHA-256 checksums and dataset license provenance.

### Context C: Adaptive Spaced Repetition & Analytics (`learning`)
- **`fsrs_cards`**: Live scheduling memory card unique per `(user_id, sign_fk, modality)` where `modality` is either `expressive_webcam` (sign production) or `receptive_video` (sign comprehension).
- **`fsrs_review_logs`**: Historical record of every graded FSRS review (`rating` 1–4: `Again`, `Hard`, `Good`, `Easy`) matching `ts-fsrs` Revlog semantics.
- **`practice_attempts`**: Per-attempt practice/quiz telemetry capturing mode, correctness, inference backend (`webgpu`/`wasm`/`webnn`), latency, 5-parameter breakdown scores, and the single coaching tip shown.
- **`user_lesson_progress`**: Per-user completion state, best accuracy percentage, and XP earned per lesson.

### Context D: Participatory Dataset & Deaf Peer Review (`community` — Phase 3)
- **`community_recordings`**: Voluntary video + landmark recording submitted under COAAST consent, indexed by revocable `record_code`.
- **`community_reviews`**: Structured Deaf peer-review verdict (`approve`, `request_reshoot`, `reject`) evaluating all 5 parameters before publication.

### Context E: Compliance & Security Forensics (`audit`)
- **`security_audit_logs`**: Append-only event stream recording logins, failures, role changes, consent grants, `Record ID` deletions, and account erasures.

---

## 3. Authoritative JSONB Schema Contracts

Structured JSONB fields are validated via **Pydantic v2** schemas in Django Ninja before write:

### 3.1 `signs.five_params` (Linguistic Anatomy)
```json
{
  "handshape": { "en": "Flat B-hand, fingers together", "bn": "সমতল হাত, আঙুল একসাথে" },
  "orientation": { "en": "Palm facing inward toward chin", "bn": "তালু চিবুকের দিকে মুখ করা" },
  "location": { "en": "Chin moving forward to neutral space", "bn": "চিবুক থেকে সামনের দিকে" },
  "movement": { "en": "Single smooth arc outward", "bn": "সামনে মসৃণ অর্ধবৃত্তাকার গতি" },
  "nmm_rules": {
    "required": false,
    "eyebrows": "neutral",
    "head_motion": "slight_nod",
    "mouthing": "optional_thank_you"
  }
}
```

### 3.2 `signs.geometric_rules` (Deterministic One-Fix-at-a-Time Engine)
```json
{
  "schema_version": 1,
  "handedness_required": 1,
  "dwell_ms": 600,
  "finger_flexion_deg": {
    "thumb":  { "min": 0,   "max": 35,  "fix_code": "EXTEND_THUMB" },
    "index":  { "min": 140, "max": 180, "fix_code": "CURL_INDEX" },
    "middle": { "min": 140, "max": 180, "fix_code": "CURL_MIDDLE" },
    "ring":   { "min": 140, "max": 180, "fix_code": "CURL_RING" },
    "pinky":  { "min": 140, "max": 180, "fix_code": "CURL_PINKY" }
  },
  "palm_normal_target": { "axis": "z_outward", "tolerance_deg": 35, "fix_code": "TURN_PALM_OUT" },
  "body_location_zone": { "anchor": "neutral_chest", "max_dist_norm": 0.45, "fix_code": "RAISE_HAND_TO_CHEST" },
  "nmm_blendshapes": [
    { "category": "browInnerUp", "op": ">=", "threshold": 0.45, "fix_code": "RAISE_EYEBROWS_YN" }
  ]
}
```

### 3.3 `practice_attempts.parameter_scores`
```json
{
  "handshape": 0.94,
  "orientation": 0.88,
  "location": 0.91,
  "movement": 0.85,
  "nmm": null
}
```
*(Values range `0.00–1.00`, or `null` when a parameter is not active in Phase 1 static drills.)*

### 3.4 `community_recordings.demographic_meta` *(Strictly Optional & Opt-In)*
```json
{
  "fitzpatrick_skin_tone_group": "IV",
  "age_bracket": "18-29",
  "signer_fluency": "native_deaf",
  "recording_lighting": "indoor_natural"
}
```
*(Used exclusively for aggregate dataset bias auditing—never displayed publicly or used for profiling.)*

---

## 4. Data Integrity, Cardinality & Lifecycle Rules

| Relationship / Rule | Cardinality & Constraint | Enforcement Layer |
|---|---|---|
| `users` → `fsrs_cards` | `1 : N`, `UNIQUE(user_id, sign_fk, modality)`, `ON DELETE CASCADE` | PostgreSQL Unique & FK constraints |
| `fsrs_cards` → `fsrs_review_logs` | `1 : N`, `ON DELETE CASCADE`; updated atomically in one transaction | Django `transaction.atomic()` + `SELECT FOR UPDATE` |
| `signs` → `deaf_validated_by` | `N : 1`, `ON DELETE SET NULL`; publishing requires `deaf_validated_at IS NOT NULL` for Phase 2+ units | PostgreSQL `CHECK` + Django admin/API validation |
| `community_recordings` deletion | Revoking `record_code` deletes storage object first, sets `review_status = 'revoked_deleted'`, nulls `storage_object_key`, `landmark_json_key`, `contributor_id`, `demographic_meta`, sets `consent_revoked_at = NOW()` | Service transaction + `security_audit_logs` |
| `practice_attempts` retention | Rolling **180-day** raw retention; older rows summarized into user stats and pruned to stay within Neon's 1 GB free tier | Weekly GitHub Actions maintenance script |
| Leaderboard visibility | Strictly excludes `leaderboard_opt_in = FALSE`, `is_active = FALSE`, and `deleted_at IS NOT NULL` | Materialized View `WHERE` predicate + RLS |
