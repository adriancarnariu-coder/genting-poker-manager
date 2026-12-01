# AGENTS.md - Day 2 Leaderboard (Genting Poker Manager)

Instructions for coding agents (Codex, Claude Code and others) working in this repository.
Read this file first, then `docs/HANDOVER.md` (current progress and the step-by-step commit procedure) and `docs/DAY_2_LEADERBOARD_CONTEXT.md`.

## Owner and communication

- Owner: Adrian, Poker Supervisor at Genting Casino Stratford. He is not a developer; he checks results on the images
  and on his phone.
- Write to him in Romanian without diacritics, short and direct. Show the result (image or link), not the code.
- Never invent test results. Say what was checked and what was not.

## Development and production (1 Dec 2026)

| What | Value |
|---|---|
| Working branch | `claude/v53-nov30-local` |
| Open pull request | #12 into `test/v49-netlify` - **leave it open, do not merge** |
| App version in `dist/` | V55 · `2026.12.01-1647-819ea3d902` (development: compact UI and visual logo library on top of V54) |
| Live site | https://genting-poker-manager-adrian.netlify.app (private Netlify site, production deploy `6b0de14a3226bc2c41150ef7`, 2026-11-30 20:49 UTC) |
| Netlify and GitHub | **Not connected.** The live site was uploaded manually from Adrian's laptop. Pushing to GitHub does not change the site. |

Production is the manually deployed V53. Tag `v53-restore` points to `f223be7` for recovery and visual comparison.
The V54 working branch adds optional official Seat Draw and the Full Leaderboard prize header.

## Hard rules

1. **No merge, no deploy, no publish** without Adrian's explicit approval in his own words. That includes Netlify
   (CLI, Drop, API) and merging PR #12. Do not push to `main` or `test/v49-netlify`.
2. **No real player data** anywhere: no Excel files, backups, screenshots or JPEGs with real names in the repository,
   tests, CI or issues. Use invented players only. Real-workbook tests stay skipped unless `GENTING_REAL_FIXTURES`
   points outside the repository.
3. **No secrets**: no passwords, tokens, API keys, Netlify auth or Identity values in code, docs, commits or logs.
   Environment values (`APP_ORIGIN`, `ADMIN_USER_ID`, `AUTH_SESSION_KEY`, `TEST_*`) are set in Netlify only.
4. **GDPR rule must not change**: on the JPEG, only GDPR = `Y` or `YES` (without a consent conflict) shows the full
   name, country and flag; everyone else gets initials and no country. The staff view always shows the originals.
5. **Do not weaken the login protection** in `auth/`, `netlify/functions/`, `scripts/netlify-*.mjs`, `netlify.toml`
   or `private-publish/`. `dist/` is never published directly by the repository build.
6. **No new dependencies** without asking. The app runs in the browser with no build step; libraries are vendored in
   `dist/vendor/` and the flags are local SVG files.
7. **Keep decisions Adrian has made** (list below). If a request contradicts one, point it out before changing it.

## Decisions to keep

- **Pagination is balanced** (confirmed by Adrian on 1 Dec 2026): players are shared as evenly as possible over the
  fewest pages; earlier pages get the extra player. Limits: **20 per page** for Instagram post 1080 x 1080 and Story
  1080 x 1920, **40 per page** for the Full leaderboard (20 per column). Examples: 29 = 15 + 14, 45 = 15 + 15 + 15,
  153 = 20 + 19 x 7. Do **not** go back to "20 + 20 + rest".
- Default export is the Instagram post 1080 x 1080. Logo-matched background that changes by day, thin gold frame.
- Red rule `#cc1428` above the table (matches the Genting logo).
- Big blinds: the BB column appears only when "Day 2 big blind" is filled in; values are `Math.round(chips / bb)`
  from the exact chip count; chips are shown exactly (`1,720,000`).
- Status above the table: `CHIP COUNTS SO FAR · N flights remaining` while scheduled flights have no imported results,
  `FINAL CHIP COUNTS` once every scheduled flight is imported. A single-flight event is final at once.
