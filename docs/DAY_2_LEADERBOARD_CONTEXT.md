# Day 2 Leaderboard (Genting Poker Manager) - context

Punct de pornire pentru Codex si alti asistenti. Reguli de lucru: `AGENTS.md` (in radacina repository-ului).

## V54 pe branch-ul de lucru (1 decembrie 2026)

- Build: `2026.12.01-1303-c33a8d7033`. Branch: `claude/v53-nov30-local`. PR #12 ramane deschis.
- Rollback: tag `v53-restore` la `f223be7`. Netlify ramane pe deploy-ul manual V53 descris mai jos.
- Import combinat: parserul existent pastreaza campurile brute Table/Seat pe fiecare calificat. Import separat:
  acelasi cititor Excel deschide foile, staff-ul alege anteturile, iar `dist/seat-draw.js` valideaza si asociaza
  dupa ID unic sau, in lipsa ID-ului, nume normalizat unic. Corectiile si ignorarea randurilor sunt explicite.
- `publicRows` foloseste aceeasi proiectie GDPR pentru ambele postere. Seat Draw sorteaza inainte de paginare
  si reutilizeaza Canvas, brandingul si exportul existent. Generarea ambelor pastreaza seturi JPEG separate.
- `dist/session-backup.js` pastreaza in schema v1 campuri optionale pentru lista oficiala si corectii,
  preferintele de poster, statusul flight-urilor si contributiile. Backup-urile V53 se restaureaza.
- La Multiple Flights, datele de import (inclusiv randuri fara calificare) si confirmarile staff indica
  flight-urile finalizate. Contributiile se cumuleaza o data per flight. Valoarea totala introdusa manual are
  prioritate, iar contributiile incomplete nu produc o suma inventata.
- Validare: 170 teste Node, 164 trecute, 6 sarite (fisiere reale), 0 esuate. Manifest: 282 fisiere.
  Chromium: import combinat si separat, preview/export JPEG, comparatie binara V53/V54 pentru Post Single Flight,
  toate formatele Seat Draw, Prize Pool provizoriu/final, restaurare dupa reload.
- De verificat cu un exemplu anonimizat: structura exacta a exportului oficial Cardroom Magic. Politica specifica
  a cazinoului pentru combinatia initiale, masa, loc si chips trebuie confirmata inainte de publicarea locurilor.
- Test offline: checkout sau arhiva V54 separata, `node server.mjs`, http://127.0.0.1:3001. Foloseste date sintetice.

## V55 pe branch-ul de lucru (1 decembrie 2026) - interfata compacta si biblioteca de logouri

- Versiune locala `2026.12.01-1647-819ea3d902`, nepublicata; productia Netlify ramane V53.
- Pagina in 8 sectiuni: 1 Tournament information, 2 Header logos, 3 Background Studio, 4 Tournament data & flight
  management, 5 Official Seat Draw (optional), 6 Poster type & format, 7 Preview & export, 8 History & advanced
  settings. Toate id-urile V54 pastrate; posterele si calculele neschimbate (`model.js` neatins).
- Header logos: doua carduri simetrice (preview, nume, SELECT FROM LIBRARY, UPLOAD NEW LOGO, REMOVE LOGO, marime %),
  SWAP LOGOS. Biblioteca vizuala (dialog inchis implicit): carduri cu thumbnail, cautare, ASSIGN LEFT / RIGHT, RENAME,
  DELETE cu confirmare, UPLOAD NEW LOGO; aceeasi stocare IndexedDB ca in V54, duplicate detectate dupa SHA-256.
- Limite: logourile raman in browserul si la adresa unde au fost incarcate (nu se muta intre browsere, dispozitive
  sau adrese diferite; backup-ul de sesiune nu contine fisierele logo).
- Progres, teste si procedura de commit: `docs/HANDOVER.md`. Capturi Before / After: `docs/screenshots/v55/`.
- Test local: `Desktop\Genting Poker Manager V55 TEST` -> `Start V55 TEST.bat` -> http://127.0.0.1:3005.

## V53 in productie si punctul de restaurare (istoric)

| Ce | Valoare |
|---|---|
| Identificator versiune | `2026.11.30-2048-40638afffe` (construita 2026-11-30 20:48 UTC) |
| Repository | github.com/adriancarnariu-coder/genting-poker-manager |
| Branch de lucru | `claude/v53-nov30-local` |
| Commit-uri V53 | `7703aa7b7325b9e36a283911d7d628399c7ff346` (copie exacta a aplicatiei in `dist/`), `e17152e2e3d1abbe858c74834babf47d0494264d` (teste, manifest, gateway adaptate), apoi commit-ul cu aceasta documentatie |
| Pull request | #12 catre `test/v49-netlify`: deschis, CI `verify` reusit, **nemerge-uit** (decizia lui Adrian: ramane deschis pentru Codex) |
| Site Netlify | https://genting-poker-manager-adrian.netlify.app (privat), proiect `genting-poker-manager-adrian` |
| Deploy activ | `6b0de14a3226bc2c41150ef7`, "Day 2 Leaderboard update 2026-11-30 20:48", productie, publicat 2026-11-30 20:49 UTC |
| Legatura Netlify - GitHub | **Nu exista.** Site-ul a fost urcat manual de pe laptop; un push sau un merge nu schimba site-ul. |

