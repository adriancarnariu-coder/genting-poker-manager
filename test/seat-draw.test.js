import {test} from 'node:test';
import assert from 'node:assert/strict';
import XLSX from '../dist/vendor/xlsx.full.min.cjs';
import {parseWorkbook,publicRows,headerText,drawSocial,drawLeaderboard,layout,socialPages,leaderboardPages,SOCIAL_FORMATS} from '../dist/model.js';
import {seatCells,resolveSeats,sortSeats} from '../dist/seat-draw.js';
import {parseSessionBackup,serializeSessionBackup} from '../dist/session-backup.js';
import {withCanvas} from './canvas-stub.js';

const workbook = rows => {
 const wb=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Synthetic');
 return XLSX.write(wb,{type:'array',bookType:'xlsx'});
};
const players=[
 {key:'a',qualified:true,playerId:'10',originalName:'Alpha Demo',originalGdpr:'YES',nationality:'GB',flight:'A',chips:9000},
 {key:'b',qualified:true,playerId:'20',originalName:'Beta Demo',originalGdpr:'NO',nationality:'FR',flight:'Turbo',chips:15000}
];
const official=[
 {playerId:'10',name:'Alpha Demo',table:'24',seat:'3'},
 {playerId:'',name:' beta   demo ',table:'23',seat:'1'}
];

test('combined and separate imports use the existing workbook reader and leave chip-only files optional',()=>{
 const base=['Player Name','Chips','Qualifying Flight','GDPR Status','Nationality'];
 const row=['Alpha Demo',9000,'Turbo','YES','GB'];
 const [chipOnly]=parseWorkbook(XLSX,workbook([base,row]),'chips.xlsx');
 assert.equal(resolveSeats([chipOnly],null).imported,false);
 const [combined]=parseWorkbook(XLSX,workbook([[...base,'Table Number','Seat Number'],[...row,24,3]]),'combined.xlsx');
 assert.equal(combined.flight,'Turbo');
 assert.deepEqual(resolveSeats([combined],null).assignments.get(combined.key),{table:24,seat:3});
 const [sheet]=parseWorkbook(XLSX,workbook([['Place','Person','Desk'],[3,'Alpha Demo',24]]),'seats.xlsx','seat');
 assert.deepEqual(seatCells(sheet.rows[1],{seat:0,name:1,table:2}),{...official[0],playerId:''});
});

test('matches unique IDs and normalised names, detects contradictions, and accepts manual correction',()=>{
 assert.equal(resolveSeats(players,official).ready,true);
 const broken=[{...official[0],name:'Beta Demo'}, {...official[1],seat:'',table:'-1'}];
 const report=resolveSeats(players,broken);
 assert.match(report.issues.join(' '),/conflicting Player ID.*invalid Table.*missing Seat/);
 const edits={0:{key:'a',table:'24',seat:'3'},1:{table:'23',seat:'1'}};
 assert.equal(resolveSeats(players,broken,edits).ready,true);
 assert.match(resolveSeats(players,[{...official[0],playerId:'99'}]).issues.join(' '),/unmatched player/);
 assert.match(resolveSeats([...players,{...players[1],key:'c'}],official).issues.join(' '),/ambiguous/);
 assert.match(resolveSeats(players,[official[0],official[0]]).issues.join(' '),/duplicate player.*duplicate Table\/Seat/);
 assert.match(resolveSeats(players,[official[0],{...official[1],table:'24',seat:'3'}]).issues.join(' '),/duplicate Table\/Seat/);
});

test('Seat Draw uses the same GDPR projection and independent sorting before pagination',()=>{
 const {assignments}=resolveSeats(players,official);
 const rows=publicRows(players,assignments);
 assert.equal(rows[0].name,'B. D.');
 assert.equal(rows[0].nationality,'—');
 assert.deepEqual(sortSeats(rows,'name').map(row=>row.name),['Alpha Demo','B. D.']);
 assert.deepEqual(sortSeats(rows,'chips').map(row=>row.name),['B. D.','Alpha Demo']);
 assert.deepEqual(sortSeats(rows,'table').map(row=>row.table),[23,24]);
 assert.deepEqual(publicRows(players).map(row=>row.rank),[1,2]);
 assert(!rows.some(row=>'playerId' in row));
});

