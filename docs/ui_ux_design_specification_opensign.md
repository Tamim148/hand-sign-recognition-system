# UI/UX Design Specification — OpenSign (BdSL + ASL Academy)

> **Visual Identity**: **Warm Playful Studio** — evolving GRS v1.0's signature Indigo/Violet/Lilac palette into a WCAG 2.2 AA/AAA-compliant, dual-mode design system blending **calm academic clarity** (light learning surfaces) with **playful gamified energy** (streaks, XP, picture-first scenes) and a **glare-free Dark Indigo-Slate Webcam Studio** for real-time signing.
> **Craft Grounding**: Built strictly on the design-engineering principles in `.agents/skills` (`hallmark`, `impeccable`, `emil-design-eng`, `animate`, `mobile-native`, `pick-ui-library`) and WCAG 2.2 AA/AAA Deaf-accessible standards.

---

## 1. Design Philosophy & Visual Direction

### 1.1 Evolution from GRS v1.0 Palette
GRS v1.0 established a recognizable Indigo/Violet brand identity across `style.css`, `login.css`, `features.css`, `start_backend.css`, and `gestures.css`:
- Legacy anchors: Deep Indigo `#4C489D` / `#5D54A4` / `#5C5696`, Periwinkle `#666498` / `#7D7BA3`, Vibrant Violet `#7952B3`, Soft Lilac `#D6D1FC`, and Magenta-Rose hover accent `#FF226D`.
- Legacy defects fixed in OpenSign v2.0:
  - Removed raw purple-to-blue / lavender login gradients (`#776BCC → #C7C5F4`) that hurt text legibility and looked generic.
  - Replaced low-contrast white-on-periwinkle (`#7D7BA3`) links with verified **≥4.5:1 AA / ≥7:1 AAA** contrast pairings.
  - Replaced harsh `#FF226D` full-card hover floods with disciplined **GRS Rose (`#D91B60`)** and **Warm Marigold (`#D97706`)** gamification accents reserved exclusively for streaks, XP milestones, and celebration moments.

### 1.2 Surface Mode Strategy
Different screens serve different visitor jobs, so visual energy scales intentionally by surface mode:
- **Persuade (`/`)**: Bold, uncluttered hero fitting completely within `1280×800` without scrolling—headline (≤7 words), one crisp sentence, and immediate **Start BdSL / Start ASL** guest action alongside a live interactive hand-preview stage.
- **Operate — Learning Path, Dictionary, Gamification (Warm Light Mode)**: Warm indigo-tinted paper canvas (`#F8F7FC`), pure white elevated cards (`#FFFFFF`) with crisp `1px` borders (`#E4E2F2`), playful rounded geometry (`12px–16px`), tactile streak badges, and picture-first visual cues.
- **Operate — Webcam Practice & 3D Studio (Dark Indigo-Slate Mode)**: Deep slate-indigo studio surround (`#111022` / `#191730`) framing the webcam feed and Three.js 3D hand canvas. Eliminates bright white monitor glare reflecting onto the signer's hands/face and maximizes landmark overlay legibility in low-light rooms.
- **Read — Sign Reference & Grammar Notes**: Restrained editorial measure (`65ch`), generous bilingual line-height for Bengali matra/diacritics, and structured 5-parameter anatomy cards.

---

## 2. Design Tokens (`tokens.css` — Single Source of Truth)

> **Hard Floor Rule**: Every color, font family, radius, shadow, and motion curve in OpenSign MUST reference these `:root` CSS custom properties. Zero hardcoded hex colors or font strings outside the token layer.

