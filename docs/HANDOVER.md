# Handover - V55 Compact UI & Logo Library

Shared progress log for Claude and Codex. Update it after every coherent step (see "Procedure").

## Status (1 Dec 2026)

| Item | State |
|---|---|
| Base | V54 `af70a52` (Seat Draw, flight prize pools); work commit `e858bd3` (structure, untested) |
| Branch | `claude/v53-nov30-local` - PR #12 open, **not merged**; **nothing published to Netlify** (live site is still V53) |
| App version in `dist/` | V55 `2026.12.01-1647-819ea3d902` (stamped locally, not published) |
| Page structure in 8 sections (`dist/index.html`) | Done, tested |
| Compact responsive CSS (end of `dist/theme.css`) | Done, tested at 1366, 390 and 360 px (no horizontal scroll) |
| Visual logo library (`dist/app.js`) | Done, tested |
| Automated tests | `npm test`: 173 tests, 167 pass, 6 skipped (real fixtures), 0 fail; `verify-build` passes |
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
Adrian tests V55 locally (`Desktop\Genting Poker Manager V55 TEST`, http://127.0.0.1:3005). Publishing and merging
need his explicit approval.

## Procedure (Claude and Codex)

1. Work on `claude/v53-nov30-local`; `git fetch` first. If the remote moved, stop and reconcile; never reset, clean or
   force-push.
2. After each coherent step: update this file (what is done, what is in progress, test state, next step), mark
   anything not yet tested as **UNTESTED**, keep `docs/version49-manifest.json` and `netlify/functions/gateway.mjs`
   in sync with `dist/`, then commit and push the working branch.
3. When the version is tested: run `npm test` and `node scripts/verify-build.mjs`, record the results here, commit and
   push. Never merge PR #12 or publish to Netlify without Adrian's explicit approval.
4. Invented players only in tests and screenshots; no real data, backups, passwords or tokens.
