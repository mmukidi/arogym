# Marketplace research implementation baseline — 2026-12-15

Source: completed Deep Research report “AROGYM — Requirements Reconciliation, Competitive Research, and Implementation Blueprint”, delivered in the research panel on 2026-12-15. This is a traceability summary, not a reproduction of the complete report. Issues #25–32 and the existing release gates remain authoritative for dependencies. The report itself notes that the earlier research document was unavailable, and reconciles the accessible repo, architecture, production site and external evidence.

## Design decisions

- Calm, premium mobile-first editorial layout; discovery and trust before decorative 3D. Two explicit customer/trainer actions; five navigation destinations. No fake account links or mock live dashboards.
- Preserve existing booking and current program (see site/config.js), disclose founding coach verification pending, no invented ratings or claim of verified supply. This draft references the already published photo and AI food illustrations; media rights and credential evidence remain required before production.
- Commission-first is a business hypothesis, not implemented pricing. No sensitive data, credentials, private records or payment collection in static preview.
- Existing production homepage and PRs #24, #33, #34 unchanged. New site/marketplace/ is a draft review route only; no deployment. Phase 0 gates remain open; prototype work is not acceptance or approval of subsequent phases.

## Requirements and traceability

| ID | Requirement from report | Issue | Status |
|---|---|---|---|
| DR-01 | Two-sided PRD, claim inventory, market economics, staging and rollback | #25 | Open; no phase gate waived |
| DR-02 | Simplified marketplace navigation and dual journeys | #26 | Draft HTML; local responsive smoke passed |
| DR-03 | Goal, language, format, budget and schedule discovery, truthful empty states | #26/#27 | Static founding coach preview; filters tested; real approved directory and matching pending |
| DR-04 | Verified coach identity/credential/media, storefront and onboarding state machine | #27 | Not complete; provisional founding-coach details, email expression of interest only |
| DR-05 | Common identity, tenant isolation and private relationship lifecycle | #24/#27/#28 | Not complete; no backend added |
| DR-06 | Member and trainer workspaces, persistent plans/check-ins/chat and scheduling | #28 | Not implemented |
| DR-07 | Reviewed Telugu food library and private meal photo feedback | #29 | Illustrations only; qualified review/backend pending |
| DR-08 | Transparent packages, sandbox payments/payouts, refunds, verified reviews | #30 | Not implemented; no payments in preview |
| DR-09 | Useful, licensed 3D exercise demos; accessibility and performance | #31 | Deferred; core journeys first |
| DR-10 | Opt-in coach-supervised AI and growth experiments | #32 | Not implemented |

## Evidence and release gates

Local Chromium via Playwright: 320/375/768/1440 viewport suites passed (navigation, filters incl schedule, empty states, reset, details, existing consultation href, trainer email href, no data collection, no JS errors); no-JS mobile navigation/booking fallback passed. Local runtime blocked file navigation and network, so tests used set_content and intentionally blocked image requests. Initial 320px overflow and mobile menu focus issues corrected and tests rerun. Real image paths exist in main; actual binary loading and screenshots are required in PR CI. Source blobs tested locally: HTML 5edbf3474a207621f6d7962cec70a3baecc00f07; test 68e61d687f9f177cead56cc10b94617d703dde63. No external booking completion, mail delivery, Safari/Firefox/device, full WCAG audit, field Core Web Vitals, legal/content/credential review, production/staging, or owner visual acceptance claimed. Target WCAG 2.2 AA and p75 LCP <=2.5s, INP <=200ms, CLS <=0.1 remain unverified. Use synthetic data only until authorization and storage are reviewed.

## Research sources referenced in reconciliation

- FITTR coach matching: https://usa.fittr.com/coach-match-page
- FITTR terms: https://usa.fittr.com/terms-of-service-usa
- Healthify features: https://www.healthifyme.com/smart/features.html
- Trainerize: https://www.trainerize.com/features/
- TrueCoach: https://truecoach.co/features/
- My PT Hub: https://www.mypthub.net/features/
- Airbnb identity verification: https://www.airbnb.com/help/article/1237
- Accessibility: https://www.w3.org/TR/WCAG22/
- Performance: https://developers.google.com/search/docs/appearance/core-web-vitals
