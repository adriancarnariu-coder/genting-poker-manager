# Genting Poker Manager - Day 2 Leaderboard

Browser app for Genting Casino Stratford poker staff. It imports the Day 1 Entries / Re-Entries Excel reports, lets
staff check the qualified players and exports the Day 2 leaderboard as JPEG images for Instagram or display.
Player files, records and images stay in the browser; nothing is uploaded to a server.

Coding agents: read [`AGENTS.md`](AGENTS.md) first, then [`docs/DAY_2_LEADERBOARD_CONTEXT.md`](docs/DAY_2_LEADERBOARD_CONTEXT.md).

## Current version

| What | Value |
|---|---|
| App version in `dist/` | V55 · `2026.12.01-1647-819ea3d902` (compact interface and visual logo library; see `docs/HANDOVER.md`) |
| Branch | `claude/v53-nov30-local` (pull request #12 into `test/v49-netlify`, open, not merged) |
| Live site | https://genting-poker-manager-adrian.netlify.app (private V53, manual deploy of 2026-11-30 20:49 UTC) |

The live site is **not** connected to GitHub: it was uploaded from the owner's laptop. A push or a merge does not
change it. The V53 restore point is tag `v53-restore` at `f223be7`.

## Features

- **Tournament details:** series presets; name, date, 24-hour time picker, tournament day (default "Day 2");
  structure single flight (with flight name) or multiple flights 1A-1H; places paid, Day 2 big blind, prize pool,
  guarantee, 1st place, min cash, Day 2 start.
- **Logos and colours:** tournament logo per series or per date; two header logo slots (left / right, size 50-150 %,
  swap, logo library); background colours from the left, right or both logos, or manual colours, changing by day.
- **Import:** several .xls / .xlsx files at once (Entries and Re-Entries, also HTML/XML reports named .xls), drag and
  drop on a computer, replace / remove with 30-second undo. Files without a Flight column and custom flight names are
  accepted.
- **Review:** staff table with filters, presentation mode, duplicate groups that block the export until resolved,
  country recognition (249 ISO 3166-1 entries plus England, Scotland, Wales, Northern Ireland) with local SVG flags
  and a manual choice for unknown values.
- **Keeping work:** tournament history in the browser, session backup file to move to another device.
- **Export:** Instagram post 1080 x 1080 (default), Story 1080 x 1920, Full leaderboard. Multi-page export with
  PREVIOUS / NEXT and DOWNLOAD ALL PAGES; download, share and manual save.
- **JPEG content:** two header logos, tournament name, day line, date / time / qualified; PRIZE POOL pill (loading mark
  while provisional, topped up to the guarantee when final); `CHIP COUNTS SO FAR · N flights remaining` or
  `FINAL CHIP COUNTS`; `PAGE X OF Y`; red rule; columns rank (medals for 1-3), flag, PLAYER, FLIGHT, BB (only with a
  Day 2 big blind), exact CHIPS; chip leader highlighted; Responsible Gambling band.
- **Pagination:** players shared evenly over the fewest pages - up to 20 per page for Post and Story, up to 40 for the
  Full leaderboard (e.g. 29 = 15 + 14).
- **Consent:** only GDPR = Y / YES shows a full name, country and flag on the JPEG; everyone else gets initials.
  Initials are pseudonymised, not guaranteed anonymous. The staff view keeps the originals.
- **Updates:** the running version is shown at the top with CHECK FOR UPDATES / UPDATE NOW (see `docs/UPDATES.md`).

## Official Seat Draw (V54)

Import `Table Number` and `Seat Number` with the qualifier workbook, or open **Official Seat Draw (optional)**
to upload and map a separate official workbook after importing qualifiers. Review matching and edit only the
seat data. Select **Seat Draw** or **Generate Both** when all qualified players have valid unique seats.
Choose Compact, Separate columns or Stacked, then sort by Table & Seat, Alphabetical or Chip Count.
Final Chip Counts stays available independently. Project history and session backups retain seat data and settings.

For Multiple Flights, use **Flight completion and prize contributions** to confirm flights without imported
results. Enter a contribution for each completed flight to use the calculated total. An explicit tournament
Prize pool takes precedence. Test with synthetic data and confirm the casino policy before sharing a real Seat Draw.

## Run and check

Node >= 22.12 (CI uses 24).

```
npm ci
npm test                       # 173 tests: 167 pass, 6 skipped (need private real workbooks)
node scripts/verify-build.mjs  # every dist/ file must match docs/version49-manifest.json
npm run build                  # verify-build + compile the authentication functions
npm start                      # local server for regression checks only - UNPROTECTED, never expose it
```

For a private V54 check, run `node server.mjs` from a separate checkout or extracted V54 archive and
open http://127.0.0.1:3001. This starts a loopback-only server with a browser storage origin separate
from Netlify. Node 22.12+ is sufficient to run the app. Use synthetic .xls/.xlsx files.

Real-workbook tests read `GENTING_REAL_FIXTURES` from a folder outside the repository. Never commit real player data.

## Repository layout

- `dist/` - the app (ES modules, no build step; vendored SheetJS and Montserrat in `dist/vendor/`, flags in `dist/flags/`).
- `test/` - Node tests. `docs/` - context, update, countries and authentication guides; `docs/version49-manifest.json`.
- `auth/`, `netlify/functions/`, `scripts/netlify-*.mjs`, `netlify.toml`, `private-publish/` - login-protected
  deployment prepared for a controlled test (see below).
- `desktop-tools/` - copies of the owner's local scripts (version stamp, Netlify publish, local checks); their paths
  assume the owner's Desktop folder layout.

## Deployment

Nothing in this repository deploys automatically, and nothing is published without the owner's approval.

- **Current live site:** updated manually from the owner's laptop with `desktop-tools/publish_netlify.mjs` (run from
  his Desktop project folder). See `AGENTS.md`.
- **Login-protected deployment (prepared, not live):** the repository build `npm run build:netlify` is intentionally
  blocked; only `private-publish/404.html` is public and Netlify Functions serve the app after an Identity login.
  `netlify/functions/gateway.mjs` lists one exact path per `dist/` file. Setup and acceptance checks:
  `docs/AUTHENTICATION-SETUP.md` and `docs/CONTROLLED-NETLIFY-TEST.md`. The Netlify project named there does not
  exist in the owner's current Netlify account (checked 1 Dec 2026).

Function environment values (`APP_ORIGIN`, `ADMIN_USER_ID`, `AUTH_SESSION_KEY`, `TEST_*`) live in Netlify only, never
in this repository.

## History

- **V49** - recovered app (multi-file import, duplicate review, GDPR initials, one JPEG) plus authentication review.
  The original `main` is preserved on `backup/main-before-version-49-2026-11-06`.
- **V50** - audit fixes and tournament branding (logo per tournament, two-logo header).
- **V51** - multi-page export, Post and Story formats, big blinds, places paid, presets, history (PR #10).
- **V52** - cleaner Instagram post: three-line header, status row, FLIGHT column, BB heading (PR #11).
- **V53** - the 30 Nov 2026 version above: country register and SVG flags, flight structure, two logo slots and colour
  source, version stamp and update check, balanced pagination; tests, manifest and gateway adapted (PR #12).

- **V54** - optional official Seat Draw, manual mapping and corrections, poster selection, independent sorting,
  flight completion and contributions, and shared Prize Pool styling in Full Leaderboard.
