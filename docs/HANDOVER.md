# Handover - V55 Compact UI & Logo Library

Shared progress log for Claude and Codex. Update it after every coherent step (see "Procedure").

## Status (1 Dec 2026)

| Item | State |
|---|---|
| Base | V54 `af70a52` (Seat Draw, flight prize pools); work commit `e858bd3` (structure, untested) |
| Branch | `claude/v53-nov30-local` - PR #12 open, **not merged**; **nothing published to Netlify** (live site is still V53) |
| App version in `dist/` | **`2026.12.01-2249-788f7c3068`** - release candidate on `claude/project-thread-w35vly` (draft PR #13), stamped with `desktop-tools/stamp_version.mjs`, **not published yet** |
| Page structure in 8 sections (`dist/index.html`) | Done, tested |
| Compact responsive CSS (end of `dist/theme.css`) | Done, tested at 1366, 390 and 360 px (no horizontal scroll) |
| Visual logo library (`dist/app.js`) | Done, tested |
| Automated tests | `npm test`: 192 tests, 186 pass, 6 skipped (real fixtures), 0 fail; `npm run build` and `verify-build` pass; `publish_netlify.mjs --check` passes in the laptop layout |
| Seat Draw flow (preview, single import button, Remove, alignment) | Reproduced, fixed, tested (see below) |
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

## Seat Draw flow fixes (1 Dec 2026, evening)

**1. "29 of 29 ready" but no table / seat in the preview.** Reproduced with 29 invented players: the Seat Draw poster
itself renders TABLE and SEAT correctly (checked in the JPEG pixels; table / seat match the Excel file). After
**Generate Both** the preview always opened on *Final Chip Counts* (the "Preview poster" selector defaulted to it and sat
far from the image), so the screen showed the chip counts poster. Fix: after Generate Both the Seat Draw poster is
shown first; a label next to the image says what is shown ("Showing: SEAT DRAW · page 1 of 2"); the poster selector,
page navigation and downloads sit beside the image; the download buttons name the poster
("DOWNLOAD SEAT DRAW · PAGE 1", "DOWNLOAD ALL SEAT DRAW PAGES"). Final Chip Counts keeps no seat columns.
Separate columns, Compact and Stacked checked (`docs/screenshots/v55/seat_posters_separate_compact_stacked_chips.jpg`).

**2. Two import controls.** The Seat Draw panel still had its own "Choose File". Now there is one visible
**IMPORT SEAT DRAW EXCEL** button (Optional) next to UPLOAD EXCEL FILES; it opens the file picker directly. The panel
keeps status, column mapping, Review Seat Matches and Remove.

**3. Remove did not stick.** The old button only cleared the separate file; seats that came with the Day 1 reports came
back. Now **REMOVE SEAT DRAW** (shown only when something is active or pending) asks first, then clears the imported
seats, corrections and any pending file / mapping, switches off Day 1 table / seat columns for this tournament
(`seatsOff`, saved with the tournament and in history / backup; source files unchanged), returns to Final Chip Counts,
removes old Seat Draw JPEGs from the preview and downloads, and shows "No Seat Draw imported". Re-importing (also the
same file) works at once and clears the flag.

**4. Layout.** Section 4: two equal import cards (Upload Excel Files primary, Import Seat Draw Excel secondary with
Optional), Uploaded Files full width below, then three equal statistics cards. Section 5: status on top, Review Seat
Matches left and Remove right; the editor shows visible "Table Number" and "Seat Number" labels (one row on desktop;
Table and Seat side by side with Apply below on phones). Section 7: the duplicate Generate Both button is hidden when
the poster type is already "Generate Both". Buttons at least 44 px; one column on phones.

**Tests (headless Edge, Windows launcher server, 29 invented players):** import -> 29 of 29 ready -> Seat Draw 2 pages
(15 + 14) in Separate / Compact / Stacked -> Generate Both shows Seat Draw first, switch to Final Chip Counts ->
Remove -> refresh (still removed, 29 players kept) -> Final Chip Counts exported -> re-import of the same file ->
29 of 29 ready. Remove with Day 1 files that carry Table / Seat: seats off and still off after refresh, the 4 files
kept. Layout at 1366, 390 and 360 px: no horizontal scroll, one Seat Draw import button, equal import cards.
`npm test`: 176 tests, 170 pass, 6 skipped, 0 fail.

## Operations: My Tournaments page (1 Dec 2026, branch `claude/project-thread-w35vly`)

First step of Genting Poker Operations, built on top of V55 (branched from `claude/v53-nov30-local`).

- Two pages with tabs: **My Tournaments** (home, `#tournaments`) and **Day 2 Leaderboard** (`#day2`, the full V55
  screen unchanged). App title is now "Genting Poker Operations".
- New tournament form: name, date, start time, buy-in (new field, saved as `buyIn` in the session backup), guarantee,
  flights (1 = single flight, 2-8 = multiple). Logos and poster settings are carried from the current workspace;
  players, prizes, completed flights and the Seat Draw are not.
- Each tournament is an entry in the existing tournament history (IndexedDB `history:*`), so old saved tournaments
  appear in the list too. The open tournament is "active" (`localStorage` `genting-active-tournament-v1`): the Day 2
  workspace saves back into it automatically (every 1.5 s when something changed, on leaving the page and on
  switching tournaments). Renaming keeps the same entry (saved by id, not by name + date).
- List: "Upcoming & in progress" (soonest first) and "Completed" (newest first, staff mark it with MARK COMPLETED).
  Badges: status, qualified players and files, Seat Draw imported / not yet, open on Day 2 page. OPEN / REOPEN,
  DELETE (asks twice).
- Day 2 work that is not linked to a tournament (V55 users) shows a SAVE AS A TOURNAMENT card; opening another
  tournament over it asks first. Restoring a backup file or UNDO RESTORE unlinks the Day 2 page from the tournament
  so it is never overwritten. Section 8 SAVE CURRENT TOURNAMENT saves the active tournament.
- Fix: a reopened tournament with a saved Seat Draw now says so in section 5 (it used to say "No Seat Draw imported"
  after a reload even though the seats were there).
- Logic in `dist/tournaments.js`, tests in `test/tournaments.test.js`.

**Tests:** `npm test`: 183 tests, 177 pass, 6 skipped, 0 fail. `verify-build`: 283 assets. Headless Chromium, 12
invented players: create two tournaments (and the empty form shows errors) -> open the first, details filled in ->
import Day 1 -> Final Chip Counts JPEG -> back, list shows 12 qualified / Seat Draw not yet -> open the second (empty,
3 flights) -> mark the first completed -> reload -> reopen -> import Seat Draw later -> Seat Draw JPEG -> reload,
open the other and come back: players and Seat Draw still there. Unlinked V55 work saved as a tournament. 390 px: no
horizontal scroll. No page errors.
**UNTESTED:** real phones, Edge on Windows, very large tournaments (150+ players) for the autosave timing.

## Seat Draw rules, positions, presets and Background Studio note (1 Dec 2026, branch `claude/project-thread-w35vly`)

- **Seat Draw only with final chip counts**: Seat Draw and Generate Both are enabled only when the chip counts are
  final (same state as the poster, `headerText().final`, now `chipCountsFinal`) and every qualified player has a valid
  official table and seat (`seatDrawAvailable`). While counts are provisional section 5 shows "Seat Draw is available
  once chip counts are final." Final Chip Counts alone still works without a seat file.
- **Seat Draw title**: "FINAL CHIP COUNTS & SEAT DRAW" left above the red rule on every page (`SEAT_DRAW_TITLE`),
  PAGE X OF Y kept on the right.
- **Positions on the Seat Draw**: 1, 2, 3 … from the chip ranking (existing tie rule, worked out before sorting and
  paging) in a column with an empty heading, plain numbers (medals stay on Final Chip Counts). Also on the Full
  leaderboard Seat Draw.
- **Seat Draw columns (Post and Story)**: FLIGHT, TABLE / SEAT (or TABLE and SEAT), BB and CHIPS are as wide as their
  heading or widest value of the whole export, with the same free space between them (1.4 x the row text, 16-44 px,
  smaller only when long names need room). FLIGHT and seats centred, BB and CHIPS right-aligned with their headings.
  Hidden columns take no space. Positions are kept in `canvas.seatColumns` for the tests. Final Chip Counts unchanged.
- **Chip leader row (Seat Draw)**: the whole row of every player with the top stack of the tournament (ties included,
  on any page and any sort) uses the chips accent of the theme: position, name, FLIGHT, seats, BB and CHIPS. Flags keep
  their colours.
- **SAVE AS PRESET**: the name is asked in the page ("Preset name", Save / Cancel, Enter / Escape) instead of
  `prompt()`. The list changes only after the browser confirms the save; a refusal shows a clear message. DELETE still
  uses `confirm()`.
- **Background Studio note** (`backgroundNote` in `branding.js`): follows the colour source (left logo, right logo,
  both, manual colours) like `sourcePalette`, and names the slot to fill (e.g. "Add a logo to the RIGHT LOGO slot").
- Tests: `npm test` 192 tests, 186 pass, 6 skipped, 0 fail; `verify-build` passes. Checked in headless Chromium and in
  the private preview with 29 invented players (Post and Story, both pages, downloaded JPEGs, invented orange logo).
- The private Claude preview copy also renames the Excel reader to `.js` and saves JPEGs through the preview's save
  prompt; those two preview-only changes are **not** in this repository.

## Release candidate `2026.12.01-2249-788f7c3068` (1 Dec 2026)

Prepared for publishing on the existing Netlify project `genting-poker-manager-adrian`; **waiting for Adrian's
approval of the exact commit**. Nothing was published and PR #12 / PR #13 were not merged.

- Version stamped with the existing mechanism (`stampVersion('dist')`); stamping the same files in the laptop
  layout (`tools/` + `app/`) keeps the same version, so `publish_netlify.mjs` will not change it.
- The private Claude preview used two viewer-only adaptations (Excel reader served as `.js`, JPEG saved through the
  viewer's save prompt). They are **not** needed and **not** included: with `npm start` and a normal browser the
  reader loads as `vendor/xlsx.full.min.cjs` and JPEGs download through the normal browser download.
- End-to-end check with `npm start` and headless Chromium, 29 invented players over 1A-1C (no real data):
  My Tournaments create -> refresh -> OPEN (name, date, time, GTD, flights kept); SAVE AS PRESET kept after refresh;
  1A+1B with seats imported -> Seat Draw / Generate Both off with "Seat Draw is available once chip counts are
  final."; 1C imported -> final; Final Chip Counts without seats, 2 pages (15 + 14) downloaded; full seat file ->
  29 of 29, kept after refresh; Generate Both on Post and Story, all pages downloaded (8 JPEGs); REMOVE SEAT DRAW
  clears the seats, stays cleared after refresh, Day 1 files kept (3), re-import works; Background Studio note
  follows the colour source; leader row in the theme accent with an invented orange logo. No console errors.
- Not verified here: the live site, Netlify login and the laptop folders (`V51 TEST\app`, `NETLIFY FINAL`);
  real Excel exports from the casino system; Windows Edge on the laptop; phones.

### Publishing checklist (after approval only)
1. On the laptop: back up `Desktop\Genting Poker Manager V51 TEST\app`, then replace its content with `dist/` of the
   approved commit (check `app\version.json` shows `2026.12.01-2249-788f7c3068`).
2. Note the current production deploy id (rollback point): `node tools/publish_netlify.mjs --verify` prints it.
3. `node tools/publish_netlify.mjs` from `Desktop\Genting Poker Manager V51 TEST` (checks, sync to `NETLIFY FINAL`,
   deploy to production, online verification). Keep `_headers`; do not link the site to GitHub.
4. If anything is wrong: `node tools/publish_netlify.mjs --rollback <previous deploy id>`.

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
