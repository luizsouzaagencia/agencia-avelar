'use strict';

const {chromium} = require('playwright');
const {fixtureAccount,stateKey} = require('./check-account-fixture.cjs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');

async function panel() {
  const files = {APP_STYLE:'style.css',FINISH_STYLE:'finish.css',ACCOUNT_STYLE:'account.css',ACCOUNT_VIEW:'account-view.js',
    APP_ENGINE:'engine.js',FILE_STORE:'assets-store.js',FILE_INPUT:'attachments.js',TASK_RUNNER:'run-tasks.js',
    DELIVERY_EXPORT:'export.js',STUDIO_CODEX:'studio-codex.js',AGENT_MAP:'agent-map.js',APP_SCRIPT:'app.js'};
  let html=await fs.readFile(path.join(__dirname,'page.html'),'utf8');
  for (const [marker,file] of Object.entries(files)) {
    const source = await fs.readFile(path.join(__dirname,file),'utf8');
    html=html.replace('/* '+marker+' */',()=>source);
  }
  return html.replace('/* GLOBE_SOURCE */','"<!doctype html><title>Mapa</title>"')
    .replace('__PHOTO__','data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==');
}

(async()=>{
  const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-vazio-'));
  const errors=[];
  try {
    const html=await panel();
    const url='http://127.0.0.1:43901/';
    const key=stateKey(fixtureAccount);
    const nav=(p,view)=>p.locator('nav [data-view="'+view+'"]').click();
    const saved=(p,id=key)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),id);
    async function page(account,initial) {
      const p=await browser.newPage({acceptDownloads:true});
      p.on('pageerror',e=>errors.push(e.message));
      if (account) {
        await p.route('**/*',route=>{
          const pathname=new URL(route.request().url()).pathname;
          if (pathname==='/') return route.fulfill({contentType:'text/html',body:html.replace('<head>','<head><meta name="orbita-runtime" content="cloud">')});
          if (pathname==='/api/account') return route.fulfill({json:{account:fixtureAccount}});
          if (pathname==='/api/status') return route.fulfill({json:{service:'orbita-local',accountRequired:true,authenticated:true,ready:false}});
          return route.abort();
        });
        if (initial) await p.addInitScript(({key,initial})=>{
          if (location.origin.startsWith('http://127.0.0.1')&&!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(initial));
        },{key,initial});
        await p.goto(url);
      } else {
        const fp=path.join(tmp,'demo.html');await fs.writeFile(fp,html);await p.goto(pathToFileURL(fp).href);
      }
      await p.locator('#orbita-shell').waitFor();
      return p;
    }
    const demo=await page(false);
    await nav(demo,'catalog');assert.equal(await demo.locator('#products .product-card').count(),3);
    await nav(demo,'chat');assert(await demo.locator('.brief-photo').isVisible());
    await demo.locator('#chat-input').fill('Olá');await demo.locator('#send').click();
    await demo.locator('#messages .message.assistant').waitFor();
    const seed=await saved(demo,'orbita-estudio-v1');
    assert.equal(seed.brand.name,'Casa Senda');await demo.close();

    const p=await page(true);
    await nav(p,'brand');assert.equal(await p.locator('#brand-name').inputValue(),'');
    await nav(p,'catalog');assert.equal(await p.locator('#products .product-card').count(),0);
    assert.match(await p.locator('#catalog-intro').innerText(),/^0 produtos$/);
    await nav(p,'chat');assert(!(await p.locator('.brief-photo').isVisible()));assert(await p.locator('#onboarding-prompts').isVisible());
    assert.doesNotMatch(await p.locator('#view-chat').innerText(),/Casa Senda|Brisa|Mesa Natural|demonstração/i);
    await p.locator('#onboarding-prompts [data-view="catalog"]').click();assert(await p.locator('#view-catalog').isVisible());
    await nav(p,'instagram');assert.equal(await p.locator('#instagram-profile .profile-card').count(),0);
    await p.locator('#prepare-profile').click();assert(await p.locator('#view-brand').isVisible());
    await p.locator('#brand-name').fill('Ateliê Lume');await p.locator('#brand-tagline').fill('Objetos de madeira para casa.');
    await p.locator('#brand-form button').click();await p.locator('#brand-feedback').filter({hasText:'Marca salva'}).waitFor();
    await nav(p,'instagram');await p.locator('#prepare-profile').click();await p.locator('#send').click();
    await p.locator('#messages [data-draft]').waitFor({timeout:8000}).catch(async error=>{throw new Error(error.message+'\n'+await p.locator('#messages').innerText());});
    const profile=(await saved(p)).drafts[0];assert.deepEqual(profile.productIds,[]);assert.equal(profile.copy,'Objetos de madeira para casa.');
    await nav(p,'instagram');assert.match(await p.locator('#instagram-profile').innerText(),/Ateliê Lume/);
    await p.locator('#instagram-drafts [data-draft]').click();
    await p.locator('#approve-draft').click();
    const download=p.waitForEvent('download');await p.locator('#download-draft').click();
    const zip=await download;assert(zip.suggestedFilename().endsWith('.zip'));assert.equal(await zip.failure(),null);
    await p.close();

    const prior={...seed,messages:[{who:'user',body:'Trabalho da loja'}],drafts:[profile],runs:[],extra:{preservar:1}};
    const legacy=await page(true,prior);
    await legacy.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.workspaceVersion===2,key);
    const migrated=await saved(legacy);assert.deepEqual(migrated.products,[]);assert.equal(migrated.brand.name,'');
    for(const field of ['messages','drafts','runs','extra'])assert.deepEqual(migrated[field],prior[field]);
    await legacy.reload();await legacy.locator('#orbita-shell').waitFor();assert.deepEqual(await saved(legacy),migrated);
    await legacy.close();
    const imported=await page(true,{...prior,imported:true,brand:{...seed.brand,name:'Marca Autêntica',url:'https://marca.com.br'}});
    await imported.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.workspaceVersion===2,key);
    const correct=await saved(imported);assert.deepEqual(correct.products,seed.products);assert.equal(correct.brand.name,'Marca Autêntica');
    assert.equal(correct.brand.url,'https://marca.com.br');assert.equal(correct.brand.handle,'');await imported.close();
    assert.deepEqual(errors,[]);
    console.log('OK: demonstração offline, conta vazia, atalhos, cadastro de marca, perfil aprovado e ZIP sem SKU, migração conservadora e idempotente.');
  } finally {await browser.close();await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
