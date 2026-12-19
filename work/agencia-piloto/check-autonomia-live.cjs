'use strict';

// Opt in to three real chat requests through the packaged Mac application.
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
  const screenshot=path.join(out,'Orbita-Agentes-Autonomia.png');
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
    'Defina o posicionamento da marca fictícia Brisa de Linho em uma frase e escreva 2 legendas de até 8 palavras cada, sem emojis nem hashtags.',
    'Faz mais três.',
    'Melhora o anterior, mantendo as três legendas com até 6 palavras cada.'
  ];
  const runs=[],errors=[];
  let server,browser,page;
  async function ask(message){
    const chat=page.locator('#mesa-codex');
    assert.equal(await chat.locator('#m-choice-0').inputValue(),'Automático');
    await chat.locator('.m-box textarea').fill(message);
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
    assert.equal(await article.locator('.m-ask').innerText(),message);
    const tasks=run.tasks.filter(t=>t.agent!=='Mestre');
    const corrections=run.events.filter(event=>/^(?:Corrigindo|Revisando|Conferindo)/i.test(event.label));
    console.log('Pedido '+(runs.length+1)+' · '+run.model+' · '+run.effort+' · '+corrections.length+' conferência(s)');
    for(const task of tasks)console.log(task.agent+' · '+task.text.trim().replace(/\s+/g,' ').slice(0,240));
    runs.push({run,tasks,route:await article.locator('summary').first().textContent(),docs:await article.locator('.m-answer .m-doc').allInnerTexts()});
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
    for(const message of prompts)await ask(message);
    await page.mouse.move(1,1);
    const overflow=await page.locator('.m-thread').evaluate(el=>el.scrollHeight-el.clientHeight);
    if(overflow>0)await page.setViewportSize({width:1480,height:Math.min(2400,1460+overflow+20)});
    await page.screenshot({path:screenshot,animations:'disabled'});
    assert.equal(await page.locator('#mesa-codex .m-log article').count(),3);
    assert.equal(new Set(runs.map(x=>x.run.chat)).size,1,'Os pedidos devem usar a mesma conversa.');
    assert.deepEqual(errors,[]);
    for(const [i,{run,tasks,route,docs}] of runs.entries()){
      const expected=i===0?['Marca','Copy']:['Copy'];
      assert.equal(run.agent,'Automático');
      assert.deepEqual(tasks.map(t=>t.agent),expected);
      assert.equal(docs.length,expected.length);
      for(const [index,t] of tasks.entries()){
        assert.ok(route.includes(t.agent)&&t.state==='done'&&t.text.trim()&&docs[index].trim(),'Faltou a entrega de '+t.agent);
        assert.ok(t.model&&t.effort,'A entrega precisa ter sido executada pelo Codex.');
      }
      if(i===0){
        const brand=tasks[0].text.replace(/^\s*(?:\*\*)?posicionamento[^:\n]*[:\n]\s*/i,'').trim();
        assert.ok(brand&&Array.from(new Intl.Segmenter('pt',{granularity:'sentence'}).segment(brand)).length===1,'Posicionamento em uma frase.');
      }
      const copy=tasks.at(-1).text;
      const message=(i===1?'Mais ':'Escreva ')+(i===0?'2':'3')+' legendas de até '+(i===2?'6':'8')+' palavras cada, sem emojis nem hashtags.';
      const issues=inspect({agent:'Copy',message,text:copy,previousText:runs[i-1]?.tasks.at(-1).text,followup:i>0});
      assert.deepEqual(issues,[],'Pedido '+(i+1)+' · '+issues.join(' '));
      if(i>0)assert.notEqual(copy.trim(),runs[i-1].tasks.at(-1).text.trim(),'O especialista repetiu a entrega anterior.');
    }
    console.log('Autonomia verificada · Marca e Copy → Copy → Copy · '+screenshot);
  }catch(error){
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
