# Backend Database Schema Overview (`backend_database_schema.md`) — OpenSign

> **Database Engine**: PostgreSQL 16 (Managed on **Neon Free Tier** — 1 GB storage, 100 CU-hours/mo, copy-on-write branching, \$0/month; compatible with **Supabase Free Tier** Mumbai region)
> **ORM & Persistence Layer**: **Django 5.2 LTS ORM** (`psycopg` 3) paired with native **PostgreSQL Row-Level Security (RLS)** policies for defense-in-depth tenant isolation.
> **Deep-Dive References**:
> - [Database Data Model (Conceptual & Logical)](./database/database_data_model.md)
> - [Authoritative SQL DDL & ORM/Prisma Contract](./database/database_schema_prisma_sql.md)
> - [Migrations Strategy Playbook](./database/database_migrations_strategy_playbook.md)
> - [Seed Data & Fixtures](./database/database_seed_data_fixtures.md)
> - [Row-Level Security (RLS) & RBAC Policies](./database/row_level_security_rls_policies_rbac.md)

---

## 1. Architectural Shift from GRS v1.0 to OpenSign v2.0

| Dimension | GRS v1.0 (College Prototype) | OpenSign v2.0 (Production Architecture) |
|---|---|---|
| **Engine** | Local SQLite (`db.sqlite3`) | Managed **PostgreSQL 16** (Neon Free Tier) |
| **Table Count** | 2 custom tables (`projects_user`, `projects_test`) | **16 normalized domain tables** + 1 materialized leaderboard view |
| **Primary Keys** | Auto-increment `BIGINT` (enumerable IDs) | **UUIDv7 / UUIDv4** for public entities (`users`, `signs`, `recordings`); `BIGSERIAL` for high-volume append-only logs (`fsrs_review_logs`, `security_audit_logs`) |
| **User Model** | Custom `User` bypassing Django auth (broken session & duplicate username crash) | Django `AbstractUser` (`accounts.User`) + `django-allauth` (Email + Google OAuth + RBAC `role`) |
| **Sign Identity** | Fragile string comparison against CSV rows (caused `Wish` vs `Hungry` & `Little bit` bugs) | Immutable canonical slug **`sign_id`** (e.g., `bdsl_alpha_ka`, `asl_alpha_a`) acting as single source of truth |
| **Spaced Repetition** | None (flat `Test` pass/fail log) | Full **`ts-fsrs`** state (`fsrs_cards`) + immutable review history (`fsrs_review_logs`) |
| **Biometric Privacy** | Local host script | **Zero raw webcam frames or facial coordinates in DB**; Phase 3 community clips isolated behind revocable **`record_code`** |
| **Authorization** | Manual `if not request.session.get('user_id')` checks per view | Django Ninja RBAC dependencies **+** PostgreSQL **Row-Level Security (RLS)** enforcement |

---

