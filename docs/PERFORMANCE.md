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
