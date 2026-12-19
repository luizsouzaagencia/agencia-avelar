'use strict';
const path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out=path.resolve(__dirname,'../../outputs');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath});
 try{
  for(const [width,height,colorScheme] of [[1440,920,'light'],[320,710,'dark']]){
   const page=await browser.newPage({offline:true,viewport:{width,height},colorScheme});
   page.setDefaultTimeout(4500);
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,155))});
   page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Requisição externa')});
   await page.goto(pathToFileURL(path.join(out,'Orbita-Funis.html')).href);
   const frame=page.frameLocator('iframe:visible');
   const set=(attr,k)=>page.locator('button[data-'+attr+'="'+k+'"]').click();
   const fits=async()=>{
     assert.equal(await page.locator('iframe:visible').count(),1);
     for(const root of [page,frame])assert.ok(await root.locator('html').evaluate(d=>d.scrollWidth<=d.clientWidth+1),width+'px');
     assert.deepEqual(errors,[]);
   };
   await fits();
   for(const t of ['relacionamento','diabetes']){
     const {quiz:q}=require('../qa-funil-'+t+'-dados.json');
     await set('topic',t);
     assert.equal(await frame.locator('.q-title').textContent(),q.title);
     await fits();
     if(width===1440)await page.screenshot({path:path.join(out,'Orbita-Funis',t,'Teste.png')});
     await frame.locator('.q-next').click();
     await frame.locator('.q-option').nth(1).click();
     await set('screen','Funil');
     assert.equal(await frame.locator('.fn-node').count(),5);
     await frame.locator('.fn-node').nth(3).click();
     await fits();
     await set('screen','Quiz');
   }
   for(const t of ['relacionamento','diabetes']){
     const {quiz:q}=require('../qa-funil-'+t+'-dados.json');
     await set('topic',t);
     assert.equal(await frame.locator('.q-option').nth(1).getAttribute('aria-pressed'),'true');
     for(let i=0;i<5;i++){
       if(i>0)await frame.locator('.q-option').nth(q.questions[i].keys.indexOf(2)).click();
       await frame.locator('.q-next').click();
     }
     assert.equal(await frame.locator('.q-title').textContent(),q.profiles[1].name);
     await frame.locator('.q-view-offer').click();await fits();
     await frame.locator(width===1440?'.q-accept':'.q-refuse').click();
     await fits();
   }
   console.log('Offline',width,colorScheme,'dois temas + mapas, respostas preservadas, decisão OK');
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,460));process.exitCode=1});
