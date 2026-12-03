# GRS (Gesture Recognition System) — Complete A-to-Z Technical Report

## 1. Executive Summary & Purpose

**GRS (Gesture Recognition System)** is a full-stack **Django 4.2** web application integrated with real-time **computer vision (OpenCV + Google MediaPipe Hands)**, **TensorFlow Lite** gesture classification models, **NLP grammar correction (T5)**, and **English-to-Bangla translation**.

Its goal is to help users **learn, practice, simulate, and test hand gestures**—bridging communication with the deaf-mute community—by recognizing static hand signs and dynamic finger/hand movements from a live webcam feed, forming grammatically corrected English sentences, translating them into **Bangla**, and tracking user quiz progress with personal analytics charts and a global leaderboard.

- **Project Path**: `G:\My projects\GRS\GRS`
- **Development Timeline**: October 15, 2023 – January 18, 2024 (125 Git commits)
- **Authors / Contributors**:
  - **Mohammad Ittehad Rahman Sami** (`ittehadrahman` — 34 commits)
  - **Maliha Zaman Pushpita** (`Maliha-Zaman` — 49 commits)
  - **Tamim Afnan** (`Tamim148` — 42 commits)
- **ML Pipeline Lineage**: Built on top of the MediaPipe Hand Gesture Recognition architecture (21-keypoint MLP + 16-frame point-history MLP), expanded from the base template to **18 static hand signs** and **10 dynamic movement gestures**, and wrapped inside a Django web platform.

---

## 2. Tech Stack & System Architecture

### Technology Stack

| Layer | Technology / Library | Role in GRS |
|---|---|---|
| **Web Framework** | Django 4.2.6 (`GRS/settings.py`) | Routing, views, templates, session management, ORM, Admin, SMTP email |
| **Database** | SQLite (`GRS/db.sqlite3`) | Stores custom `User`, `Test`, and Django session tables |
| **Frontend UI** | Django Templates, Bootstrap, jQuery, Owl Carousel, FontAwesome, custom CSS/SCSS | Landing page, auth screens, simulation dashboards, searchable video cards, leaderboard |
| **Computer Vision** | OpenCV (`cv2`), Google MediaPipe Hands (`mp.solutions.hands`) | Live webcam capture (`1080×720`, mirrored), 21-landmark hand tracking, bounding boxes, skeleton overlay |
| **ML Inference** | TensorFlow Lite (`tf.lite.Interpreter`) | Real-time classification via quantized `.tflite` models |
| **ML Training** | TensorFlow / Keras, NumPy, scikit-learn, pandas, seaborn, Matplotlib | Neural network training, confusion matrix evaluation, `.hdf5` & `.tflite` export |
| **NLP / Sentence Formation** | `happytransformer` (`vennify/t5-base-grammar-correction`), `keytotext` (`pipeline("k2t")`, loaded globally but unused) | Converts recognized gesture word sequences into grammatically corrected English sentences |
| **Translation** | `googletrans` (`Translator`) | Translates English gesture output/sentences into **Bangla** (`dest='bn'`) |
| **Analytics Visualization** | Matplotlib (`Agg` backend) | Generates server-side base64-encoded PNG pie charts of test success rates |
| **Email Delivery** | Gmail SMTP (`smtp.gmail.com:587`, TLS) | Sends account verification links and password reset links |

### Architecture & Execution Flow

Rather than streaming video over WebRTC or WebSockets, Django views in `GRS/projects/views.py` launch standalone OpenCV/MediaPipe Python scripts (`app.py`, `moving.py`, `test.py`) synchronously via `subprocess.check_output(['python', '<script>.py'], universal_newlines=True)`:

