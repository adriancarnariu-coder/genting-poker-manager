# Handover - V55 Compact UI & Logo Library

Shared progress log for Claude and Codex. Update it after every coherent step (see "Procedure").

## Status

| Item | State |
|---|---|
| Base | V54 `af70a52` (Seat Draw, flight prize pools) |
| Branch | `claude/v53-nov30-local` (PR #12 open, **do not merge**; nothing published to Netlify) |
| Step 1 - page structure in 8 sections (`dist/index.html`) | Done, **UNTESTED** |
| Step 2 - compact responsive CSS | Not started |
| Step 3 - visual logo library (dialog, cards, assign, rename, delete, upload) | Not started |
| Step 4 - tests and Before/After screenshots | Before screenshots done (`docs/screenshots/v55/before_*.png`, invented players) |
| Step 5 - documentation | In progress (this file) |

### What step 1 changed
`dist/index.html` is reorganised into: 1 Tournament information, 2 Header logos, 3 Background Studio,
4 Tournament data & flight management, 5 Official Seat Draw (optional), 6 Poster type & format, 7 Preview & export,
8 History & advanced settings (tournament day, 1st place prize, min cash, Day 2 starts). Every existing id is kept.
New elements: `.slot-pick`, `.slot-logo-name`, `#open-library`, `#library-count`, dialog `#logo-library` with
`#library-search`, `#library-list`, `#library-upload`, `#close-library`, `#library-hint`, `#library-status`.
`.slot-source` selects are kept but hidden. Stylesheet link `theme.css?v=55-compact`.

### Next step
Add the compact CSS (end of `dist/theme.css`) and the library dialog code in `dist/app.js` (reusing `logoStore`,
`addToLibrary`, `libIndex`, `setSlot`), then test.

## Procedure (Claude and Codex)

1. Work on `claude/v53-nov30-local`; `git fetch` first. If the remote moved, stop and reconcile; never reset, clean or
   force-push.
2. After each coherent step: update this file (what is done, what is in progress, test state, next step), mark
   anything not yet tested as **UNTESTED**, keep `docs/version49-manifest.json` and `netlify/functions/gateway.mjs`
   in sync with `dist/`, then commit and push the working branch.
3. When the version is tested: run `npm test` and `node scripts/verify-build.mjs`, record the results here, commit and
   push. Never merge PR #12 or publish to Netlify without Adrian's explicit approval.
4. Invented players only in tests and screenshots; no real data, backups, passwords or tokens.
