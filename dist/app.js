import {resolveSeats, seatCells, seatHeaders, sortSeats} from './seat-draw.js';
import {supportsSaveAs,saveJpegAs} from './jpeg-save-as.js';
import {displayRows,loadedFlights,readyMessage,uniqueFilename,PRESET_KEY,makePreset,parsePresets,upsertPreset,removePreset} from './view-mode.js';
import {mountClockPicker} from './clock-picker.js';
import {serializeSessionBackup,parseSessionBackup,backupSummary,backupLimit,HISTORY_INDEX_KEY,historyKey,historyMeta,upsertHistory,removeHistory} from './session-backup.js';
import {ACTIVE_TOURNAMENT_KEY,readTournamentForm,newTournament,tournamentMeta,tournamentStatus,STATUS_LABEL,putTournament,groupTournaments,formatMoney} from './tournaments.js';
import {createJpegArtifact,retireJpegArtifact,shareJpegArtifact,jpegDataUrl} from './jpeg-actions.js';
import {readExcelFile,readBytes,preloadExcelLibrary} from './excel-import.js';
import {resolveCountry,flagCode,flagUrl,preloadFlags,countryChoices,rememberCountryChoice,UNKNOWN_FLAG_CODE} from './countries.js';
import {recordStartup,checkForUpdate,applyUpdate} from './updates.js';
import {backgroundNote,visibleCrop,logoKeys,exportFilename,checkLogoFile,displayDate,logoPalette,logoColours,paletteFromHex,baseColour} from './branding.js';
import {chipCountsFinal,seatDrawAvailable,SEAT_DRAW_WAIT,publicRows,staffRows,filterRows,invalidRecords,duplicateGroups,drawLeaderboard,leaderboardPages,layout,exportChecks,dayTheme,DAY_NAMES,dayIndex,exportSummary,flightCount,flightsToPlay,FLIGHT_LETTERS,SOCIAL_FORMATS,socialPages,drawSocial,loadLeaderboardFont,needsConsentReload,normalizeFlight,flightValue,validTournamentTime,formatTournamentTime,duplicateResolved,droppedKeys,unresolvedDuplicates,duplicateDecision,sharedPlayerId,highestStack,highestPerPlayerId,qualifiedFrom,text,tournamentStructure} from './model.js';
const $=s=>document.querySelector(s),el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;return n;},fmt=n=>n.toLocaleString('en-GB');
// Staff table: flag, original Excel value and, when the country is not recognised for sure, a manual choice that is
// remembered for the same spelling. The original value is never changed.
function nationalityCell(value){
 const td=document.createElement('td'),r=resolveCountry(value);
 if(r.status==='empty'){td.textContent=String(value??'')||'—';return td;}
 const img=document.createElement('img');img.className='flag-icon';img.src=flagUrl(r.status==='recognised'?r.code:UNKNOWN_FLAG_CODE);img.alt=r.status==='recognised'?r.name:'Unknown flag';img.width=20;img.height=15;
 td.append(img,document.createTextNode(' '+String(value)));
 if(r.status==='recognised'&&r.name.toLowerCase()!==String(value).trim().toLowerCase())td.title=r.name+(r.manual?' (chosen manually)':'');
 if(r.status!=='recognised'||r.manual){
  if(!r.manual){const badge=el('small',r.status==='ambiguous'?' Ambiguous':' Unrecognised');badge.className='country-warning';td.append(badge);}
  const select=document.createElement('select');select.className='country-choice';select.setAttribute('aria-label',`Choose the country for "${String(value)}"`);
  const first=el('option',r.manual?'Clear manual choice':'Choose country…');first.value='';select.append(first);
  for(const c of countryChoices()){const o=el('option',c.name);o.value=c.code;if(r.manual&&c.code===r.code)o.selected=true;select.append(o);}
  select.onchange=()=>{try{rememberCountryChoice(value,select.value);}catch(e){$('#status').textContent=e.message;}invalidate();render();};
  td.append(select);
 }
 return td;
}
let presentation=false;
let seatsOff=false,officialSeats=null,seatEdits={},completedFlights=[],flightPrizes={},seatReport,posterSets={},pendingSeatSheets=[];
const posterType=$('#poster-type'),seatLayout=$('#seat-layout'),seatSort=$('#seat-sort'),previewType=$('#preview-type');
const structureInput=$('#tournament-structure'),dayInput=$('#tournament-day'),flightNameInput=$('#flight-name');
// Header logos and colour source. Saved details without a design keep the original look: Genting left, the
// tournament's saved logo right, background matched to the right logo.
const DEFAULT_DESIGN={left:{src:'genting',scale:1},right:{src:'tournament',scale:1},source:'right',manual:{primary:'#C8102E',secondary:'#1F2A44'},palette:null};
function parseDesign(value){try{const d=typeof value==='string'&&value?JSON.parse(value):null;if(!d||typeof d!=='object')return structuredClone(DEFAULT_DESIGN);const side=v=>({src:typeof v?.src==='string'?v.src.slice(0,80):'',scale:Math.min(1.5,Math.max(.5,Number(v?.scale)||1))});const hex=v=>/^#[0-9a-f]{6}$/i.test(v)?v.toUpperCase():null;return {left:side(d.left),right:side(d.right),source:['left','right','both','manual'].includes(d.source)?d.source:'left',manual:{primary:hex(d.manual?.primary)||'#C8102E',secondary:hex(d.manual?.secondary)||'#1F2A44'},palette:d.palette&&typeof d.palette==='object'?d.palette:null};}catch{return structuredClone(DEFAULT_DESIGN);}}
let design=structuredClone(DEFAULT_DESIGN);
const LIB_INDEX='logolib:index',libItemKey=id=>'logolib:item:'+id,libCache=new Map();let libIndex=[],currentSlots={left:null,right:null};
let db,state={revision:0,files:[]},busy=false,undo=null,timer,url,exportRevision=0,storageMode='loading',jpegArtifact=null,jpegPages=[],pageIndex=0,backupUndo=null,pendingBackup=null,backupUrl=null;
const records=()=>state.files.flatMap(f=>f.records.map(r=>({...r,fileId:f.id,sourceFilename:f.filename})));
const logo=new Image();logo.src='logo-ui.svg';const responsibleBand=new Image();responsibleBand.src='responsible-gambling.png';
function invalidate(){exportRevision++;$('#jpeg-save-help').open=false;closeJpegViewer();for(const page of Object.values(posterSets).flat())retireJpegArtifact(page);
posterSets={};$('#preview-type-field').hidden=$('#export-both').hidden=true;if($('#preview-label'))$('#preview-label').textContent='';if($('#download-all'))$('#download-all').hidden=true;jpegPages=[];pageIndex=0;$('#jpeg-pages').hidden=true;jpegArtifact=null;url=null;for(const id of ['download','open-jpeg','share-jpeg','jpeg-save-help'])$('#'+id).hidden=true;$('#download').removeAttribute('href');$('#open-jpeg').removeAttribute('href');$('#jpeg-action-status').textContent='';$('#jpeg').hidden=true;$('#jpeg').removeAttribute('src');$('#export-status').textContent='';}
function changed(){invalidate();$('#policy').checked=false;}
function closeUndo(){clearTimeout(timer);undo=null;$('#undo-bar').hidden=true;}
function render(){queueMicrotask(updateExportChecks);if(typeof historyReady!=='undefined'&&historyReady)queueMicrotask(renderHistory);const all=records(),rows=displayRows(all,presentation),invalid=invalidRecords(all,{structure:structureInput.value}),groups=duplicateGroups(all);$('#loaded-flights').textContent=loadedFlights(all).length?'Qualified from: '+loadedFlights(all).join(' · '):'Qualified from: —';$('#file-summary').textContent=state.files.length+' '+(state.files.length===1?'file':'files')+' · '+rows.length+' qualified '+(rows.length===1?'player':'players');$('#generate').classList.toggle('export-secondary',!!jpegArtifact);$('#file-count').textContent=state.files.length;$('#player-count').textContent=rows.length;$('#chip-total').textContent=fmt(rows.reduce((s,r)=>s+(r.chips||0),0));$('#files').replaceChildren();
 for(const f of state.files){const li=el('li',''),desc=el('span',f.filename);desc.append(el('small',`${f.records.length} records · ${f.records.filter(r=>r.qualified).length} qualified`));const replace=el('button','REPLACE'),remove=el('button','REMOVE');replace.setAttribute('aria-label',`Replace ${f.filename}`);remove.className='remove-file';remove.setAttribute('aria-label',`Remove ${f.filename}`);replace.disabled=remove.disabled=busy;replace.onclick=()=>{const input=$('#replace-upload');input.value='';input.onchange=()=>{const files=Array.from(input.files||[]);input.value='';addFiles(files,f.id);};input.click();};remove.onclick=()=>removeFile(f.id);li.append(desc,replace,remove);$('#files').append(li);}
 if(!state.files.length)$('#files').append(el('li','No files uploaded yet.'));
 const filtered=filterRows(rows,{name:$('#search-name').value,nationality:presentation?'':$('#search-nationality').value,flight:$('#search-flight').value,chipCount:$('#search-chips').value});
 $('#filter-error').textContent=filtered.error;$('#search-chips').setAttribute('aria-invalid',String(!!filtered.error));
 $('#clear-filters').hidden=!['search-name','search-nationality','search-flight','search-chips'].some(id=>$('#'+id).value.length>0);
 $('#found-count').textContent=filtered.rows.length;
 $('#rows').replaceChildren(...filtered.rows.map(r=>{const tr=el('tr','');[r.rank,r.name,r.nationality,r.flight,r.chips===null?'Needs review':fmt(r.chips)].forEach((v,i)=>tr.append(i===2&&!presentation?nationalityCell(v):el('td',v)));return tr;}));if(!filtered.rows.length){const tr=el('tr',''),td=el('td',rows.length?'No players match the filters':'The leaderboard appears automatically after upload.');td.colSpan=5;tr.append(td);$('#rows').append(tr);}
 $('#errors').replaceChildren(...invalid.map(r=>el('p',qualifiedFrom(flightValue(r))==='—'?`${r.sourceFilename} · row ${r.sourceRow}: no flight. With Multiple flights every player needs a flight (Day 1A–1H or a name such as Turbo Flight); choose Single flight if the event has only one.`:`${r.sourceFilename} · row ${r.sourceRow}: check the name and ChipCount. Replace the file with the corrected workbook.`)));
 {const unknown=staffRows(all).filter(r=>['unrecognised','ambiguous'].includes(resolveCountry(r.nationality).status));if(unknown.length)$('#errors').append(el('p',`${unknown.length} ${unknown.length===1?'player has a nationality':'players have nationalities'} that could not be matched to a country (${[...new Set(unknown.map(r=>r.nationality))].join(', ')}). A neutral flag is shown; choose the country in the table.`));}
 for(const r of all.filter(r=>r.nationalityConflict))$('#errors').append(el('p',`${r.sourceFilename} · row ${r.sourceRow}: conflicting nationalities in the source. A dash is shown; check and replace the corrected source.`));
 for(const r of all.filter(r=>r.consentConflict))$('#errors').append(el('p',`${r.sourceFilename} · row ${r.sourceRow}: conflicting consent columns. The JPEG will use initials; check and replace the corrected source.`));
 for(const f of state.files){if(f.records.some(needsConsentReload))$('#errors').append(el('p',`${f.filename}: this older import has no saved GDPR/JPOT source. Upload or replace the file to read JPOT; until then, the JPEG uses initials.`));}
 renderDuplicates(groups);
 $('#save-backup').setAttribute('aria-disabled',String(busy||storageMode==='loading'));$('#restore-backup-file').disabled=$('#confirm-backup-restore').disabled=$('#cancel-backup-restore').disabled=$('#undo-backup-restore').disabled=busy||storageMode==='loading';$('#undo-backup-restore').hidden=!backupUndo;
 updateSeatControls(all);
 $('#upload').disabled=$('#replace-upload').disabled=busy||storageMode==='loading';$('#undo').disabled=busy;$('#generate').disabled=busy||!rows.length||invalid.length>0||!$('#policy').checked||groups.some(g=>!duplicateResolved(g));{const both=$('#generate-both');if(both){both.disabled=$('#generate').disabled||posterType.querySelector('option[value=both]').disabled;both.title=posterType.querySelector('option[value=both]').disabled?($('#seat-final-note')&&!$('#seat-final-note').hidden?SEAT_DRAW_WAIT:'Import a valid official Seat Draw first.'):'';both.hidden=posterType.value==='both';}}
}
function confirmReplace(name,existing){try{return window.confirm(`"${name}" is already loaded (${existing.records.length} records).\n\nOK: replace the loaded file.\nCancel: keep both files.`);}catch{return false;}}
// Open the review panel only when new unresolved groups appear, so staff can collapse it while filtering.
let openDuplicateCount=0;
function renderDuplicates(groups){
 const open=groups.filter(g=>!duplicateResolved(g));
 $('#review').hidden=!groups.length;if(open.length>openDuplicateCount)$('#review').open=true;openDuplicateCount=open.length;
 $('#review summary').textContent=open.length?`Potential duplicates — ${open.length} of ${groups.length} ${groups.length===1?'group':'groups'} to review`:`Potential duplicates — all ${groups.length} resolved`;
 $('#duplicates-keep-highest').hidden=!open.some(g=>sharedPlayerId(g));$('#duplicates-keep-highest').disabled=busy;
 $('#duplicate-list').replaceChildren(...groups.map(g=>{
  const resolved=duplicateResolved(g),distinct=resolved&&g[0].duplicateStatus==='distinct',best=highestStack(g),perId=highestPerPlayerId(g),suggested=perId||new Set([best.key]),id=sharedPlayerId(g),box=el('div',''),title=el('p',''),list=el('ul',''),actions=el('div',''),kept=g.filter(r=>r.duplicateStatus!=='drop').length;
  box.className='duplicate-group'+(resolved?' resolved':'');actions.className='actions';
  title.append(el('strong',resolved?(distinct?'Resolved · different players, all kept':`Resolved · ${kept} of ${g.length} kept`):'Needs review'),el('span',id?` · same Player ID ${id}`:' · same name, different or missing Player ID'+(resolved?'':' — tick the records to keep')));
  for(const r of g){const detail=`${text(r.originalName)||'—'} · ID ${text(r.playerId)||'—'} · ${qualifiedFrom(flightValue(r))} · ${r.chips===null?'chips need review':fmt(r.chips)+' chips'} · ${r.sourceFilename}, row ${r.sourceRow}`,li=el('li','');
   if(resolved){const tag=el('b',r.duplicateStatus==='drop'?'REMOVED':'KEPT');li.append(tag,' '+detail);if(r.duplicateStatus==='drop')li.className='removed';}
   else{const label=el('label',''),tick=el('input','');tick.type='checkbox';tick.className='duplicate-keep';tick.value=r.key;tick.checked=suggested.has(r.key);tick.disabled=busy;tick.setAttribute('aria-label','Keep '+detail);label.append(tick,' ');if(r===best)label.append(el('b','HIGHEST STACK'),' ');label.append(detail);li.append(label);}
   list.append(li);}
  const button=(label,action)=>{const b=el('button',label);b.type='button';b.disabled=busy;b.onclick=()=>decideDuplicates([g],action);return b;};
  if(resolved)actions.append(button('UNDO DECISION','reset'));else{actions.append(button(perId?'KEEP HIGHEST STACK ONLY':'KEEP HIGHEST STACK','highest'));if(perId)actions.append(button('KEEP HIGHEST PER PLAYER ID','per-id'));const save=el('button','SAVE TICKED RECORDS');save.type='button';save.disabled=busy;save.onclick=()=>{const keys=[...box.querySelectorAll('.duplicate-keep:checked')].map(c=>c.value);if(!keys.length){$('#status').textContent='Tick at least one record to keep.';return;}decideDuplicates([g],'select',keys);};actions.append(save,button('DIFFERENT PLAYERS · KEEP ALL','distinct'));}
  box.append(title,list,actions);return box;}));
}
async function decideDuplicates(groups,action,keepKeys){if(busy||!groups.length)return;const updates=new Map();try{for(const g of groups)for(const [key,value] of duplicateDecision(g,action,keepKeys))updates.set(key,value);}catch(e){$('#status').textContent=e.message;return;}busy=true;render();try{await commit(state.files.map(f=>({...f,records:f.records.map(r=>{if(!updates.has(r.key))return r;const next={...r,...updates.get(r.key)};for(const k of ['duplicateStatus','duplicateGroup'])if(next[k]===undefined)delete next[k];return next;})})));changed();closeUndo();$('#status').textContent=action==='reset'?'Duplicate decision removed. Review the group again.':`Duplicate decision saved for ${groups.length} ${groups.length===1?'group':'groups'}. Leaderboard updated automatically.`;}catch(e){$('#status').textContent=e.message;}finally{busy=false;render();}}
$('#duplicates-keep-highest').onclick=()=>decideDuplicates(unresolvedDuplicates(records()).filter(g=>sharedPlayerId(g)),'highest');
async function commit(files,{restoreUndo=null}={}){if(storageMode==='session'){state={revision:state.revision+1,files};backupUndo=restoreUndo;if(!restoreUndo)clearBackupReview();return;}const expected=state.revision;const next={revision:expected+1,files};await new Promise((resolve,reject)=>{const tx=db.transaction('state','readwrite'),store=tx.objectStore('state');let conflict=false;store.get('workspace').onsuccess=e=>{if((e.target.result?.revision||0)!==expected){conflict=true;tx.abort();return;}store.put(next,'workspace');if(restoreUndo)store.put({...restoreUndo,revision:next.revision},'backup-undo');else store.delete('backup-undo');};tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(Error(conflict?'This workspace was changed in another tab. Reload the page before continuing.':'Saving failed. Existing files have been kept.'));});state=next;backupUndo=restoreUndo;if(!restoreUndo)clearBackupReview();}
async function addFiles(incoming,replaceId){if(busy||!incoming.length)return;busy=true;render();let added=0;const errors=[],notes=[];for(const [index,file] of incoming.entries()){$('#status').textContent=`Reading ${file.name}…`;try{const data=await readExcelFile(file,{progress:stage=>{$('#status').textContent=`${index+1}/${incoming.length} · ${file.name}: ${stage}…`;}}),id=replaceId||crypto.randomUUID();let match=replaceId?state.files.find(f=>f.id===replaceId):null;if(!replaceId){const same=state.files.find(f=>f.filename.toLowerCase()===file.name.toLowerCase());if(same&&confirmReplace(file.name,same))match=same;}const filename=match?file.name:uniqueFilename(file.name,state.files.map(x=>x.filename));if(filename!==file.name)notes.push(`${file.name} was already loaded; the new file was added as ${filename}.`);const f={id:match?.id||id,filename,records:data};const next=match?state.files.map(x=>x.id===match.id?f:x):[...state.files,f];await commit(next);closeUndo();changed();added++;}catch(e){errors.push(`${file.name}: ${e.message}`);}render();}busy=false;$('#status').textContent=(errors.length?`${added} ${added===1?'file':'files'} imported. ${errors.join(' | ')}`:`${added} ${added===1?'file':'files'} uploaded. Leaderboard updated automatically.`)+(notes.length?' '+notes.join(' '):'');render();}
async function removeFile(id){if(busy)return;const index=state.files.findIndex(f=>f.id===id);if(index<0)return;busy=true;render();const removed=state.files[index];try{await commit(state.files.filter(f=>f.id!==id));changed();closeUndo();undo={file:removed,index};$('#undo-bar').hidden=false;timer=setTimeout(closeUndo,30000);$('#status').textContent='File removed. Leaderboard updated automatically.';}catch(e){$('#status').textContent=e.message;}finally{busy=false;render();}}
$('#undo').onclick=async()=>{if(busy||!undo)return;const restore=undo;busy=true;render();clearTimeout(timer);try{const files=[...state.files];files.splice(Math.min(files.length,restore.index),0,restore.file);await commit(files);changed();closeUndo();$('#status').textContent='File restored. Leaderboard updated automatically.';}catch(e){$('#status').textContent=e.message;timer=setTimeout(closeUndo,30000);}finally{busy=false;render();}};
let waitingForFiles=false;const selectionHint='No Excel file was received. Choose Files / My Files → Downloads, then select an .xls or .xlsx document. If only photos are shown, use Browse / Files or open the app in Chrome.';$('#upload').onclick=e=>{waitingForFiles=true;e.target.value='';$('#status').textContent='Choose an Excel document from Files / My Files → Downloads.';};$('#upload').onchange=e=>{waitingForFiles=false;const files=Array.from(e.target.files||[]);if(!files.length){$('#status').textContent=selectionHint;return;}addFiles(files);};$('#upload').addEventListener('cancel',()=>{waitingForFiles=false;$('#status').textContent=selectionHint;});window.addEventListener('focus',()=>{if(waitingForFiles)setTimeout(()=>{if(waitingForFiles&&!busy){waitingForFiles=false;$('#status').textContent=selectionHint;}},1500);});$('#policy').onchange=()=>{invalidate();render();};
for(const id of ['search-name','search-nationality','search-flight','search-chips'])$('#'+id).oninput=render;
$('#presentation-mode').onclick=()=>{presentation=!presentation;document.body.classList.toggle('presentation',presentation);$('#presentation-mode').textContent=presentation?'STAFF VIEW':'PRESENTATION MODE';$('#presentation-mode').setAttribute('aria-pressed',String(presentation));$('#staff-view-note').textContent=presentation?'Presentation view: names as on the JPEG, countries hidden.':'Staff view: full names and countries. On the JPEG, only GDPR = Y or YES shows a full name; others show initials.';$('#search-name').value='';$('#search-nationality').value='';$('#search-nationality').disabled=presentation;render();};
$('#clear-filters').onclick=()=>{for(const id of ['search-name','search-nationality','search-flight','search-chips'])$('#'+id).value='';render();};
$('#generate').onclick=async()=>{
 if(busy||$('#generate').disabled)return;
 validateTournamentTime();
 if(!validTournamentTime(tournamentTime.value)){
  invalidate();
  $('#status').textContent='Choose a valid 24-hour time, or clear the time.';
  timePickerTrigger.focus();
  return;
 }
 const details={
  ...currentTournament(),prizePool:effectivePrizePool(),
  completedFlights:flightEvidence().map(row=>normalizeFlight(row.flight)).filter(Boolean)
 };
 const revision=exportRevision,format=SOCIAL_FORMATS[exportFormat.value],choice=posterType.value;
 const seatDisplay=seatLayout.value,sort=seatSort.value,previewChoice=choice==='both'?'seat':choice;
 const source=records(),chipRows=publicRows(source);
 const types=choice==='both'?['chips','seat']:[choice];
 const seatRows=types.includes('seat')?sortSeats(publicRows(source,seatReport.assignments),sort):[];
 busy=true;render();
 try{
  try{await logo.decode();}catch{throw Error('Could not load the transparent Genting logo (logo-ui.svg). The JPEG was not generated.');}
  try{await responsibleBand.decode();}catch{throw Error('Could not load responsible-gambling.png. The JPEG was not generated.');}
  await loadLeaderboardFont();
  const slots=await headerSlots();
  await preloadFlags(chipRows.map(row=>flagCode(row.nationality)));
  if(!gentingCrop)gentingCrop=visibleCrop(logo);
  const madeSets={};
  for(const type of types){
   const seating=type==='seat',allRows=seating?seatRows:chipRows;
   const pages=format?socialPages(allRows,format):leaderboardPages(allRows);
   const firstLayout=!format&&pages.length>1?layout(pages[0].length):null;
   const maxRows=Math.max(...pages.map(page=>page.length));
   const made=[];
   for(const [i,rows] of pages.entries()){
    if(revision!==exportRevision)throw Error('Tournament details changed. Generate the JPEG again.');
    const page=pages.length>1?{number:i+1,total:pages.length,totalPlayers:allRows.length,measureRows:allRows,
     sections:firstLayout?.sections,rows:firstLayout?.rows,maxRows}:undefined;
    const options={seatLayout:seating?seatDisplay:null,slots,gentingCrop,page,theme:exportTheme(details.date),
     tournamentLogo:brand?{image:brand.image,crop:brand.crop}:undefined,flags:$('#show-flags').checked};
    const target=document.createElement('canvas');
    const canvas=format?drawSocial(target,rows,logo,details,responsibleBand,options,format)
     :drawLeaderboard(target,rows,logo,details,responsibleBand,2,options);
    const filename=exportFilename(details,canvas.width,canvas.height,page,type),size=`${canvas.width} × ${canvas.height} px`;
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.99));
    if(!blob)throw Error('The JPEG could not be created at this size. No incomplete image was exported.');
    let manualUrl='',manualError='';
    try{manualUrl=await jpegDataUrl(blob);}catch(error){manualError=error.message;}
    made.push({blob,filename,manualUrl,manualError,size});
   }
   madeSets[type]=made;
  }
  if(revision!==exportRevision)throw Error('Tournament details changed. Generate the JPEG again.');
  invalidate();
  posterSets=Object.fromEntries(Object.entries(madeSets).map(([type,made])=>[type,made.map(({blob,filename,manualUrl,manualError,size})=>{
   const artifact=createJpegArtifact(blob,{filename});
   artifact.manualUrl=manualUrl||artifact.url;artifact.manualError=manualError;artifact.size=size;
   return artifact;
  })]));
  previewType.value=previewChoice;
  $('#preview-type-field').hidden=$('#export-both').hidden=choice!=='both';$('#download-all').hidden=false;
  jpegPages=posterSets[previewChoice];
  lastPreview=true;
  for(const id of ['download','open-jpeg','jpeg-save-help','share-jpeg','jpeg'])$('#'+id).hidden=false;
  $('#share-jpeg').disabled=false;
  $('#jpeg-pages').hidden=jpegPages.length<2;
  showPage(0);
 }catch(error){$('#status').textContent=error.message;}
 finally{busy=false;render();}
};
render();try{db=await new Promise((resolve,reject)=>{let finished=false;const timer=setTimeout(()=>{finished=true;reject(Error('Storage timed out.'));},8000),r=indexedDB.open('genting-manager-rebuilt',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>{if(finished){r.result.close();return;}finished=true;clearTimeout(timer);resolve(r.result);};r.onerror=r.onblocked=()=>{finished=true;clearTimeout(timer);reject(r.error||Error('Storage is blocked.'));};});state=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Storage timed out.')),8000),r=db.transaction('state').objectStore('state').get('workspace');r.onsuccess=()=>{clearTimeout(timer);resolve(r.result||{revision:0,files:[]});};r.onerror=()=>{clearTimeout(timer);reject(r.error);};});storageMode='saved';if(state.files.length)$('#status').textContent='Previously uploaded files have been restored.';}catch{db?.close();db=null;storageMode='session';$('#storage-notice').hidden=false;$('#storage-notice').textContent='Temporary session: browser storage is unavailable. You can import and export, but these files will not be kept after closing or reloading this page. Existing saved files have not been changed.';}render();

// Tournament details remain browser-local and are read at generation time.
const tournamentKey='genting-tournament-details-v1',tournamentName=$('#tournament-name'),tournamentDate=$('#tournament-date'),tournamentTime=$('#tournament-time'),placesPaidInput=$('#places-paid'),flightsInput=$('#flight-count'),bigBlindInput=$('#big-blind'),summaryInputs={prizePool:$('#summary-prize-pool'),gtd:$('#gtd'),firstPrize:$('#first-prize'),minCash:$('#min-cash'),day2Start:$('#day2-start')},timePickerTrigger=$('#time-picker-trigger');
function syncTimeSelectors(value){tournamentTime.value=formatTournamentTime(value);timePickerTrigger.textContent=tournamentTime.value||'Select time';}

function displayTournamentDate(){const value=tournamentDate.value;$('#tournament-date-display').textContent=value?value.split('-').reverse().join('/'):'DD/MM/YYYY';}
function validateTournamentTime(){const invalid=!!tournamentTime.value&&!validTournamentTime(tournamentTime.value);timePickerTrigger.setAttribute('aria-invalid',String(invalid));tournamentTime.setCustomValidity(invalid?'Choose a valid 24-hour time, or clear the time.':'');$('#tournament-time-error').hidden=!invalid;$('#tournament-time-error').textContent=invalid?'Choose a valid 24-hour time, or clear the time.':'';}
function saveTournamentDetails(){queueMicrotask(updateExportChecks);scheduleBrand();invalidate();tournamentTime.value=formatTournamentTime(tournamentTime.value);displayTournamentDate();validateTournamentTime();try{localStorage.setItem(tournamentKey,JSON.stringify({...v54Details(),structure:structureInput.value,day:dayInput.value,flightName:flightNameInput.value,design:JSON.stringify(design),name:tournamentName.value,date:tournamentDate.value,time:tournamentTime.value,paid:placesPaidInput.value,flights:flightsInput.value,bb:bigBlindInput.value,prizePool:summaryInputs.prizePool.value,gtd:summaryInputs.gtd.value,firstPrize:summaryInputs.firstPrize.value,minCash:summaryInputs.minCash.value,day2Start:summaryInputs.day2Start.value}));$('#tournament-storage-error').hidden=true;}catch{$('#tournament-storage-error').textContent='Tournament details could not be saved in this browser.';$('#tournament-storage-error').hidden=false;}}
try{const saved=JSON.parse(localStorage.getItem(tournamentKey)||'{}');if(saved&&typeof saved==='object'){restoreV54(saved);if(typeof saved.name==='string')tournamentName.value=saved.name;if(typeof saved.day==='string')dayInput.value=saved.day;if(typeof saved.flightName==='string')flightNameInput.value=saved.flightName;design=parseDesign(saved.design);if(typeof saved.date==='string')tournamentDate.value=saved.date;if(typeof saved.paid==='string')placesPaidInput.value=saved.paid;if(typeof saved.flights==='string')flightsInput.value=saved.flights;structureInput.value=tournamentStructure(saved);if(typeof saved.bb==='string')bigBlindInput.value=saved.bb;for(const [key,input] of Object.entries(summaryInputs))if(typeof saved[key]==='string')input.value=saved[key];if(typeof saved.time==='string'){tournamentTime.value=formatTournamentTime(saved.time);if(tournamentTime.value!==saved.time)localStorage.setItem(tournamentKey,JSON.stringify({...saved,time:tournamentTime.value}));}}}catch{}
syncTimeSelectors(tournamentTime.value);displayTournamentDate();validateTournamentTime();
for(const input of [tournamentName,tournamentDate,placesPaidInput,flightsInput,bigBlindInput,...Object.values(summaryInputs)]){input.addEventListener('input',saveTournamentDetails);input.addEventListener('change',saveTournamentDetails);}
// Tournament structure: Single flight hides every flight field and column; Multiple flights shows them.
function applyStructure(){const single=structureInput.value!=='multiple';$('#flight-name-field').hidden=single;document.body.classList.toggle('single-flight',single);$('#flight-count-field').hidden=single;$('#loaded-flights').hidden=single;$('#search-flight').disabled=single;if(single)$('#search-flight').value='';}
structureInput.addEventListener('change',()=>{applyStructure();saveTournamentDetails();render();});applyStructure();
mountClockPicker({trigger:timePickerTrigger,getValue:()=>tournamentTime.value,onConfirm:value=>{if(value!==tournamentTime.value){syncTimeSelectors(value);saveTournamentDetails();}},host:document.querySelector('main')});
tournamentDate.addEventListener('click',()=>{try{tournamentDate.showPicker?.();}catch{}});

// Chrome links always point to this same (protected) address, never to an older public copy.
{const appUrl=location.origin+'/';$('#app-address').textContent=appUrl;$('#app-address').href=appUrl;for(const id of ['open-phone-browser','export-chrome','viewer-chrome'])$('#'+id).href=appUrl;if(/Android/i.test(navigator.userAgent)){document.body.classList.add('android');for(const id of ['open-phone-browser','export-chrome','viewer-chrome'])$('#'+id).href='intent://'+location.host+'/#Intent;scheme='+location.protocol.replace(':','')+';package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(appUrl)+';end';}}

$('#download').onclick=e=>{if(!jpegArtifact){e.preventDefault();$('#jpeg-action-status').textContent='Generate the JPEG before downloading.';return;}jpegArtifact.handedOff=true;$('#jpeg-action-status').textContent='Download requested. Check Downloads. If nothing happens, use OPEN JPEG or SAVE & SHARE JPEG.';};
function closeJpegViewer(){$('#save-jpeg-as').disabled=true;$('#viewer-download').removeAttribute('href');$('#viewer-download').hidden=true;$('#viewer-share').disabled=true;const viewer=$('#jpeg-viewer');if(!viewer)return;if(viewer.open&&typeof viewer.close==='function')viewer.close();else viewer.removeAttribute('open');viewer.classList.remove('viewer-fallback');$('#jpeg-viewer-image').removeAttribute('src');}
$('#close-jpeg-viewer').onclick=closeJpegViewer;
$('#jpeg-viewer').addEventListener('close',()=>$('#jpeg-viewer-image').removeAttribute('src'));
$('#open-jpeg').onclick=()=>{if(!jpegArtifact){$('#jpeg-action-status').textContent='Generate the JPEG before opening it.';return;}const viewer=$('#jpeg-viewer'),image=$('#jpeg-viewer-image');image.src=jpegArtifact.manualUrl;$('#save-jpeg-as').disabled=!supportsSaveAs(window);$('#save-as-help').hidden=supportsSaveAs(window);$('#viewer-download').href=jpegArtifact.url;$('#viewer-download').hidden=false;$('#viewer-share').disabled=false;$('#jpeg-viewer-status').textContent=jpegArtifact.manualError?jpegArtifact.manualError+' Showing the current preview instead.':'';try{if(typeof viewer.showModal==='function')viewer.showModal();else{viewer.classList.add('viewer-fallback');viewer.setAttribute('open','');}$('#close-jpeg-viewer').focus();$('#jpeg-action-status').textContent='Touch and hold the image in this page to save it. Saving is controlled by your browser.';}catch(error){$('#jpeg-action-status').textContent='Could not open the image viewer: '+error.message;}};
$('#save-jpeg-as').onclick=async()=>{const active=jpegArtifact;if(!active)return;$('#save-jpeg-as').disabled=true;$('#jpeg-viewer-status').textContent='Choose a folder and filename in the save dialog.';const result=await saveJpegAs(active,{host:window,isCurrent:()=>jpegArtifact===active});if(jpegArtifact===active){$('#jpeg-viewer-status').textContent=result.message;$('#save-jpeg-as').disabled=!supportsSaveAs(window);}};
$('#viewer-download').onclick=e=>{if(!jpegArtifact){e.preventDefault();return;}jpegArtifact.handedOff=true;$('#jpeg-viewer-status').textContent='Download requested. Check Downloads; saving is controlled by your browser.';};
$('#viewer-share').onclick=()=>$('#share-jpeg').click();
$('#jpeg-viewer-image').onerror=()=>{$('#jpeg-viewer-status').textContent='This browser could not display the manual-save image. Use the leaderboard preview, or open the app in Chrome and generate the JPEG there.';};
$('#share-jpeg').onclick=async()=>{const active=jpegPages.length>1?sharedPages():jpegArtifact;if(!active)return;if(!active.canShare){$('#open-jpeg').click();$('#jpeg-viewer-status').textContent='File sharing is unavailable in this browser. Touch and hold the image to save it, then attach the saved JPEG in your chosen app. For native sharing, open the app in Chrome and generate the JPEG there.';return;}$('#share-jpeg').disabled=true;$('#jpeg-action-status').textContent='Choose a destination in the system sharing menu.';const result=await shareJpegArtifact(active);if(jpegArtifact===active||jpegPages.includes(active.current)){if(result.state==='error'||result.state==='unavailable'){$('#open-jpeg').click();$('#jpeg-viewer-status').textContent=result.message;}$('#jpeg-action-status').textContent=result.message;$('#share-jpeg').disabled=false;}};


function v54Details(){
 return {seatsOff,officialSeats,seatEdits,completedFlights,flightPrizes,posterType:posterType.value,seatLayout:seatLayout.value,seatSort:seatSort.value,
  exportFormat:$('#export-format').value,showFlags:$('#show-flags').checked,backgroundStyle:$('#background-style').value};
}
function restoreV54(value){
 seatsOff=value.seatsOff===true;
 officialSeats=Array.isArray(value.officialSeats)?value.officialSeats:null;
 seatEdits=value.seatEdits??{};
 completedFlights=Array.isArray(value.completedFlights)?value.completedFlights:[];
 flightPrizes=value.flightPrizes??{};
 posterType.value=['seat','both'].includes(value.posterType)?value.posterType:'chips';
 seatLayout.value=['separate','stacked'].includes(value.seatLayout)?value.seatLayout:'compact';
 seatSort.value=['name','chips'].includes(value.seatSort)?value.seatSort:'table';
 $('#export-format').value=['leaderboard','story'].includes(value.exportFormat)?value.exportFormat:'square';
 $('#show-flags').checked=value.showFlags!==false;
 $('#background-style').value=value.backgroundStyle==='default'?'default':'logo';
}
function effectivePrizePool(){
 const manual=summaryInputs.prizePool.value;
 if(manual.trim()||structureInput.value!=='multiple')return manual;
 const count=flightCount(flightsInput.value);
 const waiting=new Set(flightsToPlay(count,flightEvidence()));
 const completed=[...FLIGHT_LETTERS.slice(0,count)].filter(flight=>!waiting.has(flight));
 const values=completed.map(flight=>String(flightPrizes[flight]??'').replace(/[£,\s]/g,''));
 if(!values.length||values.some(value=>!/^\d{1,9}(\.\d{1,2})?$/.test(value)))return '';
 return (values.reduce((sum,value)=>sum+Math.round(Number(value)*100),0)/100).toFixed(2);
}
function flightEvidence(){
 return [...records().map(row=>({flight:flightValue(row)})),...completedFlights.map(flight=>({flight}))];
}
function renderCompletion(){
 const panel=$('#flight-completion'),box=$('#flight-completion-fields'),count=flightCount(flightsInput.value);
 panel.hidden=structureInput.value!=='multiple'||!count;
 box.replaceChildren();
 if(panel.hidden)return;
 const imported=new Set(records().map(row=>normalizeFlight(flightValue(row))));
 box.append(el('p','Confirm flights with no imported results. For an automatic total, enter the contribution for each completed flight, including zero. A tournament Prize pool entered above takes priority.'));
 for(const flight of FLIGHT_LETTERS.slice(0,count)){
  const check=document.createElement('input'),label=el('label','');
  check.type='checkbox';check.checked=imported.has(flight)||completedFlights.includes(flight);check.disabled=imported.has(flight);
  check.onchange=()=>{
   completedFlights=completedFlights.filter(value=>value!==flight);
   if(check.checked)completedFlights.push(flight);
   saveTournamentDetails();
  };
  label.append(check,'1'+flight);
  const amount=document.createElement('input');
  amount.type='text';amount.inputMode='decimal';amount.setAttribute('aria-label',`Flight 1${flight} prize contribution`);
  amount.value=flightPrizes[flight]??'';
  amount.onchange=()=>{flightPrizes={...flightPrizes,[flight]:amount.value.trim()};saveTournamentDetails();};
  label.append(amount);box.append(label);
 }
}
function seatPlayers(all){
 const dropped=droppedKeys(all);
 // After Remove Seat Draw, table / seat columns that came with the Day 1 reports are ignored for this project
 // (the source files are not changed).
 return all.filter(row=>row.qualified&&!dropped.has(row.key)).map(row=>seatsOff&&officialSeats===null?{...row,table:'',seat:''}:row);
}
function updateSeatControls(all){
 const players=seatPlayers(all);
 seatReport=resolveSeats(players,officialSeats,seatEdits);
 // Seat Draw and Generate Both wait for final chip counts (worked out as on the poster) and valid official seats.
 let final=false;try{final=chipCountsFinal({...currentTournament(),completedFlights:flightEvidence().map(row=>normalizeFlight(row.flight)).filter(Boolean)},publicRows(records()));}catch{final=false;}
 const ready=seatDrawAvailable({final,seatsReady:seatReport.ready&&!unresolvedDuplicates(all).length});
 {const note=$('#seat-final-note');if(note){note.textContent=SEAT_DRAW_WAIT;note.hidden=final||!players.length;}}
 for(const option of [...posterType.options].slice(1))option.disabled=!ready;
 $('#seat-options').hidden=!ready||posterType.value==='chips';
 $('#seat-upload').disabled=busy||storageMode==='loading';
 const combinedSeats=!seatsOff&&officialSeats===null&&seatReport.imported;
 $('#seat-clear').hidden=!(officialSeats!==null||pendingSeatSheets.length||combinedSeats);
 if(!busy&&officialSeats===null&&!pendingSeatSheets.length&&!seatReport.imported&&!/Reading|could|not|exceeds|Choose|No seat|cannot|empty|invalid/i.test($('#seat-status').textContent))$('#seat-status').textContent='No Seat Draw imported';
 if(combinedSeats&&/No Seat Draw imported/.test($('#seat-status').textContent))$('#seat-status').textContent='Table and seat taken from the Day 1 files.';
 // Operations: a tournament reopened with its saved Seat Draw says so (the text was only set at import).
 if(!seatsOff&&officialSeats!==null&&!pendingSeatSheets.length&&/No Seat Draw imported/.test($('#seat-status').textContent))$('#seat-status').textContent=`Official Seat Draw saved with this tournament (${officialSeats.length} seat assignments).`;
 $('#seat-review').hidden=!seatReport.imported;
 {const summary=$('#seat-match-summary');if(summary){const valid=[...seatReport.assignments.values()].filter(v=>v.table&&v.seat),pairs=new Map();for(const v of valid){const k=v.table+'/'+v.seat;pairs.set(k,(pairs.get(k)||0)+1);}
  const matched=valid.filter(v=>pairs.get(v.table+'/'+v.seat)===1).length;summary.hidden=!seatReport.imported;
  summary.textContent=seatReport.imported?`${matched} of ${players.length} players matched to a valid table and seat${seatReport.issues.length?` · ${seatReport.issues.length} to fix below (Seat Draw stays off until then; Final Chip Counts still works)`:' · ready'}`:'';summary.classList.toggle('ok',seatReport.ready);}}
 const issues=$('#seat-issues');
 issues.hidden=!seatReport.issues.length;
 issues.replaceChildren(...seatReport.issues.map(message=>el('li',message)));
 $('#generate').textContent=ready?({seat:'GENERATE SEAT DRAW',both:'GENERATE BOTH',chips:'GENERATE LEADERBOARD'})[posterType.value]:'GENERATE LEADERBOARD';
 if(storageMode!=='loading'&&!busy&&posterType.value!=='chips'&&!ready)posterType.value='chips';
 if($('#seat-review').open)renderSeatEditor(players);
}
function renderSeatEditor(players){
 const editor=$('#seat-editor');
 editor.replaceChildren();
 if(!seatReport.source)return;
 seatReport.source.forEach((row,index)=>{
  const editKey=officialSeats===null?row.key:index;
  const values={...row,...seatEdits[editKey]};
  const line=el('div','');line.className='seat-edit-row';
  const label=values.name||values.playerId||`Row ${index+1}`;
  const player=document.createElement('select');player.setAttribute('aria-label',`Match player for ${label}`);
  const choices=[['','Automatic match'],...players.map(p=>[p.key,p.originalName+(p.playerId?' · '+p.playerId:'')])];
  for(const [value,name] of choices)player.add(new Option(name,value));
  player.value=seatEdits[editKey]?.key||'';
  if(officialSeats===null)player.hidden=true;
  const inputs=['table','seat'].map(key=>{
   const input=document.createElement('input');
   input.inputMode='numeric';input.placeholder=key==='table'?'Table Number':'Seat Number';input.value=String(values[key]??'');input.setAttribute('aria-label',`${key==='table'?'Table Number':'Seat Number'} for ${label}`);
   return input;
  });
  const skip=document.createElement('input');skip.type='checkbox';skip.checked=!!values.skip;
  const skipLabel=el('label','');skipLabel.append(skip,' Ignore row');
  skipLabel.hidden=officialSeats===null;
  const apply=el('button','Apply');apply.type='button';
  apply.onclick=()=>{
   const edited={table:inputs[0].value.trim(),seat:inputs[1].value.trim()};
   if(officialSeats===null)edited.key=row.key;
   else {edited.skip=skip.checked;if(player.value)edited.key=player.value;}
   seatEdits={...seatEdits,[editKey]:edited};
   saveTournamentDetails();refreshPreview();
  };
  const field=(text,input)=>{const box=el('label','');box.className='seat-field';box.append(el('span',text),input);return box;};
  line.append(el('strong',label),player,field('Table Number',inputs[0]),field('Seat Number',inputs[1]),skipLabel,apply);
  editor.append(line);
 });
 if(officialSeats!==null&&players.some(player=>!seatReport.assignments.has(player.key))){
  const add=el('button','ADD OFFICIAL ASSIGNMENT');add.type='button';
  add.onclick=()=>{
   const player=players.find(item=>!seatReport.assignments.has(item.key));
   const index=officialSeats.length;
   officialSeats=[...officialSeats,{playerId:player.playerId||'',name:player.originalName,table:'',seat:''}];
   seatEdits={...seatEdits,[index]:{key:player.key,table:'',seat:''}};
   saveTournamentDetails();refreshPreview();
  };
  editor.append(add);
 }
}
// Shortcut next to UPLOAD EXCEL FILES: opens the optional Seat Draw panel and its file picker.
$('#open-seat-import').onclick=()=>{if(!$('#seat-upload').disabled)$('#seat-upload').click();$('#panel-seat').scrollIntoView({block:'start',behavior:'smooth'});};
$('#generate-both').onclick=()=>{if($('#generate-both').disabled)return;posterType.value='both';posterType.dispatchEvent(new Event('change',{bubbles:true}));if(!$('#generate').disabled)$('#generate').click();};
preloadExcelLibrary();
$('#seat-review').ontoggle=()=>{if($('#seat-review').open&&seatReport)renderSeatEditor(seatPlayers(records()));};

function renderSeatMapping(sheetIndex=0,headerIndex=0){
 const box=$('#seat-mapping'),sheet=pendingSeatSheets[sheetIndex],headers=sheet.rows[headerIndex]??[];
 box.hidden=false;box.replaceChildren();
 const select=(label,items,index,onchange)=>{
  const input=document.createElement('select');
  items.forEach(([name,value])=>input.add(new Option(name,value)));
  input.value=String(index);
  if(onchange)input.onchange=()=>onchange(Number(input.value));
  const field=el('label',label);field.append(input);box.append(field);return input;
 };
 select('Worksheet',pendingSeatSheets.map((item,index)=>[item.sheet,index]),sheetIndex,value=>renderSeatMapping(value));
 select('Header row',sheet.rows.slice(0,40).map((row,index)=>[`Row ${index+1}: ${row.filter(Boolean).slice(0,5).join(' · ')}`,index]),headerIndex,value=>renderSeatMapping(sheetIndex,value));
 const choices=headers.map((name,index)=>[`${index+1}: ${name||'(blank)'}`,index]);
 const labels={playerId:'Player ID',name:'Player Name',table:'Table Number',seat:'Seat Number'};
 const columns=Object.fromEntries(Object.entries(seatHeaders).map(([key,aliases])=>{
  const candidates=headers.flatMap((value,index)=>aliases.includes(String(value).toLowerCase().replace(/[^a-z0-9]/g,''))?[index]:[]);
  return [key,select(labels[key],[['Choose column',-1],...choices],candidates.length===1?candidates[0]:-1)];
 }));
 const apply=el('button','USE OFFICIAL SEATS');apply.type='button';box.append(apply);
 apply.onclick=()=>{
  const mapping=Object.fromEntries(Object.entries(columns).map(([key,input])=>[key,Number(input.value)]));
  const chosen=Object.values(mapping).filter(value=>value>=0);
  if(mapping.table<0||mapping.seat<0||(mapping.playerId<0&&mapping.name<0)||new Set(chosen).size!==chosen.length){
   $('#seat-status').textContent='Choose distinct columns for Table, Seat and Player ID or Name.';return;
  }
  const rows=sheet.rows.slice(headerIndex+1).filter(row=>chosen.some(index=>text(row[index]))).map(row=>seatCells(row,mapping));
  if(!rows.length){$('#seat-status').textContent='No seat assignments found below this header.';return;}
  if(rows.some(row=>Object.values(row).some(value=>value.length>1024))){$('#seat-status').textContent='A selected seat field exceeds 1,024 characters. Check the selected columns.';return;}
  officialSeats=rows;seatEdits={};seatsOff=false;pendingSeatSheets=[];box.hidden=true;box.replaceChildren();
  $('#seat-status').textContent=`Imported ${rows.length} official seat assignments.`;
  $('#policy').checked=false;saveTournamentDetails();render();
 };
}
$('#seat-upload').onchange=async event=>{
 const file=event.target.files?.[0];event.target.value='';
 if(!file||busy)return;
 busy=true;render();$('#seat-status').textContent='Reading official Seat Draw…';
 try{
  pendingSeatSheets=await readExcelFile(file,{mode:'seat'});
  renderSeatMapping();
  $('#seat-status').textContent='Review the worksheet and column mapping.';
 }catch(error){$('#seat-status').textContent=error.message;}
 finally{busy=false;render();}
};
$('#seat-clear').onclick=()=>{
 if(!confirm('Remove the Seat Draw from this tournament? Table and seat numbers and any corrections are removed, also those that came with the Day 1 files (the files themselves are not changed). Players, chips and tournament details stay. You can import a Seat Draw again at any time.'))return;
 officialSeats=null;seatEdits={};seatsOff=true;pendingSeatSheets=[];$('#seat-mapping').hidden=true;$('#seat-mapping').replaceChildren();$('#seat-upload').value='';$('#seat-review').open=false;
 if(posterType.value!=='chips')posterType.value='chips';
 invalidate();lastPreview=false;saveTournamentDetails();render();$('#seat-status').textContent='No Seat Draw imported';
};
for(const select of [posterType,seatLayout,seatSort,$('#export-format'),$('#show-flags'),$('#background-style')]){
 select.addEventListener('change',()=>{saveTournamentDetails();refreshPreview();});
}
previewType.onchange=()=>{
 closeJpegViewer();jpegPages=posterSets[previewType.value];$('#jpeg-pages').hidden=jpegPages.length<2;showPage(0);
};
$('#export-both').onclick=()=>downloadPages(Object.values(posterSets).flat());

// Prize pool status saved with the tournament: final for a single flight or once every scheduled flight is imported.
function prizePoolStatus(){if(structureInput.value!=='multiple')return 'final';const total=flightCount(flightsInput.value);return total&&!flightsToPlay(total,flightEvidence()).length?'final':'pending';}
function currentTournament(){return {...v54Details(),prizePoolStatus:prizePoolStatus(),structure:structureInput.value,day:dayInput.value,flightName:flightNameInput.value,design:JSON.stringify(design),name:tournamentName.value,date:tournamentDate.value,time:tournamentTime.value,paid:placesPaidInput.value,flights:flightsInput.value,bb:bigBlindInput.value,prizePool:summaryInputs.prizePool.value,gtd:summaryInputs.gtd.value,firstPrize:summaryInputs.firstPrize.value,minCash:summaryInputs.minCash.value,day2Start:summaryInputs.day2Start.value};}
function applyBackupTournament(value){restoreV54(value);structureInput.value=tournamentStructure(value);applyStructure();dayInput.value=value.day??'';flightNameInput.value=value.flightName??'';design=parseDesign(value.design);renderDesign();refreshSlots();tournamentName.value=value.name;tournamentDate.value=value.date;placesPaidInput.value=value.paid??'';flightsInput.value=value.flights??'';bigBlindInput.value=value.bb??'';for(const key of ['prizePool','gtd','firstPrize','minCash','day2Start'])summaryInputs[key].value=value[key]??'';syncTimeSelectors(value.time);saveTournamentDetails();}
function clearBackupReview(){pendingBackup=null;$('#backup-review').hidden=true;$('#restore-backup-file').value='';}
$('#save-backup').onclick=e=>{if(busy||storageMode==='loading'){e.preventDefault();return;}try{const value=serializeSessionBackup(state.files,currentTournament());if(backupUrl){const old=backupUrl;setTimeout(()=>URL.revokeObjectURL(old),300000);}backupUrl=URL.createObjectURL(new Blob([value],{type:'application/json'}));e.currentTarget.href=backupUrl;$('#backup-status').textContent='Backup download requested. Transfer genting-session-backup.json to your other device, then choose RESTORE BACKUP there.';}catch(error){e.preventDefault();$('#backup-status').textContent=error.message;}};
$('#restore-backup-file').onchange=async e=>{const file=e.target.files?.[0];if(!file||busy)return;clearBackupReview();busy=true;render();try{if(file.size>backupLimit)throw Error('The backup exceeds 30 MB.');const bytes=await readBytes(file);const backup=parseSessionBackup(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),summary=backupSummary(backup);pendingBackup=backup;$('#backup-review-text').textContent=`${file.name}: ${summary.files} files · ${summary.records} records · ${summary.qualified} qualified. Restoring replaces the current ${state.files.length} files and tournament details. UNDO RESTORE is available until the next file change.`;$('#backup-review').hidden=false;$('#backup-status').textContent='Backup validated. Review before restoring.';}catch(error){$('#backup-status').textContent=file.name+': '+error.message+' Existing files have been kept.';}finally{busy=false;render();}};
$('#cancel-backup-restore').onclick=()=>{clearBackupReview();$('#backup-status').textContent='Restore cancelled. Existing files have been kept.';};
$('#confirm-backup-restore').onclick=async()=>{if(busy||!pendingBackup)return;const backup=pendingBackup,previous={files:state.files,tournament:currentTournament()};busy=true;render();try{await commit(backup.files,{restoreUndo:previous});closeUndo();changed();applyBackupTournament(backup.tournament);clearBackupReview();for(const id of ['search-name','search-nationality','search-flight','search-chips'])$('#'+id).value='';$('#backup-status').textContent='Session restored locally. Review the players and confirm the publication policy again before generating a JPEG.';}catch(error){$('#backup-status').textContent=error.message;}finally{busy=false;render();}};
$('#undo-backup-restore').onclick=async()=>{if(busy||!backupUndo)return;const previous=backupUndo;busy=true;render();try{await commit(previous.files);closeUndo();changed();applyBackupTournament(previous.tournament);clearBackupReview();$('#backup-status').textContent='Previous session restored.';}catch(error){$('#backup-status').textContent=error.message;}finally{busy=false;render();}};
if(db)try{const previous=await new Promise((resolve,reject)=>{const tx=db.transaction('state'),r=tx.objectStore('state').get('backup-undo');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});if(previous?.revision===state.revision)backupUndo=previous;}catch{}render();
// ---------- Tournament branding: logo per tournament name (series) or per date (edition).
let gentingCrop=null,brand=null,brandBusy=false,brandTimer=null,brandRequest=0,lastPreview=false,brandKeys='';
const memoryLogos=new Map();
function logoStore(mode,key,value){
 if(!db){if(mode==='get')return Promise.resolve(memoryLogos.get(key));if(mode==='put')memoryLogos.set(key,value);else memoryLogos.delete(key);return Promise.resolve();}
 return new Promise((resolve,reject)=>{const tx=db.transaction('state',mode==='get'?'readonly':'readwrite'),store=tx.objectStore('state'),r=mode==='get'?store.get(key):mode==='put'?store.put(value,key):store.delete(key);let result;r.onsuccess=()=>{result=r.result;};tx.oncomplete=()=>resolve(result);tx.onabort=tx.onerror=()=>reject(Error('The logo could not be saved in this browser.'));});
}
async function decodeLogo(blob){
 const url=URL.createObjectURL(blob),image=new Image();image.src=url;
 try{await image.decode();}catch{URL.revokeObjectURL(url);throw Error('This file could not be read as an image. Choose a PNG, JPEG or WebP logo.');}
 if(image.naturalWidth<16||image.naturalHeight<16||image.naturalWidth>10000||image.naturalHeight>10000){URL.revokeObjectURL(url);throw Error('The logo must be between 16 and 10,000 pixels wide and high.');}
 const crop=visibleCrop(image);let thumb=url;
 // Thumbnail shows the visible part only, like the JPEG, so transparent margins do not shrink it.
 try{const c=document.createElement('canvas'),s=Math.min(1,112/Math.max(crop.w,crop.h));c.width=Math.max(1,Math.round(crop.w*s));c.height=Math.max(1,Math.round(crop.h*s));c.getContext('2d').drawImage(image,crop.x,crop.y,crop.w,crop.h,0,0,c.width,c.height);thumb=c.toDataURL('image/png');}catch{}
 return {image,url,crop,thumb};
}
function setBrand(next){if(brand&&brand.url!==next?.url)URL.revokeObjectURL(brand.url);brand=next;renderBrand();if([design.left.src,design.right.src].includes('tournament'))refreshSlots().then(()=>{invalidate();render();});}
function renderBrand(){
 const keys=logoKeys(tournamentName.value,tournamentDate.value),has=!!brand,locked=brandBusy||!keys;
 $('#logo-thumb-img').hidden=!has;if(has)$('#logo-thumb-img').src=brand.thumb||brand.url;else $('#logo-thumb-img').removeAttribute('src');$('#logo-thumb-empty').hidden=has;
 $('#logo-upload-label').textContent=has?'Replace logo':'Upload tournament logo';$('#logo-upload-label').classList.toggle('disabled',locked);$('#logo-upload').disabled=locked;
 $('#logo-remove').hidden=!has;$('#logo-remove').disabled=brandBusy;$('#logo-edition-only').disabled=brandBusy||!keys?.edition;
 $('#logo-scope-note').textContent=!keys?'Enter the tournament name to add its logo.':has?(brand.scope==='edition'?`Used only on ${displayDate(tournamentDate.value)}.`:`Used for every “${tournamentName.value.trim()}” tournament.`):'No tournament logo: the right corner of the JPEG stays empty.';
}
function scheduleBrand(){clearTimeout(brandTimer);brandTimer=setTimeout(loadBrand,300);}
async function loadBrand(){
 const id=++brandRequest,keys=logoKeys(tournamentName.value,tournamentDate.value);let found=null;
 // A different tournament or date: clear the previous upload message.
 if(JSON.stringify(keys)!==brandKeys){brandKeys=JSON.stringify(keys);$('#logo-status').textContent='';}
 try{if(keys){const edition=keys.edition?await logoStore('get',keys.edition):null,record=edition||await logoStore('get',keys.series);if(record?.blob)found={...await decodeLogo(record.blob),record,scope:edition?'edition':'series',key:edition?keys.edition:keys.series};}}
 catch(error){if(id===brandRequest)$('#logo-status').textContent='The saved logo could not be loaded: '+error.message;}
 if(id!==brandRequest){if(found)URL.revokeObjectURL(found.url);return;}
 if(brand?.record!==found?.record||!found!==!brand){setBrand(found);return true;}
 if(found)URL.revokeObjectURL(found.url);renderBrand();return false;
}
// Show the new logo immediately: regenerate the JPEG preview if one was already shown and export is allowed.
function refreshPreview(){invalidate();render();if(lastPreview&&!$('#generate').disabled)$('#generate').click();}
$('#logo-upload').onchange=async e=>{
 const file=e.target.files?.[0];e.target.value='';if(!file||brandBusy)return;
 const keys=logoKeys(tournamentName.value,tournamentDate.value);if(!keys){$('#logo-status').textContent='Enter the tournament name first.';return;}
 brandBusy=true;renderBrand();$('#logo-status').textContent='Reading logo…';let decoded=null;
 try{checkLogoFile(file);decoded=await decodeLogo(file);const scope=$('#logo-edition-only').checked&&keys.edition?'edition':'series',key=keys[scope],record={blob:file,name:file.name,type:file.type,updatedAt:new Date().toISOString()};
  await logoStore('put',key,record);brandRequest++;brandKeys=JSON.stringify(keys);setBrand({...decoded,record,scope,key});decoded=null;$('#logo-status').textContent=`${file.name} saved.`;refreshPreview();}
 catch(error){if(decoded)URL.revokeObjectURL(decoded.url);$('#logo-status').textContent=`${file.name}: ${error.message} ${brand?'The previous logo was kept.':''}`.trim();}
 finally{brandBusy=false;renderBrand();}
};
$('#logo-remove').onclick=async()=>{
 if(!brand||brandBusy)return;const removed=brand;brandBusy=true;renderBrand();
 try{await logoStore('delete',removed.key);setBrand(null);await loadBrand();$('#logo-status').textContent=removed.scope==='edition'&&brand?'Logo for this date removed; the tournament logo is used again.':'Logo removed.';refreshPreview();}
 catch(error){$('#logo-status').textContent=error.message;}
 finally{brandBusy=false;renderBrand();}
};
$('#logo-edition-only').onchange=renderBrand;
// Interface: frame the Genting logo by its visible part so it lines up with the header.
function frameHeaderLogo(crop){
 const img=document.querySelector('header > img');if(!img||!crop||!(logo.naturalWidth>0))return;
 const wrap=document.createElement('span');wrap.className='brand-logo';wrap.style.aspectRatio=`${crop.w} / ${crop.h}`;img.replaceWith(wrap);wrap.append(img);
 img.style.width=logo.naturalWidth/crop.w*100+'%';img.style.height=logo.naturalHeight/crop.h*100+'%';img.style.left=-crop.x/crop.w*100+'%';img.style.top=-crop.y/crop.h*100+'%';
}
logo.decode().then(()=>{gentingCrop=visibleCrop(logo);frameHeaderLogo(gentingCrop);}).catch(()=>{});
renderBrand();loadBrand();
// V51 multi-page export: page switcher, download all pages, share all pages in one go.
function showPage(i){if(!jpegPages.length)return;pageIndex=Math.max(0,Math.min(jpegPages.length-1,i));jpegArtifact=jpegPages[pageIndex];url=jpegArtifact.url;$('#download').href=url;$('#download').download=$('#viewer-download').download=jpegArtifact.filename;const posterName=Object.entries(posterSets).find(([,pages])=>pages===jpegPages)?.[0]==='seat'?'SEAT DRAW':'FINAL CHIP COUNTS';$('#download').textContent=jpegPages.length>1?`DOWNLOAD ${posterName} · PAGE ${pageIndex+1}`:`DOWNLOAD ${posterName} JPEG`;$('#download-all').textContent=`DOWNLOAD ALL ${posterName} PAGES`;$('#download-all').hidden=jpegPages.length<2;$('#preview-label').textContent=`Showing: ${posterName}${jpegPages.length>1?` · page ${pageIndex+1} of ${jpegPages.length}`:''}`;$('#jpeg').src=jpegArtifact.manualUrl;$('#jpeg').alt=jpegPages.length>1?`Public JPEG preview, page ${pageIndex+1} of ${jpegPages.length}`:'Public JPEG preview';$('#share-jpeg').textContent=jpegPages.length>1?'SAVE & SHARE ALL PAGES':'SAVE & SHARE JPEG';$('#page-label').textContent=`Page ${pageIndex+1} of ${jpegPages.length}`;$('#export-status').textContent=`${readyMessage(publicRows(records()).length,jpegPages.length)} · ${jpegArtifact.size}${jpegPages.length>1?' each':''}`;$('#page-prev').disabled=pageIndex===0;$('#page-next').disabled=pageIndex===jpegPages.length-1;}
function sharedPages(){const files=jpegPages.map(p=>p.file).filter(Boolean);let canShare=false;try{canShare=files.length===jpegPages.length&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files});}catch{canShare=false;}return {files,file:files[0],canShare,current:jpegArtifact};}
const exportFormat=$('#export-format');try{const saved=localStorage.getItem('genting-export-format-v2');if(!JSON.parse(localStorage.getItem(tournamentKey)||'{}').exportFormat&&saved&&[...exportFormat.options].some(o=>o.value===saved))exportFormat.value=saved;}catch{}
exportFormat.addEventListener('change',()=>{try{localStorage.setItem('genting-export-format-v2',exportFormat.value);}catch{}});
$('#page-prev').onclick=()=>showPage(pageIndex-1);
$('#page-next').onclick=()=>showPage(pageIndex+1);
$('#download-all').onclick=()=>downloadPages(jpegPages.slice());
async function downloadPages(pages){if(!pages.length)return;$('#download-all').disabled=true;$('#jpeg-action-status').textContent=`Downloading ${pages.length} pages. If the browser asks, allow multiple downloads.`;for(const page of pages){if(!Object.values(posterSets).flat().includes(page))break;const a=document.createElement('a');a.href=page.url;a.download=page.filename;document.body.append(a);a.click();a.remove();page.handedOff=true;await new Promise(resolve=>setTimeout(resolve,500));}$('#download-all').disabled=false;if(pages.every(p=>Object.values(posterSets).flat().includes(p)))$('#jpeg-action-status').textContent=`Download requested for ${pages.length} pages. Check Downloads.`;}
// V51 checks before export: warnings above GENERATE, updated whenever the details or the players change.
function updateExportChecks(){const box=$('#export-checks');if(!box||!checksReady)return;const details={structure:structureInput.value,day:dayInput.value,flightName:flightNameInput.value,name:tournamentName.value,date:tournamentDate.value,paid:placesPaidInput.value,flights:flightsInput.value,bb:bigBlindInput.value,...Object.fromEntries(Object.entries(summaryInputs).map(([key,input])=>[key,input.value]))};const list=records().length?exportChecks(details,publicRows(records())):[];box.replaceChildren(...list.map(message=>{const item=document.createElement('li');item.textContent=message;return item;}));box.hidden=!list.length;updateFlightStatus();renderCompletion();updateExportSummary();}
// Summary above the export: players and chips per flight, full names vs initials on the JPEG.
function updateExportSummary(){const box=$('#export-summary');if(!box)return;const all=records();if(!all.length){box.hidden=true;box.replaceChildren();return;}const s=exportSummary(all),n=v=>v.toLocaleString('en-GB'),cell=(tag,value)=>{const c=document.createElement(tag);c.textContent=value;return c;},row=(cells,tag='td')=>{const tr=document.createElement('tr');tr.append(...cells.map(v=>cell(tag,v)));return tr;};
 const table=document.createElement('table'),head=document.createElement('thead'),body=document.createElement('tbody'),foot=document.createElement('tfoot');head.append(row(['Flight','Players','Chips'],'th'));body.append(...(structureInput.value==='single'?[]:s.flights.map(f=>row([f.flight,n(f.players),n(f.chips)]))));foot.append(row(['Total',n(s.players),n(s.chips)]));table.append(head,body,foot);
 const names=cell('p',`Names on the JPEG: ${n(s.fullNames)} in full · ${n(s.initials)} as initials (no GDPR consent)`);box.replaceChildren(cell('h3','Before you export'),table,names);box.hidden=false;}
// Under the Flights field: which flights have qualified players and which are still to play.
function updateFlightStatus(){const out=$('#flights-status');if(!out)return;if(structureInput.value==='single'){out.textContent='';return;}const total=flightCount(flightsInput.value);if(!total){out.textContent='';return;}const toPlay=flightsToPlay(total,flightEvidence()),played=[...FLIGHT_LETTERS.slice(0,total)].filter(letter=>!toPlay.includes(letter));out.textContent=(played.length?'Played: 1'+played.join(', 1'):'None played yet')+(toPlay.length?' · To play: 1'+toPlay.join(', 1'):' · All flights played');}
var checksReady=true;updateExportChecks();
// V51 drag and drop on desktop: files dropped anywhere on the upload panel are imported like picked files.
// The native file input stays directly tappable (required on Android); a drop on the input itself is left to the browser.
{const panel=$('.upload-panel'),hasFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');if(panel){panel.addEventListener('dragover',e=>{if(!hasFiles(e)||e.target===$('#upload'))return;e.preventDefault();e.dataTransfer.dropEffect='copy';panel.classList.add('drag-over');});panel.addEventListener('dragleave',e=>{if(!panel.contains(e.relatedTarget))panel.classList.remove('drag-over');});panel.addEventListener('drop',e=>{panel.classList.remove('drag-over');if(!hasFiles(e)||e.target===$('#upload'))return;e.preventDefault();const files=Array.from(e.dataTransfer.files||[]);if(files.length)addFiles(files);});}}
// ---------- V51 tournament history (saved in this browser only).
const memoryHistory=new Map();
function historyStore(mode,key,value){
 if(!db){if(mode==='get')return Promise.resolve(memoryHistory.get(key));if(mode==='put')memoryHistory.set(key,value);else memoryHistory.delete(key);return Promise.resolve();}
 return new Promise((resolve,reject)=>{const tx=db.transaction('state',mode==='get'?'readonly':'readwrite'),store=tx.objectStore('state'),r=mode==='get'?store.get(key):mode==='put'?store.put(value,key):store.delete(key);let result;r.onsuccess=()=>{result=r.result;};tx.oncomplete=()=>resolve(result);tx.onabort=tx.onerror=()=>reject(Error('The tournament history could not be saved in this browser.'));});
}
let historyIndex=[],historyPending=null,historyDeleteArmed=null,historyDeleteTimer=null;
const historyStatus=message=>{$('#history-status').textContent=message;};
const historyDate=iso=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'';};
function renderHistory(){
 const list=$('#history-list');if(!list)return;
 $('#save-history').disabled=busy||storageMode==='loading'||!state.files.length;
 list.replaceChildren(...historyIndex.map(entry=>{
  const li=document.createElement('li'),info=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('small'),open=document.createElement('button'),remove=document.createElement('button');
  title.textContent=entry.name||'Untitled tournament';
  meta.textContent=[displayDate(entry.date),entry.time,entry.qualified+' qualified',entry.files+(entry.files===1?' file':' files'),'saved '+historyDate(entry.savedAt)].filter(Boolean).join(' · ');
  info.append(title,meta);
  open.type=remove.type='button';open.textContent='OPEN';remove.textContent=historyDeleteArmed===entry.id?'CONFIRM DELETE':'DELETE';
  open.disabled=remove.disabled=busy;open.onclick=()=>reviewHistory(entry);remove.onclick=()=>deleteHistory(entry);
  if(historyDeleteArmed===entry.id)remove.classList.add('danger');
  li.append(info,open,remove);return li;}));
 $('#history-empty').hidden=historyIndex.length>0;
}
async function loadHistory(){try{const index=await historyStore('get',HISTORY_INDEX_KEY);historyIndex=Array.isArray(index)?index:[];}catch{historyIndex=[];}renderHistory();}
$('#save-history').onclick=async()=>{
 if(busy||!state.files.length)return;
 try{
  const value=serializeSessionBackup(state.files,currentTournament()),backup=parseSessionBackup(value);
  const meta=historyMeta(backup,{id:Date.now().toString(36)+Math.random().toString(36).slice(2,8)}),result=upsertHistory(historyIndex,meta);
  await historyStore('put',historyKey(result.id),value);
  await historyStore('put',HISTORY_INDEX_KEY,result.index);
  for(const id of result.dropped)await historyStore('delete',historyKey(id));
  historyIndex=result.index;renderHistory();
  historyStatus((result.replaced?'Updated “':'Saved “')+(meta.name||'Untitled tournament')+'” in the tournament history on this device.');
 }catch(error){historyStatus(error.message);}
};
async function reviewHistory(entry){
 if(busy)return;
 try{
  const value=await historyStore('get',historyKey(entry.id));if(typeof value!=='string')throw Error('This saved tournament could not be found. It may have been removed in another tab.');
  const backup=parseSessionBackup(value),summary=backupSummary(backup);historyPending={entry,backup};
  $('#history-review-text').textContent=`Open “${entry.name||'Untitled tournament'}”: ${summary.files} ${summary.files===1?'file':'files'} · ${summary.qualified} qualified. This replaces the current ${state.files.length} ${state.files.length===1?'file':'files'} and tournament details. UNDO RESTORE (in Session backup) is available until the next file change.`;
  $('#history-review').hidden=false;historyStatus('');
 }catch(error){historyStatus(error.message);}
}
$('#cancel-history-open').onclick=()=>{historyPending=null;$('#history-review').hidden=true;historyStatus('Nothing changed.');};
$('#confirm-history-open').onclick=async()=>{
 if(busy||!historyPending)return;
 // Same path as RESTORE BACKUP: commit with undo, apply the tournament details, clear filters.
 pendingBackup=historyPending.backup;const name=historyPending.entry.name||'Untitled tournament';historyPending=null;$('#history-review').hidden=true;
 await $('#confirm-backup-restore').onclick();
 historyStatus(`Opened “${name}”. `+$('#backup-status').textContent);
};
async function deleteHistory(entry){
 if(busy)return;
 if(historyDeleteArmed!==entry.id){historyDeleteArmed=entry.id;clearTimeout(historyDeleteTimer);historyDeleteTimer=setTimeout(()=>{historyDeleteArmed=null;renderHistory();},6000);renderHistory();historyStatus('Press CONFIRM DELETE to remove “'+(entry.name||'Untitled tournament')+'” from this device. This cannot be undone.');return;}
 clearTimeout(historyDeleteTimer);historyDeleteArmed=null;
 try{const next=removeHistory(historyIndex,entry.id);await historyStore('put',HISTORY_INDEX_KEY,next);await historyStore('delete',historyKey(entry.id));historyIndex=next;renderHistory();historyStatus('Removed “'+(entry.name||'Untitled tournament')+'” from the tournament history.');}catch(error){historyStatus(error.message);}
}
var historyReady=true;loadHistory();
// ---------- Operations: My Tournaments and page navigation.
// Each tournament is an entry in the tournament history above. The tournament that is open on the Day 2 page is
// "active": its workspace is saved back to its entry automatically, so staff can leave and reopen it later
// (for example to add the official Seat Draw when it arrives).
let activeId=null,activeSig='',opsSaving=false,opsOpening=false,openArmed=null,tDeleteArmed=null,tDeleteTimer=null;
try{activeId=localStorage.getItem(ACTIVE_TOURNAMENT_KEY)||null;}catch{}
const tStatus=message=>{$('#tournaments-status').textContent=message;};
const activeEntry=()=>historyIndex.find(entry=>entry.id===activeId)||null;
const workspaceSig=()=>state.revision+'|'+JSON.stringify(currentTournament());
function setActive(id){activeId=id;try{if(id)localStorage.setItem(ACTIVE_TOURNAMENT_KEY,id);else localStorage.removeItem(ACTIVE_TOURNAMENT_KEY);}catch{}activeSig=id?workspaceSig():'';renderTournaments();}
async function writeTournament(id,backupValue,previous){
 const backup=parseSessionBackup(backupValue),meta=tournamentMeta(backup,{id,previous});
 await historyStore('put',historyKey(id),backupValue);
 const index=putTournament(historyIndex,meta);await historyStore('put',HISTORY_INDEX_KEY,index);
 historyIndex=index;renderHistory();renderTournaments();return meta;
}
// Saves the Day 2 workspace into the active tournament. Quiet unless something changed.
async function saveActive({force=false}={}){
 const entry=activeEntry();if(!entry||opsSaving||busy||storageMode==='loading')return false;
 const sig=workspaceSig();if(!force&&sig===activeSig)return false;
 opsSaving=true;
 try{
  await writeTournament(entry.id,serializeSessionBackup(state.files,{...currentTournament(),buyIn:entry.buyIn||''}),entry);
  activeSig=sig;$('#active-tournament-save').textContent='Saved '+new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});return true;
 }catch(error){$('#active-tournament-save').textContent='Not saved: '+error.message;return false;}
 finally{opsSaving=false;}
}
setInterval(()=>{if(activeId&&!opsOpening)saveActive();},1500);
addEventListener('pagehide',()=>{if(activeId)saveActive();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&activeId)saveActive();});

