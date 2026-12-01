# Handover - V55 Compact UI & Logo Library

Shared progress log for Claude and Codex. Update it after every coherent step (see "Procedure").

## Status (1 Dec 2026)

| Item | State |
|---|---|
| Base | V54 `af70a52` (Seat Draw, flight prize pools); work commit `e858bd3` (structure, untested) |
| Branch | `claude/v53-nov30-local` - PR #12 open, **not merged**; **nothing published to Netlify** (live site is still V53) |
| App version in `dist/` | V55 `2026.12.01-1708-300067848f` (import fix and Seat Draw shortcuts; stamped locally, not published) |
| Page structure in 8 sections (`dist/index.html`) | Done, tested |
| Compact responsive CSS (end of `dist/theme.css`) | Done, tested at 1366, 390 and 360 px (no horizontal scroll) |
| Visual logo library (`dist/app.js`) | Done, tested |
| Automated tests | `npm test`: 175 tests, 169 pass, 6 skipped (real fixtures), 0 fail; `verify-build` passes |
| Excel import error on Windows (V55 TEST, port 3005) | Cause confirmed, fixed, tested (see below) |
| Seat Draw shortcuts (Import Seat Draw Excel, Review Seat Matches, Generate Both Posters) | Done, tested |
| Screenshots | `docs/screenshots/v55/` (Before = V54, After = V55, invented players only) |

### What V55 changes (interface only)
- Panels in this order: 1 Tournament information, 2 Header logos, 3 Background Studio, 4 Tournament data & flight
  management, 5 Official Seat Draw (optional), 6 Poster type & format, 7 Preview & export, 8 History & advanced
  settings (tournament day, 1st place prize, min cash, Day 2 starts). Every V54 id is kept (`test/v55-ui.test.js`).
- Header logos: two symmetric cards (preview, logo name, SELECT FROM LIBRARY, UPLOAD NEW LOGO, REMOVE LOGO, size
  slider with %), SWAP LOGOS between them. The old `.slot-source` selects are kept but hidden.
- Logo library dialog (closed by default): cards with the original thumbnail, name, LEFT / RIGHT badges, search,
  ASSIGN LEFT / ASSIGN RIGHT, RENAME, DELETE (with confirmation), UPLOAD NEW LOGO. Opened from a side, one click
  assigns the logo to that side. Same IndexedDB library as V54 (`logolib:index`, `logolib:item:<sha256>`), duplicates
  detected by SHA-256, original file kept (transparency and quality unchanged).
- No change to `model.js`, the poster design, rendering, prize pool, BB, flights, GDPR, flags, pagination, Seat
  Draw logic, history, backup or Netlify authentication.

### Checked in the browser (Chromium, invented data, local server)
Upload a new logo (saved to the library, duplicate detected), Select from library for left and right, assign from a
card, rename, delete with cancel and with confirm (slot cleared), search, swap, logo size 120 %, colour source
"both" with palette, refresh (logos, names, size and colour source kept), Single / Multiple flight fields, Final Chip
Counts export (1080 x 1080 pages), Seat Draw import and mapping, Seat Draw and Generate Both exports, Table / Seat
display options shown only with valid seat data, tournament history save and reopen (logos and seats restored),
no console errors.

### Not verified
Real phones and tablets (only emulated widths), Safari / iOS, the Netlify deploy (not published), browsers without
`<dialog>` support (a fallback opens the panel without a modal backdrop), very large libraries (> 50 logos).

### Storage limits (document for users)
Logos, presets, history and settings live in the browser storage of one address on one device. They are kept after
refresh, closing the browser and updating the app at the same address. They are **not** shared between browsers,
devices, private windows or different addresses (for example the Netlify site, `127.0.0.1:3003` and
`127.0.0.1:3005` each have their own library). Session backups do not include logo files. Clearing site data deletes
them.

