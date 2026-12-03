# Technical Requirements Document (TRD) — OpenSign (GRS 2.0)

> **Architecture Mandate**: **Browser-First AI PWA + Thin Stateless Python/Django 5.2 LTS API + \$0/Month Free-Tier Cloud Stack**
> **Design Discipline**: Deep modules behind clean, swappable seams (`codebase-design` principles) so any free-tier cloud service (database, object storage, email, or ML runtime) can be swapped via a single adapter without touching business logic.
> **Related Specs**: [PRD](./product_requirements_document_prd.md) · [Backend DB Schema](./backend_database_schema.md) · [Database Docs](./database/database_data_model.md) · [Security Architecture](./security/application_security_architecture_standards.md) · [Implementation Plan](./implementation_plan.md)

---

## 1. High-Level System Architecture

OpenSign decouples heavy real-time computer vision completely from the Python backend. All video capture, hand/pose/face landmarking, and neural sign classification run **100% locally inside the visitor's browser Web Worker**, allowing the Django backend to run effortlessly on a **\$0/month 512 MB RAM container** while guaranteeing zero bytes of practice webcam video ever leave the user's device.

```mermaid
flowchart TB
    subgraph Client["Browser PWA (Vite + React 19 + TypeScript) — Cloudflare Workers Static Assets ($0)"]
        UI["UI Layer (Base UI, Tailwind v4, Motion, Recharts, Three.js)"]
        Store["State & Offline Sync (Zustand + IndexedDB + Service Worker Cache)"]
        Worker["Dedicated Web Worker (vision.worker.ts)"]
        MP["@mediapipe/tasks-vision (HandLandmarker 2H + Pose + Face 52 Blendshapes)"]
        RT["SignClassifierAdapter (@litertjs/core WebGPU/WASM | onnxruntime-web)"]
        Coach["GeometricCoachEngine (3D Joint Angles + Palm Normals + NMM Rules)"]
        FSRS["ts-fsrs Local Scheduler"]
        UI <--> Store
        UI -->|"OffscreenCanvas -> Transferable ImageBitmap"| Worker
        Worker --> MP --> RT
        MP --> Coach
        RT -->|"sign_id + confidence"| UI
        Coach -->|"One-Fix Cue + Joint Highlight"| UI
    end

    subgraph Edge["Zero-Egress Static Media & Models ($0)"]
        R2["MediaStorageAdapter: Cloudflare R2 (10 GB, $0 egress) / HF Hub / Backblaze B2"]
    end

    subgraph Backend["Thin Stateless API (Python 3.12 + Django 5.2 LTS + Django Ninja) — Koyeb / Render Free ($0)"]
        Auth["django-allauth (Email Verify + Google OAuth + HTTP-Only Session/JWT)"]
        API["REST API (/api/v1/*) + OpenAPI 3.1 Auto-Schema"]
        Services["Domain Modules (Curriculum, FSRSSync, Leaderboard, CommunityConsent)"]
        Email["EmailAdapter (Brevo / Resend Free Tier)"]
        NLP["TranslationAdapter (Curated Gloss DB / Argos / BanglaT5 HF Space)"]
        API --> Auth
        API --> Services
        Services --> Email
        Services --> NLP
    end

    subgraph DB["Managed PostgreSQL 16 ($0)"]
        PG[("Neon PostgreSQL Free Tier (1 GB, 100 CU-h/mo, Branching) + RLS Policies")]
    end

    Client -->|"HTTPS JSON (No Video Frames!)"| API
    Client -->|"Cached .task / .tflite / .onnx / 350 KB MP4s"| R2
    Client -.->|"Phase 3 Opt-In Presigned Upload Only"| R2
    Services -->|"Django ORM + RLS Session Context"| PG
```

---

## 2. \$0/Month Free-Tier Infrastructure & Vendor-Abstraction Seams

