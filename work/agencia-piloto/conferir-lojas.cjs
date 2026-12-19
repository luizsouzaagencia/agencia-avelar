// Opt-in only. Use a new chat on the running local owner's Mac panel.
'use strict';
const os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {navigate}=require('./check-navigation.cjs');
const out=path.resolve(__dirname,'../../outputs');
const request='Encontre três lojas de moda com sinais de escala na Biblioteca de Anúncios da Meta, em qualquer país. Mostre o criativo e a página de produto de cada uma.';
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
   await el('.m-box [data-act=send]').click();
   console.log('Enviado um pedido pelo painel em Automático.');
   await el('.m-log article').waitFor();
   await el('.m-log .m-live').waitFor({state:'hidden',timeout:330000});
   const summary=(await el('.m-log article summary').innerText()).replace(/\s+/g,' ');
   console.log(summary,(await el('.m-log article').innerText()).slice(0,700));
   assert.equal(summary.trim(),'Mestre Minerador');
   await el('.m-log [data-act=show-offers]').click();
 }else{
   await navigate(page,'minerador');
   await el('[data-filtro=lojas]').click();
 }
 await el('#view-minerador').waitFor();
 const rows=page.locator('[data-oferta]');
 await rows.nth(2).waitFor();
 await decoded();
 const summary=()=>rows.evaluateAll(all=>all.map(c=>({id:c.dataset.oferta,offer:c.querySelector('h2').textContent,store:c.querySelector('header span').innerText,
    width:c.querySelector('img')?.naturalWidth,link:c.querySelector('[data-loja],[data-produto]')?.href,meta:c.querySelector('[data-biblioteca]')?.href})));
 const niches=el('[aria-label="Filtrar por nicho"]');
 await niches.selectOption('vestuario');
 await el('[data-oferta] header span').filter({hasText:'Vestuário'}).waitFor();
 await el('.of-grid[aria-busy=true]').waitFor({state:'detached'});
 await rows.nth(2).waitFor();
 await decoded();
 const first=await summary();console.log('Lojas',JSON.stringify(first));
 assert.ok(new Set(first.map(x=>x.link&&new URL(x.link).host).filter(Boolean)).size>=3);
 await el('#app-header [data-theme-toggle]').click();
 await page.mouse.move(1,1);await page.waitForTimeout(600);await shot('Minerador-Lojas');
 await el('#app-header [data-theme-toggle]').click();await page.waitForTimeout(450);await shot('Minerador-Claro');
 await page.reload();
 await el('#view-minerador').waitFor();
 await el('[data-filtro=lojas]').click();
 await rows.nth(2).waitFor();
 await niches.selectOption('vestuario');
 await el('.of-grid[aria-busy=true]').waitFor({state:'detached'});await rows.nth(2).waitFor();
 await decoded();const next=await summary();assert.ok(next.slice(0,3).every(t=>t.store.includes('Vestuário')));assert.deepEqual(first.map(r=>r.id),next.map(r=>r.id));
 await el('[data-filtro=escala]').click();
 await el('.of-grid[aria-busy=true]').waitFor({state:'detached'});
 await decoded();assert.equal(await niches.inputValue(),'vestuario');
 await page.mouse.move(1,1);await shot('Minerador-Nichos');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(600);await shot('Minerador-Mobile');
 assert.deepEqual(errors,[]);assert.ok(first.slice(0,3).every(r=>r.width>0)&&next.slice(0,3).every(r=>r.width>0),'Verificar imagens');
 console.log('Seção de lojas e persistência verificadas');
})().catch(e=>{console.error(e.message.replace(/#local=\S+/g,'[local]').slice(0,350));process.exitCode=1}).finally(async()=>{await browser?.close()});
