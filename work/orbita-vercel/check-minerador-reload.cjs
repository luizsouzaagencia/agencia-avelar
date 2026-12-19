'use strict';
// Regression for a direct reload of the web Minerador with a remembered pairing.
// Temporary signed-in profile and real companion. Intercept every external request.
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),os=require('os'),{once}=require('events'),{randomUUID}=require('crypto');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'reload-ofertas-')),site='https://orbita-estudio.vercel.app';
const {companion}=require('../agencia-piloto/codex-web.cjs');
const profile={id:randomUUID(),name:'QA local',email:'qa@example.invalid'};
const app=companion({directory,salesDirectory:path.join(directory,'sales'),createBridge:()=>({status:async()=>({ready:true,models:[{id:'gpt-6.3-astra',efforts:['ultra']}]}),close(){}})});
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try {
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 const local='http://127.0.0.1:'+app.server.address().port;
 const html=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8').replaceAll('http://127.0.0.1:43818',local);
 const ctx=await browser.newContext({viewport:{width:1410,height:950}});
 await ctx.grantPermissions(['local-network-access'],{origin:site});
 let requests=0,pairings=0,fail=0,attempts=0;
 const errors=[];
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===site){
    if(u.pathname==='/')return r.fulfill({body:html,contentType:'text/html; charset=utf-8'});
    if(u.pathname.startsWith('/api/account'))return r.fulfill({json:{account:profile}});
    if(u.pathname==='/api/sales')return r.fulfill({json:{configured:false,range:'today'}});
    return r.fulfill({status:404,body:''});
  }
  if(u.origin===local){
    if(u.pathname==='/pair')pairings++;
    if(u.pathname==='/challenge'){attempts++;if(fail>0){fail--;return r.abort()}}
    if(u.pathname==='/api/desk/offers')requests++;
    return r.continue()
  }
  errors.push(u.hostname);return r.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(6100);p.on('pageerror',e=>errors.push(e.message));
 await p.goto(site+'/');
 const [auth]=await Promise.all([p.waitForEvent('popup'),p.locator('[data-act=pair-web]').click()]);
 await auth.locator('input[name=remember]').check();await auth.locator('button[type=submit]').click();
 await p.locator('.m-link i.ready').waitFor({state:'attached'});
 await p.click('#main-nav [data-view=minerador]');
 const list=p.locator('#view-minerador .of-empty'),note=p.locator('#view-minerador .of-note');
 await list.waitFor();assert.equal(requests,1);
 for(const n of [0,1]){
  fail=n;await p.reload({waitUntil:'domcontentloaded'});
  await p.locator('#view-minerador').waitFor();await p.locator('.m-link i.ready').waitFor({state:'attached'});
  await list.waitFor({timeout:3000}).catch(()=>{});
  console.log('falhas simuladas',n,'pesquisas',requests,'desafios',attempts,'conexões manuais',pairings,'alerta',await note.innerText());
  assert.equal(await note.innerText(),'');assert(await list.isVisible());assert.equal(requests,2+n);assert.equal(pairings,1)
 }
 assert.deepEqual(errors,[]);console.log('OK reabertura direta e retomada automática do Minerador')
 }finally{await browser.close();await app.close();fs.rmSync(directory,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message.slice(0,480));process.exitCode=1});
