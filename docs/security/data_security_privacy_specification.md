# Data Security & Biometric Privacy Specification (`data_security_privacy_specification.md`) — OpenSign

> **Governance Alignment**: Aligned with the **European Union of the Deaf (EUD) 2025 AI Governance Principles**, Signly's **COAAST Framework** (*Consent, Ownership, Accountability, Agency, Safety, Transparent Data*), **GDPR** (Articles 6, 7, 9, 17, 25), and **Bangladesh Digital Security / Data Protection best practices**.
> **Core Promise**: **Live practice webcam video NEVER leaves the learner's device.**

---

## 1. Data Classification Matrix

| Tier | Classification | Examples in OpenSign | Storage Location | Retention & Deletion Rule |
|---|---|---|---|---|
| **Tier 0 — Strictly Ephemeral Local Biometrics** | Special-Category Visual Biometric Stream | Live webcam RGB frames, `ImageBitmap` buffers, 478-point `FaceLandmarker` mesh, live 21×2 hand landmarks during lessons/reviews | **Browser RAM / Web Worker ONLY** (`bitmap.close()` every frame — ~33ms lifetime) | **0 bytes transmitted or persisted.** Discarded immediately after frame inference. |
| **Tier 1 — Voluntarily Consented Community Biometrics (Phase 3)** | Opt-In Open Dataset Contribution | User-recorded 3-second sign clips (audio stripped) + normalized landmark JSON + optional bias-audit `demographic_meta` | Private Staging R2/B2 → Public Open Dataset CDN *only after Deaf peer approval* | Governed by revocable **`record_code`** (`OS-YYYY-XXXXXX`). One-click deletion erases storage objects + nullifies metadata within seconds. |
| **Tier 1b — Staff Hand Samples (local development)** | Labelled Landmark Points | 21×3 hand landmarks recorded on purpose at `/capture` by an editor or admin; never an image, and no author is stored | `hand_samples` table, via `POST /api/v1/hand-samples` (editor/admin only) | Deleted in Django admin. Add consent and per-person erasure before anyone outside the team records samples. |
| **Tier 2 — Confidential Account PII** | Personal Identifiable Information | `email`, `username`, `password` (Argon2id hash), `oauth_identities`, hashed IP (`ip_hash` in audit logs) | Neon PostgreSQL (TLS 1.3 in transit, AES-256 at rest, RLS protected) | Hard-deleted or anonymized immediately upon `DELETE /api/v1/me` (Right to Erasure). |
| **Tier 3 — Learner Telemetry & Educational State** | Pseudonymous Learning Data | `fsrs_cards`, `fsrs_review_logs`, `practice_attempts` (`confidence_score`, `parameter_scores`, `top_feedback_code`), `user_lesson_progress`, accessibility preferences | Neon PostgreSQL (RLS isolated) & Local Browser `IndexedDB` (for guests) | Raw `practice_attempts` rolled up & pruned after **180 days**; wiped on account deletion. |
| **Tier 4 — Public Open Educational Data** | Open Licensed Content | `language_packs`, published `units`, `lessons`, `signs`, Deaf-validated demo videos, `.tflite`/`.onnx` model bundles | PostgreSQL + Public Zero-Egress CDN | Permanent open-access (`CC BY 4.0` / `CC BY-SA 4.0` / `CC0`). |

---

## 2. Provable On-Device Biometric Privacy Architecture

Deaf communities have documented serious concerns over facial-likeness harvesting and unauthorized AI training on signing videos. OpenSign enforces **technical, verifiable guarantees**—not just a privacy policy paragraph:

1. **Zero-Upload Practice Design**:
   - `vision.worker.ts` accepts `ImageBitmap` frames, runs MediaPipe + LiteRT.js/ONNX locally, computes numeric scores (`{ handshape: 0.94, nmm: 0.89 }`), calls `bitmap.close()`, and posts **only scalar scores** back to React.
   - Even when the user clicks **"Save Attempt"**, `POST /api/v1/attempts` accepts a strict JSON schema containing **only** `sign_id`, `is_correct`, `confidence_score`, 5 scalar `parameter_scores`, `top_feedback_code`, and `latency_ms`—no binary blobs or landmark arrays are even accepted by the endpoint!
2. **CSP Exfiltration Lock**:
   - `connect-src` forbids outbound requests to any domain outside OpenSign's API and read-only model/media CDNs.
3. **Visible On-Device Privacy Shield**:
   - The Webcam Studio renders a live indicator showing **`0 B video uploaded`**, plus a clickable *"Inspect Privacy Proof"* drawer explaining how users can verify zero uploads directly in Chrome/Firefox DevTools Network tab.
