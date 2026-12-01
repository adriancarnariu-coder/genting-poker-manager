# Day 2 Leaderboard (Genting Poker Manager) - context

## Versiunea verificata

| Ce | Valoare |
|---|---|
| Data verificarii | 1 decembrie 2026 |
| Identificator versiune | `2026.11.30-2048-40638afffe` (publicata 2026-11-30 20:48 UTC) |
| Sursa folosita pentru acest document | `Desktop\Genting Poker Manager V51 TEST\app` |
| Deploy Netlify verificat | https://genting-poker-manager-adrian.netlify.app (site privat, ID `a195f1f6-82bf-4366-89bf-dfa09332703d`) |

Cum am verificat:

- Am recalculat hash-ul versiunii (aceeasi metoda ca `tools/stamp_version.mjs`, doar citire) pe `V51 TEST\app` si pe `NETLIFY FINAL`. Ambele dau `40638afffe`, identic cu versiunea stampilata, deci fisierele nu s-au schimbat dupa publicare.
- Pe site, `version.json` raspunde cu aceeasi versiune. 12 fisiere principale (`app.js`, `model.js`, `branding.js`, `session-backup.js`, `updates.js`, `version.js`, `countries*.js`, CSS) au acelasi SHA-256 ca local. `index.html` difera doar prin scriptul de bara Netlify adaugat la final de Netlify (`/.netlify/scripts/hud`, site privat).
- Scripturile locale de verificare trec: `tools/test_countries.mjs`, `test_flights.mjs`, `test_pages.mjs`, `test_updates.mjs`.

## Atentie: GitHub este in urma

