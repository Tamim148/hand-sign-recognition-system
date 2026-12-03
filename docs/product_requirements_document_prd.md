# Product Requirements Document (PRD) — OpenSign (BdSL + ASL Open Sign Language Academy)

> **Document Metadata**
> - **Product**: OpenSign (*Evolved from GRS v1.0 — Gesture Recognition System*)
> - **Version**: 2.0.0
> - **Status**: Approved Blueprint
> - **Operating Constraint**: **\$0/month Free-Tier First Architecture** (zero mandatory paid subscriptions for both learners and solo/student maintainers)
> - **Related Specs**: [TRD](./technical_requirements_document_trd.md) · [App Flow](./application_flow_app_flow.md) · [UI/UX Spec](./ui_ux_design_specification_opensign.md) · [Implementation Plan](./implementation_plan.md)

---

## 1. Executive Vision & Problem Statement

### 1.1 The Problem
Over **70 million Deaf and Hard-of-Hearing (DHH) people** worldwide use **300+ distinct sign languages** (WFD/UN), including millions in Bangladesh where hearing impairment is the second most common disability and **Bangla Sign Language (BdSL)** has been an official language since 2009. Yet the digital sign-language learning market suffers from four severe structural gaps:

1. **Steep Paywalls on Gamified Courses**: Apps like Lingvano (\$119.99/yr), ASL Bloom (\$48.99–\$98.99/yr), and Pocket Sign lock structured courses and even lesson reviews behind expensive recurring subscriptions.
2. **Passive Free Resources Without Live Feedback**: Free academic portals (Lifeprint/ASLU, SignSchool) and video dictionaries (SpreadTheSign, Ishaara.ai, UNDP Ishara, Love 2 Learn Sign) do not provide real-time webcam feedback or spaced-repetition habit loops.
3. **Incomplete Linguistic Scope**: Existing browser webcam tools either cover only A–Z fingerspelling (Fingerspelling.xyz, SmartTutor AI) or evaluate ~100 starter ASL words while ignoring **two-handed signs** and **facial Non-Manual Markers (NMMs)** (Signs by NVIDIA).
4. **Severe Underservice of Bangla Sign Language (BdSL)**: No existing platform combines a zero-paywall, Duolingo-grade structured curriculum, FSRS spaced repetition, and live 5-parameter browser webcam coaching for **BdSL alongside ASL**.

### 1.2 Evolution from GRS v1.0
Our college prototype (**GRS v1.0** — Django 4.2.6, local OpenCV/MediaPipe Hands subprocesses, two quantized `.tflite` MLPs, T5 grammar correction, `googletrans` Bangla translation, 7-second quiz, pie chart analytics, leaderboard, and 27 video cards) proved the core concept but cannot ship publicly because:
- Webcam capture runs on the **server host** via blocking `subprocess.check_output` calls.
- Single-hand 2D landmarks (`max_num_hands=1`) cannot recognize two-handed signs or facial grammar.
- Training CSVs are skewed 12×–13× toward template gestures and mix casual hand shapes with non-standardized sign labels.
- Exposed credentials, plaintext password logging, placeholder copy, and End-of-Life Django 4.2.6 block production launch.

### 1.3 Product Mission & Core Positioning
**OpenSign** is a **100% free, open-source, privacy-preserving web academy (PWA)** that teaches **Bangla Sign Language (BdSL)** and **American Sign Language (ASL)** through Deaf-validated lessons, **100% in-browser AI 5-parameter coaching**, and **FSRS spaced repetition**.

> **Ethical & Community Guardrail (Non-Negotiable)**
> 1. **Educational Coach, Never an Interpreter Replacement**: OpenSign teaches learners to sign and read signs; it explicitly disclaims use as a replacement for certified human sign language interpreters in medical, legal, educational, or emergency settings.
> 2. **Deaf-First Language & Co-Design ("Nothing About Us Without Us")**: Never use outdated terms such as *"deaf-mute"* or *"deaf and dumb"*. Always use **Deaf and Hard-of-Hearing (DHH)** or **Deaf community**. Every published sign lesson requires Deaf educator validation.
> 3. **Provable On-Device Biometric Privacy (COAAST Alignment)**: Live practice webcam frames are processed strictly inside the browser sandbox (Web Worker + WebAssembly/WebGPU) and **never transmitted to any server**—zero bytes of video leave the learner's device unless the user explicitly opts into the revocable *Contribute a Sign* studio.

