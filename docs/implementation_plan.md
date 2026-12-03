# Master Implementation Plan (`implementation_plan.md`) — OpenSign (24-Week Execution Blueprint)

> **Purpose**: Actionable, milestone-gated, **\$0/month free-tier engineering execution plan** transforming GRS v1.0 into **OpenSign (BdSL + ASL Open Sign Language Academy)** across four phases (24 weeks).
> **Companion Specifications**:
> - Product & UX: [PRD](./product_requirements_document_prd.md) · [App Flow](./application_flow_app_flow.md) · [UI/UX Design Spec](./ui_ux_design_specification_opensign.md)
> - Architecture & Backend: [TRD](./technical_requirements_document_trd.md) · [Backend DB Schema](./backend_database_schema.md)
> - Database Suite: [Data Model](./database/database_data_model.md) · [SQL/ORM Schema](./database/database_schema_prisma_sql.md) · [Migrations Playbook](./database/database_migrations_strategy_playbook.md) · [Seed Fixtures](./database/database_seed_data_fixtures.md) · [RLS & RBAC](./database/row_level_security_rls_policies_rbac.md)
> - Security Suite: [App Security](./security/application_security_architecture_standards.md) · [Auth & AuthZ](./security/authentication_authorization_specification.md) · [Data Privacy](./security/data_security_privacy_specification.md) · [\$0 Pre-Ship Checklist](./security/pre_ship_security_checklist_0_free_tooling.md) · [STRIDE Threat Model](./security/stride_threat_model.md)

---

## 1. Repository & Workspace Target Layout

```text
opensign/
├── backend/                          # Python 3.12 + Django 5.2 LTS + Django Ninja
│   ├── config/                       # settings/ (base, dev, prod), urls.py, wsgi.py
│   ├── apps/
│   │   ├── accounts/                 # AbstractUser (UUID), django-allauth, preferences, RBAC
│   │   ├── core/                     # PostgresRLSContextMiddleware, adapters (Storage, Email, Translation)
│   │   ├── curriculum/               # LanguagePack, Unit, Lesson, Sign, SignMediaAsset, MLModelBundle
│   │   ├── learning/                 # FSRSCard, FSRSReviewLog, PracticeAttempt, Progress, Leaderboard
│   │   ├── community/                # Phase 3: CommunityRecording (COAAST + Record ID), CommunityReview
│   │   └── audit/                    # Append-only SecurityAuditLog
│   ├── requirements.txt              # Pinned with hashes
│   └── Dockerfile                    # Multi-stage non-root python:3.12-slim (<180 MB)
├── frontend/                         # Vite + React 19 + TypeScript PWA
│   ├── src/
│   │   ├── styles/                   # tokens.css (GRS Indigo/Lilac + Dark Studio), base.css (mobile-native)
│   │   ├── workers/                  # vision.worker.ts (MediaPipe + LiteRT.js / ONNX + bitmap.close())
│   │   ├── modules/                  # Deep modules: SignClassifierAdapter, GeometricCoachEngine, OfflineStore
│   │   ├── components/               # Base UI primitives, Sonner, NumberFlow, Recharts, lazy Three.js
│   │   └── routes/                   # /, /onboarding, /learn, /review, /dictionary, /sandbox, /contribute, /moderate
│   ├── public/_headers               # Cloudflare Workers CSP, HSTS, Permissions-Policy, COOP/COEP
│   └── tests/e2e/                    # Playwright privacy-zero-upload & axe-core WCAG 2.2 AA
├── ml/                               # Reproducible Python training & export notebooks/scripts (Colab/Kaggle Free GPU)
│   ├── datasets/                     # Download & license-verification scripts (BdSL47, Ishara-Lipi, SignBD-Word)
│   ├── train_tier_a_alphabet.py      # 3D landmark MLP + angle rules -> .tflite + SHA-256 manifest
│   └── train_tier_b_spoter.py        # BdSL-SPOTER / SLRT+RQE -> .onnx + SHA-256 manifest
├── docs/                             # These 16 authoritative specifications
└── .github/workflows/                # ci-backend.yml, ci-frontend.yml, security.yml, neon-migrate.yml
```