```css
:root {
  /* === Brand Indigo / Violet Heritage (Evolved from GRS v1.0) === */
  --os-indigo-950: #111022; /* Dark Studio Canvas */
  --os-indigo-900: #191730; /* Dark Studio Elevated Surface */
  --os-indigo-800: #252246; /* Dark Studio Card / Control */
  --os-indigo-700: #3D3982; /* High-Contrast AAA Ink / Hover Primary */
  --os-indigo-600: #4C489D; /* Primary Brand Action (GRS v1.0 core) - 7.1:1 on #FFF */
  --os-indigo-500: #5D54A4; /* Primary Brand Active / Chart Anchor */
  --os-indigo-400: #7872B8; /* Decorative Border / Dark-Mode Secondary */
  --os-indigo-200: #D6D1FC; /* Soft Lilac Highlight (GRS v1.0 para tint) */
  --os-indigo-100: #EAE7FD; /* Pill & Active Nav Background */
  --os-indigo-50:  #F8F7FC; /* Warm Indigo-Tinted Paper Light Canvas */

  /* === Playful Gamification Accents (Streaks, XP, Milestones) === */
  --os-rose-600:     #C81858; /* Darkened from GRS #FF226D — 5.7:1 AA on #FFF */
  --os-rose-100:     #FCE7F0; /* Soft Rose Badge Tint */
  --os-marigold-600: #B45309; /* Streak Flame Text (5.0:1 AA on #FFF) */
  --os-marigold-500: #F59E0B; /* Streak Flame Fill / Trophy Gold */
  --os-marigold-100: #FEF3C7; /* XP / Streak Pill Background */

  /* === Neutral Ink & Surfaces (Light Mode Default) === */
  --os-bg-canvas:    var(--os-indigo-50);
  --os-bg-surface:   #FFFFFF;
  --os-bg-subtle:    #F1F0F8;
  --os-border:       #E2E0F0;
  --os-border-strong:#C8C4E0;
  --os-text-primary: #171723; /* GRS v1.0 midnight ink — 16.9:1 on #F8F7FC */
  --os-text-secondary:#4A4863; /* 8.2:1 on #FFFFFF */
  --os-text-muted:   #676582; /* 5.1:1 AA on #FFFFFF */

  /* === Colorblind-Safe 5-Parameter Coaching Semantics (Always Paired with Icons) === */
  --os-coach-valid:      #15803D; /* Verified Match (Light) */
  --os-coach-valid-bg:   #DCFCE7;
  --os-coach-guide:      #B45309; /* One-Fix-At-A-Time Guidance (Light) */
  --os-coach-guide-bg:   #FEF3C7;
  --os-coach-error:      #B91C1C; /* Retry / Blocked (Light) */
  --os-coach-error-bg:   #FEE2E2;
  --os-privacy-shield:   #0F766E; /* On-Device Privacy Shield Teal */
  --os-privacy-shield-bg:#CCFBF1;

  /* === Typography === */
  --os-font-display: "Plus Jakarta Sans", "Hind Siliguri", system-ui, sans-serif;
  --os-font-body:    "Inter", "Hind Siliguri", "Noto Sans Bengali", system-ui, sans-serif;
  --os-font-bangla:  "Hind Siliguri", "Noto Sans Bengali", sans-serif;
  --os-font-mono:    "JetBrains Mono", ui-monospace, monospace;

  /* === Radii (Consistent Nesting Hierarchy) === */
  --os-radius-sm:   8px;   /* Inputs, small chips */
  --os-radius-md:   12px;  /* Buttons, nested cards */
  --os-radius-lg:   16px;  /* Primary cards, modals */
  --os-radius-xl:   24px;  /* Studio viewport frame */
  --os-radius-pill: 9999px;/* Streak badges, privacy shield */

  /* === Shadows (Subtle, Indigo-Tinted) === */
  --os-shadow-sm: 0 1px 2px rgba(23, 23, 35, 0.06);
  --os-shadow-md: 0 8px 24px -4px rgba(76, 72, 157, 0.12);
  --os-shadow-lg: 0 16px 40px -8px rgba(23, 23, 35, 0.18);

  /* === Motion Tokens (Emil Kowalski / Design Engineering Standards) === */
  --os-ease-out:    cubic-bezier(0.23, 1, 0.32, 1);
  --os-ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --os-ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --os-dur-press:   120ms;
  --os-dur-popover: 160ms;
  --os-dur-ui:      220ms;
  --os-dur-sheet:   340ms;
}

/* === Dark Studio Theme (Auto inside Webcam Studio + User Dark Toggle) === */
[data-theme="dark"],
.studio-surface {
  --os-bg-canvas:      var(--os-indigo-950);
  --os-bg-surface:     var(--os-indigo-900);
  --os-bg-subtle:      var(--os-indigo-800);
  --os-border:         #302C58;
  --os-border-strong:  #494480;
  --os-text-primary:   #F5F4FB;
  --os-text-secondary: #C6C3DE;
  --os-text-muted:     #9C98BE;
  --os-coach-valid:    #4ADE80;
  --os-coach-valid-bg: rgba(74, 222, 128, 0.14);
  --os-coach-guide:    #FBBF24;
  --os-coach-guide-bg: rgba(251, 191, 36, 0.15);
  --os-coach-error:    #F87171;
  --os-coach-error-bg: rgba(248, 113, 113, 0.15);
  --os-privacy-shield: #2DD4BF;
  --os-privacy-shield-bg: rgba(45, 212, 191, 0.14);
}
```

