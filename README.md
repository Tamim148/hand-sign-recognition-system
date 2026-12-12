# OpenSign — Open Sign Language Learning Platform (BdSL + ASL)

> **100% Free, Privacy-Preserving Sign Language Academy (PWA + Python Django 5.2 LTS API)**
> Evolved from the college Gesture Recognition System (**GRS v1.0**) into an open, browser-native AI platform teaching **Bangla Sign Language (BdSL)** and **American Sign Language (ASL)** with zero paywalls, zero server-side video uploads, and **\$0/month** free-tier cloud economics.

---

## Core Architectural Pillars

1. **100% On-Device Browser AI (Zero Video Uploads)**: Live webcam tracking (`@mediapipe/tasks-vision`) and sign classification (`@litertjs/core` / `onnxruntime-web`) execute inside a dedicated browser Web Worker—0 bytes of practice video ever leave the learner's device.
2. **Dual-Track Flagship Academy (BdSL + ASL)**: Standardized **36 two-handed (CDD)** & **38 one-handed (NCSE)** BdSL alphabets alongside ASL A–Z (including J/Z), themed vocabulary, 5-parameter facial grammar (NMM) coaching, Left-Handed Mirror Mode, and FSRS spaced repetition.
3. **Stateless Python Django 5.2 LTS + Django Ninja API**: Argon2id password hashing, `django-allauth` (Email + Google OAuth PKCE), PostgreSQL 16 `FORCE ROW LEVEL SECURITY`, strict Pydantic v2 validation, and swappable free-tier adapters (Neon Postgres, Cloudflare R2 / HF Hub, Brevo / Resend).

---

## Quickstart — Backend (Phase 0 Ready)

```powershell
# From repository root (Windows PowerShell)
cd backend
cp .env.example .env

# Run migrations & idempotent seed (uses local SQLite fallback if DATABASE_URL is empty)
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_opensign --env=dev

# Start local API & open interactive OpenAPI 3.1 docs at http://127.0.0.1:8000/api/v1/docs
.\.venv\Scripts\python.exe manage.py runserver

# Run test suite & security linters
.\.venv\Scripts\pytest.exe
.\.venv\Scripts\ruff.exe check .
```

### Capture and recognise signs (local)

`seed_opensign` also loads 1,874 ASL letter samples (A–Y without J; see [the dataset notes](./backend/apps/curriculum/data/README.md)).
After the backend quickstart above, double-click `start-local.cmd` to run both servers, log in at http://localhost:5173/auth/login as
`admin@example.com` (dev password in `seed_opensign.py`), and open **Capture signs**. It shows the letter it recognises live and
records new samples. Add new labels and delete wrong captures at http://127.0.0.1:8000/admin/.

---

## Documentation Suite (`docs/`)

- **Product & UX**: [PRD](./docs/product_requirements_document_prd.md) · [App Flow](./docs/application_flow_app_flow.md) · [UI/UX Design Spec](./docs/ui_ux_design_specification_opensign.md)
- **Architecture & Roadmap**: [TRD](./docs/technical_requirements_document_trd.md) · [Backend DB Schema](./docs/backend_database_schema.md) · [24-Week Implementation Plan](./docs/implementation_plan.md)
- **Database (`docs/database/`)**: [Data Model](./docs/database/database_data_model.md) · [SQL & ORM Schema](./docs/database/database_schema_prisma_sql.md) · [Migrations Playbook](./docs/database/database_migrations_strategy_playbook.md) · [Seed Fixtures](./docs/database/database_seed_data_fixtures.md) · [RLS & RBAC Policies](./docs/database/row_level_security_rls_policies_rbac.md)
- **Security (`docs/security/`)**: [App Security Standards](./docs/security/application_security_architecture_standards.md) · [Auth & AuthZ Spec](./docs/security/authentication_authorization_specification.md) · [Data Security & Biometric Privacy](./docs/security/data_security_privacy_specification.md) · [\$0 Pre-Ship Checklist](./docs/security/pre_ship_security_checklist_0_free_tooling.md) · [STRIDE Threat Model](./docs/security/stride_threat_model.md)
- **Session notes**: [one file per working day](./docs/claude_sessions/)
- **Archive & Research**: [GRS v1.0 Technical Audit](./GRS_REPORT.md) · [Open Sign Language Platform Roadmap](./Open%20Sign%20Language%20Platform%20Roadmap.md)
