# Row-Level Security (RLS) Policies & RBAC Matrix (`row_level_security_rls_policies_rbac.md`) — OpenSign

> **Defense-in-Depth Architecture**: OpenSign enforces authorization at **two independent layers**:
> 1. **Application Layer (Django Ninja RBAC Guards)**: Rejects unauthorized API requests early with HTTP `401`/`403`.
> 2. **Database Layer (PostgreSQL 16 Row-Level Security — RLS)**: Guarantees that even if a view or ORM query forgets a `.filter(user=request.user)` clause, PostgreSQL itself refuses to leak another learner's FSRS cards, practice history, private profile preferences, or unapproved community recordings!

---

## 1. RBAC Role Hierarchy & Permission Matrix

| Resource / Action | `guest` (Unauth) | `learner` | `deaf_reviewer` | `curriculum_editor` | `admin` |
|---|---|---|---|---|---|
| Published `language_packs`, `units`, `lessons`, `signs`, `sign_media_assets`, `ml_model_bundles` | Read (Lesson 1 + Dict) | Read | Read | Read / Write | Full |
| Unpublished / Draft `signs`, `lessons` | Deny | Deny | Read (Review) | Read / Write | Full |
| Own `users` profile & preferences | Deny | Read / Update / Delete | Read / Update | Read / Update | Full |
| Other users' `users` profile / email | Deny | **Deny** | **Deny** | **Deny** | Read / Admin |
| `mv_weekly_leaderboard` (opted-in usernames + XP only) | Deny | Read | Read | Read | Read |
| Own `fsrs_cards`, `fsrs_review_logs`, `practice_attempts`, `user_lesson_progress` | Local IndexedDB only | Read / Write (Own only) | Read / Write (Own only) | Read / Write (Own only) | Read (Support) |
| Other users' FSRS / Practice / Progress | Deny | **Deny (RLS)** | **Deny (RLS)** | **Deny (RLS)** | Read (Audit logged) |
| Own `community_recordings` (create, view, delete via `record_code`) | Deny | Create / Read / Delete Own | Create / Read / Delete Own | Create / Read / Delete Own | Full |
| Pending `community_recordings` moderation queue | Deny | **Deny (RLS)** | Read Pending + Submit `community_reviews` | Read | Full |
| `security_audit_logs` | Deny | **Deny (RLS)** | **Deny (RLS)** | **Deny (RLS)** | Read Only (Append-only) |

---

## 2. Database Role Separation (Preventing Superuser RLS Bypass)

PostgreSQL superusers and table owners bypass RLS unless `FORCE ROW LEVEL SECURITY` is set and the web application connects using a **non-superuser application role**:

```sql
-- Dedicated least-privilege runtime role for Django API connections
CREATE ROLE opensign_app LOGIN PASSWORD '<rotated_env_secret>' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;

-- Migration role used exclusively by CI/CD manage.py migrate (never by web workers)
CREATE ROLE opensign_migrator LOGIN PASSWORD '<rotated_ci_secret>';

GRANT USAGE ON SCHEMA public TO opensign_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO opensign_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO opensign_app;

-- Audit log is strictly APPEND-ONLY for the web app (no UPDATE or DELETE ever!)
REVOKE UPDATE, DELETE ON security_audit_logs FROM opensign_app;
```

---

## 3. Django Request-Scoped RLS Context Middleware

Every authenticated (or guest) database transaction sets transaction-local PostgreSQL session variables using `SET LOCAL` (automatically cleared at transaction end—safe with Neon PgBouncer transaction pooling!):

```python
# backend/apps/core/middleware.py
from django.db import connection

class PostgresRLSContextMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user_id = str(request.user.id) if request.user.is_authenticated else ""
        role = request.user.role if request.user.is_authenticated else "guest"
        with connection.cursor() as cur:
            # SET LOCAL scopes strictly to current transaction; safe with PgBouncer!
            cur.execute("SELECT set_config('app.current_user_id', %s, true);", [user_id])
            cur.execute("SELECT set_config('app.current_user_role', %s, true);", [role])
        return self.get_response(request)
```

