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

Apply the database schema with `supabase/migrations/0001_initial_schema.sql`
(`supabase db push` or paste it into the Supabase SQL editor).

## Scripts

- `npm run dev` — dev server
- `npm run build` — production build
- `npm run lint` — ESLint
- `npx vitest` — run tests