### Next step
Adrian tests the fixed V55 locally (`Desktop\Genting Poker Manager V55 TEST`, http://127.0.0.1:3005). Publishing and merging
need his explicit approval.

## Excel import error "The Excel reader could not load" (1 Dec 2026)

**Confirmed cause.** The page at http://127.0.0.1:3005 was open while the local app server was no longer running. The
launcher server (`server.py` from `Start V55 TEST.bat`) serves every file the moment it is needed; the Excel reader
(`vendor/xlsx.full.min.cjs`, about 950 KB) is only requested when files are imported. With the server stopped, the
Web Worker and the main-thread fallback both fail with `net::ERR_CONNECTION_REFUSED`, and every file shows exactly
"The Excel reader could not load. Check the connection and try again." (0 files imported). Reproduced in headless
Edge on Windows with four synthetic workbooks: launcher running -> 4 files, 20 players; server stopped after the page
had loaded -> identical message for all four files. With the server running, the reader is served with HTTP 200 and
`text/javascript` (`Content-Security-Policy` allows it), the worker imports successfully, the file exists in the
package and no HTML is returned instead of the script. During an earlier check on 1 Dec the assistant started
`server.py` for two seconds; it opened the browser at 127.0.0.1:3005 and then stopped, which can leave exactly
such a tab open.

**Fix.**
- `dist/excel-import.js` + `dist/app.js`: the Excel reader is preloaded when the page is idle, so an import still works
  if the local server stops later (tested: server stopped after load -> 4 files, 20 players imported).
- When the reader really cannot be fetched, the app checks whether anything answers at its address and says
  "The app is not running at this address any more ... Start V55 TEST.bat, then reload this page" instead of the
  generic connection message (unit-tested in `test/v55-ui.test.js`).
- `Start V55 TEST.bat` (Desktop package, copy in `desktop-tools/v55-test-package/`): window title and text ask to keep
  the window open; a message appears when the app stops. Address stays 127.0.0.1:3005 (same logos and history).

## Seat Draw shortcuts (1 Dec 2026)

- **IMPORT SEAT DRAW EXCEL** (marked *Optional*) next to UPLOAD EXCEL FILES opens panel 5 and its file picker. The
  existing import is reused: sheet choice, manual column mapping, match by unique Player ID, otherwise by unique name.
- Summary above panel 5, e.g. "17 of 20 players matched to a valid table and seat · 2 to fix below"; the editor is now
  **Review Seat Matches** (correct table / seat, choose the player, ignore a row, add a missing assignment).
- **GENERATE BOTH POSTERS** next to GENERATE LEADERBOARD selects the existing "Generate Both" option and generates two
  separate sets (Final Chip Counts and Seat Draw). It is enabled only when the seat import is valid and the existing
  export conditions are met. Final Chip Counts works with no seat file or with a faulty one.
- Tested in headless Edge (synthetic data): four files in one selection; Final Chip Counts without seats; faulty seat
  file (one duplicate seat, one missing player) -> 17 of 20, Seat Draw and Generate Both blocked, Final Chip Counts
  works; corrected in Review Seat Matches -> 20 of 20, Generate Both enabled; valid file -> both poster sets generated;
  Compact, Separate columns and Stacked available; no horizontal scroll at 390 px; buttons visible on phone.
  Screenshots: `docs/screenshots/v55/seat_draw_*.png`.

## How to start V55 locally (Windows)
1. Open `Desktop\Genting Poker Manager V55 TEST` and double-click `Start V55 TEST.bat`.
2. Keep the black window open; the browser opens http://127.0.0.1:3005.
3. If the window was closed, start it again and reload the page.

## Procedure (Claude and Codex)

1. Work on `claude/v53-nov30-local`; `git fetch` first. If the remote moved, stop and reconcile; never reset, clean or
   force-push.
2. After each coherent step: update this file (what is done, what is in progress, test state, next step), mark
   anything not yet tested as **UNTESTED**, keep `docs/version49-manifest.json` and `netlify/functions/gateway.mjs`
   in sync with `dist/`, then commit and push the working branch.
3. When the version is tested: run `npm test` and `node scripts/verify-build.mjs`, record the results here, commit and
   push. Never merge PR #12 or publish to Netlify without Adrian's explicit approval.
4. Invented players only in tests and screenshots; no real data, backups, passwords or tokens.
