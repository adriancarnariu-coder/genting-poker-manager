// Checks the tournament structure (Single flight / Multiple flights). Run: node tools/test_flights.mjs
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const XLSX=require('../app/vendor/xlsx.full.min.cjs');
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
const m=await import('../app/model.js');
const {serializeSessionBackup,parseSessionBackup}=await import('../app/session-backup.js');
const {makePreset}=await import('../app/view-mode.js');
const book=rows=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Day2');return XLSX.write(wb,{type:'array',bookType:'xlsx'});};

// A single-flight file without any flight column imports (it used to be refused).
const noFlight=m.parseWorkbook(XLSX,book([['Player Name','ChipCount','GDPR'],['Albert Sapiano',100000,'YES'],['Jo Bloggs',90000,'NO']]),'single.xlsx');
assert.equal(noFlight.length,2);
assert.equal(m.invalidRecords(noFlight,{structure:'single'}).length,0,'single flight: no flight needed');
assert.equal(m.invalidRecords(noFlight,{structure:'multiple'}).length,2,'multiple flights: a flight is required');

// Multiple flights accept A-H and custom names.
const multi=m.parseWorkbook(XLSX,book([['Player Name','FlightName','ChipCount','GDPR'],['A',"1A",300,'YES'],['B','Day 1C',200,'YES'],['C','Turbo Flight',100,'YES']]),'multi.xlsx');
assert.equal(m.invalidRecords(multi,{structure:'multiple'}).length,0);
assert.deepEqual(m.publicRows(multi).map(r=>r.flight),['Day 1A','Day 1C','Turbo Flight']);
assert.deepEqual(m.publicRows(multi).map(r=>m.flightShort(r.flight)),['1A','1C','Turbo Flight']);
assert.equal(m.filterRows(m.publicRows(multi),{flight:'turbo'}).rows.length,1);
assert.equal(m.filterRows(m.publicRows(multi),{flight:'1C'}).rows.length,1);

// Structure: saved value wins; older data without it is inferred from the number of flights.
assert.equal(m.tournamentStructure({structure:'multiple'}),'multiple');
assert.equal(m.tournamentStructure({flights:'8'}),'multiple');
assert.equal(m.tournamentStructure({flights:''}),'single');
assert.equal(m.tournamentStructure({}),'single');
// Single flight ignores the flights count in the export checks.
assert.ok(!m.exportChecks({structure:'single',flights:'2',name:'x',date:'2026-11-30'},m.publicRows(multi)).some(t=>/flight/i.test(t)));

// Saved with the tournament history/backup and with presets.
const backup=parseSessionBackup(serializeSessionBackup([{id:'f',filename:'single.xlsx',records:noFlight}],{name:'THMC',date:'2026-12-06',time:'',structure:'single'}));
assert.equal(backup.tournament.structure,'single');
assert.equal(makePreset('THMC',{structure:'multiple'}).values.structure,'multiple');
// Prize pool status in the header: single flight is final at once; multiple flights stay pending until the last one.
const rowsAB=m.publicRows(multi);
assert.equal(m.headerText({structure:'single',prizePool:'131480'},rowsAB).final,true,'single: final prize pool');
assert.ok(!m.headerText({structure:'single',prizePool:'131480'},rowsAB).sub.some(s=>/flight/i.test(s.text)),'single: no flight wording');
assert.equal(m.headerText({structure:'multiple',flights:'4',prizePool:'131480'},rowsAB).final,false,'multiple, 1D missing: pending');
const allFour=m.parseWorkbook(XLSX,book([['Player Name','FlightName','ChipCount'],['A','1A',4],['B','1B',3],['C','1C',2],['D','1D',1]]),'all.xlsx');
assert.equal(m.headerText({structure:'multiple',flights:'4',prizePool:'131480'},m.publicRows(allFour)).final,true,'multiple, every flight imported: final');
console.log('All flight structure checks passed.');