function badge(text,kind){const b=el('span',text);b.className='badge'+(kind?' '+kind:'');return b;}
function tournamentItem(entry){
 const li=document.createElement('li'),info=document.createElement('div'),title=el('strong',entry.name||'Untitled tournament'),badges=document.createElement('div'),status=tournamentStatus(entry);
 const details=[displayDate(entry.date),entry.time,entry.buyIn?'Buy-in '+formatMoney(entry.buyIn):'',entry.gtd?formatMoney(entry.gtd)+' GTD':'',entry.flights?(entry.flights==='1'?'1 flight':entry.flights+' flights'):''].filter(Boolean).join(' · ');
 badges.className='badges';badges.append(badge(STATUS_LABEL[status],status==='completed'?'ok':''));
 if(entry.files>0)badges.append(badge(entry.qualified+' qualified · '+entry.files+(entry.files===1?' file':' files')),badge(entry.seatDraw?'Seat Draw imported':'Seat Draw not yet',entry.seatDraw?'ok':'wait'));
 if(entry.id===activeId){badges.append(badge('Open on Day 2 page','ok'));li.classList.add('active');}
 info.append(title,el('small',details),badges);
 const open=document.createElement('button'),done=document.createElement('button'),remove=document.createElement('button');
 open.type=done.type=remove.type='button';
 open.className='primary';open.textContent=openArmed===entry.id?'REPLACE UNSAVED WORK':status==='completed'?'REOPEN':'OPEN';
 done.textContent=status==='completed'?'MOVE BACK TO IN PROGRESS':'MARK COMPLETED';
 remove.textContent=tDeleteArmed===entry.id?'CONFIRM DELETE':'DELETE';if(tDeleteArmed===entry.id)remove.classList.add('danger');
 open.disabled=done.disabled=remove.disabled=busy||opsOpening;
 open.onclick=()=>openTournament(entry);done.onclick=()=>toggleCompleted(entry);remove.onclick=()=>deleteTournament(entry);
 li.append(info,open,done,remove);return li;
}
function renderTournaments(){
 const {open,completed}=groupTournaments(historyIndex);
 $('#tournaments-open').replaceChildren(...open.map(tournamentItem));$('#tournaments-done').replaceChildren(...completed.map(tournamentItem));
 $('#tournaments-open-empty').hidden=open.length>0;$('#tournaments-done-empty').hidden=completed.length>0;
 const entry=activeEntry(),unlinked=!entry&&state.files.length>0;
 $('#unlinked-work').hidden=!unlinked;
 if(unlinked){const t=currentTournament();$('#unlinked-text').textContent=`The Day 2 page has work that is not in My Tournaments yet: ${t.name||'Untitled tournament'}${t.date?' · '+displayDate(t.date):''} · ${state.files.length} ${state.files.length===1?'file':'files'}. Save it so you can reopen it later.`;}
 $('#active-tournament-bar').hidden=!entry;
 if(entry)$('#active-tournament-name').textContent=(entry.name||'Untitled tournament')+(entry.date?' · '+displayDate(entry.date):'')+(entry.time?' · '+entry.time:'')+(entry.buyIn?' · Buy-in '+formatMoney(entry.buyIn):'');
 $('#nav-day2').textContent=entry?'DAY 2 · '+(entry.name||'Untitled tournament').toUpperCase():'DAY 2 LEADERBOARD';
}
async function openTournament(entry){
 if(busy||opsOpening)return;
 if(entry.id===activeId){location.hash='#day2';return;}
 if(!activeEntry()&&state.files.length&&openArmed!==entry.id){openArmed=entry.id;renderTournaments();tStatus('The Day 2 page has work that is not saved as a tournament. Press REPLACE UNSAVED WORK to open “'+(entry.name||'Untitled tournament')+'” anyway, or press SAVE AS A TOURNAMENT first.');return;}
 openArmed=null;opsOpening=true;renderTournaments();
 try{
  await saveActive();
  const value=await historyStore('get',historyKey(entry.id));if(typeof value!=='string')throw Error('This tournament could not be found in this browser. It may have been removed in another tab.');
  pendingBackup=parseSessionBackup(value);
  await $('#confirm-backup-restore').onclick();
  if(pendingBackup)throw Error($('#backup-status').textContent||'The tournament could not be opened.');
  setActive(entry.id);tStatus('');location.hash='#day2';
  $('#backup-status').textContent='';
 }catch(error){pendingBackup=null;tStatus(error.message);}
 finally{opsOpening=false;renderTournaments();}
}
async function toggleCompleted(entry){
 if(busy)return;
 try{if(entry.id===activeId)await saveActive();const current=historyIndex.find(item=>item.id===entry.id)||entry,next={...current,completed:current.completed!==true};const index=putTournament(historyIndex,next);await historyStore('put',HISTORY_INDEX_KEY,index);historyIndex=index;renderHistory();renderTournaments();tStatus((next.completed?'Moved “':'Moved back “')+(entry.name||'Untitled tournament')+(next.completed?'” to Completed. You can reopen it at any time.':'” to Upcoming & in progress.'));}catch(error){tStatus(error.message);}
}
async function deleteTournament(entry){
 if(busy)return;
 if(tDeleteArmed!==entry.id){tDeleteArmed=entry.id;clearTimeout(tDeleteTimer);tDeleteTimer=setTimeout(()=>{tDeleteArmed=null;renderTournaments();},6000);renderTournaments();tStatus('Press CONFIRM DELETE to remove “'+(entry.name||'Untitled tournament')+'” and its saved results from this browser. This cannot be undone.');return;}
 clearTimeout(tDeleteTimer);tDeleteArmed=null;
 try{const next=removeHistory(historyIndex,entry.id);await historyStore('put',HISTORY_INDEX_KEY,next);await historyStore('delete',historyKey(entry.id));historyIndex=next;if(entry.id===activeId)setActive(null);renderHistory();renderTournaments();tStatus('Removed “'+(entry.name||'Untitled tournament')+'”.'+(entry.id===activeId?' Its files are still on the Day 2 page until you open another tournament.':''));}catch(error){tStatus(error.message);}
}
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
$('#tournament-form').onsubmit=async event=>{
 event.preventDefault();if(busy)return;
 const {errors,value}=readTournamentForm({name:$('#tf-name').value,date:$('#tf-date').value,time:$('#tf-time').value,buyIn:$('#tf-buyin').value,gtd:$('#tf-gtd').value,flights:$('#tf-flights').value});
 $('#tf-errors').replaceChildren(...errors.map(message=>el('li',message)));$('#tf-errors').hidden=!errors.length;if(errors.length)return;
 try{
  await writeTournament(newId(),serializeSessionBackup([],newTournament(value,currentTournament())),{});
  $('#tournament-form').reset();$('#tournament-create-box').open=false;
  tStatus('Created “'+value.name+'”. Press OPEN when you are ready to import the Day 1 results.');
 }catch(error){tStatus(error.message);}
};
$('#tf-cancel').onclick=()=>{$('#tournament-form').reset();$('#tf-errors').hidden=true;$('#tournament-create-box').open=false;};
$('#save-unlinked').onclick=async()=>{
 if(busy||activeEntry()||!state.files.length)return;
 try{const id=newId();await writeTournament(id,serializeSessionBackup(state.files,currentTournament()),{});setActive(id);openArmed=null;tStatus('Saved as a tournament. It is now open on the Day 2 page and saves automatically.');}catch(error){tStatus(error.message);}
};
// Keep the older History panel (section 8) in step with the active tournament.
{
 const saveHistory=$('#save-history').onclick,confirmOpen=$('#confirm-history-open').onclick,confirmRestore=$('#confirm-backup-restore').onclick,undoRestore=$('#undo-backup-restore').onclick;
 $('#save-history').onclick=async()=>{if(activeEntry()){historyStatus(await saveActive({force:true})?'Saved “'+(activeEntry()?.name||'Untitled tournament')+'”.':$('#active-tournament-save').textContent);return;}return saveHistory();};
 $('#confirm-history-open').onclick=async()=>{const entry=historyPending?.entry;if(!entry)return confirmOpen();opsOpening=true;try{await saveActive();await confirmOpen();if(!pendingBackup)setActive(entry.id);}finally{opsOpening=false;}};
 // A backup file or an undo is not one of the saved tournaments: the Day 2 page is no longer linked to one.
 $('#confirm-backup-restore').onclick=async()=>{if(opsOpening)return confirmRestore();if(!pendingBackup)return;await saveActive();await confirmRestore();if(!pendingBackup)setActive(null);};
 $('#undo-backup-restore').onclick=async()=>{await undoRestore();setActive(null);};
}
// Pages: #tournaments (home) and #day2.
function showAppPage(){
 const day2=location.hash==='#day2';
 $('#page-tournaments').hidden=day2;$('#page-day2').hidden=!day2;
 $('#nav-tournaments').toggleAttribute('aria-current',!day2);$('#nav-day2').toggleAttribute('aria-current',day2);
 if(day2)$('#nav-day2').setAttribute('aria-current','page');else $('#nav-tournaments').setAttribute('aria-current','page');
 $('#page-subtitle').textContent=day2?'Upload the files, check the players, export the image.':'Create, open and revisit your tournaments.';
 if(!day2){saveActive();renderTournaments();}
}
addEventListener('hashchange',showAppPage);
(async()=>{try{const index=await historyStore('get',HISTORY_INDEX_KEY);if(Array.isArray(index))historyIndex=index;}catch{}if(activeId&&!activeEntry())setActive(null);activeSig=activeId?workspaceSig():'';renderHistory();renderTournaments();showAppPage();})();
// ---------- V51 series presets.
let presets=[];try{presets=parsePresets(localStorage.getItem(PRESET_KEY));}catch{presets=[];}
const presetSelect=$('#preset-select'),presetStatus=message=>{$('#preset-status').textContent=message;};
// Saves the list and reads it back; only a confirmed save changes the presets shown.
function savePresets(next=presets){try{const value=JSON.stringify(next);localStorage.setItem(PRESET_KEY,value);if(localStorage.getItem(PRESET_KEY)!==value)throw Error('not kept');presets=next;return true;}catch{presetStatus('This browser refused to save the preset (storage is blocked or full). Nothing was changed. Allow site data for this page, or try another browser.');return false;}}
function renderPresets(selected=presetSelect.value){const keep=document.createElement('option');keep.value='';keep.textContent=presets.length?'Choose a series…':'No presets yet';presetSelect.replaceChildren(keep,...presets.map(p=>{const o=document.createElement('option');o.value=p.label;o.textContent=p.label;return o;}));presetSelect.value=presets.some(p=>p.label===selected)?selected:'';$('#preset-delete').disabled=!presetSelect.value;}
presetSelect.onchange=()=>{const preset=presets.find(p=>p.label===presetSelect.value);$('#preset-delete').disabled=!preset;if(!preset)return;const v=preset.values;structureInput.value=tournamentStructure(v);applyStructure();tournamentName.value=v.name;flightsInput.value=v.flights;bigBlindInput.value=v.bb;summaryInputs.gtd.value=v.gtd;syncTimeSelectors(v.time);if(v.format&&[...exportFormat.options].some(o=>o.value===v.format)){exportFormat.value=v.format;exportFormat.dispatchEvent(new Event('change'));}saveTournamentDetails();presetStatus(`Filled from “${preset.label}”: name, time, flights, big blind, GTD and image format. Date and prizes stay as they are.`);};
// Preset name is asked in the page (prompt() can be blocked, e.g. in a framed preview). Enter saves, Escape cancels.
const presetForm=$('#preset-form'),presetName=$('#preset-name');
function closePresetForm(){presetForm.hidden=true;$('#preset-save').disabled=false;$('#preset-save').focus();}
$('#preset-save').onclick=()=>{presetName.value=presetSelect.value||tournamentName.value.trim();presetForm.hidden=false;$('#preset-save').disabled=true;presetStatus('');presetName.focus();presetName.select();};
$('#preset-form-cancel').onclick=()=>{closePresetForm();presetStatus('');};
presetName.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#preset-form-save').click();}else if(e.key==='Escape'){e.preventDefault();$('#preset-form-cancel').click();}});
$('#preset-form-save').onclick=()=>{const label=presetName.value;try{const preset=makePreset(label,{structure:structureInput.value,name:tournamentName.value,time:tournamentTime.value,flights:flightsInput.value,bb:bigBlindInput.value,gtd:summaryInputs.gtd.value,format:exportFormat.value});const existed=presets.some(p=>p.label.toLocaleLowerCase()===preset.label.toLocaleLowerCase());if(savePresets(upsertPreset(presets,preset))){closePresetForm();renderPresets(preset.label);presetStatus((existed?'Updated':'Saved')+` preset “${preset.label}”.`);}}catch(error){presetStatus(error.message);}};
$('#preset-delete').onclick=()=>{const label=presetSelect.value;if(!label)return;if(!confirm(`Delete the preset “${label}”? The current details stay as they are.`))return;if(savePresets(removePreset(presets,label))){renderPresets('');presetStatus(`Deleted preset “${label}”.`);}};
renderPresets('');
// ---------- V51 background matched to the tournament logo (one variant per day of the week).
const backgroundSelect=$('#background-style');
try{const saved=localStorage.getItem('genting-background-style-v2');if(saved==='logo'||saved==='default')backgroundSelect.value=saved;}catch{}
function brandPalette(){
 if(!brand?.image)return null;
 try{const crop=brand.crop||{x:0,y:0,w:brand.image.naturalWidth,h:brand.image.naturalHeight},scale=Math.min(1,160/Math.max(crop.w,crop.h)),w=Math.max(1,Math.round(crop.w*scale)),h=Math.max(1,Math.round(crop.h*scale)),canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const c=canvas.getContext('2d');c.drawImage(brand.image,crop.x,crop.y,crop.w,crop.h,0,0,w,h);return logoPalette(c.getImageData(0,0,w,h).data);}catch{return null;}
}
function exportTheme(date){return backgroundSelect.value==='logo'?dayTheme(sourcePalette(),date):null;}
function updateBackgroundNote(){const note=$('#background-note');if(!note)return;if(backgroundSelect.value!=='logo'){note.textContent='';return;}const slot=side=>currentSlots[side]?.image?{palette:imagePalette(currentSlots[side])}:null;note.textContent=backgroundNote({source:design.source,left:slot('left'),right:slot('right'),manual:design.source==='manual'?paletteFromHex(design.manual.primary):null,day:DAY_NAMES[dayIndex(tournamentDate.value)]});}
backgroundSelect.addEventListener('change',()=>{try{localStorage.setItem('genting-background-style-v2',backgroundSelect.value);}catch{}invalidate();render();updateBackgroundNote();});
tournamentDate.addEventListener('change',updateBackgroundNote);setInterval(()=>{if(backgroundSelect.value==='logo')updateBackgroundNote();},1500);updateBackgroundNote();
// V51 flags toggle (remembered in this browser).
{const box=$('#show-flags');try{const saved=localStorage.getItem('genting-show-flags');if(!('showFlags' in JSON.parse(localStorage.getItem(tournamentKey)||'{}'))&&saved==='0')box.checked=false;}catch{}box.addEventListener('change',()=>{try{localStorage.setItem('genting-show-flags',box.checked?'1':'0');}catch{}});}

