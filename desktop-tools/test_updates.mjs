// Checks how "Check for updates" reads the published version file. Run: node tools/test_updates.mjs
import assert from 'node:assert/strict';
const {checkForUpdate,APP_VERSION}=await import('../app/updates.js');
const reply=(status,body,{type='application/json',redirected=false,url='https://x/version.json'}={})=>async()=>({status,ok:status>=200&&status<300,redirected,url,headers:{get:()=>type},json:async()=>JSON.parse(body)});

assert.equal((await checkForUpdate({fetcher:reply(200,JSON.stringify(APP_VERSION))})).available,false,'same version: up to date');
assert.equal((await checkForUpdate({fetcher:reply(200,JSON.stringify({version:'2099.01.01-0000-x',builtAt:''}))})).available,true,'newer version found');
for(const status of [401,403])await assert.rejects(checkForUpdate({fetcher:reply(status,'')}),e=>e.code==='signin',`${status}: expired sign-in`);
await assert.rejects(checkForUpdate({fetcher:reply(200,'<html>',{type:'text/html; charset=utf-8',redirected:true,url:'https://x/.netlify/login'})}),e=>e.code==='signin','sign-in page instead of the file');
await assert.rejects(checkForUpdate({fetcher:reply(404,'')}),e=>!e.code&&/404/.test(e.message),'other errors keep their message');
await assert.rejects(checkForUpdate({fetcher:async()=>{throw TypeError('Failed to fetch');}}),e=>!e.code,'network error');
console.log('All update check tests passed.');
