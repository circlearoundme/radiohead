# PrintHub Architecture

PrintHub is a B2B-first (B2C-friendly) online printing order website.
Customers configure a print product, get an instant quote, upload print files,
pay, and follow the order through production.

## Guiding principles

1. **Modular monolith** — one Next.js deployable, strict module boundaries so
   parts can be extracted later without a rewrite.
2. **SQL by default** — Supabase Postgres for structured business data,
   transactions, and Row Level Security as the tenant-isolation layer.
3. **Pricing is a pure function** — shared client/server so quotes are instant
   and re-validated server-side on submit.
4. **Direct-to-storage uploads** — files go straight from the browser to
   S3-compatible storage via presigned URLs; app servers never relay bytes.
5. **Adapters at the edges** — payment gateway and file storage sit behind
   small interfaces so providers can be swapped.
6. **Keep code as simple as possible.**

## Stack

| Concern | Choice |
|---|---|
| Frontend | Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui |
| Animation | framer-motion (calm, subtle page/step transitions) |
| Database / Auth | Supabase (Postgres, Auth with httpOnly session cookies via `@supabase/ssr`) |
| Storage | S3-compatible object storage, presigned uploads |
| Files | PDF.js in-browser validation (page count, sizes, thumbnails) |
| Payments | Stripe Checkout + webhooks behind a `PaymentGateway` adapter |

## Modules (`src/modules/`)

```
pricing/    pure calculation, no I/O — shared by client and server
catalog/    products, options, quantity tiers, turnaround multipliers
orders/     order state machine + audit trail, the guest capability token
            (`order-token.ts` / `order-cookie.ts`), cancellation release
            (`payment-release.ts`) and the capture repair (`reconcile.ts`)
files/      presigning, PDF.js validation results
payments/   Stripe adapter
auth/       Supabase client factories, org helpers
admin/      admin server actions, their shared prologue, and the audit trail
```

### Admin actions

`modules/admin/actions.ts` is a `"use server"` file and holds nothing but the 23
actions. Everything they have in common lives in `action-support.ts`:

- `withAdmin(handler)` asks "is the caller an admin" and "is the database
  reachable" once, in that order, and hands the body the service client and the
  actor's id. Each action used to open with both questions written out by hand
  (19 bare guards and 23 client checks), and four of them asked the second
  before the first. The
  action's own validation stays inside its handler, so an unauthorized caller
  still learns nothing about the rules.
- `productIdBySlug()` — eight actions take a product slug and only need its id.
- `revalidateCatalog` / `revalidateOrder` / `revalidateUsers` / `revalidateAssets`
  / `revalidateSettings` — each marks a **superset** of the paths any single
  action used to name. That is deliberate: `revalidatePath` only marks a page for
  regeneration, so a superset costs a little regeneration and buys the guarantee
  that no page keeps a stale copy because an action forgot to name it.

`action-support.test.ts` covers that guard directly: that an unauthorized caller
never causes a service-role client to be built, that a missing database refuses
instead of running the body, and that each `revalidate*` helper marks the full
set of pages it promises to.

The status vocabulary lives in `modules/orders/status.ts`: `ORDER_STATUSES` is
the list, `OrderStatus` derives from it, and `STAFF_SETTABLE_STATUSES` is the
subset the transition route accepts (the two payment-failure states are written
by the webhook, never picked from the desk).

## Data model

- `organizations` — B2B accounts (billing, VAT, payment terms)
- `profiles` — 1:1 with `auth.users`; role: `admin | buyer | staff`
- `org_members` — user ↔ organization
- `products`, `product_options` — catalog; option price modifiers
- `pricing_rules` — quantity tiers, turnaround multipliers, margin
- `orders`, `order_items` — items snapshot the calculated price so quotes
  never drift when rules change later
- `order_files` — S3 key + PDF.js validation results (JSONB)
- `order_events` — append-only audit/status trail
- `payments` — Stripe session/intent status
- `suppliers`, `product_suppliers` — who can produce a product (many-to-many,
  `0027`). No RLS policies for either table: only the service role reads them,
  because the client roles hold no table privileges since `0025`. The admin order
  page lists the suppliers registered for the ordered product so staff can pick
  who produces a given job.

Row Level Security: members see only their organization's orders; `staff`
sees everything. Enforced in Postgres, not in app code.

## Order state machine

```
received → prepress_check → proof_approval → printing → ready
```