---

## 2. \$0/Month Free-Tier Account Provisioning Runbook (Day 1)

Provision all infrastructure at **\$0/month** before Sprint 1:
1. **Database**: Create free **Neon PostgreSQL** project (`opensign-prod` + `opensign-dev` branch; 1 GB storage, 100 CU-hours/mo, no credit card). Create non-superuser `opensign_app` (`NOBYPASSRLS`) and `opensign_migrator` roles. *(Alternative for lowest Dhaka latency: Supabase Free Mumbai region.)*
2. **Backend Python Hosting**: Create free **Koyeb** (1 free 512 MB Docker web service) or **Render** free web service deploying `backend/Dockerfile`. Configure `DJANGO_SECRET_KEY`, `DATABASE_URL`, `BREVO_API_KEY`, `GOOGLE_OAUTH_CLIENT_ID/SECRET`, and `ALLOWED_HOSTS`.
3. **Frontend PWA Hosting**: Create free **Cloudflare Workers Static Assets** (or Cloudflare Pages) project linked to `frontend/` (`npm run build` → `dist/`, unlimited free bandwidth).
4. **Media & ML Weights Storage**:
   - Primary: **Cloudflare R2** bucket (`opensign-media-public` + `opensign-community-staging` private) with custom domain CORS + `application/wasm` / `application/octet-stream` MIME headers.
   - Zero-Credit-Card Fallback (plug into `MediaStorageAdapter`): **Hugging Face Hub / GitHub Releases + jsDelivr** for `.task` / `.tflite` / `.onnx` bundles + **Backblaze B2 / Supabase Storage** for 350 KB sign clips.
5. **Transactional Email**: Create free **Brevo** (300 emails/day, no card) or **Resend** (3,000/mo, no card) account wired via `django-anymail`.
6. **ML Training Compute (\$0)**: Use **Google Colab Free T4** and **Kaggle Free 30 hrs/week GPU** for training Tier A MLPs and Tier B BdSL-SPOTER/SLRT Transformers—zero cloud GPU bills!
7. **Monitoring (\$0)**: **Sentry Developer Free** (5k errors/mo, PII scrubbing enabled) + **UptimeRobot Free** pinging `GET /api/v1/health`.

---

## 3. Phased 24-Week Execution Schedule

### Phase 0: Security Remediation, Hygiene & Clean Reset *(Weeks 1–2)*

**Goal**: Eliminate every GRS v1.0 security blocker and stand up a clean, tested Django 5.2 LTS + Neon PostgreSQL staging foundation.

- **Week 1 — Security Lockdown & Backend Scaffold**
  - [ ] Revoke leaked `grs334669@gmail.com` Gmail App Password; archive scrubbed GRS v1.0 snapshot (`git-filter-repo` + `gitleaks --log-opts="--all"`).
  - [ ] Initialize `backend/` on **Python 3.12 + Django 5.2 LTS + Django Ninja + `django-allauth` + `argon2-cffi`**.
  - [ ] Implement `accounts.User` (`AbstractUser` with UUID PK & accessibility fields) and all Phase 0–1 models (`language_packs`, `units`, `lessons`, `signs`, `lesson_signs`, `sign_media_assets`, `ml_model_bundles`, `practice_attempts`, `user_lesson_progress`, `security_audit_logs`).
  - [ ] Create `PostgresRLSContextMiddleware` and author RLS migration (`audit/migrations/0002_enable_rls_policies.py`).
- **Week 2 — CI/CD, Seed Command & Staging Deploy**
  - [ ] Build idempotent `manage.py seed_opensign --env=<dev|ci|prod>` loading `bdsl` & `asl` Language Packs, Tier 1 units, canonical `sign_id` entries, and CI test users.
  - [ ] Configure GitHub Actions free workflows (`security.yml` with `gitleaks`, `bandit`, `pip-audit`, `ruff`, `manage.py check --deploy`, Neon branch migration test + `test_rls_isolation.py`).
  - [ ] Deploy staging Django API container to Koyeb/Render Free Tier connected to Neon PostgreSQL; verify `/api/v1/health`, Email verification via Brevo/Resend, and Google OAuth PKCE.

