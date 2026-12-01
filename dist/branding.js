// Tournament branding helpers: visible-area detection, logo fitting, storage keys and file names.
// Pure functions only at import time, so model.js (also loaded by the Excel worker) can use them.
export const LOGO_TYPES=['image/png','image/jpeg','image/webp','image/svg+xml'];
export const LOGO_MAX_BYTES=10*1024*1024;

// Bounding box of pixels whose alpha is above the threshold; null when fully transparent.
export function alphaBounds(data,width,height,threshold=10){
 let minX=width,minY=height,maxX=-1,maxY=-1;
 for(let y=0;y<height;y++){const row=y*width*4;for(let x=0;x<width;x++)if(data[row+x*4+3]>threshold){if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;}}
 return maxX<0?null:{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1};
}

// Visible part of an image in its own natural pixel units (transparent PNG/WebP margins removed).
// The scan uses a reduced copy; export still draws from the original image with this source rectangle.
export function visibleCrop(image,{createCanvas=()=>document.createElement('canvas'),maxScan=1024}={}){
 const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height,full={x:0,y:0,w,h};
 if(!(w>0&&h>0))return null;
 const k=Math.min(1,maxScan/Math.max(w,h)),sw=Math.max(1,Math.round(w*k)),sh=Math.max(1,Math.round(h*k));
 let bounds=null;
 try{const canvas=createCanvas();canvas.width=sw;canvas.height=sh;const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0,sw,sh);bounds=alphaBounds(c.getImageData(0,0,sw,sh).data,sw,sh);}catch{return full;}
 if(!bounds)return full;
 // One scan pixel of padding keeps anti-aliased edges intact.
 const x=Math.max(0,(bounds.x-1)/k),y=Math.max(0,(bounds.y-1)/k),x2=Math.min(w,(bounds.x+bounds.w+1)/k),y2=Math.min(h,(bounds.y+bounds.h+1)/k);
 return {x,y,w:x2-x,h:y2-y};
}

// Largest size that fits the zone with original proportions; aligned to the zone's outer edge.
export function fitInZone(crop,zone,align='left'){
 const s=Math.min(zone.w/crop.w,zone.h/crop.h),w=crop.w*s,h=crop.h*s;
 return {x:align==='right'?zone.x+zone.w-w:align==='center'?zone.x+(zone.w-w)/2:zone.x,y:zone.y+(zone.h-h)/2,w,h};
}

const plain=value=>String(value??'').normalize('NFKD').replace(/[̀-ͯ]/g,'');
export function tournamentSlug(name){return plain(name).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');}
const isoDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'');

// A series logo follows the tournament name (recurring events); an edition logo overrides it for one date.
export function logoKeys(name,date){
 const slug=tournamentSlug(name);if(!slug)return null;
 return {series:'logo:series:'+slug,edition:isoDate(date)?'logo:edition:'+slug+'|'+date:null};
}

