# PrintHub

Printing, simply handled. B2B-first online print ordering: configure a product,
get an instant quote, upload your PDF, pay, and track the order from received
to ready.

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS + shadcn/ui, framer-motion
- Supabase (Postgres, Auth)
- S3-compatible storage + PDF.js
- Stripe

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full architecture.

## Getting started

```bash
npm install
cp .env.example .env.local
npm run dev
```

Apply `supabase/migrations/` in numeric order (0001 → 0028), either with
`supabase db push` or by pasting each file into the Supabase SQL editor. The
later ones carry the RLS policies, the storage buckets, the catalog and their
security hardening -- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) lists what each
one does and what the app expects from the project.

## Scripts

- `npm run dev` — dev server
- `npm run build` — production build
- `npm run lint` — ESLint
- `npm test` — run the unit tests (vitest)
- `npm run typecheck` — `tsc --noEmit`
