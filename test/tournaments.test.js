import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readTournamentForm,newTournament,tournamentMeta,tournamentStatus,putTournament,groupTournaments,formatMoney,hasSeatDraw} from '../dist/tournaments.js';
import {serializeSessionBackup,parseSessionBackup} from '../dist/session-backup.js';

const form={name:'  Friday   Deepstack ',date:'2026-12-04',time:'19.00',buyIn:'£1,100',gtd:'25,000',flights:'3'};

test('My Tournaments form: tidy values, buy-in and guarantee in pounds, flights set the structure',()=>{
 const {errors,value}=readTournamentForm(form);
 assert.deepEqual(errors,[]);
 assert.deepEqual(value,{name:'Friday Deepstack',date:'2026-12-04',time:'19:00',buyIn:'1100',gtd:'25000',flights:'3',structure:'multiple'});
 assert.equal(readTournamentForm({...form,flights:'1'}).value.structure,'single');
 assert.equal(readTournamentForm({...form,gtd:''}).errors.length,0,'guarantee is optional');
});

test('My Tournaments form: clear messages for missing or wrong values',()=>{
 const {errors}=readTournamentForm({name:'',date:'2026-02-30',time:'25:00',buyIn:'abc',gtd:'1.234',flights:'9'});
 assert.equal(errors.length,6);
 assert.match(readTournamentForm({...form,time:''}).errors[0],/start time/);
});

test('money is shown in pounds',()=>{
 assert.equal(formatMoney('1100'),'£1,100');assert.equal(formatMoney('22.5'),'£22.50');assert.equal(formatMoney(''),'');
});

test('a new tournament keeps the logos and poster settings but nothing from the previous players',()=>{
 const current={design:'{"left":"x"}',exportFormat:'story',showFlags:false,officialSeats:[{playerId:'1',name:'A',table:'1',seat:'1'}],completedFlights:['A'],prizePool:'9000',name:'Old'};
 const t=newTournament(readTournamentForm(form).value,current);
 assert.equal(t.design,'{"left":"x"}');assert.equal(t.exportFormat,'story');assert.equal(t.showFlags,false);
 assert.equal(t.officialSeats,undefined);assert.equal(t.completedFlights,undefined);assert.equal(t.prizePool,'');
 assert.equal(t.name,'Friday Deepstack');assert.equal(t.buyIn,'1100');
 // It is a valid saved session with no files yet, and the buy-in survives the backup checks.
 const back=parseSessionBackup(serializeSessionBackup([],t));
 assert.equal(back.files.length,0);assert.equal(back.tournament.buyIn,'1100');assert.equal(back.tournament.flights,'3');
});

test('list entry: status follows the results, completed is kept, Seat Draw is detected',()=>{
 const t=newTournament(readTournamentForm(form).value);
 const empty=tournamentMeta(parseSessionBackup(serializeSessionBackup([],t)),{id:'a',savedAt:'2026-12-01T10:00:00Z'});
 assert.equal(tournamentStatus(empty),'upcoming');assert.equal(empty.buyIn,'1100');assert.equal(empty.gtd,'25000');assert.equal(empty.seatDraw,false);
 assert.equal(empty.createdAt,'2026-12-01T10:00:00Z');
 const withFiles={...empty,files:2,qualified:30};assert.equal(tournamentStatus(withFiles),'in-progress');
 const later=tournamentMeta(parseSessionBackup(serializeSessionBackup([],{...t,officialSeats:[{playerId:'1',name:'A',table:'1',seat:'2'}]})),{id:'a',previous:{...empty,completed:true}});
 assert.equal(later.completed,true);assert.equal(later.createdAt,'2026-12-01T10:00:00Z');assert.equal(later.seatDraw,true);
 assert.equal(tournamentStatus(later),'completed');
 assert.equal(hasSeatDraw({officialSeats:[{}],seatsOff:true}),false,'a removed Seat Draw does not count');
});

test('list: entries are kept by id, open ones soonest first, completed newest first',()=>{
 let index=[];
 index=putTournament(index,{id:'a',name:'A',date:'2026-12-10',files:0});
 index=putTournament(index,{id:'b',name:'B',date:'2026-12-04',files:1});
 index=putTournament(index,{id:'c',name:'C',date:'2026-11-20',files:3,completed:true});
 index=putTournament(index,{id:'d',name:'D',date:'2026-11-27',files:3,completed:true});
 index=putTournament(index,{id:'a',name:'A renamed',date:'2026-12-10',files:0});
 assert.equal(index.length,4);
 const {open,completed}=groupTournaments(index);
 assert.deepEqual(open.map(e=>e.name),['B','A renamed']);
 assert.deepEqual(completed.map(e=>e.id),['d','c']);
});

test('page layout: navigation, My Tournaments page and the V55 screen as the Day 2 page',async()=>{
 const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
 for(const id of ['nav-tournaments','nav-day2','page-tournaments','page-day2','tournament-form','tf-name','tf-date','tf-time','tf-buyin','tf-gtd','tf-flights','tournaments-open','tournaments-done','active-tournament-bar'])assert(html.includes(`id="${id}"`),id);
 const day2=html.indexOf('id="page-day2"');
 assert(day2>html.indexOf('id="page-tournaments"'));
 assert(html.indexOf('id="panel-tournament"')>day2&&html.indexOf('id="panel-history"')>day2,'all eight V55 panels sit on the Day 2 page');
});
