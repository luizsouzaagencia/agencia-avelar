'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-e2e-')),port=String(45200+Math.floor(Math.random()*200));
const out=path.resolve(__dirname,'../../../01 Aplicativo');
process.env.ORBITA_DATA_DIR=tmp;
const device=require('./device.cjs');
const base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['local-server.cjs'],{cwd:path.join(out,'Orbita-Mac'),env:{...process.env,ORBITA_PORT:port},stdio:['ignore','pipe','inherit']});
let browser,page;
const errors=[];
const shots=process.env.ORBITA_QA_SHOTS?path.resolve(process.env.ORBITA_QA_SHOTS):out;
fs.mkdirSync(shots,{recursive:true});
const pic=async file=>page.screenshot({path:path.join(shots,'Orbita-'+file+'.png')});
const get=q=>page.locator(q).first();
const act=key=>get('#mesa-codex button[data-act="'+key+'"]');
const text=q=>get(q).innerText();
const visible=q=>get(q).waitFor({state:'visible'});
async function run(){
  await new Promise(resolve=>server.stdout.once('data',resolve));
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  page=await browser.newPage({viewport:{width:1420,height:880}});
  page.setDefaultTimeout(9000);
  page.on('pageerror',err=>{console.log('browser',err.message);errors.push(err.message)});
  page.on('response',res=>{if(res.status()>=400)console.log('http',res.status(),new URL(res.url()).pathname)});
  await page.goto(base+'/#local='+device.ticket());
  await visible('#mesa-codex .m-link .ready');await pic('Chat-Mac');
  console.log('desktop',await page.title());
  assert.equal(await get('#m-choice-0').inputValue(),'Automático');
  assert.equal(await get('#m-choice-1').inputValue(),'gpt-6.3-astra');
  assert.equal(await get('#m-choice-2').inputValue(),'ultra');
  if(!process.env.ORBITA_REAL){
    const model=get('#m-choice-1'),effort=get('#m-choice-2');
    await effort.selectOption('medium');
    await page.reload();await visible('#mesa-codex .m-link .ready');
    assert.equal(await model.inputValue(),'gpt-6.3-astra');
    assert.equal(await effort.inputValue(),'medium');
    if(await model.locator('[value="gpt-6.2-astra"]').count()){
      await model.selectOption('gpt-6.2-astra');
      assert.equal(await effort.inputValue(),'ultra');
      await page.reload();await visible('#mesa-codex .m-link .ready');
      assert.equal(await model.inputValue(),'gpt-6.2-astra');
      await model.selectOption('gpt-6.3-astra');
      assert.equal(await effort.inputValue(),'medium');
    }
    await effort.selectOption('ultra');
    await page.reload();await visible('#mesa-codex .m-link .ready');
    assert.equal(await model.inputValue(),'gpt-6.3-astra');
    assert.equal(await effort.inputValue(),'ultra');
  }
  await act('brain').click();await get('.mem-new').click();
  await get('.mem-title').fill('Coleção Nascente');
  await get('.mem-text').fill('A coleção Nascente usa a assinatura “Verão em movimento”.');
  await get('.mem-pin').check();await get('.mem-submit').click();
  await visible('.mem-result');
  await get('.mem-query').fill('verao');await page.waitForTimeout(350);
  assert.match(await text('.mem-result'),/Nascente/);
  await act('close').click();
  await page.setViewportSize({width:390,height:844});await pic('Chat-Celular');
  await act('nav').click();await act('brain').click();await visible('.mem-result');await pic('Cerebro-Celular');await act('close').click();
  await page.setViewportSize({width:1420,height:880});
  await page.locator('#app-header [data-theme-toggle]').click();await pic('Chat-Escuro');
  await page.locator('#app-header [data-theme-toggle]').click();
  const nav=v=>page.locator('#main-nav [data-view="'+v+'"]').click();
  for(const v of ['agents','catalog','instagram','brand','sales','chat']){
    await nav(v); await page.waitForTimeout(200);
    if(v==='agents'){
      await pic('Equipe-Mac');
      assert.equal(await page.locator('#constellation [data-agent]').count(),require('./mestre.cjs').agents.length);
      await get('#constellation [data-agent="Voz"]').click();
      assert.match(await text('#agent-details'),/ElevenLabs/);
      await get('#agent-details [data-agent-command]').click();
      assert.equal(await get('#m-choice-0').inputValue(),'Voz');await act('new').click();
      await nav('agents');
      await get('#constellation [data-agent="Design"]').click();
      await get('#agent-details [data-agent-command]').click();
      assert.equal(await get('#m-choice-0').inputValue(),'Design');await act('new').click();
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),v);
  }
  await act('connection').click();await visible('.m-settings');
  for(const key of ['shopify','instagram','facebook','firebase']){
    const config=get('[data-service="'+key+'"]');
    await config.click();await visible(key==='shopify'?'.sh-app':'.m-config');
    await act('back').click();await visible('.m-settings');
  }
  await act('close').click();
  await act('agenda').click();await visible('#mesa-codex dialog[open]');await act('close').click();
  console.log('navegação, memória e temas OK');
  if(!process.env.ORBITA_REAL){
    await act('learn').click();await visible('.ot-form,.ot-home');
    const toggle=get('.ot-auto-toggle');
    assert.equal(await toggle.isChecked(),false);
    await toggle.check();await page.waitForFunction(()=>!document.querySelector('.ot-auto-toggle').disabled);
    await act('close').click();await act('learn').click();await visible('.ot-auto-toggle');assert.equal(await toggle.isChecked(),true);
    await toggle.uncheck();await page.waitForFunction(()=>!document.querySelector('.ot-auto-toggle').disabled);
    await act('close').click();
    const {DatabaseSync}=require('node:sqlite');
    const db=new DatabaseSync(path.join(tmp,'accounts.sqlite3'));
    const owner=db.prepare('SELECT account_id FROM device_owner').get().account_id;
    db.close();
    const sqlite=new DatabaseSync(path.join(tmp,'conversas','mesa.sqlite3'));
    const optimizer=require('./otimizador.cjs').createOptimizer(sqlite);
    const id=crypto.randomUUID(),chat=crypto.randomUUID();
    const rec={id,chat,at:Date.now(),state:'done',message:'Crie uma legenda. Use sempre frases curtas e escreva sem emojis.',agent:'Automático',events:[{at:Date.now(),label:'Tarefa concluída',agent:'Copy'}],files:[],model:'gpt-6.2-astra',effort:'ultra',tasks:[{agent:'Copy',state:'done',command:'Uma legenda',text:'É tempo de linho.',images:[]}]};
    sqlite.prepare('INSERT INTO chats(id,owner,title,at) VALUES(?,?,?,?)').run(chat,owner,'Legenda para a coleção de linho',rec.at);
    sqlite.prepare('INSERT INTO runs VALUES(?,?,?,?,?)').run(id,chat,rec.at,JSON.stringify(rec),'{"files":[]}');
    optimizer.observe(owner,rec);
    const pageId=crypto.randomUUID(),folder=path.join(tmp,'conversas','paginas');
    const delivery={...rec,id:pageId,message:'Página de vendas de um kit digital',tasks:[{agent:'Página de vendas',state:'done',text:'<h1>Código bruto</h1>',images:[]}]};
    sqlite.prepare('INSERT INTO runs VALUES(?,?,?,?,?)').run(pageId,chat,rec.at+1,JSON.stringify(delivery),'{"files":[]}');
    fs.mkdirSync(folder,{recursive:true});
    const artifact=path.join(folder,pageId+'.html');
    const content='<!doctype html><meta charset="utf-8"><h1>Prévia revisada</h1>';
    fs.writeFileSync(artifact,content);
    fs.writeFileSync(path.join(folder,id+'.html'),content);
    sqlite.close();
    await page.goto(base+'/#conversa='+chat+'&pedido='+pageId+'&previa=1');
    await page.reload();
    const frame=page.frameLocator('.m-page-frame');
    assert.equal(await frame.locator('h1').innerText(),'Prévia revisada');
    assert.equal(await frame.locator('body').evaluate(()=>self.origin),'null');
    await act('close').click();
    assert.equal(await page.locator('[data-act=page-open]').count(),1);
    const [file]=await Promise.all([page.waitForEvent('download'),act('page-save').click()]);
    assert.equal(fs.readFileSync(await file.path(),'utf8'),content);
    fs.unlinkSync(artifact);
    fs.symlinkSync(path.join(folder,id+'.html'),artifact);
    await page.reload();await visible('.m-answer');
    assert.equal(await page.locator('[data-act=page-open]').count(),0);
    console.log('Prévia privada, isolamento e download OK');
    await page.reload();await visible('.m-list button');
    await act('learn').click();await visible('.ot-pause');await get('[data-ot-agent="Copy"]').click();
    await pic('Otimizador-Mac');
    await get('.ot-dismiss').click();await get('.ot-confirm').click();await visible('.ot-undo');await get('.ot-undo').click();await visible('.ot-activate');
    await get('.ot-origin').click();await visible('.m-answer');await act('new').click();
    for(const width of [320,360,390,760,800,801,850,901,1024,1180,1440]){
      await page.setViewportSize({width,height:850});
      const wrap=await page.evaluate(()=>{
        const el=document.querySelector('.m-tools');
        return [el.scrollWidth-el.clientWidth,document.documentElement.scrollWidth-innerWidth];
      });
      assert.ok(wrap.every(delta=>delta<2),'overflow '+width+' '+wrap);
    }
    assert.deepEqual(errors,[]);return;
  }
  const input=get('#mesa-codex .m-box textarea');
  async function ask(s){
    const n=await page.locator('.m-log article').count()+1;
    await input.fill(s);await act('send').click();
    await page.waitForFunction(n=>document.querySelectorAll('.m-log article').length===n&&!document.querySelector('.m-log .m-live'),n,{timeout:380000});
    const a=page.locator('.m-log article').last();console.log('resposta', (await a.innerText()).slice(0,430));assert(!await a.locator('.m-failure').count());return a;
  }
  if(process.env.ORBITA_REAL==='learning'){
    await act('learn').click();await visible('.ot-home');
    await get('[data-ot-agent="Design"]').click();await get('.ot-research').click();
    assert.equal(await get('#m-choice-0').inputValue(),'Otimizador');
    const r=await ask(await input.inputValue());await r.locator('summary').click();
    assert.match(await r.innerText(),/Pesquisando na web/);
    await get('.m-answer [data-act=learn]').click();
    await visible('.ot-source');await pic('Pesquisa-Design');
    await get('.ot-activate').click();await visible('.ot-pause');
    await get('.ot-pause').click();await visible('.ot-activate');await act('close').click();
    await act('new').click();
    await ask('Crie uma legenda para uma camisa de linho. Escreva sempre sem emojis.');
    await act('feedback').click();await get('.ot-positive').click();
    await get('.ot-text').fill('Prefiro sempre frases curtas.');await get('.ot-save').click();
    await get('.ot-show').click();await visible('.ot-pause');await pic('Otimizador-Mac');
    await act('close').click();
    await act('new').click();
    const s=await ask('Crie uma legenda para o lançamento de um vestido de linho.');
    await s.locator('summary').click();assert.match(await s.innerText(),/Aplicou preferências/);
    await pic('Aprendizado');assert.deepEqual(errors,[]);return;
  }
  if(process.env.ORBITA_REAL==='vivara'){
    await get('#m-choice-0').selectOption('Mestre');
    const a=await ask('crie um banner para uma loja da vivara.');
    assert.match(await a.locator('summary').innerText(),/Mestre[\s\S]*Design/);
    await page.waitForFunction(()=>document.querySelector('.m-answer img')?.naturalWidth>0);
    assert.equal(await a.locator('.m-doc').count(),0);
    await pic('Vivara-no-chat');
    const file=page.waitForEvent('download');await act('download').click();
    await (await file).saveAs(path.join(shots,'Orbita-Vivara.png'));
    await a.locator('summary').click();assert.match(await a.innerText(),/Enviou para Design/);
    const b=await ask('Agora só uma legenda de até 12 palavras para essa imagem.');
    const summary=await b.locator('summary').innerText();
    assert.match(summary,/Copy/);assert.doesNotMatch(summary,/Design/);
    assert.equal(await b.locator('figure').count(),0);await pic('Vivara-copy');assert.deepEqual(errors,[]);return;
  }
  if(process.env.ORBITA_REAL==='design'){
    const a=await ask('Crie um banner horizontal de 2048 × 768 para a página inicial da coleção Nascente. Fotografia editorial realista, uma modelo brasileira adulta de blazer de linho cru em movimento em um terraço de concreto claro no Recife ao final da tarde, à direita. Textura verdadeira de pele e linho, luz de sol lateral, corte cinematográfico. À esquerda apenas o título “Nascente” em serifada de alto contraste e o subtítulo “Linho de verão” em corpo pequeno. Sem selo, sem botão e sem texto adicional.');
    await a.locator('summary').click();
    assert.match(await a.locator('summary').innerText(),/Design/);
    await page.waitForFunction(()=>document.querySelector('.m-answer img')?.naturalWidth>0);
    await page.locator('.m-thread').evaluate(el=>el.scrollTop=el.scrollHeight);
    await pic('Banner-no-chat');
    const done=page.waitForEvent('download');await act('download').click();
    await (await done).saveAs(path.join(shots,'Orbita-Nascente.png'));
    await act('brain').click();await get('.mem-kind').selectOption('imagem');await page.waitForTimeout(450);
    await get('.mem-result').click();await visible('.mem-body img');
    assert.deepEqual(errors,[]);return;
  }
  await get('#mesa-codex input[type=file]').setInputFiles({name:'tecido.txt',mimeType:'text/plain',buffer:Buffer.from('Tecido da coleção Nascente: linho.')});
  await visible('#mesa-codex .upload-list');
  const a=await ask('Crie uma legenda de Instagram de até 12 palavras para o blazer de linho da coleção Nascente. Inclua o nome da coleção.');
  await a.locator('summary').click();await pic('Chat-Copy');
  assert.match(await a.locator('summary').innerText(),/Copy/);assert.equal(await a.locator('summary svg').count(),2);
  assert.match(await a.innerText(),/Consultou o Cérebro/);
  assert.equal(await text('.m-feedback'),'');
  await nav('instagram');await visible('#instagram-drafts .m-work');await get('#instagram-drafts .m-work').click();
  await visible('.m-answer');
  await page.reload();await visible('.m-log .m-actions');
  const b=await ask('Reescreva com até 5 palavras.');
  assert.match(await b.locator('summary').innerText(),/Copy/);
  await act('brain').click(); await visible('.mem-result');await pic('Cerebro-Mac');
  await get('.mem-kind').selectOption('arquivo');await page.waitForTimeout(300);await get('.mem-result').click();await visible('.mem-use');
  await act('close').click();await act('new').click();
  if(process.env.ORBITA_REAL==='agenda'){
    await ask('Social Media, prepare um post por dia por dois dias para Instagram e Facebook da coleção Nascente. Legendas curtas.');
    await act('calendar').click();await get('.ag-post summary').click();await visible('input[name=time]');await pic('Agenda-Mac');
    await get('textarea[name=instagram]').fill('A coleção de linho chegou. Conheça Nascente.');
    await act('ag-save').click();await page.waitForTimeout(550);
    await act('close').click();await act('agenda').click();await act('ag-draft').click();await get('.ag-post summary').click();
    assert.equal(await get('textarea[name=instagram]').inputValue(),'A coleção de linho chegou. Conheça Nascente.');
  }
  assert.deepEqual(errors,[]);
}
run().then(()=>console.log('Teste integrado aprovado')).catch(async e=>{
  console.error(e.message.slice(0,350),e.stack?.split('\n').filter(s=>s.includes('check-mesa-app')).join(' '));process.exitCode=1;
  if(page){await pic('qa-erro');console.log((await page.locator('body').innerText()).slice(-450))}
}).finally(async()=>{await browser?.close();server.kill();server.once('exit',()=>fs.rmSync(tmp,{recursive:true,force:true}))});
