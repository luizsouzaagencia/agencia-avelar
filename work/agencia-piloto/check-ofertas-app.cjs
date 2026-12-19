'use strict';
// Mac package only. Isolated accounts and a fixture bridge. All media URLs
// are intercepted by Playwright, and no browser request leaves loopback.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {once}=require('node:events'),{spawn}=require('node:child_process');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {navigate}=require('./check-navigation.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-ofertas-'));
const out=path.resolve(__dirname,'../../../01 Aplicativo'),shots=process.env.ORBITA_QA_SHOTS?path.resolve(process.env.ORBITA_QA_SHOTS):path.resolve(__dirname,'../verify-ofertas');
fs.mkdirSync(shots,{recursive:true});
process.env.ORBITA_DATA_DIR=tmp;
const device=require('./device.cjs'),port=String(50000+Math.floor(Math.random()*900));
const env={...process.env,ORBITA_PORT:port},origin='http://127.0.0.1:'+port;
for(const k of Object.keys(env))if(/^(?:ORBITA_(?:IG|FB|META)_|FIREBASE_|SHOPIFY_|OPENAI_)/.test(k))delete env[k];
env.ORBITA_META_BROWSER='0';
const media='https://media.example.com/',library='https://www.facebook.com/ads/library/?id=';
function ad(id,page,title,days,variants,active,photo=''){
  return {ad_id:id,page_name:page,title,days_running:days,variants,is_active:active,
    link_url:'https://loja.example.com/colecao/'+id,image_url:photo?media+photo:'',video_url:''};
}
const rows=[
  ad('910100001','Nascente','Linho de verão',19,6,true,'linho.png'),
  ad('910100002','Casa Folha','Camisa de linho cru',7,3,true,'expirada.png'),
  ad('910100003','Linha Maré','Calça de linho, corte amplo',6,5,true),
  ad('910100004','Estúdio Sal','Vestido de alças',14,2,true),
  ad('910100005','Oficina Areia','Conjunto de praia',21,8,false),
  ad('910100006','Jardim do Sol','Saia longa',20,9,null)
];
rows[0].format='IMAGE';rows[1].format='IMAGE';rows[2].format='CAROUSEL';
rows[3].format='VIDEO';rows[3].video_url=media+'campanha.mp4';
const extra=ad('910100007','Casa do Porto','Camisa de botão',12,4,true);
const verified=ad('910100008','Horizonte','Camisa de linho azul',12,6,true);
const orphan=ad('910100009','Anúncio sem fonte','Casaco de linho',99,15,true);
const nicheKeys=['casa','vestuario','nutraceuticos','beleza','alimentacao','fitness','outros','indefinido'];
const nichePrefix='930100';
const catalog=[
  ['Ateliê Sul','Sofá de dois lugares','',18,7,true],
  ['Nascente','Camisa de linho','',4,3,true],
  ['Vital','Linha D','Nutracêuticos',10,3,true],
  ['Aurora','Sérum facial','beleza',12,2,true],
  ['Bom Dia','Café em grãos','Alimentação',27,8,false],
  ['Ritmo','Kit de halteres','fitness',9,5,true],
  ['Norte','Agenda semanal','Outros',11,3,true],
  ['Horizonte','Linha 2026','',11,3,null]
].map(([page,title,nicho,days,variants,active],i)=>({
  ...ad(nichePrefix+'00'+i,page,title,days,variants,active,i===1?'linho.png':''),
  format:i===2?'VIDEO':i===5?'CAROUSEL':'IMAGE',nicho
}));
const catalogJson=catalog.map(({nicho,...item},i)=>{
  // Four supported field names, two inferred titles and an ambiguous final item.
  if([0,1,7].includes(i))return item;
  return {...item,[['nicho','niche','categoria','category'][i%4]]:nicho};
});
const proposal=[verified,orphan].map(r=>({...r,library_url:library+r.ad_id}));
const answer=['Encontrei um anúncio da Horizonte na Biblioteca de Anúncios. Os sinais de atividade não comprovam vendas.',
  '[Ver anúncio]('+library+verified.ad_id+')','', '```orbita-ads',JSON.stringify({ads:proposal}),'```'].join('\n');
