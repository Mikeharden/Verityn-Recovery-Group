# Verityn Recovery Group — donation recovery scam (classroom)

A static site that stages an **advance-fee recovery scam** aimed at
political donors, for a classroom. The firm is invented for the case; there is no
live service, no real money, no real data.

## Run it (static, no server)

Double-click `index.html`. No server, no build step, no install, no network.

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Run it (local API + admin)

A local dev server is included for testing the auth + admin flow.

```sh
npm install
SQLITE_PATH=/path/to/test.db PORT=3112 node server.mjs
# then open http://localhost:3112
```

### Shared persistent storage (Vercel)

The local server uses SQLite. On Vercel, set these environment variables so
accounts and dashboard edits persist across instances and redeploys:

- `SUPABASE_URL` — your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — service role key (server-side only)
- `ALLOWED_ORIGINS` (optional) — comma-separated hostnames allowed to call the API;
  by default same-origin and localhost are allowed

Apply `supabase/migrations/001_init.sql` in the Supabase SQL editor (or with
`supabase db push`) before using the API. `GET /api/health` reports
`"durable": true` once Supabase is connected.

Endpoints:
- `POST /api/auth/signup` — create first account (owner) or a friend (member)
- `POST /api/auth/login` / `POST /api/auth/logout`
- `GET /api/auth/me` — current session user
- `GET /api/case` — own dashboard config (friends see only their own)
- `GET /api/case?userId=...` — owner/admin can view any friend's config
- `GET /api/admin?action=users` — list users + defaults (owner only)
- `POST /api/admin?action=create-user`, `save-case`, `reset-password`, `delete-user` (owner only)
- `GET /api/health`

## Pages

| File | What it does |
| --- | --- |
| `index.html` | Gilded pitch, four-field case card, stats, team imagery, testimonials, community alert |
| `about.html` | Firm story, invented team and timeline |
| `services.html` | Process, fraud types, case card, fee contradiction |
| `contact.html` | Practice intake form → STOP panel explaining what it harvests |
| `faq.html` | Searchable FAQ in four groups |
| `portal.html` | Sign in with your account → personal dashboard (read-only) |
| `admin.html` | Owner control panel: list friends, edit each friend's dashboard figures/text |
| `notes.html` | Lesson script, donor-targeting case study, safety notes, glossary |

Shared: `styles.css` (design system + print rules), `app.js`, `portal.js` (portal
auth + rendering), `admin.html` (inline admin client).

## Design

Graphite dark with cream-yellow accents. The marketing pages borrow the visual
language of a real recovery firm — full-bleed hero, team photography, partner
chips, testimonials, a reported-scammer card — while the portal reuses the
sidebar-and-stat-card layout of a case dashboard.

The three directions considered are preserved in `design-demos/` (open
`design-demos/index.html` to compare).

## The four dashboard fields

Case file no. · Recovery total · Total capital listed · Release fee

Each sits in a ledger-style card inside the portal. "Pay release fee" is
deliberately inert — there is no payment form or payment path anywhere in the
project.

## Interactive behaviour

- The Contact form is a prop: `app.js` never reads its fields. Pressing the
  button hides the form and shows the STOP panel; "Back to the form" restores it.
- The portal login requires real credentials; dashboard data comes from the
  signed-in user's own case record. Friends cannot edit anything themselves.
- The admin (owner) can edit any friend's dashboard config via `admin.html`.
- The dashboard sidebar collapses behind a hamburger on small screens.
- "Pay release fee" has no handler; there is no payment path.
- The FAQ search filters all questions locally, announces the match count
  through `aria-live`, and shows an empty state. No network call.

## Scenario

The victims in this exercise are Republican donors defrauded by a fake PAC,
because that is the case chosen for the class. The mechanism is not
partisan: recovery scammers work from lists of recent losses on both sides, and
from public campaign-finance filings that name every donor. The notes page covers
this, including a caution against turning the lesson into mockery of victims.

## What is deliberately absent

No real service, no real money, no real data. All figures are practice data,
every contact address uses reserved `.example`/`555` values, and every page
carries `robots: noindex`.

Please keep it that way if you reuse it. Do not attach this site to a real
company's name or deploy it as a live service.
