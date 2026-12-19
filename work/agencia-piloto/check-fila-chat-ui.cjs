'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {createDesk}=require('./mesa.cjs');

test('Chat · envia durante uma resposta, restaura a fila ao recarregar e cancela cada pedido separadamente',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-fila-ui-'));
  const owner=randomUUID(),started=[],errors=[],cancelled=[];
  const model={id:'gpt-6.3-astra',efforts:['ultra'],defaultEffort:'ultra'};
  const desk=createDesk({directory:dir,createBridge:()=>({
    status:async()=>({ready:true,models:[model]}),close(){},
    async run({signal,prompt}){
      started.push(prompt);
      signal.throwIfAborted();
      await new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
    }
  })});
  t.after(async()=>{await desk.close();fs.rmSync(dir,{recursive:true,force:true})});
  const pw=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const browser=await require(fs.existsSync(pw)?pw:'playwright').chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('http://localhost/**',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/mesa.js')return route.fulfill({contentType:'text/javascript',path:path.join(__dirname,'mesa.js')});
    if(!url.pathname.startsWith('/api/desk/'))return route.fulfill({contentType:'text/html',body:
      '<!doctype html><meta charset="utf-8"><main id="view-chat"><div id="chat-layout"></div></main>'+
      '<div id="view-catalog"><div class="view-head"></div></div><div id="view-instagram"><div class="view-head"></div></div>'+
      '<script src="/mesa.js"></script><script>'+
      'window.AgencyFiles={mount:()=>({snapshot:()=>[],clear(){},setDisabled(){},busy:()=>false})};'+
      'window.OrbitaOffers={libraryChoice:\'<label><input type="checkbox" data-open-library></label>\',skipLibrary:()=>false,mount:()=>({})};'+
      'window.OrbitaMac={create:()=>({})};'+
      'window.OrbitaDesk.mount({account:{id:"qa"},activity(){},switchView(){},context:()=>({})});</script>'});
    const name=url.pathname.split('/').pop(),data=route.request().postDataJSON();
    if(name==='cancel')cancelled.push(data.id);
    try{await route.fulfill({json:await desk.handle(owner,name,data)})}
    catch(e){await route.fulfill({status:e.status||500,json:{error:e.message}}).catch(()=>{})}
  });
  await page.goto('http://localhost/');
  assert.deepEqual(errors,[]);
  const send=async message=>{
    await page.getByRole('textbox',{name:'Mensagem para o Órbita'}).fill(message);
    await page.locator('[data-act=send]').click();
    await page.locator('article').filter({hasText:message}).waitFor();
  };
  await send('Escreva a primeira legenda de lançamento.');
  await send('Crie a segunda legenda para a coleção de verão.');
  const history=await desk.handle(owner,'list');
  const {runs}=await desk.handle(owner,'history',{chat:history.chats[0].id});
  assert.equal(runs.length,2);
  assert.equal(runs[1].queued,true);
  await page.reload();
  const first=page.locator('#r-'+runs[0].id),second=page.locator('#r-'+runs[1].id);
  await second.getByRole('button',{name:'Retirar da fila'}).click();
  await second.locator('.m-failure').filter({hasText:'Pedido retirado da fila.'}).waitFor();
  assert.equal(await first.getByRole('button',{name:'Parar resposta'}).count(),1);
  await first.getByRole('button',{name:'Parar resposta'}).click();
  await first.locator('.m-failure').filter({hasText:'Pedido interrompido.'}).waitFor();
  assert.deepEqual(cancelled,[runs[1].id,runs[0].id]);
  assert.equal(started.length,1);
  assert.deepEqual(errors,[]);
});
