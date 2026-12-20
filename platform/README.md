# Phase 0 coaching policy reference
Run from repository root: `node --test platform/tests/*.test.mjs` (Node 22, no dependencies).
The policy is a small tested domain reference, not production authentication or authorization. Server must load actor/relationship/resource from trusted storage; database row-level security, transaction locking, real identity verification, permissions for relationship state transitions, client history outside active relationships and persisted audit/version records must be implemented and integration-tested in subsequent phases. No public deployment or real data. See [v2 control center](../docs/v2/README.md).



## Integrated synthetic marketplace practice
Run the entire Node suite (includes HTTP integration):
```sh
node --test platform/tests/*.test.mjs
```
Local-only interactive sample (Node 22+ with node:sqlite):
```sh
AROGYM_SYNTHETIC_DEMO=1 node platform/src/marketplace-demo-server.mjs
```
Open http://127.0.0.1:8787/ on the SAME machine. The default screen is a synthetic local sign-in (signup, email-verification token, login, reset, logout, and lockout). No email is sent; tokens are shown in the page. SQLite and the payment simulator are development references behind `verifySession` and are not production authentication, PostgreSQL, or Stripe. The server-provisioned local operator is `operator@local.test` / `local-operator-pass`.

Dev persona switching stays available only when explicitly enabled:
```sh
AROGYM_SYNTHETIC_DEMO=1 AROGYM_DEMO_PERSONAS=1 node platform/src/marketplace-demo-server.mjs
```
Then open http://127.0.0.1:8787/?dev=1 . Submit a trainer application, approve, decline, suspend or reinstate as operator, optionally activate founding rate once, publish a package, set weekly hours, book a 30-minute consult, request coaching, create checkout, and confirm a test payment. Reissue an expired quote, record a test dispute, and use Customer B / Trainer B to check isolation. The server binds loopback only, requires explicit CLI opt-in, and uses an in-memory DB by default. Optional `AROGYM_DEMO_DB` points to a disposable SQLite file. Never expose this HTTP server or use real data.

Read-only placeholder report for `site/` (does not modify it):
```sh
node platform/scripts/check-site-placeholders.mjs
```

Browser checks are in platform/tests/marketplace_demo_browser_test.py. See [integration evidence and remaining gates](../docs/v2/COMMERCE-INTEGRATION.md).
