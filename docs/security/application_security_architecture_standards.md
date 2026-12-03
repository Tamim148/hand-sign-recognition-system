# Application Security Architecture & Standards (`application_security_architecture_standards.md`) — OpenSign

> **Purpose**: Authoritative security engineering standards for OpenSign (Django 5.2 LTS API + Vite/React/TypeScript Browser-AI PWA + Neon PostgreSQL + Cloudflare Workers Static Assets / R2), closing every vulnerability audited in GRS v1.0 and hardening the browser-side ML architecture.
> **Related Docs**: [Auth & AuthZ Spec](./authentication_authorization_specification.md) · [Data Security & Privacy](./data_security_privacy_specification.md) · [STRIDE Threat Model](./stride_threat_model.md) · [\$0 Pre-Ship Checklist](./pre_ship_security_checklist_0_free_tooling.md) · [RLS Policies](../database/row_level_security_rls_policies_rbac.md)

---

## 1. Phase 0 Mandatory Remediation (Closing GRS v1.0 Findings)

Before writing a single v2.0 feature, the following verified defects from `GRS_REPORT.md` MUST be permanently remediated:

| GRS v1.0 Defect | Remediation Standard in OpenSign v2.0 | Verification |
|---|---|---|
| Hardcoded `SECRET_KEY`, `grs334669@gmail.com` & Gmail App Password in `settings.py` | Revoke Gmail App Password immediately; rotate `SECRET_KEY`; scrub entire Git history with `git-filter-repo`; load all secrets strictly via `django-environ` from platform secret stores | `gitleaks detect --source .` returns 0 leaks |
| Plaintext password printed to stdout in `views.py` (`print(f"Entered password: {password}")`) | Delete all `print()` debug statements; install structured JSON logging with automated redaction filter stripping `password`, `token`, `cookie`, `authorization`, `secret` keys | `ruff` + `bandit` + log redaction unit test |
| End-of-Life Django 4.2.6 (EOL April 7, 2026) | Upgrade cleanly to **Django 5.2 LTS** (security support through April 2028) | `pip-audit` reports 0 known CVEs |
| `DEBUG = True`, `CSRF_COOKIE_SECURE = False`, `CSRF_COOKIE_SAMESITE = None`, duplicate `CsrfViewMiddleware` | Enforce `DEBUG = False` default in production settings; single `CsrfViewMiddleware`; `SECURE_SSL_REDIRECT = True`, `CSRF_COOKIE_SECURE = True`, `SESSION_COOKIE_SECURE = True`, `CSRF_COOKIE_SAMESITE = 'Lax'` | `python manage.py check --deploy --fail-level WARNING` |
| Blocking `subprocess.check_output(['python', 'app.py'])` shell execution | Delete all `subprocess` invocations and host OpenCV scripts; 100% browser-side inference | `bandit` B603/B607 check passes with zero subprocess calls |

---

## 2. Security Architecture & Trust Boundaries

```mermaid
flowchart LR
    subgraph TB1["Trust Boundary 1: Learner Browser Sandbox (Untrusted Client, Trusted for Local Video)"]
        PWA["React PWA UI"]
        WW["Vision Web Worker (WASM / WebGPU)"]
        IDB["IndexedDB (Guest Progress Only)"]
        PWA <--> WW
    end

    subgraph TB2["Trust Boundary 2: Edge CDN & Static Storage"]
        CF["Cloudflare Workers Static Assets (Strict CSP + HSTS)"]
        R2["Cloudflare R2 / Fallback CDN (Read-Only Public Videos & SHA-256 Verified Models)"]
        R2Stage["Private Staging Bucket (Phase 3 Presigned Uploads Only)"]
    end

    subgraph TB3["Trust Boundary 3: Python API Container (Django 5.2 LTS + Django Ninja)"]
        MW["Security Headers + Rate Limit + CORS + CSRF + RLS Middleware"]
        API["Pydantic v2 Schema Validation + RBAC Guards"]
    end

    subgraph TB4["Trust Boundary 4: Data Plane (Neon PostgreSQL 16)"]
        PG[("PostgreSQL + FORCE RLS (opensign_app non-superuser)")]
    end

    PWA -->|"HTTPS TLS 1.3 + Cookie + CSRF"| MW --> API -->|"Parameterized ORM + SET LOCAL RLS"| PG
    WW -->|"GET .task / .tflite / .onnx (SHA-256 Checked)"| R2
    PWA -.->|"Phase 3 Opt-In Presigned PUT (10 MB cap, video/mp4)"| R2Stage
```

---

## 3. Mandatory HTTP Security Headers & Content Security Policy (CSP)

Configured both on **Cloudflare Workers Static Assets** (`_headers` for the PWA) and via Django `SecurityMiddleware` / custom header middleware for API responses:

