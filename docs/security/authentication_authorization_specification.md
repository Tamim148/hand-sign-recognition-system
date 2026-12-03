# Authentication & Authorization Specification (`authentication_authorization_specification.md`) — OpenSign

> **Purpose**: Complete identity lifecycle, session architecture, password standards, Google OAuth flow, guest-to-learner upgrade handoff, and RBAC enforcement specification for OpenSign (Django 5.2 LTS + `django-allauth`).
> **Related Docs**: [App Security Architecture](./application_security_architecture_standards.md) · [RLS & RBAC Policies](../database/row_level_security_rls_policies_rbac.md) · [Data Privacy Spec](./data_security_privacy_specification.md)

---

## 1. Authentication Architecture (Replacing GRS v1.0's Broken Auth)

GRS v1.0 used a custom `projects.User` model bypassing Django's authentication framework (causing duplicate-username crashes, orphaned `Session(session_key=str(user.id))` records, plaintext password logging, missing reset complexity checks, and 404 verification redirects).

OpenSign v2.0 standardizes on **Django 5.2 LTS `AbstractUser`** paired with **`django-allauth` (Headless API mode)**, supporting:
1. **Guest Mode (Zero Auth Required)**: Instant access to Lesson 1, full Dictionary browsing, and local browser AI practice (`IndexedDB` persistence).
2. **Email + Password Registration**: Verified via single-use, time-limited cryptographic tokens sent over **Brevo / Resend** (\$0 free tier).
3. **Google OAuth 2.0 (OpenID Connect + PKCE)**: One-click sign-in with automatic email verification for verified Google emails.

---

## 2. Session & Cookie Security Standard

Because OpenSign runs a SPA frontend (`opensign.org`) talking to a same-site API (`api.opensign.org`), **HTTP-only, Secure, SameSite cookies** (Django database-backed sessions) are strictly preferred over `localStorage` JWTs (which are vulnerable to XSS token theft):

| Setting | Production Value | Rationale |
|---|---|---|
| `SESSION_ENGINE` | `django.contrib.sessions.backends.db` | Instant server-side revocation on logout, password reset, or compromise |
| `SESSION_COOKIE_HTTPONLY` | `True` | Prevents JavaScript (`document.cookie`) from reading session tokens |
| `SESSION_COOKIE_SECURE` | `True` | Transmitted strictly over HTTPS (TLS 1.3) |
| `SESSION_COOKIE_SAMESITE` | `'Lax'` | Protects against CSRF while supporting top-level OAuth redirects |
| `SESSION_COOKIE_AGE` | `1209600` (14 days, sliding disabled on sensitive actions) | Balanced learner convenience without indefinite sessions |
| `SESSION_COOKIE_DOMAIN` | `.opensign.org` *(or `__Host-` prefix if reverse-proxied under single origin)* | Clean SPA ↔ API cookie scoping (prefer single-origin proxy on Cloudflare Workers `/api/*` → `__Host-sessionid`!) |
| `CSRF_COOKIE_SECURE` | `True` | Double-submit `X-CSRFToken` header required on all mutating (`POST`/`PATCH`/`DELETE`) API requests |
| `LOGOUT_METHOD` | `POST` only (CSRF-protected) | Eliminates CSRF logout attacks (Django 5.x compliance) |

---

## 3. Password Hashing, Validation & Account Lifecycle

