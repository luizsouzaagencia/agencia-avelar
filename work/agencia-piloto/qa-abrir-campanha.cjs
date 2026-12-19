'use strict';
const path=require('node:path'),os=require('node:os'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const {id,chat}=require('../qa-conjunto-id.json');
const out=path.resolve(__dirname,'../../outputs'),bundle=path.join(out,'Orbita-Mac'),dir=path.join(out,'Orbita-Mare-Baixa');
const errors=[];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath});
 const origin='http://127.0.0.1:43817/';
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:1060}});const page=await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.name));
  await page.goto(origin+'#local='+require(path.join(bundle,'device.cjs')).ticket());
  await page.locator('#mesa-codex .m-link .ready').waitFor({state:'attached',timeout:30000});
  await require('./check-navigation.cjs').navigate(page,'sales');
  const p=await page.context().newPage();
  p.on('pageerror',e=>errors.push(e.name));
  await p.goto(origin+'#conversa='+chat);
  const row=p.locator('#r-'+id);
  await row.locator('.m-deliveries').waitFor({timeout:16000});
  const select=row.locator('.m-deliveries select');
  const labels=(await select.locator('option').allTextContents()).slice(1);
  console.log('Navegação',labels);
  assert.equal(labels.length,9);
  for(const label of labels){
   await select.selectOption({label});assert.equal(await p.evaluate(()=>document.activeElement.textContent),label);
   await row.locator('.m-deliveries-back').click();
   assert.ok(await select.evaluate(e=>e===document.activeElement));
  }
  assert.equal(await p.locator('.m-log article').count(),1);
  const top=row.locator('.m-deliveries');
  await top.evaluate(el=>el.scrollIntoView({block:'center'}));
  await top.screenshot({path:path.join(dir,'Entregas.png')});
  await p.setViewportSize({width:390,height:844});
  assert.ok(await row.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'largura no celular');
  const shop=await ctx.newPage();
  shop.on('pageerror',e=>errors.push(e.name));
  await shop.goto(origin+'#shopify');
  await shop.locator('#mesa-codex dialog[open] .sh-app').waitFor();
  assert.equal(await shop.locator('.sh-guide details').count(),5);
  await shop.locator('.sh-app').screenshot({path:path.join(out,'Orbita-Shopify.png')});
  await shop.keyboard.press('Escape');
  await shop.locator('#mesa-codex dialog').waitFor({state:'hidden'});
  console.log('Atalho Shopify e cinco etapas do guia OK.');
  assert.deepEqual(errors,[]);
  console.log('Conversa aberta, 9 atalhos e volta no painel. Sem falhas no JS.');
  if(fs.existsSync(path.join(dir,'index.html'))){
   const gallery=await browser.newPage({offline:true});
   await gallery.goto(require('node:url').pathToFileURL(path.join(dir,'index.html')).href);
   for(const width of [390,1440]){
    await gallery.setViewportSize({width,height:940});
    assert.ok(await gallery.evaluate(()=>document.images[0].naturalWidth>0&&document.documentElement.scrollWidth<=innerWidth));
    const days=gallery.locator('details');
    assert.equal(await days.count(),7);
    await days.last().locator('summary').click();
    assert.equal(await gallery.locator('article').count(),21);
    assert.ok(await gallery.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   }
   console.log('Pacote verificado no celular e desktop.');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack?.replace(/#local=\S+/g,'#local=…').slice(0,420));process.exitCode=1});
