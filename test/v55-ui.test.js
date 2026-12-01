import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const app=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');
const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);

test('V55 layout: the eight panels in the agreed order',()=>{
 const titles=[...html.matchAll(/<section class="panel" id="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(titles,['panel-tournament','panel-logos','panel-background','panel-data','panel-seat','panel-format','panel-export','panel-history']);
 for(const [i,label] of ['Tournament information','Header logos','Background Studio','Tournament data &amp; flight management','Official Seat Draw (optional)','Poster type &amp; format','Preview &amp; export','History &amp; advanced settings'].entries())assert(html.includes(`${i+1}. ${label}`),label);
});

test('V55 layout keeps every V54 control id and adds the logo library dialog',()=>{
 const v54=['app-version','check-updates','update-now','preset-select','preset-save','preset-delete','tournament-name','tournament-date','time-picker-trigger','tournament-time','tournament-day','tournament-structure','flight-name','flight-count','flight-completion','flight-completion-fields','places-paid','big-blind','summary-prize-pool','gtd','first-prize','min-cash','day2-start','logo-upload','logo-remove','swap-logos','library-search','library-list','slot-status','upload','replace-upload','files','history-box','save-history','history-list','save-backup','restore-backup-file','undo','review','duplicate-list','seat-import','seat-upload','seat-mapping','seat-editor','seat-clear','presentation-mode','rows','policy','poster-type','seat-options','seat-layout','seat-sort','export-format','show-flags','background-style','colour-source','manual-colours','manual-primary','manual-secondary','palette-preview','generate','download','preview-type','export-both','jpeg-pages','download-all','jpeg','jpeg-viewer'];
 for(const id of v54)assert(ids.includes(id),id);
 assert.equal(new Set(ids).size,ids.length,'ids are unique');
 for(const id of ['logo-library','open-library','close-library','library-upload','library-title'])assert(ids.includes(id),id);
 assert.equal((html.match(/class="slot-pick"/g)||[]).length,2,'Select from library on both sides');
 assert.equal((html.match(/class="slot-upload"/g)||[]).length,2,'upload on both sides');
 assert(/<details[^>]*id="seat-import"/.test(html),'Seat Draw import stays optional and collapsed');
 assert(/<dialog id="logo-library"/.test(html)&&!/<dialog id="logo-library"[^>]*\sopen/.test(html),'library closed by default');
});

test('V55 library code reuses the existing store: assign, rename, delete with confirmation, upload',()=>{
 for(const part of ['function openLibrary(','function closeLibrary(','async function assignFromLibrary(','async function renameLibraryLogo(','async function deleteLibraryLogo(',"$('#library-upload').onchange","box.querySelector('.slot-pick').onclick"])assert(app.includes(part),part);
 assert(/deleteLibraryLogo[\s\S]{0,400}confirm\(/.test(app),'delete asks first');
 assert(app.includes("logoStore('delete',libItemKey(entry.id))")&&app.includes("logoStore('put',LIB_INDEX,libIndex)"),'same IndexedDB library');
 assert(!/indexedDB\.open\('(?!genting-manager-rebuilt)/.test(app),'no second database');
});
