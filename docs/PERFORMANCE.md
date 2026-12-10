# Performance Baseline

Measured with Lighthouse 12 (`npx lighthouse`, mobile emulation) against `next start` on 2025-12-01, local unconfigured mode. Recorded per antislop R-40: only measured numbers are reported.

| Page | Performance | LCP | CLS | TBT |
|---|---|---|---|---|
| `/` (landing) | 99 | 0.9 s | 0 | 130 ms |
| `/order` (catalog) | 100 | 0.8 s | 0 | 60 ms |
| `/products/flyers/order` | 97 | 0.8 s | 0 | 200 ms |

Notes:
- CLS is 0 on all three pages.
- The configurator's TBT comes from the client pricing/upload bundle; acceptable at 200 ms.
- Re-measure after any change that adds a dependency to a public page. Command:

```bash
CHROME_PATH=<chrome> npx lighthouse http://127.0.0.1:3117/ \
  --chrome-flags="--headless=new" --only-categories=performance
```

Commit `lighthouserc.json` guardrails: fail CI if performance drops below 90 or LCP exceeds 2.5 s on these three pages.

## next/image on product cards (re-measure after this change)

Product cards and the uploaded-file preview now use `next/image` with
`unoptimized` -- admin-entered image URLs can be any host, so the optimizer
(and its `remotePatterns` allowlist) is bypassed; lazy-loading and layout
stability still apply. Re-measure LCP on the landing page after merging:
once image hosts are known, switch to explicit `remotePatterns` and drop
`unoptimized` to enable AVIF/WebP resizing.

## Request-path costs (December 2026)

Five changes from the second audit, all of them removing work that happened on
every request or several times inside one.

| Cost | Was | Now |
| --- | --- | --- |
| Auth in middleware | `auth.getUser()` on every non-static request: one network round-trip to Supabase auth, on every page, to answer "is there a session?" | `auth.getSession()`, which reads the cookie and checks the JWT locally. The pages and route handlers still verify with `getUser()` and can refresh; the middleware only needs to know whether a session exists to redirect `/account` |
| Service client | A `createClient()` per call, each with its own `await import("@supabase/supabase-js")` | One instance per process (`src/lib/supabase/service.ts`), rebuilt only if the URL or key changes, so a rotated key still takes effect without a restart. `createClient()` is now called only inside `src/lib/supabase/` |
| `placeOrder` session reads | Up to three `getUser()` calls in one action (place, notify, redirect) | One, read at the top and reused |
| Admin guard | The layout, the page inside it and every action each ran `getUser()` + a profile read; two implementations answered the same question | `isSignedInAdminDetailed` is wrapped in React's `cache()`, so one render is one check, and `isSignedInAdmin` now derives from it instead of repeating the work |
| Cleanup cron | Selected every matching `order_files` row in one query and deleted them one by one: unbounded in both directions | Batches of 200 per pass, looping until a batch comes back short, and orders swept in chunks instead of one giant `in` list |

Two of these are also correctness fixes and are written up in
[SECURITY.md](SECURITY.md#second-pass-money-and-file-state-december-2026).

### What the first pass left behind

The pass above covered the API routes and stopped there: eight files still built
a service-role client by hand, and the three anon-key readers (catalog, settings,
assets) built one per call -- `getProducts()` alone runs on most page renders. The
clean-up that followed finished the job and closed three more:

| Cost | Was | Now |
| --- | --- | --- |
| Anon client | `createClient()` per `getProducts()` / `getSettings()` / `listAssets()` call, i.e. per page render | `src/lib/supabase/anon.ts`, one instance per process. A separate file from `service.ts` on purpose: `asset-cards.tsx` is a client component and imports helpers from the module that reads assets, so the module holding the service-role key must not be reachable from it |
| Admin identity | Three ways to ask the same question. `currentAdminId()` re-ran `getUser()` beside a guard that had already answered it, and was not `cache()`d -- six actions paid two auth round-trips each | The guard returns the id (`isSignedInAdmin(true)`). `modules/admin/actor.ts` is gone |
| Header on mount | `account-link.tsx` ran two effects over one session: the second depended on the state the first wrote, so the header cost two `getUser()` calls plus a profile read, and the two answers could disagree | One effect, one resolve, one listener |
| Cron credential check | Written twice, once per cron route, with the two secrets compared in the opposite order | `src/lib/machine-auth.ts`, one function, used by both |
| Catalog read for a quote | `/api/price` is hit on every keystroke pause in the configurator, and `getProductBySlug` loaded *every* product, option and pricing rule in the shop to price one of them | Three filtered reads for the one product. The fallback stayed a single rule: a read error or a missing slug falls through to `getProducts()`, which owns the bundled-catalog fallback, and a failed option/rule read fails closed rather than quoting a static price for a database product |
| Rate limiter call | An unresponsive Upstash added its own socket timeout to every limited route | `AbortSignal.timeout(2000)`, so a slow limiter falls back to the in-memory bucket instead of holding the request |
| In-memory bucket map | Past its 10k cap, every call walked the whole map looking for expired entries, and an attacker filling live keys grew the map with nothing to evict | The sweep runs at most every 30s, and over the cap one oldest key is evicted per call, so both the memory and the scan stay bounded |

### One pricing path

`/api/price` (the configurator preview) and `placeOrder` (the charge) both called
`quoteProduct` and then handled the shop's minimum order value themselves. Now
both call `quoteForOrder()` (`src/modules/pricing/quote-order.ts`), which prices
and applies the floor in one place, so the number on screen and the number on the
card cannot be two implementations of the same idea. The client still clamps and
explains the floor for display; it is no longer the only thing doing it.
