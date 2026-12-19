'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const {navigate,legacyChatHtml} = require('./check-navigation.cjs');
const html = legacyChatHtml();
const account = {id:'qa-arquivos',name:'Ana',email:'qa@example.test'};
const key = 'orbita-estudio-v1:'+account.id;
const marker = 'Linho cru com tratamento F37.';
const textFile = (name,text) => ({name,mimeType:'text/plain',buffer:Buffer.from(text)});
let browser, chatInput;

test.before(async () => {
  ({chatInput}=await import(pathToFileURL(path.resolve(__dirname,'../orbita-vercel/lib/agent-contract.mjs'))));
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
});
test.after(async () => { await browser?.close(); });

async function workspace(t) {
  const page=await browser.newPage();
  t.after(()=>page.close());
  page.setDefaultTimeout(7500);
  const packets={chat:[],compose:[],design:[]};
  await page.route('**/*', async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/') return route.fulfill({body:html,contentType:'text/html'});
    if(url.pathname==='/api/account') return route.fulfill({json:{account}});
    if(url.pathname==='/api/status') return route.fulfill({json:{service:'orbita-local',ready:true,authenticated:true,accountRequired:true,model:'fixture'}});
    const action=url.pathname.slice('/api/'.length);
    if(!packets[action]) return route.abort();
    const data=route.request().postDataJSON();
    packets[action].push(data);
    if(action==='chat') {
      try { chatInput(data); }
      catch(error) { return route.fulfill({status:error.status,json:{error:error.message}}); }
      const target=data.contextId || (/último banner/i.test(data.message) && data.drafts.at(-1)?.id);
      const next=target?'revise':data.message.startsWith('Crie')?'create':'reply';
      return route.fulfill({json:{action:next,answer:'Pedido recebido.',brief:next==='create'?'Crie um banner institucional para uma loja de roupas.':next==='revise'?'Reescreva a legenda usando o material do briefing original.':'',draftId:target||'',model:'fixture'}});
    }
    if(action==='compose') return route.fulfill({json:{edits:data.drafts.map((_,index)=>({index,headline:'Estilo para trabalhar',body:'Uma seleção para acompanhar o dia.',cta:'Conheça a coleção',slides:[]})),model:'fixture'}});
    return route.fulfill({json:{designs:data.drafts.map((_,index)=>({index,layout:'editorial',position:'centro',reason:'Leitura clara.'})),model:'fixture'}});
  });
  await page.goto('http://127.0.0.1:44223/');
  await navigate(page,'chat');
  const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  async function send(message,files=[]) {
    const number=(await state())?.messages.length || 0;
    const input=page.locator('#chat-input');
    await input.fill(message);
    if(files.length) {
      await page.locator('#chat-files').setInputFiles(files);
      await page.locator('#attachment-status').filter({hasText:/pronto/}).waitFor();
    }
    await page.locator('#send').click();
    await page.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k))?.messages.length>=n+2,[key,number]);
    const result=await state();
    assert.ok(!result.messages.at(-1).retry,result.messages.at(-1).body);
    return result;
  }
  async function edit(id) {
    await page.locator('#messages [data-draft="'+id+'"]').click();
    await page.locator('#request-edit').click();
  }
  return {page,packets,state,send,edit};
}

test('A revisão recebe o texto original, conserva a versão e não duplica o upload no histórico',async t=>{
  const {page,packets,send,edit}=await workspace(t);
  const first=await send('Crie um banner com o briefing anexo.',[textFile('original.txt',marker)]);
  assert.equal(packets.chat[0].attachments[0].text,marker);
  assert.equal(packets.compose[0].attachments[0].text,marker);
  await page.reload();
  await navigate(page,'chat');
  await edit(first.drafts[0].id);
  const revised=await send('Reescreva a legenda com o material que estava no briefing.');
  assert.equal(revised.drafts.length,2);
  assert.equal(revised.drafts[1].previous,first.drafts[0].id);
  assert.equal(packets.chat[1].contextId,first.drafts[0].id);
  assert.equal(packets.chat[1].attachments[0].text,marker);
  assert.equal(packets.compose[1].attachments[0].text,marker);
  assert.deepEqual(revised.messages.at(-2).files,[]);
  assert.deepEqual(revised.drafts[1].files.map(f=>f.name),['original.txt']);
  assert.equal(revised.runs.at(-1).files[0].reference,true);

  const chosen=await send('Reescreva a legenda do último banner.');
  assert.equal(packets.chat.at(-1).contextId,'');
  assert.equal(packets.compose.at(-1).attachments[0].text,marker);
  assert.equal(chosen.drafts.at(-1).previous,revised.drafts[1].id);
});

test('Pergunta sobre o briefing original recupera o texto; nova pergunta genérica não carrega arquivo',async t=>{
  const {packets,send}=await workspace(t);
  await send('Leia o material e aguarde.',[textFile('manual.txt',marker)]);
  await send('Qual era o material do briefing original?');
  assert.deepEqual(packets.chat.at(-1).attachments,[{name:'manual.txt',text:marker}]);
  await send('Explique o que é uma loja online.');
  assert.deepEqual(packets.chat.at(-1).attachments,[]);
  await send('Retome manual.txt.');
  assert.equal(packets.chat.at(-1).attachments[0].text,marker);
});