## 2. Master Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o{ OAUTH_IDENTITIES : links
    USERS ||--o{ FSRS_CARDS : owns
    USERS ||--o{ FSRS_REVIEW_LOGS : logs
    USERS ||--o{ PRACTICE_ATTEMPTS : performs
    USERS ||--o{ USER_LESSON_PROGRESS : tracks
    USERS ||--o{ COMMUNITY_RECORDINGS : contributes
    USERS ||--o{ COMMUNITY_REVIEWS : moderates
    USERS ||--o{ SIGNS : deaf_validates
    USERS ||--o{ SECURITY_AUDIT_LOGS : triggers

    LANGUAGE_PACKS ||--o{ UNITS : organizes
    LANGUAGE_PACKS ||--o{ SIGNS : defines
    LANGUAGE_PACKS ||--o{ ML_MODEL_BUNDLES : ships
    LANGUAGE_PACKS ||--o{ COMMUNITY_RECORDINGS : scopes

    UNITS ||--o{ LESSONS : contains
    LESSONS ||--o{ LESSON_SIGNS : maps
    SIGNS ||--o{ LESSON_SIGNS : appears_in
    LESSONS ||--o{ USER_LESSON_PROGRESS : measured_by
    LESSONS ||--o{ PRACTICE_ATTEMPTS : contextualizes

    ML_MODEL_BUNDLES ||--o{ SIGNS : classifies
    SIGNS ||--o{ SIGN_MEDIA_ASSETS : demonstrates
    SIGNS ||--o{ FSRS_CARDS : scheduled_as
    SIGNS ||--o{ PRACTICE_ATTEMPTS : evaluated_against
    SIGNS ||--o{ COMMUNITY_RECORDINGS : enriches

    FSRS_CARDS ||--o{ FSRS_REVIEW_LOGS : history
    COMMUNITY_RECORDINGS ||--o{ COMMUNITY_REVIEWS : reviewed_by
```

---

## 3. Domain Table Summary (All 16 Tables + Materialized View)

### Domain 1: Identity & Accessibility Preferences (`accounts`)
1. **`users`**: Extends Django `AbstractUser` with UUID PK, RBAC `role` (`learner`, `deaf_reviewer`, `curriculum_editor`, `admin`), `preferred_language_pack_id`, `ui_locale` (`en`/`bn`), `left_handed_mode`, `picture_first_mode`, `high_contrast_mode`, `reduced_motion_pref`, gamification counters (`current_streak_days`, `longest_streak_days`, `total_xp`), `leaderboard_opt_in`, and soft-delete marker (`deleted_at`).
2. **`oauth_identities`**: External identity links (managed via `django-allauth` `socialaccount` tables, mapped cleanly to `users.id` for Google OAuth sign-in).

### Domain 2: Modular Curriculum & ML Assets (`curriculum`)
3. **`language_packs`**: Top-level language plugins (`bdsl`, `asl`, future `isl`/`bsl`), syntax metadata (`word_order`: `SOV` vs. `TOPIC_COMMENT`), alphabet variant metadata, active status, and license.
4. **`units`**: Tiered curriculum groupings (`tier` 1–4) per language pack with bilingual titles/descriptions, ordering, icon keys, `is_guest_accessible`, and roadmap `phase_tag`.
5. **`lessons`**: Bite-sized 5-minute lessons (`alphabet`, `vocabulary`, `grammar_nmm`, `dialogue`, `review`) with XP reward and guest access flag.
6. **`signs`**: Canonical sign registry keyed by immutable `sign_id` slug. Stores English & Bangla glosses, HamNoSys/IPA notation, `alphabet_variant` (`two_handed_cdd`, `one_handed_ncse`, `asl_manual`, `none`), `handedness_type`, structured **`five_params`** JSONB, deterministic **`geometric_rules`** JSONB (for One-Fix-at-a-Time coaching), dialect region, `deaf_validated_by` educator FK, and `model_class_index`.
7. **`lesson_signs`**: Ordered many-to-many join between `lessons` and `signs` (`is_primary` flag distinguishing target vs. review signs).
8. **`sign_media_assets`**: Multi-angle video clips (`demo_front_mp4`, `demo_side_mp4`, `nmm_closeup_mp4`, `thumbnail_webp`, `gltf_3d_pose`, `onboarding_sign_mp4`) decoupled from any single CDN via `storage_provider` + `object_key` + `cdn_url` + attribution & license.
9. **`ml_model_bundles`**: Versioned browser AI model manifests (`litert_tflite`, `onnx_web`, `dtw_json`) with SHA-256 integrity checksums, CDN URLs, class-index-to-`sign_id` `label_map` JSONB, accuracy metrics, and strict dataset license tag.

### Domain 3: Adaptive Learning, FSRS & Gamification (`learning`)
10. **`fsrs_cards`**: Live spaced-repetition scheduling state per `(user_id, sign_fk, modality)` storing `due`, `stability`, `difficulty`, `elapsed_days`, `scheduled_days`, `reps`, `lapses`, `state` (`New`/`Learning`/`Review`/`Relearning`), and `last_review`.
11. **`fsrs_review_logs`**: Immutable append-only audit trail of every FSRS review (`rating` 1–4, prior/new scheduling metrics, `review_duration_ms`, `reviewed_at`) enabling future FSRS parameter optimization per user.
12. **`practice_attempts`**: Lightweight telemetry of expressive/receptive practice attempts (`mode`, `is_correct`, `confidence_score`, `parameter_scores` JSONB across the 5 linguistic parameters, `top_feedback_code`, `left_handed_used`, `inference_backend`, `latency_ms`). **Strictly zero raw video, images, or facial landmark coordinates.**
13. **`user_lesson_progress`**: Per-user lesson completion tracking (`not_started`/`in_progress`/`completed`, `best_accuracy_pct`, `xp_earned`, `completed_at`).
14. **`mv_weekly_leaderboard`** *(Materialized View)*: Pre-aggregated privacy-respecting rankings restricted strictly to users with `leaderboard_opt_in = TRUE` and `deleted_at IS NULL`, refreshed periodically via lightweight cron/background task.

### Domain 4: Community Co-Creation & Deaf Moderation (`community` — Phase 3)
15. **`community_recordings`**: Voluntary consented dialect/sign recordings tracked by human-readable revocable **`record_code`** (`OS-YYYY-XXXXXX`), `consent_version`, `consent_granted_at`, `consent_revoked_at`, optional fairness-audit `demographic_meta`, `storage_object_key`, `landmark_json_key`, `review_status`, and open license (`CC-BY-4.0`/`CC-BY-SA-4.0`/`CC0`).
16. **`community_reviews`**: Deaf peer-review verdicts (`approve`, `request_reshoot`, `reject`) linked to verified `deaf_reviewer` users with structured `five_param_notes` JSONB.

### Domain 5: Security & Compliance Audit (`audit`)
17. **`security_audit_logs`**: Append-only immutable compliance log tracking authentication anomalies, role escalations, consent grants, `Record ID` deletions, and account erasures (storing salted SHA-256 `ip_hash` instead of raw IP addresses).

---

## 4. API-to-Table Access Matrix

| Endpoint Group | Tables Read | Tables Written | Transaction / Isolation Notes |
|---|---|---|---|
| `GET /api/v1/packs/*`, `/signs/*`, `/models/*` | `language_packs`, `units`, `lessons`, `signs`, `lesson_signs`, `sign_media_assets`, `ml_model_bundles` | None | Public read-only (`is_published = TRUE`); HTTP `ETag` + CDN edge cache |
| `POST /api/v1/progress/sync-guest` | `signs`, `lessons` | `user_lesson_progress`, `fsrs_cards`, `practice_attempts`, `users` | Single atomic transaction; `ON CONFLICT DO UPDATE`; server recalculates bounded XP |
| `POST /api/v1/fsrs/review` | `fsrs_cards`, `users` | `fsrs_cards`, `fsrs_review_logs`, `users` | Single `SELECT ... FOR UPDATE` transaction prevents race conditions across devices |
| `GET /api/v1/analytics/me` | `practice_attempts`, `fsrs_cards`, `user_lesson_progress` | None | Scoped by RLS `app.current_user_id`; indexed on `(user_id, created_at DESC)` |
| `GET /api/v1/leaderboard` | `mv_weekly_leaderboard` | None | Only exposes `username`, `total_xp`, `current_streak_days` for `leaderboard_opt_in = TRUE` |
| `DELETE /api/v1/community/recordings/{record_code}` | `community_recordings` | `community_recordings`, `security_audit_logs` | Deletes object from R2/B2 storage first, then marks `revoked_deleted`, strips keys & logs audit row |

---

## 5. Free-Tier Storage Budget & Growth Projections (Neon 1 GB Cap)

| Table | Avg Row Size | Rows at 10,000 MAU | Estimated Storage |
|---|---:|---:|---:|
| `users` | ~500 B | 10,000 | ~5 MB |
| `signs` + `sign_media_assets` + `lessons` | ~2 KB | 5,000 | ~10 MB |
| `fsrs_cards` (50 signs × 2 modalities/user) | ~160 B | 1,000,000 | ~160 MB |
| `fsrs_review_logs` (90 days active) | ~120 B | 2,000,000 | ~240 MB |
| `practice_attempts` (rolling 180-day retention) | ~220 B | 1,500,000 | ~330 MB |
| `community_recordings` + `audit_logs` + indexes | — | — | ~120 MB |
| **Total Database Footprint** | — | **~4.5M rows** | **~865 MB (< 1 GB Neon Free Tier)** |

> **Zero-Cost Longevity Rule**: `practice_attempts` older than 180 days are automatically rolled up into daily user summary aggregates and pruned via a weekly free GitHub Actions maintenance job so the Neon 1 GB free tier comfortably sustains **10,000+ monthly active learners** at \$0/month.