### 3.1 PWA Strict Content Security Policy (Supports WASM/WebGPU MediaPipe + Zero Exfiltration)
```http
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'wasm-unsafe-eval';
  worker-src 'self' blob:;
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
  font-src 'self' https://fonts.gstatic.com;
  img-src 'self' data: blob: https://media.opensign.org;
  media-src 'self' blob: https://media.opensign.org;
  connect-src 'self' https://api.opensign.org https://media.opensign.org https://cdn.jsdelivr.net https://storage.googleapis.com;
  frame-ancestors 'none';
  base-uri 'self';
  form-action 'self';
  upgrade-insecure-requests;
```
> **Why `connect-src` Matters for Biometric Privacy**: By allowlisting **only** OpenSign's own API and read-only CDN origins, even a compromised third-party frontend script cannot silently exfiltrate webcam canvas data to an attacker domain. `'wasm-unsafe-eval'` permits MediaPipe & LiteRT.js/ONNX WASM compilation without enabling JavaScript `eval()`.

### 3.2 Mandatory Platform Headers
- `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()` *(Explicitly disables microphone, GPS, and USB—OpenSign uses camera ONLY on self-origin!)*
- `Cross-Origin-Opener-Policy: same-origin` & `Cross-Origin-Embedder-Policy: credentialless` *(Enables `SharedArrayBuffer` / multi-threaded WASM SIMD for fast ONNX/LiteRT inference while still permitting cross-origin CDN media.)*

---

## 4. Input Validation, Injection Defense & API Hardening

1. **Strict Pydantic v2 Validation (Django Ninja)**:
   - Every POST/PATCH request body is parsed through typed Pydantic v2 schemas with explicit `max_length`, numeric bounds (`confidence_score: float = Field(ge=0.0, le=1.0)`), regex slugs (`sign_id: ^[a-z0-9_]{3,80}$`), and `extra = "forbid"` (rejects mass-assignment / unexpected fields like `role`, `is_superuser`, `total_xp`).
2. **SQL Injection Elimination**:
   - Exclusively use Django ORM parameterized queries. Any raw SQL (e.g., `set_config` for RLS) strictly uses `%s` parameter placeholders—never f-strings or `.format()`.
3. **XSS & Template Safety**:
   - React JSX auto-escapes all dynamic strings (`gloss_en`, `gloss_bn`, `username`, `comment`). `dangerouslySetInnerHTML` is banned by ESLint (`react/no-danger: error`).
4. **Anti-Cheat / Progress Integrity**:
   - Client never sends arbitrary `total_xp` or `current_streak_days`. Server computes XP increments and streak continuity from validated lesson/review events and enforces realistic rate bounds (e.g., max 120 practice attempts per hour per user).
5. **Model Integrity Verification (Supply-Chain Defense)**:
   - Before compiling any downloaded `.tflite` or `.onnx` bundle inside `vision.worker.ts`, the worker hashes the fetched `ArrayBuffer` via `crypto.subtle.digest('SHA-256', buffer)` and compares it against `ml_model_bundles.sha256_checksum` returned by `/api/v1/models/manifest`. Mismatches abort execution and alert Sentry.
6. **Presigned Upload Hardening (Phase 3 Community Studio)**:
   - Presigned `PUT` URLs expire in **5 minutes**, enforce exact `Content-Type: video/mp4` (or `application/json` for landmarks) and `Content-Length <= 10 MB`, and land in a **non-public quarantine bucket** until a `deaf_reviewer` approves and a sanitization job re-encodes via FFmpeg (stripping all EXIF/container metadata and audio tracks!).

---

## 5. Rate Limiting & Abuse Prevention (\$0 Implementation)

Without paying for Redis or a paid WAF, OpenSign combines **Cloudflare Free WAF/Rate Rules** at the edge with **Django Database/In-Memory Cache rate limiting (`django-ratelimit` / Ninja throttle)** at the API:

| Endpoint | Rate Limit | Key | Penalty |
|---|---|---|---|
| `POST /api/v1/auth/login` | 5 req / minute · 20 / hour | IP hash + normalized email | HTTP `429` + exponential backoff + audit log |
| `POST /api/v1/auth/register` | 3 req / hour | IP hash | HTTP `429` |
| `POST /api/v1/auth/password-reset` | 3 req / hour | IP hash + email | HTTP `429` (identical 200 response text to block enumeration) |
| `POST /api/v1/attempts` & `/fsrs/review` | 60 req / minute | `user_id` | HTTP `429` |
| `POST /api/v1/sandbox/translate` | 15 req / minute · 100 / day | `user_id` | HTTP `429` (protects free-tier translation quota) |
| `POST /api/v1/community/recordings/init` | 10 uploads / day | `user_id` | HTTP `429` (protects free-tier R2 10 GB cap) |

---

## 6. Dependency, Container & Secret Management Standards

- **Pinned Dependencies**: Both `backend/requirements.txt` (generated via `pip-compile --generate-hashes` or `uv pip compile`) and `frontend/package-lock.json` lock exact versions and hashes.
- **Minimal Non-Root Docker Container**: Multi-stage `python:3.12-slim` image running `gunicorn` as unprivileged UID `10001` (`USER appuser`), read-only root filesystem where possible, zero dev compilers in final stage.
- **Environment Variable Discipline**: `.env` is strictly `.gitignore`d; `.env.example` contains dummy placeholders only. Production secrets live strictly in Koyeb/Render/Cloudflare/GitHub Actions encrypted secret vaults.
