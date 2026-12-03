# Database Seed Data & Fixtures Specification (`database_seed_data_fixtures.md`) — OpenSign

> **Purpose**: Deterministic, idempotent seed datasets for local development, automated CI tests (`pytest`), staging demos, and production initial bootstrap across **BdSL + ASL** tracks.
> **Related Docs**: [SQL & ORM Schema](./database_schema_prisma_sql.md) · [Data Model](./database_data_model.md) · [RLS Policies](./row_level_security_rls_policies_rbac.md)

---

## 1. Idempotency & Security Rules for Seeds

1. **Idempotent Management Commands (Never Raw Duplicate Inserts)**: All seed loaders run via `python manage.py seed_opensign --env=<dev|ci|prod>` using `update_or_create()` keyed by immutable natural keys (`code`, `sign_id`, `slug`, `bundle_key`, `username`). Running the seed script 10 times produces the exact same database state.
2. **Zero Hardcoded Real Passwords in Production Seeds**:
   - Development/CI test users (`learner@test.opensign.local`, `reviewer@test.opensign.local`, etc.) are seeded **only** when `--env=dev` or `--env=ci` AND `settings.DEBUG is True` (guarded by an explicit `RuntimeError` if invoked in production).
   - Production admin account is created interactively via `createsuperuser` or one-time bootstrap environment variable rotated immediately.
