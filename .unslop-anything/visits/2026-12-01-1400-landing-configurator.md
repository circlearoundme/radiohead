# Design review — 2026-12-01, scope: landing + configurator

Dr. Unslopovich's diagnosis
Verdict: A healthy site wearing its own clothes; the treatment is one accent short of proud.

Stack: Next.js 16 App Router, Tailwind v4, framer-motion — web.
Reviewed: landing `/` and configurator `/products/flyers/order`, from a running production build, light and dark, 375 and 1280. Top tasks: configure a quoted job, track an order.
Score: 21/24 Outpatient. Task path 4 · Truth 4 · Native fit 4 · States 4 · Access 4 · Specificity 3
Performance: Not profiled this visit. Last measured Lighthouse on 2025-12-01: 99/100/97, CLS 0 (docs/PERFORMANCE.md).

## Findings

1. Noticeable — hero primary CTA reads secondary (`src/app/page.tsx:222`). The dark `bg-foreground` button
   matches the "Track an order" outline button in weight; a first-time visitor skims past the money action.
   Fix: fill the primary CTA with the leuchtorange accent.
2. Noticeable — admin cancel reason uses a placeholder as its only label
   (`src/components/admin-order-controls.tsx:150`, `placeholder-label`). Fix: real visible label.
3. Minor — `transition-all` in three places (`src/app/page.tsx:97`, `src/app/order/page.tsx:31`,
   `src/app/account/orders/page.tsx:61`). Fix: named properties (`transition-[transform,border-color,background-color]`).
4. Accepted exception — tracked-caps kickers (41 detector hits): this is the Vaisine-derived brand identity
   (Space Mono kickers, 9px accent square) documented in docs/ARCHITECTURE.md. Brand wins. Not a finding.

## Not checked

- Screen-reader tab order and 200% zoom were not walked this visit; the earlier mobile audit verified
  tap targets and overflow at 375px.
- E2E flows were re-verified by the Playwright suite in CI, not by hand.
