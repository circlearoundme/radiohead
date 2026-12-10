# PrintHub Gap Analysis

A prioritized list of what is missing or unfinished, analyzed with the workspace skills (e-2-e-testing-playwright, performance-testing-lighthouse, sentry-error-tracking, dark-mode-implementation, plus the previously loaded webhooks, code-review, and antislop family). Each item is sized so it can be implemented in a small, single-PR chunk.

## Status: all items implemented (2025-12-01)

This file is a closed record, not a live list: it is what the gap analysis found
and what was done about it, kept so the reasoning behind those choices is still
readable. For what is outstanding today, see the "Known gaps" sections of
[I18N.md](I18N.md), [SECURITY.md](SECURITY.md) and [DEPLOYMENT.md](DEPLOYMENT.md).

## Priority 1 — Quality gates (ship blockers)

### 1. E2E test suite (skill: e-2-e-testing-playwright)
- No committed Playwright suite; only ad-hoc capture scripts were run.
- Needed: `tests/e2e/` with page-object-style helpers, role-based selectors (`getByRole`, `getByLabel`), covering the critical flows:
  - landing → catalog → configurator (options, quantity, live estimate)
  - upload gate (upload disabled until required options chosen)
  - review step + terms checkbox + place order (local mode)
  - login/signup forms render and validate
  - order status page states
- `npx playwright test` wired with `playwright.config.ts`; can run against the unconfigured (local) mode so it works in CI without env vars.

### 2. Performance baseline (skill: performance-testing-lighthouse)
- Core Web Vitals have never been measured (antislop R-40: never report unmeasured numbers).
- Needed: Lighthouse run against `next start`, record LCP/CLS/TBT for landing, catalog, configurator; commit results here; fix any low-hanging regressions (font loading, bundle size of pdf.js on landing, image dimensions).

### 3. Error monitoring (skill: sentry-error-tracking)
- No error tracking anywhere; server actions and webhooks fail silently.
- Needed: `@sentry/nextjs`, client + server init, `sourcemaps` upload step, sample rates tuned (100% errors, low % transactions), graceful no-op when `SENTRY_DSN` missing (keeps local mode working).

### 4. Stripe webhook failure hardening (skill: webhooks)
- Only `checkout.session.completed` / `payment_intent.succeeded` handled.
- Missing: `payment_intent.payment_failed`, `checkout.session.expired`, `charge.refunded` — orders currently stay in `awaiting_payment` forever if payment fails or expires.
- Needed: handle those events with an explicit order event entry + status (`payment_failed` / `expired`), and surface the state on the order status page.

## Priority 2 — Product parity with druck.at

### 5. Dark mode (skills: dark-mode-implementation, antislop R-21)
- Light-only theme with no toggle and no documented reason.
- Needed: CSS-variable strategy under `@theme inline` + `prefers-color-scheme`, persisted choice in `localStorage`, FOUC prevention, motion-respecting transitions.

### 6. Shipping / delivery options
- No delivery method (pickup vs. courier), no VAT rate configurability, no VAT-ID field for B2B customers.
- Needed: delivery option in checkout quote, `vat_rate` on products or org settings, VAT-ID field that appears for business customers.

### 7. Product photography
- `products.image_url` column exists but is null for all products; catalog falls back to SVG art.
- Needed: either real photos uploaded to a public bucket, or a documented decision to keep the SVG art as the identity.

### 8. Content pages for parity
- druck.at has sample packs, templates, and info pages; PrintHub only has core flows.
- Needed (can be one chunk): `/samples` (sample pack order), `/templates` (downloadable templates), imprint/privacy/terms pages (also legally expected once real orders happen).

### 9. i18n groundwork
- Site is English-only; druck.at is German. If the market is DACH, German localization is a large differentiator.
- Needed: decision first, then `next-intapp`-style message extraction; all copy currently hardcoded in components.

## Priority 3 — Operational polish

### 10. Rate limiter durability
- In-memory limiter on `/api/price` is per-instance only (documented caveat). Upgrade to Upstash Redis when a second instance or serverless scale-out happens.

### 11. Admin panel polish
- `/admin` works but never got the design pass the public pages got; transition buttons only move forward in the state machine (no cancel/hold). Needs: semantic status colors, cancel-with-reason, re-sortable/faster filters.

### 12. RLS test automation
- `supabase/tests/rls_test.sql` must be run manually against a live project. Wire it into a scheduled job or CI step with a disposable Supabase branch when CI exists.

### 13. Auto-approve cron protection
- The cron endpoint is token-guarded but not idempotent across concurrent invocations; add a guard so an order cannot be auto-approved twice.

## Done in this PR
- Screenshot set refreshed on merged main (desktop + mobile) in `docs/screenshots/`.

## Implementation log (2025-12-01)

All 13 items were implemented on `vibe/printhub-gap-impl-b0b3ac`, in the order above:

1. E2E suite — `tests/e2e/` (17 tests) + `playwright.config.ts` + `npm run test:e2e`
2. Lighthouse baseline — `docs/PERFORMANCE.md` (99/100/97) + `lighthouserc.json` guardrails
3. Sentry — `sentry.*.config.ts`, `instrumentation*.ts`, conditional `withSentryConfig`
4. Webhook hardening — `payment_failed`/`payment_expired` statuses (migration `0010`), refund event, off-flow timeline note
5. Dark mode — `.dark` token set, header toggle, localStorage persistence, FOUC-prevention script
6. Shipping/VAT — delivery picker (pickup/courier), VAT breakdown in summary, VAT-ID field, `NEXT_PUBLIC_VAT_RATE`
7. Imagery — decision documented in ARCHITECTURE.md (SVG art is the identity; `image_url` takes precedence when set)
8. Content — `/samples`, `/templates`, `/legal/{imprint,privacy,terms}` + footer links
9. i18n — English-only decision documented; extraction path noted
10. Rate limiting — Upstash Redis REST pipeline with in-memory fallback
11. Admin — cancel-with-reason (`canceled` status, migration `0011`), semantic status chips, labeled transitions
12. CI — `.github/workflows/ci.yml` (lint, tsc, vitest, build, E2E, conditional RLS job)
13. Cron idempotency — compare-and-swap claim in `approveAndCapture` prevents double capture
