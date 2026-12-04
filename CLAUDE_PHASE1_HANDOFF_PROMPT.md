# Claude Code Handoff Prompt — OpenSign Phase 1 (Local-First Build)

> **Usage**: Copy everything below the horizontal rule and paste it as your opening prompt in **Claude Code** inside `G:\My projects\GRS`.

---

You are taking over engineering on **OpenSign (BdSL + ASL Open Sign Language Academy)** in `G:\My projects\GRS` (GitHub: `https://github.com/Tamim148/hand-sign-recognition-system`, branch `main`).

Before doing anything, **activate Ponytail** and load the relevant skills from `C:\Users\tamim\.claude\skills`:
1. **Run `/ponytail full`** (from `C:\Users\tamim\.claude\skills\ponytail\skills\ponytail\SKILL.md`) and keep it active for the entire session:
   - Solve the full problem with the **smallest complete vertical slice** — zero unnecessary abstractions, zero boilerplate, zero "for later" code.
   - **Never cut**: trust-boundary validation, error handling that prevents data loss, biometric privacy, WCAG 2.2 AA accessibility, real webcam/mobile hardware calibration, or tests on non-trivial logic.
   - Mark any deliberate local-dev shortcut with `shortcut: <the limit>, <when to upgrade>` so `/ponytail-debt` can harvest it later.
   - End every major milestone with `/ponytail-review` and close replies with 1–2 lines stating what was skipped/not checked and any risk to watch.
2. **Use these skills from `C:\Users\tamim\.claude\skills` via the Skill tool as each task calls for them**:
   - `codebase-design` (+ `setup-ts-deep-modules` if structuring TS modules) — keep complex logic (`vision`, `coach`, `offline-store`, `api`) as **deep modules** behind small, testable entry points.
   - `tdd` — work in **vertical slices** (red → green) at agreed public seams (especially `GeometricCoachEngine`, Left-Handed coordinate mirroring, and `OfflineProgressStore`).
   - `impeccable`, `hallmark`, `emil-design-eng`, `animate`, `mobile-native`, `pick-ui-library` — govern the **Warm Playful Studio** UI, motion budgets, curated UI primitives, and real-phone PWA feel.
   - `code-review` + `ponytail-review` — review every finished vertical slice before committing.
   - `diagnosing-bugs` — if any webcam/WebWorker/CORS/WASM bug appears.

---

## 1. Main Goal & Non-Negotiable Product Guardrails

**Main Goal**: Transform our college Gesture Recognition System (GRS v1.0) into **OpenSign** — the world's first **100% free, zero-paywall, privacy-preserving web academy (PWA)** teaching **Bangla Sign Language (BdSL)** and **American Sign Language (ASL)** with **100% in-browser AI 5-parameter coaching** and **FSRS spaced repetition**, engineered to operate at **\$0/month** on free tiers.

**Right Now — Local-First Mandate**:
- We are building and proving **everything 100% locally on this Windows machine first** (no paid subscriptions, no cloud accounts required yet). Cloud deployment (Neon PostgreSQL, Render/Koyeb, Cloudflare Workers, Brevo, HF CDN/R2) comes **after** the local end-to-end app works smoothly on real webcam + phone hardware.

**Non-Negotiable Guardrails**:
1. **0 Bytes of Live Video Uploaded**: All webcam capture, MediaPipe landmarking (`@mediapipe/tasks-vision`), neural classification (`@litertjs/core` / `onnxruntime-web`), and geometric angle coaching run **100% inside a browser Web Worker**. Only scalar JSON telemetry (`sign_id`, `is_correct`, `confidence_score`, `parameter_scores`) ever touches Django.
2. **Deaf-First Community Respect**: Never use *"deaf-mute"* or *"deaf and dumb"* anywhere in UI, docs, or code. Always use **Deaf and Hard-of-Hearing (DHH)** or **Deaf community**. Position OpenSign strictly as an **educational coach**, never as a human-interpreter replacement.
3. **WCAG 2.2 AA/AAA + Bilingual (`EN` / `বাংলা`)**: Never rely on color alone for coaching feedback (always pair with icons + plain text); support **Left-Handed Mirror Mode**, **Picture-First Mode**, `>=44×44px` touch targets, `:focus-visible`, and `prefers-reduced-motion: reduce`.
4. **Keep `DailyLog.md` Updated**: After every meaningful milestone, verification run, or commit, append a dated/timestamped entry (`YYYY-MM-DD HH:MM (+06:00)`) to `G:\My projects\GRS\DailyLog.md`.

---

## 2. What Has Already Been Done & Verified (Do Not Redo!)

Read these authoritative pointers instead of re-deriving architecture:
- **Architecture Visual**: `docs/opensign_high_level_architecture.jpg` (16:9 4-zone HLD diagram).
- **16-File Specification Suite** (commit `98e2624`, 0 broken links):
  - Product & Flow: `docs/product_requirements_document_prd.md`, `docs/application_flow_app_flow.md`
  - UI/UX & Color Tokens: `docs/ui_ux_design_specification_opensign.md`
  - Architecture & 24-Week Plan: `docs/technical_requirements_document_trd.md`, `docs/implementation_plan.md`
  - Database (5 files): `docs/database/*` + `docs/backend_database_schema.md`
  - Security (5 files): `docs/security/*`
