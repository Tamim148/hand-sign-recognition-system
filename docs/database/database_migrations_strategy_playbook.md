# Database Migrations Strategy Playbook (`database_migrations_strategy_playbook.md`) — OpenSign

> **Purpose**: Safe, zero-downtime, \$0-cost schema migration playbook covering the initial **GRS v1.0 (SQLite / Django 4.2) → OpenSign v2.0 (Neon PostgreSQL 16 / Django 5.2 LTS)** transition and all ongoing schema changes across Phases 0–3.
> **Related Docs**: [SQL & ORM Schema](./database_schema_prisma_sql.md) · [RLS & RBAC Policies](./row_level_security_rls_policies_rbac.md) · [Seed Fixtures](./database_seed_data_fixtures.md)

---

## 1. Core Migration Principles

1. **Django Migrations Are the Single Authority**: Every structural DDL change, custom PostgreSQL enum, `pg_trgm` index, and RLS `RunSQL` policy MUST live inside version-controlled Django migration files (`backend/apps/<app>/migrations/`). Zero ad-hoc SQL edits in production consoles.
2. **Neon Copy-on-Write Branching (\$0 Safety Net)**: Neon's free tier includes instant copy-on-write database branches. Every Pull Request containing a migration runs `manage.py migrate` automatically against a throwaway Neon branch cloned from production schema before merging!
3. **Expand-and-Contract (Zero-Downtime) Discipline**: Never break an active PWA client or rolling container deploy:
   - **Expand**: Add new nullable column / new table / dual-write code.
   - **Backfill**: Populate existing rows in bounded batches (`1,000` rows per transaction) without long table locks.
   - **Switch**: Deploy application code reading/writing the new column.
   - **Contract**: Drop old column/index in a subsequent release once zero traffic references it.
4. **Always Reversible**: Every `migrations.RunSQL(sql=..., reverse_sql=...)` (including RLS policies and materialized views) MUST define an explicit `reverse_sql` tested in CI (`migrate app prev` → `migrate app current`).

---

## 2. Phase 0 Transition: GRS v1.0 (SQLite / Django 4.2) → OpenSign v2.0 (Neon Postgres / Django 5.2 LTS)

### Step-by-Step Upgrade & Clean-Cutover Plan
Because GRS v1.0 was a local college prototype (`db.sqlite3` with test accounts and broken custom `projects.User` schema) rather than a live public database with real learner data, **Phase 0 executes a clean greenfield PostgreSQL initialization** rather than carrying forward 13 legacy SQLite merge migrations:

1. **Archive GRS v1.0 Reference**: Tag legacy repo snapshot as `v1.0-college-archive` (after scrubbing secrets with `git-filter-repo`!). Never carry over `db.sqlite3` or `projects/migrations/0001..0012`.
2. **Django 5.2 LTS Clean Init**:
   - Initialize fresh apps: `accounts`, `curriculum`, `learning`, `community`, `audit`.
   - Set `AUTH_USER_MODEL = "accounts.User"` **before** generating the first `0001_initial` migration (changing `AUTH_USER_MODEL` mid-project causes notoriously painful foreign-key breaks in Django).
   - Enable `USE_TZ = True` explicitly and use `psycopg[binary]>=3.2`.
3. **Extension & RLS Migration Ordering**:
   - `accounts/migrations/0001_extensions.py`: Creates `pgcrypto` and `pg_trgm` extensions (idempotent `CREATE EXTENSION IF NOT EXISTS`).
   - `accounts/0002_initial.py` → `curriculum/0001_initial.py` → `learning/0001_initial.py` → `community/0001_initial.py` → `audit/0001_initial.py`.
   - Dedicated `audit/0002_enable_rls_policies.py`: Applies all PostgreSQL `ENABLE ROW LEVEL SECURITY` and `CREATE POLICY` statements atomically after all tables exist.
