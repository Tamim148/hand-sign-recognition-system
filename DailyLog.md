# OpenSign — Daily Engineering Log (`DailyLog.md`)

> **Project**: OpenSign (BdSL + ASL Open Sign Language Learning Platform — GRS 2.0)
> **Repository**: https://github.com/Tamim148/hand-sign-recognition-system
> **Timezone**: Asia/Dhaka (`UTC+06:00`)
> **Convention**: Append a new timestamped entry (`YYYY-MM-DD HH:MM (+06:00)`) after every meaningful milestone, verification run, or architectural decision. Never log secrets, API keys, or passwords.

---

## 2026-12-03

### 17:32 (+06:00) — GRS v1.0 Forensic Audit Complete
- **Agent**: Antigravity
- **Completed**:
  - Audited every source file, template, Django migration, ML training script (`keypoint.py`, `point.history.py`), TFLite classifier, and CSV dataset (`keypoint.csv`: 9,092 rows / 18 static signs; `point_history.csv`: 4,264 rows / 10 dynamic gestures) from the college **GRS v1.0** prototype.
  - Authored [GRS_REPORT.md](./GRS_REPORT.md) documenting the full A-to-Z architecture, route table, dataset class distribution, and severity-ranked security & functional defects (hardcoded Gmail password & `SECRET_KEY`, plaintext password `print()`, blocking host-side `subprocess` webcam execution, CSV/UI label mismatches, and 59 MB of duplicated videos).

### 23:02 (+06:00) — 16-Document OpenSign v2.0 Specification Suite Created
- **Agent**: Antigravity
- **Completed**:
  - Translated [Open Sign Language Platform Roadmap.md](./Open%20Sign%20Language%20Platform%20Roadmap.md) and GRS v1.0's Indigo/Violet/Lilac palette into a zero-contradiction **16-file engineering documentation suite** under `docs/`:
    - Core Specs (6): PRD, App Flow, UI/UX Design Spec (*Warm Playful Studio* Light + Dark Indigo-Slate Webcam Studio), TRD, Backend DB Schema, and 24-Week Implementation Plan.
    - Database Suite (5): Data Model, PostgreSQL 16 SQL DDL + Django 5.2 ORM + Prisma mirror, Migrations Strategy Playbook, Seed Data Fixtures, and PostgreSQL `FORCE ROW LEVEL SECURITY` / RBAC Matrix.
    - Security Suite (5): App Security Architecture, Auth & AuthZ Spec, COAAST Data & Biometric Privacy Spec, \$0 Free-Tooling Pre-Ship Checklist, and 16-threat STRIDE Threat Model.
  - Locked key product decisions: Brand **OpenSign (BdSL + ASL Academy)**, Python **Django 5.2 LTS + Django Ninja** backend, **\$0/month free-tier-first** infrastructure, and **100% browser-native AI** (`0 bytes` webcam upload).
  - Verified **0 broken relative links**, **0 leaked secrets**, and **100% Deaf-first terminology** across all 16 files.

### 23:21 (+06:00) — Docs Suite Committed & Pushed to GitHub (`main`)
- **Agent**: Antigravity
- **Commit**: `98e2624` — `docs(architecture): add OpenSign v2 specification suite, roadmap, and GRS v1 audit report`
- **Notes**: Initialized clean `main` branch tracking `Tamim148/hand-sign-recognition-system`; added `.gitignore` excluding `.agents/`, `.env`, caches, and SQLite DBs.