// ---------- Check for updates: compares this code's version with the published version.json (always fetched fresh).
// Imports, tournaments, presets and settings are already saved in this browser (IndexedDB/localStorage) and stay after
// the reload. Work that is not saved yet is listed before reloading.
{
 const startup=recordStartup(),fmtDate=iso=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';};
 const versionLabel=()=>`Version ${startup.installed.version}`+(startup.lastUpdated?` · last updated ${fmtDate(startup.lastUpdated)}`:'');
 $('#app-version').textContent=versionLabel();
 let latest=null;
 function unsavedWork(){
  const items=[];
  if(busy)items.push('an import, export or restore is still running');
  if(storageMode==='session'&&state.files.length)items.push('browser storage is unavailable, so the uploaded files are only in this tab and will be lost');
  if(storageMode==='loading')items.push('saved files are still loading');
  if(pendingBackup)items.push('a backup restore is waiting for confirmation');
  if(jpegArtifact)items.push('the generated JPEG will need to be generated again (download it first if needed)');
  return items;
 }
 // The site asks for a Netlify sign-in; when it has expired in this tab, the button reloads the page to sign in again
 // (after the same unsaved-work warning as an update). Imports and settings stay saved in this browser.
 let signInExpired=false;
 $('#check-updates').onclick=async()=>{
  const button=$('#check-updates'),status=$('#update-status');
  if(signInExpired){const unsaved=unsavedWork();if(unsaved.length&&!confirm('Before reloading:\n- '+unsaved.join('\n- ')+'\n\nReload now anyway?'))return;button.disabled=true;status.textContent='Reloading to sign in again…';location.reload();return;}
  button.disabled=true;$('#update-now').hidden=true;status.textContent='Checking for updates…';
  try{
   const result=await checkForUpdate();latest=result.latest;
   if(result.available){status.textContent=`Update available: ${latest.version} (published ${fmtDate(latest.builtAt)}). Installed: ${result.installed.version}.`;$('#update-now').hidden=false;}
   else status.textContent=`You are up to date (${result.installed.version}).`;
  }catch(error){
   signInExpired=error.code==='signin';
   status.textContent=signInExpired?'Your sign-in to this site has expired, so the update check was refused. Press RELOAD TO SIGN IN, sign in if asked, then check for updates again. Your imports and settings stay saved in this browser.'
    :`Could not check for updates: ${error.message}. Check the connection and press TRY AGAIN.`;
  }
  finally{button.disabled=false;button.textContent=signInExpired?'RELOAD TO SIGN IN':$('#update-status').textContent.startsWith('Could not')?'TRY AGAIN':'CHECK FOR UPDATES';}
 };
 $('#update-now').onclick=async()=>{
  if(!latest)return;
  const unsaved=unsavedWork();
  if(unsaved.length&&!confirm('Before updating:\n- '+unsaved.join('\n- ')+'\n\nUpdate and reload now anyway?'))return;
  $('#update-now').disabled=$('#check-updates').disabled=true;$('#update-status').textContent=`Loading version ${latest.version}…`;
  await applyUpdate(latest.version);
 };
}

