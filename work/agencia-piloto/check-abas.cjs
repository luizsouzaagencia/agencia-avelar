'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const read = name => fs.readFileSync(path.join(__dirname,name),'utf8');
const {fixtureAccount,stateKey,prepareTestStore}=require('./check-account-fixture.cjs');
const key=stateKey(fixtureAccount);
function panel() {
  const files = {APP_STYLE:'style.css',FINISH_STYLE:'finish.css',ACCOUNT_STYLE:'account.css',ACCOUNT_VIEW:'account-view.js',APP_ENGINE:'engine.js',FILE_STORE:'assets-store.js',
    FILE_INPUT:'attachments.js',TASK_RUNNER:'run-tasks.js',DELIVERY_EXPORT:'export.js',STUDIO_CODEX:'studio-codex.js',AGENT_MAP:'agent-map.js',APP_SCRIPT:'app.js'};
  let page = read('page.html');
  for(const [token,file] of Object.entries(files)) page=page.replace('/* '+token+' */',()=>read(file));
  const globe='<html lang="pt-BR"><body><p id="status"></p><script>window.onmessage=e=>{if(e.data?.type==="orbita:activity")document.getElementById("status").textContent=e.data.label;};parent.postMessage({type:"orbita:globe-ready"},"*");</script></body></html>';
  return page.replace('/* GLOBE_SOURCE */',JSON.stringify(globe).replaceAll('<','\\u003c'))
    .replace('__PHOTO__','data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==');
}
function gate() {
  let open;
  return {wait:new Promise(r=>{open=r;}),open};
}
async function nav(page,view) {
  await page.bringToFront();
  await page.locator('nav [data-view="'+view+'"]').click();
}
async function send(page,message) {
  await nav(page,'chat');
  await page.locator('#chat-input').fill(message);
  await page.locator('#chat-form').evaluate(form=>form.requestSubmit());
}
const state = page => page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const ready = page => page.waitForFunction(()=>!document.getElementById('chat-input').disabled,null,{polling:20});
const card = (page,id) => page.locator('#messages [data-draft="'+id+'"]');
async function waitState(page,predicate) {
  await page.waitForFunction(({predicate,key})=>new Function('s','return '+predicate)(JSON.parse(localStorage.getItem(key))),{predicate,key},{polling:20,timeout:8000});
}

