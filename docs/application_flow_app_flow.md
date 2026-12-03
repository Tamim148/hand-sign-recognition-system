# Application Flow Specification (`application_flow_app_flow.md`) — OpenSign

> **Scope**: End-to-end user journeys, screen-to-screen navigation topology, guest-to-registered state transitions, on-device Web Worker inference loop, FSRS daily review flow, and Deaf community contribution/moderation workflows across **Phases 0–3**.
> **Related Docs**: [PRD](./product_requirements_document_prd.md) · [UI/UX Design Spec](./ui_ux_design_specification_opensign.md) · [TRD](./technical_requirements_document_trd.md) · [Auth & AuthZ Spec](./security/authentication_authorization_specification.md)

---

## 1. Information Architecture & Route Map

OpenSign uses a **Progressive Web App (PWA)** client-side router (React Router / TanStack Router) backed by Django 5.2 Ninja JSON endpoints (`/api/v1/*`).

| Route | Access Level | Surface Mode | Phase | Purpose |
|---|---|---|---|---|
| `/` | Public / Guest | Persuade | P1 | Landing page with instant **"Try Lesson 1 — No Account Needed"** CTA + Language Track selector (`BdSL` / `ASL`) |
| `/onboarding` | Public / Guest | Experience | P1 | 2-step quick setup: pick Language Pack (`BdSL` or `ASL`), Left-Handed Mode, Picture-First toggle, and optional prerecorded sign-language welcome clip |
| `/learn` | Guest + Learner | Operate | P1 | Gamified Unit Path (Tiers 1–4), daily streak & XP header, **"Due for FSRS Review"** quick banner |
| `/learn/:pack/:unitSlug/:lessonSlug` | Guest (Lesson 1) / Learner | Operate (Dark Studio) | P1–P2 | Interactive Lesson & Live 5-Parameter Webcam Coaching Studio + 360° 3D Hand Inspector |
| `/review` | Learner (+ local Guest) | Operate (Dark Studio) | P2 | FSRS Spaced-Repetition Queue alternating Receptive (video→choice) & Expressive (prompt→webcam) cards |
| `/dictionary` | Public / Guest | Read / Operate | P1 | Virtualized searchable BdSL + ASL visual dictionary with category filters, slow-mo player, and *"Practice This Sign"* CTA |
| `/dictionary/:signId` | Public / Guest | Read | P1 | Deep sign reference page: multi-angle clips, 5-parameter breakdown, 3D viewer, dialect notes, Deaf validation badge |
| `/sandbox` | Learner | Operate (Dark Studio) | P2 | *"Experimental Sandbox"*: multi-sign gloss chaining → English & Bangla sentence helper |
| `/progress` | Learner | Read / Operate | P1–P2 | Personal analytics dashboard (Recharts mastery charts, 5-parameter radar, FSRS retention forecast, attempt history) |
| `/leaderboard` | Learner (Opt-In) | Operate | P1 | Weekly & All-Time opt-in leaderboard ranked by verified XP & streak consistency |
| `/contribute` | Learner (Consent Required) | Operate (Dark Studio) | P3 | Community *"Contribute a Sign"* studio with COAAST informed consent, recording check, and revocable **Record ID** issuance |
| `/contribute/my-records` | Learner / Record ID Holder | Operate | P3 | Manage submitted recordings & execute one-click permanent deletion via `Record ID` |
| `/moderate` | `deaf_reviewer` / `admin` | Operate | P3 | Deaf Peer-Review Moderation Workbench (5-parameter rubric approval / reshoot / rejection) |
| `/auth/login`, `/auth/signup`, `/auth/verify`, `/auth/reset` | Public | Operate | P0–P1 | Email + Password and Google OAuth authentication flows with Guest IndexedDB progress merge |
| `/settings` | Guest + Learner | Operate | P1 | Language Pack, UI Locale (`EN`/`বাংলা`), Left-Handed Mode, Picture-First Mode, Theme (Light/Dark/Auto), Privacy & Account Deletion |