---

## 2. Target Audience & User Personas

| Persona | Profile & Context | Primary Goals | Key Constraints & Needs |
|---|---|---|---|
| **P1 — Hearing Beginner Learner (Bangladesh / Global)** | University student, family member of a DHH child, healthcare/frontline worker, or curious self-learner on laptop or mid-range Android phone. | Learn BdSL or ASL from scratch in 5-minute daily sessions with instant feedback on handshape and facial grammar. | Zero budget for subscriptions; low/intermittent bandwidth; needs Guest Lesson 1 in <10 seconds and Bangla + English UI. |
| **P2 — Left-Handed Signer (~10% of learners)** | Beginner or intermediate learner whose dominant hand is their left hand. | Learn naturally without mentally reversing every tutorial video or failing webcam verification. | One-click **Left-Handed Mirror Mode** that flips both reference demonstrations and AI landmark grading symmetrically. |
| **P3 — DHH Learner with Lower Written Literacy** | Deaf child or adult who communicates visually and may have limited English/Bangla reading fluency. | Navigate lessons, visual vocabulary, and sign quizzes without hitting walls of text. | **Picture-First Mode**, prerecorded **sign-language onboarding videos (WCAG 1.2.6)**, zero audio-only cues, large touch targets. |
| **P4 — Fluent Deaf Educator / Community Reviewer** | Native BdSL or ASL signer, interpreter, or NGO partner (e.g., CDD Bangladesh, BNFD, university labs). | Validate curriculum accuracy, contribute regional dialect variants (Dhaka, Chattogram, Sylhet), and protect community likeness rights. | Explicit informed consent, revocable **Record ID** one-click deletion, peer-review queue, transparent dataset licensing (`CC BY 4.0` / `CC0`). |
| **P5 — Open-Source Maintainer / Educator** | Student developer (Python/Django + React) or university researcher maintaining or adding new Sign Language Packs (e.g., ISL, BSL). | Operate the platform at **\$0/month** infrastructure cost and plug in new language packs cleanly. | Modular **Language Pack** architecture, free-tier cloud services, automated CI tests, clean Python Django 5.2 API. |

---

## 3. Canonical Domain Glossary

All engineering, database, security, and UI documents use these exact terms:

- **Language Pack**: A modular curriculum + ML bundle package for one sign language (e.g., `bdsl`, `asl`, future `isl`/`bsl`), including word-order rules (`SOV` for BdSL, `TOPIC_COMMENT` for ASL) and alphabet schemas.
- **Canonical Sign Slug (`sign_id`)**: Immutable unique identifier linking database records, video assets, FSRS cards, quiz items, and ML classifier outputs (e.g., `bdsl_alpha_ka`, `asl_alpha_a`, `bdsl_word_dhonnobad`). Eliminates GRS v1.0's CSV-vs-UI mismatch bugs.
- **Five Linguistic Parameters**: The five simultaneous components of a real sign:
  1. **Handshape** (finger flexion/extension configuration)
  2. **Palm Orientation** (3D direction the palm faces)
  3. **Location** (position relative to forehead, chin, chest, or neutral signing space)
  4. **Movement** (path, trajectory, repetition, directionality)
  5. **Non-Manual Markers (NMMs)** (eyebrow raise/furrow, eye gaze, mouthing, head nod/shake)
