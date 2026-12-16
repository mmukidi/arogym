# Marketplace domain reference — design and evidence
2026-12-15. Related issues #25, #27, #28, #29. Research traceability: PR #35, docs/MARKETPLACE-RESEARCH-BASELINE.md (separate branch). Full original Deep Research report was not found in available files; this implementation uses the committed traceability summary and existing phase architecture. All Phase 0 and Phase 1 approval gates remain open. This is an isolated synthetic-data engineering reference, not a production release or acceptance of any phase.

## Implemented
- Dependency-free Node 22 SQLite reference with durable file-backed tables, transaction boundaries, parameterized queries, foreign keys, uniqueness and version conflict checks. SQLite is a local development decision, not a replacement for the proposed managed PostgreSQL production architecture.
- A required trusted-session adapter maps verified subjects to server-side account IDs. Only operator identities configured by server can approve trainer profiles or activate pilot relationships; no caller-supplied roles. No actual authentication, password, MFA, reset or session revocation provider has been connected.
- Trainer submission, approval, decline, suspension and expiry; unique slugs; only currently approved trainers in the directory; filter language, goal, training format and timezone. Evidence identifiers are excluded from public DTOs. Availability, pricing, media, credential review process and storefront UI remain pending.
- Versioned consent, request/accept/activate, suspend/resume/end; duplicate active requests rejected. Active relationship participant and current trainer eligibility checks for private operations; suspended/ended client read-only history and trainer access denial; unrelated operators also cannot read workspace. No production enrollment/payment gating yet.
- Persisted versioned workout/nutrition/supplement education plans; scoped trainer publishing, client workout and check-in logging, text meal logging, contextual meal feedback and participant messages. Plan/meal references checked against same relationship. No private photo uploads, clinical guidance, realtime transport, client history export/deletion, or UI connection yet.
- Minimal state-change audit metadata; no content payload in audit. Synthetic scopes do not establish real qualification.

## Test evidence
Node v22.16.0 local `node --test platform/tests/marketplace-store.test.mjs`: 20 passed, 0 failed, including credential expiry, role forgery, cross-relationship access and reference denial, suspended/ended revocation, stale plan writes, file persistence after reopening, SQL injection as data, and consent. Node emitted its SQLite experimental warning. Exact tested Git blob IDs: source 590f57cc06dc26a612ec8a3024c85e46f03d3303 and tests 41caccba74f1bf41b26500d8aad19e29c5e52f15. Existing Phase 0 tests were not rerun locally in this session; inherited PR CI runs both suites.

## Next gates
1. Approve provider, adult-pilot policies, privacy/retention, operator provisioning and business-owned credentials; no real data.
2. Implement managed identity adapter and PostgreSQL migrations/RLS with transaction and concurrent revocation tests; add authenticated HTTP layer, CSRF/rate limits, session expiry/revocation and endpoint authorization, standardized errors and redacted logs.
3. Build premium, accessible member/trainer onboarding and dashboards using the approved research-led public design; connect only to staging, two isolated synthetic customer/trainer accounts. No mock buttons presented as live.
4. Add private object storage, MIME validation, EXIF stripping, signed URLs, file lifecycle and notification privacy; review nutrition and supplement content with qualified professionals.
5. Add hosted sandbox checkout, KYC/payouts and idempotent webhook ledger only after regional approval; dispute and verified review flows. Full staging, security, accessibility, device, recovery and independent review gates remain required before promotion.

Rollback: discard this unmerged reference branch; no site/ or deployment workflow changes. No real data, provider credentials, payments, production migrations, or production endpoint.