---

## 2. Master Navigation & Entry Flow

```mermaid
flowchart TD
    Landing["/ Landing Page (BdSL + ASL)"] -->|"1-Click Guest CTA (<10s)"| Onboard["/onboarding (Track + Handedness + Picture-First)"]
    Landing -->|"Browse Signs"| Dict["/dictionary (Searchable Video Library)"]
    Landing -->|"Sign In / Sign Up"| Auth["/auth/login or /auth/signup (Email / Google OAuth)"]

    Onboard -->|"Start Lesson 1"| Lesson["/learn/:pack/:unit/:lesson (Live Webcam Studio)"]
    Onboard -->|"Explore Path"| Path["/learn (4-Tier Gamified Path)"]

    Auth -->|"Merge Guest IndexedDB Progress"| Path

    Path --> Lesson
    Path --> Review["/review (FSRS Daily Queue)"]
    Path --> Progress["/progress (Recharts Analytics)"]
    Path --> Board["/leaderboard (Opt-In)"]
    Path --> Sandbox["/sandbox (Experimental Gloss -> EN/BN)"]
    Path --> Contribute["/contribute (Phase 3 COAAST Studio)"]

    Dict -->|"Try It Yourself"| Lesson
    Contribute -->|"Deaf Reviewer Role"| Mod["/moderate (Peer Review Queue)"]
```

---

## 3. Core User Flows (Step-by-Step)

### Flow 1: Zero-Friction Guest Onboarding to First Verified Sign (<10 Seconds)
1. Visitor lands on `/`. The hero presents a clean single-viewport choice: **Start Bangla Sign Language (BdSL)** or **Start American Sign Language (ASL)** — zero login wall.
2. Quick inline toggle bar lets the visitor pick **Right-Handed / Left-Handed** and **UI Language (`EN` / `বাংলা`)** (plus optional **Picture-First Mode**).
3. Visitor clicks **Start Lesson 1** → routed immediately to `/learn/bdsl/tier1-alphabet/vowels-1` (or `asl/tier1-alphabet/letters-a-e`).
4. Browser requests `navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, facingMode: 'user' } })`.
   - **Camera Allowed**: Live webcam opens in **Dark Studio Mode**, displaying the green **On-Device Privacy Shield (`0 bytes uploaded`)**, while the Web Worker lazily loads/caches `hand_landmarker.task` + the unit's `.tflite`/`.onnx` bundle from CDN/Service Worker.
   - **Camera Denied / No Camera Fallback**: Graceful **Receptive-Only Mode** unlocks immediately (watch multi-angle Deaf demonstration videos + interactive visual matching quizzes) with a non-blocking *"Enable Camera Anytime"* banner.
5. Learner watches the 3-second Deaf demonstrator clip (with `0.5× / 0.75× / 1×` speed + optional 3D hand inspector), mirrors the sign, and receives **One-Fix-at-a-Time** joint guidance until holding the target pose for `600ms` dwell stability.
6. Completion awards `+25 XP`, updates local `IndexedDB` progress, and offers a gentle, dismissible prompt: *"Save your streak & sync across devices? Create a free account"* (never forcing signup before completing Lesson 1).

### Flow 2: Real-Time 5-Parameter Browser Inference & Coaching Loop (Web Worker State Machine)

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> RequestingCamera : User clicks Start Practice
    RequestingCamera --> ReceptiveFallback : Permission Denied / No Webcam
    RequestingCamera --> LoadingModels : Stream Acquired
    LoadingModels --> ErrorRecovery : Model Fetch Failed (Offer Retry / Offline Cache)
    LoadingModels --> TrackingActive : Worker Ready (WebGPU or WASM)

    TrackingActive --> EvaluatingSign : Hand(s) Detected in Frame
    EvaluatingSign --> ShowingOneFix : Confidence < Threshold OR Angle/NMM Mismatch
    ShowingOneFix --> EvaluatingSign : Continuous 30 FPS Feedback (Debounced 600ms UI cue)
    EvaluatingSign --> DwellConfirming : Target Sign + NMMs Matched
    DwellConfirming --> SignMastered : Sustained Match >= 600ms
    SignMastered --> NextPrompt : Award XP + Log Metadata (No Video!)
    NextPrompt --> TrackingActive

    TrackingActive --> Stopped : User Exits / Route Change (MediaStreamTrack.stop())
    Stopped --> [*]
