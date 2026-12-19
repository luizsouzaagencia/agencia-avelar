'use strict';
// Test the complete packaged app in a fresh local profile, then open its
// downloaded quiz offline. Run only through the real Codex connection.
if(process.env.ORBITA_REAL!=='quiz')process.exit(0);
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const {pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-quiz-')),port=String(47400+Math.floor(Math.random()*200));
process.env.ORBITA_DATA_DIR=tmp;
const out=path.resolve(__dirname,'../../outputs'),base=path.join(out,'Orbita-Astra-6','Quiz');
fs.mkdirSync(base,{recursive:true});
const target=fs.readdirSync(base).length?fs.mkdtempSync(path.join(base,'execucao-')):base;
console.log('Destino',target);
const device=require('./device.cjs'),env={...process.env,ORBITA_PORT:port};
for(const k of Object.keys(env))if(/^(?:ORBITA_(?:IG|FB|META)_|FIREBASE_|SHOPIFY_|OPENAI_|NODE_OPTIONS)/.test(k))delete env[k];
env.ORBITA_META_BROWSER='0';
const server=spawn(process.execPath,['local-server.cjs'],{cwd:path.join(out,'Orbita-Mac'),env,stdio:['ignore','pipe','inherit']});
let browser,page;
const errors=[];
const el=q=>page.locator(q).first(),button=k=>el('#mesa-codex button[data-act="'+k+'"]');
const pic=name=>page.screenshot({path:path.join(target,'Orbita-Quiz-'+name+'.png')});
const input=()=>el('.m-box textarea');
async function ask(message){
  await el('#m-choice-1').selectOption('gpt-6.3-astra');
  await el('#m-choice-2').selectOption('ultra');
  assert.equal(await el('#m-choice-1').inputValue(),'gpt-6.3-astra');
  assert.equal(await el('#m-choice-2').inputValue(),'ultra');
  await input().fill(message);
  const [response]=await Promise.all([
    page.waitForResponse(async reply=>{
      if(!reply.url().endsWith('/api/desk/send')&&!reply.url().endsWith('/api/desk/run'))return false;
      if(!reply.ok())return true;
      const r=await reply.json();
      return r.message===message&&r.state!=='running';
    },{timeout:650000}),button('send').click()
  ]);
  const run=await response.json();
  const task=run.tasks?.at(-1);
  const report={agent:run.agent,state:run.state,model:run.model,effort:run.effort,steps:run.tasks?.map(t=>t.agent),specialist:task?.agent,actualModel:task?.model,actualEffort:task?.effort,questions:task?.quiz?.questions?.length,profiles:task?.quiz?.profiles?.map(p=>p.name),events:run.events?.map(e=>e.label)};
  console.log(JSON.stringify(report));
  fs.writeFileSync(path.join(target,'verificacao.json'),JSON.stringify(report,null,2));
  assert.equal(run.state,'done', run.error);
  assert.equal(run.model,'gpt-6.3-astra');
  assert.equal(run.effort,'ultra');
  assert.equal(run.agent,'Automático');
  assert.deepEqual(report.steps,['Mestre','Quiz']);
  assert.equal(task.state,'done');
  assert.equal(task.model,'gpt-6.3-astra');
  assert.equal(task.effort,'ultra');
  assert.equal(task.quiz.questions.length,5);
  assert.equal(task.quiz.profiles.length,4);
  await page.waitForSelector('.orb-quiz,.m-failure');
  const a=el('.m-log article');
  assert(!await a.locator('.m-failure').count(),await a.innerText());
  assert.match(await a.innerText(),/Mestre\s*Quiz/);
  assert.doesNotMatch(await a.innerText(),/rascunho|"keys"/);
  console.log('Entrega',await el('.orb-quiz h3').innerText());
}
async function answer(dest,count){
  const item=s=>dest.locator('.orb-quiz '+s).first();
  await item('.q-next').click();
  for(let i=0;i<count;i++){
    assert(await item('.q-next').isDisabled());
    await item('.q-option').click();
    if(i===1){
      await item('.q-back').click();
      assert.equal(await item('.q-option').getAttribute('aria-pressed'),'true');
      await item('.q-next').click();
      assert.equal(await item('.q-option').getAttribute('aria-pressed'),'true');
    }
    if(i===0&&dest===page&&count===5)await pic('Pergunta');
    await item('.q-next').click();
  }
  assert.equal(await item('.q-label').innerText(),'Seu resultado');
  const title=await item('h3').innerText();
  if(dest===page&&count===5)await pic('Resultado');
  await item('.q-review summary').click();
  assert.equal(await dest.locator('.q-item').count(),count);
  await item('.q-next').click();
  assert(await item('.q-next').isDisabled());
  return title;
}
async function confirmProfiles(dest,q){
  for(const [index,profile] of q.profiles.entries()){
    for(const question of q.questions){
      const selected=question.keys.indexOf(index+1);
      assert.ok(selected>=0);
      await dest.locator('.q-option').nth(selected).click();
      await dest.locator('.q-next').click();
    }
    assert.equal(await dest.locator('.q-title').innerText(),profile.name);
    assert.equal(await dest.locator('.q-description').innerText(),profile.description);
    assert(await dest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await dest.locator('.q-next').click();
  }
  console.log('Conferidos os '+q.profiles.length+' resultados em modo offline.');
}
async function main(){
  await once(server.stdout,'data');
  browser=await chromium.launch({headless:true,executablePath:path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell')});
  page=await browser.newPage({viewport:{width:1440,height:940}});
  page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port+'/#local='+device.ticket());
  await el('.m-link .ready').waitFor();
  await el('#main-nav [data-view="agents"]').click();
  await el('#constellation [data-agent="Quiz"]').click();await el('#agent-details [data-agent-command]').click();
  assert.equal(await el('#m-choice-0').inputValue(),'Quiz');await button('new').click();
  await page.getByRole('button',{name:'Criar um quiz',exact:true}).filter({visible:true}).click();
  assert.match(await input().inputValue(),/quiz de estilo/);
  assert.equal(await el('#m-choice-0').inputValue(),'Automático');
  await ask('Crie um quiz de estilo com 5 perguntas e 4 perfis para a coleção de linho da loja fictícia Nascente. Recomende peças por ocasião e caimento, sem preços ou promoções.');
  await pic('Inicio');
  const result=await answer(page,5);
  const pending=page.waitForEvent('download');await button('quiz-save').click();
  const output=path.join(target,'Orbita-Quiz-Nascente.html');await (await pending).saveAs(output);
  await page.reload();await el('.orb-quiz').waitFor();
  assert.equal(await el('.orb-quiz .q-next').innerText(),'Iniciar quiz');
  const offline=await browser.newPage({viewport:{width:360,height:760},offline:true});
  offline.on('pageerror',e=>errors.push(e.message));
  await offline.goto(pathToFileURL(output).href);
  assert.equal(await answer(offline,5),result);
  assert(await offline.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const data=JSON.parse(fs.readFileSync(output,'utf8').split('const quiz=')[1].split(';document.title=')[0]);
  const quiz=require(path.join(out,'Orbita-Mac','quiz.cjs'));
  const expected=quiz.spec('Crie um quiz de estilo com 5 perguntas e 4 perfis.');
  assert.deepEqual(quiz.validate(data,expected),data);
  assert.throws(()=>quiz.validate(data,quiz.spec('Crie um quiz de estilo com 5 perguntas e 3 perfis.')),{code:'QUIZ_INVALID'});
  await confirmProfiles(offline,data);
  await offline.screenshot({path:path.join(target,'Orbita-Quiz-Offline.png')});
  await offline.close();
  await page.setViewportSize({width:375,height:812});
  await el('#app-header [data-theme-toggle]').click();await el('.q-next').click();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await pic('Celular');
  console.log('OK mapa, Automático, ida, volta, reinício, persistência, HTML offline e celular');
  assert.deepEqual(errors,[]);
}
main().catch(async e=>{console.error(e.message.replace(/#local=\S+/g,'#local=…'),errors);process.exitCode=1;if(page)await pic('falha').catch(()=>{})}).finally(async()=>{
  if(browser)await browser.close();
  if(server.exitCode===null&&server.signalCode===null){const stop=once(server,'exit');server.kill();await stop}
  fs.rmSync(tmp,{force:true,recursive:true});
});