test('Um pedido com novo anexo só usa o material anterior se ele também foi solicitado',async t=>{
  const {packets,send}=await workspace(t);
  await send('Leia o material e aguarde.',[textFile('cliente-um.txt','Material interno do primeiro cliente.')]);
  await send('Resuma o arquivo que anexei neste pedido.',[textFile('cliente-dois.txt','Material público do segundo cliente.')]);
  assert.deepEqual(packets.chat.at(-1).attachments.map(f=>f.name),['cliente-dois.txt']);
  await send('Compare cliente-um.txt com o novo texto.',[textFile('terceiro.txt','Ainda outro cliente.')]);
  assert.deepEqual(new Set(packets.chat.at(-1).attachments.map(f=>f.name)),new Set(['cliente-um.txt','terceiro.txt']));
});

test('Uma versão revisada com arquivo homônimo só reutiliza o arquivo mais recente em pedidos posteriores',async t=>{
  const {packets,send,edit}=await workspace(t);
  const v1=(await send('Crie um banner da loja.',[textFile('guia.txt','Documento superado.')])).drafts.at(-1);
  await edit(v1.id);
  const v2=(await send('Reescreva o texto com o arquivo corrigido.',[textFile('guia.txt','Documento atualizado.')])).drafts.at(-1);
  assert.deepEqual(packets.compose.at(-1).attachments.map(f=>f.text),['Documento atualizado.']);
  await edit(v2.id);
  const v3=(await send('Reescreva a legenda novamente.')).drafts.at(-1);
  assert.equal(v3.previous,v2.id);
  assert.deepEqual(packets.compose.at(-1).attachments.map(f=>f.text),['Documento atualizado.']);
});

async function changeStoredText(page,id,text) {
  await page.evaluate(async ({id,text,accountId})=>{
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('orbita-arquivos-v1:'+accountId,1);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    try {
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('files','readwrite'),store=tx.objectStore('files');
        tx.oncomplete=resolve;
        tx.onerror=()=>reject(tx.error);
        if(text==null) store.delete(id);
        else {
          const item=store.get(id);
          item.onsuccess=()=>store.put({...item.result,text,size:new Blob([text]).size});
        }
      });
    } finally { db.close(); }
  },{id,text,accountId:account.id});
}

test('Retry com anexo legado acima do limite recupera briefing e preserva a ação sem novo POST',async t=>{
  const {page,packets,send,state}=await workspace(t);
  const {drafts}=await send('Crie um banner institucional.',[textFile('longo.txt','Texto válido.')]);
  const file=drafts[0].files[0];
  const request='Prepare uma revisão do meu banner com a referência.';
  // Popula um histórico antigo de falha com o anexo e o estado exato lidos pela interface de retry.
  await page.evaluate(({key,request,file,previous})=>{
    const s=JSON.parse(localStorage.getItem(key));
    const run={id:'retry-historico',at:Date.now(),previous,request,files:[file],title:'Preparar revisão',tasks:[],drafts:[],error:'Falha anterior.'};
    s.messages.push({who:'user',body:request,files:[file],runId:run.id},{who:'assistant',body:run.error,retry:run.id});
    s.runs.push(run);
    localStorage.setItem(key,JSON.stringify(s));
  },{key,request,file,previous:drafts[0].id});
  await changeStoredText(page,file.id,'X'.repeat(20001));
  await page.reload();
  await navigate(page,'chat');
  const before=await state();
  await page.locator('[data-retry="retry-historico"]').click();
  await page.locator('#attachment-status').filter({hasText:/20\.000 caracteres/}).waitFor();
  assert.deepEqual(await state(),before);
  assert.equal(await page.locator('#chat-input').inputValue(),request);
  assert.equal(packets.chat.length,1);
});

test('Uma revisão resolvida pelo Chat com arquivo removido continua bloqueada no retry',async t=>{
  const {page,packets,send,state}=await workspace(t);
  const first=await send('Crie um banner institucional.',[textFile('removido.txt','Lugar do material.')]);
  await changeStoredText(page,first.drafts[0].files[0].id,null);
  await page.reload();
  await navigate(page,'chat');
  await page.locator('#chat-input').fill('Reescreva o texto do último banner.');
  await page.locator('#send').click();
  const retry=page.locator('#messages [data-retry]');
  await retry.waitFor();
  assert.match((await state()).runs.at(-1).error,/removido.txt/);
  await retry.click();
  await page.waitForFunction(()=>document.querySelector('#attachment-status').textContent.includes('removido.txt') || document.querySelectorAll('#messages [data-draft]').length>1);
  assert.equal(packets.compose.length,1,'Retry sem a referência obrigatória não deve enviar para Copy.');
  assert.equal((await state()).drafts.length,1);
});

test('Ao criar com o briefing anterior e uma nova seleção, Chat e Copy recebem as mesmas fontes',async t=>{
  const {packets,send}=await workspace(t);
  await send('Leia e aguarde o pedido.',[textFile('guia-anterior.txt','Referência de composição anterior.')]);
  const result=await send('Crie um banner comparando o briefing anterior com o novo arquivo em anexo.',[textFile('atual.txt','Direção deste banner.')]);
  const expected=['atual.txt','guia-anterior.txt'];
  assert.deepEqual(packets.chat.at(-1).attachments.map(f=>f.name).sort(),expected);
  assert.deepEqual(packets.compose.at(-1).attachments.map(f=>f.name).sort(),expected);
  assert.deepEqual(result.drafts[0].files.map(f=>f.name).sort(),expected);
});
