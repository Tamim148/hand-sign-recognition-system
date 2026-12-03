"""Reversible PostgreSQL 16 extensions, FORCE RLS policies, and leaderboard view migration.

Safely no-ops on SQLite (local dev fallback) and runs in full on Neon / CI PostgreSQL 16.
"""
from django.db import migrations

PG_FORWARD_SQL = """
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE INDEX IF NOT EXISTS idx_signs_gloss_en_trgm ON signs USING GIN (gloss_en gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_signs_gloss_bn_trgm ON signs USING GIN (gloss_bn gin_trgm_ops);

CREATE OR REPLACE FUNCTION app_user_id() RETURNS UUID AS $$
    SELECT NULLIF(current_setting('app.current_user_id', true), '')::UUID;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_user_role() RETURNS TEXT AS $$
    SELECT COALESCE(NULLIF(current_setting('app.current_user_role', true), ''), 'guest');
$$ LANGUAGE SQL STABLE;

-- 1. Users table RLS
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS users_self_select ON users;
CREATE POLICY users_self_select ON users FOR SELECT
    USING (id = app_user_id() OR app_user_role() = 'admin');
DROP POLICY IF EXISTS users_self_update ON users;
CREATE POLICY users_self_update ON users FOR UPDATE
    USING (id = app_user_id() OR app_user_role() = 'admin')
    WITH CHECK (
        app_user_role() = 'admin'
        OR (id = app_user_id() AND role = (SELECT role FROM users WHERE id = app_user_id()))
    );

-- 2. Learner-owned tables RLS
ALTER TABLE fsrs_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE fsrs_cards FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fsrs_cards_owner_isolation ON fsrs_cards;
CREATE POLICY fsrs_cards_owner_isolation ON fsrs_cards FOR ALL
    USING (user_id = app_user_id() OR app_user_role() = 'admin')
    WITH CHECK (user_id = app_user_id());

ALTER TABLE fsrs_review_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE fsrs_review_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fsrs_revlogs_owner_select ON fsrs_review_logs;
CREATE POLICY fsrs_revlogs_owner_select ON fsrs_review_logs FOR SELECT
    USING (user_id = app_user_id() OR app_user_role() = 'admin');
DROP POLICY IF EXISTS fsrs_revlogs_owner_insert ON fsrs_review_logs;
CREATE POLICY fsrs_revlogs_owner_insert ON fsrs_review_logs FOR INSERT
    WITH CHECK (user_id = app_user_id());

ALTER TABLE practice_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE practice_attempts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS attempts_owner_isolation ON practice_attempts;
CREATE POLICY attempts_owner_isolation ON practice_attempts FOR ALL
    USING (user_id = app_user_id() OR app_user_role() = 'admin')
    WITH CHECK (user_id = app_user_id());

ALTER TABLE user_lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_lesson_progress FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lesson_progress_owner_isolation ON user_lesson_progress;
CREATE POLICY lesson_progress_owner_isolation ON user_lesson_progress FOR ALL
    USING (user_id = app_user_id() OR app_user_role() = 'admin')
    WITH CHECK (user_id = app_user_id());

-- 3. Public curriculum published visibility RLS
ALTER TABLE signs ENABLE ROW LEVEL SECURITY;
ALTER TABLE signs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS signs_read_published ON signs;
CREATE POLICY signs_read_published ON signs FOR SELECT
    USING (
        is_published = TRUE
        OR app_user_role() IN ('deaf_reviewer', 'curriculum_editor', 'admin')
    );
DROP POLICY IF EXISTS signs_write_editors ON signs;
CREATE POLICY signs_write_editors ON signs FOR ALL
    USING (app_user_role() IN ('curriculum_editor', 'admin'))
    WITH CHECK (app_user_role() IN ('curriculum_editor', 'admin'));

-- 4. Immutable security audit logs RLS
ALTER TABLE security_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_audit_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audit_insert_any ON security_audit_logs;
CREATE POLICY audit_insert_any ON security_audit_logs FOR INSERT WITH CHECK (TRUE);
DROP POLICY IF EXISTS audit_select_admin ON security_audit_logs;
CREATE POLICY audit_select_admin ON security_audit_logs FOR SELECT
    USING (app_user_role() = 'admin');

-- 5. Privacy-safe opted-in leaderboard materialized view
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_weekly_leaderboard AS
SELECT
    u.id AS user_id,
    u.username,
    u.preferred_language_pack_id,
    u.total_xp,
    u.current_streak_days,
    COALESCE(
        SUM(ulp.xp_earned) FILTER (WHERE ulp.updated_at >= NOW() - INTERVAL '7 days'),
        0
    ) AS weekly_xp,
    RANK() OVER (ORDER BY u.total_xp DESC, u.current_streak_days DESC) AS all_time_rank
FROM users u
LEFT JOIN user_lesson_progress ulp ON ulp.user_id = u.id
WHERE u.leaderboard_opt_in = TRUE
  AND u.is_active = TRUE
  AND u.deleted_at IS NULL
GROUP BY u.id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_leaderboard_user ON mv_weekly_leaderboard(user_id);
"""

PG_REVERSE_SQL = """
DROP MATERIALIZED VIEW IF EXISTS mv_weekly_leaderboard;
DROP POLICY IF EXISTS audit_select_admin ON security_audit_logs;
DROP POLICY IF EXISTS audit_insert_any ON security_audit_logs;
ALTER TABLE security_audit_logs DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS signs_write_editors ON signs;
DROP POLICY IF EXISTS signs_read_published ON signs;
ALTER TABLE signs DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lesson_progress_owner_isolation ON user_lesson_progress;
ALTER TABLE user_lesson_progress DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS attempts_owner_isolation ON practice_attempts;
ALTER TABLE practice_attempts DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fsrs_revlogs_owner_insert ON fsrs_review_logs;
DROP POLICY IF EXISTS fsrs_revlogs_owner_select ON fsrs_review_logs;
ALTER TABLE fsrs_review_logs DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fsrs_cards_owner_isolation ON fsrs_cards;
ALTER TABLE fsrs_cards DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS users_self_update ON users;
DROP POLICY IF EXISTS users_self_select ON users;
ALTER TABLE users DISABLE ROW LEVEL SECURITY;
DROP FUNCTION IF EXISTS app_user_role();
DROP FUNCTION IF EXISTS app_user_id();
DROP INDEX IF EXISTS idx_signs_gloss_bn_trgm;
DROP INDEX IF EXISTS idx_signs_gloss_en_trgm;
"""


def apply_postgres_rls(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute(PG_FORWARD_SQL)


def revert_postgres_rls(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute(PG_REVERSE_SQL)


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0002_initial"),
        ("curriculum", "0001_initial"),
        ("learning", "0001_initial"),
        ("audit", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(apply_postgres_rls, revert_postgres_rls),
    ]
