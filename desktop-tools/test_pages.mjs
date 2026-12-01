// Checks the balanced pagination for both formats: page sizes, order, ranks and that every player appears exactly once.
// Run from the project folder: node tools/test_pages.mjs
import assert from 'node:assert/strict';
const {pageSizes,socialPages,leaderboardPages,SOCIAL_FORMATS}=await import('../app/model.js');

const social={20:[20],21:[11,10],29:[15,14],40:[20,20],41:[14,14,13],45:[15,15,15],153:[20,19,19,19,19,19,19,19]};
const full={21:[21],29:[29],41:[21,20],153:[39,38,38,38]};
const rowsOf=n=>Array.from({length:n},(_,i)=>({rank:i+1,name:'Player '+(i+1),chips:10_000_000-i*1000}));

function check(pages,n,max,label){
 const sizes=pages.map(p=>p.length),flat=pages.flat();
 assert.equal(pages.length,Math.ceil(n/max),`${label} ${n}: minimum number of pages`);
 assert.ok(Math.max(...sizes)-Math.min(...sizes)<=1,`${label} ${n}: pages differ by at most one player`);
 assert.ok(sizes.every(s=>s<=max),`${label} ${n}: no page above ${max}`);
 assert.deepEqual(flat.map(r=>r.rank),Array.from({length:n},(_,i)=>i+1),`${label} ${n}: every player once, ranks consecutive`);
 assert.equal(new Set(flat.map(r=>r.name)).size,n,`${label} ${n}: no duplicates`);
 return sizes;
}
for(const [n,expected] of Object.entries(social)){
 for(const format of Object.values(SOCIAL_FORMATS))assert.deepEqual(check(socialPages(rowsOf(+n),format),+n,20,'Post/Story'),expected,`Post/Story ${n}`);
}
for(const [n,expected] of Object.entries(full))assert.deepEqual(check(leaderboardPages(rowsOf(+n)),+n,40,'Full'),expected,`Full ${n}`);
for(let n=1;n<=400;n++){check(socialPages(rowsOf(n),SOCIAL_FORMATS.square),n,20,'Post/Story');check(leaderboardPages(rowsOf(n)),n,40,'Full');}
assert.deepEqual(pageSizes(0,20),[]);
console.log('All pagination checks passed (examples + every count from 1 to 400, both formats).');
