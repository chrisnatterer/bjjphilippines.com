# KMA Fitness & Martial Arts Website

Static website for KMA Fitness & Martial Arts (bjjphilippines.com) — a BJJ gym in Makati, Philippines, part of the Team Fabricio BJJ family.

## Tech Stack
- Static HTML + Tailwind CSS (via CDN)
- **Dark theme, shared files** (all pages except the homepage, which has its own inline CSS):
  - `js/tw-config.js` holds the Tailwind palette and fonts (Archivo, Barlow, Barlow Condensed). The old colour names are kept but now hold dark-theme values: `text-warm-dark` and `text-cream` are light text, `bg-surface` is a dark card, and `border-warm-light` is a hairline.
  - The backgrounds are `bg-ink` (page), `bg-ink-2` (alternate sections) and `bg-night` (deep dark). Use `text-accent` for terracotta text, because `text-terracotta` is too dark on black.
  - `css/site.css` holds the shared nav, mobile menu, footer and typography overrides: uppercase 900-weight h1/h2, condensed labels, sharp corners and dark map embeds.
  - `js/site.js` makes the nav solid on scroll and runs the mobile menu and the fade-up animation.
  - The nav and footer markup is copied into every page, so to change a menu link you edit all pages (and `index.html`).
- No compile step for pages — HTML is served directly. `build.sh` only stamps the commit SHA into footers at deploy time.
- Two pages are generated from Google Sheets by local Python scripts (see **Data sync** below).
- Hosted on Cloudflare Pages (auto-deploys on push to `main`).

## Data sync — ranks, schedule & rates

Three pages are backed by Google Sheets. A GitHub Actions workflow (`.github/workflows/sync-sheets.yml`) runs all three sync scripts **nightly at 19:00 UTC (03:00 Manila)** via a service account, commits as "Sync sheets to site (automated)", and pushes (Cloudflare then deploys). Sheet edits therefore appear on the site within a day; run the scripts locally only when a change should go live immediately. **Before pushing, always `git pull --rebase` — the bot may have pushed since your last fetch.** Cloudflare itself does NOT run the sync (its build only runs `build.sh`).

| Page | Sheet | Script | Data file | Notes |
|------|-------|--------|-----------|-------|
| `/roster/` | KMA Rank Tracker (`1_y3UAStU...`) | `scripts/build_roster.py` | `data/athletes.json` | roster page fetches the JSON client-side |
| `/schedule/` | KMA Class Schedule (`1uGLeVuB3Goy1mCnbU0UgPsadHHI2JqW6ur9HwUIXtP8`) | `scripts/sync_schedule.py` | `data/schedule.json` | sync writes JSON then runs `build_schedule.py`, which regenerates the static grid + mobile list in `schedule/index.html` between `<!-- SCHEDULE:PANELS:* -->` markers — one panel per **location × discipline group**: a location selector (Makati default / Wack Wack, `LOCATIONS`) above the Grappling/Striking tabs (Grappling = bjj/judo, Striking = striking/karate/selfdefence, `GROUPS`). A class is Wack Wack when its sheet title ends in `- Wack Wack` (no Location column; the suffix is stripped for display). The same script regenerates the class list on `/locations/wack-wack/` between `<!-- SCHEDULE:LIST:* -->` markers. Hash links: `/schedule/#wackwack`, `#striking`. |
| `/` (homepage) | — | `build_schedule.py` + `build_rates.py` | `data/schedule.json`, `data/rates.json` | homepage is hand-written HTML (dark Grapple-Street-inspired design, own CSS — **no Tailwind**, unlike the rest of the site) with two generated blocks: `<!-- HOME:SCHEDULE:* -->` (Makati-only week table, Grappling/Striking tabs) and `<!-- HOME:RATES:* -->` (the BJJ price cards + sign-up fee). Both are rebuilt whenever the schedule/rates scripts run; the nightly workflow's `git add` includes `index.html` for this. |
| `/rates/` | KMA Rates (`1f4IUkTTE2Kim4pO5gwore7ZV_fcnM_ghTEpx1c5nNhs`) | `scripts/sync_rates.py` | `data/rates.json` | one sheet row = one price card (cols Section/Plan/Description/Price/Popular); sync writes JSON then runs `build_rates.py`, which regenerates the pricing sections in `rates/index.html` between `<!-- RATES:START/END -->` markers. Shared with gym account `bjjfp.com@gmail.com` (editor). Service-account email for sharing new sheets: `kma-sheet-sync@globalisationguideorg.iam.gserviceaccount.com` |
| `/ranks/{black,brown,purple}-belt/` | KMA Rank Tracker (same as roster) | `scripts/build_ranks.py` | reads `data/athletes.json` | generated from the roster data — no separate sheet. Groups people by current sub-rank (degrees / stripes), rebuilds each page between `<!-- RANKS:START/END -->` markers. Runs **after** `build_roster.py` in the nightly job (needs the fresh athletes.json). Section structure (kicker/badge/order) lives in `build_ranks.py` `BELTS`; only black/brown/purple are generated here (white/blue still hand-maintained). |
| `/ranks/juniors/` | KMA Rank Tracker **Juniors** tab | `scripts/build_juniors.py` | reads the sheet directly | separate data model (one row per kid: Name / Current Belt / Stripes / Notes). Groups by belt (Green→Orange→Yellow→White) between `<!-- RANKS:START/END -->` markers. Reads the sheet directly (needs the service account in CI), so it's its own nightly step. |