- **One-Fix-at-a-Time Coaching**: Explainable real-time feedback surfacing the single highest-priority geometric or NMM correction per attempt (e.g., *"Tuck your thumb across your palm"* or *"Raise your eyebrows for a Yes/No question"*).
- **FSRS Card State**: Per-learner, per-sign, per-modality (`expressive_webcam` or `receptive_video`) memory scheduling record tracking `Difficulty`, `Stability`, `Retrievability`, `State`, and `Due` timestamp via `ts-fsrs`.
- **Record ID (`record_code`)**: Unique human-readable identifier (e.g., `OS-2026-8F4K2A`) issued to any user who voluntarily submits a community sign recording, enabling revocable consent and one-click permanent deletion at any time.

---

## 4. Functional Requirements by Phase

### Phase 0 — Security Remediation, Hygiene & Clean Foundation *(Weeks 1–2)*
- **FR-0.1 Secret & History Remediation**: Revoke leaked GRS v1.0 Gmail App Password and `SECRET_KEY`, scrub Git history via `git-filter-repo`, move all config to environment variables, delete plaintext password logging.
- **FR-0.2 Django 5.2 LTS & Auth Upgrade**: Replace End-of-Life Django 4.2.6 and custom `projects.User` with Django 5.2 LTS (`AbstractUser` + `django-allauth` Email verification + Google OAuth) and Neon PostgreSQL.
- **FR-0.3 Bug & Asset Cleanup**: Purge 59 MB of duplicated `background_video.mp4` and duplicated `templates/` static folders, replace all placeholder copy (`kjef`, *Mission: Impossible*), fix all 9 GRS v1.0 defects, establish `requirements.txt` and CI tests.

### Phase 1 — Browser-Native Fingerspelling & Alphabet MVP *(Weeks 3–8)*
- **FR-1.1 Zero-Friction Guest Lesson 1**: Any visitor lands on `/` and enters Interactive Lesson 1 in **<10 seconds** without creating an account. Progress persists locally in `IndexedDB` and optionally merges seamlessly into an account upon signup.
- **FR-1.2 Dual-Track Alphabet & Number Mastery (Tier 1)**:
  - **ASL Track**: 26-letter manual alphabet (including motion-tracked `J` and `Z`) + numerals `0–10`.
  - **BdSL Track**: Standardized **36 two-handed sign alphabet** (6 vowels + 30 consonants per CDD Bangladesh standard + 10 numerals) AND optional toggle for the **38-symbol one-handed BdSL alphabet** (NCSE/BNFD standard).
- **FR-1.3 100% On-Device Browser Webcam Verification**:
  - Uses `@mediapipe/tasks-vision` `HandLandmarker` (`numHands: 2`) inside a dedicated Web Worker with `OffscreenCanvas` + `ImageBitmap`.
  - Runs quantized `.tflite` (via `@litertjs/core` WebGPU/WASM) or `.onnx` (via `onnxruntime-web`) classifiers strictly in-browser.
  - Displays a live **On-Device Privacy Shield** confirming `0 bytes` of video uploaded.
- **FR-1.4 One-Fix-at-a-Time Geometric Coach**: Computes 3D finger flexion angles (MCP/PIP/DIP) and palm-orientation normal vectors to highlight the exact mispositioned joint on-screen and render one clear correction cue in English or Bangla.
- **FR-1.5 Left-Handed Mirror Mode**: Single persistent toggle that horizontally mirrors both demonstration videos/overlays and landmark evaluation coordinates.
- **FR-1.6 Bilingual UI (`EN` / `বাংলা`) & Visual Dictionary**: Searchable, virtualized dictionary with category filters, `0.5× / 0.75× / 1.0×` playback speed controls, multi-angle clips, and canonical `sign_id` lookup.
- **FR-1.7 Playful Gamification Loop**: Daily streak counter, XP points per completed sign/lesson, gentle celebratory micro-interactions, and an **opt-in** global/weekly leaderboard (opt-in by default privacy choice).

