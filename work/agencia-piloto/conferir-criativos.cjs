// Opt in only. Re-read existing ad IDs in the owner's local library.
'use strict';
const {chromium}=require(require('node:os').homedir()+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {navigate}=require('./check-navigation.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
const mode=process.env.ORBITA_CONFERIR;
if(!['atualizar','ver'].includes(mode))throw Error('Escolha atualizar ou ver.');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:require('node:os').homedir()+'/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell'});
 try{
 const p=await browser.newPage({viewport:{width:1480,height:1060},acceptDownloads:true});
 p.setDefaultTimeout(35000);
 await p.goto('http://127.0.0.1:43817/#local='+require('./device.cjs').ticket());await p.locator('.m-link .ready').first().waitFor();
 await navigate(p,'minerador');await p.locator('[data-filtro=todos]').first().click();
 await p.locator('[data-oferta]').first().waitFor();
 const card=id=>p.locator('[data-oferta="'+id+'"]');
 const ids=['1002437319451254','2214830769088317','2586695385076045','3081540492178014','1055042990842990','1590593739034958','2375378596331248'];
 for(const id of ids){
    const row=card(id);
    if(!await row.count())continue;
    if(mode==='atualizar'&&!await row.locator('[data-download-creative]').count()){
      const response=p.waitForResponse(r=>r.url().endsWith('/api/desk/refreshCreative'));
      await row.locator('[data-refresh-creative]').click();
      const res=await response;
      if(!res.ok()){console.log('Meta indisponível',id,res.status());continue}
      await row.locator('[data-download-creative]').waitFor({timeout:6000});
    }
    if(!await row.locator('[data-download-creative]').count())continue;
    const f=p.waitForEvent('download',{timeout:30000});
    await row.locator('[data-download-creative]').click();
    const download=await f;const file=await download.path();
    const bytes=fs.readFileSync(file);
    console.log(download.suggestedFilename(),bytes.length,bytes.subarray(0,8).toString('hex'));
    assert(download.suggestedFilename().includes(id));assert(bytes.length>500);
    if(await row.locator('video').count())assert.equal(bytes.toString('ascii',4,8),'ftyp');
    await download.delete();
 }
 await p.locator('[data-filtro=lojas]').click();await p.locator('[aria-label="Filtrar por nicho"]').selectOption('casa');
 await p.locator('[data-oferta] [data-download-creative]').nth(2).waitFor();
 await p.waitForFunction(()=>Array.from(document.querySelectorAll('[data-oferta] img')).every(i=>i.complete&&i.naturalWidth>0),null,{timeout:7000}).catch(()=>{});
 await p.mouse.move(1,1);await p.evaluate(()=>window.scrollTo(0,0));await p.waitForTimeout(330);
 await p.screenshot({path:'../../outputs/Orbita-Criativos-Meta.png'});
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,300));process.exitCode=1});
