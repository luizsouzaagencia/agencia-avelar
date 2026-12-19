'use strict';
// Intercept the public address in a clean Chrome context. Only an isolated
// local companion receives requests. Never open apps or use a real account.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID,createHash}=require('node:crypto'),{once}=require('node:events');
const {companion}=require('./codex-web.cjs');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(local)?local:'playwright');
const site='https://orbita-estudio.vercel.app';
test('Meu Mac na web · dispositivo autorizado, revisão, retomada e revogação entre abas',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-mac-web-'));
  const home=path.join(root,'user'),folder=path.join(home,'Documents','Trabalho');
  fs.mkdirSync(folder,{recursive:true});
  const app=companion({directory:path.join(root,'Web'),salesDirectory:root,
    macOptions:{home,chooser:async()=>folder,apps:()=>({describe(){throw Error('Não abrir apps')},execute(){throw Error('Não executar apps')}})},
    createBridge:()=>({status:async()=>({ready:true,models:[{id:'simulado',efforts:['ultra']}]}),
      async run(){throw Error('Apenas comandos determinísticos')},close(){}})});
  t.after(async()=>{await app.close();fs.rmSync(root,{recursive:true,force:true})});
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const origin='http://127.0.0.1:'+app.server.address().port;
  const browser=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const errors=[],prompts=[];
  const code=read('../orbita-vercel/codex-web.js').replaceAll('http://127.0.0.1:43818',origin);
  const html='<meta charset="utf-8"><style>:root{--orbita-header:0px;--app-font:sans-serif}*{box-sizing:border-box}body{margin:0}'+
    read('mesa.css')+read('mac-ui.css')+'</style><div id="view-chat"><div id="chat-layout"></div></div>'+
    '<div id="view-catalog"><div class="view-head"></div></div><div id="view-instagram"><div class="view-head"></div></div><div id="view-minerador" hidden></div>';
  const context=await browser.newContext({viewport:{width:1366,height:860}});
  await context.grantPermissions(['local-network-access'],{origin:site});
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(origin+'/'))return route.continue();
    if(url===site+'/')return route.fulfill({body:html,contentType:'text/html; charset=utf-8'});
    errors.push(url);return route.abort();
  });
  context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
  context.on('request',r=>{
    if(r.url().startsWith(origin+'/meu-mac?'))prompts.push(r.url());
  });
  const owner=randomUUID();
  async function mount(page,id=owner){
    page.setDefaultTimeout(6500);
    await page.goto(site+'/');
    for(const content of [code,read('ofertas.js'),read('mac-ui.js'),read('mesa.js')])await page.addScriptTag({content});
    await page.evaluate(id=>{
      const account={id:id||'guest',localPair:!id,device:true};
      window.OrbitaAccount={current:()=>account};
      window.AgencyFiles={mount:()=>({setDisabled(){},clear(){},snapshot:()=>[],busy:()=>false})};
      window.desk=OrbitaDesk.mount({account,context:()=>({}),activity(){},switchView(){}});
    },id);
  }
  const page=await context.newPage(),btn=(action,p=page)=>p.locator('[data-act="'+action+'"]').first();
  const ready=p=>p.locator('.m-link i.ready').waitFor();
  const input=page.locator('.m-box textarea'),tools=page.locator('[data-mac-tools]');
  const panel=page.locator('dialog'),review=page.locator('.mac-card[data-mac-state=review]');
  const openWindow=async trigger=>(await Promise.all([page.waitForEvent('popup'),trigger.click()]))[0];
  const close=()=>btn('close').click();
  const send=async value=>{await input.fill(value);await btn('send').click()};
  await mount(page,null);
  await btn('connection').click();
  assert.equal(await btn('m-mac-access').count(),0);
  await close();
  await mount(page);
  const pair=async (trigger,remember)=>{
    const popup=await openWindow(trigger);
    await popup.locator('[name=remember]').setChecked(remember);
    const [res]=await Promise.all([page.waitForResponse(r=>r.url()===origin+'/pair'&&r.status()===200),
      popup.locator('button[type=submit]').click()]);
    await ready(page);
    return (await res.json()).deviceId;
  };
  await pair(btn('pair-web'),false);
  await btn('connection').click();
  assert.equal(await btn('m-mac-access').count(),0);
  const deviceId=await pair(btn('m-pair-web'),true);
  const digest=createHash('sha256').update(deviceId).digest('hex').slice(0,20);
  const ask='/mac mkdir Teste';
  await send(ask);
  await btn('m-mac-access').waitFor();
  assert.equal(await input.inputValue(),ask);
  assert.equal(await tools.isVisible(),false);
  assert.equal(await page.evaluate(()=>window.OrbitaWeb.macAccess('outra-conta',true).then(()=>true,()=>false)),false);
  const grant=async()=>{
    const popup=await openWindow(btn('m-mac-access'));
    await popup.getByRole('button',{name:'Permitir Meu Mac'}).click();
    await panel.getByText('Desativar Meu Mac',{exact:true}).waitFor();
    await tools.waitFor();
    await close();
  };
  await grant();
  assert.deepEqual(prompts,[origin+'/meu-mac?device='+digest]);
  assert.equal(await page.locator('#m-choice-0').inputValue(),'Automático');
  await btn('send').click();await review.waitFor();
  const target=path.join(home,'Documents','Órbita','Teste');
  assert.ok(!fs.existsSync(target));
  assert.match(await page.locator('.m-log summary').first().innerText(),/Meu Mac/);
  await mount(page);await ready(page);await review.waitFor();
  assert.ok(!fs.existsSync(target));
  await btn('mac-yes').click();
  await page.locator('.mac-card[data-mac-state=done]').waitFor();
  assert.ok(fs.statSync(target).isDirectory());
  await btn('mac-menu').click();await btn('choose').click();
  await btn('clear').waitFor();
  assert.match(await page.locator('.mac-folder').innerText(),/Trabalho/);
  await close();
  await send('/mac mkdir Cancelar');await review.waitFor();
  await btn('mac-no').click();
  await page.locator('.mac-card[data-mac-state=cancelled]').waitFor();
  assert.ok(!fs.existsSync(path.join(folder,'Cancelar')));
  const tab=await context.newPage();
  await mount(tab);await ready(tab);
  await tab.locator('[data-mac-tools]').waitFor();
  await send('/mac mkdir Revogar');await review.waitFor();
  await btn('connection').click();await btn('m-mac-access').click();
  await panel.getByText('Permitir Meu Mac',{exact:true}).waitFor();
  await tools.waitFor({state:'hidden'});
  await tab.locator('[data-mac-tools]').waitFor({state:'hidden'});
  await close();
  await page.locator('[data-mac-state=hidden]').first().waitFor();
  await mount(page);await ready(page);
  await page.locator('[data-mac-state=hidden]').first().waitFor();
  assert.equal(await page.locator('[data-mac-state=done]').count(),0);
  assert.equal(await btn('mac-yes').count(),0);
  assert.equal(await page.locator('#m-choice-0 option[value="Meu Mac"]').count(),0);
  assert.ok(!fs.existsSync(path.join(folder,'Revogar')));
  await btn('mac-settings').click();await grant();
  await page.locator('[data-mac-state=done]').waitFor();
  assert.equal(await btn('mac-yes').count(),0);
  assert.deepEqual(errors,[]);
});
