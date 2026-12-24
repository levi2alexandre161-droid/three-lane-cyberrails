# Cyber Rails — migration requirements

Target: Cyber Rails1 (almobnenbknzdioyhkpm).
Source Firebase project: cyber-rails.
Keep Firebase Authentication and Realtime Database. Do not deploy this branch before verification.

## Import staging
Private PostgreSQL schema cyberrails_import, table documents:
source_path (primary key), collection_path, document_id, payload (jsonb), source_update_time (text), imported_at.
Store original Firestore REST typed fields in payload, including integerValue strings, timestamps, references, bytes and nested values. Do not round numeric values or convert timestamps to JavaScript Date during extraction. Recursively enumerate actual collections and subcollections, including descendants of missing parent documents. Never infer completeness solely from security rules.

## Acceptance
- Preserve every Firebase UID and public friend code.
- Compare original and destination document counts, paths and canonical typed values.
- Preserve exact best_time_ms and all other record values; no rounding or resets.
- Preserve balances, inventory, badges, roles, suspensions, referrals, redemption receipts and social links.
- Do not overwrite a newer record with an older snapshot.
- Reconcile changes made during initial import before switching production.
- Keep source intact and retain a rollback path.
- No service account or database secrets in source control, browser code, logs or artifacts.
- No public access to staging; final tables need explicit authorization and tested transactional writes.
- Firebase token integration requires verified issuer and subject. Resolve authenticated role claims for existing and future users without assuming deployed Firebase Cloud Functions.
- Do not merge until build, security and migration reconciliation tests pass.

## Current state
Private staging table created and verified empty, with RLS enabled and no anon/authenticated read privileges. Export/import tooling and final application schema remain pending.