### Phase 2 — 5-Parameter Coach, Core Vocabulary Units & FSRS *(Weeks 9–16)*
- **FR-2.1 Full 5-Parameter Browser Tracking**: Enable `PoseLandmarker` (33 upper-body landmarks for forehead/chin/chest location) and `FaceLandmarker` (`outputFaceBlendshapes: true`, 52 ARKit blendshapes + head pose) inside the Web Worker.
- **FR-2.2 Non-Manual Marker (NMM) Grammar Coaching**: Live verification of raised eyebrows (ASL Yes/No questions), furrowed brows (ASL WH-questions), and head-shake negation (`[NEG...NEG]` in BdSL) paired with manual signs.
- **FR-2.3 Tier 2 Themed Everyday Vocabulary (100+ BdSL & 100+ ASL Core Signs)**: 5-minute themed units (Greetings, Family, Food & Drinks, Emotions, Medical/Emergency, Directions, Work/School) powered by pose-based sequence Transformers (**BdSL-SPOTER** / **SLRT+RQE** exported to ONNX/TFLite) and **DTW fallback** for newly added low-sample regional signs.
- **FR-2.4 Tier 3 Grammar & Sentence Structure Units**: Guided lessons teaching **BdSL SOV** syntax and **ASL Topic-Comment** structure, directional verbs, and spatial indexing.
- **FR-2.5 FSRS Spaced Repetition Engine**: Built on `ts-fsrs` (client calculation + atomic server persistence for signed-in users), surfacing 5-minute daily review queues alternating **receptive recall** (watch Deaf signer → pick meaning) and **expressive recall** (prompt → live webcam sign).
- **FR-2.6 Interactive 360° 3D Hand Inspector**: Lightweight rotatable **Three.js** hand model for inspecting occluded thumb, finger-crossing, and palm-orientation angles.
- **FR-2.7 Client-Side Learner Analytics Dashboard**: Interactive **Recharts** visualizations replacing GRS v1.0's server-side Matplotlib PNGs: mastery heatmap, 5-parameter breakdown radar/bars, FSRS retention forecast, and accuracy history.
- **FR-2.8 Experimental Gloss-to-Sentence & Bangla Sandbox**: Clearly labeled *"Experimental Sandbox"* converting signed gloss sequences into English and Bangla via zero-cost options (curated gloss rules, offline Argos Translate / self-hosted BanglaT5 on free HF Space, or opt-in free-tier AI tutor with zero PII).

### Phase 3 — Deaf Co-Creation Studio, Receptive Immersion & Public Launch *(Weeks 17–24)*
- **FR-3.1 Tier 4 Receptive Immersion & Dialogues**: Multi-signer Deaf conversation clips showing regional variation, variable-speed fingerspelling reading drills, and full **Picture-First Navigation Mode** for learners with limited written literacy.
- **FR-3.2 Community "Contribute a Sign" Consent Studio**:
  - Explicit informed consent gate (COAAST principles) with versioned consent logging and optional demographic metadata (for skin-tone/gender fairness auditing).
  - Records short landmark-verified clips or landmark-only sequences, uploads only upon explicit final confirmation via presigned object storage URL.
  - Issues a revocable **Record ID** (`OS-YYYY-XXXXXX`) allowing one-click permanent deletion of both video and extracted landmarks at any time.
- **FR-3.3 Deaf Peer-Review Moderation Queue**: Role-gated workbench (`deaf_reviewer`) allowing verified Deaf signers/interpreters to review submitted clips across the 5 linguistic parameters and approve, request reshoot, or reject before any clip enters training datasets or public lessons.
- **FR-3.4 Public Open Dataset v1.0 Export & Institutional Ready Launch**: Export Deaf-validated, consented recordings under `CC BY 4.0` / `CC0`, WCAG 2.2 AA compliance verification, and public launch timed for **Bangla Sign Language Day (Feb 7)** or **International Day of Sign Languages (Sep 23)**.

---

## 5. Non-Functional Requirements (NFRs)