test('explicit completion handles zero qualifiers and deduplicates completion evidence',()=>{
 const rows=publicRows(players);
 assert.equal(headerText({structure:'single'},rows).final,true);
 assert.equal(headerText({structure:'multiple',flights:'2'},rows).final,false);
 assert.equal(headerText({structure:'multiple',flights:'2',completedFlights:['A','B','B']},rows).final,true);
});

test('backup round trips official and combined seat data, corrections and preferences',()=>{
 const details={name:'Demo',date:'',time:'',officialSeats:official,seatEdits:{0:{table:'24',seat:'3',key:'a'}},
  posterType:'both',seatLayout:'stacked',seatSort:'name',completedFlights:['A','B'],flightPrizes:{B:'0'}};
 const files=[{id:'f',filename:'demo.xlsx',records:[{...players[0],table:'24',seat:'3'},players[1]]}];
 const restored=parseSessionBackup(serializeSessionBackup(files,details));
 assert.deepEqual(restored.tournament,details);
 assert.deepEqual(restored.files,files);
 assert.equal(resolveSeats(restored.files[0].records,restored.tournament.officialSeats,restored.tournament.seatEdits).ready,true);
});

const logo={naturalWidth:1440,naturalHeight:620}, band={naturalWidth:2000,naturalHeight:107};
function draw(rows, seatLayout, structure, format, page){
 const text=[],pill=[];
 const context=withCanvas({
  fillRect(){},roundRect(...args){pill.push(args);},
  measureText(value){return {width:String(value).length*parseFloat(this.font.match(/[\d.]+px/)[0])*.55};},
  fillText(value,x,y,width){text.push({value:String(value),x,y,width,font:this.font});}
 });
 const canvas={getContext:()=>context};
 const details={name:'Synthetic Deepstack Opener',date:'2026-12-03',time:'16:15',structure,flights:'2',completedFlights:['B'],bb:'6000',prizePool:'51120'};
 const branding={seatLayout,page};
 if(format)drawSocial(canvas,rows,logo,details,band,branding,format);
 else drawLeaderboard(canvas,rows,logo,details,band,1,branding);
 return {canvas,text,pill};
}

test('all poster layouts keep official seats, aligned prize pill and balanced page limits',()=>{
 for(const count of [10,20,21,40,44,69,153]){
  const all=Array.from({length:count},(_,i)=>({rank:i+1,name:i===0?'Exceptionally long synthetic demonstration player name':'P '+i,
   flight:i%2?'A':'Turbo',chips:10000000-i,table:24+Math.floor(i/8),seat:1+i%8}));
  for(const format of [SOCIAL_FORMATS.square,SOCIAL_FORMATS.story,null]){
   const pages=format?socialPages(all,format):leaderboardPages(all), first=layout(pages[0].length);
   const sizes=pages.map(rows=>rows.length);
   assert(Math.max(...sizes)<= (format?20:40));
   assert(Math.max(...sizes)-Math.min(...sizes)<=1);
   for(const structure of ['single','multiple'])for(const mode of ['compact','separate','stacked']){
    let width,height;
    pages.forEach((rows,index)=>{
     const page=pages.length>1?{number:index+1,total:pages.length,totalPlayers:count,measureRows:all,sections:first.sections,rows:first.rows,maxRows:sizes[0]}:undefined;
     const drawResult=draw(rows,mode,structure,format,page);
     const {canvas,text,pill}=drawResult,labels=text.map(row=>row.value);
     assert(labels.includes('FINAL CHIP COUNTS & SEAT DRAW'));
     assert(rows.every(row=>labels.includes(String(row.rank))),'every Seat Draw row shows its Day 2 position');
     assert(!labels.includes('RANK'));
     assert.equal(labels.includes('FLIGHT'),structure==='multiple');
     assert(labels.includes('BB'));
     assert(labels.includes('CHIPS'));
     assert.equal(labels.filter(label=>label.startsWith('Table ')).length,mode==='stacked'?rows.length:0);
     const info=text.find(row=>row.value.endsWith(' qualified'));
     assert(Math.abs(pill[0][0]+pill[0][2]/2-info.x)<1e-6);
     assert(pill[0][1]>info.y);
     assert(text.every(row=>row.width===undefined||(row.width>0&&row.y>0)));
     if(index===0){width=canvas.width;height=canvas.height;}
     else assert.deepEqual([canvas.width,canvas.height],[width,height]);
    });
   }
  }
 }
});
