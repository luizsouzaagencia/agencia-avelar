'use strict';
const {navigate,signOut}=require('../agencia-piloto/check-navigation.cjs');

// Supplemental scenarios for check-banner-sem-catalogo.cjs (ORBITA_QA_DIRECT=1).
const assert=require('node:assert/strict');
const question='Oráculo, pesquise na web em três páginas públicas diferentes da documentação oficial W3C WAI sobre imagens informativas, decorativas e funcionais. Explique em português como escrever o texto alternativo em cada caso para uma loja. Associe cada explicação a uma citação e apresente três URLs oficiais distintas.';
const fixtures=[
  ['Imagens informativas','https://www.w3.org/WAI/tutorials/images/informative/'],
  ['Imagens decorativas','https://www.w3.org/WAI/tutorials/images/decorative/'],
  ['Imagens funcionais','https://www.w3.org/WAI/tutorials/images/functional/']
].map(([title,url])=>({title,url}));

function actualModel(model) {
  assert.match(model||'',/^(?:gpt-6\.2-astra|gpt-5\.2)(?:-\d{4}-\d{2}-\d{2})?$/,'Modelo efetivo deve ser o ID da OpenAI, com ou sem a data do snapshot');
  return model;
}

async function status(page) {
  const result=await page.evaluate(async()=>{
    const response=await fetch('/api/status',{cache:'no-store'});
    return {code:response.status,body:await response.json()};
  });
  assert.equal(result.code,200);
  assert.equal(result.body.provider,'openai','A implantação precisa anunciar o backend OpenAI direto antes da inferência');
  assert.equal(result.body.ready,true);
  assert.equal(result.body.authenticated,true);
  console.log('OK API conectada ao provedor '+result.body.provider+', modelo configurado '+actualModel(result.body.model)+'.');
}

function publicW3C(url) {
  const ref=new URL(url);
  assert.ok(ref.protocol==='https:' && !ref.username && !ref.password && !ref.port && ['w3.org','www.w3.org'].includes(ref.hostname) && ref.pathname!=='/','Esperava uma página pública primária da W3C.');
  ref.hash='';
  return ref;
}

async function reachableHTML(url) {
  let current=publicW3C(url);
  for(let turn=0;turn<4;turn++) {
    const response=await fetch(current,{redirect:'manual',headers:{Accept:'text/html,application/xhtml+xml'},signal:AbortSignal.timeout(12000)});
    await response.body?.cancel();
    if (response.ok) {
      assert.match(response.headers.get('content-type')||'',/text\/html|application\/xhtml\+xml/i);
      return current.href;
    }
    const loc=response.headers.get('location');
    assert.ok(response.status>=300 && response.status<400 && loc,'Fonte oficial inacessível (HTTP '+response.status+', '+current.href+')');
    current=publicW3C(new URL(loc,current).href);
  }
  throw Error('Redirecionamentos demais em página da W3C.');
}

async function research(page,online) {
  await navigate(page,'chat');
  const receiptCount=await page.evaluate(()=>window.bannerReceipts.length);
  const assistantCount=await page.locator('#messages .message.assistant').count();
  await page.locator('#chat-input').fill(question);
  await page.locator('#send').click();
  await page.waitForFunction(n=>{
    const me=window.OrbitaAccount.current();
    const state=JSON.parse(localStorage.getItem('orbita-estudio-v1:'+me.id));
    return (state?.messages||[]).filter(m=>m.who==='assistant').length>n;
  },assistantCount,{timeout:online?260000:9000,polling:100});
  const receipts=await page.evaluate(n=>window.bannerReceipts.slice(n),receiptCount);
  const call=receipts.find(r=>r.name==='/api/research');
  const last=page.locator('#messages .message.assistant').last();
  assert.ok(call,'O pedido explícito não chegou ao Oráculo: '+(await last.innerText()).slice(0,250));
  assert.equal(call.status,200,call.out?.error);
  const model=actualModel(call.out.model);
  assert.match(await last.locator('.message-author').innerText(),/Oráculo/i);
  const text=await last.locator('.bubble>p').innerText();
  for(const term of [/informativ/i,/decorativ/i,/funcion/i]) assert.match(text,term);
  const rendered=await last.locator('.research-sources a').evaluateAll(nodes=>nodes.map(n=>n.href));
  assert.ok(rendered.length>=1 && rendered.length<=5,'O Oráculo precisa exibir de uma a cinco fontes verificáveis');
  assert.deepEqual(rendered,call.out.sources.map(s=>s.url));
  const ids=new Set([...text.matchAll(/\[(\d+)\]/g)].map(m=>Number(m[1])));
  assert.ok(ids.size===rendered.length && [...ids].every(n=>n>=1 && n<=rendered.length),'Cada fonte precisa ter uma citação numerada correspondente no texto');
  const sourcePages=[...new Set(rendered.map(url=>publicW3C(url).href))];
  assert.equal(sourcePages.length,rendered.length,'Os links precisam corresponder a páginas distintas');
  if(online) {
    const results=await Promise.allSettled(sourcePages.map(reachableHTML));
    const pages=results.filter(r=>r.status==='fulfilled').map(r=>r.value);
    assert.ok(new Set(pages).size===sourcePages.length, 'Uma fonte publicada não foi confirmada: '+results.filter(r=>r.status==='rejected').map(r=>r.reason.message).join(' / '));
    console.log('Fontes públicas confirmadas: '+pages.join(', '));
  }
  console.log('OK Oráculo '+model+': '+rendered.length+' fonte(s) vinculada(s) às citações exibidas.');
}

async function mobileSession(page,identity,password,draftId) {
  await page.setViewportSize({width:390,height:844});
  const layout=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
  assert.ok(await layout(),'Login excedeu a largura de 390 px');
  await page.locator('#account-email').fill(identity.email);
  await page.locator('#account-password').fill(password);
  await page.locator('#account-submit').click();
  await page.locator('#orbita-shell').waitFor();
  const account=await page.evaluate(()=>window.OrbitaAccount.current());
  assert.equal(account.email,identity.email);
  for(const view of ['sales','catalog','brand','instagram','chat','agents']) {
    await navigate(page,view);
    await page.locator('#view-'+view).waitFor();
    assert.ok(await layout(),'A seção '+view+' excedeu a largura de 390 px');
  }
  await navigate(page,'catalog');
  await page.locator('#store-sections [data-draft="'+draftId+'"]').click();
  assert.ok(await page.locator('#download-draft').isVisible());
  await page.locator('#close-preview').click();
  await signOut(page);
  await page.locator('#account-form').waitFor();
  assert.equal(await page.evaluate(async()=> (await (await fetch('/api/account',{cache:'no-store'})).json()).account),null);
  console.log('OK segundo login, seis seções a 390 px, revisão aprovada preservada, logout e sessão encerrada.');
}
module.exports={actualModel,status,research,mobileSession,question,fixtures};