// ---------- Header logos, logo library and background colour source.
// Logos are kept once in this browser (IndexedDB, identical files stored once, by SHA-256), then picked for either
// side without uploading again. Each side has its own source and size; nothing is hardcoded and either side may be
// empty. The renderer receives the two slots; the background uses the chosen colour source.
for(const input of [dayInput,flightNameInput]){input.addEventListener('input',saveTournamentDetails);input.addEventListener('change',saveTournamentDetails);}
async function sha256(blob){const bytes=await blob.arrayBuffer(),hash=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');}
async function loadLibrary(){try{const v=await logoStore('get',LIB_INDEX);libIndex=Array.isArray(v)?v.filter(e=>e&&typeof e.id==='string'):[];}catch{libIndex=[];}}
async function libDecoded(id){if(libCache.has(id))return libCache.get(id);const rec=await logoStore('get',libItemKey(id));if(!rec?.blob)return null;const d=await decodeLogo(rec.blob);libCache.set(id,d);return d;}
async function addToLibrary(file){
 checkLogoFile(file);const id=await sha256(file),existing=libIndex.find(e=>e.id===id);if(existing)return {id,existed:true,name:existing.name};
 const decoded=await decodeLogo(file);libCache.set(id,decoded);
 await logoStore('put',libItemKey(id),{blob:file,name:file.name,type:file.type,addedAt:new Date().toISOString()});
 const name=file.name.replace(/\.[^.]+$/,'').slice(0,60)||'Logo';libIndex=[...libIndex,{id,name,addedAt:new Date().toISOString()}];await logoStore('put',LIB_INDEX,libIndex);return {id,existed:false,name};
}
async function resolveSource(src){
 if(src==='genting'){try{await logo.decode();}catch{return null;}if(!gentingCrop)gentingCrop=visibleCrop(logo);return {image:logo,crop:gentingCrop,thumb:logo.src};}
 if(src==='tournament')return brand?{image:brand.image,crop:brand.crop,thumb:brand.thumb||brand.url}:null;
 if(src?.startsWith('lib:')){const d=await libDecoded(src.slice(4)).catch(()=>null);return d?{image:d.image,crop:d.crop,thumb:d.thumb||d.url}:null;}
 return null;
}
async function refreshSlots(){const [left,right]=await Promise.all([resolveSource(design.left.src),resolveSource(design.right.src)]);currentSlots={left,right};renderDesign();return currentSlots;}
async function headerSlots(){await refreshSlots();const out=side=>currentSlots[side]?{image:currentSlots[side].image,crop:currentSlots[side].crop,scale:design[side].scale}:null;return {left:out('left'),right:out('right')};}
function imagePalette(slot,fn=logoPalette){if(!slot?.image)return null;try{const crop=slot.crop,scale=Math.min(1,160/Math.max(crop.w,crop.h)),w=Math.max(1,Math.round(crop.w*scale)),h=Math.max(1,Math.round(crop.h*scale)),canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const c=canvas.getContext('2d');c.drawImage(slot.image,crop.x,crop.y,crop.w,crop.h,0,0,w,h);return fn(c.getImageData(0,0,w,h).data);}catch{return null;}}
// Palette for the background (shape of logoPalette: accent rgb, hue, sat [, hue2, sat2 for two colour sources]).
function sourcePalette(){
 const L=imagePalette(currentSlots.left),R=imagePalette(currentSlots.right);
 if(design.source==='left')return L;if(design.source==='right')return R;
 if(design.source==='both'){if(!L||!R)return L||R;if(L.neutral&&!R.neutral)return R;if(R.neutral)return L;return {...L,hue2:R.hue,sat2:R.sat,accent2:R.accent};}
 const P=paletteFromHex(design.manual.primary),S=paletteFromHex(design.manual.secondary);return P?{...P,...(S&&!S.neutral?{hue2:S.hue,sat2:S.sat}:{})}:null;
}
// Colours shown in the Background Studio (and saved with the tournament): primary, secondary, accent, background base.
function previewPalette(){
 const L=imagePalette(currentSlots.left,logoColours),R=imagePalette(currentSlots.right,logoColours);
 if(design.source==='left')return L;if(design.source==='right')return R;
 if(design.source==='both'){if(!L||!R)return L||R;const main=L.neutral&&!R.neutral?R:L,other=main===L?R:L;return {primary:main.primary,secondary:other.neutral?main.secondary:other.primary,accent:main.accent,base:main.base,hue:main.hue,sat:main.sat,neutral:main.neutral};}
 const P=paletteFromHex(design.manual.primary);return P?{primary:design.manual.primary,secondary:design.manual.secondary,accent:design.manual.primary,base:baseColour(P.hue,P.sat),hue:P.hue,sat:P.sat,neutral:P.neutral}:null;
}
function renderDesign(){
 for(const side of ['left','right']){const box=document.querySelector(`.logo-slot[data-slot="${side}"]`);if(!box)continue;const select=box.querySelector('.slot-source'),src=design[side].src,slot=currentSlots[side];
  const options=[['','No logo'],['genting','Genting Casino Stratford (built in)'],['tournament',brand?`Saved logo for “${tournamentName.value.trim()}”`:'Saved tournament logo (none for this name)'],...libIndex.map(e=>['lib:'+e.id,e.name])];
  select.replaceChildren(...options.map(([value,label])=>{const o=el('option',label);o.value=value;return o;}));select.value=options.some(([v])=>v===src)?src:'';
  const nameBox=box.querySelector('.slot-logo-name');if(nameBox){nameBox.textContent=slot?(options.find(([v])=>v===src)?.[1]||'Saved logo'):'No logo';nameBox.title=nameBox.textContent;}
  const img=box.querySelector('.slot-thumb');img.hidden=!slot;if(slot)img.src=slot.thumb;else img.removeAttribute('src');box.querySelector('.slot-empty').hidden=!!slot;
  box.querySelector('.slot-remove').disabled=!src;const range=box.querySelector('.slot-scale');range.value=Math.round(design[side].scale*100);box.querySelector('.slot-scale-value').textContent=range.value+'%';}
 const source=$('#colour-source');if(source){source.value=design.source;$('#manual-colours').hidden=design.source!=='manual';
  for(const key of ['primary','secondary']){$('#manual-'+key).value=design.manual[key];$('#manual-'+key+'-hex').value=design.manual[key];}}
 // A colour source whose logo has been removed is reported, never changed automatically.
 const missing=(design.source==='left'&&!currentSlots.left)||(design.source==='right'&&!currentSlots.right)||(design.source==='both'&&!currentSlots.left&&!currentSlots.right);
 const pal=missing?null:previewPalette();design.palette=pal?{primary:pal.primary,secondary:pal.secondary,accent:pal.accent,base:pal.base}:null;
 const box=$('#palette-preview');if(box){box.replaceChildren();if(missing){box.append(el('p',`The ${design.source==='both'?'logos are':design.source+' logo is'} not set, so the background uses Genting dark. Choose another colour source or add the logo.`));}
  else if(pal)for(const [label,value] of [['Primary',pal.primary],['Secondary',pal.secondary],['Accent',pal.accent],['Background base',pal.base]]){const item=el('span','');item.className='swatch';const chip=el('span','');chip.className='chip';chip.style.background=value;item.append(chip,el('small',`${label} ${value}`));box.append(item);}}
 renderLibrary();
}
// V55 visual logo library: cards with the original thumbnail, name and LEFT / RIGHT badges, search, assign to either
// side, rename, delete (with confirmation) and upload. Opened from a slot ("Select from library") a click assigns the
// logo to that side at once; opened from LOGO LIBRARY it manages the logos. Uses the same IndexedDB library.
let pickerSide=null;
function renderLibrary(){
 const list=$('#library-list');if(!list)return;
 const count=$('#library-count');if(count)count.textContent=libIndex.length?`${libIndex.length} saved logo${libIndex.length===1?'':'s'} in this browser`:'No saved logos yet';
 const hint=$('#library-hint');if(hint)hint.textContent=pickerSide?`Click a logo to use it as the ${pickerSide} logo.`:'Assign a saved logo to the left or right side, rename it or delete it.';
 const q=($('#library-search')?.value||'').trim().toLowerCase();
 const entries=[{src:'genting',name:'Genting Casino Stratford (built in)'},...(brand?[{src:'tournament',name:`Saved logo for “${tournamentName.value.trim()}”`}]:[]),...libIndex.map(e=>({src:'lib:'+e.id,name:e.name,id:e.id}))].filter(e=>!q||e.name.toLowerCase().includes(q));
 list.replaceChildren(...entries.map(entry=>{
  const card=el('div','');card.className='library-card';const used=['left','right'].filter(s=>design[s].src===entry.src);if(pickerSide&&used.includes(pickerSide))card.classList.add('selected');
  const pick=document.createElement('button');pick.type='button';pick.className='library-pick';pick.setAttribute('aria-label',pickerSide?`Use ${entry.name} as the ${pickerSide} logo`:entry.name);
  const thumb=el('span','');thumb.className='library-thumb';const img=document.createElement('img');img.alt='';thumb.append(img);
  if(entry.src==='genting')img.src=logo.src;else if(entry.src==='tournament')img.src=brand?.thumb||brand?.url||'';
  else{const cached=libCache.get(entry.id);if(cached)img.src=cached.thumb||cached.url;else libDecoded(entry.id).then(d=>{if(d)img.src=d.thumb||d.url;}).catch(()=>{});}
  const name=el('span',entry.name);name.className='library-name';
  const badges=el('span','');badges.className='library-badges';for(const s of used){const b=el('span',s==='left'?'LEFT':'RIGHT');b.className='library-badge'+(s===pickerSide?' check':'');badges.append(b);}
  pick.append(thumb,name,badges);
  pick.onclick=()=>{if(pickerSide)assignFromLibrary(pickerSide,entry);else card.querySelector('.assign-left')?.focus();};
  const actions=el('div','');actions.className='library-actions';
  const left=el('button','ASSIGN LEFT'),right=el('button','ASSIGN RIGHT');left.type=right.type='button';left.className='assign-left';
  left.onclick=()=>assignFromLibrary('left',entry);right.onclick=()=>assignFromLibrary('right',entry);actions.append(left,right);
  if(entry.id){const rename=el('button','RENAME');rename.type='button';rename.onclick=()=>renameLibraryLogo(entry);const del=el('button','DELETE');del.type='button';del.className='danger';del.onclick=()=>deleteLibraryLogo(entry);actions.append(rename,del);}
  card.append(pick,actions);return card;}));
 if(!entries.length)list.append(el('p',libIndex.length?'No saved logo matches the search.':'No saved logos yet. Upload a logo to start the library.'));
}
async function assignFromLibrary(side,entry){const wasPicker=!!pickerSide;if(wasPicker)closeLibrary();await setSlot(side,entry.src);const msg=`${entry.name} is now the ${side} logo.`;$('#slot-status').textContent=msg;$('#library-status').textContent=msg;}
async function renameLibraryLogo(entry){const next=prompt('Logo name:',entry.name);if(next===null||!next.trim())return;const name=next.trim().slice(0,60);libIndex=libIndex.map(e=>e.id===entry.id?{...e,name}:e);await logoStore('put',LIB_INDEX,libIndex);$('#library-status').textContent=`Renamed to “${name}”.`;renderDesign();}
async function deleteLibraryLogo(entry){
 const used=['left','right'].filter(s=>design[s].src==='lib:'+entry.id);
 if(!confirm(`Delete “${entry.name}” from the logo library in this browser?${used.length?` It is used as the ${used.join(' and ')} logo and will be removed there.`:''} Saved tournaments that use it will show no logo on that side. This cannot be undone.`))return;
 libIndex=libIndex.filter(e=>e.id!==entry.id);await logoStore('put',LIB_INDEX,libIndex);await logoStore('delete',libItemKey(entry.id));
 const cached=libCache.get(entry.id);if(cached?.url)URL.revokeObjectURL(cached.url);libCache.delete(entry.id);
 for(const s of used)design[s].src='';$('#library-status').textContent=`“${entry.name}” deleted from the library.`;await designChanged();
}
function openLibrary(side=null){pickerSide=side;const d=$('#logo-library');$('#library-title').textContent=side?`Select the ${side} logo`:'Logo library';$('#library-search').value='';$('#library-status').textContent='';renderLibrary();
 if(typeof d.showModal==='function'){if(!d.open)d.showModal();}else d.setAttribute('open','');setTimeout(()=>$('#library-search').focus(),0);}
function closeLibrary(){const d=$('#logo-library');pickerSide=null;if(d?.open){if(typeof d.close==='function')d.close();else d.removeAttribute('open');}}
async function designChanged(){saveTournamentDetails();await refreshSlots();refreshPreview();}
async function setSlot(side,src){design[side].src=src;$('#slot-status').textContent='';await designChanged();}
for(const side of ['left','right']){const box=document.querySelector(`.logo-slot[data-slot="${side}"]`);if(!box)continue;
 box.querySelector('.slot-source').onchange=e=>setSlot(side,e.target.value);
 box.querySelector('.slot-remove').onclick=()=>setSlot(side,'');
 box.querySelector('.slot-pick').onclick=()=>openLibrary(side);
 box.querySelector('.slot-scale').oninput=e=>{design[side].scale=Number(e.target.value)/100;box.querySelector('.slot-scale-value').textContent=e.target.value+'%';};
 box.querySelector('.slot-scale').onchange=e=>{design[side].scale=Number(e.target.value)/100;designChanged();};
 box.querySelector('.slot-upload').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;$('#slot-status').textContent='Saving logo…';
  try{const r=await addToLibrary(file);await loadLibrary();await setSlot(side,'lib:'+r.id);$('#slot-status').textContent=r.existed?`${file.name} is already in the library (“${r.name}”); it is now the ${side} logo.`:`${file.name} saved in the library and used as the ${side} logo.`;}
  catch(error){$('#slot-status').textContent=`${file.name}: ${error.message}`;}};}