> **Phase 0 Release Gate**: `0` secrets in Git history · `0` Critical/High CVEs · `100%` pass on `test_rls_isolation.py` and `manage.py check --deploy` · live staging `/api/v1/docs` OpenAPI schema generated.

---

### Phase 1: Browser-Native Fingerspelling & Alphabet MVP *(Weeks 3–8)*

**Goal**: Put a blazing-fast, zero-paywall, zero-server-video **BdSL + ASL Alphabet & Numbers PWA** into live beta learners' hands.

- **Weeks 3–4 — PWA Shell, Design System & Web Worker Proof**
  - [ ] Scaffold `frontend/` (Vite + React 19 + TypeScript + Tailwind CSS v4 + Base UI + Sonner + Motion + NumberFlow + Zustand + `vite-plugin-pwa`).
  - [ ] Implement `tokens.css` (GRS Indigo `#4C489D`, Warm Paper `#F8F7FC`, Dark Studio `#111022`, GRS Rose `#C81858`, Marigold `#F59E0B`, colorblind-safe coaching tokens) and `mobile-native` baseline (`100dvh`/`100svh`, `viewport-fit=cover`, `16px` inputs, capability-gated `:hover`).
  - [ ] Build `vision.worker.ts` using `@mediapipe/tasks-vision` `HandLandmarker` (`numHands: 2`) + `OffscreenCanvas` + `ImageBitmap` (with strict `bitmap.close()`).
  - [ ] Build `SignClassifierAdapter` with **`LiteRTAdapter` (`@litertjs/core` WebGPU → WASM fallback)** + SHA-256 bundle integrity check; benchmark ≥30 FPS on laptop & mid-range Android phone.
- **Weeks 5–6 — Tier A Models, Geometric Coach & Left-Handed Mode**
  - [ ] Download **BdSL47** (CC0) + **Ishara-Lipi** (Mendeley v1 CC BY 4.0) + clean ASL A–Z landmark datasets; train balanced Tier A classifiers on Colab/Kaggle Free GPU (applying 50% horizontal flip, ±13° rotation, Gaussian jitter) and export quantized `.tflite` bundles (`<150 KB`) to CDN.
  - [ ] Implement pure deterministic `GeometricCoachEngine` (3D MCP/PIP/DIP flexion angles + palm normal vectors) outputting **One-Fix-at-a-Time** bilingual (`EN` / `বাংলা`) coaching tips and joint-ring highlights, plus motion tracking for ASL `J` and `Z`.
  - [ ] Implement **Left-Handed Mirror Mode** (mirrored reference clips + flipped landmark `x` & handedness parity) and graceful **Receptive-Only Fallback** when camera permission is denied.
- **Weeks 7–8 — Guest Lesson 1, Dictionary, Gamification & Beta Launch**
  - [ ] Build Landing Page (`/` fitting `1280×800`), 2-step `/onboarding`, Gamified `/learn` path, Dark Studio `/learn/:pack/:unit/:lesson` with **On-Device Privacy Shield (`0 B uploaded`)**, and Guest `IndexedDB` → `POST /api/v1/progress/sync-guest` seamless handoff.
  - [ ] Build virtualized bilingual `/dictionary` (`react-virtuoso`) with `0.5× / 0.75× / 1×` slow-motion FFmpeg-compressed clips (~350 KB each) and opt-in `/leaderboard`.
  - [ ] Run Playwright `privacy-zero-upload.spec.ts` + `axe-core` WCAG 2.2 AA CI + physical Android/iOS hardware testing (via LAN IP).
  - [ ] Deploy PWA to Cloudflare Workers Static Assets and recruit **200+ beta testers** (university students + DHH volunteers).