### Contrast Verification Summary (WCAG 2.2 AA ≥ 4.5:1 / AAA ≥ 7:1)
- `#171723` text on `#F8F7FC` canvas → **16.9:1 (AAA)**
- `#4C489D` Primary Button with `#FFFFFF` label → **7.1:1 (AAA)**
- `#C81858` Rose Accent on `#FFFFFF` → **5.7:1 (AA)**
- `#F5F4FB` Dark Studio primary text on `#111022` → **17.4:1 (AAA)**
- `#4ADE80` / `#FBBF24` coaching badges on `#191730` → **>9.5:1 (AAA)**

---

## 3. Typography & Bilingual Script Engineering (`EN` + `বাংলা`)

| Role | Font Family | Size (Desktop / Mobile) | Weight | Line Height | Usage Rules |
|---|---|---|---|---|---|
| **Display Hero** | `Plus Jakarta Sans` / `Hind Siliguri` | `clamp(2rem, 4vw, 3.25rem)` | `700` | `1.15` (`1.28` in `bn`) | One weight & one color; `overflow-wrap: break-word; min-width: 0` |
| **Page Title (H1)** | `Plus Jakarta Sans` / `Hind Siliguri` | `1.75rem` / `1.5rem` | `700` | `1.25` | Sentence case, never all-caps tracked eyebrows |
| **Section Head (H2)** | `Plus Jakarta Sans` / `Hind Siliguri` | `1.25rem` | `600` | `1.35` | Unit titles, dictionary headers |
| **Body Copy** | `Inter` / `Hind Siliguri` | `1rem` (`16px` min) | `400` | `1.6` (`1.75` in `bn`) | Generous leading prevents Bengali vowel signs (`া`, `ি`, `ু`, `ে`) from clipping |
| **UI Labels & Controls** | `Inter` / `Hind Siliguri` | `0.875rem` (`14px`) | `500–600` | `1.4` | Sentence case, untracked; inputs strictly `16px` minimum to block iOS auto-zoom |
| **Data / Record ID** | `JetBrains Mono` | `0.8125rem` | `500` | `1.4` | Exclusively for `Record ID`, FPS telemetry, and HamNoSys/gloss notation |

---

## 4. Curated Frontend UI Component Stack (Per `pick-ui-library`)

| UI Task | Standardized Library | Rationale |
|---|---|---|
| **Accessible Primitives** (Dialogs, Popovers, Select, Tabs, Tooltips, Switch) | **Base UI (`@base-ui-components/react`)** | Built-in ARIA, focus trapping, origin-aware `--transform-origin`, keyboard dismissal |
| **Mobile Drawers / Bottom Sheets** | **Base UI Drawer** | Native-feeling swipe-to-dismiss sheets for sign details & mobile filters |
| **Notifications / Toasts** | **Sonner (`sonner`)** | Pauses timers on tab hide, interruptible transitions, non-blocking XP/offline alerts |
| **Springs & Celebratory Motion** | **Motion (`motion/react` v14.2+)** | Hardware-accelerated springs for streak milestones, XP bursts, and coaching cards |
| **Animated Numeric Counters** | **NumberFlow** | Smooth digit rolling for XP earned, daily streaks, and live accuracy percentage |
| **Analytics Charts** | **Recharts** | Replaces GRS v1.0's server-side Matplotlib PNGs with accessible SVG client charts |
| **Virtualized Dictionary List** | **React Virtuoso** | Smooth scrolling over 4,000+ BdSL/ASL sign entries without DOM bloat |
| **3D Hand Model Inspector** | **Three.js (`three` + `@react-three/fiber` lazy chunk)** | Loaded on demand for 360° occluded-finger inspection |
| **State & Styling** | **Zustand**, **Tailwind CSS v4**, **CVA + clsx** | Zero prop-drilling for webcam/worker state; typed variants (`cva`) |

---

## 5. Key Screen Blueprints & Interaction Anatomy

