'use strict';
// Run the packaged Mac chat in its own data directory and a blank browser.
// Default: all scenarios with a deterministic bridge and fixture CSV.
// ORBITA_REAL=vsl | funil | minerador: just one live scenario per invocation.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const live=process.env.ORBITA_REAL||'';
assert.ok(['','vsl','funil','minerador'].includes(live),'Use ORBITA_REAL=vsl, funil ou minerador.');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-campanha-')),port=String(47800+Math.floor(Math.random()*500));
const out=path.resolve(__dirname,'../../outputs'),target=live?out:tmp;
process.env.ORBITA_DATA_DIR=tmp;
const device=require('./device.cjs'),env={...process.env,ORBITA_PORT:port};
for(const k of Object.keys(env))if(/^(?:ORBITA_(?:IG|FB|META)_|FIREBASE_|SHOPIFY_)/.test(k))delete env[k];
// The offline bridge emits the search events. Keep it off the Mac's real Chrome.
if(!live)env.ORBITA_META_BROWSER='0';
const vsl={
  mode:'perfil',title:'Qual linho combina com seu dia?',intro:'Conheça a coleção de linho da Nascente.',
  profiles:[
    {name:'Trabalho',description:'Use a camisa de corte reto com calça de alfaiataria.'},
    {name:'Fim de semana',description:'Experimente uma camisa aberta com bermuda solta.'},
    {name:'Jantar',description:'Combine o vestido longo com uma sandália.'}
  ],
  questions:[{text:'Onde você vai usar linho?',options:['No escritório','Na praia','Em um jantar'],keys:[1,2,3]}],
  vsl:{opening:'Descubra como levar o linho para a sua rotina.',paths:[
    ['Para trabalhar, prefira a camisa de corte reto.','Combine com uma calça de cintura alta.'],
    ['Nos dias de praia, a camisa aberta é uma sobreposição leve.','Use com uma bermuda de linho.'],
    ['Experimente o vestido longo para sair à noite.','Finalize com uma sandália e uma bolsa pequena.']
  ],cta:'Conhecer a coleção',checkout:null}
};
const funil={
  title:'Nascente · Coleção de linho',
  strategy:'Identificar a ocasião de uso e apresentar a peça adequada antes da oferta.',
  steps:[
    {name:'Anúncio',objective:'Apresentar o linho.',copy:'Seu dia pede linho?',metric:'Cliques por impressão',yes:2,no:null},
    {name:'Quiz',objective:'Identificar a ocasião.',copy:'Onde você usaria esta camisa?',metric:'Conclusões por início',yes:3,no:null},
    {name:'VSL',objective:'Explicar o caimento.',copy:'Veja a camisa em movimento.',metric:'Conclusões da apresentação',yes:4,no:null},
    {name:'Checkout',objective:'Confirmar a escolha.',copy:'Confira sua camisa de linho.',metric:'Compras confirmadas',yes:5,no:null},
    {name:'Upsell',objective:'Apresentar o complemento.',copy:'Adicione uma echarpe à sua seleção.',metric:'Aceite do complemento',yes:null,no:null}
  ],
  economics:{price:250,cost:110,extras:[{name:'Echarpe',price:80,cost:30,rate:25}]}
};
const csv=[
  'page_name;days_running;variants;start_date;format;cta;title;body;link_url;library_url;is_active',
  'Ateliê Brisa;4;5;2026-12-09;VIDEO;Comprar agora;Linho cru;"Camisa de linho; corte amplo";https://brisa.invalid/linho;https://www.facebook.com/ads/library/?id=910011;true',
  'Ateliê Brisa;18;2;2026-11-25;IMAGE;Saiba mais;Coleção de verão;Conjunto marfim;https://brisa.invalid/verao;https://www.facebook.com/ads/library/?id=910012;true',
  'Casa Lume;3;4;2026-12-10;CAROUSEL;Ver produtos;Vestidos de linho;Três modelagens;https://lume.invalid/vestidos;https://www.facebook.com/ads/library/?id=910013;true',
  'Casa Lume;15;7;2026-11-28;VIDEO;Comprar agora;Camisa azul;Caimento leve;https://lume.invalid/camisa;https://www.facebook.com/ads/library/?id=910014;false'
].join('\r\n');
const shim=path.join(tmp,'stub.cjs');
if(!live)fs.writeFileSync(shim,`
const path=require('node:path'),model='gpt-6.3-astra';
const mod=require(path.resolve('codex-bridge.cjs'));
const vsl=${JSON.stringify(vsl)},funil=${JSON.stringify(funil)};
mod.createBridge=()=>({status:async()=>({ready:true,models:[{id:model,efforts:['ultra']}]}),
 async run({prompt,effort,search,generateImage,onEvent}){
  if(generateImage)throw Error('O teste não deve gerar imagens.');
  const respond=text=>({model,effort,text});
  if(search){
    onEvent({type:'search',query:'roupa de linho Brasil'});onEvent({type:'search-end'});
    return respond('Pesquisa simulada sobre anúncios de linho no Brasil. A Biblioteca não confirmou anúncios específicos. [Biblioteca de Anúncios](https://www.facebook.com/ads/library/)');
  }
  if(prompt.includes('910011'))throw Error('A planilha de anúncios não deve ser repassada ao modelo.');
  onEvent({type:'delta',text:'{"rascunho":"incompleto"}'});
  if(/funil/i.test(prompt)&&/upsell/i.test(prompt)&&/echarpe/i.test(prompt))return respond(JSON.stringify(funil));
  if(/VSL/i.test(prompt)&&/Nascente/.test(prompt))return respond(JSON.stringify(vsl));
  throw Error('Roteamento fora do contrato.');
 },close(){}});
`);
const server=spawn(process.execPath,[...(live?[]:['-r',shim]),'local-server.cjs'],{cwd:path.join(out,'Orbita-Mac'),env,stdio:['ignore','pipe','inherit']});
let browser,page;
const errors=[],external=[];
const el=q=>page.locator(q).first(),button=k=>el('#mesa-codex button[data-act="'+k+'"]');
const pic=async name=>{
  if(!live)return;
  await el('.m-answer').evaluate(answer=>answer.scrollIntoView({block:'start',behavior:'instant'}));
  await page.screenshot({path:path.join(out,'Orbita-'+name+'-Nascente.png')});
};
const offline=async file=>{
  const tab=await browser.newPage({offline:true,viewport:{width:375,height:812}});
  tab.setDefaultTimeout(9000);tab.on('pageerror',e=>errors.push(e.message));
  tab.on('request',r=>{if(/^https?:/i.test(r.url()))external.push(r.url())});
  await tab.goto(pathToFileURL(file).href);
  await tab.locator('meta[http-equiv="Content-Security-Policy"]').waitFor({state:'attached'});
  return tab;
};
async function ask(message,attachment){
  if(await page.locator('.m-log article').count())await button('new').click();
  assert.equal(await el('#m-choice-0').inputValue(),'Automático');
  if(attachment)await el('.m-box input[type=file]').setInputFiles(attachment);
  await el('.m-box textarea').fill(message);
  await button('send').click();
  await page.waitForFunction(()=>document.querySelector('.m-log article')&&!document.querySelector('.m-log .m-live'),undefined,{timeout:live?660000:15000});
  const a=el('.m-log article');
  assert(!await a.locator('.m-failure').count(),(await a.innerText()).slice(-500));
  assert.doesNotMatch(await a.innerText(),/"rascunho"|"keys":|"paths":|"economics":/);
  const route=(await a.locator('summary').first().innerText()).replace(/\s+/g,' ').trim();
  const expected=message.startsWith('Minerador')?'Minerador':message.startsWith('Crie uma VSL')?'VSL':'Funil';
  assert.equal(route,'Mestre '+expected);
  if(expected==='Minerador')assert.match(await a.locator('.m-trace').textContent(),/Enviou para Pesquisa de produto/);
  console.log('Encaminhamento',route);
  return a;
}
async function saveHtml(name,selector){
  const pending=page.waitForEvent('download');
  await el('.m-quiz [data-act="quiz-save"]').click();
  const file=path.join(target,'Orbita-'+name+'-Nascente.html');
  const download=await pending;
  assert.match(download.suggestedFilename(),/\.html$/i);
  await download.saveAs(file);
  const text=fs.readFileSync(file,'utf8');
  assert.match(text,/<!doctype html>/i);
  assert.doesNotMatch(text,/chat\.thread|ORBITA_DATA_DIR|gpt-6\.3-astra|data-test-secret/);
  await page.reload();await el(selector).waitFor();
  console.log('HTML e persistência',name,fs.statSync(file).size,'bytes');
  return offline(file);
}
const fits=async tab=>assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Conteúdo ultrapassou a tela.');
async function video(){
  const file=live?path.resolve(__dirname,'../ensaio-design/Orbita-Nascente.png'):{
    name:'foto.png',mimeType:'image/png',
    buffer:Buffer.from(await page.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=800;canvas.height=300;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#f5ebdb';ctx.fillRect(0,0,800,300);
      ctx.fillStyle='#214133';ctx.fillRect(0,0,20,300);ctx.fillRect(780,0,20,300);
      return canvas.toDataURL().split(',')[1];
    }),'base64')
  };
  const a=await ask('Crie uma VSL personalizada para a coleção de linho da marca fictícia Nascente. Use a foto anexada. Faça um quiz de perfil com 1 pergunta de ocasião de uso e 3 alternativas, uma para cada um dos 3 perfis. Depois da abertura curta, use exatamente 2 cenas diferentes por perfil, com uma frase curta por cena. Fale de caimento e contexto de uso. Sem checkout, preços ou links.',file);
  const selector='.m-quiz .orb-vsl';
  await a.locator(selector).waitFor();
  async function photo(tab){
    const img=tab.locator('.orb-vsl .v-photo').first();
    await img.waitFor();
    await img.evaluate(el=>el.decode());
    await tab.locator('.orb-vsl .v-wide .v-photo').waitFor();
    const size=await img.evaluate(el=>({width:el.naturalWidth,local:el.src.startsWith('data:image/'),
      delta:Math.abs(el.clientHeight-el.clientWidth*el.naturalHeight/el.naturalWidth)}));
    assert(size.local&&size.width>=200,'A VSL perdeu a foto original do anexo.');
    assert(size.delta<1,'O banner horizontal da VSL foi cortado ou distorcido.');
  }
  await photo(page);await pic('VSL');
  const tab=await saveHtml('VSL',selector);
  await photo(page);await photo(tab);await fits(tab);
  const titles=new Set(),paths=new Set();
  const click=cls=>tab.locator('.orb-vsl .v-'+cls).click();
  for(let i=0;i<3;i++){
    await tab.locator('.v-name').fill('Bia');
    await click('start');assert.equal(await tab.locator('.v-option').count(),3);
    await tab.locator('.v-option').nth(i).click();await click('next');
    await tab.locator('.v-play').waitFor();
    await click('play');await click('play');
    const lines=[];
    for(let scene=0;scene<3;scene++){
      const line=await tab.locator('.v-caption').innerText();assert(line.trim());lines.push(line);
      await click('forward');
    }
    await tab.locator('[data-stage=result]').waitFor();
    titles.add(await tab.locator('.v-title').innerText());
    paths.add(lines.slice(1).join(' '));
    assert.equal(await tab.locator('.v-cta').count(),0);
    await fits(tab);
    if(i!==2)await click('restart');
  }
  assert.equal(titles.size,3);assert.equal(paths.size,3);
  await tab.close();console.log('VSL · foto incorporada, três perfis, três caminhos e reprodução sem checkout OK');
}
async function funnel(){
  const a=await ask('Crie um mapa de funil de vendas da marca fictícia Nascente em exatamente 5 etapas. Use os nomes Anúncio, Quiz, VSL, Checkout e Upsell nessa ordem. Personalize a VSL pelo estilo indicado no quiz. O produto principal é uma camisa de linho de R$ 250 com custo de R$ 110. A única oferta adicional é uma echarpe de R$ 80, custo de R$ 30 e adesão hipotética de 25% de todas as vendas de entrada. Use esses valores de exemplo. Sem links ou vendas reais.');
  const selector='.m-quiz .orb-funil';
  await a.locator(selector).waitFor();
  assert.equal(await a.locator('.fn-node').count(),5);
  await pic('Funil');
  const tab=await saveHtml('Funil',selector);
  const root=tab.locator('.orb-funil');
  assert.equal(await root.locator('.fn-node').count(),5);
  const content=await root.innerText();
  assert.match(content,/quiz/i);assert.match(content,/VSL/i);assert.match(content,/upsell/i);
  await root.locator('.fn-node[data-step="3"]').click();
  await root.locator('.fn-metric').first().waitFor();
  await root.locator('.fn-reset').click();
  await root.locator('.fn-yes').click();
  await root.locator('.fn-back').click();
  const sim=root.locator('.fn-sim');
  if(!await sim.evaluate(el=>el.open))await sim.locator('summary').click();
  const money=async(selector,n)=>assert.equal((await root.locator(selector).innerText()).replace(/^R\$\s*/,''),n.toFixed(2).replace('.',','),selector);
  await money('.fn-ticket',270);await money('.fn-margin',152.5);
  await root.locator('.fn-extra .fn-rate').first().fill('50');
  await money('.fn-ticket',290);await money('.fn-margin',165);
  await fits(tab);await tab.close();
  console.log('Funil · navegação, cinco etapas, projeções e simulação offline OK');
}
async function web(){
  const a=await ask('Minerador, pesquise anúncios de roupas de linho no Brasil na web e na Biblioteca de Anúncios da Meta. Traga até três exemplos públicos recentes com anunciante, referência verificável e link direto. Se não houver acesso, diga claramente o que conseguiu confirmar e o que ficou pendente. Não estime faturamento.');
  const trace=await a.locator('.m-trace').textContent();
  assert.match(trace,/Pesquisando na web/);
  const answer=await a.locator('.m-answer .m-doc').last().innerText();
  assert(answer.trim().length>50);
  await pic('Minerador');
  console.log('Minerador · evento de busca confirmado. Trecho da resposta:',answer.trim().slice(0,400));
}
async function spreadsheet(){
  const a=await ask('Minerador, analise o CSV de anúncios de linho anexado. Agrupe por anunciante e mostre os sinais de atividade. Sem busca na internet.',{name:'campanha.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  assert.doesNotMatch(await a.locator('.m-trace').textContent(),/Pesquisando na web/);
  const report=a.locator('.orb-miner');await report.waitFor();
  const filter=s=>report.locator('.mn-'+s);
  assert.match(await filter('count').innerText(),/4 de 4/);
  await filter('stage').selectOption('recente');
  assert.match(await filter('count').innerText(),/2 de 4/);
  await filter('search').fill('atelie');
  assert.match(await filter('count').innerText(),/1 de 4/);
  const pending=page.waitForEvent('download');
  await filter('export').click();
  const file=path.join(tmp,'filtrado.csv');await (await pending).saveAs(file);
  const rows=fs.readFileSync(file,'utf8');
  assert.match(rows,/910011/);assert.doesNotMatch(rows,/91001[234]/);
  await filter('reset').click();assert.equal(await filter('row').count(),4);
  await page.reload();await el('.orb-miner').waitFor();
  assert.match(await el('.mn-count').innerText(),/4 de 4/);
  console.log('CSV · quatro registros, filtros combinados, exportação e histórico OK');
}
async function main(){
  await once(server.stdout,'data');
  browser=await chromium.launch({headless:true,executablePath:path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell')});
  page=await browser.newPage({viewport:{width:1440,height:1000}});
  page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port+'/#local='+device.ticket());
  await el('.m-link .ready').waitFor();
  for(const [kind,run] of Object.entries({vsl:video,funil:funnel,minerador:web,csv:spreadsheet})){
    if(!live||live===kind)await run();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}
main().catch(e=>{console.error(e,errors);process.exitCode=1}).finally(async()=>{
  if(browser)await browser.close();
  if(server.exitCode===null&&server.signalCode===null){const stop=once(server,'exit');server.kill();await stop}
  fs.rmSync(tmp,{force:true,recursive:true});
});
