import {test} from 'node:test';
import assert from 'node:assert/strict';
import {drawSocial,socialPages,SOCIAL_FORMATS,publicRows,chipCountsFinal,seatDrawAvailable,SEAT_DRAW_TITLE,SEAT_DRAW_WAIT} from '../dist/model.js';
import {withCanvas} from './canvas-stub.js';
import {sortSeats} from '../dist/seat-draw.js';

const genting={naturalWidth:1440,naturalHeight:620},band={naturalWidth:2000,naturalHeight:107};
const players=n=>Array.from({length:n},(_,i)=>({rank:i+1,name:'Synthetic Player '+String(i+1).padStart(2,'0'),flight:'A',chips:(n-i)*1000,table:20+Math.floor(i/9),seat:1+i%9}));
function draw(rows,format,page,seatLayout){
 const text=[],rects=[],images=[],arcs=[];
 const c={fillRect(x,y,w,h){rects.push({x,y,w,h,colour:this.fillStyle});},drawImage(...a){images.push(a);},save(){},restore(){},beginPath(){},arc(...a){arcs.push(a);},stroke(){},measureText(v){return {width:String(v).length*parseFloat(this.font.match(/[\d.]+px/)[0])*.55};},fillText(value,x,y,max){text.push({value:String(value),x,y,max,font:this.font});}};
 const canvas={getContext:()=>withCanvas(c)};drawSocial(canvas,rows,genting,{name:'Synthetic Cup',date:'2026-12-05'},band,{page,seatLayout},format);
 return {text};
}

test('Seat Draw needs final chip counts and valid seats; Final Chip Counts never waits for seats',()=>{
 assert.equal(seatDrawAvailable({final:false,seatsReady:true}),false,'provisional counts with seats imported');
 assert.equal(seatDrawAvailable({final:true,seatsReady:false}),false,'final counts without seats');
 assert.equal(seatDrawAvailable({final:true,seatsReady:true}),true,'final counts with valid seats');
 assert.equal(SEAT_DRAW_WAIT,'Seat Draw is available once chip counts are final.');
});

test('final state is the one the poster uses: single flight at once, multiple flights once every flight is in',()=>{
 const rows=[{flight:'A'},{flight:'B'}];
 assert.equal(chipCountsFinal({structure:'single'},rows),true);
 assert.equal(chipCountsFinal({structure:'multiple',flights:'3'},rows),false);
 assert.equal(chipCountsFinal({structure:'multiple',flights:'3',completedFlights:['C']},rows),true);
 assert.equal(chipCountsFinal({structure:'multiple',flights:'2'},rows),true);
});

test('29 players: both pages of the Seat Draw post and story carry the title on the left and the page on the right',()=>{
 const all=players(29);
 for(const format of [SOCIAL_FORMATS.square,SOCIAL_FORMATS.story]){
  const pages=socialPages(all,format);
  assert.equal(pages.length,2);
  pages.forEach((rows,i)=>{
   const page={number:i+1,total:2,totalPlayers:29,measureRows:all};
   const {text}=draw(rows,format,page,'compact');
   const title=text.find(t=>t.value===SEAT_DRAW_TITLE),pageLabel=text.find(t=>t.value===`PAGE ${i+1} OF 2`);
   assert(title,'title on page '+(i+1));assert(pageLabel,'page number on page '+(i+1));
   assert(title.x<pageLabel.x);
   assert(!text.some(t=>t.value==='SEAT DRAW'));
  });
  const chips=draw(pages[0],format,{number:1,total:2,totalPlayers:29,measureRows:all});
  assert(!chips.text.some(t=>t.value===SEAT_DRAW_TITLE),'the chip counts poster keeps its own label');
 }
});

test('29 players: positions come from the chip ranking before sorting and paging, and stay with each player',()=>{
 const records=Array.from({length:29},(_,i)=>({key:'k'+i,qualified:true,originalName:'Synthetic '+i,originalGdpr:'YES',nationality:'GB',flight:'A',chips:100000+i*7919}));
 const seats=new Map(records.map((r,i)=>[r.key,{table:40+(i%4),seat:1+Math.floor(i/4)}]));
 const rows=publicRows(records,seats);
 for(const format of [SOCIAL_FORMATS.square,SOCIAL_FORMATS.story]){
  const byChips=socialPages(sortSeats(rows,'chips'),format);
  assert.deepEqual(byChips.map(p=>p.map(r=>r.rank)),[Array.from({length:15},(_,i)=>i+1),Array.from({length:14},(_,i)=>i+16)]);
  const byTable=socialPages(sortSeats(rows,'table'),format).flat();
  for(const row of byTable){const original=rows.find(r=>r.table===row.table&&r.seat===row.seat);assert.equal(row.rank,original.rank);}
  const all=sortSeats(rows,'table');
  socialPages(all,format).forEach((pageRows,i)=>{
   const {text}=draw(pageRows,format,{number:i+1,total:2,totalPlayers:29,measureRows:all},'compact');
   for(const row of pageRows)assert(text.some(t=>t.value===String(row.rank)),'position '+row.rank+' drawn');
  });
 }
});