All scripts read their sheet via `scripts/sheets.py` (service account in CI, `gws` CLI locally — pinned path `/opt/homebrew/Cellar/googleworkspace-cli/<ver>/bin/gws`, auth in system keyring; update the `GWS` constant if a brew upgrade changes the version). Manual workflow: run script → `git add data/ schedule/ rates/` → commit → push → Cloudflare deploys. Full owner-facing docs in `README.md`.

### Belt pages (generated from the Rank Tracker)
`/ranks/black|brown|purple-belt/` are generated by `build_ranks.py` from `data/athletes.json` — **the sheet is the single source of truth**: whoever is at that belt in the tracker appears on the page, with promotion history built from the dated columns. Grouped by current sub-rank (black → degrees, brown/purple → stripes). **Gotcha:** a person with a rank but **no promotion date** (legacy name-only entries) must have their rank **typed into column D as text** — the D formula only derives a rank from dated columns, so a date-less row otherwise has a blank Current Rank and `build_roster` skips it (they'd vanish from both the roster and their belt page). The **juniors** page is generated too, from the Rank Tracker's **Juniors** tab (`scripts/build_juniors.py`, its own model: Name/Current Belt/Stripes). White & blue pages are still hand-maintained (large sheet-vs-page gaps not yet reconciled). Known open item: possible duplicate **Christopher Galeao** (Black 2026-06-30, in the promotions log) vs **Christopher Gallego** (Black 2024-06-01, no log entry) — both currently render; confirm with the gym whether they're one person.

### Adding a new sport to the Rates page
Section structure (kicker, heading, `/programs/<slug>/` link, order, background) lives in `scripts/build_rates.py` `SECTIONS`, not the sheet. To add a sport: (1) add an entry to `SECTIONS`, (2) add the value to the sheet's **Section** dropdown (`setDataValidation` on the Rates tab, gid `2022712725`, col A / index 0 — same `gws batchUpdate` pattern as the schedule Type dropdown below), (3) ensure a `/programs/<slug>/` page exists. Everyday price/plan edits are sheet-only. "Membership" is a special full-width card handled separately in `build_rates.py`.

### Adding a new class type (e.g. Karate, Self Defence)
The Schedule tab's **Type** column (E) is a **strict dropdown** — a coach can't type a value that isn't in the list ("it won't let me add" = this). A new type must be added in **two** places:
1. **Sheet dropdown** (so coaches can select it): the `gws` CLI writes, not just reads. `gws sheets spreadsheets batchUpdate --params '{"spreadsheetId":"1uGLeVuB3Goy1mCnbU0UgPsadHHI2JqW6ur9HwUIXtP8"}' --json '{"requests":[{"setDataValidation":{"range":{"sheetId":1519555663,"startRowIndex":1,"endRowIndex":1000,"startColumnIndex":4,"endColumnIndex":5},"rule":{"condition":{"type":"ONE_OF_LIST","values":[…full list…]},"showCustomUi":true,"strict":true}}}]}'` (Schedule tab gid = `1519555663`; `--params` = query params, `--json` = body).
2. **`scripts/sync_schedule.py`** (so it renders right, not silently defaulted to BJJ): add the lower-cased label to `TYPE_MAP` and a `TYPES[key]` entry (legend + Tailwind colour classes; CDN JIT generates any hue).
3. **`scripts/build_schedule.py` `GROUPS`**: add the key to the Grappling or Striking tab (unlisted keys fall into Grappling).

## Trial sign-ups (`/start/`)
Every "Start training" / "Book a first class" / homepage "Sign up" button points to `/start/` (the homepage price-card links come from `build_rates.py`).
- **Picking a class:** `js/start.js` lists the beginner sessions for the next 14 days from `data/schedule.json`. A beginner class is one whose title contains "beginner" or "fundamental", excluding kids classes. Location uses the same `- Wack Wack` title rule as the schedule.
- **Details form:** name, phone and email, plus a hidden honeypot field to catch bots.
- **Sending the sign-up:** the form POSTs to the Cloudflare Pages Function `functions/api/register.js`. It re-validates the class against `schedule.json` and appends a row to the **KMA Trial Sign-ups** sheet (`1xmC6xFMVFSiM_GUfaFIdd_jyHCnNcCy6ZHwRamSZgB0`, tab `Sign-ups`, Status dropdown in col K).
- **Google access:** it signs in as the `kma-sheet-sync` service account. Its JSON key lives in the Pages secret `GOOGLE_SERVICE_ACCOUNT_JSON`, which is set in the Cloudflare dashboard (the local `CLOUDFLARE_API_TOKEN` has no Pages permission).
- **Local test:** preview config `pages` (`wrangler pages dev`, port 8788) with a gitignored `.dev.vars`.
- **Not built yet:** confirmation/reminder emails and the coach notification.

## Structure
- `/ranks/` — Belt rank pages (white, blue, purple, brown, black, juniors)
- `/coaches/` — Coach profiles
- `/schedule/` — Class schedule
- `/about/`, `/contact/` — Info pages
- `/images/` — Photos

## Rank Tracker Spreadsheet

All athlete rank data is also maintained in a Google Sheet:

**https://docs.google.com/spreadsheets/d/1_y3UAStU_j6pN9-pCY29ESz4Aogz0LCNtAYGOl-KZEM/edit**

### Adults tab (columns)
| Columns | Content |
|---------|---------|
| A | Full Name |
| B | Location/Affiliation (e.g., Davao, Bicol, XFC Fabricio Butuan) |
| C | Status (Active/Inactive) |
| D-H | White Belt, 1st-4th Stripe |
| I-M | Blue Belt, 1st-4th Stripe |
| N-R | Purple Belt, 1st-4th Stripe |
| S-W | Brown Belt, 1st-4th Stripe |
| X-AD | Black Belt, 1st-6th Degree |
| AE | Current Rank (derived from rightmost filled rank column) |
| AF | Notes |

### Juniors tab (columns)
| Column | Content |
|--------|---------|
| A | Full Name |
| B | Current Belt (Green/Orange/Yellow) |
| C | Stripes |
| D | Notes |

### Data notes
- Initially populated 2026-04-03 by parsing the HTML rank pages
- Date formats are inconsistent (carried over from the website) — mix of "June 23", "June 2023", "October 6, 2024"
- The spreadsheet is the intended source of truth going forward; the website rank pages may be regenerated from it
- Sync mechanism is documented under **Data sync** above (manual `python3 scripts/build_roster.py` → commit → push)