```

**Critical Execution & Memory Invariants**:
- Main UI thread captures frames via `OffscreenCanvas.transferToImageBitmap()` and transfers ownership (`postMessage(..., [bitmap])`) to `vision.worker.ts`.
- Worker executes `HandLandmarker` (`numHands: 2`), plus `PoseLandmarker` and `FaceLandmarker` (Phase 2 units), then invokes `@litertjs/core` (or `onnxruntime-web`) and the deterministic **Geometric Angle + NMM Checker**.
- Worker **always** calls `bitmap.close()` inside a `finally` block to prevent browser tab OOM crashes.
- **Left-Handed Mirror Mode**: Horizontally flips incoming `x` landmark coordinates (`x' = 1 - x`) and handedness labels before passing vectors to the classifier so a single canonical model serves both right- and left-handed signers with identical accuracy.
- **Cue Stability Debounce**: Coaching text updates at most once every `600ms` so the learner can read and adjust one finger/eyebrow smoothly without flickering tips.

### Flow 3: Guest-to-Authenticated Merge Flow
1. Guest completes 1–3 lessons locally; progress (`user_lesson_progress`, local `fsrs_cards`, `practice_attempts`, preferences) is stored in browser `IndexedDB` under `opensign_guest_v1`.
2. Guest clicks **Sign Up** (Email + Password or **Continue with Google** via `django-allauth`).
3. Upon verification/OAuth callback and authenticated session issuance:
   - Frontend detects non-empty `opensign_guest_v1` store.
   - Calls `POST /api/v1/progress/sync-guest` with idempotency key and sanitized attempt/card payload (strictly validated server-side for valid `sign_id`s and bounded XP).
   - Server merges records via `ON CONFLICT DO UPDATE` (keeping higher progress/newer FSRS review timestamp) and returns hydrated server state.
   - Frontend clears `opensign_guest_v1` and transitions to server-synced mode.

### Flow 4: FSRS Daily Spaced-Repetition Session (`/review`, Phase 2)
1. Frontend fetches `GET /api/v1/fsrs/due?pack=bdsl&limit=20`.
2. Queue alternates two modalities for each due sign:
   - **Receptive Card (`receptive_video`)**: Plays Deaf signer clip (hidden label) → learner selects matching meaning/picture from 4 distractors.
   - **Expressive Card (`expressive_webcam`)**: Shows concept/picture/gloss → learner performs the sign live on webcam with 5-parameter verification.
3. Grading maps objective performance automatically to FSRS ratings (with manual override option for accessibility):
   - First-try match in `<4s` with zero coaching corrections → **`Easy (4)`**
   - Match after 1 correction or `4–10s` → **`Good (3)`**
   - Match after ≥2 corrections or hint reveal → **`Hard (2)`**
   - Skipped / timeout / failed → **`Again (1)`**
4. `ts-fsrs` previews next review intervals on-screen; `POST /api/v1/fsrs/review` atomically updates `fsrs_cards` and appends to `fsrs_review_logs` in a single PostgreSQL transaction.

### Flow 5: Searchable Visual Dictionary & Quick Practice (`/dictionary`)
1. Visitor opens `/dictionary` — loads compact sign index JSON (cached in IndexedDB/Service Worker for instant offline filtering).
2. Filter bar supports:
   - Instant bilingual text search (`EN` gloss, `বাংলা` gloss, phonetic transliteration)
   - Language Pack toggle (`BdSL` / `ASL`)
   - Category pills (`Alphabet`, `Numbers`, `Everyday`, `Grammar/NMM`, `Two-Handed`)
   - Dialect filter (`Dhaka`, `Chattogram`, `Sylhet`, `Standard`)