Because OpenSign must operate sustainably at **\$0/month** with zero required paid subscriptions, every external infrastructure dependency sits behind a single Python/TypeScript **Adapter Seam**:

| Layer | Primary Free-Tier Provider (\$0/mo) | Free Tier Limits (2026) | Zero-Credit-Card Fallback Adapter | Seam / Interface Name |
|---|---|---|---|---|
| **Frontend PWA Hosting** | **Cloudflare Workers Static Assets** (or Cloudflare Pages) | Unlimited static bandwidth, 20,000 files, 25 MiB/file, custom HTTPS | GitHub Pages / Vercel Hobby / Netlify Free | Pure static Vite SPA build (`dist/`) |
| **Python API Compute** | **Koyeb Free Tier** *(1 always-on 512 MB RAM service)* or **Render Free Tier** *(750 hrs/mo, 15-min idle sleep)* | 512 MB RAM, Docker container, auto-HTTPS | Hugging Face Spaces (Docker, 16 GB RAM free) / PythonAnywhere Free | Standard OCI `Dockerfile` + `gunicorn` WSGI/ASGI |
| **PostgreSQL Database** | **Neon PostgreSQL Free** *(never expires after 30 days)* | 1 GB storage, 100 CU-hours/mo, copy-on-write branching, auto-scale-to-zero | **Supabase Free** (500 MB, **Mumbai region** for low Dhaka latency; auto-pauses after 7d idle) | Standard `DATABASE_URL` (`psycopg 3`) |
| **Sign Video & ML Model CDN** | **Cloudflare R2** | 10 GB storage, 1M Class A writes, 10M Class B reads/mo, **\$0 egress forever** | **ML weights**: Hugging Face Hub / GitHub Releases + jsDelivr (\$0, no card)<br>**Videos**: Backblaze B2 (10 GB free) / Supabase Storage (1 GB, no card) | `MediaStorageAdapter` (Python presign + TS `CDN_BASE_URL`) |
| **Transactional Email** | **Brevo Free** *(no card)* or **Resend Free** *(no card)* | Brevo: 300 emails/day · Resend: 3,000/mo (100/day) | Django `anymail` HTTP email backend swap | `EmailAdapter` (`django-anymail`) |
| **Bangla / Gloss NLP (Phase 2 Sandbox)** | **Curated PostgreSQL Bilingual Gloss Table** *(primary, \$0)* | Unlimited, instant, Deaf-verified | Offline **Argos Translate**, free HF Space hosting **BanglaT5** (`csebuetnlp/banglat5_nmt_bn_en`), or **Microsoft Translator F0** (2M chars/mo) | `TranslationAdapter` |
| **Error Monitoring & Uptime** | **Sentry Developer Free** + **UptimeRobot Free** | 5,000 errors/mo + 50 HTTP monitors | Structured JSON stdout logs + GitHub Actions health ping | Standard ASGI middleware |

> **Cost-Control Invariant**: A 5,000-sign library encoded at `720p H.264/AV1 @ ~800 kbps` (~350 KB per 3.5-second clip) consumes only **1.71 GB** of storage—comfortably inside Cloudflare R2's permanent 10 GB free tier. Even at 100,000 MAU watching 80 clips/month (8M Class B reads), monthly transfer stays under the 10M free read cap (**\$0/month** vs. \$20,000+/month for server-side GPU WebRTC).

---

## 3. Deep Module & Seam Design (`codebase-design`)

Following deep-module architecture, complex logic lives behind narrow, testable interfaces with dependency injection:

### 3.1 Frontend Deep Modules (`frontend/src/modules/`)