- Transitions validated against the machine; invalid ones rejected.
- Every transition appends to `order_events` (source of truth for the status
  timeline UI and transactional email triggers).
- Proof approval: staff uploads proof PDF, customer approves or requests
  changes; approval is required before `printing`.

## Pricing engine

`calculatePrice(product, options, quantity, turnaround) → PriceBreakdown`

Deterministic, side-effect free. Runs in the browser for instant feedback and
again on the server when an order is placed. Inputs and the full breakdown are
snapshotted onto `order_items`.

## Scaling notes

- Stateless app servers → horizontal scaling behind a CDN.
- Uploads bypass app servers entirely.
- ISR/edge caching for marketing and catalog pages.
- Extraction seams: pricing engine (pure), file validation (worker),
  notifications (event consumers on `order_events`).

## Catalog source of truth

The catalog lives in Supabase (`products`, `product_options`, `pricing_rules`).
`0002_catalog_columns_and_seed.sql` extends the schema (tagline, quantities,
file hint, turnaround, option labels, size dimensions as JSONB metadata) and
seedably upserts the full product line, plus public-read RLS policies.

`src/modules/catalog/repo.ts` is the single read path:

- Server Components (`/`, `/order`, `/order/[slug]`) call `getProducts()` /
  `getProductBySlug()` and render server-side, which keeps the catalog in the
  HTML for crawlers and fast first paint.
- DB rows map to the same `Product` type the configurator and pricing engine
  already use (`mapCatalog`, covered by tests).
- Without Supabase env vars (or on any read error) the module falls back to
  the static catalog in `products.ts`, so local dev and CI need no
  infrastructure.

## Design system

The visual language follows the Vaisine Collective site: warm paper palette
with `#FF6A00` accent, Bricolage Grotesque display type (museum-inspired), Jost body type (Futura homage), and Bricolage Grotesque again for
kickers/labels (small caps, relaxed tracking, 9px accent square) — no
monospace anywhere; ink-dark contact
block, and the corner system: buttons, chips and inputs are square, cards use
16px radius. Motion stays calm: staggered fade-up entrances and framer-motion
transitions, no looping animations.

**Dials: ENERGY 2 / RHYTHM 2 / MOTION 1.** A print shop is a calm counter, not a
launch: the type is large and confident (ENERGY 2), sections alternate between a
numbered rail, a card grid and a dark contact band instead of repeating one
composition (RHYTHM 2), and nothing moves on its own once the page is still
(MOTION 1). Every animation on the site is either an entrance that plays once or a
transition the pointer asked for, which is why the marquee, the scroll choreography
and the universal `body *` transition are all gone.

Every colour in the UI comes from a token in `src/app/globals.css`, because the
palette has a second ground: `.dark` swaps `--background` and `--foreground`, so
anything drawn as `bg-foreground text-background` — the footer, the closing call
to action, primary buttons — *inverts* between themes. Tokens that pair with that
band have to invert with it: `--band-body`, `--band-label` and `--band-kicker` are
the greys for text on it, and `--accent-on` is the ink that sits on the orange
fill. Written as literals they were light-on-light in dark mode (1.9:1, unreadable);
a hover that said `text-white` on the same band disappeared entirely.

The same rule retires `text-white` from the codebase. A white label belongs on a
fill that is dark in both themes, and none of ours is: `--success` and `--danger`
brighten in dark mode, and `--accent` never moves at all. Text on those reads
`text-background` (which flips with the fill) or `text-accent-on` (for the orange,
which does not flip). White on `#ff6a00` was 2.9:1 in either theme.

### What the tokens and the base layer guarantee

Four rules live in `globals.css` rather than in components, because breaking any
of them is invisible in one component and everywhere at once:

- **The accent's ink is `--accent-on`.** Every orange fill uses it, including
  `::selection`: white on `#ff6a00` is 2.87:1, `--accent-on` is 6.45:1.
- **Transitions belong to controls, not to `body *`.** A universal 300ms
  transition on background, border, colour, translate, rotate, scale and
  transform animated every element in the app, so reflow cross-faded and "calm"
  read as mushy. Links, buttons, fields, summaries and `[role="button"]` get a
  200ms colour transition; geometry animates only where a component asks.
- **Fields are 16px below `sm`.** iOS zooms the viewport when a focused field's
  text is under 16px, and that zoom lands on the checkout form. The rule is
  unlayered so it wins over a `text-sm` utility without `!important`; a field may
  opt down to 14px above the breakpoint.