> **Phase 1 Release Gate**: ≥30 FPS tracking on laptop & mid-range Android · `0 bytes` webcam upload proven in CI · <10s time-to-first-sign as guest · ≥92% Top-1 accuracy on ASL A–Z & BdSL 36/38 alphabet + digits · 200+ beta learners tested.

---

### Phase 2: 5-Parameter AI Coach, Core Vocabulary Units & FSRS *(Weeks 9–16)*

**Goal**: Elevate OpenSign beyond fingerspelling into real 5-parameter sign language teaching with long-term memory retention.

- **Weeks 9–10 — Pose + Face Blendshapes (5-Parameter Engine)**
  - [ ] Lazily load `pose_landmarker_lite.task` (33 joints) and `face_landmarker.task` (`outputFaceBlendshapes: true`, 52 ARKit blendshapes) inside `vision.worker.ts` for Tier 2–3 lessons.
  - [ ] Extend `GeometricCoachEngine` with upper-body location zones (forehead/chin/chest) and live **NMM grammar detectors** (raised brows for ASL Yes/No questions, furrowed brows for WH-questions, head-shake oscillation for BdSL `[NEG...NEG]`).
  - [ ] Integrate lazy-loaded **Three.js 360° 3D Hand Inspector** inside the Practice Studio and Dictionary detail views.
- **Weeks 11–12 — Tier B Sequence Transformers (`BdSL-SPOTER` / `SLRT+RQE`) & Vocabulary**
  - [ ] Implement `OnnxWebAdapter` (`onnxruntime-web` WebGPU/WASM) and `DtwMatcherAdapter` (for new 10–30 sample regional signs).
  - [ ] Train unit-scoped **BdSL-SPOTER / SLRT+RQE** sequence models on **SignBD-Word** (`CC BY-SA 4.0`) + Deaf-recorded starter vocabulary (100+ BdSL core signs & 100+ ASL core signs across Greetings, Family, Food, Emotions, Medical/Emergency, Directions) and export `.onnx` unit packs.
  - [ ] Film and transcode Deaf-validated multi-angle demonstration clips (`demo_front_mp4`, `demo_side_mp4`, `nmm_closeup_mp4`) hosted on R2/CDN.
- **Weeks 13–14 — FSRS Spaced Repetition & Client Analytics**
  - [ ] Implement `fsrs_cards` + `fsrs_review_logs` atomic sync endpoints (`/api/v1/fsrs/due`, `/api/v1/fsrs/review`) integrated with **`ts-fsrs`** in the browser.
  - [ ] Ship `/review` alternating Receptive (video→meaning) and Expressive (prompt→webcam) recall with automatic FSRS rating mapping (`Again`/`Hard`/`Good`/`Easy`).
  - [ ] Ship `/progress` client-side **Recharts** dashboard (mastery heatmap, 5-parameter breakdown, FSRS retention curve, streak history) permanently retiring server Matplotlib PNGs.
- **Weeks 15–16 — Tier 3 Syntax Lessons & Experimental Gloss Sandbox**
  - [ ] Ship Tier 3 grammar units (**BdSL SOV syntax & negation**; **ASL Topic-Comment & directional verbs**).
  - [ ] Ship `/sandbox` clearly labeled *"Experimental Sandbox"* backed by zero-cost `TranslationAdapter` (curated bilingual gloss table + offline Argos Translate / free HF Space **BanglaT5**).
  - [ ] Pass full WCAG 2.2 AA audit across Light & Dark Studio modes.

> **Phase 2 Release Gate**: 100+ Deaf-validated BdSL signs & 100+ ASL signs with live 5-parameter coaching · FSRS daily review active · Recharts analytics live · `axe-core` WCAG 2.2 AA zero critical/serious errors.

---

### Phase 3: Deaf Co-Creation Studio, Receptive Immersion & Public Launch *(Weeks 17–24)*

**Goal**: Activate sustainable Deaf-led content growth, receptive fluency training, open dataset v1.0 release, and non-dilutive funding.

