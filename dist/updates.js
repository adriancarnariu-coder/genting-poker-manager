// "Check for updates": compares the version of the code running in this tab (version.js) with the version published
// on the site (version.json, always fetched fresh). No service worker is used; the app keeps its data in IndexedDB and
// localStorage, which a reload does not touch.
import {APP_VERSION} from './version.js';
export {APP_VERSION};
const SEEN_KEY='genting-app-version-v1',UPDATED_KEY='genting-app-updated-at-v1';

// Called once at start: records when a new version was first opened (the date of the last successful update).
export function recordStartup(){
 let lastUpdated=null;
 try{
  const seen=localStorage.getItem(SEEN_KEY);
  if(seen&&seen!==APP_VERSION.version)localStorage.setItem(UPDATED_KEY,new Date().toISOString());
  localStorage.setItem(SEEN_KEY,APP_VERSION.version);
  lastUpdated=localStorage.getItem(UPDATED_KEY);
 }catch{}
 // Remove the one-off ?updated=... marker from the address bar after an update.
 try{const url=new URL(location.href);if(url.searchParams.has('updated')){url.searchParams.delete('updated');history.replaceState(null,'',url.pathname+url.search+url.hash);}}catch{}
 return {installed:APP_VERSION,lastUpdated};
}

export async function checkForUpdate({fetcher=globalThis.fetch,timeout=10000}={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const response=await fetcher(new URL('./version.json?check='+Date.now(),import.meta.url),{cache:'no-store',signal:controller.signal,headers:{'Cache-Control':'no-cache'}});
  // 401/403, or a sign-in page instead of the version file: the site's Netlify sign-in has expired in this tab.
  const signin=()=>Object.assign(Error('the sign-in to this site has expired'),{code:'signin'});
  if(response.status===401||response.status===403)throw signin();
  if(!response.ok)throw Error(`the server answered ${response.status}`);
  if(response.redirected&&!/\/version\.json(\?|$)/.test(new URL(response.url).pathname+'?')||/text\/html/i.test(response.headers.get('content-type')||''))throw signin();
  const latest=await response.json();
  if(!latest||typeof latest.version!=='string')throw Error('the published version file is not valid');
  return {installed:APP_VERSION,latest,available:latest.version!==APP_VERSION.version};
 }catch(error){if(error.code)throw error;throw Error(error.name==='AbortError'?'the check timed out':error.message||'the network is unavailable');}
 finally{clearTimeout(timer);}
}

// Loads the newest published files. Any Cache Storage entries are cleared first (none are created by this app today,
// but this keeps an update from being stuck if one is added later). IndexedDB and localStorage are left untouched.
export async function applyUpdate(version){
 try{if(globalThis.caches?.keys)for(const key of await caches.keys())await caches.delete(key);}catch{}
 try{const regs=await navigator.serviceWorker?.getRegistrations?.();for(const r of regs||[])await r.update();}catch{}
 const url=new URL(location.href);url.searchParams.set('updated',version);location.replace(url.href);
}
