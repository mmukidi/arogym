# Release policy
1. Use dedicated phase branch from approved base, synthetic data and separate staging. Keep current site/ deployment working. Each task links backlog ID and test IDs.
2. Before ANY feature push: run local unit tests, lint/typecheck/build where applicable, relevant integration/E2E/security/visual tests on changed scope and regression. Phase 0 command: node --test platform/tests/*.test.mjs (Node 22). Record real results; never invent. If external dependencies prevent a test, leave feature unapproved and disclose blocker; do not push untested implementation as ready. Planning/test-only PRs may be draft.
3. Open draft PR with scope, test evidence, risks, screenshots for UI, migration/rollback plan and unresolved tests. CI reruns tests against PR and merge base. Require owner review and required checks in branch protection; do not self-approve or bypass failures.
4. Phase gate: all applicable TEST-MATRIX cases pass, security review for auth/data/payments, accessibility and content review, no unresolved critical/high defects, explicit owner signoff. CI alone does not replace manual acceptance.
5. Staging smoke + end-to-end tests before production; feature flags and migration backups; approve release separately. Observe error/latency/upload/booking/payment metrics; rollback to last known good release or disable new feature if regression; never roll back destructive migrations without restore plan.
6. Update evidence and backlog, tag approved release, then start next phase. No next-phase production work until dependencies approved.

## Phase 0 evidence — 2026-12-14
Local Node v22.16.0: 22/22 tests passed, 0 failures; reference implementation and tests verified using Git blob hashes (source b842189e419011e9159327da58e3a7ddfdbb3199; tests d0ea481220c37d9766ded2e77ac34ad8c4cab45c). This is domain-unit evidence only. No live login, RLS, API, media, billing, frontend, real data or production deployment implemented. CI execution, branch protection, threat model review and owner signoff pending. Git clone unavailable in local execution environment; files added via GitHub connector. Gate P0 remains open.

