# Countries and flags (Day 2 Leaderboard, V51)

## What it does

- The country comes only from the Excel nationality column: `Nationality`, `Country`, `CountryCode` or `CTY`, the same columns the app already read.
- GDPR (`GDPR`, `GDPRConsent`, `Consent`, `JPOT`) is a separate field and never sets or changes the country.
- The existing GDPR rule is unchanged. Without consent, the JPEG shows initials and no nationality or flag. The staff view always shows the country.
- The original Excel value is stored as before (`originalNationality`). The country is worked out from it at display time and the source value is never overwritten.
- A player does not need to exist anywhere else in the app. A row from the imported Excel file is enough.

## Recognition (`app/countries.js`)

1. The value is normalised. Case, accents, extra spaces, hyphens, apostrophes and punctuation are ignored. `&` counts as `and`.
2. The value must match exactly one of these:
   - an ISO alpha-2 or alpha-3 code;
   - the ISO name, the official name or the common name;
   - a hand-written alias, such as `Egyptian` or `British citizen`.
3. There is no fuzzy matching. A value that matches nothing is shown as **Unrecognised**. Values that can mean more than one place, such as `Korea`, `Congo`, `Dominican` or `Virgin Islands`, are **Ambiguous**.
4. Unrecognised and ambiguous values show a neutral grey **?** tile (`flags/unknown.svg`), a message, and a country list in the staff table.
5. The manual choice is remembered in this browser for the same spelling (`localStorage`, key `genting-country-choices-v1`). It can be cleared from the same list.
6. `British`, `British citizen`, `British national`, `UK` and `United Kingdom` become **United Kingdom** and show the UK flag, never England.
7. `England`, `Scotland`, `Wales` and `Northern Ireland`, and their demonyms, show their own flag only when the source names them explicitly. They are extra options and are not ISO 3166-1 entries.
8. Empty values and placeholders (`unknown`, `n/a`, `none` and so on) show no flag and no warning, as before.

## Data, flags and licences

| What | Source | Licence | Where |
|---|---|---|---|
| ISO 3166-1, **249 entries** (alpha-2, alpha-3, name, official name, common name) | Debian iso-codes, as shipped in pycountry 26.2.16 (`pycountry/databases/iso3166-1.json`) | LGPL-2.1-only | `app/countries-data.js` |
| Flags: 249 ISO + England, Scotland, Wales, Northern Ireland | flag-icons 7.6.0 by Panayiotis Lipiridis (npm `flag-icons`, folder `flags/4x3`) | MIT, see `app/flags/LICENSE-flag-icons.txt` | `app/flags/*.svg` |
| Aliases, UK nations, ambiguous values, `unknown.svg` | Written by hand | part of this app | `tools/build_countries.py` |

The flags are local SVG files and work offline. They are not emoji or AI images. Each SVG is checked for scripts and external links when it is copied. The 4:3 flags are drawn on the JPEG at 4:3. The old simplified canvas drawings remain only as a fallback if an SVG fails to load.

To rebuild after updating the sources:
`python tools/build_countries.py <iso3166-1.json> <flag-icons package folder>`

## Checks

`node tools/test_countries.mjs` builds a workbook in memory, imports it with `parseWorkbook()` and checks the following:

- Albert Sapiano, Egypt, GDPR YES: shows the Egypt flag.
- British citizen: shows the UK flag.
- England, Scotland, Wales and Northern Ireland: each shows its own flag.
- Unknown and ambiguous values: shown as such, and a manual choice is remembered.
- A player without GDPR consent keeps the same country.
- Codes and accents (for example `EGY` and `Türkiye`) are recognised.

## Known limits

- Manual choices are stored only in the browser where they are made. They are not included in the session backup file.
- Two-letter codes are accepted as country codes. A cell that contains only `NO` is read as Norway and `IN` as India. `NA` is treated as "not available", not Namibia.
- Kosovo is not in ISO 3166-1 and is not in the register. A value of `Kosovo` is shown as unrecognised and needs a manual choice.