Cum s-a verificat:

- Amprenta versiunii recalculata (metoda din `desktop-tools/stamp_version.mjs`, doar citire) pe copia locala si pe
  `NETLIFY FINAL`: ambele `40638afffe`, identic cu versiunea stampilata.
- `dist/` de pe branch este identic, fisier cu fisier, cu `Desktop\Genting Poker Manager V51 TEST\app`.
- Pe site, `version.json` raspunde cu aceeasi versiune si 15 fisiere comparate (cod, cititor Excel, steaguri) au
  acelasi SHA-256 ca local. `index.html` difera doar prin scriptul adaugat de Netlify pentru site-ul privat.
- Pe branch: `npm test` 164 teste, 158 trec, 6 sarite (fisiere reale absente), 0 pica; `verify-build` 281 fisiere.
- Scripturile locale (`test_countries`, `test_flights`, `test_pages`, `test_updates`) trec pe copia de pe Desktop.

Celelalte branch-uri sunt mai vechi: `test/v49-netlify` (`3ba1a44`, V52, 27 nov), `main` (`13a0dfe`, 3 nov).

## Decizii confirmate de Adrian

- **Paginare echilibrata** (confirmat 1 dec 2026): jucatorii se impart cat mai egal pe numarul minim de pagini,
  primele pagini primesc jucatorul in plus. Maxim 20 pe pagina pentru Post si Story, maxim 40 pentru Full
  leaderboard. Exemple: 21 = 11 + 10, 29 = 15 + 14, 45 = 15 + 15 + 15, 69 = 18 + 17 + 17 + 17, 153 = 20 + 7 x 19;
  Full leaderboard 45 = 23 + 22. Nu se revine la "20 + 20 + rest".
- PR #12 ramane deschis, fara merge; nimic nu se publica fara acordul lui.
- Regula GDPR ramane neschimbata (detalii mai jos).

## Unde sunt fisierele pe laptop

| Folder pe Desktop | Ce este |
|---|---|
| `Genting Poker Manager V51 TEST\app` | Copia de lucru locala, aceeasi versiune. Pornire: `Start V51 TEST.bat` -> http://127.0.0.1:3003 (merge fara internet). |
| `Genting Poker Manager NETLIFY FINAL` | Copia publicata (aceleasi fisiere + `_headers`), scrisa de `tools/publish_netlify.mjs`. |
| `... - backup before ...` (30 nov) | Copii de siguranta facute inainte de fiecare schimbare din 30 nov. Mai vechi. |
| `Genting Poker Manager NETLIFY`, `NETLIFY FINAL.zip` (27 nov) | V52, mai vechi. |
| `Genting Poker Manager\app` | V51 (27 nov), port 3001, mai veche. |
| `roiect genting aplicatie` | Alt proiect (Genting Poker Marketing Studio). |

Doar pe laptop (nu sunt pe GitHub): `logos/bps_logo.png`, `logos/thmc_logo_original.webp`, `server.py`,
`Start V51 TEST.bat`, `CITESTE-MA.txt` (text vechi, mai spune ca folderul e "doar test") si folderul `.netlify`.

## Ce face aplicatia

Aplicatie web care ruleaza complet in browser. Staff-ul incarca fisierele Excel Entries / Re-Entries ale
flighturilor de Day 1, verifica jucatorii calificati si exporta clasamentul de Day 2 ca JPEG. Fisierele, jucatorii si
imaginile raman in browser (IndexedDB `genting-manager-rebuilt` si `localStorage`); pe site se publica doar codul.

### 1. Detalii turneu
- Versiunea curenta, **CHECK FOR UPDATES** / **UPDATE NOW** (`docs/UPDATES.md`).
- Series preset (nume, ora, flighturi, big blind, GTD, format, structura, zi).
- Tournament, Date, Time (selector 24h), **Tournament day** (implicit "Day 2").
- **Tournament structure:** Single flight (camp Flight name; prize pool final imediat) sau Multiple flights (1A-1H).
- Places paid (ITM), **Day 2 big blind**, Prize pool £, Guarantee (GTD) £, 1st place £, Min cash £, Day 2 starts.
- Logo turneu (si "Only for this date") si **Header logos**: stanga / dreapta, marime 50-150 %, SWAP, Logo library.

### 2. Import si verificare
- Upload .xls / .xlsx, drag & drop pe laptop, inlocuire, stergere, undo 30 s.
- Fisiere fara coloana Flight si nume de flight personalizate sunt acceptate.
- Duplicate: grupuri de rezolvat; exportul e blocat pana sunt rezolvate.
- Tabel staff (RANK, PLAYER NAME, NATIONALITY, QUALIFIED FROM, CHIP COUNT) cu filtre si presentation mode. BB nu
  apare in tabel, doar pe JPEG.
