// Checks country recognition end to end: a real workbook is built in memory, read by parseWorkbook() and shown
// through publicRows()/staffRows(). Run from the project folder: node tools/test_countries.mjs
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const XLSX=require('../app/vendor/xlsx.full.min.cjs');
const store=new Map();
globalThis.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
const {parseWorkbook,publicRows,staffRows,flagCode,countryCode}=await import('../app/model.js');
const {resolveCountry,rememberCountryChoice,countryKey,ISO_COUNTRIES,EXTRA_NATIONALITIES}=await import('../app/countries.js');

const rows=[['Forename','Surname','FlightName','ChipCount','GDPR','Nationality'],
 ['Albert','Sapiano','1E',408000,'YES','Egypt'],
 ['Brit','Citizen','1A',300000,'YES','British citizen'],
 ['Eng','Player','1B',290000,'YES','England'],
 ['Scot','Player','1B',280000,'YES','Scotland'],
 ['Welsh','Player','1C',270000,'YES','Wales'],
 ['Ulster','Player','1C',260000,'YES','Northern Ireland'],
 ['Odd','Value','1D',250000,'YES','Atlantis'],
 ['Korea','Player','1D',240000,'YES','Korea'],
 ['NoConsent','Egyptian','1F',230000,'NO','Egyptian'],
 ['Code','Only','1F',220000,'YES','EGY']];
const ws=XLSX.utils.aoa_to_sheet(rows),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Day2');
const bytes=XLSX.write(wb,{type:'array',bookType:'xlsx'});
const records=parseWorkbook(XLSX,bytes,'day2.xlsx');
const pub=publicRows(records),staff=staffRows(records),find=(list,part)=>list.find(r=>r.name.includes(part));

// 1. Albert Sapiano: Egypt, GDPR YES, not in any internal list -> Egypt flag, original value kept.
const albert=records.find(r=>r.originalName==='Albert Sapiano');
assert.equal(albert.originalNationality,'Egypt');assert.equal(albert.originalGdpr,'YES');
assert.equal(find(pub,'Albert').nationality,'Egypt');assert.equal(flagCode(find(pub,'Albert').nationality),'EG');
// 2. British citizen -> United Kingdom, not England.
assert.equal(flagCode('British citizen'),'GB');for(const v of ['British','British national','UK','United Kingdom','  united-KINGDOM '])assert.equal(countryCode(v),'GB',v);
// 3. Explicit UK nations.
assert.equal(flagCode('England'),'GB-ENG');assert.equal(flagCode('Scotland'),'GB-SCT');assert.equal(flagCode('Wales'),'GB-WLS');assert.equal(flagCode('Northern Ireland'),'GB-NIR');
// 4. Unknown and ambiguous values: no guess, neutral flag, original kept, manual choice remembered.
assert.equal(resolveCountry('Atlantis').status,'unrecognised');assert.equal(flagCode('Atlantis'),'UNKNOWN');assert.equal(find(staff,'Odd').nationality,'Atlantis');
assert.equal(resolveCountry('Korea').status,'ambiguous');assert.equal(flagCode('Korea'),'UNKNOWN');
rememberCountryChoice('Korea','KR');assert.equal(flagCode('  KOREA '),'KR');assert.equal(resolveCountry('korea').manual,true);
// GDPR never changes the country: the stored association is the same; only the existing public rule hides it.
const noConsent=records.find(r=>r.originalName==='NoConsent Egyptian');assert.equal(countryCode(noConsent.originalNationality),'EG');
assert.equal(find(staff,'NoConsent').nationality,'Egyptian');assert.equal(pub.find(r=>r.name==='N. E.').nationality,'—');
// Codes, accents and punctuation.
assert.equal(countryCode('EGY'),'EG');assert.equal(countryCode('eg'),'EG');assert.equal(countryCode('Türkiye'),'TR');assert.equal(countryCode("Côte d’Ivoire"),'CI');
assert.equal(countryKey("  Côte  d’Ivoire "),'cote divoire');assert.equal(countryCode('Bolivia'),'BO');
console.log('All country checks passed:',ISO_COUNTRIES.length,'ISO 3166-1 entries +',EXTRA_NATIONALITIES.length,'UK nations.');