4. **Automated CI Privacy Gate**:
   - A Playwright E2E test runs an active webcam session and **fails the build** if any outbound HTTP request during practice carries `image/*`, `video/*`, `multipart/form-data`, or a body >4 KB.
5. **Hardware Cleanup Guarantee**:
   - Leaving the studio route, hiding the tab for >60s, or clicking Exit immediately calls `stream.getTracks().forEach(t => t.stop())` so the laptop/phone hardware camera LED turns off instantaneously.

---

## 3. COAAST Informed Consent & Revocable `Record ID` Protocol (Phase 3)

For fluent Deaf and hearing signers who **explicitly choose** to donate regional dialect recordings in `/contribute`:

1. **Accessible Bilingual + Sign-Language Consent**:
   - Consent terms are presented in plain English, plain Bangla, **AND** prerecorded BdSL/ASL sign-language explanation videos (WCAG 1.2.6) before the recording camera opens.
   - Explicit un-checked consent checkboxes are required for:
     - *(a)* Understanding the selected open license (`CC BY 4.0`, `CC BY-SA 4.0`, or `CC0`).
     - *(b)* Confirming the contributor is **18+ years old** (minors' biometric recordings are strictly blocked in v2.0 to comply with COPPA / GDPR Art. 8 child-data protections!).
     - *(c)* Separate optional opt-in for anonymous demographic bias-audit tags (`fitzpatrick_skin_tone_group`, `age_bracket`).
2. **Metadata & Audio Stripping**:
   - Before entering the approved pool, an FFmpeg sanitization step strips audio tracks (`-an`), camera serial numbers, GPS EXIF tags, and container timestamps.
3. **Revocable `Record ID` One-Click Erasure**:
   - Every submission issues a unique `record_code` (e.g., `OS-2026-8F4K2A`).
   - Invoking `DELETE /api/v1/community/recordings/{record_code}`:
     1. Immediately deletes both `storage_object_key` (MP4) and `landmark_json_key` from R2/B2 storage.
     2. Issues a Cloudflare CDN cache purge for the object URL if previously approved.
     3. Updates PostgreSQL row to `review_status = 'revoked_deleted'`, sets `consent_revoked_at = NOW()`, and nulls `contributor_id`, `storage_object_key`, `landmark_json_key`, and `demographic_meta`.
     4. Writes an immutable `RECORD_ERASE` proof row to `security_audit_logs` (with zero PII).
     *(Transparent disclosure: explains honestly in consent UI that once an open dataset snapshot v1.0 is downloaded by external researchers under CC BY, OpenSign deletes all OpenSign-hosted copies immediately and publishes a revocation manifest for downstream researchers.)*

---

## 4. Encryption, Secrets, & Data Subject Rights

- **In Transit**: TLS 1.3 enforced end-to-end (Cloudflare Edge ↔ Browser, Cloudflare ↔ Koyeb/Render API, Django `sslmode=require` ↔ Neon PostgreSQL).
- **At Rest**: AES-256 disk encryption managed by Neon PostgreSQL and Cloudflare R2 / Backblaze B2. Weekly off-site `pg_dump` backups are client-side encrypted with `age` public-key encryption before upload.
- **No Raw IP Persistence**: Rate limiting and `security_audit_logs` store `HMAC-SHA256(client_ip, DAILY_OR_MONTHLY_SECRET_SALT)` instead of raw IP addresses—preventing passive IP tracking while preserving brute-force defense.
- **GDPR / User Rights Endpoints**:
  - **Right of Access & Portability (`GET /api/v1/me/export`)**: Streams a clean JSON bundle of the user's profile, preferences, lesson progress, FSRS cards/logs, practice attempt summaries, and contributed `record_code` list.
  - **Right to Erasure (`DELETE /api/v1/me`)**: Requires password confirmation (or fresh OAuth re-auth within 5 minutes); cascades deletion of `users`, `oauth_identities`, `fsrs_cards`, `fsrs_review_logs`, `practice_attempts`, `user_lesson_progress`, triggers `Record ID` deletion for any non-published recordings (and prompts choice on previously published CC clips), purges active sessions, and logs an anonymized `ACCOUNT_ERASED` audit event.
  - **Leaderboard Privacy-by-Default**: `leaderboard_opt_in` defaults to **`FALSE`** on new accounts; users consciously opt in before their username appears publicly.
  - **Experimental AI Sandbox Privacy Guard**: If optional free-tier external LLM APIs (e.g., Google AI Studio free tier) are ever enabled in `/sandbox`, prompts MUST contain **only abstract sign gloss tokens** (e.g., `["I", "WATER", "WANT"]`) with **zero user IDs, emails, names, or personal identifiers**.