1. **`VisionInferenceEngine` (Web Worker Module — `workers/vision.worker.ts`)**
   - **Interface**: Accepts `{ type: 'INIT', config }` and `{ type: 'FRAME', bitmap: ImageBitmap, timestampMs: number, mirrored: boolean }`; emits `{ type: 'RESULT', canonicalSignId, confidence, paramScores, topFix, fps, backend }`.
   - **Hidden Complexity**:
     - Initializes `@mediapipe/tasks-vision` `FilesetResolver` (WASM cached locally in Service Worker).
     - Loads `hand_landmarker.task` (7.5 MB, `numHands: 2`) in Phase 1; lazily activates `pose_landmarker_lite.task` (5.6 MB) and `face_landmarker.task` (3.6 MB, `outputFaceBlendshapes: true`) in Phase 2 units that require location or NMMs.
     - Enforces WebGPU → WASM XNNPACK automatic fallback and guarantees `bitmap.close()` in `finally`.
     - Applies horizontal coordinate mirroring (`x' = 1 - x`, swapping Left/Right handedness) when `Left-Handed Mode` is active.
2. **`SignClassifierAdapter` (Pluggable Runtime Seam)**
   - **Interface**: `loadBundle(manifestUrl, sha256): Promise<void>`, `classify(featureTensor: Float32Array, shape: number[]): Promise<ClassScore[]>`, `dispose(): void`.
   - **Adapters**:
     - `LiteRTAdapter` (`@litertjs/core` — native `.tflite` execution on WebGPU/WebNN/WASM; ideal for Phase 1 alphabet MLPs and Squeezeformer fingerspelling models).
     - `OnnxWebAdapter` (`onnxruntime-web` — broad cross-browser stability for PyTorch-exported **BdSL-SPOTER** and **SLRT+RQE** sequence Transformers in Phase 2).
     - `DtwMatcherAdapter` (Pure TypeScript Dynamic Time Warping over 441 inter-bone angles for brand-new community regional signs with only 10–30 samples).
3. **`GeometricCoachEngine` (Pure Deterministic Module — Zero Network / Zero DOM)**
   - **Interface**: `evaluateFrame(landmarks, blendshapes, targetSignRules): CoachingVerdict`
   - **Hidden Complexity**: Computes 3D finger flexion angles (MCP/PIP/DIP vectors), palm normal orientation via cross product of wrist→index_MCP and wrist→pinky_MCP, hand-to-body spatial zone (forehead/chin/chest/neutral via Pose landmarks), and ARKit blendshape thresholds (`browInnerUp > 0.45` for ASL Yes/No question; `browDownLeft/Right > 0.40` for WH-question; yaw oscillation for BdSL `[NEG]` head-shake). Ranks violations by severity and outputs **strictly one highest-priority actionable fix**.
4. **`OfflineProgressStore` (`IndexedDB` + Sync Seam)**
   - **Interface**: `recordAttempt(attempt)`, `getDueCards(pack)`, `exportGuestPayload()`, `clearGuestPayload()`.
   - **Hidden Complexity**: Seamlessly serves guests and offline learners using `ts-fsrs` locally, queueing write operations and flushing idempotently to `/api/v1/progress/sync-guest` or `/api/v1/fsrs/review` once authenticated and online.

### 3.2 Backend Deep Modules (`backend/apps/`)

- **Django 5.2 LTS** (Python 3.12+, `pyproject.toml` + `requirements.txt`, strict `USE_TZ = True`, `psycopg[binary]`).
- **API Framework**: **Django Ninja** (Pydantic v2 request/response validation, auto-generated OpenAPI 3.1 JSON consumed by `openapi-typescript` to generate zero-drift frontend types).
- **Django Apps (Bounded Contexts)**:
  1. `accounts`: Custom `AbstractUser` (`UUID` PK), `django-allauth` headless/session OAuth + Email verification, user accessibility/learning preferences, RBAC role guards.
  2. `curriculum`: `LanguagePack`, `Unit`, `Lesson`, `Sign` (canonical `sign_id`), `SignMediaAsset`, `MLModelBundle` (read-heavy, aggressively `ETag` / `Cache-Control` cached).
  3. `learning`: `FSRSCard`, `FSRSReviewLog`, `PracticeAttempt`, `UserLessonProgress`, `Leaderboard` (atomic PostgreSQL transactions for FSRS updates, idempotent guest merge).
  4. `community` *(Phase 3)*: `CommunityRecording` (COAAST consent versioning + revocable `Record ID`), `CommunityReview` (Deaf peer-review state machine), presigned upload/delete via `MediaStorageAdapter`.
  5. `audit`: Append-only `SecurityAuditLog` recording auth events, role changes, consent grants, and `Record ID` permanent erasures.

