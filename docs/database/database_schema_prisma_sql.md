# Database Schema Specification — PostgreSQL 16 SQL DDL, Django 5.2 ORM & Prisma-Compatible Contract (`database_schema_prisma_sql.md`)

> **Stack Note**: OpenSign's backend is **Python 3.12 + Django 5.2 LTS** using **Django ORM (`psycopg` 3)** over **Neon PostgreSQL 16** (\$0/month free tier).
> - **Section 1** is the **authoritative PostgreSQL 16 SQL DDL** (enums, tables, constraints, indexes, materialized view).
> - **Section 2** defines the corresponding **Django 5.2 LTS ORM model mappings** (`backend/apps/*/models.py`).
> - **Section 3** provides an optional **Prisma-compatible schema reference** (`schema.prisma` mirror) so TypeScript tooling, ER visualizers, or future Edge workers can inspect the exact same relational contract with zero drift.

---

## 1. Authoritative PostgreSQL 16 SQL DDL

```sql
-- Extensions required on Neon / Supabase PostgreSQL 16
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";   -- Fast bilingual fuzzy dictionary search

-- ============================================================================
-- CUSTOM ENUMS
-- ============================================================================
CREATE TYPE user_role_enum AS ENUM (
    'learner', 'deaf_reviewer', 'curriculum_editor', 'admin'
);
CREATE TYPE word_order_enum AS ENUM ('SOV', 'TOPIC_COMMENT', 'SVO');
CREATE TYPE lesson_type_enum AS ENUM (
    'alphabet', 'vocabulary', 'grammar_nmm', 'dialogue', 'review'
);
CREATE TYPE sign_category_enum AS ENUM (
    'alphabet_two_hand', 'alphabet_one_hand', 'number',
    'static_word', 'dynamic_word', 'grammar_nmm', 'phrase'
);
CREATE TYPE alphabet_variant_enum AS ENUM (
    'two_handed_cdd', 'one_handed_ncse', 'asl_manual', 'none'
);
CREATE TYPE handedness_type_enum AS ENUM (
    'one_handed', 'two_handed_sym', 'two_handed_asym'
);
CREATE TYPE media_asset_type_enum AS ENUM (
    'demo_front_mp4', 'demo_side_mp4', 'nmm_closeup_mp4',
    'thumbnail_webp', 'gltf_3d_pose', 'onboarding_sign_mp4'
);
CREATE TYPE model_runtime_enum AS ENUM ('litert_tflite', 'onnx_web', 'dtw_json');
CREATE TYPE model_tier_enum AS ENUM (
    'tier_a_static', 'tier_b_sequence', 'tier_b_fingerspell', 'tier_b_dtw'
);
CREATE TYPE fsrs_modality_enum AS ENUM ('expressive_webcam', 'receptive_video');
CREATE TYPE fsrs_card_state_enum AS ENUM ('New', 'Learning', 'Review', 'Relearning');
CREATE TYPE practice_mode_enum AS ENUM (
    'guided_coach', 'timed_quiz', 'fsrs_review', 'sandbox'
);
CREATE TYPE inference_backend_enum AS ENUM ('webgpu', 'wasm', 'webnn', 'receptive_only');
CREATE TYPE lesson_progress_status_enum AS ENUM ('not_started', 'in_progress', 'completed');
CREATE TYPE recording_status_enum AS ENUM (
    'uploading', 'pending_review', 'approved', 'rejected', 'revoked_deleted'
);
CREATE TYPE review_decision_enum AS ENUM ('approve', 'request_reshoot', 'reject');

-- ============================================================================
-- 1. LANGUAGE PACKS
-- ============================================================================
CREATE TABLE language_packs (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                    VARCHAR(16) NOT NULL UNIQUE,   -- 'bdsl', 'asl', 'isl'
    name_en                 VARCHAR(120) NOT NULL,
    name_native             VARCHAR(120) NOT NULL,         -- 'বাংলা ইশারা ভাষা'
    word_order              word_order_enum NOT NULL,
    alphabet_variant_schema JSONB NOT NULL DEFAULT '{}'::jsonb,
    version                 VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    license                 VARCHAR(64) NOT NULL DEFAULT 'CC-BY-4.0',
    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. USERS (Django AbstractUser backing table: accounts_user)
-- ============================================================================
CREATE TABLE users (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username                  VARCHAR(150) NOT NULL UNIQUE,
    email                     VARCHAR(254) NOT NULL UNIQUE,
    password                  VARCHAR(128) NOT NULL,
    role                      user_role_enum NOT NULL DEFAULT 'learner',
    is_active                 BOOLEAN NOT NULL DEFAULT TRUE,
    is_staff                  BOOLEAN NOT NULL DEFAULT FALSE,
    is_superuser              BOOLEAN NOT NULL DEFAULT FALSE,
    is_email_verified         BOOLEAN NOT NULL DEFAULT FALSE,

    -- Accessibility & Learning Preferences
    preferred_language_pack_id UUID REFERENCES language_packs(id) ON DELETE SET NULL,
    ui_locale                 VARCHAR(8) NOT NULL DEFAULT 'en' CHECK (ui_locale IN ('en', 'bn')),
    left_handed_mode          BOOLEAN NOT NULL DEFAULT FALSE,
    picture_first_mode        BOOLEAN NOT NULL DEFAULT FALSE,
    high_contrast_mode        BOOLEAN NOT NULL DEFAULT FALSE,
    reduced_motion_pref       BOOLEAN NOT NULL DEFAULT FALSE,
    daily_goal_minutes        SMALLINT NOT NULL DEFAULT 5 CHECK (daily_goal_minutes BETWEEN 3 AND 60),

    -- Gamification & Privacy
    current_streak_days       INTEGER NOT NULL DEFAULT 0 CHECK (current_streak_days >= 0),
    longest_streak_days       INTEGER NOT NULL DEFAULT 0 CHECK (longest_streak_days >= 0),
    last_practice_date        DATE,
    total_xp                  INTEGER NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
    leaderboard_opt_in        BOOLEAN NOT NULL DEFAULT FALSE,

    last_login                TIMESTAMPTZ,
    date_joined               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at                TIMESTAMPTZ
);

CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_leaderboard ON users(total_xp DESC, current_streak_days DESC)
    WHERE leaderboard_opt_in = TRUE AND is_active = TRUE AND deleted_at IS NULL;

-- ============================================================================
-- 3. OAUTH IDENTITIES (Aligned with django-allauth socialaccount)
-- ============================================================================
CREATE TABLE oauth_identities (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider        VARCHAR(32) NOT NULL,           -- 'google'
    provider_uid    VARCHAR(255) NOT NULL,
    extra_data      JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider, provider_uid)
);

CREATE INDEX idx_oauth_user_id ON oauth_identities(user_id);

-- ============================================================================
-- 4. ML MODEL BUNDLES
-- ============================================================================
CREATE TABLE ml_model_bundles (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bundle_key        VARCHAR(80) NOT NULL UNIQUE,   -- 'bdsl_alpha_mlp_v1'
    language_pack_id  UUID NOT NULL REFERENCES language_packs(id) ON DELETE RESTRICT,
    runtime           model_runtime_enum NOT NULL,
    tier              model_tier_enum NOT NULL,
    version           VARCHAR(32) NOT NULL,
    sha256_checksum   CHAR(64) NOT NULL,
    size_bytes        INTEGER NOT NULL CHECK (size_bytes > 0),
    cdn_url           TEXT NOT NULL,
    label_map         JSONB NOT NULL,                -- {"0": "bdsl_alpha_o", ...}
    accuracy_metrics  JSONB NOT NULL DEFAULT '{}'::jsonb,
    dataset_license   VARCHAR(64) NOT NULL,          -- 'CC0', 'CC-BY-4.0', 'CC-BY-SA-4.0'
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ml_bundles_pack_active ON ml_model_bundles(language_pack_id, is_active);

-- ============================================================================
-- 5. UNITS & LESSONS
-- ============================================================================
CREATE TABLE units (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    language_pack_id    UUID NOT NULL REFERENCES language_packs(id) ON DELETE CASCADE,
    tier                SMALLINT NOT NULL CHECK (tier BETWEEN 1 AND 4),
    slug                VARCHAR(80) NOT NULL,
    order_index         SMALLINT NOT NULL,
    title_en            VARCHAR(160) NOT NULL,
    title_bn            VARCHAR(160) NOT NULL,
    description_en      TEXT NOT NULL DEFAULT '',
    description_bn      TEXT NOT NULL DEFAULT '',
    icon_key            VARCHAR(64) NOT NULL DEFAULT 'hand-sparkles',
    is_guest_accessible BOOLEAN NOT NULL DEFAULT FALSE,
    phase_tag           VARCHAR(16) NOT NULL DEFAULT 'phase_1',
    is_published        BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (language_pack_id, slug)
);

CREATE INDEX idx_units_pack_tier_order ON units(language_pack_id, tier, order_index);

CREATE TABLE lessons (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    unit_id             UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
    slug                VARCHAR(80) NOT NULL,
    order_index         SMALLINT NOT NULL,
    lesson_type         lesson_type_enum NOT NULL,
    title_en            VARCHAR(160) NOT NULL,
    title_bn            VARCHAR(160) NOT NULL,
    estimated_minutes   SMALLINT NOT NULL DEFAULT 5,
    xp_reward           SMALLINT NOT NULL DEFAULT 25,
    is_guest_accessible BOOLEAN NOT NULL DEFAULT FALSE,
    is_published        BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (unit_id, slug)
);

CREATE INDEX idx_lessons_unit_order ON lessons(unit_id, order_index);

-- ============================================================================
-- 6. SIGNS & LESSON_SIGNS & SIGN_MEDIA_ASSETS
-- ============================================================================
CREATE TABLE signs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sign_id           VARCHAR(100) NOT NULL UNIQUE,   -- Canonical immutable slug
    language_pack_id  UUID NOT NULL REFERENCES language_packs(id) ON DELETE RESTRICT,
    category          sign_category_enum NOT NULL,
    gloss_en          VARCHAR(120) NOT NULL,
    gloss_bn          VARCHAR(120) NOT NULL,
    transliteration   VARCHAR(120) NOT NULL DEFAULT '',
    ipa_or_hamnosys   VARCHAR(255) NOT NULL DEFAULT '',
    alphabet_variant  alphabet_variant_enum NOT NULL DEFAULT 'none',
    handedness_type   handedness_type_enum NOT NULL DEFAULT 'one_handed',
    five_params       JSONB NOT NULL DEFAULT '{}'::jsonb,
    geometric_rules   JSONB NOT NULL DEFAULT '{}'::jsonb,
    mnemonic_en       TEXT NOT NULL DEFAULT '',
    mnemonic_bn       TEXT NOT NULL DEFAULT '',
    dialect_region    VARCHAR(64) NOT NULL DEFAULT 'standard',
    deaf_validated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    deaf_validated_at TIMESTAMPTZ,
    model_bundle_id   UUID REFERENCES ml_model_bundles(id) ON DELETE SET NULL,
    model_class_index SMALLINT,
    is_published      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_signs_pack_category ON signs(language_pack_id, category) WHERE is_published = TRUE;
CREATE INDEX idx_signs_gloss_en_trgm ON signs USING GIN (gloss_en gin_trgm_ops);
CREATE INDEX idx_signs_gloss_bn_trgm ON signs USING GIN (gloss_bn gin_trgm_ops);

CREATE TABLE lesson_signs (
    lesson_id   UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    sign_fk     UUID NOT NULL REFERENCES signs(id) ON DELETE CASCADE,
    order_index SMALLINT NOT NULL DEFAULT 0,
    is_primary  BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (lesson_id, sign_fk)
);

CREATE TABLE sign_media_assets (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sign_fk            UUID NOT NULL REFERENCES signs(id) ON DELETE CASCADE,
    asset_type         media_asset_type_enum NOT NULL,
    storage_provider   VARCHAR(32) NOT NULL DEFAULT 'r2',  -- 'r2','b2','hf_cdn','supabase'
    object_key         TEXT NOT NULL,
    cdn_url            TEXT NOT NULL,
    duration_ms        INTEGER,
    size_bytes         INTEGER,
    signer_attribution VARCHAR(160) NOT NULL DEFAULT 'OpenSign Deaf Advisory Team',
    license            VARCHAR(64) NOT NULL DEFAULT 'CC-BY-4.0',
    is_mirrored_variant BOOLEAN NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sign_media_sign_type ON sign_media_assets(sign_fk, asset_type);

-- ============================================================================
-- 7. FSRS SPACED REPETITION (Aligned with ts-fsrs)
-- ============================================================================
CREATE TABLE fsrs_cards (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sign_fk         UUID NOT NULL REFERENCES signs(id) ON DELETE CASCADE,
    modality        fsrs_modality_enum NOT NULL,
    due             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    stability       REAL NOT NULL DEFAULT 0.0,
    difficulty      REAL NOT NULL DEFAULT 0.0,
    elapsed_days    INTEGER NOT NULL DEFAULT 0,
    scheduled_days  INTEGER NOT NULL DEFAULT 0,
    reps            INTEGER NOT NULL DEFAULT 0,
    lapses          INTEGER NOT NULL DEFAULT 0,
    state           fsrs_card_state_enum NOT NULL DEFAULT 'New',
    last_review     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, sign_fk, modality)
);

CREATE INDEX idx_fsrs_cards_user_due ON fsrs_cards(user_id, due);

CREATE TABLE fsrs_review_logs (
    id                BIGSERIAL PRIMARY KEY,
    card_id           UUID NOT NULL REFERENCES fsrs_cards(id) ON DELETE CASCADE,
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating            SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 4), -- 1:Again,2:Hard,3:Good,4:Easy
    state             fsrs_card_state_enum NOT NULL,
    due               TIMESTAMPTZ NOT NULL,
    stability         REAL NOT NULL,
    difficulty        REAL NOT NULL,
    elapsed_days      INTEGER NOT NULL,
    last_elapsed_days INTEGER NOT NULL,
    scheduled_days    INTEGER NOT NULL,
    review_duration_ms INTEGER,
    reviewed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_fsrs_revlogs_card ON fsrs_review_logs(card_id, reviewed_at DESC);
CREATE INDEX idx_fsrs_revlogs_user_date ON fsrs_review_logs(user_id, reviewed_at DESC);

-- ============================================================================
-- 8. PRACTICE ATTEMPTS & LESSON PROGRESS (Zero Biometric Storage!)
-- ============================================================================
CREATE TABLE practice_attempts (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sign_fk           UUID NOT NULL REFERENCES signs(id) ON DELETE CASCADE,
    lesson_id         UUID REFERENCES lessons(id) ON DELETE SET NULL,
    mode              practice_mode_enum NOT NULL,
    is_correct        BOOLEAN NOT NULL,
    confidence_score  REAL CHECK (confidence_score >= 0.0 AND confidence_score <= 1.0),
    parameter_scores  JSONB NOT NULL DEFAULT '{}'::jsonb,
    top_feedback_code VARCHAR(64),
    left_handed_used  BOOLEAN NOT NULL DEFAULT FALSE,
    inference_backend inference_backend_enum NOT NULL DEFAULT 'wasm',
    latency_ms        INTEGER CHECK (latency_ms >= 0),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_attempts_user_created ON practice_attempts(user_id, created_at DESC);
CREATE INDEX idx_attempts_sign_correct ON practice_attempts(sign_fk, is_correct);

CREATE TABLE user_lesson_progress (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id         UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    status            lesson_progress_status_enum NOT NULL DEFAULT 'not_started',
    best_accuracy_pct REAL NOT NULL DEFAULT 0.0 CHECK (best_accuracy_pct BETWEEN 0.0 AND 100.0),
    xp_earned         INTEGER NOT NULL DEFAULT 0,
    completed_at      TIMESTAMPTZ,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, lesson_id)
);

-- ============================================================================
-- 9. COMMUNITY CO-CREATION & DEAF PEER REVIEW (Phase 3)
-- ============================================================================
CREATE TABLE community_recordings (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    record_code        VARCHAR(24) NOT NULL UNIQUE,   -- 'OS-2026-8F4K2A' (Revocable Record ID)
    contributor_id     UUID REFERENCES users(id) ON DELETE SET NULL,
    language_pack_id   UUID NOT NULL REFERENCES language_packs(id) ON DELETE RESTRICT,
    sign_fk            UUID REFERENCES signs(id) ON DELETE SET NULL,
    proposed_gloss_en  VARCHAR(120) NOT NULL DEFAULT '',
    proposed_gloss_bn  VARCHAR(120) NOT NULL DEFAULT '',
    dialect_region     VARCHAR(64) NOT NULL DEFAULT 'dhaka',
    storage_provider   VARCHAR(32) NOT NULL DEFAULT 'r2',
    storage_object_key TEXT,
    landmark_json_key  TEXT,
    consent_version    VARCHAR(32) NOT NULL,          -- 'COAAST-v1.0'
    consent_granted_at TIMESTAMPTZ NOT NULL,
    consent_revoked_at TIMESTAMPTZ,
    demographic_meta   JSONB,                         -- Optional bias-audit metadata
    review_status      recording_status_enum NOT NULL DEFAULT 'uploading',
    license            VARCHAR(32) NOT NULL DEFAULT 'CC-BY-4.0' CHECK (license IN ('CC-BY-4.0', 'CC-BY-SA-4.0', 'CC0')),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_recordings_status_pack ON community_recordings(review_status, language_pack_id);
CREATE INDEX idx_recordings_contributor ON community_recordings(contributor_id) WHERE contributor_id IS NOT NULL;

CREATE TABLE community_reviews (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recording_id     UUID NOT NULL REFERENCES community_recordings(id) ON DELETE CASCADE,
    reviewer_id      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    decision         review_decision_enum NOT NULL,
    five_param_notes JSONB NOT NULL DEFAULT '{}'::jsonb,
    comment          TEXT NOT NULL DEFAULT '',
    reviewed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_community_reviews_rec ON community_reviews(recording_id);

-- ============================================================================
-- 10. IMMUTABLE SECURITY AUDIT LOGS
-- ============================================================================
CREATE TABLE security_audit_logs (
    id               BIGSERIAL PRIMARY KEY,
    actor_id         UUID REFERENCES users(id) ON DELETE SET NULL,
    event_type       VARCHAR(64) NOT NULL,  -- 'AUTH_FAIL','ROLE_CHANGE','CONSENT_GRANT','RECORD_ERASE'
    resource_type    VARCHAR(64) NOT NULL,
    resource_id      VARCHAR(128) NOT NULL,
    ip_hash          CHAR(64),              -- HMAC-SHA256(ip, server_salt); never raw IP
    user_agent_trunc VARCHAR(160),
    metadata         JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_event_time ON security_audit_logs(event_type, created_at DESC);
CREATE INDEX idx_audit_actor_time ON security_audit_logs(actor_id, created_at DESC);

-- ============================================================================
-- 11. PRIVACY-SAFE LEADERBOARD MATERIALIZED VIEW
-- ============================================================================
CREATE MATERIALIZED VIEW mv_weekly_leaderboard AS
SELECT
    u.id AS user_id,
    u.username,
    u.preferred_language_pack_id,
    u.total_xp,
    u.current_streak_days,
    COALESCE(SUM(ulp.xp_earned) FILTER (WHERE ulp.updated_at >= NOW() - INTERVAL '7 days'), 0) AS weekly_xp,
    RANK() OVER (ORDER BY u.total_xp DESC, u.current_streak_days DESC) AS all_time_rank
FROM users u
LEFT JOIN user_lesson_progress ulp ON ulp.user_id = u.id
WHERE u.leaderboard_opt_in = TRUE
  AND u.is_active = TRUE
  AND u.deleted_at IS NULL
GROUP BY u.id;

CREATE UNIQUE INDEX idx_mv_leaderboard_user ON mv_weekly_leaderboard(user_id);
```