- Repository: github.com/adriancarnariu-coder/genting-poker-manager.
- Cel mai nou commit acolo: `3ba1a4430fb1fb0380fdb054ee16a9eaad284ec6` pe `test/v49-netlify` (merge PR #11, 27 nov 2026), cu acelasi continut ca `claude/v52-clean-image` `70d9c59`. `main` (`13a0dfe`, 3 nov 2026) e mult mai vechi.
- Modificarile din 30 noiembrie (steaguri SVG, structura turneului, doua logouri in antet, sursa de culori, buton de update, versiune, paginare egala) exista **doar local si pe Netlify**. Nu sunt in niciun commit.
- Nu am sincronizat nimic: o sincronizare ar insemna un commit nou pe GitHub, iar asta nu s-a cerut. Codul local nu a fost atins.
- Site-ul vechi de test `rad-choux-bf08c0.netlify.app` raspunde acum cu 404 (nu mai exista).

## Unde sunt fisierele

| Folder pe Desktop | Ce este |
|---|---|
| `Genting Poker Manager V51 TEST\app` | **Sursa de lucru**, versiunea de mai sus. Pornire locala: `Start V51 TEST.bat` -> http://127.0.0.1:3003 (fara internet). |
| `Genting Poker Manager NETLIFY FINAL` | Copia publicata (aceleasi fisiere + `_headers`). O scrie `tools/publish_netlify.mjs`. |
| `Genting Poker Manager V51 TEST - backup before ...` (8 foldere, 30 nov) si `NETLIFY FINAL - backup before ...` (2) | Copii de siguranta facute inainte de fiecare schimbare din 30 nov. Mai vechi. |
| `Genting Poker Manager NETLIFY` si `NETLIFY FINAL.zip` (27 nov) | V52 din 27 nov, mai vechi. |
| `Genting Poker Manager\app` | V51 (27 nov), aplicatia "normala" pe port 3001, mai veche. |
| `roiect genting aplicatie` | Alt proiect (Genting Poker Marketing Studio), nu acesta. |

Alte documente in `Genting Poker Manager V51 TEST`: `UPDATES.md` (butonul de update si publicarea), `COUNTRIES_AND_FLAGS.md` (tari si steaguri).

## Ce face aplicatia

Aplicatie web care ruleaza complet in browser (fara server de date). Staff-ul incarca fisierele Excel de Entries / Re-Entries ale flighturilor de Day 1, verifica jucatorii calificati si exporta clasamentul de Day 2 ca imagine JPEG pentru Instagram sau afisare.

- Fisierele Excel, jucatorii si imaginile nu pleaca din browser. Se salveaza in IndexedDB (`genting-manager-rebuilt`) si `localStorage`.
- Pe Netlify se publica doar codul (folderul `app`), fara date.

### 1. Detalii turneu (sus)

- Versiune curenta, **CHECK FOR UPDATES** / **UPDATE NOW** (vezi `UPDATES.md`).
- Series preset (salveaza: nume, ora, flighturi, big blind, GTD, format, structura, zi).
- Tournament, Date, Time (selector de ora 24h).
- **Tournament day** (implicit "Day 2") si **Tournament structure**: Single flight sau Multiple flights.
  - Single flight: camp **Flight name**; prize pool-ul e final imediat.
  - Multiple flights: **Flights in this event** 1-8 (1A-1H).
- Places paid (ITM), **Day 2 big blind**, Prize pool £, Guarantee (GTD) £, 1st place prize £, Min cash £, Day 2 starts.
- Logo turneu (upload, doar pentru data asta optional) si **Header logos**: logo stanga si dreapta, upload/remove, marime 50-150%, **SWAP**, **Logo library** cu cautare.

### 2. Import si verificare

- Upload Excel (.xls / .xlsx, si drag & drop pe laptop). Cititor Excel local: `vendor/xlsx.full.min.cjs` (SheetJS).
- Lista de fisiere (inlocuire, stergere, undo 30 s), Tournament history (salvare / redeschidere turneu), Session backup (fisier pentru alt dispozitiv; contine date de jucatori).
- Duplicate: grupuri de revizuit; exportul e blocat pana sunt rezolvate ("keep highest stack" pe acelasi Player ID).
- Tabel staff: RANK, PLAYER NAME, NATIONALITY, QUALIFIED FROM, CHIP COUNT, cu filtre. Tabelul din pagina **nu** are coloana BB; BB apare doar pe JPEG.
- Tari: recunoastere exacta din coloana de nationalitate (249 ISO + Anglia, Scotia, Tara Galilor, Irlanda de Nord), alegere manuala pentru valori necunoscute / ambigue (vezi `COUNTRIES_AND_FLAGS.md`).

### 3. Export JPEG

- Confirmare politica de confidentialitate obligatorie.
- **GDPR**: doar GDPR = Y sau YES afiseaza numele complet si steagul; altfel initiale, fara tara. Regula nu trebuie schimbata.
- Formate: **Instagram post 1080 x 1080** (implicit), Full leaderboard (pana la 40/pagina), Story 1080 x 1920.
- Steaguri langa nume (on/off), fundal: culori din sursa aleasa (logo stanga / dreapta / ambele / manual, se schimba pe zile) sau Genting dark.
- Generare, descarcare, share, mai multe pagini cu PREVIOUS / NEXT / DOWNLOAD ALL PAGES.

### Ce contine imaginea (post / Story)

- Antet: doua logouri (stanga Genting, dreapta logo turneu), intre ele numele turneului cu majuscule, linia zilei ("DAY 2") si "data · ora · N qualified".
- Rand deasupra tabelului:
  - stanga: `CHIP COUNTS SO FAR · N flights remaining` cat timp lipsesc flighturi, `FINAL CHIP COUNTS` dupa ce toate flighturile programate au fisiere importate;
  - centru: PRIZE POOL (provizoriu cu semn de asteptare, final fara);
  - dreapta: `PAGE X OF Y`;
  - sub el, linie rosie `#cc1428`.
- Tabel: numar loc (medalii pentru primii 3, fara eticheta RANK), steag, PLAYER, FLIGHT (`1A`...`1H` sau numele flightului), BB, CHIPS (exacte, de ex. `1,720,000`), chip leader evidentiat.
- Jos: banda Responsible Gambling centrata.

### Big Blinds (BB)

- Coloana BB apare pe JPEG **doar daca e completat "Day 2 big blind"** (doar cifre, de ex. `6000`). Fara el, coloana lipseste.
- Calcul din chipurile exacte, rotunjit doar la afisare: `bbCount(chips, bb) = Math.round(chips / bb)` (1,720,000 / 6,000 = 286.67 -> 287).

### Paginare (in versiunea verificata)

- Post si Story: maxim 20 pe pagina, jucatorii **impartiti egal pe numarul minim de pagini**, primele pagini primesc un jucator in plus. Exemple masurate: 21 = 11 + 10, 29 = 15 + 14, 45 = 15 + 15 + 15, 69 = 18 + 17 + 17 + 17, 153 = 20 + 7 x 19.
- Full leaderboard: maxim 40, tot impartit egal (45 = 23 + 22).
- Nota: pe 27 nov Adrian ceruse explicit "fix 20 pe pagina, ultima pagina cu restul". Versiunea din 30 nov foloseste impartirea egala. Confirma cu Adrian care regula ramane.

## Fisiere principale (`app`)

| Fisier | Rol |
|---|---|
| `index.html` | Interfata (un singur ecran). |
| `app.js` | Logica interfetei: import, stocare, istoric, backup, export, logouri, culori, update. |
| `model.js` | Model si desenare: parsare Excel, GDPR, duplicate, clasament, paginare, `drawSocial` (post / Story), `drawLeaderboard` (full), BB. |
| `branding.js` | Logouri: decupare, incadrare, paleta de culori, nume fisier export, format data. |
| `countries.js`, `countries-data.js`, `flags/` | Recunoastere tari si 253 steaguri SVG locale (+ `unknown.svg`). |
| `session-backup.js` | Backup sesiune si istoric turnee. |
| `view-mode.js` | Mesaje, preseturi pe serie. |
| `updates.js`, `version.js`, `version.json` | Versiune si verificare update. |
| `excel-import.js`, `excel-worker.js`, `vendor/` | Cititor Excel, font Montserrat, licente. |
| `jpeg-actions.js`, `jpeg-save-as.js`, `clock-picker.*`, `style.css`, `theme.css` | Salvare JPEG, selector ora, stiluri. |
| `logo-ui.svg`, `logo.jpg`, `responsible-gambling.png` | Logo Genting, banda RG. |

## Publicare

- `node tools/publish_netlify.mjs`: stampileaza versiunea, ruleaza testele, copiaza in `NETLIFY FINAL`, publica pe site-ul de mai sus (Production) si verifica fisierele online. Necesita Netlify CLI logat; nu exista token sau parola in proiect.
- `node tools/publish_netlify.mjs --verify`: compara site-ul cu `NETLIFY FINAL`, fara deploy.
- Nu publica fara acordul lui Adrian.

## Securitate

- Folderul publicat (`NETLIFY FINAL`, versiunea de mai sus) nu contine parole, chei, tokenuri, emailuri, adrese externe sau fisiere Excel / date de jucatori (verificat 1 dec 2026). ID-ul site-ului Netlify din `tools/publish_netlify.mjs` nu e secret.
- Site-ul Netlify e privat (cere login Netlify).