- **One focus indicator.** The global `:focus-visible` outline (2px accent, 3px
  offset) is the indicator everywhere, plus an accent border on fields. No
  component sets `outline: none`, so no control can end up with a 1px border swap
  as its only focus cue.

Tables in the admin panel use sentence-case heads (`text-xs font-medium`) rather
than the tracked-caps label system: a table head is scanned, and letter-spaced
uppercase costs reading speed for no identity gain. The label system still marks
form labels and kickers, where it is a label over a control rather than a column.

### The admin panel on a phone

The shop is run from a phone as often as from a desk, and the panel is the densest
part of the site: tables, cards, and rows that put a label next to a control until
there is no room left. Three rules keep it inside a 320px viewport:

- **An element whose width is set by its content must be able to shrink.** A
  `flex` row of a label plus buttons, with `shrink-0` on the buttons, cannot get
  narrower than the buttons and pushes the card, then the page, past the screen.
  Action clusters use `flex-wrap` instead. Long single words (an email address in
  an `<h1>`, a storage key, a spec value) carry `break-words`, because a word with
  no spaces decides the minimum width of its container.
- **Padding goes inside the box.** The panel wrapper is
  `mx-auto w-full max-w-[1120px] px-5`, not `w-[min(1120px,100%-2.5rem)]`: the
  second form subtracts from a percentage of the parent, so a page that has
  already been widened by one escaping child stretches the whole panel with it.
- **A control that is as wide as its own content cannot sit in a `flex` row.**
  `min-w-0` rescues a text input, because its minimum width is a few characters;
  it does not rescue a `<select>`, which is as wide as its widest `<option>`, or an
  `<input type="date">`, which has an intrinsic width in every browser. A
  `select + input + button` row therefore has a minimum width larger than the card
  it sits in, and since a grid track sizes to its item's minimum width, the whole
  page scrolls sideways. Rows of controls use `flex flex-wrap`, each control is
  `w-full` below `sm` and its natural width above it, and the button is the only
  `shrink-0` item in the row. The order detail page was the case that broke this:
  its status select held the status list, so it was the widest thing on the page.

Tables stay inside `overflow-x-auto` containers and scroll sideways; that is
intentional, and it is the one place content is allowed to be wider than the
screen. Cells use `p-3 sm:p-4` and the same for card padding, so a phone shows the
data and not the margins.

### One accent, and the things that used to dilute it

Leuchtorange is the identity, so it is the only hue the catalog spends. Product
families used to carry five of them (`modules/catalog/family.ts`: flyers orange,
cards green, stickers violet, banners blue, posters amber) as decoration: five
colours of equal weight next to the accent, which left the accent as one of five.
The module is gone. The line art, the card tint and the estimator chip all use
`--accent` / `--accent-soft`, and the products are told apart by their drawing and
their name. Status colours (`--success`, `--danger`, `--warning`, `--info`,
`--violet` on the proof states) stay, because those mean something.

The catalog cards no longer lift and shadow on hover either. A card that rises
2px and grows a soft shadow on every pointer-over is the "everything floats"
default; the border darkening to `--foreground` is a hover state that says the
card is a link without pretending it is a physical object.

### One button, two exceptions

The header has now been through all three shapes, and the third one is the owner's
decision rather than a default:

1. A logo, the account link and a three-bar icon at every width, with everything
   else inside the drawer. On a 27-inch screen that hid two settings behind a
   hamburger.
2. The same bar with products, track an order, the account link, the language
   switcher and the theme toggle in it from `lg` up, and the drawer kept for phones.
3. This one, and the one we keep: **Products and Track an order in the bar from
   `sm` up, and everything else inside the drawer at every width** -- start an
   order, the account and admin links, the language switcher and the theme toggle.

Why two exceptions and not five: the bar is the calm first surface of a print shop,
and the two things a returning customer wants are the catalog and the state of an
order. The language switcher and the theme toggle are chosen once and then never
touched, so they do not earn permanent space; the account link follows them because
signed-in navigation is not a thing a visitor does twice a minute. Putting all five
in the bar also meant two copies of the settings, one in the bar and one in the
drawer, and two copies drift.