test('Seat Draw post and story: equal space between FLIGHT, seats, BB and CHIPS, the same on both pages',()=>{
 const all=players(29).map((r,i)=>({...r,flight:['A','B','C'][i%3],chips:(29-i)*137000+i}));
 const drawWith=(rows,format,page,seatLayout,tournament)=>{
  const text=[];const c={fillRect(){},drawImage(){},save(){},restore(){},beginPath(){},arc(){},stroke(){},measureText(v){return {width:String(v).length*parseFloat(this.font.match(/(\d+(?:\.\d+)?)px/)[1])*.6};},fillText(value,x,y){text.push({value:String(value),x,align:this.textAlign});}};
  const canvas={getContext:()=>withCanvas(c)};drawSocial(canvas,rows,genting,tournament,band,{page,seatLayout},format);return {text,layout:canvas.seatColumns};};
 const cases=[
  [{name:'Synthetic Cup',date:'2026-12-05',structure:'multiple',flights:'3',bb:'4000'},['flight','seat','bb','chips']],
  [{name:'Synthetic Cup',date:'2026-12-05',structure:'single',bb:'4000'},['seat','bb','chips']],
  [{name:'Synthetic Cup',date:'2026-12-05',structure:'multiple',flights:'3'},['flight','seat','chips']]];
 for(const [tournament,keys] of cases)for(const format of [SOCIAL_FORMATS.square,SOCIAL_FORMATS.story])for(const mode of ['compact','separate','stacked']){
  const pages=socialPages(all,format),drawn=pages.map((rows,i)=>drawWith(rows,format,{number:i+1,total:pages.length,totalPlayers:29,measureRows:all},mode,tournament));
  const {gap,columns}=drawn[0].layout;
  const expected=mode==='separate'?keys.flatMap(k=>k==='seat'?['seat','seat']:[k]):keys;
  assert.deepEqual(columns.map(col=>col.key),expected,JSON.stringify(tournament)+' '+mode);
  assert(gap>=16,'gap '+gap);
  for(let i=1;i<columns.length;i++)assert.equal(columns[i].left-columns[i-1].right,gap,'equal space '+mode);
  assert.deepEqual(drawn[1].layout,drawn[0].layout,'same positions on page 2');
  const chips=columns.at(-1).right,{text}=drawn[0];
  assert(text.some(t=>t.value==='CHIPS'&&t.x===chips&&t.align==='right'));
  if(keys.includes('bb')){const bbCol=columns.find(col=>col.key==='bb');assert(text.some(t=>t.value==='BB'&&t.x===bbCol.right&&t.align==='right'));}
  if(keys.includes('flight')){const f=columns[0];assert(text.some(t=>t.value==='FLIGHT'&&Math.abs(t.x-(f.left+f.right)/2)<1e-9&&t.align==='center'));}
 }
});

test('Seat Draw: the whole chip leader row takes the chips accent, on any page and for a shared top stack',()=>{
 const base=players(29).map((r,i)=>({...r,flight:['A','B','C'][i%3],chips:100000+i*1000,nationality:'GB'}));
 for(const tie of [false,true]){
  const all=base.map((r,i)=>i===27||(tie&&i===3)?{...r,chips:999000}:r);
  const leaders=all.filter(r=>r.chips===999000).map(r=>r.name);
  for(const format of [SOCIAL_FORMATS.square,SOCIAL_FORMATS.story])for(const mode of ['compact','separate','stacked']){
   const pages=socialPages(all,format);
   pages.forEach((rows,i)=>{
    const text=[];const c={fillRect(){},drawImage(){},save(){},restore(){},beginPath(){},arc(){},stroke(){},measureText(v){return {width:String(v).length*parseFloat(this.font.match(/(\d+(?:\.\d+)?)px/)[1])*.6};},fillText(value,x,y){text.push({value:String(value),colour:this.fillStyle});}};
    drawSocial({getContext:()=>withCanvas(c)},rows,genting,{name:'Synthetic Cup',date:'2026-12-05',structure:'multiple',flights:'3',bb:'4000'},band,{page:{number:i+1,total:pages.length,totalPlayers:29,measureRows:all},seatLayout:mode},format);
    const accent=text.find(t=>t.value==='999,000')?.colour??text.find(t=>t.value==='SYNTHETIC CUP')?.colour;
    for(const r of rows){
     const nameAt=text.findIndex(t=>t.value===r.name),chipsAt=text.findIndex(t=>t.value===r.chips.toLocaleString('en-GB'));
     const rowText=text.slice(nameAt-1,chipsAt+2);
     const isLeader=leaders.includes(r.name);
     if(text.some(t=>t.value==='999,000'))assert.equal(text[nameAt].colour===accent,isLeader,`${r.name} ${mode} name colour`);
     if(isLeader)assert(rowText.every(t=>t.colour===accent),`${r.name} ${mode}: every field in the accent `+JSON.stringify(rowText));
    }
   });
   assert(pages.at(-1).some(r=>leaders.includes(r.name)),'a leader is on the last page');
  }
 }
});