- **Phase 0 Backend — Built, Verified & Pushed** (commit `7aea8e3`):
  - **Runtime**: `uv` installed at `C:\Users\tamim\.local\bin\uv.exe`; `backend/.venv` running **Python 3.12.16**, **Django 5.2.20 LTS**, **Django Ninja 1.8.0**, `django-allauth 65.23.0`, `argon2-cffi`, `psycopg 3`, `pytest`, `ruff`, `bandit`.
  - **Apps implemented**:
    - `backend/apps/accounts/` — Custom `User` (`AbstractUser`, UUID PK, RBAC `role`, accessibility prefs, streaks/XP, `leaderboard_opt_in=False` default), Argon2id, NIST ≥10-char password validation on both signup & reset, single-use SHA-256 verification/reset tokens, full session revocation on reset, anti-enumeration responses, GDPR export & erasure (`/api/v1/auth/*`, `/api/v1/me*`).
    - `backend/apps/curriculum/` — `LanguagePack` (`bdsl`, `asl`), `Unit`, `Lesson`, canonical `Sign` (`sign_id`, `five_params` JSONB, `geometric_rules` JSONB), `LessonSign`, `SignMediaAsset`, `MLModelBundle`, plus idempotent `manage.py seed_opensign --env=dev` and public endpoints (`/api/v1/packs`, `/packs/{code}/tree`, `/signs`, `/signs/{sign_id}`, `/models/manifest`).
    - `backend/apps/learning/` — `FSRSCard`, `FSRSReviewLog`, zero-biometric `PracticeAttempt` (Pydantic `extra="forbid"` rejects raw video/image/landmark fields), `UserLessonProgress`, `/api/v1/attempts`, idempotent `/api/v1/progress/sync-guest`, and opt-in `/api/v1/leaderboard`.
    - `backend/apps/audit/` & `backend/apps/core/` — Append-only `SecurityAuditLog`, `PostgresRLSContextMiddleware`, reversible PostgreSQL 16 `FORCE ROW LEVEL SECURITY` + `pg_trgm` + `mv_weekly_leaderboard` migration (`0002_postgres_rls_and_extensions.py`), `Permissions-Policy: camera=(self)`, log redaction filter, rate limiter, and swappable free adapters.
    - **CI/Docker**: `backend/Dockerfile`, `.github/workflows/ci-backend.yml`, `.github/workflows/security.yml`.
  - **Verified Local State**: `migrate` (41 OK), `seed_opensign` (idempotent), `pytest` (11 passed, 1 skipped on SQLite — PG16 RLS auto-runs on Postgres), `ruff check --no-cache .` (0 errors), `bandit -r apps -ll` (0 issues), `manage.py check --deploy` (0 warnings).
  - **Local Machine Notes**: Windows 11, PowerShell 5.1, Node is installed at `D:\backup drivers software\node\node.exe`, Python is inside `backend\.venv\Scripts\python.exe`. Use `ruff check --no-cache` on Drive `G:`.

---

## 3. How Everything Works Under the Hood

1. **Local Backend (`http://127.0.0.1:8000`)**:
   - Runs `backend\.venv\Scripts\python.exe backend\manage.py runserver` using `config.settings.dev` + local `backend/db.dev.sqlite3` + console email backend (prints verify/reset links directly in terminal).
   - Interactive OpenAPI 3.1 docs live at `http://127.0.0.1:8000/api/v1/docs`.
2. **Local Frontend PWA (`http://localhost:5173`)**:
   - Vite + React 19 + TypeScript dev server proxies `/api/v1/*` → `http://127.0.0.1:8000` (eliminating cross-origin cookie/CSRF headaches locally!).
   - Browser opens `getUserMedia` webcam → transfers `ImageBitmap` from `OffscreenCanvas` to `src/workers/vision.worker.ts` (calling `bitmap.close()` in `finally` every frame!).
   - Worker runs `@mediapipe/tasks-vision` `HandLandmarker` (`numHands: 2`, WebGPU → WASM fallback), applies **Left-Handed Mirroring** (`x' = 1 - x` + handedness swap) when enabled, runs deterministic `GeometricCoachEngine` (3D MCP/PIP/DIP finger flexion angles + palm normal vectors) and/or `@litertjs/core` `.tflite` inference, and posts lightweight skeleton + **One-Fix-at-a-Time** coaching cues back to React at 30+ FPS.
   - Guest Lesson 1 progress persists locally in `IndexedDB` and merges cleanly into Django via `POST /api/v1/progress/sync-guest` if the user creates an account.

---

## 4. Your Task Now: Build Phase 1 Locally in Small, Verified Vertical Slices

Follow the **Ponytail** discipline + **TDD** vertical slices. Do NOT overbuild Phase 2/3 features yet—ship a rock-solid local **Phase 1 MVP** first!

