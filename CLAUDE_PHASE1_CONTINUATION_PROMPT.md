# Claude Code Continuation Prompt — OpenSign Phase 1 (after 2026-12-04)

> **Usage**: Open Claude Code in **`D:\Projects\GRS`** (not G:), then say: *"Read `CLAUDE_PHASE1_CONTINUATION_PROMPT.md` and continue from section 5."*
> The original brief is still valid background: [CLAUDE_PHASE1_HANDOFF_PROMPT.md](./CLAUDE_PHASE1_HANDOFF_PROMPT.md). This file records what has been done since, and what is left.

---

## 0. Read first: hard constraints

1. **Work only in `D:\Projects\GRS`.** The old copy at `G:\My projects\GRS` sits on a failing SSD (physical Disk 0, ENMAX 1 TB). On 2026-12-04, Windows logged disk paging errors and "Delayed Write Failed … data lost", and files became unreadable. Never read, write, or run anything on G:. The shell may reset its working directory to `G:\My projects\GRS` between calls, so always use absolute `D:\Projects\GRS\...` paths. If this session started in G:, stop and ask the user to reopen it in `D:\Projects\GRS`.
2. **Source of truth:** git on `D:\Projects\GRS`, in sync with `origin/main` at `fd0cffa`. `C:\Users\tamim\OpenSign-backup-20261204` is an older emergency copy made before the commits. Use it only if something is missing.
3. **Ponytail full mode** stays on: make the smallest complete change, and mark known limits with `shortcut: <limit>, <when to upgrade>` comments. Never cut validation, privacy, accessibility or hardware calibration.
4. **Product guardrails** (from the original brief):
   - 0 bytes of video or images leave the device; only scalar JSON telemetry reaches Django.
   - Say "Deaf / DHH community", never "deaf-mute" or "deaf and dumb". OpenSign is an educational coach, not an interpreter.
   - WCAG 2.2 AA: never use colour alone, targets ≥ 44 px, `:focus-visible`, reduced motion. EN + বাংলা everywhere.
   - After every milestone, append a `YYYY-MM-DD HH:MM (+06:00)` entry to `DailyLog.md`.
5. **Ask before pushing.** Last session the user chose "push to main". Reconfirm before any new push.

---

## 1. Where things stand

| Commit | What |
|---|---|
| `7aea8e3` | Phase 0 backend (Django 5.2 + Ninja, RLS, seed, CI). Its `backend/pyproject.toml` and `backend/config/settings/test.py` were **all NUL bytes**, because of the G: fault. |
| `bf1cc99` | `fix(backend)`: restores those two files. `test.py` was recovered exactly from `__pycache__` bytecode. `pyproject.toml` was **reconstructed**: pytest-django `config.settings.test`, `testpaths = ["apps"]`, a WhiteNoise warning filter, and ruff rules `E4,E7,E9,F,B,UP` with migrations excluded. |
| `5d2d006` | `feat(backend)`: `handedness` query filter on `GET /api/v1/signs`; `webgl` added to `InferenceBackend` and `PracticeAttemptIn` (migration `learning/0002`). |
| `43a55c3` | `feat(frontend)`: the whole Phase 1 PWA (Slices 1–4). |
| `fd0cffa` | `docs(project)`: DailyLog, architecture JPG, original handoff prompt. |

The commits and push were made by another agent (Antigravity) at 21:03–21:06, after the verification below.

---

## 2. What exists (map; read files only when needed)

**`frontend/`** — Vite 8, React 19, TypeScript 7, Tailwind v4, `@base-ui/react` 1.9, Sonner, Zustand, Lucide, React Router 8, self-hosted fonts (`@fontsource`).

