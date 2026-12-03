# Pre-Ship Security Checklist — \$0 Free Tooling (`pre_ship_security_checklist_0_free_tooling.md`) — OpenSign

> **Operating Mandate**: Every single security scanner, secret detector, linter, SAST/DAST check, dependency auditor, and accessibility gate in this checklist runs at **\$0/month** using open-source CLI tools and **GitHub Actions Free** (unlimited minutes on public open-source repos; 2,000 min/month on private repos).
> **Release Rule**: No Phase 0, 1, 2, or 3 release may deploy to production with any unchecked **P0 / Blocker** item.

---

## 1. Free (\$0) Automated Security Toolchain Matrix

| Security Layer | Free / Open-Source Tool | Cost | Execution Trigger | Failure Condition |
|---|---|---|---|---|
| **Secret Scanning** | `gitleaks` + GitHub Native Secret Scanning + Push Protection | \$0 | Pre-commit hook + every PR CI | Any detected API key, password, token, or private key |
| **Python SAST** | `bandit -r backend/apps -ll` + `ruff check --select S` | \$0 | Every PR CI | Any Medium/High security finding (`subprocess`, hardcoded secret, SQL string format) |
| **Python Dependency Audit** | `pip-audit -r backend/requirements.txt` + GitHub Dependabot | \$0 | Every PR + weekly cron | Any High/Critical CVE with available patch |
| **JS / TS Dependency & SAST** | `npm audit --audit-level=high` + `eslint-plugin-security` | \$0 | Every PR CI | Any High/Critical vulnerability or `dangerouslySetInnerHTML` |
| **Django Deploy Hardening** | `python manage.py check --deploy --fail-level WARNING` | \$0 | Every PR CI (with prod settings stub) | Any missing HSTS, `DEBUG=True`, insecure cookie, or missing CSRF middleware |
| **PostgreSQL RLS Verification** | `pytest backend/apps/core/tests/test_rls_isolation.py` | \$0 | Every PR CI against Neon branch | Any cross-tenant read/write or role escalation succeeding |
| **Biometric Zero-Upload Proof** | Playwright E2E test (`tests/e2e/privacy-zero-upload.spec.ts`) | \$0 | Every PR CI | Any outbound `image/*`, `video/*`, or >4 KB binary payload during practice |
| **Dynamic Web Scan (DAST)** | **OWASP ZAP Baseline Action** (`zaproxy/action-baseline`) | \$0 | Weekly scheduled CI + Pre-release | Any High/Medium alert on staging API or PWA |
| **TLS & Security Headers** | **Mozilla HTTP Observatory CLI / Web** & `securityheaders.com` | \$0 | Pre-release manual + scripted curl check | Score below **A** or missing `CSP`, `HSTS`, `Permissions-Policy` |
| **WCAG 2.2 Accessibility Gate** | `@axe-core/playwright` + Lighthouse CI | \$0 | Every PR CI | Any Critical/Serious WCAG 2.2 AA violation |
| **Container Scanning** | **Trivy** (`aquasecurity/trivy-action`) on Django Docker image | \$0 | Every release build | Any Critical/High OS or Python package CVE |

---

## 2. Phase 0 Emergency Remediation Checklist (GRS v1.0 → v2.0)

- [ ] **P0-1**: Revoke compromised `grs334669@gmail.com` Gmail App Password in Google Account Security.
- [ ] **P0-2**: Generate fresh 64-byte cryptographic `DJANGO_SECRET_KEY`; verify old key never appears anywhere in v2 repo.
- [ ] **P0-3**: If keeping any commit history from GRS v1.0, run `git-filter-repo --invert-paths` / `--replace-text` to purge `GRS/settings.py` secrets and `db.sqlite3`, then force-verify with `gitleaks detect --log-opts="--all"`. *(Recommended: start clean v2 repo and keep scrubbed v1 archive separate.)*
- [ ] **P0-4**: Confirm **zero** `print()` statements touching passwords, tokens, or emails exist anywhere in `backend/`.
- [ ] **P0-5**: Confirm `DEBUG=False` default, single `CsrfViewMiddleware`, `SESSION_COOKIE_SECURE=True`, `CSRF_COOKIE_SECURE=True`, `SECURE_SSL_REDIRECT=True`.
- [ ] **P0-6**: Verify Django version is **`>=5.2,<5.3`** (LTS) and zero legacy `app.py` / `moving.py` / `test.py` subprocess calls remain.

---

