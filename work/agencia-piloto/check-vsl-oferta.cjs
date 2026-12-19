'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(local)?local:'playwright');
const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const q={title:'Conversas',intro:'Como você inicia uma conversa?',profiles:[
  {name:'Silêncio',description:'Peça alguns minutos.'},
  {name:'Cobrança',description:'Faça um pedido concreto.'},
  {name:'Mensagem',description:'Marque um horário.'}
],questions:[{text:'Qual sua preferência?',options:['Pausa','Texto','Fala'],keys:[1,3,2]}],
  vsl:{opening:'Veja uma alternativa.',paths:[['Um minuto','Peça um tempo'],['Um pedido','Comece devagar'],['Um texto','Uma conversa']],cta:'Conheça o baralho',checkout:null}};
const offer={name:'Oferta',copy:'Leve o baralho por R$ 37,00.\n\nQuero o baralho\n\nAgora não',price:37,
  confirmation:'Escolha a frase que se parece com você, {nome}.',strategy:'somente para equipe'};
async function app(t){
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  const ctx=await browser.newContext({offline:true,viewport:{width:320,height:740},colorScheme:'dark'});
  ctx.setDefaultTimeout(4000);
  const errors=[];
  ctx.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  ctx.on('weberror',e=>errors.push(e.error().message));
  const page=await ctx.newPage();
  const css=fs.readFileSync(path.join(__dirname,'vsl.css'),'utf8');
  await page.setContent('<body id="mesa-codex"><style id="orbita-vsl-styles">'+css+'</style><main class="orb-vsl"></main></body>');
  await page.addScriptTag({path:path.join(__dirname,'vsl.js')});
  const mount=data=>page.evaluate(data=>{window.connect=OrbitaVSL.play(document.querySelector('main'),data)},data);
  const exportHtml=data=>page.evaluate(async data=>{
    let file;
    OrbitaVSL.save(data,(_,url)=>{file=url});
    const html=await (await fetch(file)).text();
    URL.revokeObjectURL(file);return html;
  },data);
  return {page,ctx,mount,exportHtml,errors};
}
const click=(p,cls)=>p.locator('.v-'+cls).click();
const fit=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
  [...document.querySelectorAll('.v-frame,.v-body,button')].every(b=>b.scrollWidth<=b.clientWidth+1)));
async function answer(p,i){
  await p.locator('.v-name').fill('TesteLocal');
  await click(p,'start');
  await p.locator('.v-option').nth(q.questions[0].keys.indexOf(i+1)).click();
  await click(p,'next');
  assert.equal(await p.locator('.v-profile').innerText(),q.profiles[i].name);
}
async function watch(p,i){
  for(const line of [q.vsl.opening,...q.vsl.paths[i]]){
    assert.equal(await p.locator('.v-caption').textContent(),line);
    await click(p,'forward');
  }
  assert.equal(await p.locator('.v-title').textContent(),q.profiles[i].name);
}
test('VSL · o funil pode chegar durante a reprodução ou depois do resultado',async t=>{
  const {page:p,mount,errors}=await app(t);
  const connect=()=>p.evaluate(offer=>window.connect({offer}),offer);
  await mount(q);
  await answer(p,1);
  await click(p,'play');
  await connect();
  assert.equal(await p.locator('.v-play').textContent(),'Pausar');
  await click(p,'play');
  await watch(p,1);
  await click(p,'cta');await click(p,'return');await click(p,'replay');
  await watch(p,1);
  await mount(q);
  await answer(p,2);await watch(p,2);
  assert.equal(await p.locator('.v-cta').count(),0);
  await p.locator('.v-replay').focus();
  await connect();await connect();
  assert.ok(await p.locator('.v-replay').evaluate(b=>b===document.activeElement));
  assert.equal(await p.locator('.v-cta').count(),1);
  await click(p,'cta');
  await click(p,'accept');
  assert.match(await p.locator('.v-confirmation').innerText(),/TesteLocal/);
  assert.deepEqual(errors,[]);
});
test('VSL · HTML offline percorre todas as ofertas, aceita, recusa e apaga o nome',async t=>{
  const {page,ctx,mount,exportHtml,errors}=await app(t);
  const data={...q,offer};await mount(data);
  await answer(page,0);
  const html=await exportHtml(data);
  assert.doesNotMatch(html,/somente para equipe|TesteLocal/);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-vsl-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'VSL.html');fs.writeFileSync(file,html);
  const p=await ctx.newPage();
  await p.goto(pathToFileURL(file).href);
  for(const i of [0,1,2]){
    await answer(p,i);await watch(p,i);
    assert.equal(await p.locator('.v-cta').textContent(),q.vsl.cta);
    await click(p,'cta');await fit(p);
    assert.equal((await p.locator('body').innerText()).match(/R\$\s*37,00/g)?.length,1);
    assert.equal(await p.locator('.v-offer-copy').textContent(),'Leve o baralho por R$ 37,00.');
    assert.equal(await p.locator('.v-accept').textContent(),'Quero o baralho');
    assert.equal(await p.locator('.v-refuse').textContent(),'Agora não');
    assert.equal(await p.locator('a,form').count(),0);
    await click(p,'accept');await fit(p);
    assert.match(await p.locator('[data-stage=accepted] .v-finish').innerText(),/Nenhuma compra/);
    assert.match(await p.locator('.v-confirmation').innerText(),/TesteLocal/);
    await click(p,'revisit');await click(p,'refuse');await fit(p);
    assert.match(await p.locator('[data-stage=refused] .v-finish').innerText(),/Nenhuma compra/);
    assert.equal(await p.locator('.v-confirmation').count(),0);
    await click(p,'restart');
    assert.equal(await p.locator('.v-name').inputValue(),'');
  }
  assert.deepEqual(errors,[]);
});
test('VSL · checkout explícito tem prioridade e a exportação exclui dados inválidos',async t=>{
  const {page:p,mount,exportHtml,errors}=await app(t);
  const checkout='https://exemplo.invalid/oferta';
  const real={...q,offer,vsl:{...q.vsl,checkout}};
  await mount(real);
  await p.evaluate(offer=>window.connect({offer}),offer);
  await answer(p,0);await watch(p,0);
  assert.equal(await p.locator('a.v-cta').getAttribute('href'),checkout);
  assert.doesNotMatch(await exportHtml(real),/Leve o baralho/);
  const unsafe={...q,offer:{...offer,copy:'<img src="https://exemplo.invalid/x">'}};
  await mount(unsafe);await answer(p,0);await watch(p,0);
  assert.equal(await p.locator('.v-cta').count(),0);
  assert.doesNotMatch(await exportHtml(unsafe),/exemplo\.invalid/);
  await mount({...q,offer:{...offer,copy:'Escolha a sua frase.',price:null}});
  await answer(p,0);await watch(p,0);await click(p,'cta');
  assert.equal(await p.locator('.v-price').count(),0);
  assert.deepEqual(errors,[]);
});
