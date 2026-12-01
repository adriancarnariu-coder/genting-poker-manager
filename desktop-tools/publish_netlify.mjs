// Publishes the Day 2 Leaderboard to the existing Netlify project (genting-poker-manager-adrian), in Production.
//
//   node tools/publish_netlify.mjs            check, sync V51 TEST/app -> NETLIFY FINAL, run the tests, deploy, verify
//   node tools/publish_netlify.mjs --check    only the checks, no deploy
//   node tools/publish_netlify.mjs --verify   compare the live site with NETLIFY FINAL, no deploy
//   node tools/publish_netlify.mjs --rollback <deploy id>   republish an earlier deploy (ids: Netlify > Deploys)
//
// Needs Netlify CLI logged in once (`netlify login`). No password or token is stored in this project.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {stampVersion} from './stamp_version.mjs';

const SITE_ID='a195f1f6-82bf-4366-89bf-dfa09332703d';            // genting-poker-manager-adrian (not a secret)
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const SOURCE=path.join(ROOT,'app');
const TARGET=path.resolve(ROOT,'..','Genting Poker Manager NETLIFY FINAL');
const KEEP_IN_TARGET=new Set(['_headers']);                       // Netlify-only files that are not in app/
// Data, archives, keys, and backup/credential files that are not app code (session-backup.js is app code).
const FORBIDDEN=/\.(xlsx?|xlsm|csv|json|env|key|pem|bak|zip)$|(^|\/)[^/]*(backup|credential|secret|password)[^/]*\.(?!js$)[^/.]+$/i;
const args=process.argv.slice(2);
const netlify=(...a)=>execFileSync('netlify',a,{encoding:'utf8',shell:true,stdio:['ignore','pipe','pipe']});
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const rel=(base,f)=>path.relative(base,f).split(path.sep).join('/');
const sha1=f=>createHash('sha1').update(fs.readFileSync(f)).digest('hex');

// Every local file must be online with the same SHA-1. Netlify lists some paths in lower case, so names are compared
// without case (the server and Windows are case-insensitive for these files).
function verifyOnline(rollbackPoint){
 const online=JSON.parse(netlify('api','listSiteFiles','--data',JSON.stringify(JSON.stringify({site_id:SITE_ID}))));
 const shaOnline=new Map(online.map(f=>[f.path.slice(1).toLowerCase(),f.sha]));
 const local=walk(TARGET).map(f=>rel(TARGET,f)).filter(f=>!KEEP_IN_TARGET.has(f));
 const wrong=local.filter(f=>shaOnline.get(f.toLowerCase())!==sha1(path.join(TARGET,f)));
 if(wrong.length)throw Error('Online files differ from the local version: '+wrong.join(', ')+(rollbackPoint?`. Roll back with --rollback ${rollbackPoint}`:''));
 const live=JSON.parse(netlify('api','getSite','--data',JSON.stringify(JSON.stringify({site_id:SITE_ID})))).published_deploy;
 console.log(`Verified: all ${local.length} files online match the local version. Live deploy ${live?.id} (${live?.context}, ${live?.state}).`+(rollbackPoint?` Rollback point: ${rollbackPoint}`:''));
}
if(args[0]==='--verify'){verifyOnline();process.exit(0);}
if(args[0]==='--rollback'){
 if(!/^[0-9a-f]{24}$/.test(args[1]||''))throw Error('Give the deploy id to republish, e.g. --rollback 6b0a070a466d3336b643ca2b');
 netlify('api','restoreSiteDeploy','--data',JSON.stringify(JSON.stringify({site_id:SITE_ID,deploy_id:args[1]})));
 console.log('Republished deploy',args[1],'in Production.');process.exit(0);
}

// 1. Nothing private may be published: no Excel, CSV, JSON data, backups or keys in the app folder.
const files=walk(SOURCE).map(f=>rel(SOURCE,f));
const blocked=files.filter(f=>FORBIDDEN.test(f)&&!/^flags\/LICENSE/.test(f)&&f!=='version.json');
if(blocked.length)throw Error('Refusing to publish these files: '+blocked.join(', '));
// 2. Tests (country register, flags, GDPR separation) must pass.
for(const test of ['test_countries.mjs','test_pages.mjs','test_flights.mjs','test_updates.mjs'])execFileSync(process.execPath,[path.join(ROOT,'tools',test)],{stdio:'inherit'});
if(args.includes('--check')){console.log('Checks passed. Nothing was published.');process.exit(0);}
// The version id changes only when a file changed; "Check for updates" in the app compares against it.
const stamped=stampVersion(SOURCE);console.log('App version:',stamped.version);
files.push(...['version.js','version.json'].filter(f=>!files.includes(f)));
// 3. Sync app/ -> NETLIFY FINAL (exact copy; files removed from app/ are removed there too, _headers kept).
for(const f of walk(TARGET).map(f=>rel(TARGET,f)))if(!KEEP_IN_TARGET.has(f)&&!files.includes(f))fs.rmSync(path.join(TARGET,f));
for(const f of files){const to=path.join(TARGET,f);fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(path.join(SOURCE,f),to);}
// 4. Deploy to Production on the existing project (same URL), then verify every file online.
const before=JSON.parse(netlify('api','getSite','--data',JSON.stringify(JSON.stringify({site_id:SITE_ID})))).published_deploy?.id;
console.log('Previous production deploy (rollback point):',before);
const message=`Day 2 Leaderboard update ${new Date().toISOString().slice(0,16).replace('T',' ')}`;
console.log(netlify('deploy','--no-build','--prod','--site',SITE_ID,'--dir',JSON.stringify(TARGET),'--message',JSON.stringify(message)).split('\n').filter(l=>/live|URL|Deploying|upload/i.test(l)).join('\n'));
verifyOnline(before);