---

## 2. Django 5.2 LTS ORM Model Structure (`backend/apps/`)

Key Django implementation conventions ensuring exact parity with the SQL DDL above:
- **`accounts/models.py`**: `class User(AbstractUser)` sets `db_table = "users"`, `id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)`, `email = models.EmailField(unique=True)`, `USERNAME_FIELD = "email"`, `REQUIRED_FIELDS = ["username"]`.
- **PostgreSQL Native Types**: Use `models.JSONField`, `models.TextChoices`, `models.Index`, `models.CheckConstraint(condition=...)` (Django 5.2 syntax — replacing deprecated `check=`), and `models.UniqueConstraint`.
- **No `index_together`**: Strictly use `Meta.indexes` (Django 5.1+ removed `index_together`).
- **Atomic FSRS Updates (`learning/services.py`)**:
  ```python
  with transaction.atomic():
      card = FSRSCard.objects.select_for_update().get(id=card_id, user_id=user.id)
      # Update card scheduling fields and create FSRSReviewLog row atomically
  ```

---

## 3. Prisma-Compatible Schema Mirror (Cross-Tooling Reference)

*(Non-authoritative mirror for TypeScript codegen, visual ERD tools, or if a future Edge worker inspects PostgreSQL read replicas.)*

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id                  String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  username            String    @unique @db.VarChar(150)
  email               String    @unique @db.VarChar(254)
  role                String    @default("learner")
  uiLocale            String    @default("en") @map("ui_locale")
  leftHandedMode      Boolean   @default(false) @map("left_handed_mode")
  pictureFirstMode    Boolean   @default(false) @map("picture_first_mode")
  currentStreakDays   Int       @default(0) @map("current_streak_days")
  totalXp             Int       @default(0) @map("total_xp")
  leaderboardOptIn    Boolean   @default(false) @map("leaderboard_opt_in")
  fsrsCards           FSRSCard[]
  attempts            PracticeAttempt[]
  lessonProgress      UserLessonProgress[]
  recordings          CommunityRecording[]
  @@map("users")
}

model Sign {
  id                  String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  signId              String    @unique @map("sign_id") @db.VarChar(100)
  glossEn             String    @map("gloss_en") @db.VarChar(120)
  glossBn             String    @map("gloss_bn") @db.VarChar(120)
  fiveParams          Json      @default("{}") @map("five_params")
  geometricRules      Json      @default("{}") @map("geometric_rules")
  isPublished         Boolean   @default(false) @map("is_published")
  @@map("signs")
}

model FSRSCard {
  id                  String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId              String    @map("user_id") @db.Uuid
  signFk              String    @map("sign_fk") @db.Uuid
  modality            String
  due                 DateTime
  stability           Float
  difficulty          Float
  elapsedDays         Int       @map("elapsed_days")
  scheduledDays       Int       @map("scheduled_days")
  reps                Int
  lapses              Int
  state               String
  lastReview          DateTime? @map("last_review")
  user                User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@unique([userId, signFk, modality])
  @@map("fsrs_cards")
}
```
