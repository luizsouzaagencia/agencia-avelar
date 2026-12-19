'use strict';
// Run the packaged Mac chat in its own data directory and a blank browser.
// Run ORBITA_REAL=vsl or ORBITA_REAL=funil for a live panel test.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const live=process.env.ORBITA_REAL||'';
assert.ok(['vsl','funil'].includes(live),'Use ORBITA_REAL=vsl ou funil.');
const expected=live==='vsl'?'VSL':'Funil';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-campanha-')),port=String(47800+Math.floor(Math.random()*500));
const out=path.resolve(__dirname,'../../outputs'),target=path.join(out,'Orbita-Astra-6',expected);
fs.mkdirSync(target,{recursive:true});
process.env.ORBITA_DATA_DIR=tmp;
const device=require('./device.cjs');
const allowed=['HOME','PATH','USER','LOGNAME','LANG','LC_ALL','SHELL','TMPDIR','CODEX_HOME'];
const env=Object.fromEntries(allowed.filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
Object.assign(env,{ORBITA_PORT:port,ORBITA_META_BROWSER:'0',ORBITA_DATA_DIR:tmp});
const server=spawn(process.execPath,['local-server.cjs'],{cwd:path.join(out,'Orbita-Mac'),env,stdio:['ignore','pipe','inherit']});
let browser,page;
const errors=[],external=[];
const el=q=>page.locator(q).first(),button=k=>el('#mesa-codex button[data-act="'+k+'"]');
const pic=async name=>{
  await el('.m-answer').evaluate(answer=>answer.scrollIntoView({block:'start',behavior:'instant'}));
  await page.screenshot({path:path.join(target,'Orbita-'+name+'-Nascente.png')});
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
  await el('#m-choice-1').selectOption('gpt-6.3-astra');
  await el('#m-choice-2').selectOption('ultra');
  assert.equal(await el('#m-choice-1').inputValue(),'gpt-6.3-astra');
  assert.equal(await el('#m-choice-2').inputValue(),'ultra');
  if(attachment)await el('.m-box input[type=file]').setInputFiles(attachment);
  await el('.m-box textarea').fill(message);
  console.log('Enviando',expected,'no painel automático com Astra 6.3 Ultra');
  const [response]=await Promise.all([
    page.waitForResponse(async res=>{
      if(!['/api/desk/send','/api/desk/run'].includes(new URL(res.url()).pathname))return false;
      if(!res.ok())return true;
      const data=await res.json();
      return data.message===message&&data.state!=='running';
    },{timeout:780000}),
    button('send').click()
  ]);
  const result=await response.json();
  const tasks=result.tasks||[];
  const task=tasks.at(-1);
  const overview={agent:result.agent,model:result.model,effort:result.effort,state:result.state,
    tasks:tasks.map(({agent,model,effort,state})=>({agent,model,effort,state})),events:result.events?.map(e=>e.label)};
  console.log(JSON.stringify(overview));
  fs.writeFileSync(path.join(target,'execucao.json'),JSON.stringify(overview,null,2));
  assert.ok(response.ok()&&result.state==='done',result.error||'A execução falhou.');
  assert.deepEqual(tasks.map(t=>t.agent),['Mestre',expected]);
  assert.equal(result.agent,'Automático');
  for(const entry of [result,task]){
    assert.equal(entry.model,'gpt-6.3-astra');assert.equal(entry.effort,'ultra');assert.equal(entry.state,'done');
  }
  await el('#r-'+result.id+' .m-quiz').waitFor();
  await page.locator('#r-'+result.id+' .m-live').waitFor({state:'detached'});
  const a=el('.m-log article');
  assert(!await a.locator('.m-failure').count(),(await a.innerText()).slice(-500));
  assert.doesNotMatch(await a.innerText(),/"rascunho"|"keys":|"paths":|"economics":/);
  const route=(await a.locator('summary').first().innerText()).replace(/\s+/g,' ').trim();
  assert.equal(route,'Mestre '+expected);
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
// Reopen the actual recorded delivery with the current Mac renderer. This
// checks a display-only fix without spending another model turn.
async function reexportVsl(){
  const previous=path.resolve(process.env.ORBITA_REEXPORT);
  const readData=html=>JSON.parse(html.match(/const q=(.*?);document\.title=q\.title;/)[1]);
  const data=readData(fs.readFileSync(previous,'utf8'));
  const result=JSON.parse(fs.readFileSync(path.join(path.dirname(previous),'execucao.json'),'utf8'));
  const task=result.tasks.at(-1);
  assert.equal(task.agent,'VSL');assert.equal(task.model,'gpt-6.3-astra');assert.equal(task.effort,'ultra');
  assert.equal(task.state,'done');
  assert.match(String(await page.evaluate(()=>window.OrbitaVSL.play.toString())),/presentation/);
  const body=await page.evaluate(async data=>{
    const view=document.createElement('section');
    document.querySelector('#mesa-codex').classList.remove('m-empty');
    view.className='orb-vsl';document.querySelector('#mesa-codex .m-log').append(view);
    window.OrbitaVSL.play(view,data);
    let file;
    window.OrbitaVSL.save(data,(name,url)=>{file=url});
    const html=await (await fetch(file)).text();
    URL.revokeObjectURL(file);
    return html;
  },data);
  assert.deepEqual(readData(body),data);
  assert.match(body,/orientations\.get/);
  const file=path.join(target,'Orbita-VSL-Nascente.html');
  const testFile=path.join(tmp,'VSL.html');
  fs.writeFileSync(testFile,body);
  const tab=await offline(testFile);
  for(const surface of [page,tab]){
    await surface.locator('.orb-vsl .v-photo').evaluate(img=>img.decode());
    const framing=await surface.evaluate(()=>{
      const root=document.querySelector('.orb-vsl');
      const center=cls=>root.querySelector('.v-'+cls);
      const click=cls=>center(cls).click();
      const fit=()=>getComputedStyle(center('photo')).objectFit;
      const frames=[fit()];click('start');click('option');click('next');frames.push(fit());
      for(let i=0;i<3;i++)click('forward');
      frames.push(fit());click('restart');
      return frames;
    });
    assert.deepEqual(framing,['contain','contain','contain']);
  }
  fs.copyFileSync(testFile,file);
  console.log('Primeiro quadro no painel e no HTML sem corte da capa, das cenas e do resultado. Mesmos dados, foto e perfis do teste real.');
  return tab;
}
async function video(){
  const replay=process.env.ORBITA_REEXPORT;
  const file=path.resolve(__dirname,'../ensaio-design/Orbita-Nascente.png');
  const a=replay?null:await ask('Crie uma VSL personalizada para a coleção de linho da marca fictícia Nascente. Use a foto anexada. Faça um quiz de perfil com 1 pergunta de ocasião de uso e 3 alternativas, uma para cada um dos 3 perfis. Depois da abertura curta, use exatamente 2 cenas diferentes por perfil, com uma frase curta por cena. Fale de caimento e contexto de uso. Sem checkout, preços ou links.',file);
  const selector='.m-quiz .orb-vsl';
  if(!replay)await a.locator(selector).waitFor();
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
  if(!replay){await photo(page);await pic('VSL')}
  const tab=replay?await reexportVsl():await saveHtml('VSL',selector);
  await photo(page);await photo(tab);await fits(tab);
  const titles=new Set(),paths=new Set();
  const click=cls=>tab.locator('.orb-vsl .v-'+cls).click();
  for(let i=0;i<3;i++){
    await tab.locator('.v-name').fill('Bia');
    await click('start');assert.equal(await tab.locator('.v-option').count(),3);
    await tab.locator('.v-option').nth(i).click();await click('next');
    await tab.locator('.v-play').waitFor();
    await photo(tab);
    await click('play');await click('play');
    const lines=[];
    for(let scene=0;scene<3;scene++){
      const line=await tab.locator('.v-caption').innerText();assert(line.trim());lines.push(line);
      await click('forward');
    }
    await tab.locator('[data-stage=result]').waitFor();
    await photo(tab);
    titles.add(await tab.locator('.v-title').innerText());
    paths.add(lines.slice(1).join(' '));
    assert.equal(await tab.locator('.v-cta').count(),0);
    await fits(tab);
    if(i!==2)await click('restart');
  }
  await tab.screenshot({path:path.join(target,'Resultado-celular.png')});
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
  await fits(tab);
  await tab.screenshot({path:path.join(target,'Simulacao-celular.png'),fullPage:true});
  await tab.close();
  console.log('Funil · navegação, cinco etapas, projeções e simulação offline OK');
}
async function main(){
  await once(server.stdout,'data');
  browser=await chromium.launch({headless:true,executablePath:path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell')});
  page=await browser.newPage({viewport:{width:1440,height:1000}});
  page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port+'/#local='+device.ticket());
  await require('./check-navigation.cjs').navigate(page,'chat');
  await el('.m-link .ready').waitFor({timeout:45000});
  await (live==='vsl'?video:funnel)();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}
main().catch(async e=>{if(page)await page.screenshot({path:path.join(target,'falha.png')}).catch(()=>{});
  console.error(String(e.stack).replace(/#local=\S+/g,'#local=…'),errors);process.exitCode=1}).finally(async()=>{
  if(browser)await browser.close();
  if(server.exitCode===null&&server.signalCode===null){const stop=once(server,'exit');server.kill();await stop}
  fs.rmSync(tmp,{force:true,recursive:true});
});