## 3. Pre-Ship Verification Checklist (Run Before Every Production Release)

### A. Authentication, Sessions & RBAC
- [ ] Argon2id configured as primary password hasher; `min_length=10` enforced identically on signup, password change, and password reset.
- [ ] Login, signup, and password-reset endpoints return uniform anti-enumeration messages (verified by `pytest` status + body equality test).
- [ ] Password reset immediately invalidates all prior sessions for that user.
- [ ] Google OAuth verifies `state`, PKCE `code_verifier`, and `email_verified=true`, and refuses auto-connect to unverified local accounts.
- [ ] `POST /api/v1/auth/logout` requires valid CSRF token (no GET logout).
- [ ] All non-public endpoints fail closed (`401`/`403`) without valid role; `/api/v1/me` rejects `role`/`is_staff`/`total_xp` fields (`extra="forbid"`).

### B. Database & PostgreSQL RLS
- [ ] Web application connects using non-superuser `opensign_app` role (`NOBYPASSRLS`).
- [ ] `FORCE ROW LEVEL SECURITY` enabled on `users`, `oauth_identities`, `fsrs_cards`, `fsrs_review_logs`, `practice_attempts`, `user_lesson_progress`, `signs`, `community_recordings`, `community_reviews`, `security_audit_logs`.
- [ ] `opensign_app` has `REVOKE UPDATE, DELETE ON security_audit_logs`.
- [ ] `test_rls_isolation.py` passes 100% against a fresh Neon staging branch.
- [ ] Weekly encrypted `pg_dump` backup workflow tested with a real restore dry-run into a temporary Neon branch.

### C. Browser AI, Biometric Privacy & Headers
- [ ] Playwright `privacy-zero-upload.spec.ts` proves **0 bytes** of camera media leave the browser during live signing practice.
- [ ] `Permissions-Policy` explicitly denies `microphone=()`, `geolocation=()`, `payment=()`, and restricts `camera=(self)`.
- [ ] Strict `Content-Security-Policy` deployed on Cloudflare Workers Static Assets (`connect-src` restricted strictly to OpenSign API + static CDN; zero `unsafe-eval`).
- [ ] Every `.tflite` and `.onnx` bundle loaded by `vision.worker.ts` passes `SHA-256` checksum verification against `/api/v1/models/manifest`.
- [ ] Camera hardware LED turns off immediately on route exit (`MediaStreamTrack.stop()` verified on desktop Chrome + mobile Safari/Android Chrome).

### D. Community Studio & Dataset Governance (Phase 3 Gate)
- [ ] Presigned upload URLs enforce `5-min` expiry, `<=10 MB` size cap, `video/mp4` MIME restriction, and land in a non-public quarantine bucket.
- [ ] Contributors under age 18 are blocked at consent step; versioned `consent_version` and `consent_granted_at` are mandatory (`NOT NULL` + RLS `WITH CHECK`).
- [ ] End-to-end **`Record ID` deletion drill** tested: `DELETE /api/v1/community/recordings/{record_code}` returns `204`, object returns `404` on R2/B2, DB row has nulled keys/contributor and `revoked_deleted`, and `security_audit_logs` records `RECORD_ERASE`.
- [ ] Dataset licensing audit confirms **zero** production model weights trained on C-UDA (`WLASL`) or uncleared `CC BY-NC-ND` corpora.

### E. Abuse Protection & \$0 Free-Tier Guardrails
- [ ] Rate limits verified on `/auth/login`, `/auth/register`, `/auth/password-reset`, `/sandbox/translate`, and `/community/recordings/init` (automated `429` test).
- [ ] Free-tier usage alerts configured at **75% threshold** (Neon 750 MB / 75 CU-h, R2 7.5 GB / 7.5M reads, Brevo 225 emails/day).
- [ ] `robots.txt`, custom `404`/`500` pages (zero stack traces exposed), and `Sentry` DSN configured with PII scrubbing enabled.

---

## 4. Reference Free GitHub Actions Security Workflow (`.github/workflows/security.yml`)

```yaml
name: OpenSign Zero-Cost Security Gate
on: [push, pull_request]
jobs:
  secret-and-sast:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - uses: gitleaks/gitleaks-action@v2
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install bandit pip-audit ruff
      - run: bandit -r backend/apps -ll && pip-audit -r backend/requirements.txt && ruff check --select S backend/
      - uses: actions/setup-node@v4
        with: { node-version: "22" }
      - run: cd frontend && npm ci && npm audit --audit-level=high
```