### 23:56 (+06:00) — Phase 0 (Steps 0.1–0.5) Backend Built & Verified Locally
- **Agent**: Antigravity
- **Completed**:
  - Installed `uv` (`C:\Users\tamim\.local\bin\uv.exe`) and provisioned `backend/.venv` on **CPython 3.12.16** with **Django 5.2.20 LTS**, **Django Ninja 1.8.0**, **`django-allauth 65.23.0`**, **`argon2-cffi`**, **`psycopg 3`**, `pytest`, `ruff`, `bandit`, and `pip-audit`.
  - Built bounded-context Django apps: `apps.core` (RLS middleware, `Permissions-Policy` & `X-Request-ID` headers, redacting log filter, fail-closed RBAC guards, HMAC-IP rate limiter, free-tier adapters), `apps.accounts` (`AbstractUser` UUID PK, Argon2id, anti-enumeration auth endpoints, GDPR export/erasure), `apps.curriculum` (LanguagePacks, Tier 1–4 units/lessons, canonical `sign_id`, bilingual search, SHA-256 ML model manifests), `apps.learning` (zero-biometric scalar `PracticeAttempt`, idempotent guest sync, opt-in leaderboard, FSRS tables), and `apps.audit` (append-only `SecurityAuditLog`).
  - Authored reversible PostgreSQL 16 migration (`apps/audit/migrations/0002_postgres_rls_and_extensions.py`) adding `pgcrypto`, `pg_trgm`, `mv_weekly_leaderboard`, and `FORCE ROW LEVEL SECURITY`, plus `backend/scripts/setup_postgres_roles.sql`.
  - Built idempotent `manage.py seed_opensign --env=<dev|ci|prod>` command, non-root multi-stage `backend/Dockerfile`, and GitHub Actions workflows (`.github/workflows/ci-backend.yml` & `security.yml`).
- **Verification Results**:
  - `manage.py migrate` → 41 migrations applied cleanly; `makemigrations --check --dry-run` → `No changes detected`.
  - `seed_opensign --env=dev` → idempotent across double run (`2 packs, 2 units, 2 lessons, 4 signs`).
  - `python -W error::DeprecationWarning manage.py check --deploy --fail-level WARNING` → `0 issues`.
  - `pytest` → **11 passed, 1 skipped** (PG16 RLS test auto-runs on PostgreSQL / CI), **0 warnings**.
  - `ruff check --no-cache .` → `All checks passed!`; `bandit -r apps -ll` → `No issues identified`.

---

## 2026-12-04

### 00:34 (+06:00) — Phase 0 Committed & Pushed to GitHub (`main`)
- **Agent**: Antigravity
- **Commit**: `7aea8e3` — `feat(backend): scaffold Phase 0 Django 5.2 LTS API, RLS policies, seed command, tests, and CI`
- **Notes**: Resolved temporary Drive `G:\` disconnect before clean commit and push (`73 files changed, +3,967 / -3 lines`).

### 19:45 (+06:00) — High-Level System Architecture Diagram Created
- **Agent**: Antigravity
- **Completed**:
  - Generated visual 16:9 High-Level System Architecture diagram covering all 4 zones (Browser PWA + Dark On-Device Privacy Sandbox, Zero-Egress Edge CDN, Stateless Django 5.2 API, Neon PostgreSQL 16 with RLS, and Phase 3 COAAST opt-in footer).
  - Saved permanent copy at [docs/opensign_high_level_architecture.jpg](./docs/opensign_high_level_architecture.jpg) and documented all 14 Epics + \$0 personal setup checklist.

### 20:05 (+06:00) — Local-First Phase 1 Handoff Prepared for Claude Code Agent
- **Agent**: Antigravity
- **Completed**:
  - Created this living `DailyLog.md` tracker.
  - Authored comprehensive Claude Code handoff prompt at [CLAUDE_PHASE1_HANDOFF_PROMPT.md](./CLAUDE_PHASE1_HANDOFF_PROMPT.md) configured for **local-first Phase 1 execution** using skills in `C:\Users\tamim\.claude\skills` (with **Ponytail** active).
- **Next Up**:
  - [ ] Commit `DailyLog.md`, `CLAUDE_PHASE1_HANDOFF_PROMPT.md`, and `docs/opensign_high_level_architecture.jpg` (optional).
  - [ ] Kick off **Phase 1 Local Build** (`frontend/` Vite + React 19 + TypeScript PWA + live 2-hand MediaPipe Web Worker + One-Fix-at-a-Time Geometric Coach connected to local Django 5.2 API at `http://127.0.0.1:8000`).
  - [ ] User manual action (when convenient): revoke old leaked `grs334669@gmail.com` Gmail App Password & inspect GitHub Actions results on `7aea8e3`.