*(Note: For views outside `ATOMIC_REQUESTS = True`, Django Ninja auth dependencies wrap DB access inside `transaction.atomic()` and call `set_rls_context(user)` before executing any query.)*

Helper SQL functions for clean, readable policies:
```sql
CREATE OR REPLACE FUNCTION app_user_id() RETURNS UUID AS $$
    SELECT NULLIF(current_setting('app.current_user_id', true), '')::UUID;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_user_role() RETURNS TEXT AS $$
    SELECT COALESCE(NULLIF(current_setting('app.current_user_role', true), ''), 'guest');
$$ LANGUAGE SQL STABLE;
```

---

## 4. Authoritative PostgreSQL RLS Policies (All Sensitive & Domain Tables)

### 4.1 `users` & `oauth_identities`
```sql
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;

-- Users can read/update only their own row; admins can read all
CREATE POLICY users_self_select ON users FOR SELECT
    USING (id = app_user_id() OR app_user_role() = 'admin');

CREATE POLICY users_self_update ON users FOR UPDATE
    USING (id = app_user_id() OR app_user_role() = 'admin')
    WITH CHECK (
        -- Prevent privilege escalation: non-admins cannot alter their own role!
        (app_user_role() = 'admin') OR (id = app_user_id() AND role = (SELECT role FROM users WHERE id = app_user_id()))
    );

-- Registration & Auth lookup handled via SECURITY DEFINER helper or controlled auth service transaction

ALTER TABLE oauth_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE oauth_identities FORCE ROW LEVEL SECURITY;

CREATE POLICY oauth_self_all ON oauth_identities FOR ALL
    USING (user_id = app_user_id() OR app_user_role() = 'admin')
    WITH CHECK (user_id = app_user_id() OR app_user_role() = 'admin');
```

### 4.2 Learner-Owned Tables (`fsrs_cards`, `fsrs_review_logs`, `practice_attempts`, `user_lesson_progress`)
```sql
-- Applied identically across all four learner-owned tables
ALTER TABLE fsrs_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE fsrs_cards FORCE ROW LEVEL SECURITY;
CREATE POLICY fsrs_cards_owner_isolation ON fsrs_cards FOR ALL
    USING (user_id = app_user_id() OR app_user_role() = 'admin')
    WITH CHECK (user_id = app_user_id());

ALTER TABLE fsrs_review_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE fsrs_review_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY fsrs_revlogs_owner_select ON fsrs_review_logs FOR SELECT
    USING (user_id = app_user_id() OR app_user_role() = 'admin');
CREATE POLICY fsrs_revlogs_owner_insert ON fsrs_review_logs FOR INSERT
    WITH CHECK (user_id = app_user_id());
-- Immutable: no UPDATE/DELETE policy for learners (cascade delete via user erasure uses admin context)

ALTER TABLE practice_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE practice_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY attempts_owner_isolation ON practice_attempts FOR ALL
    USING (user_id = app_user_id() OR app_user_role() = 'admin')
    WITH CHECK (user_id = app_user_id());

ALTER TABLE user_lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_lesson_progress FORCE ROW LEVEL SECURITY;
CREATE POLICY lesson_progress_owner_isolation ON user_lesson_progress FOR ALL
    USING (user_id = app_user_id() OR app_user_role() = 'admin')
    WITH CHECK (user_id = app_user_id());
```