### 5.1 Landing Page (`/`) — Persuade Mode
- **First Viewport (`1280×800`, `min-height: 100svh`)**:
  - Top bar: OpenSign wordmark, Language toggle (`EN | বাংলা`), Dictionary link, Login button.
  - Left column: Crisp 6-word headline (*"Learn real sign language, live and free"*), 1-sentence value proposition highlighting BdSL + ASL + 100% browser privacy, and two clear entry pills: **Start Bangla Sign (BdSL)** (primary `#4C489D`) & **Start ASL** (secondary outlined).
  - Right column (**Signature Stage**): Interactive preview of a Deaf demonstrator signing *"Hello / নমস্কার"* alongside a live animated 21-point hand landmark overlay and the teal **On-Device Privacy Shield** badge.
  - Zero fabricated metrics, zero fake testimonials, zero paywall pricing tables.

### 5.2 Gamified Learning Path (`/learn`) — Warm Playful Academy
- Sticky top stats bar: Active Language Pack pill (`BdSL` / `ASL` switcher), **Streak Flame** (`NumberFlow` count in Marigold `#F59E0B`), **Total XP**, and a prominent **"Due Today: N Signs"** FSRS Review card when cards are due.
- **4-Tier Winding Path**: Clear visual progression nodes grouped by Tier (`Tier 1: Alphabet & Numbers`, `Tier 2: Everyday Vocabulary`, `Tier 3: Grammar & Facial Markers`, `Tier 4: Conversations`).
- **Picture-First Toggle**: Collapses wordy descriptions into bold visual illustrations + sign GIF/video thumbnails so DHH learners with lower written literacy navigate intuitively.
- **Left-Handed Indicator**: Persistent icon pill in header so left-handed learners immediately know mirror mode is active.

### 5.3 Live Webcam Practice Studio (`/learn/:pack/:unit/:lesson`) — Dark Studio Mode
- **Layout (Desktop 12-col split / Mobile stacked `100dvh`)**:
  - **Top Utility Rail**: Lesson progress bar (segmented steps), **On-Device Privacy Shield** (`🔒 Camera stays on your device · 0 bytes sent`), **Left-Handed Mirror Toggle**, **5-Param / 3D Inspector Toggle**, and `Esc` Exit button.
  - **Left Stage (Reference)**: Looping Deaf demonstrator video with `0.5× / 0.75× / 1×` speed segmented control, front/side angle tabs, gloss in English + Bangla (`ধন্যবাদ / THANK YOU`), and optional expandable **360° Three.js Hand Inspector**.
  - **Right Stage (Live Mirror + Coaching)**:
    - Mirrored webcam feed with lightweight Canvas overlay drawing the 21-point hand skeleton (2 hands), upper-body location anchors (Phase 2), and subtle eyebrow/head-nod NMM indicators.
    - **Joint-Ring Highlight**: Misaligned finger joint pulses softly in Amber (`#FBBF24`) while correctly aligned joints glow subtle Emerald (`#4ADE80`).
    - **One-Fix-at-a-Time Banner** (pinned directly beneath webcam, never obscuring hands): Shows **at most 1 actionable sentence** at a time (e.g., `↗ Tuck your thumb across your palm` or `↑ Raise eyebrows for Yes/No question`), debounced every `600ms`.
    - **Dwell Ring Progress**: Circular `600ms` completion ring fills smoothly when target pose + NMMs hold steady, followed by a crisp Emerald match badge + `+10 XP` NumberFlow increment.
- **No-Camera Fallback**: Seamlessly collapses Right Stage into an interactive **Receptive Visual Quiz** card so users without a camera or permission still complete the lesson.

### 5.4 Searchable Visual Dictionary (`/dictionary`)
- Sticky search input (`font-size: 16px`, `enterkeyhint="search"`) with bilingual matching (`hello`, `হ্যালো`, `dhonnobad`, `ধন্যবাদ`).
- Horizontal scrollable category chips (`touch-action: pan-y`) + Dialect selector + Handedness filter.
- Cards display thumbnail/hover-preview (desktop `@media (hover: hover) and (pointer: fine)` only — tap-to-open sheet on touch devices!), English + Bangla gloss, category pill, handedness badge (`1-Hand` / `2-Hand`), and a verified **Deaf-Reviewed checkmark** badge.

### 5.5 Community "Contribute a Sign" Studio (`/contribute`, Phase 3)
- 3-Step transparent wizard:
  1. **COAAST Consent & Rights** (includes prerecorded sign-language consent video + explicit checkboxes + license choice + optional demographic fields).
  2. **Record & Preview** (framing silhouette overlay, 3-second countdown, local review before any network transfer).
  3. **Receipt & Record ID** (prominent monospace `Record ID` card e.g. `OS-2026-8F4K2A` with Copy button and direct link to *"Delete Anytime"* manager).