- **Weeks 17–18 — Tier 4 Immersion & Picture-First Mode**
  - [ ] Ship **Picture-First Mode** across `/learn` and `/dictionary` for DHH learners with limited written literacy, plus **WCAG 1.2.6 prerecorded BdSL & ASL onboarding videos**.
  - [ ] Launch Tier 4 receptive modules: multi-signer regional dialogue clips and variable-speed fingerspelling reading drills.
- **Weeks 19–20 — COAAST "Contribute a Sign" & Deaf Peer-Review Workbench**
  - [ ] Implement `community` Django app (`community_recordings`, `community_reviews`) with presigned 5-min quarantine uploads (video-only, ≤10 MB), FFmpeg audio/EXIF stripping worker, and revocable **`Record ID`** (`OS-YYYY-XXXXXX`) deletion pipeline.
  - [ ] Ship `/contribute` (bilingual + sign-language consent gate, 18+ verification, local framing check, `Record ID` receipt) and `/contribute/my-records` one-click erasure UI.
  - [ ] Ship `/moderate` workbench gated to `deaf_reviewer` role (5-parameter rubric approval, reshoot request, rejection, no self-approval).
- **Weeks 21–22 — Deaf Advisory Validation & Institutional Partnerships**
  - [ ] Formalize curriculum validation partnerships with **CDD Bangladesh (Savar)**, **Bangladesh National Federation of the Deaf (BNFD)**, and university labs (**IUT SSL / BUET CSE** — also requesting written open-weight clarity on BdSLW60/BdSLW401).
  - [ ] Complete full [\$0 Pre-Ship Security Checklist](./security/pre_ship_security_checklist_0_free_tooling.md) including OWASP ZAP baseline scan, Trivy container scan, and Mozilla Observatory **Grade A** verification.
- **Weeks 23–24 — Open Dataset v1.0, Grants & Public Launch**
  - [ ] Publish Deaf-validated, COAAST-consented **OpenSign Community Dataset v1.0** (`CC BY 4.0`) + machine-readable `revocations.json` ledger on Zenodo/Hugging Face.
  - [ ] Submit non-dilutive funding proposals to **ICT Division Bangladesh iDEA Project** (up to BDT 10–50 lakh), **NLnet Foundation** (€5k–€50k, odd-month 3rd deadline — framed around open privacy-preserving web standards & accessibility), and monitor **Microsoft AI for Accessibility** / **Google.org** open RFPs.
  - [ ] Execute public launch timed with **Bangla Sign Language Day (February 7)** or **International Day of Sign Languages (September 23)**.

> **Phase 3 Release Gate**: Signed Deaf advisory curriculum review · live `Record ID` erasure drill passed · OWASP ZAP & WCAG 2.2 AA passed · Open Dataset v1.0 & grant submissions shipped.

---

## 4. Immediate First-Week Developer Kickoff Checklist

1. **Today (Hour 1)**: Rotate `grs334669@gmail.com` Gmail App Password & `SECRET_KEY`; never push GRS v1.0 credentials again.
2. **Day 1–2**: Provision free **Neon PostgreSQL**, **Cloudflare Workers**, and **Brevo** accounts (\$0 spent, zero subscriptions).
3. **Day 2–3**: Initialize `backend/` (Django 5.2 LTS + Django Ninja + `accounts.User` + initial migrations + RLS middleware) and `frontend/` (Vite + React + TS + `tokens.css`).
4. **Day 4–5**: Build a minimal 1-page prototype loading one existing GRS 7 KB `.tflite` model + `@mediapipe/tasks-vision` `HandLandmarker` (`numHands: 2`) via `@litertjs/core` in a Web Worker — prove **≥30 FPS local browser inference** on both your laptop and phone!
5. **Day 6–7**: Download **BdSL47** (CC0) and **SignBD-Word** (CC BY-SA), and send outreach emails to **CDD Bangladesh (Savar)** / **BNFD** to establish Deaf co-design from Week 1.
