'use strict';
// Reopen the exact saved delivery. No agent calls, live checkout or submissions.
const path=require('node:path'),os=require('node:os'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out=path.resolve(__dirname,'../../outputs'),dir=path.join(out,'Orbita-VSL-Relacionamento');
const origin='http://127.0.0.1:43817/';
const {chat,id}=require('../qa-funil-vsl-casais.json');
const {quiz:old}=require('../qa-funil-relacionamento-dados.json');
const {quiz:q,funnel:f}=require('../qa-funil-vsl-casais-dados.json');
const link=origin+'#conversa='+chat+'&pedido='+id+'&etapa=';
const fill=(s,name)=>s.replace(/\{\{?nome\}?\}/gi,()=>name||'você');
const screenshot=(el,name)=>el.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});
const {vsl,...base}=q;
assert.deepEqual(base,old);assert.equal(vsl.checkout,null);
assert.equal(new Set(vsl.paths.flat()).size,9);
assert.equal(f.steps.length,5);
assert.equal(f.economics.price,37);
assert.deepEqual(f.steps.map(x=>x.yes),[2,3,4,5,null]);
assert.ok(f.steps.every(s=>s.no===null));
assert.match(f.steps[2].name,/VSL/i);
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:1020},reducedMotion:'reduce',acceptDownloads:true});
  const errors=[];
  ctx.on('request',r=>{if(r.url()===origin+'api/desk/send'||(/^https?:/.test(r.url())&&!r.url().startsWith(origin)))errors.push('Acesso externo ou novo envio')});
  ctx.on('page',page=>{page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(7000)});
  const login=await ctx.newPage();
  await login.goto(origin+'#local='+require(path.join(out,'Orbita-Mac/device.cjs')).ticket());
  await login.locator('#mesa-codex .m-link .ready').waitFor({state:'attached',timeout:30000});
  await require('./check-navigation.cjs').navigate(login,'sales');
  const p=await ctx.newPage();
  await p.goto(link+'vsl');
  const row=p.locator('#r-'+id), view=row.locator('.orb-vsl'), stage=()=>view.getAttribute('data-stage');
  const get=s=>view.locator('.v-'+s),click=s=>get(s).click();
  const fits=async()=>{
    assert.ok(await view.evaluate(e=>[e,...e.querySelectorAll('button,.v-body,.v-caption,.v-title,.v-controls')].every(el=>el.scrollWidth<=el.clientWidth+1)),'corte horizontal');
  };
  const atLink=async el=>{
    await el.waitFor({timeout:20000});
    await p.waitForFunction(selector=>{
      const e=document.querySelector(selector);if(!e)return false;
      const r=e.getBoundingClientRect(),thread=e.closest('.m-thread')?.getBoundingClientRect();
      return r.top>=-1&&r.top<innerHeight*.72&&(!thread||r.top+1>=thread.top&&r.top<thread.bottom);
    },await el.evaluate(e=>'#'+e.closest('article').id+' .'+e.classList[0]));
  };
  await atLink(view);
  assert.equal(await stage(),'cover');
  assert.equal(await p.locator('#m-log article,.m-log article').count(),2);
  assert.equal(await row.locator('.m-answer').count(),2);
  assert.equal(await get('title').textContent(),old.title);
  assert.equal(await row.locator('summary').first().getAttribute('aria-label'),'Ver atividade do Mestre · VSL, Funil');
  const visibleHeader=async()=>{
    const top=await row.locator(':scope > details > summary').boundingBox();
    const scene=await get('kicker').boundingBox();
    assert.ok(scene.y>=top.y+top.height-1,'Cabeçalho encobre a cena');
  };
  await visibleHeader();await screenshot(p,'Painel');
  for(const [title,selector] of [['VSL','.orb-vsl'],['Funil','.orb-funil']]){
   const block=row.locator('.m-answer').filter({has:p.locator(selector)});
   const [download]=await Promise.all([p.waitForEvent('download'),block.locator('[data-act=quiz-save]').click()]);
   await download.saveAs(path.join(dir,title+'.html'));
  }
  for(const [i,profile] of q.profiles.entries()){
   const name=['Bia','','Rafa'][i];
   await p.setViewportSize([{width:1440,height:1020},{width:375,height:812},{width:1280,height:870}][i]);
   assert.equal(await get('name').inputValue(),'');
   await get('name').fill(name);
   await click('start');
   for(const [j,item] of old.questions.entries()){
    assert.equal(await get('title').textContent(),item.text);
    assert.ok(await get('next').isDisabled());
    const a=item.keys.indexOf(i+1);
    assert.deepEqual(await get('option').allTextContents(),item.options);
    await get('option').nth(a).click();
    if(j===2){await click('back');await click('next');assert.equal(await get('option').nth(a).getAttribute('aria-pressed'),'true')}
    await fits();await click('next');
   }
   assert.equal(await stage(),'player');
   assert.equal(await get('profile').textContent(),profile.name);
   await click('play');assert.equal(await get('play').innerText(),'Pausar');await click('play');
   const expected=[q.vsl.opening,...q.vsl.paths[i]];
   for(const [j,line] of expected.entries()){
    assert.equal(await get('caption').textContent(),fill(line,name));await fits();
    if(j===1){await visibleHeader();await screenshot(view,'Perfil-'+(i+1));await click('back');await click('forward');assert.equal(await get('caption').textContent(),fill(line,name))}
    await click('forward');
   }
   assert.equal(await stage(),'result');assert.equal(await get('title').textContent(),profile.name);
   assert.equal(await get('cta').innerText(),q.vsl.cta);
   assert.equal(await view.locator('a').count(),0);
   await click('replay');for(const line of expected)await click('forward');
   await click('cta');assert.equal(await stage(),'offer');
   await fits();
   assert.match(await get('price').innerText(),/R\$\s*37,00/);
   assert.equal((await view.innerText()).match(/R\$/g)?.length,1);
   if(i===0)await screenshot(view,'Oferta');
   await click('return');assert.equal(await get('title').textContent(),profile.name);
   await click('cta');await click('refuse');assert.equal(await stage(),'refused');
   await fits();assert.equal(await get('confirmation').count(),0);
   await click('revisit');await click('accept');assert.equal(await stage(),'accepted');
   await fits();assert.equal(await get('confirmation').textContent(),fill(f.steps[4].copy,name).replace(/\n+Encerrar simulação$/u,''));
   assert.equal((await view.innerText()).match(/Nenhuma compra ou cobrança foi realizada\./g)?.length,1);
   if(i===0)await screenshot(view,'Confirmacao');
   await click('restart');assert.equal(await stage(),'cover');
   console.log('Painel',profile.name,expected.length-1,'cenas próprias, resultado, oferta, recusa e confirmação OK');
  }
  await p.goto(link+'funil');await p.reload();
  const map=row.locator('.orb-funil');
  await atLink(map);
  for(const [i,step] of f.steps.entries()){
    await map.locator('.fn-node').nth(i).click();
    assert.equal(await map.locator('.fn-name').textContent(),step.name);
  }
  assert.deepEqual(errors,[]);
  console.log('Reabertura do mapa e cinco etapas OK');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.replace(/#local=\S+/g,'#local=…').slice(0,600));process.exitCode=1});