- Tari: 249 ISO + Anglia, Scotia, Tara Galilor, Irlanda de Nord; alegere manuala pentru valori necunoscute
  (`docs/COUNTRIES_AND_FLAGS.md`).
- Tournament history si Session backup.

### 3. Export JPEG
- Confirmare politica de confidentialitate obligatorie.
- **GDPR:** doar GDPR = Y / YES (fara conflict) arata numele complet, tara si steagul; ceilalti au initiale.
- Formate: **Instagram post 1080 x 1080** (implicit), Story 1080 x 1920, Full leaderboard.
- Steaguri on/off; fundal din sursa de culori (logo stanga / dreapta / ambele / manual, pe zile) sau Genting dark.
- PREVIOUS / NEXT, DOWNLOAD ALL PAGES, share, salvare manuala.

### Continutul imaginii (Post / Story)
- Antet: doua logouri, numele turneului cu majuscule centrat pe poster, linia zilei ("DAY 2"), data · ora · N qualified.
- Pastila PRIZE POOL: provizoriu cu semn de asteptare; final fara semn, cel putin cat GTD-ul.
- Deasupra tabelului: `CHIP COUNTS SO FAR · N flights remaining` sau `FINAL CHIP COUNTS` in stanga, `PAGE X OF Y` in
  dreapta, apoi linia rosie `#cc1428`.
- Tabel: loc (medalii 1-3, fara eticheta RANK), steag, PLAYER, FLIGHT (`1A`..`1H` sau numele flightului), BB,
  CHIPS exacte (`1,720,000`), chip leader evidentiat. Jos banda Responsible Gambling.

### Big Blinds
- Coloana BB apare doar daca e completat "Day 2 big blind" (doar cifre, de ex. `6000`).
- `bbCount(chips, bb) = Math.round(chips / bb)` din chipurile exacte (1,720,000 / 6,000 = 286.67 -> 287).

## Fisiere principale (`dist/`)

| Fisier | Rol |
|---|---|
| `index.html` | Interfata (un ecran). |
| `app.js` | Interfata: import, stocare, istoric, backup, export, logouri, culori, update. |
| `model.js` | Parsare Excel, GDPR, duplicate, clasament, paginare, desenare JPEG, BB. |
| `branding.js` | Logouri: decupare, incadrare, paleta, nume fisier, data. |
| `countries.js`, `countries-data.js`, `flags/` | Tari si 253 steaguri SVG locale (+ `unknown.svg`, licenta MIT). |
| `session-backup.js`, `view-mode.js` | Backup, istoric, preseturi, mesaje. |
| `updates.js`, `version.js`, `version.json` | Versiune si verificare update (version.* sunt generate). |
| `excel-import.js`, `excel-worker.js`, `vendor/` | Cititor Excel (SheetJS), font Montserrat, licente. |
| `jpeg-actions.js`, `jpeg-save-as.js`, `clock-picker.*`, `style.css`, `theme.css` | Salvare JPEG, ora, stiluri. |
| `logo-ui.svg`, `logo.jpg`, `responsible-gambling.png` | Logo Genting, banda RG. |

## Publicare

- Numai cu acordul lui Adrian. Pasii exacti sunt in `AGENTS.md` (sectiunea Publishing).
- `desktop-tools/publish_netlify.mjs` ruleaza de pe laptop din folderul `Genting Poker Manager V51 TEST`: stampileaza
  versiunea, ruleaza verificarile, copiaza in `NETLIFY FINAL`, publica in productie si verifica online. Are nevoie de
  Netlify CLI logat; in proiect nu exista token sau parola. `--verify` compara site-ul fara deploy.
- Varianta cu login din repository (`auth/`, `netlify/functions/`) e pregatita, dar nu e folosita de site-ul actual.
  Proiectul Netlify din `docs/CONTROLLED-NETLIFY-TEST.md` nu exista in contul actual.

## Acces verificat (1 dec 2026)

- GitHub: `git fetch` / `push` functioneaza pe acest laptop.
- Netlify: Netlify CLI logat pe laptop; un singur proiect in cont (`genting-poker-manager-adrian`).
- Composio: logat; conectat doar Google Drive (GitHub si Netlify nu sunt conectate prin Composio).
- Google Drive: folderul `ADRIAN AI WORKSPACE` accesibil (9 subfoldere `00`-`08`); nu contine documente despre
  aceasta aplicatie.

## Securitate

- Folderul publicat nu contine parole, chei, tokenuri, emailuri, adrese externe sau date de jucatori (verificat 1 dec
  2026). ID-ul site-ului Netlify din `desktop-tools/publish_netlify.mjs` nu e secret.
- Site-ul Netlify e privat (cere login Netlify).
- Nu se pun niciodata date reale de jucatori in repository, teste sau CI.