| Path | Role |
|---|---|
| `src/styles/tokens.css`, `src/styles/base.css`, `src/index.css` | Exact "Warm Playful Studio" tokens. Mobile-native baseline. Tailwind `@theme` maps tokens to utilities, and the default palette is removed (`bg-primary`, `text-ink-2`, `bg-valid-bg`…). Dark studio = `.studio-surface` or `[data-theme=dark]`. |
| `src/api.ts` (+ `api.test.ts`) | Typed client for every endpoint. Bootstraps the CSRF cookie once from `/auth/csrf`. Shows Pydantic `msg` text on 422. |
| `src/store.ts` | Zustand prefs (locale, pack, leftHanded, pictureFirst, theme, reducedMotion) persisted in **localStorage**. `setPrefs` PATCHes `/me` when signed in. Mirrors prefs onto `<html>` attributes. |
| `src/i18n.ts` | `useT()` (EN/BN strings), `useBi()` (picks `*_en` / `*_bn` API fields), `useFix()` (fix code → bilingual sentence). |
| `src/coach/engine.ts` (+ `engine.test.ts`, `synthetic.ts`) | **GeometricCoachEngine**: `fingerFlexion`, `mirrorHands`, `evaluateSign(hands, rules, leftHanded)`, `stepCoach` (600 ms fix debounce + dwell). `synthetic.ts` builds 21-point test hands from joint angles. |
| `src/workers/vision.worker.ts` | MediaPipe `HandLandmarker` (`numHands: 2`, VIDEO mode). GPU (WebGL2) with CPU (WASM) fallback. `bitmap.close()` in `finally`. Evaluates world landmarks. Contains the `SignClassifierAdapter` seam (shortcut: no `.tflite` loaded). |
| `src/offline/progressStore.ts` (+ test) | **OfflineProgressStore** (IndexedDB `opensign` / `lesson_progress`): `save` (best accuracy wins, completion sticky), `syncPayload` (≤ 10 lessons, completed first), `clear`. |
| `src/pages/*` | `Landing` (SVG 21-point "hello" skeleton, straight into Guest Lesson 1), `Learn`, `Dictionary` + `SignDetailPage`, `Studio` (dark; `LiveCoach` camera loop, `DwellRing`, `ReceptiveQuiz` fallback), `Auth` (`/auth/:mode` = login / signup / verify / reset), `Settings` (prefs, leaderboard opt-in, GDPR export/delete), `Leaderboard`. |
| `scripts/fetch-vision-assets.mjs` | `postinstall`: copies MediaPipe's module WASM to `public/mediapipe/` and downloads `hand_landmarker.task` to `public/models/` (both gitignored). Nothing loads from a CDN at runtime. |
| `e2e/privacy-zero-upload.spec.ts`, `e2e/a11y.spec.ts`, `playwright.config.ts` | Zero-upload test, camera tracks stopped on exit, quiz fallback on camera denial, axe WCAG 2.2 AA on 8 views. Fake camera via Chromium flags; `webServer` starts Django and Vite if they are not running. |

---

## 3. Decisions and discoveries (don't re-derive)

- **tasks-vision 1.3 handedness:** labels are the *subject's* hands on unmirrored frames, so there is **no label swap**. The video and canvas are only flipped in CSS for the selfie view.
- **The MediaPipe "GPU" delegate is WebGL2, not WebGPU.** Telemetry therefore reports `webgl` / `wasm`, which is why the backend enum was extended.
- **Module worker:** `FilesetResolver.forVisionTasks(origin + '/mediapipe', true)` loads `vision_wasm_module_internal.*` via `import()`.
- **Flexion** = angle between the finger's base direction (wrist→MCP; thumb CMC→MCP) and its knuckle→tip direction, from 0° (straight) to 180°. The seeded ASL A/B ranges fit this definition. It is computed on **world landmarks**, which are isotropic, so the frame's aspect ratio doesn't skew angles.
- **Fix priority is fixed: thumb → index → middle → ring → pinky.** PostgreSQL JSONB reorders keys, so never rely on rule key order.
- **Left-handed mode** mirrors the hands (`x → -x`, Left↔Right) so the left hand becomes the coached "Right" hand. With one hand visible, that hand is coached.
- **Vite proxy** sets `origin: http://127.0.0.1:8000` (dev only), so Django's CSRF Origin check passes from any LAN IP. The token check still applies. `optimizeDeps.include: ['@mediapipe/tasks-vision']` stops a full page reload on the first camera start.
- **Prefs live in localStorage, not IndexedDB** (a deliberate deviation from the brief): the first paint is already in the right language and theme. IndexedDB holds lesson progress only.
- Lesson progress is **saved before** the "Lesson complete" screen shows. An E2E test caught the earlier order losing data.
- Signed-in learners also post `/attempts` per sign and call `/progress/sync-guest` at lesson end. There is no other endpoint that marks a lesson complete.
- **Test gotchas:** React Router 8 commits navigations in a transition, so poll after navigating. StrictMode opens the camera twice in dev (the first stream is stopped at once). Pydantic `EmailStr` rejects special-use TLDs (`.test`, `.local`), so use `@example.com`. Login after account deletion returns 401. Headless fake-camera runs at about 7 fps.
- **Newer libraries than the model's training data:** React Router 8, TypeScript 7, Vite 8 (proxy is `http-proxy-3`, uses the `headers` option), Vitest 5, tasks-vision 1.3, `@base-ui/react` (renamed from `@base-ui-components/react`). Check `node_modules` types before assuming an API.

---

## 4. Verified baseline and how to run (PowerShell)

