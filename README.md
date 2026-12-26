# 🛰️ OrbitDesk

**Your command center for global work.**

[![CI](https://github.com/Pappyjay23/OrbitDesk/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Pappyjay23/OrbitDesk/actions/workflows/ci.yml)

OrbitDesk is a cross-border work dashboard for people who live across time zones and currencies. It brings world clocks, timezone-aware task reminders with web push, a multi-currency finance tracker, live FX/crypto conversion, and a personal focus space into one offline-first Progressive Web App.

## 📸 Snapshots

![OrbitDesk Home dashboard — dark desktop](docs/screenshots/home.jpg)

| World Clock + Meeting Planner | Finance Tracker + Monthly Insights |
| --- | --- |
| ![World Clock and Meeting Planner](docs/screenshots/world-clock.jpg) | ![Finance Tracker](docs/screenshots/finance.jpg) |

| Currency & Exchange | Task Manager |
| --- | --- |
| ![Currency Exchange](docs/screenshots/currency.jpg) | ![Task Manager](docs/screenshots/tasks.jpg) |

| Command Palette | Focus Mode |
| --- | --- |
| ![Command palette](docs/screenshots/command-palette.jpg) | ![Focus mode](docs/screenshots/focus.jpg) |

![OrbitDesk landing page](docs/screenshots/landing.jpg)

> All screenshots are desktop dark-mode captures (1440px, normal view) from the running app, signed in through the one-click **Try the live demo** flow and regenerated with `npm run screenshots`. **[Browse the full desktop screenshot gallery →](docs/screenshots/README.md)** for meeting planner close-up, task timezone picker, task details, notification preferences, sync status, loader and more.

## ✨ Features

- **Zero-friction live demo** - the landing and login screens have a **"Try the live demo"** button that opens a pre-seeded workspace (`demo@orbitdesk.app` / `OrbitDeskDemo!2026`) in one click. Each demo entry holds back the session until the demo-only reset RPC and local demo cache/outbox cleanup finish, so visitors never fetch pre-reset rows or inherit the previous visitor's edits; a slim banner reminds visitors it's temporary and to create an account to keep their own data.

- **World clocks that are actually correct** - IANA timezone engine built directly on `Intl.DateTimeFormat` (never locale-string round-trips). DST-aware, half-hour/45-minute zones, date-line crossings, GMT offsets (`GMT+0`, `GMT+5:30`), relative deltas ("3h behind you"), and honest 09:00-17:00 working-hours status. Home clock rows scale fluidly on narrow screens so `HH:MM:SS` + AM/PM stay inside their cards. The city picker searches a lazy-loaded global city index plus country/zone/timezone-name/abbreviation/offset matching (so e.g. Cincinnati, Ohio resolves to Eastern Time/`America/New_York`) and supports an optional custom display name. Each saved place has its own UUID, so different places sharing a timezone can be tracked independently (e.g. **Lagos and Abeokuta** both use `Africa/Lagos`); only an identical saved label + timezone is blocked, and a custom display name lets you track two entries for the same place. Pin up to **two saved places** to feature them on the Home widget: pinned and current-city cards share the inverted white treatment, pinned cards carry a pin badge, the limit counts places (same-zone places can both be pinned), and it is enforced in the UI and by a Postgres trigger. Pin changes sync through Supabase + the offline city outbox (existing accounts were backfilled with their first two saved cities).
- **Meeting planner** - on the World Clock page, a DST-aware planner computes shared 09:00-17:00 working hours across every unique timezone you track (15-minute resolution; places sharing a timezone are counted once) and shows them on your own clock. When everyone fits, shared windows are shown as green pills; when a far-away city doesn't fit, it ranks the best compromise windows (e.g. 3 of 4 cities, 15:00-17:00) and shows each excluded city's local time. A coverage strip darkens as more cities are available, clicking a compromise window highlights it across all timeline bars, and a collapsible pairwise list shows how every pair overlaps (longest first).
- **Global task manager with push reminders & calendar export** - Every task stores a canonical UTC deadline (`due_at`) plus the IANA zone it was chosen in (`due_timezone`). The task form has a searchable timezone picker and live preview; cards and details show the deadline in your local time with the original zone reference (e.g. `8:00 PM your time · Set for 2:00 PM EST`). Changing a task's timezone while editing converts the date/time to keep the same instant, while `Today`/`Upcoming`/`Overdue` filters follow your local calendar day. Single tasks (from details) and all dated tasks (from Task Manager) export as RFC 5545 `.ics` files with UTC events and optional reminders. Offline edits go through an ordered per-user outbox. Due reminders are delivered by a `pg_cron → pg_net → Edge Function → Web Push` pipeline.
- **Focus mode ("your own world")** - a full-screen `/focus` workspace with no sidebar: choose **15 / 25 / 50 min** presets or a custom 1-180 minute duration (remembered across visits), run a countdown in fixed-slot `ClockTime` digits, and control your music (play/pause/next + current track) right there. `Escape` or "Back to dashboard" returns; no data is stored from focus sessions.
- **Command palette** - press `Ctrl/⌘+K` (or click **Search** in the dashboard header) to jump between pages, find tasks by title/description/client/project and open their details, start Focus mode, or toggle the theme. Full keyboard navigation (`↑` `↓` `Enter` `Esc`), grouped results, and combobox/listbox accessibility; closing the palette with `Esc` does not also unpin the sidebar.
- **Multi-currency finance tracker** - Each transaction keeps its own original currency; totals, charts and rows convert into your chosen display currency from the same shared USD-based rate snapshot as the Currency Exchange converter, with a visible "rates as of" timestamp. Missing rates are named rather than silently mislabelled. A **Monthly insights** card summarises net cash flow, savings rate, top spending category and largest expense for the selected month, matching the summary totals and respecting the balance-hide toggle.
- **Portable data export** - "Export my data (.zip)" in the command palette bundles `profile.json`, `preferences.json`, `tasks.json`, `transactions.json`, `cities.json` and `tasks.ics` into a valid ZIP using a dependency-free TypeScript archive writer.
- **Offline outbox + sync-status chip** - Tasks, finance transactions and cities each use an ordered, user-scoped IndexedDB outbox (auto-increment keys; later operations for an entity wait when an earlier one fails). A header chip aggregates them into one sync status: `Synced`, `N pending` or `Syncing…` with a portaled popover showing per-area counts, oldest change and a manual **Sync now** action; the existing Offline/Back Online pill stays the single connectivity indicator. Queue changes broadcast an event so the chip updates immediately, and offline work flushes automatically when connectivity returns. Online/offline ordering is normalized per area (cities by `created_at`, tasks by due deadline descending, transactions chronologically) so cards never reshuffle when the connection drops.
- **Notification preferences** - a command palette action opens a modal showing browser push status, a push enable/disable switch (single explicit permission flow; turning it off unsubscribes this browser and removes its subscription) and reminder lead-time presets (At due time, 5, 15, 30 min, 1 hour). Preferences persist in `notification_preferences` (owner-only RLS), cache for offline viewing, and the push scheduler honours `push_enabled` + `lead_minutes`.
- **Fiat & crypto converter** — Live fiat conversion (exchangerate-api) from one shared app-wide USD rate table so Converter and Finance always agree, low-value rate precision for currencies like NGN, real ECB historical daily rates via Frankfurter, and CoinGecko crypto prices/history with caching and retry/backoff.
- **Offline-first PWA** — Installable, service-worker precache, offline fallback, IndexedDB caches per domain, ordered sync outboxes with automatic retry, and error-boundary protection.
- **Security** — Supabase Auth (email + Google/GitHub OAuth), row-level security on every table with owner-only policies, `SECURITY DEFINER` RPCs with least-privilege grants, shared-secret-guarded Edge Function, and secrets in Vault (never in the repo).

## 🏗 Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (React 19 + Vite PWA)"]
    UI[React screens & contexts]
    IDB[(IndexedDB caches + ordered outboxes)]
    SW[Service Worker<br/>precache · runtime audio cache · push handler]
    UI <--> IDB
    UI <--> SW
  end

  subgraph Supabase["Supabase"]
    AUTH[Auth]
    DB[(Postgres + RLS<br/>cities · tasks · transactions · push_subscriptions)]
    RPC[RPCs<br/>register_push_subscription<br/>get_tasks_needing_notification<br/>dispatch_push_notifications]
    CRON[pg_cron */2 min]
    VAULT[Vault: cron_secret]
    FN[Edge Function<br/>send-push-notifications]
    DB --- RPC
    CRON --> RPC
    VAULT --> RPC
    RPC --> FN
    AUTH --- DB
  end

  UI <--> AUTH
  UI <--> DB
  UI <--> RPC
  FN --> PUSH[Web Push services]
  PUSH --> SW

  UI --> FX[exchangerate-api / Frankfurter / CoinGecko]
```

## 🛠 Tech Stack

- **React 19 + TypeScript + Vite 7**
- **Tailwind CSS v4** (self-hosted Satoshi font, dark/light themes)
- **Supabase** — Auth, Postgres + RLS, RPC, Edge Functions (Deno), `pg_cron`, `pg_net`, Vault
- **IndexedDB (`idb`)** — offline caches and ordered sync outboxes
- **Zod** — form validation
- **Recharts** — finance & crypto charts
- **vite-plugin-pwa + Workbox** — service worker, precache, runtime caching, push notifications
- **Vitest** - 169 unit tests across timezone, overlap/meeting planner, rates, city place identity/pinning/ordering, dates, tasks, iCalendar, finance insights, transaction queue validation, reconnect retry, ZIP export, notification preferences, outbox summaries, ordering, currency, shared FX cache/cross-rates, timezone city/country search, floating dropdown positioning, clock rendering and the Open Graph metadata contract
- **GitHub Actions** — lint, typecheck, unit tests, production build

## 🧠 Engineering notes

- **Timezone engine (`src/utils/timezone.ts`)** — Pure functions over `Intl.DateTimeFormat`: `getZoneInfo`, `getZoneOffsetMinutes`, `getRelativeLabel`, `getCityLabel`, `getZoneAbbreviation`, `getTimeZoneLongName`, `getTimeZoneList`, `zonedWallTimeToUtc`. The world clock uses a single tick (paused when the tab is hidden) and derives every zone's view model with `useMemo`. Clock digits render through `ClockTime`: each digit sits in a fixed `1ch` cell using Satoshi's proportional glyphs, so ticking never shifts layout and the "1" doesn't fall back to a monospace-looking alternate.
- **City/country timezone search (`src/utils/timezoneSearch.ts`)** — Shared by the World Clock add-city modal and task timezone picker. Matches cities/regions from a lazy-loaded `public/data/city-timezones.json` index (cached by the service worker on first picker open), canonical IANA country→zone mappings, long timezone names, abbreviations and exact GMT/UTC offsets (so `UTC+1` never matches `UTC+11`). Multi-zone countries collapse equivalent zones to the most populous representative; World Clock stores a friendly display label separate from the IANA zone; offline without the city cache still searches countries/zones/timezone names.
- **Saved place identity (`src/utils/cityPlaces.ts`)** — A saved place is identified by its UUID, not its IANA timezone. `cities` rows are inserted, pinned and deleted by `id`; the IndexedDB city cache is keyed by `id` (v3 migration preserves and re-keys v2 timezone-keyed rows) and outbox operations carry `cityId` with a timezone fallback for legacy queued/cached rows. Duplicate detection compares only normalized saved labels + zone (ignoring the current city), and the meeting planner dedupes by timezone so same-zone places share one availability row.
- **Finance ordering** — Transactions sort newest calendar date first, then by each row's stored time. Editing a transaction preserves its original time (only new rows use the current time), so changing a date no longer reorders entries by the moment they were edited.
- **Finance deletion (`src/utils/transactionQueue.ts`)** — Delete targets live in local list state, separate from the edit modal's shared target, so closing/resetting the edit form can never blank the delete target. Deletes validate their transaction ID before touching state/cache/network, and the transaction outbox drops malformed legacy operations (such as undefined-id deletes) instead of retrying forever or blocking the sync chip.
- **Deadlines & reminders** - `due_at timestamptz` + `due_timezone text` are authoritative; legacy `date`/`time` text columns stay in sync for display. `get_tasks_needing_notification()` runs against `due_at`, honours each user's `notification_preferences` (`push_enabled`, `lead_minutes`), is executable only by `service_role`, and marks `notification_sent` only when at least one push actually succeeds.
- **Offline sync** - Tasks, transactions and cities each keep an IndexedDB cache plus an ordered, user-scoped outbox (auto-increment keys / per-entity blocking). Entries are processed in insertion order and broadcast outbox-changed events; the unified sync-status chip in the dashboard header shows aggregated pending counts and offers a manual Sync now. Failed online writes fall back to the outbox with a toast instead of being swallowed. Online refreshes retry once briefly on reconnect; if the server is still unreachable they fall back to the cached copy silently (console warnings only), with connectivity communicated by the Offline/Back Online pill.
- **Multi-currency ledger** — Transactions store `amount` + ISO `currency`; the display currency is a reporting lens. A single USD-based rate table (`1 USD = rates[code] code`, `localStorage`-cached for 10 minutes + offline fallback, refreshed on focus/reconnect) powers both the Converter and Finance via one helper: `rate(from → to) = rates[to] / rates[from]`. This keeps cross-rates reciprocal and makes the same amount/pair produce identical Converter and Finance results. Legacy rows with a missing currency are normalized to `NGN` across server reads, IndexedDB cache/outbox writes and Finance conversion; the database also backfills NULLs and enforces `DEFAULT 'NGN'` + a fill trigger + `NOT NULL` so old clients can no longer create currency-less rows.
- **Push pipeline** — `pg_cron` runs every 2 minutes → `dispatch_push_notifications()` reads `cron_secret` from Vault and POSTs via `pg_net` with `x-cron-secret` + public anon JWT → Edge Function (v14) verifies the secret, groups subscriptions per task, delivers via `web-push`, cleans up 404/410 endpoints, and marks delivered tasks as sent. Until `cron_secret` exists in Vault the dispatcher is a safe no-op.
- **Database security** — Owner-only RLS policies using `(select auth.uid())` on `cities`, `tasks`, `transactions`; `push_subscriptions` is readable only by its owner and reassigned on shared browsers through `register_push_subscription()` (never direct table upserts). Duplicate indexes removed, FK indexes added, `search_path` pinned on functions, `anon` execute revoked from SECURITY DEFINER RPCs.

## 🚀 Getting started

### Prerequisites

- Node.js 20+ and npm
- A Supabase project (hosted or local CLI)
- Web Push VAPID keys (for notifications)

### 1. Clone & install

```bash
git clone https://github.com/Pappyjay23/OrbitDesk.git
cd OrbitDesk
npm install
```

### 2. Environment

Copy `.env.example` to `.env` and fill in:

```bash
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_VAPID_PUBLIC_KEY=your_web_push_vapid_public_key
```

### 3. Database

The schema is versioned in [`supabase/migrations/`](supabase/migrations) (applied in filename order):

| Migration | Purpose |
|---|---|
| `20261221000000_baseline_schema.sql` | Squashed baseline: tables, constraints, RLS flags and the `updated_at` trigger (idempotent; bootstraps fresh databases) |
| `20261221164130_tasks_due_at_timezone.sql` | Canonical `due_at` + `due_timezone` deadline columns, backfill, partial reminder index |
| `20261221164131_transactions_currency.sql` | Per-transaction `currency` column + ISO code check |
| `20261221165049_backfill_legacy_transaction_currency.sql` | Backfill legacy transactions to `NGN` |
| `20261221192427_harden_rls_push_and_reminder_rpc.sql` | Owner-only RLS, `register_push_subscription` RPC, rebuilt reminder RPC, index/search_path cleanup |
| `20261221192504_lockdown_push_rpc_grants.sql` | Revoke anon/public execute from SECURITY DEFINER RPCs |
| `20261221192913_push_notification_scheduler.sql` | `pg_cron` job + Vault-backed `dispatch_push_notifications()` |
| `20261222133000_pin_cities.sql` | `cities.pinned`, backfill first two cities, max-2 trigger |
| `20261222160000_notification_preferences.sql` | Per-user push toggle + lead time, `get_tasks_needing_notification()` honours them |
| `20261223120000_backfill_and_guard_transaction_currency.sql` | Re-backfill remaining NULL transaction currencies to `NGN`; add `DEFAULT` + fill trigger + `NOT NULL` so old clients can't create NULL currencies |
| `20261223130000_allow_multiple_cities_per_timezone.sql` | Drop `unique_user_city` so saved places sharing a timezone (e.g. Lagos + Abeokuta) are independent UUID rows; add user/created_at index |
| `20261226120000_reset_demo_workspace.sql` | Demo-only `reset_demo_workspace()` RPC + shared internal seeder so each live-demo entry starts from fresh sample data (cities, transactions, tasks, preferences, push subscriptions) |

Apply them with the Supabase CLI (`npx supabase link --project-ref <ref>` then `npx supabase db push`) or paste each file into the Dashboard SQL editor in order. The baseline migration builds the full schema from zero, so a fresh local stack can be created with `npx supabase start && npx supabase db reset`.

**Demo data (optional):** run [`supabase/seed.sql`](supabase/seed.sql) to create a demo account with sample cities, multi-currency transactions and timezone-aware tasks:

```
Email:    demo@orbitdesk.app
Password: OrbitDeskDemo!2026
```

Every **Try the live demo** entry calls `reset_demo_workspace()` after signing in, which replaces the shared demo account's content with this seed (relative to the current date). Simultaneous visitors share that single showcase workspace; create a real account to keep persistent data.

### 4. Edge Function & scheduler

```bash
npx supabase functions deploy send-push-notifications --project-ref <ref>
```

Function secrets (Dashboard → Edge Functions → Secrets):

| Secret | Purpose |
|---|---|
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Web Push signing keys (public one also goes in `.env`) |
| `VAPID_SUBJECT` | Contact string, e.g. `mailto:you@example.com` |
| `SUPABASE_SERVICE_ROLE_KEY` | Injected automatically by Supabase |
| `CRON_SECRET` | Shared secret required in `x-cron-secret` for function calls |

Arm the 2-minute scheduler by storing the same secret in Vault (SQL editor):

```sql
select vault.create_secret('<CRON_SECRET value>', 'cron_secret',
  'Shared secret for the push notification scheduler');
```

The Edge Function is deployed with `verify_jwt = true`; the scheduler passes the public anon JWT plus the Vault secret.

### 5. Run

```bash
npm run dev       # http://localhost:5173
npm run build     # typecheck + production build
npm run preview   # serve the production build
```

## 🧪 Scripts & testing

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | `tsc -b` + production bundle |
| `npm run lint` | ESLint (0 errors, 0 warnings) |
| `npm run typecheck` | `tsc --noEmit -p tsconfig.app.json` |
| `npm test` | Vitest unit suite (169 tests: timezone, overlap/meeting planner, rates, city place identity/pinning/ordering, dates, tasks, iCalendar, finance insights, transaction queue validation, reconnect retry, ZIP export, notification preferences, outbox, ordering, currency, shared FX cache/cross-rates, timezone city/country search, floating dropdown positioning, ClockTime, Open Graph metadata contract) |
| `npm run test:watch` | Vitest watch mode |
| `npm run check:og` | Fetch production as a WhatsApp crawler and verify the Open Graph/Twitter tags, absolute URLs, and that `og:image` returns `200`, `image/*`, valid 1200×630 dimensions and is under WhatsApp's 600 KB limit. Override the target with `-- --url <url>` or `OG_CHECK_URL`. |
| `npm run test:e2e` | Playwright smoke suite against `npm run preview` + the seeded demo account (20 tests: auth guard, one-click demo, demo reset on re-entry, focus mode, responsive currency/tablet header, floating dropdown placement, finance transaction deletion + sync, timezone city search, meeting planner, home clock small-screen fit, reconnect silent fallback, multiple places in one timezone, pinning cities, task timezones + .ics export, command palette, notification preferences, offline outbox + sync chip, offline ordering, fixed-slot clock stability, sidebar overlay/pin). Uses installed Google Chrome by default; override with `PLAYWRIGHT_CHANNEL=msedge`, or `PLAYWRIGHT_CHANNEL=chromium` after `npx playwright install chromium`. |
| `npm run preview` | Preview built app |
| `npm run screenshots` | Build, start preview on port 4174, sign into the seeded demo and regenerate the full desktop dark-mode gallery in `docs/screenshots/`, the landing hero dashboard preview (`public/landing.jpg`) and the 1200×630 Open Graph card (`public/og-image.jpg`) (restores temporary state; uses Chrome via Playwright) |

CI (`.github/workflows/ci.yml`) runs install → lint → typecheck → unit tests → build on every PR and push to `main`. An opt-in `e2e` job runs the Playwright suite when the repository variable `E2E_ENABLED=true` and the `VITE_SUPABASE_*` secrets are configured.

### Link previews (Open Graph)

`index.html` defines absolute production Open Graph/Twitter tags pointing at `https://orbit-desk-vp.vercel.app/og-image.jpg`. `tests/unit/ogMetadata.test.ts` guards the metadata contract in `npm test` / CI (required tags, absolute production URLs, existing 1200×630 JPEG under WhatsApp's 600 KB limit).

When changing the share card:

1. Ship the new image under a **new filename** (for example `og-image-v2.jpg`) and update `index.html` (and `scripts/capture-screenshots.mjs` if the script generates it). Keep the old file online so already-shared links keep working.
2. Update the constants in `tests/unit/ogMetadata.test.ts` and run `npm test`.
3. After deploying, run `npm run check:og` and inspect the Vercel deployment's **Open Graph** tab or Facebook Sharing Debugger.
4. Test on a phone with a URL that has never been shared: messaging platforms cache previews per URL, and messages that were already sent never update. A `?v=2` query string can still hit cache when `og:url` is unchanged, so use a fresh path/canonical for verification.

## 📁 Project structure

```
src/
  api/            axios clients + endpoint wrappers (FX, crypto, history)
  components/     UI, modals, Dashboard widgets, ErrorBoundary, ui primitives
  context/        Auth, Theme, FxRates, WorldClock, Currency, Crypto, Finance, TaskManager, MusicPlayer
  screens/        Landing, Login, SignUp, Dashboard pages, Offline, NotFound
  utils/          timezone.ts, timezoneSearch.ts, overlap.ts, rates.ts, cityPlaces.ts, cityPins.ts, cityOrder.ts, tasks.ts, ics.ts, financeInsights.ts, transactionQueue.ts, retryOnlineFetch.ts, zip.ts, dataExport.ts, notificationPreferences.ts, outbox.ts, outboxEvents.ts, currency.ts, fxRates.ts, cityTimezoneIndex.ts, indexedDb/*, supabase/*, pushNotifications.ts
  data/           countryTimeZones.ts (generated IANA country -> zones)
  scripts/        capture-screenshots.mjs (regenerates docs/screenshots/), check-og.mjs (live OG check), generate-timezone-index.mjs (regenerates city/country timezone data)
  public/data/    city-timezones.json (lazy global city index)
  docs/           screenshots/ (full gallery + gallery README)
supabase/
  functions/send-push-notifications/   Edge Function (v14)
  migrations/                          versioned SQL migrations
tests/unit/                            Vitest suites
```

## 🗺 Roadmap / known limitations

- Generated Supabase TypeScript types replacing hand-written row casts
- Transaction-date FX conversion option (currently totals convert at the latest shared USD rate, clearly timestamped)
- Historical fiat chart is limited to ECB reference currencies (~30 majors, business days) — NGN pairs show an explanatory empty state
- Generated Supabase types replacing hand-written row casts

## 📍 Data attribution

- `public/data/city-timezones.json` is generated from [`city-timezones`](https://github.com/kevinroberts/city-timezones) v1.3.4 (MIT, © Kevin Roberts) by `node scripts/generate-timezone-index.mjs`.
- `src/data/countryTimeZones.ts` uses country/timezone mappings from the public-domain IANA Time Zone Database (`zone1970.tab`, `zone.tab`).

## ✍ Credits

Implementation by [@Pappyjay23](https://github.com/Pappyjay23).