---

## 4. Machine Learning Pipeline, Models & Dataset Licensing

### 4.1 Three-Tier Model Strategy

| Tier | Target Scope | Model Architecture | Input Features | Browser Runtime | Expected Unit Accuracy |
|---|---|---|---|---|---|
| **Tier A (Phase 1)** | ASL A–Z (static), BdSL 36 two-hand & 38 one-hand alphabets, digits 0–10 | Quantized MLP / Compact Classifier + Deterministic **Geometric Angle Checker** | 21×2 3D world landmarks + inter-joint flexion angles + palm normals | `@litertjs/core` (`.tflite`, <150 KB) | ≥95% (static constrained set) |
| **Tier B1 (Phase 1–2)** | Continuous Fingerspelling (ASL J/Z & spelled words) | Improved **Squeezeformer** encoder + 2-layer Transformer decoder (Apache-2.0 Kaggle 1st-place architecture) | 130 Holistic landmarks (42 hands + 12 pose + 76 face) | `@litertjs/core` (`.tflite`, int8/fp16) | High on spelled sequences |
| **Tier B2 (Phase 2)** | Themed BdSL & ASL Word Units (100–400 signs, 15–60 signs per active unit) | **BdSL-SPOTER** (4-layer, 9-head Pose Transformer, α=0.85 signing-space norm) & **SLRT + RQE** (3-layer, 8-head Transformer) | 108-dim MediaPipe Holistic pose sequence (normalized to wrist & shoulders) | `onnxruntime-web` (`.onnx`, fp16, ~2–5 MB per unit pack) | 90–98% within unit scope (127 FPS) |
| **Tier B3 (Phase 2–3)** | Newly contributed low-sample regional dialect signs (10–30 clips) | **Dynamic Time Warping (DTW)** | 441 inter-bone hand angles + trajectory sequence | Pure TypeScript in Web Worker | Instant zero-retraining practice |
| **Tier C (Phase 2 Sandbox)** | Gloss-to-English & English-to-Bangla experimental helper | Curated Bilingual Gloss Rules → Offline **Argos Translate** / Self-hosted **BanglaT5** (247M) on free HF Space | Gloss token array (zero PII) | Backend `TranslationAdapter` | Clearly tagged *"Experimental Sandbox"* |