```mermaid
flowchart LR
    Browser["Browser (Django Templates)"] -->|"HTTP GET / POST"| Django["Django Views (projects/views.py)"]
    Django -->|"ORM Queries"| SQLite[("SQLite (db.sqlite3)")]
    Django -->|"SMTP TLS"| Gmail["Gmail SMTP (Verify & Reset)"]
    Django -->|"subprocess.check_output"| CV["OpenCV + MediaPipe Scripts (app.py / moving.py / test.py)"]
    CV -->|"Local Webcam Window"| Cam["Host Webcam (1080x720)"]
    CV -->|"Inference"| TFLite["TFLite Models (KeyPoint & PointHistory)"]
    CV -->|"stdout gesture labels on ESC / timer"| Django
    Django -->|"Sentence Correction"| T5["HappyTextToText (T5 Base Grammar)"]
    Django -->|"Translate (dest='bn')"| GTrans["Google Translate (Bangla)"]
    Django -->|"Render Base64 Pie Chart"| MPL["Matplotlib (Agg)"]
```

1. The user clicks **START** on a simulation or test page in the browser.
2. Django spawns the corresponding Python script on the host machine, opening a native desktop OpenCV window (`Hand Gesture Recognition`).
3. Detected gesture labels are printed to `stdout` every 5 seconds (`app.py`, `moving.py`) or on every detected frame (`test.py`).
4. When the user presses **`ESC`** (or the 7-second countdown finishes in `test.py`), the subprocess terminates, Django collects `stdout`, optionally passes the words through T5 grammar correction and Google Translate (Bangla) or grades the test against SQLite, and returns the updated HTML page.

---

## 3. Complete Feature Breakdown (A to Z)

### A. Landing Page (`/` — `home.html`)
- Fullscreen looping hero video (`background_video.mp4`) overlaid with the slogan *"Learn / Communicate / Spread Positivity"*.
- Navigation header displaying **Login / Sign Up** buttons for unauthenticated visitors, or the logged-in user's username with a **Logout** button.
- Visual preview cards showcasing example static gestures (`Close`, `Open`, `Okay`).
- Features summary section highlighting the four core modules (**Static Gestures**, **Moving Gestures**, **Test Gestures**, **Learn Gestures**) with a button linking to `/features/`.
- Footer crediting the three project authors.