export function exportFilename({name,date}={},width,height,page,poster){
 let part=plain(name).replace(/[^A-Za-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
 // Long names are shortened at a word boundary.
 if(part.length>60){part=part.slice(0,61);part=part.slice(0,part.lastIndexOf('_')>20?part.lastIndexOf('_'):60);}
 part=part||'Genting';
 if(poster){
  const type=poster==='seat'?'SEAT_DRAW':'CHIP_COUNTS';
  return `${part.toUpperCase()}_${isoDate(date)?date:'undated'}_DAY2_${type}_PAGE_${String(page?.number??1).padStart(2,'0')}_${width}x${height}.jpg`;
 }
 const pagePart=page?.total>1?`_${page.number}of${page.total}`:'';
 return `${part}_${isoDate(date)?date:'undated'}_Day2_Leaderboard${pagePart}_${width}x${height}.jpg`;
}

export function checkLogoFile(file){
 if(!file)throw Error('No file was selected.');
 if(!LOGO_TYPES.includes(file.type)&&!/\.(png|jpe?g|webp|svg)$/i.test(file.name||''))throw Error('Choose a PNG, JPEG, WebP or SVG image.');
 if(!file.size)throw Error('The image file is empty.');
 if(file.size>LOGO_MAX_BYTES)throw Error('The logo exceeds 10 MB.');
}

const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
// "24 Nov 2026" in English, independent of the browser locale.
export function displayDate(value){
 if(!isoDate(value))return '';
 const [y,m,d]=value.split('-').map(Number),check=new Date(Date.UTC(y,m-1,d));
 return check.getUTCMonth()===m-1&&check.getUTCDate()===d?`${String(d).padStart(2,'0')} ${months[m-1]} ${y}`:'';
}
// V51 logo palette: rgba pixel data (Uint8ClampedArray-like) -> {accent:[r,g,b], hue, sat}. A logo with no clear colour
// (black, white or grey only) gives a neutral palette {neutral:true, sat:0}; null only when the logo has no visible pixels.
export function logoPalette(data){
 let r=0,g=0,b=0,n=0;
 for(let i=0;i+3<data.length;i+=4){
  if(data[i+3]<128)continue;
  const R=data[i]/255,G=data[i+1]/255,B=data[i+2]/255,max=Math.max(R,G,B),min=Math.min(R,G,B),l=(max+min)/2,s=max===min?0:(max-min)/(1-Math.abs(2*l-1));
  if(s<.25||l<.2||l>.92)continue;
  r+=data[i];g+=data[i+1];b+=data[i+2];n++;
 }
 if(n<20){let v=0,k=0;for(let i=0;i+3<data.length;i+=4)if(data[i+3]>=128){v+=(data[i]+data[i+1]+data[i+2])/3;k++;}
  if(k<20)return null;const grey=Math.round(Math.min(220,Math.max(150,v/k)));return {accent:[grey,grey,grey],hue:0,sat:0,neutral:true};}
 const accent=[r/n,g/n,b/n].map(Math.round),[R,G,B]=accent.map(v=>v/255),max=Math.max(R,G,B),min=Math.min(R,G,B),l=(max+min)/2,d=max-min;
 let hue=0;if(d){hue=max===R?((G-B)/d)%6:max===G?(B-R)/d+2:(R-G)/d+4;hue=Math.round(hue*60+360)%360;}
 return {accent,hue,sat:d?+(d/(1-Math.abs(2*l-1))).toFixed(3):0};
}

// Colour palette of a logo for the Background Studio preview: the dominant colour (primary), a second distinct colour
// (secondary), the most vivid colour (accent) and the dark background base. Transparent pixels are ignored; white,
// black and neutral grey are only used when the logo has no real colour. Returns hex strings plus hue/sat.
const hex=([r,g,b])=>'#'+[r,g,b].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase();
function hslOf([r,g,b]){r/=255;g/=255;b/=255;const max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2,d=max-min;let h=0;if(d)h=(max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4)*60;return [(h+360)%360,d?d/(1-Math.abs(2*l-1)):0,l];}
function rgbOf(h,s,l){const a=s*Math.min(l,1-l),f=n=>{const k=(n+h/30)%12;return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)));};return [f(0),f(8),f(4)];}
export const baseColour=(hue,sat)=>hex(rgbOf(hue,Math.min(sat,.45),.05));
export function logoColours(data){
 const bins=Array.from({length:12},()=>({r:0,g:0,b:0,n:0,vivid:0}));let grey=0,greyN=0,n=0;
 for(let i=0;i+3<data.length;i+=4){if(data[i+3]<128)continue;const rgb=[data[i],data[i+1],data[i+2]],[h,s,l]=hslOf(rgb);
  if(s<.25||l<.2||l>.92){grey+=(rgb[0]+rgb[1]+rgb[2])/3;greyN++;continue;}
  const bin=bins[Math.floor(h/30)%12];bin.r+=rgb[0];bin.g+=rgb[1];bin.b+=rgb[2];bin.n++;bin.vivid+=s*(1-Math.abs(2*l-1));n++;}
 if(n<20){if(greyN<20)return null;const v=Math.round(Math.min(220,Math.max(150,grey/greyN)));return {primary:hex([v,v,v]),secondary:hex([v*.6,v*.6,v*.6]),accent:'#FFFFFF',base:baseColour(0,0),hue:0,sat:0,neutral:true};}
 const ranked=bins.map((b,i)=>({...b,i,rgb:b.n?[b.r/b.n,b.g/b.n,b.b/b.n]:null})).filter(b=>b.n).sort((a,b)=>b.n-a.n);
 const primary=ranked[0],[ph,ps,pl]=hslOf(primary.rgb);
 const second=ranked.find(b=>b!==primary&&b.n>=n*.08&&Math.min(Math.abs(b.i-primary.i),12-Math.abs(b.i-primary.i))>=1);
 const secondaryRgb=second?second.rgb:rgbOf(ph,ps,Math.max(.15,pl*.6));
 const accent=ranked.filter(b=>b.n>=n*.03).sort((a,b)=>b.vivid/b.n-a.vivid/a.n)[0]||primary;
 return {primary:hex(primary.rgb),secondary:hex(secondaryRgb),accent:hex(accent.rgb),base:baseColour(ph,ps),hue:Math.round(ph),sat:+ps.toFixed(3),neutral:false};
}
// Manual colours: "#C8102E" -> the same palette shape as logoPalette() (accent rgb, hue, sat).
export function paletteFromHex(value){const m=/^#?([0-9a-f]{6})$/i.exec(String(value||'').trim());if(!m)return null;const rgb=[0,2,4].map(i=>parseInt(m[1].slice(i,i+2),16)),[h,s]=hslOf(rgb);return {accent:rgb,hue:Math.round(h),sat:+s.toFixed(3),neutral:s<.08};}
// Background Studio note. Follows the colour source exactly as the background does (left logo, right logo, both, or
// manual colours) and names the slot to fill when the logo it needs is missing. A slot is null when it has no logo,
// else {palette} (palette null when the logo has no visible pixels).
export function backgroundNote({source,left,right,manual,day}){
 const fallback=' Until then the Genting dark background is used.',variant=` · ${day} variant (changes with the tournament date).`;
 const describe=(palette,from)=>!palette?`The ${from} has no visible colours, so the Genting dark background is used.`
  :palette.neutral?`The ${from} is black, white or grey: the background and text use neutral greys${variant}`
  :`Background and text colours from the ${from}${variant}`;
 if(source==='manual')return manual?describe(manual,'manual colours'):'Choose a primary colour under Manual colours.'+fallback;
 if(source==='left'||source==='right'){const slot=source==='left'?left:right;return slot?describe(slot.palette,source+' logo'):`Add a logo to the ${source.toUpperCase()} LOGO slot to use its colours.`+fallback;}
 if(!left&&!right)return 'Add logos to the LEFT LOGO and RIGHT LOGO slots to use their colours.'+fallback;
 if(!left||!right)return describe((left||right).palette,(left?'left':'right')+' logo')+` Add a logo to the ${left?'RIGHT':'LEFT'} LOGO slot to match both.`;
 const L=left.palette,R=right.palette;
 if(!L||!R)return L||R?describe(L||R,(L?'left':'right')+' logo'):'Neither logo has visible colours, so the Genting dark background is used.';
 if(L.neutral&&!R.neutral)return describe(R,'right logo');
 if(R.neutral)return describe(L,'left logo');
 return `Background and text colours from both logos${variant}`;
}