What the drawer owes the keyboard, at every breakpoint now that it is the only
navigation a phone has and the main one on a desktop: `aria-expanded` and
`aria-controls` on the button, `inert` and `aria-hidden` while closed so the
preloaded panel is not tabbable, Escape to close, focus returned to the button, an
accessible name on the toggle (`Menu`), 44px targets, and the panel content
rendered with the page rather than on first open, so a tap is a slide and not a
pop-in. Every item is a real route, and the account and admin links come from the
server-rendered session state, so they are correct on the first paint.

### What the reveals guarantee

`components/reveal.tsx` decides once, at mount: an element already on screen is
never hidden, and an element below the fold is hidden while it is out of sight and
fades in when it arrives. The previous version flipped everything to `opacity: 0`
on hydration and restored it all on a 1.6s timer regardless of scroll, so the page
flashed its content, went blank, played its choreography off-screen, and a visitor
scrolling down met sections that had already finished. Hiding is instant (and
happens off-screen); the entrance is the only animation anyone sees. The marketing
page's marquee is gone for the same reason: it looped forever, paused only on
hover, and repeated the product names the section below already lists.

### Product imagery decision

`products.image_url` exists and the catalog renders it when present, but the
line art SVGs (`ProductArt`) are the deliberate brand identity for product
cards. Uploading real photography is optional and per-product: set
`image_url` in Supabase and it takes precedence over the SVG. No placeholder
stock photos will be added.

### Languages (i18n)

The site ships English and Lithuanian, structured so more locales are one
file each:

- `src/i18n/en.ts` defines the `Dict` type (source of truth); `lt.ts` satisfies
  it. `Dict = typeof en` means a missing or extra key is a type error.
- Locale is chosen from the `locale` cookie, falling back to
  `Accept-Language`, defaulting to English (`src/i18n/server.ts`).
- The header switcher POSTs to `/api/locale` (sets a year-long cookie) and then
  performs a full document navigation to `/lt/<path>` (or the bare path). A
  `router.push` cannot be used: the middleware rewrites `/lt` to the same route, so
  the client would reuse the cached English payload and the URL would change while
  the text did not.
- The root layout reads the locale, sets `<html lang>` and provides the dict
  to client components via `DictProvider`/`useDict` (`src/i18n/context.tsx`).
- Cookie access makes routes dynamic; `cacheComponents` is disabled for this
  reason (see next.config.ts).
