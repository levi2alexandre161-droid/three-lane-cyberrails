# Hybrid backend release gates

- Keep Firebase Authentication and RTDB unchanged.
- Keep Firestore as the active application backend until cutover.
- Never expose private schemas or privileged credentials to browsers.
- Verify Firebase JWT signature, issuer, audience and expiration on every API request.
- Check suspension and server-side roles before database operations.
- Use transactions and idempotency receipts for run settlement and code redemption.
- Preserve all original Firestore paths and typed payloads in staging, including nested collections.
- Compare source and destination counts and canonical payload hashes; reconcile changes during a final write freeze.
- Do not enable the hybrid transport until every existing caller is migrated and tested.
- Test valid and invalid tokens, cross-account access, duplicate settlement, concurrent redemption, exact record preservation and X1.
- Do not merge if any data discrepancy or authorization failure remains.