### 4.3 Public Curriculum Tables (`language_packs`, `units`, `lessons`, `signs`, `sign_media_assets`, `ml_model_bundles`)
```sql
ALTER TABLE signs ENABLE ROW LEVEL SECURITY;
ALTER TABLE signs FORCE ROW LEVEL SECURITY;

-- Public/learners see only published signs; reviewers/editors/admins see drafts too
CREATE POLICY signs_read_published ON signs FOR SELECT
    USING (
        is_published = TRUE
        OR app_user_role() IN ('deaf_reviewer', 'curriculum_editor', 'admin')
    );

CREATE POLICY signs_write_editors ON signs FOR ALL
    USING (app_user_role() IN ('curriculum_editor', 'admin'))
    WITH CHECK (app_user_role() IN ('curriculum_editor', 'admin'));
```
*(Identical publish-visibility + editor-write policies apply to `units`, `lessons`, `sign_media_assets`, and `ml_model_bundles`.)*

### 4.4 Community Recordings & Deaf Peer Review (`community_recordings`, `community_reviews`)
```sql
ALTER TABLE community_recordings ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_recordings FORCE ROW LEVEL SECURITY;

-- Contributors see their own non-revoked recordings; Deaf reviewers see pending/approved; public sees only approved
CREATE POLICY recordings_select ON community_recordings FOR SELECT
    USING (
        (contributor_id = app_user_id() AND review_status <> 'revoked_deleted')
        OR (review_status = 'approved')
        OR (app_user_role() IN ('deaf_reviewer', 'admin') AND review_status <> 'revoked_deleted')
    );

CREATE POLICY recordings_insert_owner ON community_recordings FOR INSERT
    WITH CHECK (
        contributor_id = app_user_id()
        AND consent_version IS NOT NULL
        AND consent_granted_at IS NOT NULL
    );

-- Owner can revoke/delete own recording; reviewers/admins can update review_status
CREATE POLICY recordings_update ON community_recordings FOR UPDATE
    USING (
        contributor_id = app_user_id()
        OR app_user_role() IN ('deaf_reviewer', 'admin')
    );

ALTER TABLE community_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_reviews FORCE ROW LEVEL SECURITY;

CREATE POLICY reviews_deaf_reviewer_only ON community_reviews FOR ALL
    USING (app_user_role() IN ('deaf_reviewer', 'admin'))
    WITH CHECK (app_user_role() IN ('deaf_reviewer', 'admin') AND reviewer_id = app_user_id());
```

### 4.5 Immutable Security Audit Logs (`security_audit_logs`)
```sql
ALTER TABLE security_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_audit_logs FORCE ROW LEVEL SECURITY;

-- Any authenticated service context can INSERT audit rows; ONLY admin can SELECT
CREATE POLICY audit_insert_any ON security_audit_logs FOR INSERT WITH CHECK (TRUE);
CREATE POLICY audit_select_admin ON security_audit_logs FOR SELECT
    USING (app_user_role() = 'admin');
```

---

## 5. Mandatory Automated RLS Verification Tests (CI Gate)

Every CI run executes `backend/apps/core/tests/test_rls_isolation.py` connecting strictly as `opensign_app` (never superuser):
1. **Cross-Learner Isolation**: Set `app.current_user_id = learner_a.id`; assert raw SQL `SELECT COUNT(*) FROM fsrs_cards WHERE user_id = learner_b.id` returns `0` and `UPDATE fsrs_cards SET reps = 999 WHERE user_id = learner_b.id` affects `0` rows.
2. **Privilege Escalation Block**: As `learner_a`, assert `UPDATE users SET role = 'admin' WHERE id = learner_a.id` raises `InsufficientPrivilege` / RLS `WITH CHECK` failure.
3. **Draft Curriculum Protection**: As `guest` or `learner`, assert unpublished `signs` (`is_published = FALSE`) return `0` rows.
4. **Community Recording Privacy**: As `learner_b`, assert `learner_a`'s `pending_review` recording is invisible, while `deaf_reviewer` can inspect it and submit a review.
5. **Audit Log Immutability**: Assert `DELETE FROM security_audit_logs` and `UPDATE security_audit_logs` fail with PostgreSQL permission denied under `opensign_app`.