### 3.1 Password Hashing
Configure **Argon2id** as the primary password hasher (`argon2-cffi` — OWASP recommended, memory-hard) with PBKDF2-SHA256 as fallback:
```python
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
]
```
*(Eliminates GRS v1.0's unused unsalted SHA-256 `set_password` methods permanently.)*

### 3.2 Password Policy (Enforced on BOTH Signup AND Password Reset!)
Follows **NIST SP 800-63B** & Django validators:
- Minimum length: **10 characters** (max 128 characters to prevent DoS hashing bombs).
- Rejects common passwords (`CommonPasswordValidator`), numeric-only passwords, and user-attribute similarity (`UserAttributeSimilarityValidator`).
- **No arbitrary special-character gymnastics that force weak predictable patterns** — encourages passphrases while blocking breached/common strings.
- Checked identically on `/api/v1/auth/register`, `/api/v1/auth/password-reset/confirm`, and `/api/v1/auth/password-change`.

### 3.3 Anti-Enumeration & Token Lifetimes
- **Registration & Password Reset Responses**: Always return a generic `200 OK` message (*"If an account matches this email, instructions have been sent"*) so attackers cannot harvest registered user emails.
- **Login Failures**: Always return generic `401 Unauthorized` (*"Invalid email or password"*) regardless of whether the email exists, password failed, or email is unverified (offering a separate rate-limited *"Resend verification email"* flow).
- **Token Security**:
  - Verification token TTL: **24 hours**, single-use, stored as SHA-256 hash in DB (never raw token).
  - Password reset token TTL: **1 hour**, single-use; successful reset immediately **invalidates ALL active sessions** for that user and writes an `AUTH_PASSWORD_RESET` row to `security_audit_logs`.
- **Duplicate Username Handling**: Gracefully validates case-insensitive username uniqueness (`username__iexact`) via Pydantic/serializer returning clean `409 Conflict` JSON (fixing GRS v1.0's unhandled `IntegrityError`).

---

## 4. Google OAuth 2.0 Flow (PKCE + State Validation)

```mermaid
sequenceDiagram
    participant Browser as OpenSign PWA
    participant API as Django 5.2 (allauth)
    participant Google as Google OIDC

    Browser->>API: GET /api/v1/auth/google/start
    API-->>Browser: 302 Redirect to Google (state + PKCE code_challenge)
    Browser->>Google: User authenticates & consents (scope: openid email profile)
    Google-->>Browser: 302 Callback ?code=...&state=...
    Browser->>API: GET /api/v1/auth/google/callback?code=...&state=...
    API->>API: Verify state cookie & PKCE code_verifier
    API->>Google: Exchange code for id_token (verify signature, aud, iss, exp, email_verified=true)
    API->>API: Link or create User(role='learner', is_email_verified=True) + rotate session ID
    API-->>Browser: Set-Cookie: __Host-sessionid (HttpOnly, Secure) -> Redirect /learn?sync_guest=1
```

- **Account Linking Rule**: Never silently link an unverified email account to an OAuth login (`SOCIALACCOUNT_EMAIL_AUTHENTICATION_AUTO_CONNECT = False` unless existing account's email is already verified) to prevent pre-hijacking account takeover attacks!

---

## 5. Authorization (RBAC) Enforcement & Role Promotion

### 5.1 Role Definitions
- `guest`: Unauthenticated visitor. No DB session; strictly read-only on published curriculum & Lesson 1.
- `learner`: Default role assigned on signup. Owns personal FSRS cards, progress, analytics, optional leaderboard visibility, and own community recordings.
- `deaf_reviewer`: Verified Deaf educator or interpreter manually promoted by an `admin` (after identity/community vetting). Gains read/review access to `/moderate` and `community_recordings` in `pending_review`.
- `curriculum_editor`: Trusted maintainer managing `language_packs`, `units`, `lessons`, `signs`, and `ml_model_bundles`.
- `admin`: Superuser managing platform configuration, role promotion, and read-only audit log inspection.

### 5.2 Django Ninja Guard Pattern (Fail-Closed Default)
Every non-public endpoint explicitly declares its required guard; omitting auth denies access by default:
```python
def require_roles(*allowed_roles: str):
    def _auth_guard(request):
        user = request.user
        if not user.is_authenticated or not user.is_active or user.deleted_at is not None:
            raise HttpError(401, "Authentication required")
        if user.role not in allowed_roles and user.role != "admin":
            audit_log(actor=user, event="AUTHZ_DENIED", resource=request.path)
            raise HttpError(403, "Insufficient permissions")
        set_rls_context(user)  # Synchronizes PostgreSQL SET LOCAL app.current_user_id/role
        return user
    return _auth_guard
```
- **Role Escalation Controls**:
  - `role`, `is_staff`, `is_superuser`, and `is_email_verified` are **never** writable via `/api/v1/me` (blocked by Pydantic `extra="forbid"` AND enforced by PostgreSQL RLS `WITH CHECK` policy on `users`).
  - Promoting a user to `deaf_reviewer` or `curriculum_editor` requires `admin` privilege, re-authentication within 15 minutes, and writes an immutable `ROLE_CHANGE` record into `security_audit_logs`.
