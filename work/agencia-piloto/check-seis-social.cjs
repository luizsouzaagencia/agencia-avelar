'use strict';

// Opt in to a real Social Media request through the packaged Mac application.
// The application starts with an empty, disposable profile and uses the Mac's
// existing Codex sign-in. No API keys, integration credentials or fixtures.
if(process.env.ORBITA_LIVE_CODEX==='1')main().catch(error=>{
  console.error(String(error.stack).replace(/#local=\S+/g,'#local=…'));
  process.exitCode=1;
});

async function main(){
  const assert=require('node:assert/strict'),os=require('node:os'),path=require('node:path'),fs=require('node:fs');
  const {once}=require('node:events'),{spawn}=require('node:child_process');
  const {navigate}=require('./check-navigation.cjs');
  const out=path.resolve(__dirname,'../../outputs'),bundle=path.join(out,'Orbita-Mac');
  const dir=path.join(out,'Orbita-Astra-6','Social');
  fs.mkdirSync(dir,{recursive:true});
  const screenshot=path.join(dir,'Erro.png');
  const playwright=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const {chromium}=require(fs.existsSync(playwright)?playwright:'playwright');
  const executable=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-seis-social-'));
  const port=String(57200+Math.floor(Math.random()*900)),origin='http://127.0.0.1:'+port;
  const allowed=['HOME','PATH','USER','LOGNAME','LANG','LC_ALL','SHELL','TMPDIR','CODEX_HOME'];
  const env=Object.fromEntries(allowed.filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
  Object.assign(env,{ORBITA_PORT:port,ORBITA_DATA_DIR:tmp,ORBITA_META_BROWSER:'0'});
  const prompts=['Planeje três postagens por dia durante 7 dias no Instagram e no Facebook, às 9h, 14h e 19h de Recife, para a coleção de linho da marca fictícia Nascente. Varie os temas e escreva legendas curtas, próprias para cada rede. Apenas rascunhos para revisão. Sem publicar ou agendar.'];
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
    page=await browser.newPage({viewport:{width:1480,height:1060}});
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+'/#local='+device.ticket());
    await navigate(page,'chat');
    await page.locator('#mesa-codex .m-link .ready').waitFor({state:'attached',timeout:45000});
    await page.locator('#m-choice-0').selectOption('Automático');
    const model='gpt-6.3-astra',effort='ultra';
    await page.locator('#m-choice-1').selectOption(model);
    await page.locator('#m-choice-2').selectOption(effort);
    await ask(prompts[0]);
    const {run,tasks,route}=runs[0],t=tasks[0],cal=t.calendar;
    const take=name=>page.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});
    await page.mouse.move(1,1);
    await page.locator('#r-'+run.id+' summary').first().click();
    await take('Chat');
    assert.equal(run.agent,'Automático');
    assert.match(route,/Mestre.*Social Media/);
    assert.deepEqual(tasks.map(t=>t.agent),['Social Media']);
    assert.equal(run.model,model);assert.equal(run.effort,effort);
    assert.equal(t.state,'done');assert.equal(t.model,model);assert.equal(t.effort,effort);
    assert.ok(run.events.some(e=>e.label==='Enviou para Social Media'));
    assert.deepEqual(cal.channels,['instagram','facebook']);
    assert.equal(cal.recurring,undefined);
    assert.equal(cal.days,7);assert.equal(cal.perDay,3);assert.equal(cal.posts.length,21);
    const times=['09:00','14:00','19:00'];
    assert.deepEqual(cal.times,times);
    const key=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    const ids=new Set(cal.posts.map(p=>key(p.title))),captions=new Set();
    assert.equal(ids.size,21);
    const open=async()=>{
      await page.locator('#r-'+run.id+' [data-act=calendar]').click();
      await page.locator('.ag-post:visible').first().waitFor();
      assert.equal(await page.locator('.ag-post').count(),21);
      assert.equal(await page.locator('[data-act=ag-schedule]').count(),0);
    };
    await open();
    for(let day=1;day<=7;day++){
      const list=page.locator('.ag-post:visible');
      assert.equal(await list.count(),3);
      assert.equal(await page.locator('.ag-day').inputValue(),String(day));
      for(let j=0;j<3;j++){
        const p=cal.posts[3*(day-1)+j],row=list.nth(j);
        assert.equal(p.day,day);assert.equal(p.time,times[j]);
        assert.equal(await row.locator('time').innerText(),times[j]);
        assert.equal(await row.locator('input[name=time]').inputValue(),times[j]);
        assert.equal(await row.locator('summary strong').textContent(),p.title);
        for(const net of cal.channels){
          const text=await row.locator('textarea[name='+net+']').inputValue();
          assert.ok(text.trim());assert.equal(text,p.channels[net]);captions.add(key(text));
        }
      }
      if(day===1||day===7){
        await list.first().locator('summary').click();
        await take('Dia-'+day);
      }
      if(day!==7)await page.locator('[data-act=ag-next]').click();
    }
    const dl=page.waitForEvent('download');
    await page.locator('[data-act=ag-csv]').click();
    const csv=path.join(dir,'Nascente.csv');
    await (await dl).saveAs(csv);
    const content=fs.readFileSync(csv,'utf8');
    assert.ok(content.includes('09:00')&&content.includes('14:00')&&content.includes('19:00'));
    await page.reload();
    await page.locator('.m-link .ready').first().waitFor();
    await open();
    assert.equal(await page.locator('.ag-post textarea[name=instagram]').last().inputValue(),cal.posts.at(-1).channels.instagram);
    assert.deepEqual(errors,[]);
    console.log('Rascunho validado no painel',t.agent,t.model,t.effort,'·',ids.size,'pautas e',captions.size,'legendas distintas. CSV e recarga OK.');
    assert.equal(captions.size,42);
    fs.writeFileSync(path.join(dir,'Verificacao.json'),JSON.stringify({data:new Date().toISOString(),pedido:prompts[0],agente:t.agent,modelo:t.model,nivel:t.effort,rota:route,concluido:t.state,horarios:times,pautas:ids.size,legendasDistintas:captions.size,modo:'Rascunho local sem contas de redes sociais conectadas',recarga:true,csv:true},null,2));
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