### Slice 1 — Scaffold `frontend/` + Design System + Local API Proxy
- Create `frontend/` with Vite + React + TypeScript + Tailwind CSS v4 + curated libraries from `docs/ui_ux_design_specification_opensign.md` (Base UI, Sonner, Zustand, Lucide icons, Vitest).
- Configure Vite dev proxy (`/api` → `http://127.0.0.1:8000`) and `server.host: true` so the user can test on their real phone over local Wi-Fi too.
- Implement `src/styles/tokens.css` (exact GRS-inspired **Warm Playful Studio** tokens: `#F8F7FC` paper light canvas, `#4C489D` Indigo primary, `#EAE7FD`/`#D6D1FC` lilac, `#C81858` Rose & `#F59E0B` Marigold gamification accents, `#111022`/`#191730` Dark Indigo-Slate Webcam Studio, `#0F766E` Privacy Shield teal, colorblind-safe coaching tokens) + `src/styles/base.css` (`mobile-native` baseline: `100dvh`/`100svh`, `16px` inputs, `touch-action: manipulation`, capability-gated `:hover`, `:focus-visible`, `prefers-reduced-motion`).
- Build typed API client against `GET /api/v1/health`, `/packs`, `/packs/:code/tree`, `/signs`, `/signs/:signId`, `/auth/*`, `/me`, `/attempts`, `/progress/sync-guest`, `/leaderboard`.

### Slice 2 — Zero-Friction Landing (`/`), Onboarding & Bilingual Dictionary (`/dictionary`)
- **Landing Page (`/`)**: Fits cleanly in `1280×800` without scroll; `EN | বাংলা` switcher, BdSL vs. ASL instant guest entry (<10s to Lesson 1), zero invented metrics.
- **Learning Path (`/learn`)**: Fetches live units/lessons from local Django `/api/v1/packs/{code}/tree`, displays streak/XP header, Left-Handed toggle, and Guest Lesson 1 unlock.
- **Visual Dictionary (`/dictionary` & `/dictionary/:signId`)**: Live English/Bangla/transliteration search powered by `/api/v1/signs`, category/handedness filters, 5-parameter anatomy breakdown, and *"Practice with AI Coach"* CTA.

### Slice 3 — 100% On-Device MediaPipe Web Worker + Geometric Coach Engine (TDD First!)
- First write **Vitest unit tests (`tdd`)** for `GeometricCoachEngine`:
  - Synthetic 3D hand landmark fixtures proving: valid `ASL-A` / `ASL-B` passes, mispositioned thumb triggers single highest-priority `fix_code` (`THUMB_ALONGSIDE_INDEX` / `TUCK_THUMB_ACROSS_PALM`), and **Left-Handed Mirror Mode** produces identical scores on horizontally mirrored landmarks.
- Build `src/workers/vision.worker.ts` running `@mediapipe/tasks-vision` `HandLandmarker` (`numHands: 2`) with `OffscreenCanvas` + `ImageBitmap` + guaranteed `bitmap.close()` + WebGPU→WASM fallback + clean `SignClassifierAdapter` interface ready for `@litertjs/core` `.tflite` bundles.
- Build the **Dark Indigo-Slate Webcam Practice Studio (`/learn/:pack/:unit/:lesson`)**:
  - Live mirrored canvas skeleton + Amber/Emerald joint highlights, debounced (`600ms`) One-Fix-at-a-Time bilingual banner, `600ms` dwell completion ring, **On-Device Privacy Shield (`0 B video uploaded`)**, Left-Handed toggle, explicit `MediaStreamTrack.stop()` cleanup on unmount/exit, and automatic **Receptive-Only Quiz Fallback** when camera permission is denied.

### Slice 4 — Guest IndexedDB Progress, Auth Flows & End-to-End Local Proof
- Implement `OfflineProgressStore` (`IndexedDB`) saving Guest Lesson 1 progress + preferences and syncing idempotently to `POST /api/v1/progress/sync-guest` after Email Sign Up / Login (`/auth/login`, `/auth/signup`, `/auth/verify`, `/auth/reset` with CSRF cookie bootstrap from `/api/v1/auth/csrf`).
- Add opt-in `/leaderboard` and `/settings` (Left-Handed, `EN`/`বাংলা`, Picture-First, Dark/Light Studio toggle, GDPR export/delete).
- Add Playwright E2E **Zero-Upload Privacy Test** (`privacy-zero-upload.spec.ts` asserting 0 outbound `image/*`, `video/*`, or >4 KB binary payloads during webcam practice) + `axe-core` WCAG 2.2 AA check.

### Slice 5 — Review, Log & Commit
- Run `npm run typecheck`, `npm test`, backend `pytest`, and `/ponytail-review`.
- Update `DailyLog.md` with exact local timestamp (`YYYY-MM-DD HH:MM (+06:00)`), test outputs, and any `shortcut:` notes.
- Commit cleanly using Conventional Commits (e.g., `feat(frontend): build local Phase 1 OpenSign PWA and on-device MediaPipe studio`).

**Start by inspecting `DailyLog.md`, `docs/ui_ux_design_specification_opensign.md`, and `backend/apps/curriculum/api.py`, confirm your TDD seams with the user in 5 lines or less, then begin Slice 1!**
