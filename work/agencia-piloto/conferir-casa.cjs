// Opt-in only. Use a new chat on the running local owner's Mac panel.
'use strict';
const os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {navigate}=require('./check-navigation.cjs');
const out=path.resolve(__dirname,'../../outputs');
const request='quero que procure anuncios escalados de loja de casa, pelo menos 3 lojas com pelo menos 100 anuncios . nos estados unidos.';
const mode=process.env.ORBITA_CONFERIR;
if(!['pesquisar','visualizar'].includes(mode))throw Error('Escolha explicitamente pesquisar ou visualizar.');
let browser;
(async()=>{
 browser=await chromium.launch({headless:true,executablePath:path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell')});
 const page=await browser.newPage({viewport:{width:1480,height:990},deviceScaleFactor:1});
 const el=q=>page.locator(q).first(),errors=[];
 const shot=async name=>page.screenshot({path:path.join(out,'Orbita-'+name+'.png')});
 const decoded=async()=>{await page.waitForFunction(()=>document.querySelectorAll('#view-minerador [data-oferta] img').length>=3&&[...document.querySelectorAll('#view-minerador [data-oferta] img')].slice(0,3).every(i=>i.naturalWidth>0),null,{timeout:15000}).catch(()=>console.warn('Verificar prévias'));};
 page.on('requestfailed',r=>{if(r.url().startsWith('https://adradar.digital/media/'))console.log(r.url(),r.failure())});
 page.on('response',r=>{if(r.url().startsWith('https://adradar.digital/media/'))console.log(r.status(),r.url(),r.headers()['content-type'])});
 page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
 page.on('response',async res=>{
   if(res.url().endsWith('/api/desk/run')){
     const r=await res.json().catch(()=>null);
     if(r?.message===request&&r.state!=='running')console.log('Resultado',r.state,r.tasks.map(t=>[t.agent,t.model,t.effort,t.offers]),r.events.map(e=>e.label));
   }
 });
 await page.goto('http://127.0.0.1:43817/#local='+require('./device.cjs').ticket());
 await el('.m-link .ready').waitFor();
 await el('#main-nav [data-view=minerador]').waitFor();
 if(mode==='pesquisar'){
   await el('#mesa-codex [data-act=new]').click();
   assert.equal(await el('#m-choice-0').inputValue(),'Automático');
   assert.equal(await el('#m-choice-1').inputValue(),'gpt-6.3-astra');
   assert.equal(await el('#m-choice-2').inputValue(),'ultra');
   assert.equal(await page.locator('.m-log article').count(),0);
   await el('.m-box textarea').fill(request);
   assert(await el('#mesa-codex [data-open-library]').isChecked());
   await el('.m-box [data-act=send]').click();
   console.log('Enviado um pedido pelo painel em Automático.');
   await el('.m-log article').waitFor();
   await el('.m-log .m-live').waitFor({state:'hidden',timeout:330000});
   const summary=(await el('.m-log article summary').innerText()).replace(/\s+/g,' ');
   console.log(summary,(await el('.m-log article').innerText()).slice(0,700));
   assert.equal(summary.trim(),'Mestre Minerador');
   await shot('Casa-Pesquisa');
   assert.equal(await el('.m-library-search select').inputValue(),'US');
   assert.equal(await el('.m-library-search input').inputValue(),'home decor');
   await el('.m-log [data-act=show-offers]').click();
 }else{
   await navigate(page,'minerador');
   await el('[data-filtro=lojas]').click();
   await el('[aria-label="Filtrar por nicho"]').selectOption('casa');
   await el('[data-filtro=lojas]').click();
 }
 await el('#view-minerador').waitFor();
 const rows=page.locator('[data-oferta]');
 await rows.nth(2).waitFor();
 await decoded();
 const summary=()=>rows.evaluateAll(all=>all.map(c=>({id:c.dataset.oferta,offer:c.querySelector('h2').textContent,store:c.querySelector('header span').innerText,
    width:c.querySelector('img')?.naturalWidth,link:c.querySelector('[data-loja],[data-produto]')?.href,meta:c.querySelector('[data-biblioteca]')?.href})));
 const listings=await summary();
 console.log(JSON.stringify(listings));
 await shot('Casa-EUA');
 assert.equal(listings.length,3);
 assert.equal(new Set(listings.map(x=>x.link&&new URL(x.link).hostname)).size,3);
 assert.ok(listings.every(a=>a.width>0&&a.store.includes('Casa')));
 if(mode==='pesquisar')await el('[data-todas-pesquisas]').click();
 await page.reload();await el('#view-minerador').waitFor();
 await el('[data-filtro=lojas]').click();
 await el('[aria-label="Filtrar por nicho"]').selectOption('casa');
 await el('[data-oferta] header span').filter({hasText:'Casa'}).waitFor();
 await rows.nth(2).waitFor();await decoded();
 const after=await summary();
 assert(listings.every(l=>after.some(a=>a.id===l.id)));
 assert.deepEqual(errors,[]);
 console.log('OK · três lojas, criativos e destinos, filtro Casa e persistência.');
})().catch(e=>{console.error(e.message.slice(0,320));process.exitCode=1}).finally(()=>browser?.close());
