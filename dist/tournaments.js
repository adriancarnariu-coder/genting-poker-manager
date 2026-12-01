// Operations: My Tournaments. Each tournament is a saved session (see session-backup.js) kept in this
// browser's tournament history; this module holds the list logic only, so it can be tested in Node.
import {validTournamentTime,formatTournamentTime} from './model.js';
import {backupSummary} from './session-backup.js';

export const ACTIVE_TOURNAMENT_KEY='genting-active-tournament-v1';
const money=value=>String(value??'').replace(/[£,\s]/g,'');
export const validMoney=value=>money(value)===''||/^\d{1,9}(\.\d{1,2})?$/.test(money(value));
export function formatMoney(value){const text=money(value);if(!text||!validMoney(text))return '';const n=Number(text);return '£'+n.toLocaleString('en-GB',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2});}

// Checks the My Tournaments form. Returns {errors, value}; value holds only the tournament details it sets.
export function readTournamentForm(input={}){
 const errors=[],name=String(input.name??'').trim().replace(/\s+/g,' '),date=String(input.date??''),time=formatTournamentTime(String(input.time??'').trim());
 const buyIn=money(input.buyIn),gtd=money(input.gtd),flights=String(input.flights??'1');
 if(!name)errors.push('Enter the tournament name.');else if(name.length>80)errors.push('The tournament name is too long (80 characters at most).');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)errors.push('Choose the tournament date.');
 if(!time)errors.push('Enter the start time, for example 19:00.');else if(!validTournamentTime(time))errors.push('Enter the start time as HH:MM, for example 19:00.');
 if(!validMoney(buyIn))errors.push('Enter the buy-in in pounds, for example 120.');
 if(!validMoney(gtd))errors.push('Enter the guarantee in pounds, for example 25000, or leave it empty.');
 if(!/^[1-8]$/.test(flights))errors.push('Choose the number of flights (1 to 8).');
 return {errors,value:{name,date,time,buyIn,gtd,flights,structure:flights==='1'?'single':'multiple'}};
}

// Poster settings and header design carried from the current workspace into a new tournament, so staff do not
// pick the logos again each time. Players, prizes, completed flights and the Seat Draw are never carried over.
export const CARRIED_SETTINGS=['design','exportFormat','showFlags','backgroundStyle','seatLayout','seatSort'];
export function newTournament(details,current={}){
 const carried=Object.fromEntries(CARRIED_SETTINGS.filter(key=>key in current).map(key=>[key,current[key]]));
 return {...carried,name:details.name,date:details.date,time:details.time,buyIn:details.buyIn,gtd:details.gtd,flights:details.flights,structure:details.structure,paid:'',bb:'',prizePool:'',firstPrize:'',minCash:'',day2Start:'',day:'',flightName:''};
}

export const hasSeatDraw=t=>!!t&&t.seatsOff!==true&&Array.isArray(t.officialSeats)&&t.officialSeats.length>0;
// List entry for one tournament. `previous` keeps what only the list knows (completed, created time, buy-in).
export function tournamentMeta(backup,{id,previous={},savedAt=new Date().toISOString()}={}){
 const t=backup.tournament||{},summary=backupSummary(backup);
 return {id,name:String(t.name||'').trim(),date:String(t.date||''),time:String(t.time||''),qualified:summary.qualified,files:summary.files,savedAt,
  buyIn:String(t.buyIn??previous.buyIn??''),gtd:String(t.gtd||''),flights:String(t.flights||''),seatDraw:hasSeatDraw(t),
  completed:previous.completed===true,createdAt:previous.createdAt||savedAt};
}
export function tournamentStatus(entry){return entry.completed===true?'completed':entry.files>0?'in-progress':'upcoming';}
export const STATUS_LABEL={upcoming:'Upcoming','in-progress':'Results in progress',completed:'Completed'};

// Put an entry in the list by id (a rename keeps the same tournament). Nothing is dropped.
export function putTournament(index,entry){
 const list=(Array.isArray(index)?index:[]).filter(item=>item&&typeof item.id==='string'&&item.id!==entry.id);
 return [entry,...list].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.savedAt||'').localeCompare(a.savedAt||''));
}
// Open tournaments first, soonest date first; completed ones after, newest first.
export function groupTournaments(index){
 const list=Array.isArray(index)?index.filter(item=>item&&typeof item.id==='string'):[];
 const open=list.filter(item=>tournamentStatus(item)!=='completed').sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(a.time||'').localeCompare(b.time||''));
 const completed=list.filter(item=>tournamentStatus(item)==='completed').sort((a,b)=>(b.date||'').localeCompare(a.date||''));
 return {open,completed};
}
