'use strict';

// Opt in to four real chat requests through the packaged Mac application.
// The application starts with an empty, disposable profile and uses the Mac's
// existing Codex sign-in. No API keys, integration credentials or fixtures.
if(process.env.ORBITA_LIVE_CODEX==='1')main().catch(error=>{
  console.error(String(error.message).replace(/#local=\S+/g,'#local=…'));
  process.exitCode=1;
});

async function main(){
  const assert=require('node:assert/strict'),os=require('node:os'),path=require('node:path'),fs=require('node:fs');
  const {once}=require('node:events'),{spawn}=require('node:child_process');
  const {navigate}=require('./check-navigation.cjs');
  const out=path.resolve(__dirname,'../../outputs'),bundle=path.join(out,'Orbita-Mac');
  const screenshot=path.join(out,'Orbita-Agentes-Teste.png');
  const {inspect}=require(path.join(bundle,'quality.cjs'));
  const playwright=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const {chromium}=require(fs.existsSync(playwright)?playwright:'playwright');
  const executable=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-autonomia-'));
  const port=String(51000+Math.floor(Math.random()*900)),origin='http://127.0.0.1:'+port;
  const allowed=['HOME','PATH','USER','LOGNAME','LANG','LC_ALL','SHELL','TMPDIR','CODEX_HOME'];
  const env=Object.fromEntries(allowed.filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
  Object.assign(env,{ORBITA_PORT:port,ORBITA_DATA_DIR:tmp,ORBITA_META_BROWSER:'0'});
  const prompts=[
    ['UI/UX Pro Max','Faça uma auditoria de UX do meu checkout mobile. Hoje são 14 campos obrigatórios em uma única tela e só mostro o frete depois do cadastro. Priorize 3 correções em até 90 palavras.'],
    ['AIOX','@architect e @qa, proponham uma arquitetura simples para evitar pedidos duplicados em uma loja e dois testes de aceitação. Até 100 palavras.'],
    ['Vórtex','Edite meu vídeo e identifique as pausas de fala da transcrição anexada. Em até 70 palavras, indique o tempo que posso economizar e o intervalo de corte.'],
    ['HyperFrames','Crie uma animação tipográfica vertical de 6 segundos em MP4 para divulgar o kit de cultivo de ervas na varanda. Use duas cenas, verde escuro e creme, sem áudio e sem publicar.']
  ];
  const folder=path.resolve(__dirname,'../expansao');
  fs.mkdirSync(folder,{recursive:true});
  const runs=[],errors=[];
  let server,browser,page;
  async function ask([agent,message]){
    console.log('Iniciando',agent);
    const chat=page.locator('#mesa-codex');
    assert.equal(await chat.locator('#m-choice-0').inputValue(),'Automático');
    await chat.locator('.m-box textarea').fill(message);
    if(agent==='Vórtex'){
      await chat.locator('input[type=file]').first().setInputFiles({name:'fala.json',mimeType:'application/json',buffer:Buffer.from('[{"w":"Plante","t":0,"f":0.4},{"w":"agora","t":1.4,"f":2}]')});
      await chat.locator('.upload-list').getByText('fala.json').first().waitFor();
    }
    // Observe only the responses the real page already requests.
    const [reply]=await Promise.all([
      page.waitForResponse(async res=>{
        if(![origin+'/api/desk/send',origin+'/api/desk/run'].includes(res.url()))return false;
        if(!res.ok())return true;
        const data=await res.json();
        return data.message===message&&data.state!=='running';
      },{timeout:420000}),
      chat.locator('button[data-act=send]').click()
    ]);
    const run=await reply.json();
    assert.ok(reply.ok()&&run.state==='done',run.error||'O pedido não foi concluído.');
    const article=chat.locator('#r-'+run.id);
    await article.locator('.m-actions').first().waitFor();
    await article.locator('.m-live').waitFor({state:'detached'});
    assert((await article.locator('.m-ask').innerText()).includes(message));
    const tasks=run.tasks.filter(t=>t.agent!=='Mestre');
    const corrections=run.events.filter(event=>/^(?:Corrigindo|Revisando|Conferindo)/i.test(event.label));
    console.log('Pedido '+(runs.length+1)+' · '+run.model+' · '+run.effort+' · '+corrections.length+' conferência(s)');
    for(const task of tasks)console.log(task.agent+' · '+task.text.trim().replace(/\s+/g,' ').slice(0,240));
    assert.deepEqual(tasks.map(t=>t.agent),[agent]);
    assert.equal(run.model,'gpt-6.3-astra');assert.equal(run.effort,'ultra');
    assert((await article.locator('summary').first().textContent()).includes(agent));
    assert(tasks[0].text.trim());
    const tag=agent.split('/')[0];
    fs.writeFileSync(path.join(folder,tag+'.json'),JSON.stringify({agent,model:run.model,effort:run.effort,events:run.events.map(e=>e.label),answer:tasks[0].text},null,2));
    if(agent==='AIOX')assert.deepEqual(tasks[0].profiles,['architect','qa']);
    if(agent==='Vórtex'){
      assert.equal(tasks[0].cuts.savedSeconds,0.81);
      await article.locator('[data-act=cuts-open]').click();
      await chat.locator('dialog input[type=file]').waitFor({state:'attached'});
      await page.keyboard.press('Escape');
    }
    if(agent==='HyperFrames'){
      assert.equal(tasks[0].motion.duration,6);assert.equal(tasks[0].motion.format,'9:16');
      await article.locator('[data-act=motion-open]').click();
      const video=chat.locator('dialog video');
      await video.waitFor();
      await video.evaluate(async v=>{v.muted=true; await v.play();v.currentTime=1.45;await new Promise(r=>v.addEventListener('seeked',r,{once:true}));v.pause()});
      assert.equal(await video.evaluate(v=>v.videoWidth),1080);
      await page.screenshot({path:path.join(folder,'painel-video.png'),animations:'disabled'});
      await page.keyboard.press('Escape');
      const [file]=await Promise.all([page.waitForEvent('download'),article.locator('[data-act=motion-save]').click()]);
      await file.saveAs(path.join(folder,'Ervas.mp4'));
    }
    runs.push(run);
    await page.screenshot({path:path.join(folder,tag+'.png'),animations:'disabled'});
  }
  try{
    process.env.ORBITA_DATA_DIR=tmp;
    const device=require(path.join(bundle,'device.cjs'));
    server=spawn(process.execPath,['local-server.cjs'],{cwd:bundle,env,stdio:['ignore','pipe','inherit']});
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Não foi possível iniciar o pacote local.')})]);
    browser=await chromium.launch({headless:true,env,...(fs.existsSync(executable)?{executablePath:executable}:{channel:'chrome'})});
    page=await browser.newPage({viewport:{width:1480,height:1460}});
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+'/#local='+device.ticket());
    await navigate(page,'chat');
    await page.locator('#mesa-codex .m-link .ready').waitFor({state:'attached',timeout:45000});
    await page.locator('#m-choice-0').selectOption('Automático');
    for(const item of prompts){
      if(process.argv[2]&&process.argv[2]!==item[0])continue;
      if(runs.length)await page.locator('#mesa-codex .m-launch button[data-act=new]').first().click();
      await ask(item);
    }
    assert(runs.length>0);
    assert.deepEqual(errors,[]);
    console.log('Painel verificado',runs.length);
  }catch(error){
    console.log(errors);
    if(page&&!page.isClosed())await page.screenshot({path:screenshot,animations:'disabled'}).catch(()=>{});
    throw error;
  }finally{
    if(browser)await browser.close().catch(()=>{});
    if(server?.pid&&server.exitCode===null&&server.signalCode===null){
      const exit=once(server,'exit');
      server.kill();
      await exit;
    }
    fs.rmSync(tmp,{force:true,recursive:true});
  }
}