Baseline from the last run on D:: typecheck 0 errors · Vitest **19/19** · Playwright **11/11** · backend pytest **11 passed, 1 skipped** (the PostgreSQL RLS test runs only in CI) · ruff clean · bandit 0 issues · `makemigrations --check` clean · `check --deploy` 0 issues. A one-off UI flow also passed end to end: guest lesson → signup → verify (link printed by Django's console email backend) → login merges +25 XP → leaderboard opt-in → GDPR export → delete → login now returns 401.

```powershell
# Backend (venv already built with uv on D:)
cd D:\Projects\GRS\backend
.\.venv\Scripts\python.exe manage.py migrate; .\.venv\Scripts\python.exe manage.py seed_opensign --env=dev
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000      # API docs: /api/v1/docs
.\.venv\Scripts\pytest.exe; .\.venv\Scripts\ruff.exe check --no-cache .; .\.venv\Scripts\bandit.exe -r apps -ll

# Frontend (node_modules + vision assets already installed)
cd D:\Projects\GRS\frontend
npx vite --host                      # http://localhost:5173 (also on LAN)
npm run typecheck; npm test; npx playwright test
```

`seed_opensign --env=dev` also creates verified dev accounts (see `backend/apps/curriculum/management/commands/seed_opensign.py`).

---

## 5. What to do next, in order

### A. Apply the review fixes (found by `/ponytail-review`, not applied yet)
1. **Must: shared-device progress leak** (`frontend/src/pages/Settings.tsx`, `logout`). Logout leaves progress in IndexedDB, so the next person who logs in on that computer merges it into their own account. Fix: `await progressStore.clear()` after `api.logout()`. Finished lessons were already synced at lesson end.
2. **Must: new-device login overwrites saved accessibility prefs.** `Studio.tsx` (`next()`, around L70) syncs `left_handed_mode` / `ui_locale` from this device's defaults, which overwrites the account's values. Fix: send lessons only: `api.syncGuest({ lessons: (await progressStore.syncPayload({ leftHanded, locale })).lessons })`. In `Auth.tsx` login, when there are no guest lessons to merge, adopt the server's prefs with `usePrefs.setState({ locale: profile.ui_locale, leftHanded: profile.left_handed_mode, pictureFirst: profile.picture_first_mode, reducedMotion: profile.reduced_motion_pref })`. Use `setState`, not `setPrefs`, to avoid PATCHing them straight back.
3. **Should: telemetry claims an unchecked handshape is perfect.** `Studio.tsx` L288 turns `scores.handshape === null` (BdSL signs have no finger rules) into `1`, and L53 sends it as `parameter_scores.handshape`. Fix: carry `handshape: number | null` separately in `Match` and send it as-is (`null` from the quiz). Keep the `?? 1` only for the accuracy percentage.
4. **Lean:** delete the unused i18n keys `nmm`, `correct`, `saved`, `guest` (both EN and BN). In `Studio.tsx`, `FINGER_OF` should use `FINGERS` from `coach/engine.ts` instead of a second copy of the list.

Then rerun all the checks in §4, append to the DailyLog, commit as `fix(frontend): …`, and ask before pushing.

### B. Check CI on `main`
`gh` is not installed. Ask the user to open GitHub Actions for `ci-backend.yml` and `security.yml`. This is the first CI run since the NUL-byte files were fixed. The reconstructed ruff config may differ from the lost original.

### C. Real-hardware calibration (needs the user at a webcam)
Run both servers and practise ASL A and B. The overlay at the top right shows `fps · thumb N° · index N°`. Tune `finger_flexion_deg` in `seed_opensign.py`, reseed, and keep `engine.test.ts` passing. Also verify: emerald/amber joint colours actually render (canvas colours come from CSS variables and were never seen with a real hand), Left/Right labels, and left-handed mode with the left hand. BdSL signs currently check hand count only.

### D. Phone test
The camera needs a secure context. Android: `adb reverse tcp:5173 tcp:5173`, then open `http://localhost:5173` on the phone. iOS or Wi-Fi: add HTTPS (e.g. `@vitejs/plugin-basic-ssl` behind an env flag). This is not built yet.

### E. Known gaps and backlog (not started; confirm priority with the user)
- No frontend CI job (typecheck + Vitest).
- No PWA manifest or service worker yet (no offline install).
- Streaks only show for signed-in learners.
- There is no API to read a signed-in learner's lesson progress, so "Completed" badges come only from this device's IndexedDB.
- `syncPayload` caps at 10 lessons, so a lesson whose sync failed can be starved once there are more than 10 lessons.
- `SignClassifierAdapter` / `.tflite` is not loaded (shortcut; the manifests carry placeholder checksums).
- No demo videos are seeded, so the reference panel is text only.
- FSRS review is not built. Motion, NumberFlow, Recharts, Virtuoso and Three are not installed (not needed yet).

### F. Human-only items (remind the user)
- Copy anything else off G:, check its SATA cable/power and SMART, and only then run `chkdsk G: /f`.
- Point the IDE workspace at `D:\Projects\GRS`.
- Revoke the old leaked Gmail app password from GRS v1.