### 20:43 (+06:00) — Phase 1 Slices 1–4 Built Locally; Halted on G: Drive Hardware Failure
- **Agent**: Claude Code
- **Completed**:
  - `frontend/` (Vite 8 + React 19 + TS 7 + Tailwind v4, Base UI, Sonner, Zustand, Lucide, self-hosted fonts): exact Warm Playful Studio tokens (`src/styles/tokens.css`), mobile-native base (`src/styles/base.css`), dev proxy `/api` → Django with `server.host: true`, typed API client (`src/api.ts`).
  - Pages: Landing, Learn (live `/packs/{code}/tree`), Dictionary + sign detail (bilingual search, category + handedness filters), Dark Practice Studio, Auth (login/signup/verify/reset), Settings (prefs + GDPR export/delete), opt-in Leaderboard. Full EN / বাংলা strings.
  - `GeometricCoachEngine` (`src/coach/engine.ts`, TDD): finger flexion angles, single highest-priority fix (thumb → pinky), Left-Handed mirroring, 600 ms fix debounce + dwell stepper.
  - `src/workers/vision.worker.ts`: MediaPipe tasks-vision 1.3 HandLandmarker (`numHands: 2`), GPU (WebGL2) → CPU (WASM) fallback, `bitmap.close()` in `finally`, WASM + model self-hosted from `public/` (no runtime CDN).
  - `OfflineProgressStore` (`src/offline/progressStore.ts`, IndexedDB) + idempotent `/progress/sync-guest` on login.
  - Backend: `handedness` filter on `/signs`; `webgl` inference backend (migration `learning/0002`).
  - Repaired Phase 0 files found NUL-filled on disk AND in commit `7aea8e3`: `backend/config/settings/test.py` (recovered exactly from `__pycache__` bytecode) and `backend/pyproject.toml` (reconstructed; verified by running pytest/ruff).
- **Verification**:
  - `npm run typecheck` → 0 errors; `vitest` → 19 passed (coach engine 14, IndexedDB store 3, API client 2).
  - Playwright → 11 passed: zero-upload privacy test, camera tracks stopped on exit, quiz fallback on camera denial, axe-core WCAG 2.2 AA on 8 views (incl. live dark studio in Bangla).
  - Backend `pytest` → 11 passed, 1 skipped (PG-only), 0 warnings; `ruff` clean; `bandit -ll` 0 issues; `makemigrations --check` clean.
- **Incident**: G: (physical Disk 0, ENMAX 1TB SATA SSD) is failing: System log Event 51 paging errors + NTFS Event 50 "Delayed Write Failed" on `App.tsx`, `ui.tsx`, `Landing.tsx` at 20:42; volume reports "Full Repair Needed"; files then became unreadable. `backend/db.dev.sqlite3` unreadable (dev used fresh `db.local.sqlite3` via local `.env`). All of today's work was copied to `C:\Users\tamim\OpenSign-backup-20261204` (Disk 1, healthy) at 20:41, and this log entry plus the last Studio fix were written there only.
- **Skipped / Risks / Shortcuts**:
  - `shortcut:` no `.tflite` classifier loaded (seeded manifests carry placeholder checksums); `SignClassifierAdapter` seam only.
  - Flexion thresholds in `geometric_rules` are untested on real hands; tune with the studio's live angle readout.
  - Not committed or pushed: the disk failed before Slice 5. Phone-over-Wi-Fi camera needs HTTPS (or `adb reverse tcp:5173 tcp:5173`).
- **Next Up**:
  - [ ] Human: stop using G:, check the SATA cable/power, read SMART, then `chkdsk G: /f` only after the data you need is copied off.
  - [x] Move the working copy to a healthy drive (`D:\Projects\GRS`), rerun verification checks, and commit/push.

### 21:03 (+06:00) — Audited Phase 1 Changes on `D:\Projects\GRS` & Pushed to `main`
- **Agent**: Antigravity
- **Completed**:
  - Audited all Claude Code Phase 1 changes and restored files in `D:\Projects\GRS` (confirmed zero NUL-byte corruption, zero secrets, zero prohibited terminology, and `.wasm`/`.task` model binaries properly gitignored via `frontend/.gitignore`).
  - Staged and committed all changes as four atomic Conventional Commits (`fix(backend)`, `feat(backend)`, `feat(frontend)`, `docs(project)`), including `DailyLog.md`, `docs/opensign_high_level_architecture.jpg`, and `CLAUDE_PHASE1_HANDOFF_PROMPT.md`, and pushed to `origin/main`.