| Category | Target Requirement | Verification Method |
|---|---|---|
| **Performance (Inference)** | ≥30 FPS tracking on desktop laptops & mid-range Android smartphones; main UI thread stays at 60 FPS (zero jank). | Web Worker profiling, Lighthouse mobile throttling, physical Android/iOS hardware check. |
| **Performance (Cold Load & Offline)** | Initial JS shell <250 KB gzipped; `.task` (~16.6 MB) & `.tflite`/`.onnx` models cached permanently via Service Worker / Cache API for offline repeat use. | Vite bundle analyzer + PWA offline verification in DevTools. |
| **Biometric Privacy** | **0 bytes** of live practice webcam video/images sent over the network; verified via strict CSP (`connect-src` allowlist) and automated network-zero test. | Playwright E2E test asserting zero media/frame uploads during live practice. |
| **Accessibility** | Full **WCAG 2.2 Level AA** compliance (with AAA targets for SC 1.2.6 prerecorded sign-language onboarding, SC 1.4.6 contrast where practical, and SC 2.5.8 ≥24×24px / 44×44px touch targets). | `axe-core` automated CI gate + keyboard-only navigation audit + screen-reader check. |
| **Unit Economics** | **\$0/month** operational cost for MVP and early public traction (<10,000 MAU); clean storage/DB/email adapters to avoid vendor lock-in. | Free-tier quota monitoring and monthly usage alerts at 75% threshold. |
| **Security** | Zero committed secrets, OWASP Top 10 controls, PostgreSQL RLS defense-in-depth, Argon2id/PBKDF2 password hashing, strict CORS & security headers. | Automated CI (`gitleaks`, `bandit`, `pip-audit`, `npm audit`, OWASP ZAP baseline). |
| **Localization** | Full bilingual UI in **English (`en`)** and **Bangla (`bn`)** with proper Bengali script shaping (`Hind Siliguri` / `Noto Sans Bengali`). | Bilingual UI snapshots & missing-key i18n CI check. |

---

## 6. Out of Scope (Explicit Anti-Goals)

To prevent scope creep and protect community trust, the following are **explicitly out of scope** for OpenSign v2.0:
1. **Live Medical / Legal / Classroom Interpreter Replacement**: OpenSign will never market itself as a live human-interpreter replacement or open-domain continuous video-to-speech translator.
2. **Server-Side GPU Video Streaming**: No WebRTC media relays or server-side PyTorch/OpenCV video inference pipelines.
3. **Consumer Paywalls or Locked Lesson Reviews**: Core learning, FSRS reviews, and dictionary access remain permanently free with zero subscription walls.
4. **Native iOS / Android Store Binaries (Phase 1–2)**: Delivered first as an installable, mobile-native-feeling **PWA** (`100dvh`, safe-area insets, offline cache); native store wrappers are deferred post-Phase 3.
5. **Non-Commercial Restricted Dataset Weights**: No production weights trained on C-UDA (`WLASL`) or unresolved `CC BY-NC-ND` datasets without explicit written license clearance.

---

## 7. Success Metrics & Release Gates

| Milestone | Key Success Indicators (KPIs) | Release Gate |
|---|---|---|
| **Phase 0 (Week 2)** | 0 secrets in Git history; 0 critical/high CVEs; 100% pass on backend CI test suite. | Live Django 5.2 staging API on Neon Postgres. |
| **Phase 1 (Week 8)** | ≥30 FPS in-browser tracking on laptop & mid-range Android; <10s time-to-first-sign as guest; ≥92% Top-1 accuracy on ASL A–Z & BdSL 36/38 alphabet; 200+ beta testers. | 0 bytes webcam upload verified; PWA live on Cloudflare Workers Static Assets. |
| **Phase 2 (Week 16)** | 100+ Deaf-validated BdSL signs & 100+ ASL signs; ≥90% unit-scoped Top-1 accuracy; 5-parameter NMM drills live; FSRS 7-day learner retention ≥35%. | `axe-core` WCAG 2.2 AA pass; FSRS sync verified. |
| **Phase 3 (Week 24)** | Active Deaf advisory sign-off (CDD / BNFD / university partners); ≥1,000 community-validated clips with Record ID lifecycle tested; open dataset v1.0 published. | Public launch + grant submission (iDEA / NLnet). |