4. **Legacy Dataset Salvage Policy**:
   - Do **not** migrate `projects_test` rows (they contain mismatched `Wish`/`Hungry` and truncated `"bit"` strings).
   - Any non-sensitive legacy GRS v1.0 demo videos worth keeping are transcoded via FFmpeg (`720p ~800 kbps`) and seeded cleanly as temporary Phase 0 placeholders until replaced by Deaf-validated clips in Phase 1–2.

---

## 3. PostgreSQL Lock-Safety & Index Rules

Even on a free-tier Neon database, careless DDL causes connection stalls:

| Operation | Safe Pattern (Required) | Unsafe Pattern (Blocked in PR Review) |
|---|---|---|
| **Adding an index on large table** | `atomic = False` migration with `CREATE INDEX CONCURRENTLY IF NOT EXISTS ...` | Standard `CREATE INDEX` locking writes |
| **Adding NOT NULL column** | PostgreSQL 16 allows `ADD COLUMN ... NOT NULL DEFAULT <const>` instantly (metadata-only); if non-constant, add nullable → backfill → `ADD CONSTRAINT ... NOT VALID` → `VALIDATE CONSTRAINT` | Full-table rewrite lock with volatile default |
| **Renaming a column** | Expand-and-contract (add new col → dual write → switch → drop) | Direct `ALTER TABLE RENAME COLUMN` breaking live app containers |
| **Refreshing Leaderboard View** | `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_weekly_leaderboard;` (requires unique index `idx_mv_leaderboard_user`) | Non-concurrent refresh blocking reads |
| **Statement Timeouts** | Set `SET LOCAL lock_timeout = '3s'; SET LOCAL statement_timeout = '30s';` at start of every custom SQL migration | Unbounded lock waits cascading connection exhaustion |

---

## 4. CI/CD Migration Pipeline (\$0 GitHub Actions + Neon Branching)

```mermaid
flowchart LR
    PR["Pull Request Opened"] --> Lint["Check Uncommitted Migrations (makemigrations --check --dry-run)"]
    Lint --> Branch["Create Ephemeral Neon Branch (neondatabase/create-branch-action)"]
    Branch --> Up["Run manage.py migrate"]
    Up --> Rev["Test Rollback & Re-apply (migrate previous -> migrate latest)"]
    Rev --> RLS["Run pytest RLS Isolation & Contract Suite"]
    RLS --> Cleanup["Delete Ephemeral Neon Branch"]
    Cleanup --> Merge["Merge to main -> Production Deploy runs migrate --noinput before Traffic Cutover"]
```

### Mandatory Pre-Merge Checks
1. `python manage.py makemigrations --check --dry-run` (prevents forgotten model migrations).
2. `python -W error::DeprecationWarning manage.py check --deploy` (ensures Django 5.2 cleanliness).
3. Rollback round-trip test on every newly added migration file.
4. Verification that any new user-owned table includes corresponding RLS policies in the same PR.

---

## 5. Emergency Rollback & Backup Runbook (\$0 Tooling)

- **Point-in-Time Recovery (Neon Free Tier)**: Neon retains **24 hours of instant point-in-time restore (PITR)** history on the free tier—allowing instant branch creation from 1 minute before a bad deploy!
- **Weekly Automated Encrypted Logical Backups (\$0)**: A scheduled GitHub Actions workflow runs `pg_dump --format=custom --no-owner` weekly (excluding `security_audit_logs` PII? Note: no raw IPs or biometric data exist in DB!) and uploads an age/GPG-encrypted dump to private GitHub Artifacts or a dedicated private Backblaze B2/R2 backup bucket (7-day + 4-week retention).
- **Failed Production Migration Procedure**:
  1. Do **not** panic-edit tables manually.
  2. Roll back the container deployment on Koyeb/Render to the previous immutable Docker image digest.
  3. If schema was Expand-only, the previous container continues operating safely without touching the DB.
  4. If a breaking DDL landed, restore a Neon PITR branch to `T - 2 minutes`, verify row counts, switch `DATABASE_URL` secret, and document a post-mortem.