### B. Authentication & Account Lifecycle (`views.py`, `forms.py`)
GRS implements a custom session-based auth system backed by its own `projects.User` model (independent of Django's built-in `django.contrib.auth.models.User`):

- **Sign Up (`/signup/` — `registration/signup.html`)**:
  - Fields: `username`, `email`, `password`, `confirm_password` (with client-side password visibility eye toggles).
  - Password complexity regex (`is_valid_password`): at least 8 characters, including ≥1 lowercase letter, ≥1 uppercase letter, ≥1 digit, and ≥1 special character from `@$!%*?&`.
  - Rejects mismatched passwords and duplicate emails.
  - Hashes password with Django's `make_password()` (PBKDF2), generates a 32-char hex token (`secrets.token_hex(16)`), saves `User(is_verified=False)`, and emails `http://127.0.0.1:8000/verify/<verification_token>/`.
- **Email Verification (`/verify/<verification_token>/`)**:
  - Looks up unverified user by token, sets `is_verified = True`, saves, and renders `registration/login.html`.
- **Login (`/login/` — `registration/login.html`)**:
  - Case-insensitive email lookup (`email__iexact`), verifies password via `check_password()`, enforces `is_verified == True`, writes `request.session['user_id'] = user.id` (plus a manual `Session` record), and redirects to `home`.
- **Logout (`/logout/`)**:
  - Removes `user_id` from `request.session` and redirects to `login`.
- **Password Reset (`/password_reset/` & `/reset/<token>/`)**:
  - Generates a URL-safe token (`secrets.token_urlsafe(20)`), stores it in `user.password_reset_token`, and emails `http://127.0.0.1:8000/reset/<token>/`.
  - On POST to `/reset/<token>/`, hashes `new_password` with `make_password()`, clears `password_reset_token`, and redirects to `login`.

### C. Features Hub (`/features/` — `features.html`)
Central navigation page presenting four numbered cards:
1. **01 — Static Gestures** → `/start_backend/`
2. **02 — Moving Gestures** → `/start_backendMultiple/`
3. **03 — Test Gestures** → `/test/`
4. **04 — Learn Gestures** → `/gestures/`

### D. Static Gesture Recognition & Bangla Translation (`/start_backend/` — `start_backend.html`, `app.py`)
- **Auth Guard**: Redirects unauthenticated users to `/login/`.
- Displays a looping demonstration video (`simulation.mp4`), instructions card, output card, and **START** button.
- Clicking **START** executes `app.py`:
  - Captures webcam frames at `1080×720` (mirrored horizontally via `cv.flip(image, 1)`).
  - Runs MediaPipe Hands (`max_num_hands=1`, `min_detection_confidence=0.7`, `min_tracking_confidence=0.5`).
  - Draws bounding rectangle, 21-point hand skeleton (white lines with black outline, larger circles on fingertips), handedness + static gesture label (`Left:Open`, `Right:Peace`, etc.), green point-history trail (when `hand_sign_id == 2` / `Pointer`), top-left FPS meter (`CvFpsCalc`), and dynamic finger gesture label.
  - Every **5 seconds** (`interval = 5`), prints the recognized static hand sign label to `stdout`.
- When the user presses **`ESC`**, Django joins all printed lines with spaces (`gestures_output`), translates the text to **Bangla** (`gestures_output_bangla`) via `googletrans.Translator().translate(re, dest='bn').text`, and renders both in the Output box.

### E. Moving Gesture Simulation & AI Sentence Formation (`/start_backendMultiple/` & `/moving/` — `moving.py`)
- Both routes require login and execute `moving.py`.
- **Expanded Point-History Tracking (`moving.py`)**:
  - Extends `app.py` so `point_history` records trajectories for four hand poses rather than only `Pointer`:
    - `Pointer` (ID `2`): index fingertip `[8]`
    - `Open` (ID `0`): all five fingertips `[8, 12, 16, 20, 4]`
    - `Goodluck` (ID `5`): `[8, 12, 4]`
    - `Close` (ID `1`): thumb tip + four knuckles `[4, 5, 9, 13, 17]`
  - Prints the recognized label every 5 seconds to `stdout`.
- **AI Sentence Formation (`/start_backendMultiple/` — `start_backendMultiple.html`)**:
  - Joins all captured words into a string.
  - Runs them through HuggingFace T5 (`HappyTextToText("T5", "vennify/t5-base-grammar-correction")`, `TTSettings(num_beams=5, min_length=1)`) to produce a grammatically corrected English sentence.
  - Translates the resulting sentence into **Bangla** using `googletrans`.
  - *(See Section 9: `start_backendMultiple.html` currently omits the Output card, so the generated strings are passed in context but not rendered in HTML.)*
- **Moving Practice Page (`/moving/` — `moving.html`)**:
  - Launches `moving.py` directly for visual practice without NLP or text display.

### F. Gesture Testing / Quiz Mode (`/test/` — `test.html`, `test.py`)
- **Auth Guard**: Redirects to `/login/` if unauthenticated.
- Provides a dropdown (`name="text"`) containing 15 target gestures:
  `I`, `You`, `Peace`, `Open` *(displayed as "Close" — bug)*, `OK`, `Love`, `Goodluck`, `Thankyou`, `Agree`, `Disagree`, `Welcome`, `Little bit`, `How`, `Sick`, `Hungry`.
- Clicking **START** executes `test.py`:
  - Opens the webcam window with a **7-second countdown** (`countdown_duration = 7`).
  - Prints `keypoint_classifier_labels[hand_sign_id]` on every detected frame and exits automatically when 7 seconds elapse (or on `ESC`).
- Django extracts the last word of the last stdout line (`re_lines[-1].split()[-1]`), compares it case-insensitively with the selected target gesture, creates a `Test(user=user, input_text=text, output_text=re, match=ans)` database row, and displays the detected word and `True`/`False` match status.
- Provides a **Previous Results** button navigating to `/test_history/`.

### G. Test History & Personal Analytics (`/test_history/` — `test_history.html`)
- **Auth Guard**: Requires login.
- Lists every historical `Test` attempt for the logged-in user (`Input Text`, `Output Text`, `Match`).
- Computes overall accuracy (`match_count / count * 100`).
- Calls `generate_pie_chart(percentage)` using Matplotlib (`Agg` backend) to render a circle pie chart (`True Matches` in `#5C5696`, `False Matches` in `silver`), encodes the PNG to base64 in memory (`BytesIO`), and embeds it inline via `<img src="data:image/png;base64,{{ pie_chart }}">`.
- If the user has 0 tests, catches `ZeroDivisionError` and renders the page without a chart.
- Links directly to `/leaderboard/`.

### H. Global Leaderboard (`/leaderboard/` — `leaderboard.html`)
- **Auth Guard**: Requires login.
- Uses Django ORM aggregation:
  ```python
  User.objects
      .annotate(true_match_count=Count('test', filter=Q(test__match=True)))
      .annotate(total_tests_count=Count('test'))
      .order_by('-true_match_count')
  ```
- Displays a ranked table showing **User**, **Total Success**, and **Total Tries**.

### I. Searchable Gesture Learning Library (`/gestures/` — `gestures.html`)
- **Auth Guard**: Requires login.
- Contains **27 active video flashcards** (18 `static` + 9 `moving`; `POINTING UPWARDS` is commented out in the HTML):
  - **Static cards (18)**: `OPEN`, `CLOSE`, `POINTER`, `OK`, `LOVE`, `GOOD LUCK`, `THANK YOU`, `AGREE`, `DISAGREE`, `PEACE`, `BLESS`, `WELCOME`, `I`, `YOU`, `LITTLE BIT`, `HOW`, `SICK`, `HUNGRY`
  - **Moving cards (9 active + 1 commented)**: `No movement`, `CLOCKWISE`, `COUNTER CLOCKWISE`, `No`, `YES`, *(`POINTING UPWARDS` commented out)*, `POINTING DOWNWARDS`, `WAVING`, `COME FORWARD`, `SALUTING`
- **Live Text Search**: Typing in `#gesture-search` dynamically filters cards by matching `<h2>` titles.
- **Category Filter Dropdown**: Custom radio dropdown filters cards by `All Categories`, `static`, or `moving` (combining with the search query).
- **Hover-to-Play Demo Videos**: Hovering over a card's `.video-container` calls `playVideo(id)` and hides `"Hover to play"`; leaving pauses it (`pauseVideo(id)`).
- **Try It Yourself CTA**: Links static cards to `/start_backend/` and moving cards to `/moving/`.

### J. Interactive Data Collection & Model Training Tools
All three CV scripts (`app.py`, `moving.py`, `test.py`) support live dataset collection via keyboard controls:
- **`ESC`**: Exit webcam loop.
- **`n`**: Normal inference mode (`mode = 0`).
- **`k`**: Keypoint logging mode (`mode = 1`). Pressing keys **`0`–`9`** appends `[number + 10, *normalized_42_landmarks]` to `model/keypoint_classifier/keypoint.csv` (configured to append classes `10`–`19`).
- **`h`**: Point-history logging mode (`mode = 2`). Pressing keys **`0`–`9`** appends `[number, *normalized_32_history_coords]` to `model/point_history_classifier/point_history.csv`.

Retraining and TFLite quantization are handled by `keypoint.py` and `point.history.py`.

---

## 4. Machine Learning Models & Datasets Deep Dive

### Model 1: Static Hand-Sign Classifier (`KeyPointClassifier`)
- **Wrapper**: `GRS/model/keypoint_classifier/keypoint_classifier.py`
- **Training Script**: `GRS/keypoint.py`
- **Model Files**: `keypoint_classifier.hdf5` (23.2 KB), `keypoint_classifier.tflite` (7.2 KB, quantized)
- **Feature Preprocessing (`pre_process_landmark`)**:
  1. Convert 21 MediaPipe hand landmarks to pixel coordinates `(x, y)`.
  2. Translate all points relative to the wrist (`landmark[0]`).
  3. Flatten into a 42-element 1D vector.
  4. Divide every coordinate by `max(abs(vector))` for scale-invariant normalization into `[-1, 1]`.
- **Network Architecture**:
  `Input(42)` → `Dropout(0.2)` → `Dense(20, ReLU)` → `Dropout(0.4)` → `Dense(10, ReLU)` → `Dense(18, Softmax)`
- **Training Parameters**: `optimizer='adam'`, `loss='sparse_categorical_crossentropy'`, 75/25 train/test split (`RANDOM_SEED=42`), `batch_size=128`, `epochs=1000`, `EarlyStopping(patience=20)`, `ModelCheckpoint`, followed by `tf.lite.Optimize.DEFAULT` quantization.
- **Dataset (`keypoint.csv`)**: **9,092 samples**, 43 columns (`class_id` + 42 normalized floats), across **18 classes** (`keypoint_classifier_label.csv`):

| Class ID | Label (`keypoint_classifier_label.csv`) | Sample Count |
|---:|---|---:|
| 0 | Open | 1,522 |
| 1 | Close | 1,572 |
| 2 | Pointer | 1,356 |
| 3 | OK | 640 |
| 4 | Love | 555 |
| 5 | Goodluck | 452 |
| 6 | Thankyou | 203 |
| 7 | Agree | 252 |
| 8 | Disagree | 129 |
| 9 | Peace | 244 |
| 10 | Bless | 221 |
| 11 | Welcome | 325 |
| 12 | I | 347 |
| 13 | You | 348 |
| 14 | Little bit | 216 |
| 15 | How | 301 |
| 16 | Sick | 213 |
| 17 | Wish | 191 |
| **Total** | **18 Static Hand Signs** | **9,092** |

### Model 2: Dynamic Finger/Motion Classifier (`PointHistoryClassifier`)
- **Wrapper**: `GRS/model/point_history_classifier/point_history_classifier.py`
- **Training Script**: `GRS/point.history.py` (plus legacy 4-class notebook `GRS/point_history_classification.ipynb`, which recorded 97% validation accuracy on the original 4 classes)
- **Model Files**: `point_history_classifier.hdf5` (22.9 KB), `point_history_classifier.tflite` (6.7 KB, quantized)
- **Feature Preprocessing (`pre_process_point_history`)**:
  1. Maintain a rolling `deque(maxlen=16)` of tracked `(x, y)` coordinates (`TIME_STEPS=16`, `DIMENSION=2`).
  2. Subtract the first point `(base_x, base_y)` from all 16 points and divide `dx` by `image_width` and `dy` by `image_height`.
  3. Flatten into a 32-element 1D vector.
- **Network Architecture**:
  - **Active MLP (`use_lstm = False`)**: `Input(32)` → `Dropout(0.2)` → `Dense(24, ReLU)` → `Dropout(0.5)` → `Dense(10, ReLU)` → `Dense(10, Softmax)`
  - **Optional LSTM (`use_lstm = True`)**: `Input(32)` → `Reshape(16, 2)` → `Dropout(0.2)` → `LSTM(16)` → `Dropout(0.5)` → `Dense(10, ReLU)` → `Dense(10, Softmax)`
- **Inference Post-Processing**:
  - Softmax confidence threshold `score_th = 0.5`: any prediction below `0.5` returns `invalid_value = 0` (`No movement`).
  - Rolling temporal smoothing via majority vote (`Counter(finger_gesture_history).most_common()`) over the last 16 frames.
- **Dataset (`point_history.csv`)**: **4,264 labeled rows** (4,271 lines including 7 blank lines), 33 columns (`class_id` + 32 normalized floats), across **10 labels** (`point_history_classifier_label.csv`):

| Class ID | Label (`point_history_classifier_label.csv`) | Sample Count |
|---:|---|---:|
| 0 | No movement *(confidence-threshold fallback)* | 0 |
| 1 | Clockwise | 1,389 |
| 2 | Counter Clockwise | 1,279 |
| 3 | No | 202 |
| 4 | Yes | 168 |
| 5 | Pointing upwards | 104 |
| 6 | Pointing downwards | 303 |
| 7 | Waving | 410 |
| 8 | Come forward | 202 |
| 9 | Saluting | 207 |
| **Total** | **10 Dynamic Gestures (9 trained + 1 fallback)** | **4,264** |

---

## 5. Database Schema (`GRS/projects/models.py`)

```mermaid
erDiagram
    USER ||--o{ TEST : takes
    USER {
        bigint id PK
        varchar username UK "max_length=100"
        varchar email UK "EmailField"
        varchar password "max_length=128 (PBKDF2 hash via views.py)"
        bool is_verified "default=False"
        varchar verification_token "nullable, max_length=255"
        varchar password_reset_token "nullable, max_length=255"
    }
    TEST {
        bigint id PK
        text input_text "Expected gesture"
        text output_text "Detected gesture"
        bool match "default=False"
        bigint user_id FK "SET_NULL, nullable"
    }
```

- Both `User` and `Test` are registered in Django Admin (`GRS/projects/admin.py`).
- `User` defines `set_password()` and `check_password()` using unsalted SHA-256 (`hashlib.sha256`), **but these methods are unused**—`views.py` calls Django's `make_password()` and `check_password()` instead.
- `projects/migrations/` contains 13 migrations (`0001_initial.py` through `0012_merge_20240116_2223.py`) reflecting schema iterations where `Test` moved between a `ManyToManyField` on `User` and a `ForeignKey` on `Test`.

---

## 6. Complete URL Route Table

| URL Pattern | View Function | Auth Required | Template Rendered | Function / Behavior |
|---|---|---|---|---|
| `/admin/` | Django Admin | Admin | Built-in | Manage `User` and `Test` models |
| `/` | `views.home` | No | `home.html` | Landing page |
| `/signup/` | `views.register` | No | `registration/signup.html` | User signup + verification email |
| `/verify/<verification_token>/` | `views.verify_email` | No | `registration/login.html` | Verify account email token |
| `/login/` | `views.login` | No | `registration/login.html` | Email + password login |
| `/logout/` | `views.logout` | No | Redirect → `/login/` | Clear session `user_id` |
| `/password_reset/` | `views.password_reset_request` | No | `password_reset_request.html` | Request reset email |
| `/reset/<token>/` | `views.password_reset` | No | `password_reset.html` | Save new password |
| `/features/` | `views.features` | No | `features.html` | Feature directory hub |
| `/start_backend/` | `views.start_backend` | Yes | `start_backend.html` | Run `app.py` + Bangla translation |
| `/moving/` | `views.moving` | Yes | `moving.html` | Run `moving.py` practice session |
| `/start_backendMultiple/` | `views.start_backendMultiple` | Yes | `start_backendMultiple.html` | Run `moving.py` + T5 grammar correction + Bangla translation |
| `/test/` | `views.test` | Yes | `test.html` | Run 7s `test.py` quiz + save `Test` |
| `/test_history/` | `views.test_history` | Yes | `test_history.html` | Past tests + Matplotlib pie chart |
| `/leaderboard/` | `views.leaderboard` | Yes | `leaderboard.html` | All users ranked by true matches |
| `/gestures/` | `views.gestures` | Yes | `gestures.html` | Searchable video gesture library |

---

## 7. Complete Project Directory & File Map

```text
G:\My projects\GRS\GRS\
├── manage.py                           # Django management CLI
├── db.sqlite3                          # SQLite database (164 KB)
├── README.md                           # Project docs, requirements, screenshots
├── .gitignore                          # Standard Python/Django gitignore
├── app.py                              # Static hand-sign webcam recognizer (5s stdout)
├── moving.py                           # Multi-point moving gesture recognizer (5s stdout)
├── test.py                             # 7-second countdown quiz recognizer
├── keypoint.py                         # 18-class KeyPointClassifier training & TFLite export
├── point.history.py                    # 10-class PointHistoryClassifier training & TFLite export
├── point_history_classification.ipynb  # Original 4-class training/evaluation notebook
├── GRS/
│   ├── settings.py                     # Django config (SQLite, SMTP, static, middleware, sessions)
│   ├── urls.py                         # Root URLs (/admin/ + projects.urls)
│   ├── asgi.py / wsgi.py               # ASGI / WSGI entrypoints
├── model/
│   ├── __init__.py                     # Exports KeyPointClassifier & PointHistoryClassifier
│   ├── keypoint_classifier/
│   │   ├── keypoint_classifier.py      # TFLite inference wrapper
│   │   ├── keypoint_classifier.hdf5    # Keras model
│   │   ├── keypoint_classifier.tflite  # Quantized TFLite model
│   │   ├── keypoint_classifier_label.csv # 18 class names
│   │   └── keypoint.csv                # 9,092 training samples (6.98 MB)
│   └── point_history_classifier/
│       ├── point_history_classifier.py # TFLite inference wrapper (score_th=0.5)
│       ├── point_history_classifier.hdf5
│       ├── point_history_classifier.tflite
│       ├── point_history_classifier_label.csv # 10 class names
│       └── point_history.csv           # 4,264 training samples (1.69 MB)
├── utils/
│   └── cvfpscalc.py                    # Rolling-average OpenCV FPS calculator
└── projects/
    ├── admin.py                        # Registers User & Test
    ├── apps.py                         # ProjectsConfig
    ├── forms.py                        # RegistrationForm & LoginForm
    ├── models.py                       # User & Test ORM models
    ├── urls.py                         # 15 app routes
    ├── views.py                        # All view handlers, NLP/T5, translation, charts
    ├── tests.py                        # Empty
    ├── your_script.py                  # Unused placeholder script
    ├── migrations/                     # 13 migration files
    ├── static/                         # Active CSS, JS, fonts, images, 28+ MP4 demo videos
    └── templates/                      # 18 HTML templates + duplicated static assets
```

---

## 8. Running the Project (Requirements & Caveats)

- **Core Python Dependencies** (no `requirements.txt` exists; inferred from `README.md` and imports across `views.py` / scripts):
  - `django==4.2.6`
  - `mediapipe>=0.8.1`
  - `opencv-python`
  - `tensorflow>=2.3.0`
  - `numpy`, `scikit-learn`, `pandas`, `seaborn`, `matplotlib`
  - `happytransformer`, `keytotext`, `googletrans`
- **Start Server** (from `G:\My projects\GRS\GRS`):
  ```bash
  python manage.py runserver
  ```
  *(Note: `README.md` contains a typo `python mananage.py runserver`.)*
- **Startup Behavior**: On first launch, importing `projects/views.py` downloads/loads both the `keytotext` (`k2t`) pipeline and HuggingFace's `vennify/t5-base-grammar-correction` model into RAM before serving requests.
- **Local Webcam Requirement**: Because `app.py`, `moving.py`, and `test.py` open OpenCV windows on the machine running Django, the app must be used locally on a machine with a webcam (`--device 0`).

---

## 9. Bugs, Security Risks & Technical Debt Audit

### Critical Security Issues

| Severity | Location | Issue & Risk |
|---|---|---|
| **Critical** | `GRS/settings.py` (L24, L139–L140) | Hardcoded Django `SECRET_KEY`, Gmail account (`grs334669@gmail.com`), and plaintext Gmail App Password (`EMAIL_HOST_PASSWORD`) committed to the repository. |
| **High** | `projects/views.py` (L109–L110) | `login()` prints the user's plaintext password and stored hash to server stdout (`print(f"Entered password: {password}")`). |
| **Medium** | `GRS/settings.py` (L27, L48–L52, L131–L132) | `DEBUG = True`, `CSRF_COOKIE_SECURE = False`, `CSRF_COOKIE_SAMESITE = None`, and `CsrfViewMiddleware` is registered twice in `MIDDLEWARE`. |
| **Medium** | `projects/views.py` (L360–L369, L60–L68) | `password_reset()` skips `is_valid_password()` complexity enforcement; `register()` checks duplicate `email` but not duplicate `username` (throws unhandled `IntegrityError`). |
| **Low** | `projects/views.py` (L114–L117) | `login()` manually creates a `Session(session_key=str(user.id))` DB row in addition to setting `request.session['user_id'] = user.id`, which does not match Django's session cookie key. |

### Functional Bugs & Logic Discrepancies

1. **Output Never Displayed on `/start_backendMultiple/` (`start_backendMultiple.html`)**:
   `views.start_backendMultiple` generates the T5-corrected English sentence (`gestures_output`) and Bangla translation (`gestures_output_bangla`), but `start_backendMultiple.html` lacks an output card to display those template variables (and its `<button>` has an invalid `action="{% url 'moving' %}"` attribute, though `<form method="post">` still submits to the current URL).
2. **`moving.py` Prints Static Signs Instead of Moving Gestures (`moving.py` L210)**:
   Even though `moving.py` tracks multi-finger trajectories and runs `point_history_classifier`, it prints `keypoint_classifier_labels[hand_sign_id]` instead of `point_history_classifier_labels[most_common_fg_id[0][0]]`.
3. **Class 17 Label Mismatch (`Wish` vs. `Hungry`)**:
   `keypoint_classifier_label.csv` defines Class 17 as **`Wish`**, whereas `gestures.html` (card 18, `Hungry.mp4`) and `test.html` (dropdown option `Hungry`) expect **`Hungry`**—meaning the `Hungry` test option can never match the model's output.
4. **Miswired Dropdown Option (`test.html` L55)**:
   `<option value="Open">Close</option>` sends `"Open"` when the user selects `"Close"`.
5. **Multi-Word Gesture Cannot Pass Quiz (`views.py` L244)**:
   `test()` extracts only the last token (`last_word = last_line.split()[-1]`), so `"Little bit"` becomes `"bit"` and always evaluates to `match = False` against `"Little bit"`.
6. **Broken Verification Failure Redirect (`views.py` L96)**:
   `verify_email()` executes `redirect('registration/signup.html')` (a template path instead of URL name `'signup'`), producing a 404 on invalid/expired tokens.
7. **Redundant Double Inference Per Frame (`app.py`, `moving.py`, `test.py`)**:
   All three scripts invoke `keypoint_classifier()` and `point_history_classifier()` **twice per frame** on identical inputs before drawing and printing.
8. **Unclean Early Return in `test.py` (L114–L117)**:
   When the 7-second countdown finishes, `main()` returns `debug_image` immediately without reaching `cap.release()` or `cv.destroyAllWindows()` (relies on process exit for cleanup).
9. **Duplicate JavaScript Handler (`gestures.html` L943–L989)**:
   `filterGestures()` is defined twice and attached twice to `#gesture-search`'s `input` event (the second definition overrides the first, causing it to execute twice per keystroke).

### Incomplete Content, Performance Bottlenecks & Dead Files

- **Placeholder Text Left in Production Templates**:
  - `home.html` (L155–L175): All 4 feature cards display `<p>kjef</p>` placeholder copy and contain unclosed `<h2>` tags.
  - `gestures.html` (L280–L878): 21 of the 27 gesture cards contain the *Mission: Impossible* plot synopsis (*"Ethan Hunt and his IMF team, along with some familiar allies, race against time after a mission gone wrong."*).
  - `features.html`, `start_backend.html`, and `test.html` reuse identical copy across different sections (e.g., Static Gestures describes *"moving gestures"*).
- **Heavy Cold-Start Overhead (`views.py` L34–L40)**:
  Both `pipeline("k2t")` (completely unused) and `HappyTextToText("T5", "vennify/t5-base-grammar-correction")` are instantiated at module import time on every Django server boot/reload.
- **Non-Scalable Synchronous Architecture**:
  `subprocess.check_output` blocks the Django worker thread for the entire webcam session and binds video capture to the server host's local webcam rather than the client browser.
- **Unused / Orphaned Files & Duplicated Assets**:
  - Unused code/templates: `projects/your_script.py`, `projects/templates/gestureTest.html`, `email_sent.html`, `email_verified.html`, `password_reset_email_sent.html`, `verificatio_failed.html`.
  - `projects/templates/` duplicates entire `css/`, `js/`, `fonts/`, `images/`, and `scss/` folders from `projects/static/`, including **three separate copies** of `background_video.mp4` (~19.8 MB each, ~59 MB total).
  - No automated test suite (`projects/tests.py` is empty) and no `requirements.txt`.
