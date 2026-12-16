# Phase acceptance test matrix
All future cases are REQUIRED / NOT RUN until implemented; never equate this matrix with passing results. Automate repeatable cases using unit, integration, Playwright and axe where appropriate; manual content/legal/visual checks must attach evidence. Use synthetic accounts and test-mode services only.

| ID | Scenario and expected result |
|---|---|
| P0-AUTH | Every action permits only allowed verified relationship participant; role spoof, guest, unknown action and unscoped supplement denied |
| P0-ISO | Unrelated resource, trainer or inactive relationship denied; no default admin bypass |
| P0-LIFE | Allowed lifecycle transitions succeed, illegal activation/reactivation fails |
| P0-PLAN | Versions immutable, stale/concurrent input rejected, malformed and unscoped nutrition rejected |
| P0-OPS | CI runs on PR, main gate configured and tested by deliberate failing check in nonproduction; secrets scan clean; staging separated; stakeholder/architecture/threat-model approval |
| P1-01 | Both homepage audience CTAs reach correct routes; all legacy enrollment/booking paths unchanged |
| P1-02 | At 320/375/768/1440px no horizontal overflow, readable typography, functional nav; Chrome/Firefox/Safari plus iOS/Android device checks |
| P1-03 | Keyboard focus, accessible labels, contrast, screen reader, reduced motion; axe no serious/critical issues and manual WCAG review |
| P1-04 | WebGL disabled/slow connection: fallback hero, no blocked navigation; no console/network errors; mobile Lighthouse >=95 target, LCP <=2.5s, CLS <=0.1; field INP monitored |
| P1-05 | Crawl public URLs, canonical/meta/robots/sitemap/404, verified profile and no invented reviews; private routes not indexed; license and visual approvals |
| P2-01 | Register both roles; email verification, login/logout/reset, expiry and MFA work; duplicate/invalid registration denied |
| P2-02 | Client attempts trainer/admin role escalation; pending/suspended coach cannot list or edit approved-only profile; reject direct API bypass |
| P2-03 | Search by supported language/timezone/scope; availability shown accurately around DST; request/accept/decline lifecycle and duplicate request protection |
| P2-04 | Seed client A/B and trainer A/B; every API/RLS endpoint denies cross-relationship reads/writes, guessed IDs and anonymous access; no real PII in logs |
| P2-05 | Consent version persisted, invalid/expired invitation rejected; auth recovery/session invalidation; rate-limit/CSRF tests; migrations apply to clean DB and rollback plan tested |
| P3-01 | Trainer assigns exercise sets/reps/rest; client sees published version after reload, logs results; client cannot publish; unrelated trainer denied |
| P3-02 | Concurrent updates: one wins, conflict shown; old versions read-only; client notes retained |
| P3-03 | Two browser sessions exchange contextual messages and receive unread updates; reconnect, duplicate delivery, pagination and empty state correct; injection escaped |
| P3-04 | Suspend/end immediately denies old coach API and realtime access; client retains own history; new coach sees only explicit shared scope |
| P3-05 | Check-in and progress reports reflect actual logged records; accessible charts and no body-shaming defaults; notification payloads contain no private details |
| P4-01 | iOS/Android meal capture/upload and retry works; private image accessible only authorized owner/coach; reload persists |
| P4-02 | Reject oversized/invalid MIME/spoofed/malicious uploads, strip EXIF, verify expired links and storage authorization; suspend revokes new link issuance; bound prior-link expiry documented |
| P4-03 | Coach review queue updates, comment and reply saved on correct meal, no unassigned coach access; notifications no image or medical info |
| P4-04 | Qualified trainer publishes nutrition suggestion; out-of-scope actor/clinical prescription workflow denied or referred; evidence/allergens and consent reviewed |
| P4-05 | Client exports and deletes data/media according to retention; coach access revoked; backup restore, lifecycle and audit evidence |
| P5-01 | Sandbox successful/failed/canceled checkout, renewal, cancellation/refund; no duplicate ledger entries; currency/tax display correct |
| P5-02 | Invalid webhook signature rejected; replay/out-of-order events idempotent; reconcile payout and refund amounts; payment data never stored locally |
| P5-03 | Trainer KYC/supported country gate, verified enrollment review eligibility, report/block/moderation; privileged support access audited |
| P5-04 | Staging end-to-end signup → match → payment → plan → meal photo → feedback → cancellation; no P0/P1 defects; pilot support, legal and accessibility acceptance |
| P5-05 | Backup restore and rollback drill, outage fallback and monitored alerts; feature flags disable payment/payout if necessary; real rollout explicitly approved |
| P6-01 | Rotate/zoom/select muscles on mouse/touch; keyboard/text alternative; reduced motion and no-WebGL fallback; verified anatomical labels |
| P6-02 | Review and license 30 exercise animations, instructions and alternatives; animation speed/pause, camera limits and loading failures; no unreviewed claims |
| P6-03 | Trainer adds an exercise from 3D library to correct client's plan; permission/version regression and model asset caching measured |
| P6-04 | Nutrition calculator serving conversion and recipe source/rounding tests; discoverable pages, performance and low-end device/GPU benchmarks |
| P7-01 | AI guesses meal ingredients with uncertainty; user corrects portions; no automatic exact macros or plan publication |
| P7-02 | Safety evaluations on allergies, medication, eating disorders, injury and medical requests; refer appropriately; hallucination and source checks; coach approval required |
| P7-03 | Opt-in/revoke AI data processing; no leakage across tenants, prompt injection tests, redacted logs, vendor retention review, cost/rate limits |
| P7-04 | Translation correctness and timezone/currency/locale tests, region-specific legal gates, feature flags and opt-out; monitored cohort, no degradation of core workflows |

## Evidence per phase
Record test ID, commit SHA, environment/browser, date, expected/observed result, pass/fail/blocked, evidence artifact, defect link, reviewer and release owner. Fail any required case → block release; fix and rerun failing plus dependent regression tests. Manual and external integration gates cannot be replaced by a unit-test count.