$('#swap-logos').onclick=()=>{[design.left,design.right]=[design.right,design.left];designChanged();};
$('#library-search').oninput=renderLibrary;
$('#open-library').onclick=()=>openLibrary(null);$('#close-library').onclick=closeLibrary;$('#logo-library').addEventListener('close',()=>{pickerSide=null;});
$('#library-upload').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;const side=pickerSide;$('#library-status').textContent='Saving logo…';
 try{const r=await addToLibrary(file);await loadLibrary();const name=libIndex.find(x=>x.id===r.id)?.name||r.name;
  if(side){closeLibrary();await setSlot(side,'lib:'+r.id);$('#slot-status').textContent=r.existed?`${file.name} is already in the library (“${name}”); it is now the ${side} logo.`:`${file.name} saved in the library and used as the ${side} logo.`;}
  else{$('#library-status').textContent=r.existed?`${file.name} is already in the library as “${name}”.`:`${file.name} saved in the library as “${name}”.`;renderLibrary();}}
 catch(error){$('#library-status').textContent=`${file.name}: ${error.message}`;}};
$('#colour-source').onchange=e=>{design.source=e.target.value;designChanged();};
for(const key of ['primary','secondary']){
 $('#manual-'+key).oninput=e=>{design.manual[key]=e.target.value.toUpperCase();$('#manual-'+key+'-hex').value=design.manual[key];};
 $('#manual-'+key).onchange=()=>designChanged();
 $('#manual-'+key+'-hex').onchange=e=>{const v=e.target.value.trim().replace(/^([0-9a-f]{6})$/i,'#$1');if(/^#[0-9a-f]{6}$/i.test(v)){design.manual[key]=v.toUpperCase();designChanged();}else{e.target.value=design.manual[key];$('#slot-status').textContent='Enter a colour as #RRGGBB, for example #C8102E.';}};}
loadLibrary().then(refreshSlots).then(()=>{invalidate();render();});
