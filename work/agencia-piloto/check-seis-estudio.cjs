'use strict';
// Real panel checks, behind an explicit opt-in. Discard all data except the
// deliberately public test campaign, screenshots and check results.
const assert=require('node:assert/strict'),os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {navigate}=require('./check-navigation.cjs');
const out=path.resolve(__dirname,'../../outputs'),bundle=path.join(out,'Orbita-Mac');
const model='gpt-6.3-astra',effort='ultra';
async function check(agent){
  assert.ok(['Design','Otimizador'].includes(agent));
  const dir=path.join(out,'Orbita-Astra-6',agent);
  fs.mkdirSync(dir,{recursive:true});
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-seis-'));
  process.env.ORBITA_DATA_DIR=tmp;
  const device=require(path.join(bundle,'device.cjs'));
  const port=String(55000+Math.floor(Math.random()*900)),origin='http://127.0.0.1:'+port;
  const env=Object.fromEntries(['HOME','PATH','USER','LOGNAME','LANG','LC_ALL','SHELL','TMPDIR','CODEX_HOME'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
  Object.assign(env,{ORBITA_PORT:port,ORBITA_DATA_DIR:tmp,ORBITA_META_BROWSER:'0'});
  const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
  const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
  const server=spawn(process.execPath,['local-server.cjs'],{cwd:bundle,env,stdio:['ignore','pipe','inherit']});
  let browser,page;
  const shot=name=>page.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});
  const errors=[];
  try{
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Erro ao iniciar painel de teste.')})]);
    browser=await chromium.launch({headless:true,executablePath,env});
    page=await browser.newPage({viewport:{width:1480,height:1100}});
    page.setDefaultTimeout(20000);
    page.on('pageerror',e=>errors.push(e.message));
    const get=selector=>page.locator(selector).first();
    const click=key=>get('#mesa-codex [data-act="'+key+'"]').click();
    await page.goto(origin+'/#local='+device.ticket());
    await navigate(page,'chat');
    await get('#mesa-codex .m-link .ready').waitFor({state:'attached',timeout:50000});
    await click('new');
    const area=get('.m-box textarea');
    if(agent==='Otimizador'){
      await click('learn');
      await get('[data-ot-agent="Design"]').click();
      await get('.ot-research').click();
      await page.waitForFunction(()=>document.querySelector('.m-box textarea')?.value.includes('Otimizador'));
      assert.equal(await get('#m-choice-0').inputValue(),'Otimizador');
    }else{
      await get('#m-choice-0').selectOption('Automático');
      await area.fill('Crie um banner horizontal panorâmico 2:1 para a loja de moda fictícia Nascente. Fotografia editorial realista de uma modelo brasileira adulta de camisa de linho cru, em movimento numa varanda à beira-mar em Recife. Modelo à direita, composição em plano médio, brisa nas mangas, luz natural da manhã, textura de pele e tecido. Na parede clara à esquerda, só o título “Nascente” em serifada elegante e o subtítulo “Linho de verão” em corpo menor, legíveis em verde profundo. Sem outras palavras, botões ou selos. Entregue o banner acabado em um arquivo de imagem.');
    }
    await get('#m-choice-1').selectOption(model);
    await get('#m-choice-2').selectOption(effort);
    const message=await area.inputValue();
    let last='';
    const result=page.waitForResponse(async res=>{
      if(![origin+'/api/desk/send',origin+'/api/desk/run'].includes(res.url()))return false;
      if(!res.ok())return true;
      const data=await res.json();
      const label=data.events?.at(-1)?.label;
      if(label&&label!==last){console.log(agent,label);last=label}
      return data.message===message&&data.state!=='running';
    },{timeout:740000});
    await click('send');
    const reply=await result;
    const run=await reply.json();
    const report={message,agent,model:run.model,effort:run.effort,state:run.state,events:run.events?.map(({agent,label,at})=>({agent,label,at})),error:run.error};
    const save=()=>fs.writeFileSync(path.join(dir,'teste.json'),JSON.stringify(report,null,2));
    save();
    assert.ok(reply.ok()&&run.state==='done',run.error||'Falha ao enviar');
    assert.equal(run.model,model);assert.equal(run.effort,effort);
    const row=get('#r-'+run.id);
    await row.locator('.m-actions').first().waitFor();
    await row.locator('.m-live').waitFor({state:'detached'});
    assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre',agent]);
    const t=run.tasks.at(-1);
    assert.equal(t.state,'done');assert.equal(t.model,model);assert.equal(t.effort,effort);
    assert.ok((await row.locator('summary').first().innerText()).includes(agent));
    assert.ok(run.events.some(e=>e.label==='Enviou para '+agent));
    report.text=t.text;
    await page.mouse.move(1,1);
    if(agent==='Design'){
      assert.equal(t.kind,'image');assert.equal(t.images.length,1);
      assert.ok(run.events.some(e=>e.label==='Gerando imagem'));
      const img=row.locator('figure img').first();
      await img.scrollIntoViewIfNeeded();
      await img.evaluate(e=>e.decode());
      const size=await img.evaluate(e=>[e.naturalWidth,e.naturalHeight]);
      console.log('Arte',size);
      report.size=size;
      await shot('Painel');
      const [download]=await Promise.all([page.waitForEvent('download'),row.locator('button[data-act=download]').first().click()]);
      const ext=path.extname(download.suggestedFilename());
      assert.match(ext,/^\.(png|jpeg|webp|jpg)$/i);
      const destination=path.join(dir,'Nascente'+ext);
      await download.saveAs(destination);
      const bytes=fs.readFileSync(destination);
      const src=await img.getAttribute('src');
      assert.ok(bytes.length>50000);
      assert.equal(Buffer.compare(bytes,Buffer.from(src.split(',')[1],'base64')),0);
      report.bytes=bytes.length;
      save();
      assert.ok(size[0]>size[1]&&size[0]>=1024);
      await row.locator('[data-act=zoom]').click();
      await get('.m-full').evaluate(e=>e.decode());
      await click('close');
      await page.reload();await navigate(page,'chat');await img.waitFor();
      await img.evaluate(e=>e.decode());
      assert.equal(await img.getAttribute('src'),src);
      report.reloaded=true;
    }else{
      assert.ok(t.improvement);
      assert.ok(run.events.some(e=>e.label==='Pesquisando na web'));
      assert.ok(run.events.some(e=>e.label==='Pesquisa concluída'));
      await row.locator('summary').first().click();await shot('Painel');
      await row.locator('[data-act=learn]').click();
      const rule=get('.ot-rule');
      await rule.waitFor();
      const source=await rule.locator('.ot-source').getAttribute('href');
      assert.ok(source.startsWith('https://'));
      assert.equal(await rule.getAttribute('data-state'),'suggested');
      assert.equal(await rule.locator('strong').first().innerText(),'Design');
      report.source=source;report.rule=await rule.locator('.ot-copy').innerText();save();
      console.log('Sugestão',report.rule,source);
      await shot('Sugestao');
      await rule.locator('.ot-activate').click();await rule.locator('.ot-pause').waitFor();
      await rule.locator('.ot-pause').click();await rule.locator('.ot-activate').waitFor();
      assert.equal(await rule.getAttribute('data-state'),'paused');
      await page.reload();await navigate(page,'chat');await click('learn');
      await rule.waitFor();assert.equal(await rule.getAttribute('data-state'),'paused');
      report.reloaded=true;
    }
    assert.deepEqual(errors,[]);report.passed=true;save();
    console.log(agent,'OK',model,effort);
  }catch(error){
    if(page&&!page.isClosed())await shot('Falha').catch(()=>{});
    throw error;
  }finally{
    if(browser)await browser.close();
    if(server.pid&&server.exitCode===null&&server.signalCode===null){const ended=once(server,'exit');server.kill();await ended}
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
if(process.env.ORBITA_LIVE_CODEX==='1')check(process.argv[2]).catch(e=>{console.error(e.stack.replace(/#local=\S+/g,'#local=…').slice(0,980));process.exitCode=1});
