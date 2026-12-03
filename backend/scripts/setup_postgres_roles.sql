-- Run once as Neon/PostgreSQL owner to create least-privilege runtime role (NOBYPASSRLS).
-- Replace REPLACE_WITH_STRONG_PASSWORD before executing!

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'opensign_app') THEN
        CREATE ROLE opensign_app LOGIN PASSWORD 'REPLACE_WITH_STRONG_PASSWORD'
            NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO opensign_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO opensign_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO opensign_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO opensign_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO opensign_app;

-- Enforce append-only security audit trail at the database privilege level
REVOKE UPDATE, DELETE ON TABLE security_audit_logs FROM opensign_app;