(async()=>{
  const html=panel();
  const server=http.createServer((_req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    const context=await browser.newContext({viewport:{width:1100,height:870}});
    let hold,started,failNext=false;
    const submitted=[];
    const briefs=[];
    const errors=[];
    context.on('page',p=>p.on('pageerror',e=>{errors.push(e.message); console.error(e.message);}));
    await context.route('**/api/**',async route=>{
      const api=new URL(route.request().url()).pathname;
      if(api==='/api/account')return route.fulfill({json:{account:fixtureAccount}});
      if(api==='/api/status')return route.fulfill({json:{service:'orbita-local',ready:true,model:'fixture'}});
      if(api==='/api/design') {
        const {drafts}=route.request().postDataJSON();
        return route.fulfill({json:{model:'fixture',designs:drafts.map((_,index)=>({index,layout:'editorial',position:'centro',reason:'Marca fictícia.'}))}});
      }
      if(api==='/api/compose') {
        const input=route.request().postDataJSON();
        const {request,drafts}=input;
        submitted.push(request);briefs.push(input);
        if(hold){const release=hold;hold=null;started.open();await release.wait;}
        if(failNext){failNext=false;return route.fulfill({status:503,json:{error:'Conexão interrompida no teste.'}}).catch(()=>{});}
        return route.fulfill({json:{model:'fixture',edits:drafts.map((d,index)=>({index,headline:d.heading||'Seleção',body:'Cerâmica para a mesa.',cta:d.cta||'Conheça',slides:d.slides||[]}))}}).catch(()=>{});
      }
      throw new Error('Rota inesperada '+api);
    });
    const a=await context.newPage(), b=await context.newPage();
    a.setDefaultTimeout(6000);b.setDefaultTimeout(6000);
    const url='http://127.0.0.1:'+server.address().port;
    await Promise.all([a.goto(url),b.goto(url)]);
    await prepareTestStore(a);
    assert.equal(await a.locator('nav [aria-current=page]').getAttribute('data-view'),'sales');
    // A writes a prompt. While its generation is held, B changes settings and asks a second question.
    const release=hold=gate();started=gate();
    await send(a,'Crie uma seção para a loja.');
    await Promise.race([started.wait,new Promise((_,reject)=>setTimeout(()=>reject(Error('Copy não iniciou.')),5000))]);
    await nav(b,'brand');
    await b.getByLabel('Nome da marca').fill('Marca de duas abas');
    await b.locator('#brand-form').evaluate(f=>f.requestSubmit());
    await b.getByText('Marca salva. O chat já pode usar esta referência.').waitFor();
    assert.equal((await state(b)).messages.length,1);
    await send(b,'Quais produtos estão disponíveis no catálogo?');
    await waitState(b,'s?.messages.length === 3');
    release.open();
    await waitState(a,'s?.messages.length === 4 && s.drafts.length === 1 && s.runs.length === 2');
    await ready(a);await ready(b);
    const original=(await state(a)).drafts[0];
    assert.equal(original.brand.name,'Loja de teste');
    assert.equal((await state(a)).brand.name,'Marca de duas abas');
    await card(b,original.id).waitFor();
    // Approval from B updates A's open overlay and survives reload.
    await card(a,original.id).click();await card(b,original.id).click();
    await b.locator('#approve-draft').click();
    await a.getByRole('button',{name:'Versão aprovada'}).waitFor();
    assert.equal(await a.locator('#preview-dialog').evaluate(el=>el.open),true);
    await b.locator('#close-preview').click();await a.locator('#request-edit').click();
    await send(a,'Troque o título para “Uma mesa nova”.');
    await waitState(a,'s?.drafts.length === 2');
    const revised=(await state(a)).drafts[1];
    assert.equal(revised.previous,original.id);assert.ok((await state(a)).drafts[0].approvedAt);
    await b.reload();
    assert.equal(await b.locator('nav [aria-current=page]').getAttribute('data-view'),'chat');
    await card(b,revised.id).waitFor();
    await nav(a,'brand');await nav(b,'brand');
    await a.getByLabel('Nome da marca').fill('Nome editado em A');
    await b.locator('#brand-form [name=tone]').fill('Tom editado em B');
    await b.locator('#brand-form').evaluate(f=>f.requestSubmit());
    await waitState(a,"s.brand.tone === 'Tom editado em B'");
    assert.equal(await a.getByLabel('Nome da marca').inputValue(),'Nome editado em A');
    await a.locator('#brand-form').evaluate(f=>f.requestSubmit());
    await waitState(b,"s.brand.name === 'Nome editado em A' && s.brand.tone === 'Tom editado em B'");
    // An explicit failed request has exactly one retry even when both tabs click together.
    failNext=true;
    await send(a,'Crie uma página de produto para a Caneca Brisa.');
    await a.locator('[data-retry]').waitFor();await nav(b,'chat');await b.locator('[data-retry]').waitFor();
    const before=submitted.length;
    const retryRelease=hold=gate();started=gate();
    await Promise.all([a,b].map(p=>p.evaluate(()=>document.querySelector('[data-retry]')?.click())));
    await started.wait;retryRelease.open();
    await waitState(a,'s.drafts.length === 3 && !s.messages.some(m=>m.retry)');
    assert.equal(submitted.length,before+1);
    // Reload while in flight: single interruption, single retained user message.
    const busy=hold=gate();started=gate();
    await send(a,'Crie uma seção para a Caneca Brisa.');
    await started.wait;
    await a.reload();busy.open();
    await a.locator('[data-retry]').waitFor();
    const end=await state(a);
    assert.equal(end.messages.filter(m=>m.retry).length,1);
    assert.equal(end.messages.filter(m=>m.body==='Crie uma seção para a Caneca Brisa.').length,1);
    assert.equal(end.drafts.length,3);
    assert.ok(end.drafts[0].approvedAt);
    await nav(a,'instagram');await a.reload();
    assert.equal(await a.locator('nav [aria-current=page]').getAttribute('data-view'),'instagram');
    await nav(b,'catalog');await b.locator('#catalog-file').setInputFiles({name:'catalogo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({products:[{id:'copo',name:'Copo',price:22,stock:4}]}))});
    await waitState(a,"s.imported && s.products[0].id==='copo' && s.drafts.length===3");
    // A revision not yet sent is local to its tab and survives reload with its exact files.
    await nav(a,'chat');await card(a,revised.id).click();await a.locator('#request-edit').click();
    const unsent='Troque o título para “Revisão pendente”.';
    await a.locator('#chat-input').fill(unsent);
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=','base64');
    await a.locator('#chat-files').setInputFiles([
      {name:'orientacao.txt',mimeType:'text/plain',buffer:Buffer.from('Tom: acolhedor.')},
      {name:'referencia.png',mimeType:'image/png',buffer:png}
    ]);
    await a.getByText('2 arquivos prontos para envio.').waitFor();
    const beforeFiles=await a.evaluate(k=>JSON.parse(sessionStorage.getItem(k+'-editor-files')).entries,key);
    const messageCount=(await state(a)).messages.length;
    await a.reload();await a.getByText('2 anexos recuperados.').waitFor();
    assert.equal(await a.locator('#chat-input').inputValue(),unsent);
    assert.equal(await a.locator('#chat-context').isVisible(),true);
    assert.equal(await a.locator('#chat-attachments img').getAttribute('src'),beforeFiles[1].src);
    assert.equal((await state(a)).messages.length,messageCount);
    assert.equal(await b.locator('#chat-input').inputValue(),'');
    assert.equal(await b.locator('#chat-attachments .attachment-chip').count(),0);
    await a.getByRole('button',{name:'Remover referencia.png'}).click();
    await a.reload();await a.getByText('1 anexo recuperado.').waitFor();
    assert.equal(await a.locator('#chat-attachments img').count(),0);
    await a.locator('#chat-form').evaluate(form=>form.requestSubmit());
    await waitState(a,'s.drafts.length === 4');
    const restoredRevision=(await state(a)).drafts.at(-1);
    assert.equal(restoredRevision.previous,revised.id);assert.equal(restoredRevision.files[0].id,beforeFiles[0].id);
    await a.reload();await ready(a);
    assert.equal(await a.locator('#chat-input').inputValue(),'');assert.equal(await a.locator('#chat-attachments .attachment-chip').count(),0);

    // Closing the owner tab used to strand a persisted question with no receipt or retry.
    // An active request is visible in other tabs, including one cloned from its owner.
    const closing=hold=gate();started=gate();
    const receipt='Crie uma seção para o Copo.';
    await a.locator('#chat-files').setInputFiles({name:'detalhes.txt',mimeType:'text/plain',buffer:Buffer.from('Tom: natural.')});
    await a.getByText('1 arquivo pronto para envio.').waitFor();
    await send(a,receipt);await started.wait;
    const pendingId=(await state(a)).pendingRuns[0].id;
    await b.waitForFunction(()=>document.querySelector('#run-state').textContent.includes('Copy em execução · outra aba'),null,{polling:30});
    await nav(b,'sales');
    await b.frameLocator('#sales-globe').getByText(/Copy em execução/).waitFor();
    const opened=context.waitForEvent('page');
    await a.evaluate(()=>{window.open(location.href,'_blank');});
    const duplicate=await opened;await duplicate.waitForLoadState();
    assert.ok((await state(duplicate)).pendingRuns.some(p=>p.id===pendingId));
    assert.equal((await state(duplicate)).messages.filter(m=>m.retry===pendingId).length,0);
    await a.close();closing.open();
    const reopened=await context.newPage();await reopened.goto(url);await nav(reopened,'chat');
    const tryAgain=reopened.locator('[data-retry="'+pendingId+'"]');
    await tryAgain.waitFor();
    // The completion was never performed in the background. Recovery is a user action.
    const interrupted=await state(reopened);
    assert.equal(interrupted.messages.filter(m=>m.retry===pendingId).length,1);
    assert.equal(interrupted.runs.filter(r=>r.id===pendingId).length,1);
    assert.equal(interrupted.messages.filter(m=>m.who==='user' && m.body===receipt).length,1);
    assert.ok(!interrupted.pendingRuns.length);
    await tryAgain.focus();await tryAgain.press('Enter');
    await waitState(reopened,'s.drafts.length === 5 && !s.pendingRuns.length');
    assert.equal((await state(reopened)).messages.filter(m=>m.who==='user' && m.body===receipt).length,1);
    assert.equal(briefs.at(-1).attachments[0].text,'Tom: natural.');
    console.log('Revisão não enviada recuperada com texto, contexto, imagem e ID original do anexo. Nova aba recuperou pedido interrompido ao fechar e repetiu os mesmos anexos pelo teclado.');
    assert.deepEqual(errors,[]);
    console.log('Chrome · duas abas · histórico, entrega, versão, aprovação com prévia aberta, marca, catálogo, retry único e restauração de seção após reload aprovados.');
  }catch(error){
    for(const page of browser.contexts()[0]?.pages() || []) {
      console.error('Estado de teste',await page.evaluate(()=>({value:document.querySelector('#brand-form [name=name]')?.value,view:document.querySelector('nav [aria-current=page]')?.dataset.view,marca:document.querySelector('#brand-feedback')?.textContent,chat:document.querySelector('#attachment-status')?.textContent,run:document.querySelector('#run-state')?.textContent,forms:[...document.querySelectorAll('#brand-form :invalid')].map(el=>el.name),state:JSON.parse(localStorage.getItem('orbita-estudio-v1:27bff7f2-e2b6-41ed-842f-2ac1c1d1a63c'))?.messages.map(m=>m.body)})).catch(()=>({})));
    }
    throw error;
  }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