---

## 6. Motion, Micro-Interactions & Mobile-Native Engineering Rules

### 6.1 Motion Rules (Per `emil-design-eng` & `hallmark`)
- **Compositor-Only Animation**: Strictly animate `transform`, `opacity`, and `clip-path`. Never use `transition: all`, never animate `width`, `height`, `top`, or `left`.
- **Press Feedback**: Every button and tappable card implements `:active { transform: scale(0.97); transition: transform 120ms var(--os-ease-out); }`.
- **Natural Entry Scales**: Popovers, menus, and tooltips enter from `transform: scale(0.95); opacity: 0` anchored to `var(--transform-origin)` — never `scale(0)`.
- **Speed Budget**:
  - Button press: `100–160ms`
  - Tooltips & popovers: `125–200ms` (0ms delay on subsequent adjacent tooltip hovers)
  - Selects & dropdowns: `150–220ms`
  - Drawers & modals: `220–340ms` (`--os-ease-drawer`)
- **Zero Animation on Keyboard Shortcuts**: `Space`, `R`, `M`, `Esc`, and Tab navigation respond instantaneously with zero artificial motion delay.
- **Celebration Discipline**: Playful springs (`{ type: "spring", duration: 0.45, bounce: 0.22 }`) appear strictly on rare/high-value moments (lesson completion, streak milestone, FSRS deck cleared) and automatically simplify to a gentle `200ms` opacity fade under `@media (prefers-reduced-motion: reduce)`.

### 6.2 Mobile-Native PWA Baseline (Per `mobile-native`)
Mandatory platform-layer baseline shipped before the first component:
- Viewport meta: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />`
- Dual theme-color meta tags matching exact header ground:
  - Light: `<meta name="theme-color" media="(prefers-color-scheme: light)" content="#F8F7FC" />`
  - Dark: `<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#111022" />`
- Viewport units: `100dvh` for the Practice Studio & App Shell; `100svh` for the marketing hero (zero URL-bar layout shift).
- Safe areas: `padding-top: env(safe-area-inset-top)` on sticky headers; `padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px))` on bottom tab bars and drawers.
- Touch hygiene:
  - `html { -webkit-tap-highlight-color: transparent; overflow-x: clip; overscroll-behavior: none; }`
  - `button, a, [role="button"] { touch-action: manipulation; user-select: none; -webkit-user-select: none; }`
  - Never set `user-select: none` on `body` (learners must be able to copy glosses and `Record ID`s).
  - Never disable pinch-zoom (`user-scalable=no` is forbidden). Fix iOS input zoom properly via `input, textarea, select { font-size: 16px; }`.
  - Gate all hover effects inside `@media (hover: hover) and (pointer: fine)` to eliminate sticky taps on phones.

---

## 7. WCAG 2.2 AA/AAA Accessibility Checklist

| Criterion | OpenSign Implementation |
|---|---|
| **1.2.6 Sign Language (Prerecorded, AAA)** | Prerecorded BdSL and ASL video walkthroughs embedded in `/onboarding` and `/contribute` consent pages. |
| **1.4.1 Use of Color (A)** | Every coaching state (Valid / Fix / Retry) pairs color with distinct iconography (`✓`, `↗`, `✕`), border pattern, and plain text. |
| **1.4.3 / 1.4.6 Contrast (AA/AAA)** | All primary text exceeds `7:1`; all secondary labels and buttons exceed `4.5:1` across both Light and Dark Studio modes. |
| **2.1.1 Keyboard & 2.4.7 Focus Visible (AA)** | Every control reachable via keyboard; `:focus-visible` renders an instant `2px solid var(--os-indigo-600)` (or `#D6D1FC` in dark studio) with `2px` offset. |
| **2.5.8 Target Size Minimum (AA)** | Minimum `24×24 CSS px` everywhere; primary mobile touch targets strictly **`≥44×44 CSS px`**. |
| **2.3.3 Reduced Motion (AAA)** | Respects OS `prefers-reduced-motion: reduce` plus an in-app toggle in `/settings`. |
| **Zero Audio-Only Dependency** | No sound effects or voice instructions are ever required to complete any lesson, quiz, or alert. |
