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
Open http://127.0.0.1:8787/ in a browser on the SAME machine. Submit a sample trainer, approve as operator, optionally activate founding rate, publish package as trainer, request/accept as customer/trainer, create checkout, and confirm test payment as operator. Both workspaces and earnings reflect the same records. Advance test clock, create renewal, confirm, cancel, refund or record a test payout. Use Customer B / Trainer B to check isolation. The server binds loopback only, requires explicit CLI opt-in, uses an in-memory DB by default, and accepts no real identities or cards. Optional AROGYM_DEMO_DB points to a disposable SQLite file; the simulation clock and sessions reset on restart. Never expose this HTTP server externally or use real data.

Browser checks are in platform/tests/marketplace_demo_browser_test.py. See [integration evidence and remaining gates](../docs/v2/COMMERCE-INTEGRATION.md).