const sources=[library+verified.ad_id,verified.link_url];
const log=path.join(tmp,'calls'),stub=path.join(tmp,'stub.cjs');
fs.writeFileSync(stub,`
const fs=require('node:fs'),mod=require(require('node:path').resolve('codex-bridge.cjs')),model='gpt-6.3-astra';
global.fetch=async()=>{fs.writeFileSync(__dirname+'/network-attempt','1');throw Error('Teste isolado, sem acesso externo.')};
mod.createBridge=()=>({
  status:async()=>({ready:true,models:[{id:model,efforts:['ultra']}]}),
  async run({search,generateImage,onEvent,effort,prompt}){
    if(!search&&!generateImage&&prompt.includes('Use exclusivamente os anúncios confirmados em previousResults')&&prompt.includes('910100008')){
      const review=prompt.includes('Confira as fontes e os sinais de escala das ofertas confirmadas pelo Minerador.')&&!prompt.includes('Compare as ofertas confirmadas. Use o parecer');
      fs.appendFileSync(${JSON.stringify(log)},review?'r':'p');
      return {model,effort,text:'Horizonte · ID 910100008. A atividade não comprova vendas.'};
    }
    fs.appendFileSync(${JSON.stringify(log)},'x');
    if(!search||generateImage)throw Error('Era esperada somente uma busca do Minerador.');
    onEvent({type:'search',query:'anúncios de linho no Brasil'});
    onEvent({type:'search-end',sources:${JSON.stringify(sources)}});
    return {model,effort,text:${JSON.stringify(answer)}};
  },close(){}
});`);
const server=spawn(process.execPath,['-r',stub,'local-server.cjs'],{cwd:path.join(out,'Orbita-Mac'),env,stdio:['ignore','pipe','inherit']});
let browser,page;
const errors=[],blocked=[],images=[];
const calls=()=>fs.existsSync(log)?fs.readFileSync(log,'utf8').split('x').length-1:0;
const view=()=>page.locator('#view-minerador');
const card=r=>view().locator('[data-oferta="'+r.ad_id+'"]');
const filter=key=>view().locator('[data-filtro="'+key+'"]').click();
const search=()=>view().locator('input[type=search]');
const csv=(records=rows)=>{
  const fields=Object.keys(records[0]);
  const quoted=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
  return '\ufeff'+[fields.join(','),...records.map(r=>fields.map(k=>quoted(r[k])).join(','))].join('\r\n');
};
async function submit(format,records){
  const json=format==='json',input=view().locator('input[type=file]');
  const content=json?JSON.stringify({ads:records||[...rows,extra]}):csv(records);
  await input.setInputFiles({name:'linho.'+format,mimeType:json?'application/json':'text/csv',buffer:Buffer.from(content)});
  await view().locator('[data-importar]:enabled').waitFor();
  assert.match(await view().locator('.of-note').textContent(),/Importação concluída/);
}
async function expectRows(expected,label){
  const ids=expected.map(r=>r.ad_id).sort();
  try{
    await page.waitForFunction(ids=>{
      const cards=[...document.querySelectorAll('#view-minerador [data-oferta]')].filter(el=>el.getClientRects().length);
      return JSON.stringify(cards.map(el=>el.dataset.oferta).sort())===JSON.stringify(ids);
    },ids,{timeout:5500});
  }catch(e){
    const actual=await view().locator('[data-oferta]:visible').evaluateAll(nodes=>nodes.map(el=>el.dataset.oferta).sort());
    assert.deepEqual(actual,ids,label+' · '+(await view().innerText()).slice(0,400));
    throw e;
  }
  console.log(label,'·',ids.length,'oferta(s)');
}
async function shot(name){
  await page.mouse.move(1,1);
  await page.evaluate(()=>{window.scrollTo({top:0,behavior:'instant'})});
  await page.waitForTimeout(240);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Rolagem horizontal em '+name);
  await page.screenshot({path:path.join(shots,'minerador-'+name+'.png')});
}
async function theme(expected){
  const toggle=page.locator('#app-header [data-theme-toggle]');
  if(!await toggle.isVisible())await page.locator('#mobile-nav-toggle').click();
  await toggle.click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),expected);
  if(await page.locator('#mobile-nav-toggle').getAttribute('aria-expanded')==='true')await page.locator('#mobile-nav-toggle').click();
}
async function open(mobile){
  page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1480,height:990},isMobile:mobile,hasTouch:mobile});
  page.setDefaultTimeout(6800);
  page.on('pageerror',e=>errors.push(e.message));
  await page.context().route('**/*',route=>{
    const r=route.request(),url=new URL(r.url());
    if(url.origin===origin)return route.continue();
    if(url.origin==='https://media.example.com'){
      images.push(url.pathname);
      if(url.pathname==='/expirada.png')return route.fulfill({status:410,body:''});
      if(url.pathname==='/campanha.mp4')return route.fulfill({status:204,body:''});
      if(url.pathname==='/linho.png')return route.fulfill({path:path.resolve(__dirname,'../../../04 Entregas/Quizzes e funis/Orbita-Nascente.png'),contentType:'image/png'});
    }
    blocked.push(url.origin);return route.abort();
  });
  await page.goto(origin+'/#local='+device.ticket());
  await panel();
}
async function panel(){
  await page.locator('.m-link .ready').waitFor({state:'attached'});
  await navigate(page,'minerador');
  await view().locator('input[type=file]').waitFor({state:'attached'});
}
async function links(r){
  const product=card(r).locator('[data-produto]'),meta=card(r).locator('[data-biblioteca]');
  assert.equal(await product.getAttribute('href'),r.link_url);
  const url=new URL(await meta.getAttribute('href'));
  assert.equal(url.origin,'https://www.facebook.com');
  assert.match(url.pathname,/^\/ads\/library\/?$/);
  assert.equal(url.searchParams.get('id'),r.ad_id);
}
async function mediaChecks(){
  const photo=card(rows[0]).locator('img').first();
  await photo.scrollIntoViewIfNeeded();
  await photo.evaluate(img=>img.decode());
  assert(await photo.evaluate(img=>img.naturalWidth>0&&img.clientWidth>0));
  await card(rows[0]).locator('[data-ampliar]').click();
  await view().locator('.of-preview[open] img').evaluate(img=>img.decode());
  await shot('ampliado');
  await view().locator('[data-close]').click();
  await view().locator('.of-preview').waitFor({state:'hidden'});
  await card(rows[1]).scrollIntoViewIfNeeded();
  await card(rows[1]).getByText('Prévia indisponível').waitFor();
  assert(images.includes('/linho.png')&&images.includes('/expirada.png'),'A página deve tentar carregar as duas imagens.');
  assert.equal(await card(rows[1]).locator('img:visible').evaluateAll(images=>images.filter(img=>img.complete&&!img.naturalWidth).length),0,
    'A imagem expirada deixou um ícone de imagem quebrada.');
}
async function dashboard(){
  await open(false);
  await submit('csv');
  await expectRows(rows.slice(0,2),'CSV · limite de 7 dias e 3 variantes, apenas ativos');
  await links(rows[0]);await links(rows[1]);
  await mediaChecks();await shot('claro');
  await theme('dark');await shot('escuro');await theme('light');
  await view().locator('[data-nova]').click();
  await view().locator('.of-modal[open]').waitFor();
  await view().locator('.of-modal [data-dismiss]').click();
  await filter('recentes');await expectRows([rows[2]],'Recentes');
  await filter('encerrados');await expectRows([rows[4]],'Encerrados');
  await filter('lojas');await expectRows([rows[0]],'Uma oferta por domínio');
  await filter('todos');await expectRows(rows,'Todos · inclui inativos e situação desconhecida');
  const format=view().locator('select[aria-label="Filtrar por formato"]');
  await format.selectOption('VIDEO');await expectRows([rows[3]],'Formato de vídeo');
  const video=card(rows[3]).locator('video');
  assert.equal(await video.getAttribute('src'),rows[3].video_url);
  assert(await video.evaluate(v=>v.paused&&v.controls&&v.preload==='none'));
  await format.selectOption('');await expectRows(rows,'Remover filtro de formato');
  await view().locator('[data-mode=list]').click();
  await view().locator('.of-grid.of-list').waitFor();await shot('lista');
  await view().locator('[data-mode=grid]').click();
  await view().locator('.of-grid:not(.of-list)').waitFor();
  await search().fill('Nascente');await expectRows([rows[0]],'Busca local por anunciante');
  await search().fill('');await expectRows(rows,'Limpar busca local');
  await card(rows[0]).locator('[data-salvar]').click();
  await card(rows[0]).locator('[data-salvar][aria-pressed=true]').waitFor();
  await filter('salvos');await expectRows([rows[0]],'Salvar anúncio');
  await page.reload();await panel();await filter('salvos');
  await expectRows([rows[0]],'Favorito persistiu');
  await filter('todos');await expectRows(rows,'Anúncios persistiram');
  await submit('json');await filter('todos');
  await expectRows([...rows,extra],'JSON · novo anúncio sem duplicar IDs');
  await filter('salvos');await expectRows([rows[0]],'Favorito preservado após reimportar');
  assert.equal(calls(),0,'A importação local não deve usar o modelo.');
}
async function remodel(){
  const editor=page.locator('.m-box textarea'),agent=page.locator('#m-choice-0');
  const draft='Esboço de legenda para a próxima coleção.';
  await navigate(page,'chat');
  await editor.fill(draft);await agent.selectOption('Copy');
  await page.locator('.m-box input[type=file]').setInputFiles({
    name:'ideia.txt',mimeType:'text/plain',buffer:Buffer.from('Outra campanha')
  });
  await page.locator('.m-box [data-act=send]:enabled').waitFor();
  await navigate(page,'minerador');
  const r=rows[0];
  await card(r).getByRole('button',{name:'Remodelar oferta',exact:true}).click();
  await editor.waitFor();
  assert.equal(await agent.inputValue(),'Automático');
  assert.equal(await editor.inputValue(),'Remodele a oferta minerada (ID '+r.ad_id+') para a nossa marca.');
  assert.equal(await page.locator('.m-box .attachment-chip').count(),0);
  assert.ok((await page.locator('.m-feedback').innerText()).includes(r.title));
  assert.ok(!await page.locator('.m-box .of-library-choice').isVisible());
  assert.ok(await page.locator('.m-box [data-act=send]').isEnabled());
  await page.locator('.m-list button').filter({hasText:draft}).click();
  assert.equal(await editor.inputValue(),draft);
  assert.equal(await agent.inputValue(),'Copy');
  assert.equal(await page.locator('.m-box .attachment-chip span').first().textContent(),'ideia.txt');
  assert.equal(calls(),0,'Remodelar só prepara o pedido. O envio é manual.');
  await page.reload();await panel();
  console.log('Remodelar · ID da oferta no Automático, sem enviar, rascunho anterior preservado');
}
async function chat(){
  await navigate(page,'chat');
  assert.equal(await page.locator('#m-choice-0').inputValue(),'Automático');
  await page.locator('.m-box textarea').fill('Minerador, pesquise anúncios de linho na Biblioteca de Anúncios da Meta no Brasil');
  await page.locator('.m-box [data-act=send]').click();
  const result=page.locator('.m-log article').last();
  await result.waitFor();
  await result.locator('.m-live').waitFor({state:'hidden'});
  assert(!await result.locator('.m-failure').count(),(await result.innerText()).slice(-400));
  assert.match(await result.locator('.m-trace').textContent(),/Pesquisando na web/);
  assert.match(await result.locator('summary').first().innerText(),/Pesquisa de produto|Minerador/);
  const visible=await result.locator('.m-answer').last().innerText();
  assert.match(visible,/Horizonte/);
  assert.doesNotMatch(visible,/orbita-ads|ad_id|910100009/);
  assert.equal(calls(),1);assert.equal(fs.readFileSync(log,'utf8'),'xrp');
  await shot('chat');
  await result.locator('[data-act=show-offers]').click();
  await view().waitFor();
  await expectRows([...rows,extra,verified],'Chat · apenas o ID confirmado pela Biblioteca');
  assert.equal(await card(orphan).count(),0);
  await links(verified);
  await card(verified).locator('summary').click();
  await card(verified).locator('[data-conversa]').click();
  await page.locator('#view-chat .m-answer').last().waitFor();
  await page.reload();await panel();await filter('todos');
  await expectRows([...rows,extra,verified],'Resultado confirmado persistiu');
}
async function research(fresh){
  await navigate(page,'chat');
  const editor=page.locator('.m-box textarea'),chooser=page.locator('#m-choice-0');
  const history=page.locator('.m-list button[data-id]');
  await history.first().waitFor();
  const before=await history.evaluateAll(nodes=>nodes.map(n=>n.dataset.id));
  if(fresh)await page.locator('.m-new').click();
  const previous=fresh?null:await page.locator('.m-list button.m-current').getAttribute('data-id');
  const draft=(fresh?'Primeira ideia':'Próxima legenda')+' de campanha de linho, ainda sem enviar.';
  await chooser.selectOption('Copy');await editor.fill(draft);
  await page.locator('.m-box input[type=file]').setInputFiles({
    name:'ideias.txt',mimeType:'text/plain',buffer:Buffer.from('Anotações privadas da campanha.')
  });
  await page.locator('.m-box [data-act=send]:enabled').waitFor();
  await navigate(page,'minerador');
  await view().locator('[data-nova]').click();
  const dialog=view().locator('.of-modal[open]'),prompt=dialog.locator('textarea');
  await prompt.fill('   ');await dialog.locator('[type=submit]').click();
  await dialog.locator('[role=alert]').getByText(/Descreva/).waitFor();
  if(fresh)await dialog.locator('#of-brief-niche').selectOption('vestuario');
  const term=fresh?'Busque camisas de linho azul no Brasil.':'Confira os anúncios da Horizonte no Brasil.';
  await prompt.fill(term);
  if(!fresh)await shot('nova-pesquisa');
  const sent=page.waitForRequest(r=>r.url()===origin+'/api/desk/send');
  await dialog.locator('[type=submit]').click();
  const request=(await sent).postDataJSON();
  assert.equal(request.agent,'Pesquisa de produto');
  assert(request.message.startsWith('Minerador,')&&request.message.includes(term));
  assert(!request.message.includes(draft));
  if(fresh)assert.ok(request.message.includes('nicho de Vestuário.'));
  assert.equal(request.files.length,0,'A pesquisa levou o anexo de outro rascunho.');
  assert(!before.includes(request.chat),'A pesquisa deveria abrir uma conversa separada.');
  const result=page.locator('.m-log article').filter({hasText:term});
  await result.waitFor();await result.locator('.m-live').waitFor({state:'hidden'});
  assert(!await result.locator('.m-failure').count(),(await result.innerText()).slice(-250));
  assert.match(await result.locator('.m-trace').textContent(),/Pesquisando na web/);
  assert.match((await result.locator('summary').first().innerText()).replace(/\s+/g,' ').trim(),/^Mestre (?:Minerador|Pesquisa de produto), Revisão, Produto e oferta$/);
  if(fresh){
    await result.locator('[data-act=show-offers]').click();
    await view().waitFor();
    assert.equal(await niche().inputValue(),'vestuario');
    await navigate(page,'chat');
  }
  await page.locator('.m-list [data-id="'+request.chat+'"]').waitFor();
  if(fresh){
    // The first draft of a brand new conversation has no server history yet.
    const unsent=await history.evaluateAll((items,known)=>items.filter(n=>!known.includes(n.dataset.id)).map(n=>n.dataset.id),before.concat(request.chat));
    if(unsent.length)await page.locator('.m-list [data-id="'+unsent[0]+'"]').click();
    else await page.locator('.m-new').click();
  }else await page.locator('.m-list [data-id="'+previous+'"]').click();
  await page.waitForTimeout(200);
  assert.equal(await editor.inputValue(),draft,(fresh?'Conversa nova':'Histórico')+' · rascunho perdido após Nova pesquisa');
  assert.equal(await chooser.inputValue(),'Copy');
  assert.equal(await page.locator('.m-box .attachment-chip span').first().textContent(),'ideias.txt');
  const stored=await page.evaluate(()=>JSON.stringify([window.localStorage,window.sessionStorage]));
  assert(!stored.includes(draft)&&!stored.includes('ideias.txt')&&!stored.includes('Anotações privadas da campanha.'));
  if(fresh){
    await editor.fill('');
    await page.locator('.m-box .attachment-chip button').click();
    await page.locator('.m-new').click();
    assert.equal(await history.filter({hasText:'Rascunho'}).count(),0,'Um rascunho descartado ficou na lateral.');
  }
  console.log('Nova pesquisa · Minerador, Revisão e Produto e oferta, preservou texto, anexo e agente',fresh?'no primeiro rascunho':'no histórico');
}
async function widths(){
  await navigate(page,'minerador');await filter('todos');
  await expectRows([...rows,extra,verified],'Pesquisa repetida sem duplicação');
  const widths=[320,360,390,480,680,700,701,768,850,851,900,901,980,1024,1060,1061,1090,1091,1152,1280,1440];
  const findings=[];
  for(const mode of ['grid','list']){
    await view().locator('[data-mode='+mode+']').click();
    for(const width of widths){
      await page.setViewportSize({width,height:920});
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      if(width===320)await shot('320-'+mode);
      const problems=await view().evaluate(root=>{
        const bad=[];
        if(document.documentElement.scrollWidth>innerWidth+1)bad.push('página '+document.documentElement.scrollWidth);
        const items=[...root.querySelectorAll('button,article,footer a,input[type=search],select'),...document.querySelectorAll('#app-header button')];
        for(const el of items){
          const box=el.getBoundingClientRect();
          if(!box.width||!box.height)continue;
          if(box.left< -1||box.right>innerWidth+1)bad.push((el.title||el.textContent||el.tagName).trim().slice(0,26)+' fora da tela');
          if(el.matches('button')&&el.scrollWidth>el.clientWidth+2)bad.push((el.title||el.textContent||el.tagName).trim().slice(0,26)+' cortado');
        }
        return [...new Set(bad)];
      });
      if(problems.length){
        findings.push({width,mode,problems});
        await page.screenshot({path:path.join(shots,'largura-'+mode+'-'+width+'.png')});
      }
    }
  }
  console.log('Grade e lista ·',2*widths.length,'larguras verificadas ·',findings.length,'com problema');
  if(findings.length)console.error(JSON.stringify(findings.slice(0,6)));
  return findings;
}
async function phone(){
  await page.close();
  await open(true);
  await filter('todos');await expectRows([...rows,extra,verified],'Celular · perfil local');
  await shot('celular');await theme('dark');await shot('celular-escuro');
  await filter('salvos');await expectRows([rows[0]],'Celular · salvo');
  await card(rows[0]).locator('[data-salvar]').tap();
  await expectRows([],'Celular · retirar dos salvos');
  await filter('todos');await search().fill('Horizonte');
  await expectRows([verified],'Celular · buscar');
  await links(verified);
}
const niche=()=>view().locator('select[aria-label="Filtrar por nicho"]');
const formatFilter=()=>view().locator('select[aria-label="Filtrar por formato"]');
const editDialog=()=>view().locator('.of-editor');
async function counts(expected){
  for(const [key,n] of Object.entries(expected)){
    const actual=await view().locator('[data-filtro="'+key+'"] span').textContent();
    assert.equal(actual,String(n),'Contagem de '+key);
  }
}
async function chooseNiche(index,expected,label){
  await niche().selectOption(index===null?'':nicheKeys[index]);
  await expectRows(expected,label);
  await counts({todos:expected.length});
}
async function allNiches(source){
  await filter('todos');await search().fill(nichePrefix);
  await expectRows(catalog,source+' · seleção de nichos');
  await counts({todos:8,escala:4,lojas:1,recentes:1,encerrados:1});
  for(const [i,key] of nicheKeys.entries()){
    await chooseNiche(i,[catalog[i]],source+' · '+key);
    await counts({escala:+[0,2,5,6].includes(i),recentes:+(i===1),encerrados:+(i===4)});
    if(i<6){
      await view().locator('[data-nova]').click();
      const modal=view().locator('.of-modal[open]');
      assert.equal(await modal.locator('#of-brief-niche').inputValue(),key);
      await modal.locator('[data-dismiss]').click();
    }
  }
}
async function edit(item){
  const entry=card(item);
  if(!await entry.locator('details').evaluate(el=>el.open))await entry.locator('summary').click();
  await entry.locator('[data-editar]').click();
  await editDialog().waitFor();
}
async function closeEdit(restore=false){
  await editDialog().locator(restore?'[data-restore]':'[type=submit]').click();
  await editDialog().waitFor({state:'hidden'});
  await view().locator('.of-grid[aria-busy=true]').waitFor({state:'detached'});
}
async function nicheChecks(){
  await page.close();await open(false);
  const box=editDialog(),select=box.locator('#of-niche'),name=box.locator('#of-name');
  const original=catalog[7],renamed='Novo recorte para o verão';
  const options=el=>el.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value).sort());
  const expected=['',...Object.keys(require('./nichos.json'))].sort();
  assert.deepEqual(await options(niche()),expected);
  await submit('csv',catalog);
  await allNiches('CSV em grade');
  await edit(original);
  assert.deepEqual(await options(select),expected);
  assert.equal(await select.inputValue(),'');
  await select.selectOption('vestuario');await name.fill(renamed);
  await shot('nicho-editor');await closeEdit();
  await expectRows([],'Edição · saiu do nicho anterior');
  await chooseNiche(1,[catalog[1],original],'Edição · vestuário');
  assert.equal(await card(original).locator('h2').innerText(),renamed);
  await card(original).locator('[data-salvar]').click();
  await card(original).locator('[data-salvar][aria-pressed=true]').waitFor();
  await counts({todos:2,salvos:1,recentes:1});
  await filter('salvos');await expectRows([original],'Nicho + salvo');
  assert.equal(await niche().inputValue(),'vestuario');
  await filter('recentes');await expectRows([catalog[1]],'Nicho + recente');
  await filter('todos');await expectRows([catalog[1],original],'Nicho após trocar de aba');
  await formatFilter().selectOption('VIDEO');
  await expectRows([],'Nicho + busca + formato sem resultado');
  await view().locator('[data-empty]').click();
  assert.equal(await niche().inputValue(),'');assert.equal(await formatFilter().inputValue(),'');
  assert.equal(await search().inputValue(),'');
  await page.reload();await panel();await filter('todos');await search().fill(nichePrefix);
  await chooseNiche(1,[catalog[1],original],'Edição persistente');
  await edit(original);assert.equal(await select.inputValue(),'vestuario');
  assert.equal(await name.inputValue(),renamed);await box.locator('[data-dismiss]').click();
  await submit('json',catalogJson);
  assert.equal(await niche().inputValue(),'');
  await filter('todos');await search().fill(nichePrefix);
  await chooseNiche(1,[catalog[1],original],'Classificação manual preservada na reimportação');
  await view().locator('[data-mode=list]').click();await shot('nicho-lista');
  await edit(original);await closeEdit(true);
  await expectRows([catalog[1]],'Restaurar · saiu de vestuário');
  await chooseNiche(7,[original],'Restaurar · classificação automática');
  assert.equal(await card(original).locator('h2').innerText(),original.title);
  await counts({salvos:1});
  await chooseNiche(null,catalog,'Limpar o nicho mantendo a pesquisa');
  await allNiches('JSON em lista');
  await chooseNiche(2,[catalog[2]],'Nutracêuticos na lista');
  await formatFilter().selectOption('VIDEO');
  await view().locator('.of-grid[aria-busy=true]').waitFor({state:'detached'});
  await expectRows([catalog[2]],'Nutracêuticos + formato + termo');
  await page.close();await open(true);
  await filter('todos');await search().fill(nichePrefix);
  await chooseNiche(1,[catalog[1]],'Celular · restaurado persistiu');
  await shot('nicho-celular');
  await edit(catalog[1]);await editDialog().locator('#of-niche').selectOption('outros');await closeEdit();
  await expectRows([],'Celular · edição moveu oferta');
  await chooseNiche(6,[catalog[1],catalog[6]],'Celular · outros');
  await edit(catalog[1]);await closeEdit(true);
  await expectRows([catalog[6]],'Celular · restauração');
  await chooseNiche(2,[catalog[2]],'Celular · nutracêuticos');
  await page.setViewportSize({width:320,height:860});
  await shot('nicho-320');
  await edit(catalog[2]);await shot('nicho-editor-320');
  await editDialog().locator('[data-dismiss]').click();
}
async function main(){
  await once(server.stdout,'data');
  browser=await chromium.launch({headless:true,executablePath:path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell')});
  await dashboard();await remodel();await chat();
  const issues=await widths();
  await research(false);
  await research(true);
  await phone();await nicheChecks();
  assert.equal(calls(),3);assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
  assert.deepEqual(issues,[]);
  assert(!fs.existsSync(path.join(tmp,'network-attempt')),'A pesquisa isolada tentou acessar um provedor externo.');
  fs.rmSync(path.join(shots,'erro.png'),{force:true});
  console.log('Minerador OK · CSV, JSON, filtros, salvos, mídia, fontes, temas e celular em perfil local temporário.');
}
main().catch(async e=>{
  console.error(e,errors,blocked);process.exitCode=1;
  if(page&&!page.isClosed())await page.screenshot({path:path.join(shots,'erro.png')}).catch(()=>{});
}).finally(async()=>{
  if(browser)await browser.close();
  if(server.exitCode===null&&server.signalCode===null){const stop=once(server,'exit');server.kill();await stop}
  fs.rmSync(tmp,{force:true,recursive:true});
});
