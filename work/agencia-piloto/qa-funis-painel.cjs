'use strict';
// Validate the two deep links in a fresh local app session. Never sends a chat message.
const path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out=path.resolve(__dirname,'../../outputs');
const origin='http://127.0.0.1:43817/';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  const errors=[];
  ctx.on('request',r=>{if(r.url()===origin+'api/desk/send')errors.push('Novo envio')});
  const login=await ctx.newPage();
  await login.goto(origin+'#local='+require(path.join(out,'Orbita-Mac/device.cjs')).ticket());
  await login.locator('#mesa-codex .m-link .ready').waitFor({state:'attached',timeout:30000});
  await require('./check-navigation.cjs').navigate(login,'sales');
  for(const topic of ['relacionamento','diabetes']){
   const {id,chat}=require('../qa-funil-'+topic+'.json');
   const {quiz:q,funnel:f}=require('../qa-funil-'+topic+'-dados.json');
   const p=await ctx.newPage();
   p.setDefaultTimeout(8500);
   p.on('pageerror',e=>errors.push(e.name));
   await p.goto(origin+'#conversa='+chat);
   const row=p.locator('#r-'+id);
   const get=s=>row.locator('.orb-quiz '+s);
   await get('.q-next').waitFor({timeout:15000});
   assert.equal(await p.locator('.m-log article').count(),1);
   assert.equal(await row.locator('.fn-node').count(),5);
   assert.equal(await get('.q-title').textContent(),q.title);
   await get('.q-next').click();
   for(const [i,profile] of q.profiles.entries()){
    if(i===1)await p.setViewportSize({width:375,height:812});
    for(const item of q.questions){
     assert.equal(await get('.q-title').textContent(),item.text);
     const choice=get('.q-option').nth(item.keys.indexOf(i+1));
     await choice.click();await get('.q-next').click();
    }
    assert.equal(await get('.q-title').textContent(),profile.name);
    await get('.q-view-offer').click();
    const full=[await get('.q-offer-copy').textContent(),await get('.q-accept').textContent()];
    if(topic==='diabetes')full.push(await get('.q-refuse').textContent());
    assert.equal(full.join('\n\n'),f.steps[3].copy);
    assert.ok(await row.locator('.orb-quiz').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    for(const decision of ['accept','refuse']){
      await get('.q-'+decision).click();
      assert.match(await get('.q-finish').innerText(),decision==='accept'?/aceitar a oferta/:/recusar a oferta/);
      await get('.q-revisit').click();
    }
    await get('.q-decline').click();await get('.q-next').click();
   }
   await p.reload();
   await get('.q-next').waitFor({timeout:15000});
   assert.equal(await get('.q-title').textContent(),q.title);
   console.log(topic,'link direto, 3 perfis, oferta, 5 etapas, recarregar OK');
   await p.close();
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.replace(/#local=\S+/g,'#local=…').slice(0,550));process.exitCode=1});