- Responsible Gambling band stays centred at the bottom, original artwork and proportions.

## Repository layout

| Path | What it is |
|---|---|
| `dist/` | **The app** (plain ES modules, HTML, CSS, vendored SheetJS and Montserrat, `flags/`). This is what runs. |
| `dist/model.js` | Parsing, consent, duplicates, ranking, pagination (`pageSizes`, `socialPages`, `leaderboardPages`), JPEG drawing (`drawSocial`, `drawLeaderboard`). |
| `dist/seat-draw.js` | Official seat assignment matching, validation, sort and display shapes. |
| `dist/app.js` | Interface logic, storage (IndexedDB `genting-manager-rebuilt`, `localStorage`), history, backup, logos, colours, updates. |
| `dist/version.js`, `dist/version.json` | Version stamp. **Generated** - do not edit by hand (see Publishing). |
| `test/` | Node tests (`node --test`). `test/canvas-stub.js` fills canvas methods for the recording stubs. |
| `docs/version49-manifest.json` | SHA-256 of every file in `dist/`. `scripts/verify-build.mjs` fails on any unlisted or changed file. |
| `netlify/functions/gateway.mjs` | Login-protected asset server for the controlled Netlify test; lists one exact path per `dist/` file. |
| `auth/`, `scripts/netlify-*.mjs`, `netlify.toml`, `private-publish/` | Login and deployment guards (not used by the current live site). |
| `desktop-tools/` | Copies of Adrian's local scripts (stamp version, publish, local checks). Their paths assume his Desktop layout (`app/`, `NETLIFY FINAL`), not this repository. |
| `docs/` | `DAY_2_LEADERBOARD_CONTEXT.md` (start here), `UPDATES.md`, `COUNTRIES_AND_FLAGS.md`, authentication and Netlify test guides. |

## Working on the app

1. Work on `claude/v53-nov30-local` (or a new branch from it if Adrian asks for one). Change files in `dist/`.
2. When you add, remove or change a file in `dist/`:
   - rehash it in `docs/version49-manifest.json` (add new files, remove deleted ones);
   - add or remove its exact path in `config.path` of `netlify/functions/gateway.mjs`, and its content type if new.
3. Run the checks (Node >= 22.12, CI uses 24):
   ```
   npm ci
   npm test
   node scripts/verify-build.mjs
   ```
   Expected today: 173 tests, 167 pass, 6 skipped (real fixtures), 0 fail; verify-build reports 282 assets.
   After each coherent step follow the procedure in `docs/HANDOVER.md`: update it (done, in progress, test state,
   next step, anything UNTESTED marked), then commit and push the working branch.
4. Check visual changes on real JPEG renders with invented players (Post, Story, Full leaderboard; 1, 12, 20, 21, 29,
   153 players; a long name; a player without a flag; with and without a big blind). Measure alignment in pixels when
   asked for "perfectly centred".
5. Line endings are mixed (some files CRLF, some LF). Keep each file's existing endings so diffs stay small.
6. Commit with a clear message; push the working branch only. CI (`.github/workflows/verify.yml`) runs on pull
   requests only.

## Publishing (only with Adrian's approval)

The live site is updated from Adrian's laptop, not from GitHub:

1. Copy `dist/` into `Desktop\Genting Poker Manager V51 TEST\app` (after a backup of that folder).
2. From `Desktop\Genting Poker Manager V51 TEST`, run `node tools/publish_netlify.mjs`. It stamps the version, runs the
   local checks, copies the app to `NETLIFY FINAL` (with `_headers`), deploys to production on
   `genting-poker-manager-adrian` and verifies every file online. It needs the Netlify CLI logged in on that laptop.
3. `node tools/publish_netlify.mjs --verify` compares the live site with `NETLIFY FINAL` without deploying.
4. After publishing, commit the stamped `version.js` / `version.json` back to the branch so GitHub matches the site.

## Useful commands

```
npm test                            # all tests
node --test test/v51-social.test.js # one file
node scripts/verify-build.mjs       # manifest and asset paths
npm start                           # local server for regression checks only - unprotected, never expose it
```
