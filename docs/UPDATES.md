# Check for updates (Day 2 Leaderboard)

## What the user sees

At the top of the app, under the title:

- **Version:** the version running in this tab, plus the date of the last successful update once there has been one.
- **CHECK FOR UPDATES:** asks the published site which version is current. It then shows one of these:
  - **You are up to date**, when the published version is the one running.
  - **Update available**, with the published version and its date, and an **UPDATE NOW** button.
  - **Could not check for updates**, with the reason. The button changes to **TRY AGAIN**.
- **UPDATE NOW:** reloads the app with the newest published files. If anything is not saved yet, it lists it first and asks before reloading:
  - an import, export or restore still running;
  - files kept only in this tab because browser storage is unavailable;
  - a backup restore not yet confirmed;
  - a generated JPEG that has not been downloaded.

## How a new version is detected

- `app/version.js` holds the version of the code. The app imports it, so it always matches the code running in the tab.
- `app/version.json` holds the same version for the published site.
- **CHECK FOR UPDATES** fetches `version.json` with `cache: 'no-store'` and a unique query string. `_headers` on Netlify also serves it with `Cache-Control: no-store`, so the answer is never an old cached copy.
- If the two versions differ, an update is available.
- The version id has the form `YYYY.MM.DD-HHMM-<hash>`. The hash is taken over every file in `app/`, so it changes only when a file changed.
- `tools/stamp_version.mjs` writes both files. `tools/publish_netlify.mjs` runs it automatically before every deploy.

## Caching

- The app has no service worker and no Cache Storage.
- Netlify serves pages, JS and CSS with `max-age=0, must-revalidate`. After a reload the browser checks every file and downloads the changed ones.
- **UPDATE NOW** also clears any Cache Storage entries, in case one is added later, and reloads with a one-off `?updated=<version>` in the address. The marker is removed once the page has loaded.

## Data during an update

- Imported files, players, stacks, tournament details, presets, logos, country choices and settings are saved as soon as they change (IndexedDB `genting-manager-rebuilt` and `localStorage`).
- A reload does not touch them, and the update code never deletes or resets storage.
- The only things that do not survive a reload are listed in the warning above.

## After a code change

1. Change the files in `Genting Poker Manager V51 TEST/app`.
2. Publish with `node tools/publish_netlify.mjs`. It stamps the new version, runs the tests, copies the app to `NETLIFY FINAL`, deploys to Production and checks every file online.
3. Then open the app, press **CHECK FOR UPDATES** and **UPDATE NOW**.

Code changes are visible to the button only after they have been published. No Netlify token, password or key is in the browser code.