3. **Zero Placeholder/Garbage Copy**: All seeded signs carry authentic bilingual English + Bangla glosses and Deaf-reviewed instructional templates (permanently replacing GRS v1.0's `<p>kjef</p>` and *Mission: Impossible* text).

---

## 2. Production Bootstrap Seeds (`--env=prod` — Curriculum & Model Manifests)

### 2.1 Language Packs (`language_packs`)

| `code` | `name_en` | `name_native` | `word_order` | `alphabet_variant_schema` |
|---|---|---|---|---|
| `bdsl` | Bangla Sign Language (BdSL) | বাংলা ইশারা ভাষা | `SOV` | `{"variants": ["two_handed_cdd", "one_handed_ncse"], "default": "two_handed_cdd", "numerals": 10}` |
| `asl` | American Sign Language (ASL) | American Sign Language | `TOPIC_COMMENT` | `{"variants": ["asl_manual"], "default": "asl_manual", "motion_letters": ["asl_alpha_j", "asl_alpha_z"], "numerals": 10}` |

### 2.2 Tiered Curriculum Skeleton (`units` & `lessons`)

| Language Pack | Tier | Unit `slug` | Title (EN / BN) | Guest Access? | Phase |
|---|---:|---|---|---|
| `bdsl` | 1 | `bdsl-t1-vowels` | BdSL Vowels (স্বরবর্ণ — 6 Signs) | **Yes (Lesson 1)** | Phase 1 |
| `bdsl` | 1 | `bdsl-t1-consonants-1` | BdSL Consonants Part 1 (ব্যঞ্জনবর্ণ ১) | No | Phase 1 |
| `bdsl` | 1 | `bdsl-t1-numbers` | BdSL Numbers 0–9 (সংখ্যা) | No | Phase 1 |
| `bdsl` | 2 | `bdsl-t2-greetings` | Everyday Greetings (অভিবাদন) | No | Phase 2 |
| `bdsl` | 2 | `bdsl-t2-family-food` | Family & Food (পরিবার ও খাবার) | No | Phase 2 |
| `bdsl` | 3 | `bdsl-t3-sov-negation` | BdSL SOV Order & Head-Shake Negation | No | Phase 2 |
| `bdsl` | 4 | `bdsl-t4-dialogues` | Real Dhaka & Regional Dialogues | No | Phase 3 |
| `asl` | 1 | `asl-t1-alphabet-az` | ASL Alphabet A–Z (incl. J & Z) | **Yes (Lesson 1: A–E)** | Phase 1 |
| `asl` | 1 | `asl-t1-numbers` | ASL Numbers 0–10 | No | Phase 1 |
| `asl` | 2 | `asl-t2-greetings` | Everyday Greetings & Introductions | No | Phase 2 |
| `asl` | 3 | `asl-t3-nmm-questions` | Facial Grammar: Yes/No & WH-Questions | No | Phase 2 |
| `asl` | 4 | `asl-t4-fingerspell-speed` | Receptive Immersion & Speed Spelling | No | Phase 3 |

### 2.3 Canonical Sign Seeds (`signs` — Sample Records)

```json
[
  {
    "sign_id": "bdsl_alpha_o",
    "language_pack": "bdsl",
    "category": "alphabet_two_hand",
    "gloss_en": "Bangla Vowel O (অ)",
    "gloss_bn": "অ",
    "transliteration": "o / aw",
    "alphabet_variant": "two_handed_cdd",
    "handedness_type": "two_handed_asym",
    "dialect_region": "standard",
    "five_params": {
      "handshape": {"en": "CDD standard two-handed vowel configuration", "bn": "সিডিডি মানক দুই হাতের স্বরবর্ণ আকৃতি"},
      "orientation": {"en": "Palms angled comfortably toward viewer", "bn": "হাতের তালু দর্শকের দিকে"},
      "location": {"en": "Neutral chest signing space", "bn": "বুকের সামনে সাধারণ ইশারা ক্ষেত্র"},
      "movement": {"en": "Static hold (600ms)", "bn": "স্থির অবস্থান (৬০০ মি.সে.)"},
      "nmm_rules": {"required": false, "eyebrows": "neutral"}
    },
    "mnemonic_en": "Hold clearly at chest height with both hands visible inside the studio frame.",
    "mnemonic_bn": "উভয় হাত বুকের উচ্চতায় ক্যামেরার ফ্রেমের ভেতর স্পষ্টভাবে ধরুন।"
  },
  {
    "sign_id": "asl_alpha_a",
    "language_pack": "asl",
    "category": "alphabet_one_hand",
    "gloss_en": "Letter A",
    "gloss_bn": "ইংরেজি বর্ণ A",
    "transliteration": "A",
    "alphabet_variant": "asl_manual",
    "handedness_type": "one_handed",
    "dialect_region": "standard",
    "geometric_rules": {
      "schema_version": 1,
      "handedness_required": 1,
      "dwell_ms": 600,
      "finger_flexion_deg": {
        "thumb": {"min": 0, "max": 35, "fix_code": "THUMB_ALONGSIDE_INDEX"},
        "index": {"min": 145, "max": 180, "fix_code": "CURL_INDEX_TIGHT"},
        "middle": {"min": 145, "max": 180, "fix_code": "CURL_MIDDLE_TIGHT"},
        "ring": {"min": 145, "max": 180, "fix_code": "CURL_RING_TIGHT"},
        "pinky": {"min": 145, "max": 180, "fix_code": "CURL_PINKY_TIGHT"}
      },
      "palm_normal_target": {"axis": "z_outward", "tolerance_deg": 35, "fix_code": "TURN_PALM_FORWARD"}
    }
  },
  {
    "sign_id": "bdsl_word_dhonnobad",
    "language_pack": "bdsl",
    "category": "dynamic_word",
    "gloss_en": "Thank You",
    "gloss_bn": "ধন্যবাদ",
    "transliteration": "dhonnobad",
    "alphabet_variant": "none",
    "handedness_type": "one_handed",
    "dialect_region": "standard"
  }
]
```

### 2.4 ML Model Bundle Manifest Seed (`ml_model_bundles`)
- `bdsl_alpha_mlp_v1`: Runtime `litert_tflite`, Tier `tier_a_static`, License `CC0` (trained on **BdSL47** + **Ishara-Lipi CC BY 4.0**), SHA-256 checksum verified on load.
- `asl_alpha_mlp_v1`: Runtime `litert_tflite`, Tier `tier_a_static`, License `Apache-2.0`.
- `bdsl_spoter_unit1_v1` *(Phase 2)*: Runtime `onnx_web`, Tier `tier_b_sequence`, License `CC-BY-SA-4.0` (trained on **SignBD-Word**).

---

## 3. Development & CI Test Fixtures (`--env=dev|ci` Only)

### 3.1 Synthetic Role Accounts (For RBAC & RLS Testing)

| Email | Username | Role | Preferences / Purpose |
|---|---|---|---|
| `learner_a@test.opensign.local` | `anika_bdsl` | `learner` | `ui_locale='bn'`, `left_handed_mode=False`, `leaderboard_opt_in=True`, 5 due FSRS cards |
| `learner_b@test.opensign.local` | `rafi_left` | `learner` | `ui_locale='en'`, `left_handed_mode=True`, `leaderboard_opt_in=False` (RLS cross-tenant isolation target!) |
| `dhh_child@test.opensign.local` | `maya_visual` | `learner` | `picture_first_mode=True`, `high_contrast_mode=True` |
| `reviewer@test.opensign.local` | `deaf_educator_1` | `deaf_reviewer` | Verified Deaf reviewer testing `/moderate` approval & reshoot flows |
| `editor@test.opensign.local` | `curriculum_lead` | `curriculum_editor` | Manages Language Packs & sign metadata |
| `admin@test.opensign.local` | `opensign_admin` | `admin` | Full admin + audit log verification |

### 3.2 Synthetic Learning & Community Fixtures (`ci_fixtures.json`)
- **FSRS Cards**: Pre-seeded across all 4 states (`New`, `Learning`, `Review`, `Relearning`), including overdue (`due = NOW() - 2 days`) and future (`due = NOW() + 14 days`) cards for deterministic FSRS queue sorting tests.
- **Practice Attempts**: 40 synthetic attempts spanning `webgpu`, `wasm`, and `receptive_only` backends with varied `parameter_scores` JSONB to verify Recharts analytics aggregation without running a webcam.
- **Community Recordings (Phase 3 Tests)**: 3 synthetic placeholder recordings (`OS-2026-TEST01` pending, `OS-2026-TEST02` approved, `OS-2026-TEST03` revoked) verifying Record ID erasure and reviewer RBAC isolation.
- **Synthetic Landmark Fixtures (`frontend/src/test/fixtures/landmarks/`)**: JSON captures of 21×2 hand landmarks + 52 ARKit blendshapes for valid `ASL-A`, bad-thumb `ASL-A` (verifies `THUMB_ALONGSIDE_INDEX` one-fix output), left-handed mirrored `ASL-A`, and raised-eyebrow Yes/No NMM drills.