### 4.2 Training Augmentations & Fairness Parity
Every training script in `ml/pipelines/` enforces:
- **50% horizontal flip** (enabling seamless Left-Handed Mode parity)
- **Random wrist rotation** (`-13°` to `+13°`)
- **Gaussian coordinate jitter** (`σ = 0.01`)
- **Temporal speed warping** (`0.75×` to `1.25×` resampling to handle 15 FPS vs. 60 FPS webcams)
- **Balanced class sampling** (eliminating GRS v1.0's 12×–13× dataset skew!)

### 4.3 Strict Open Dataset Licensing Policy
CI/documentation gates prohibit training public production models on non-commercial or unverified datasets:

| Dataset | Language | License | Allowed in Production Weights? |
|---|---|---|---|
| **BdSL47** (Dryad/Zenodo) | BdSL (37 letters + 10 digits) | **CC0 / CC BY 4.0** | **Yes** — Phase 1 primary baseline |
| **Ishara-Lipi** (Mendeley v1) | BdSL (characters + digits) | **CC BY 4.0** *(avoid Kaggle NC-SA mirror)* | **Yes** — Phase 1 supplement |
| **SignBD-Word** (Zenodo 6779843) | BdSL (200 words, 6,000 clips) | **CC BY-SA 4.0** | **Yes** — release derived BdSL word weights under `CC BY-SA 4.0` |
| **IsharaKotha** (Mendeley) | BdSL (3,823 HamNoSys/SiGML notations) | **CC BY 4.0** | **Yes** — phonological metadata & 3D avatar synthesis |
| **INCLUDE** (IIT Madras) | ISL (263 words) | **CC BY 4.0** | **Yes** — future South Asian pack |
| **BdSLW60 / BdSLW401** (IUT SSL) | BdSL (60 / 401 words) | *Discrepancy: Kaggle lists CC BY-NC-ND 4.0 vs. preprint CC BY 4.0* | **Offline benchmark ONLY** until written permission from IUT SSL |
| **WLASL** | ASL (2,000 words) | **C-UDA (Academic/Non-Commercial ONLY)** | **No** — offline research comparison only |
| **ASL Citizen** (Microsoft/BU/RIT) | ASL (2,731 signs) | Research license | **Offline validation ONLY** unless commercial/open permission obtained |
| **OpenSign Community Dataset** | BdSL + ASL regional signs | **CC BY 4.0 / CC0** (COAAST consented + Deaf validated) | **Yes** — Phase 3 flywheel |

---

## 5. REST API Contract Overview (`/api/v1/`)

All endpoints return JSON, enforce Pydantic v2 schemas, use canonical `sign_id` slugs, and emit `X-Request-ID`.

| Group | Method & Path | Auth / Role | Purpose |
|---|---|---|---|
| **Health** | `GET /api/v1/health` | Public | Lightweight liveness probe (DB + app status) |
| **Auth** | `POST /api/v1/auth/register`, `login`, `logout`, `verify-email`, `password-reset`, `google/callback` | Public / Session | `django-allauth` headless flows (HTTP-only `SameSite=Lax` Secure cookies + CSRF) |
| **Profile** | `GET / PATCH /api/v1/me` | `learner+` | Fetch/update preferences (`left_handed_mode`, `ui_locale`, `picture_first_mode`, `leaderboard_opt_in`) |
| **Profile** | `DELETE /api/v1/me` | `learner+` | Right-to-erasure full account deletion |
| **Curriculum** | `GET /api/v1/packs` | Public (Cached) | List active Language Packs (`bdsl`, `asl`) |
| **Curriculum** | `GET /api/v1/packs/{code}/tree` | Public (Cached) | Tier 1–4 units & lessons tree with guest flags |
| **Curriculum** | `GET /api/v1/signs?pack=&q=&category=&dialect=&cursor=` | Public (Cached) | Cursor-paginated bilingual dictionary search |
| **Curriculum** | `GET /api/v1/signs/{sign_id}` | Public (Cached) | Full sign detail: 5 parameters, geometric rules, media CDN URLs, Deaf validation info |
| **Models** | `GET /api/v1/models/manifest?pack={code}` | Public (Cached) | Active `.tflite`/`.onnx` CDN URLs + SHA-256 checksums + class-index-to-`sign_id` maps |
| **Learning** | `POST /api/v1/progress/sync-guest` | `learner+` | Idempotent merge of guest IndexedDB progress on signup/login |
| **Learning** | `POST /api/v1/attempts` | `learner+` | Record practice/quiz attempt metadata (NO images/video/raw landmarks) |
| **FSRS** | `GET /api/v1/fsrs/due?pack=&limit=20` | `learner+` | Fetch due spaced-repetition cards + sign payloads |
| **FSRS** | `POST /api/v1/fsrs/review` | `learner+` | Atomic transaction updating `fsrs_cards` + inserting `fsrs_review_logs` + XP/streak update |
| **Analytics** | `GET /api/v1/analytics/me` | `learner+` | Aggregated accuracy, 5-parameter scores, streak history, FSRS retention stats for Recharts |
| **Leaderboard** | `GET /api/v1/leaderboard?period=weekly\|all_time&pack=` | `learner+` | Top opted-in learners (paginated, privacy-filtered) |
| **Sandbox** | `POST /api/v1/sandbox/translate` | `learner+` (Rate-limited) | Phase 2 gloss sequence → English/Bangla helper |
| **Community** | `POST /api/v1/community/recordings/init` | `learner+` | Phase 3 COAAST consent check + short-lived presigned upload URL + `record_code` issuance |
| **Community** | `POST /api/v1/community/recordings/{record_code}/complete` | Owner | Finalize uploaded clip & enter `pending_review` queue |
| **Community** | `DELETE /api/v1/community/recordings/{record_code}` | Owner / `admin` | Immediate permanent erasure of video + landmarks from storage + audit log |
| **Moderation** | `GET /api/v1/moderate/queue`, `POST /api/v1/moderate/{record_code}/review` | `deaf_reviewer` / `admin` | Phase 3 Deaf peer-review workbench actions |

---

## 6. PWA Offline Caching, Video Transcoding & Performance Budgets

- **Video Pipeline (FFmpeg Standard)**:
  - `ffmpeg -i input.mov -vf "scale=-2:720,fps=30" -c:v libx264 -profile:v high -crf 24 -maxrate 800k -bufsize 1600k -movflags +faststart -an output.mp4`
  - Audio track stripped (`-an`) for silent demonstration clips (smaller size, zero distracting background hiss). Target size: **250–400 KB per 3.5-second clip**.
- **Service Worker (Workbox / `vite-plugin-pwa`)**:
  - `CacheFirst` (immutable versioned hash): `.task` MediaPipe bundles (~16.6 MB), `.wasm` runtimes, `.tflite` / `.onnx` model files (verified via SHA-256 against `/api/v1/models/manifest`), and viewed sign `.mp4` clips (LRU cap 100 MB).
  - `StaleWhileRevalidate`: Curriculum trees & dictionary index JSON.
  - `NetworkOnly`: Auth endpoints, community consent uploads, deletion requests.
- **Performance Budgets**:
  - Initial JS bundle: `<250 KB` gzipped (Three.js, Recharts, and `@mediapipe/tasks-vision` dynamically code-split).
  - First Contentful Paint (4G mobile): `<1.8s`.
  - Worker inference latency: `<25ms` on WebGPU, `<45ms` on WASM XNNPACK CPU.
  - Django API p95 latency (warm): `<120ms`.

---

## 7. Testing Strategy (High-Seam Verification)

Per `codebase-design` and `to-spec` testing standards, test external behavior at clean seams rather than internal implementation details:
1. **Backend (`pytest` + `pytest-django`)**:
   - Full API contract tests against PostgreSQL (Neon branch or Docker Postgres in GitHub Actions) verifying auth, guest sync idempotency, FSRS atomic rollbacks, RBAC denial (`403`), and RLS tenant isolation.
2. **Frontend Unit & Seam Tests (`Vitest` + Testing Library)**:
   - Deterministic test suites for `GeometricCoachEngine` (synthetic 3D landmark fixtures verifying exact one-fix prioritization & Left-Handed mirroring), `ts-fsrs` rating mapper, and `OfflineProgressStore`.
3. **Browser E2E & Privacy/A11y CI (`Playwright` + `axe-core`)**:
   - Guest Lesson 1 journey with mocked fake webcam stream (`--use-fake-device-for-media-stream`).
   - **Zero-Upload Privacy Assertion**: Intercepts all outbound network requests during practice and fails CI if any `image/*`, `video/*`, or >4 KB binary payload leaves the browser.
   - Automated `axe-core` WCAG 2.2 AA scan across all core routes in both Light and Dark Studio modes.