- Catalog product names translate via `dict.products[slug]`; taglines,
  descriptions and option labels are Lithuanian columns in the database
  (`0026`), picked per request by `getProducts(locale)` with the English as the
  per-field fallback (see [I18N.md](I18N.md#catalog-copy)). The admin panel
  (`dict.admin`) follows the same cookie as the storefront, so a Lithuanian
  operator reads Lithuanian tables; transactional emails still render English
  until an order carries its locale (see
  [I18N.md](I18N.md#known-gaps-and-how-to-close-them)).
- Interpolated strings (upload errors) use `{name}`-style patterns instead
  of functions, because functions cannot cross the server/client boundary. They are
  substituted with `interpolate()` from `src/i18n/format.ts`, never by hand, and the
  dictionary test asserts both languages declare the same placeholders.
- Prices, numbers and dates go through `src/i18n/format.ts` with the current
  locale. Nothing calls `toLocale*String()` or constructs an `Intl` formatter
  inline: the machine's locale is not the visitor's.
- Page metadata comes from `dict.meta` via `generateMetadata`.
- Rules, the audit that produced them, and what is deliberately untranslated:
  [I18N.md](I18N.md).

## File storage

Print files upload to Supabase Storage: the `artwork` bucket (private) holds
every piece of customer artwork, the `assets` bucket (public) holds the
sample/template PDFs. Flow: PDF.js opens the file in the browser and checks
page count and size, the user reviews a page-by-page preview, then the file
goes to `artwork/{uid|guest}/{uuid}/{name}` over the resumable (TUS) endpoint
with the browser's own session, and `POST /api/orders/files` records the
metadata as an *unclaimed* `order_files` row. `place_order` claims files by id
and enforces ownership, so the registering endpoint never takes an order id
from the caller. Without Supabase env vars the upload is skipped and the order
is accepted unstored, so the flow works locally. The empty `order-files`
bucket from `0003` is legacy and fully locked down since `0022`.

## Payments

Stripe Checkout, behind the small `src/modules/payments/gateway.ts`
adapter:

- `POST /api/orders` re-prices server-side, then, when `STRIPE_SECRET_KEY`
  is set, creates a Checkout Session (a line per piece, one for the express
  uplift, one for courier delivery, one for the minimum-order top-up, and a
  remainder line only for breakdowns stored before those were split out) and
  returns `checkoutUrl`; the browser redirects. Promotion codes are off: a
  discount would reduce `amount_total` below `orders.total_cents` with nothing
  to reconcile it.
- `success_url` is `/payment/success?order={id}`, `cancel_url` returns to the
  configurator (signed-in buyers) or the tracking page (guests). Neither
  carries the order token; both authorise themselves from the httpOnly cookie
  described under "Guest checkout".
- `/api/webhooks/stripe` verifies the signature with
  `STRIPE_WEBHOOK_SECRET`; on `checkout.session.completed` it marks the order
  `paid_on_hold`, records the payment as `authorized`, and compares
  `session.amount_total` with `orders.total_cents` — a mismatch is logged and
  written into `order_events`, never silently accepted.
- Completion is not settlement. Stripe sends `checkout.session.completed` with
  `payment_status = 'unpaid'` for the delayed-notification methods (SEPA, bank
  transfer, vouchers) and confirms the money later with
  `checkout.session.async_payment_succeeded`. The handler checks
  `session.payment_status` and, when it is not `paid`, records an
  `order_events` line and leaves the order in `awaiting_payment`: no
  authorization is invented, no "payment authorized" email goes out, and no
  proof flow starts on money that has not arrived.
  `checkout.session.async_payment_failed` marks the order `payment_failed` the
  same way a declined card does. Today `capture_method: "manual"` keeps those
  methods — which cannot authorize-then-capture — out of the session, so the
  guard is the thing that keeps that true when the setting changes.
- Without Stripe keys the order is accepted with no checkout URL and the UI
  explains that payment is not configured.

## Guest checkout and object capability model

Guests complete the full flow: place -> pay -> approve the proof. The order id
(UUIDv4, unguessable) acts as the capability:

- Guests land on `/orders/[id]` (public status page, service-client lookup);
  signed-in buyers land on `/account/orders/[id]`.
- The capability is the per-order `access_token`, not the id. It lives in an
  `httpOnly`, `sameSite=lax` cookie (`ot_<id>`, 30 days, `order-cookie.ts`) and
  only falls back to `?t=` for a link opened on a device that has none. Three
  places write the cookie: the order action, the checkout and approval actions,
  and — for email links — the middleware, which stamps it and redirects to the
  same URL without `t` before any page renders. Without that last one a refresh
  after the in-page scrubber ran left a visitor with no token at all.
- `startCheckout` and `approveProof` load the order by id server-side and
  compare the resolved token with `secretMatches` against the stored one; there
  is no buyer scoping on those reads, so the token comparison is the gate.
  `/account/*` remains login-only.
- Guest emails: Stripe checkout captures `customer_details.email`, stored on
  `orders.guest_email` (migration 0012); `buyerEmail()` falls back to it, so
  proof and confirmation emails reach guests too.

## RLS: never query a table from its own policy (migration 0013)

A policy on a table must not select from that same table - Postgres fails
the whole read with `infinite recursion detected in policy` rather than
skipping the branch. Migration 0001's profiles SELECT policy had exactly
that shape (an EXISTS on profiles inside the profiles policy), which made
every user-scoped profiles read return nothing - the admin guard reported
`norole` for genuine admins. The fix removes the self-referencing branch;
staff/admin table-wide reads go through the service role, which bypasses
RLS and needs no policy.

## Storage ownership (migration 0012)

- Upload paths are prefixed with the uploader's uid (authenticated) or `guest`
  (anonymous). The prefix and the TUS bearer token both come from the
  browser's own session (`uploadTarget()`); there is no endpoint that hands
  either out. Storage insert policies enforce the prefix: authenticated users
  can only write/read their own prefix, anon writes are confined to `guest/`.
  Staff use the service role, which bypasses RLS.
- `order_files.created_by` records the registrant; `place_order` refuses to
  link files that are already claimed by another order or another user.
- Preview capability model (`POST /api/files/signed-url`, 60 s URLs, 40/min):
  an unclaimed row is previewable by its registrant, a claimed file only by
  that order's buyer or staff, and an anonymous `guest/` upload by whoever
  holds the key (the only capability a guest has before checkout). The rule
  lives in one place in that route.
- Residual risk: anonymous uploads remain possible under `guest/` (guest
  checkout needs them). They are bounded by the 50 MB bucket limit (`0022`),
  the per-IP and per-user limits on registration, and the cleanup cron. A
  server-side upload proxy is the next step if abuse appears.

## VAT

Default rate is 21% (Lithuania). B2B VAT IDs provided at checkout are
format-validated (incl. the Lithuanian checksum) and checked against the EU
VIES REST API (`src/modules/orders/vat.ts`); a VIES outage is tolerated
gracefully. Migration 0012 and `.env.example` carry the new defaults.

## Accounts

Supabase Auth with httpOnly session cookies (`@supabase/ssr`):

- `/signup` and `/login`: email/password plus an optional magic link; a
  database trigger (`0004_profiles_trigger.sql`) creates the `profiles` row
  on signup.
- `src/middleware.ts` answers one question -- does a session exist -- with
  `getSession()`, which verifies the JWT locally, and redirects signed-out
  visitors away from `/account`. It does not call the auth server: every page and
  route handler still verifies with `getUser()` and can refresh the token, so the
  middleware stays off the network on every page load.
- `/account` lists the signed-in user's orders (Row Level Security scopes
  reads to the buyer); `POST /api/orders` attaches `buyer_id` from the
  session when one exists. Guest checkout still works.
- Every client factory is guarded by `isSupabaseConfigured()` so the whole
  site runs, renders and screenshots without Supabase env vars.

## Screenshots

`docs/screenshots/` holds real page captures (Playwright Chromium):
landing, catalog, both configurators, login, signup, order status and the
paid-order confirmation. Re-shoot with the production server running via
`node shots.mjs`-style scripts or `npx playwright screenshot`.

## Product order page (`/products/[slug]/order`)

A client component with all state in one `useState` object (size, custom
size dims, options, quantity, turnaround). The three pieces that are not
"state plus markup" live beside it in `src/components/order/`:

| File | What it owns |
| --- | --- |
| `use-price-estimate.ts` | the debounced `POST /api/price` and its abort-on-change |
| `use-artwork-upload.ts` | extension and magic-byte checks, the tus upload, pause/resume, replacement, and the `order_files` registration |
| `use-artwork-preview.ts` | the signed URL, the PDF.js page, and the image fallback |
| `artwork-field.tsx` | the artwork fieldset and the three states of the upload |
| `artwork-preview.tsx` | what the printer will receive, one PDF page at a time |
| `order-summary.tsx` | the sticky sidebar with the running total |

`order-page.tsx` keeps the order being configured, the derived flags, the
submit, and the five plain fieldsets. `order-page.test.tsx` renders it on the
server (`renderToStaticMarkup`, no browser) and asserts the fieldsets, the
upload gate, the sidebar and that the copy comes from the dictionary -- a
refactor of this size breaks those quietly, not loudly.

What it does:

- Radio groups render from the product's option groups; size offers presets
  plus a free "custom size" entry (width/height mm). Custom sizes multiply
  the tier unit price by area tiers (1× up to 5×).
- Quantity tiers are shown as hints ("100+ = €0.10/unit").
- The summary card lists every selection and an **estimate** that comes from
  `POST /api/price` (debounced 400 ms). Pricing data is read only from the
catalog repo on the server, never trusted from the request.
- "Upload artwork" stays disabled until every required option is chosen and
  the size is valid.
- Artwork uploads to the private `artwork` bucket via TUS (`tus-js-client`),
  resumable with pause/resume, real progress from TUS events, accepting PDF,
  TIFF, PNG, JPEG, AI/EPS/PS, up to `NEXT_PUBLIC_MAX_FILE_MB` (default 500).
  On success the metadata is registered via `POST /api/orders/files` into
  `order_files`. The old `/order/[slug]` route redirects here.

## Preview, review and placement

After upload the order page shows an inline preview: PDFs render through the
local PDF.js worker with page navigation (loading and error states included),
loaded from a Supabase signed URL (`POST /api/files/signed-url`, 5-minute
expiry) so the private `artwork` bucket is never exposed; images display
directly via the signed URL.

A review step then shows the full configuration, the server price, and the
artwork file name, gated by a terms checkbox. Submit calls the `placeOrder`
server action: it re-prices server-side, then executes a single-transaction
`place_order` Postgres function (migration `0006`) that inserts the order
(status `awaiting_payment`, buyer from `auth.uid()`), the order_item with the
server-verified price, links the `order_files` rows, appends the first
`order_events` row, and returns the id. The client then redirects to
`/account/orders/[id]`. The status flow starts at `awaiting_payment` and
moves to `received` once payment completes.

## Payment hold and proof approval

Checkout uses `payment_intent_data.capture_method = "manual"`: the card is
**authorized, not charged** at checkout.

```
awaiting_payment → paid_on_hold → proof_sent → proof_approved → prepress_check → printing → ready
```

- `checkout.session.completed` (webhook, idempotent: only transitions orders
  still in `awaiting_payment`) sets `paid_on_hold`, records the PaymentIntent
  on `payments` with status `authorized`, and logs the event id.
- Staff send proofs via `POST /api/admin/orders/[id]/proof` (token-guarded
  with `ADMIN_API_TOKEN`): links the proof file, sets `proof_sent` and
  `proof_sent_at`, and can re-quote by updating `total_cents`.
- The customer approves from `/account/orders/[id]` via the `approveProof`
  server action, or `POST /api/cron/auto-approve` approves proofs older than
  `AUTO_APPROVE_DAYS` (default 3 days).
- Approval captures the PaymentIntent. If the job was re-quoted, the capture
  uses the smaller current total (`captureAmountCents`); Stripe releases the
  remainder automatically. Capture happens **before** the status update, so
  a failed capture never marks an order approved (compensation-safe order).
- Because the status flips before Stripe is asked, a crash in between used to
  strand an approved order with an expiring authorization. `reconcile.ts`
  repairs it: it captures authorized payments on `proof_approved` orders,
  records payments Stripe says were already captured, and skips any order with
  an `order_events` row from the last 15 minutes so it never races a capture
  that is still in flight. It runs as the second half of the daily
  `/api/cron/auto-approve` pass (`vercel.json` allows two crons a day).

## Order flow implementation

- `/` — landing page; product cards link into the configurator.
- `/order` — catalog index; `/order/[slug]` — configurator for a product.
- The configurator is a client component; every price shown comes from the
  shared pricing engine, and the server re-validates and re-prices the order
  in `POST /api/orders` before accepting it. Client totals are never trusted.
- PDF uploads are checked in the browser with PDF.js (worker served from
  `/pdf.worker.min.mjs`): page count, page size vs. selected size (±3 mm,
  rotation-aware), and a first-page thumbnail.
- The configurator's `placeOrder` server action is the only order path: it
  re-prices server-side with `quoteProduct` (tier unit price + selected size
  surcharge + option deltas + custom-size area multiplier + express
  multiplier + delivery fee) and writes via the `place_order` RPC. The legacy
  `POST /api/orders` route and the parallel `calculatePrice` engine were
  removed in 2025-12 so there is exactly one pricing engine.
- `POST /api/price` (used by the live estimate and the landing estimator)
  calls the same `quoteProduct`, with the same `size` input; the landing
  estimator prices the product's smallest size, the hero card prices the A5
  it depicts.

## Environment

See `.env.example`. Required for local dev: Supabase URL + anon key,
S3-compatible endpoint/bucket/keys, Stripe keys.

Optional (all degrade gracefully when unset):

- `NEXT_PUBLIC_VAT_RATE` (default 20) — VAT shown in the order summary
  breakdown; `NEXT_PUBLIC_DELIVERY_FEE_CENTS` (default 900) — courier fee.
- `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` + `SENTRY_ORG`/`SENTRY_PROJECT`/
  `SENTRY_AUTH_TOKEN` — error tracking and source maps; without a DSN the
  SDK is not initialized.
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` — shared rate-limit
  buckets across instances; falls back to in-memory per-instance buckets.

## Testing

- Unit: `npx vitest run` (93 tests in 14 files) — pricing engine, catalog
  mapping, magic bytes, tiers, the Stripe webhook's claim/rollback path, the
  admin action helpers, rate limiting, the API body reader, the dictionary
  parity rules, and the order page rendered to static markup.
- E2E: `npm run test:e2e` — Playwright suite in `tests/e2e/` covering
  landing, catalog, configurator (upload gate, estimate, custom size,
  review/terms), auth pages and order status. Runs against the unconfigured
  local mode; CI runs it in `.github/workflows/ci.yml`.
- Performance: Lighthouse baselines in `docs/PERFORMANCE.md`; CI guardrails
  in `lighthouserc.json`.
- RLS: `supabase/tests/rls_test.sql` against a live project; the CI `rls`
  job runs it when `SUPABASE_DB_URL` is configured.