3. Virtualized grid (`react-virtuoso`) renders cards smoothly even at 4,000+ signs without DOM lag.
4. Clicking a card opens `/dictionary/:signId` (or mobile bottom sheet via Base UI Drawer) with multi-angle slow-mo video (`0.5× / 0.75× / 1×`), 5-parameter breakdown, 360° Three.js hand model, Deaf validation badge, and **"Practice with AI Coach"** button launching that exact `sign_id` in Studio Mode.

### Flow 6: Community "Contribute a Sign" & Deaf Peer-Review Lifecycle (`/contribute` & `/moderate`, Phase 3)
1. Authenticated signer navigates to `/contribute` and selects an existing sign (for signer/dialect diversity) or proposes a regional variant.
2. **COAAST Informed Consent Gate**: Plain-language bilingual disclosure + prerecorded sign-language consent explanation detailing license (`CC BY 4.0` or `CC0`), public research usage, optional demographic bias-audit fields, and the permanent right to delete via **Record ID**. User must check explicit consent boxes before camera activates.
3. **Local Pre-Flight Quality Check**: Browser checks lighting, framing (hands + face inside silhouette guide), and 3-second clip length locally. User previews their clip before deciding to upload.
4. **Submission**: Frontend requests a short-lived presigned upload URL (`POST /api/v1/community/recordings/init`), uploads encrypted-in-transit MP4 + extracted MediaPipe landmark JSON directly to staging object storage, and receives an immutable **`Record ID`** (e.g., `OS-2026-8F4K2A`).
5. **Deaf Peer Review (`/moderate`)**: Verified `deaf_reviewer` inspects pending clips using a 5-parameter rubric (`Approve`, `Request Reshoot`, `Reject`). Only approved clips are moved to public CDN/dataset releases.
6. **One-Click Revocation (`/contribute/my-records`)**: Contributor enters/clicks their `Record ID` → `DELETE /api/v1/community/recordings/:recordCode` immediately hard-deletes the object from storage, nullifies contributor link, marks `revoked_deleted`, and logs an immutable audit event.

---

## 4. Edge Cases, Offline Behavior & Error States

| Scenario | System Handling | UX Affordance |
|---|---|---|
| **Offline / Weak Mobile Network (Bangladesh 3G/4G)** | Service Worker caches UI shell, `.task` files, active `.tflite`/`.onnx` models, and active unit videos; attempts queue in IndexedDB and sync when online. | Subtle top status pill: *"Offline Mode — Practice continues locally; progress will sync automatically."* |
| **WebGPU Unavailable (Older Android / Firefox / Safari)** | `VisionInferenceEngine` automatically detects `navigator.gpu`, falls back cleanly to **WASM + XNNPACK SIMD** inside Web Worker. | Non-intrusive badge in studio footer (`Engine: WASM CPU`) + auto frame-skip (15–20 FPS cap) to prevent thermal throttling. |
| **Low Lighting / Hand Out of Frame** | MediaPipe detects 0 hands or low landmark visibility for >2s. | Gentle silhouette overlay guide with one clear prompt: *"Step back slightly so both shoulders and hands are visible."* |
| **Free-Tier Backend Cold Start (Render 15-min sleep)** | PWA renders cached curriculum & local webcam practice **instantly** without waiting for Django; background `/api/v1/health` wakes API silently. | Zero blocking splash screen; subtle *"Syncing progress..."* indicator only if save takes >1.5s. |
| **Keyboard-Only Navigation** | Full tab order, skip-to-content link, `Space` to play/pause sign video, `R` to replay slow-mo, `M` to toggle Left-Handed Mirror, `Esc` to exit studio. | Zero animation on keyboard-initiated actions (per Design Engineering standards); instant `:focus-visible` outlines. |