- **Verification (re-run on `D:\Projects\GRS`)**:
  - Backend: `ruff check --no-cache backend/` → `All checks passed!`; `bandit -r apps -ll` → `No issues identified`; `makemigrations --check --dry-run` → `No changes detected`; `pytest` → **11 passed, 1 skipped** (PG16 RLS auto-runs in CI).
  - Frontend: `npm run typecheck` (`tsc --noEmit`) → 0 errors; `npm test` (`vitest run`) → **3 files, 19 tests passed**.
- **Next Up**:
  - [ ] Switch IDE workspace permanently from failing `G:\My projects\GRS` to healthy `D:\Projects\GRS`.
  - [ ] Inspect GitHub Actions (`ci-backend.yml` & `security.yml`) on `main` after this push to verify PostgreSQL 16 RLS CI turns green.
  - [ ] Re-run Playwright E2E + manual signup → guest sync → GDPR export → delete smoke test on `D:\Projects\GRS` and tune live `geometric_rules` flexion thresholds on real hands.

### 21:30 (+06:00) — Applied `/ponytail-review` Fixes (Privacy, Prefs, Telemetry)
- **Agent**: Claude Code
- **Completed**:
  - Logout now clears this device's IndexedDB lesson progress, so the next learner on a shared computer cannot merge it into their own account.
  - Lesson-end sync sends lessons only, so this device's defaults no longer overwrite the account's left-handed/locale prefs. Login with nothing to merge adopts the account's saved accessibility prefs (`setState`, no PATCH back).
  - Telemetry sends `parameter_scores.handshape` as measured (`null` when unchecked: BdSL signs, receptive quiz) instead of a fake `1`.
  - Removed unused i18n keys (`nmm`, `correct`, `saved`, `guest`); `FINGER_OF` reuses `FINGERS` from the engine.
  - Fixed `playwright.config.ts`: `'.venv\Scripts\python.exe'` lost its backslashes in a JS string, so Playwright could not start Django itself (earlier runs passed only because servers were already up).
- **Verification**:
  - Frontend: typecheck 0 errors · Vitest **19/19** · Playwright **11/11** (servers started by Playwright).
  - Backend: pytest **11 passed, 1 skipped** · ruff clean · bandit clean · `makemigrations --check` clean.
- **Skipped / Risks**:
  - The logout-clear and login-prefs paths have no E2E test; checked by typecheck and reading only.
- **Next Up**:
  - [ ] Check GitHub Actions (`ci-backend.yml`, `security.yml`) on `main`.
  - [ ] Real-hardware calibration of ASL A/B flexion ranges at a webcam.

## 2026-12-12

### 23:30 (+06:00) — Local Hand-Sign Dataset, Capture Page & Letter Recognition
- **Agent**: Claude Code
- **Completed**:
  - `HandSample` model and editor/admin-only `GET`/`POST /api/v1/hand-samples`. `seed_opensign` adds labels for A–Z and loads 1,874 ASLNow! samples (MIT, landmarks only).
  - `/capture` page: live letter recognition (5 nearest samples, no training step) and labelled recording of 30 samples.
  - Seeded dev accounts moved to `@example.com`: the login API rejects `.local` addresses, so none of them could sign in to the app.
  - Camera loop shared by the studio and the capture page (`useHandCamera`). One failed frame no longer closes the camera and swaps in the quiz.
- **Verification**:
  - Backend pytest **21 passed, 1 skipped**, ruff, bandit and migrations clean; API checked over HTTP. Frontend typecheck 0 errors, Vitest **25/25**.
  - Recognition: about 95% on the dataset itself; 25 of 28 independent photos held at a natural angle (A–K only).
- **Skipped / Risks / Shortcuts (`shortcut:`)**:
  - Later the same night: Playwright **11/11**, and `/capture` and both lessons checked in Chromium with hand photos as the camera. `start-local.cmd` starts both servers. Not yet tried with a live webcam.
  - The "window closes" report was not reproduced; the single-frame error is the likely cause found by reading the code.
  - J and Z are movements, so they have labels but no samples. The studio still uses its finger-angle rules, not this recogniser.
- **Next Up**:
  - [ ] Try `/capture` with a live webcam.

---

<!-- Template for future entries:
### HH:MM (+06:00) — <Short Milestone Title>
- **Agent**: Claude Code / Antigravity / Human
- **Completed**:
  - ...
- **Verification**:
  - ...
- **Skipped / Risks / Shortcuts (`shortcut:`)**:
  - ...
- **Next Up**:
  - ...
-->
