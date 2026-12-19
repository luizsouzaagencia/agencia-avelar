'use strict';
// An explicit opt-in for a single real request. Read-only mode reopens the same thread.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const topic='vsl-casais',message=require('./qa-vsl-pedido.cjs');
const source=require('../qa-funil-relacionamento.json');
const previous=require('../qa-funil-relacionamento-dados.json');
const out=path.resolve(__dirname,'../../outputs'),dir=path.join(out,'Orbita-VSL-Relacionamento'),origin='http://127.0.0.1:43817';
const {navigate}=require('./check-navigation.cjs');
const write=(name,text)=>fs.writeFileSync(path.join(dir,name),text);
const model='gpt-6.3-astra',effort='ultra';
const record=path.join(__dirname,'../qa-funil-'+topic+'.json');
(async()=>{
  fs.mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath});
  const errors=[];
  try{
    const p=await browser.newPage({viewport:{width:1460,height:1150},reducedMotion:'reduce'});
    p.on('pageerror',e=>errors.push(e.name));
    p.setDefaultTimeout(15000);
    const l=selector=>p.locator(selector).first();
    await p.goto(origin+'/#local='+require(path.join(out,'Orbita-Mac/device.cjs')).ticket());
    await navigate(p,'chat');await l('#mesa-codex .m-link .ready').waitFor({state:'attached',timeout:45000});
    let sends=0,latest='',n=0,run;
    p.on('request',r=>{if(r.url()===origin+'/api/desk/send')sends++});
    const summarize=data=>{
      if(data?.message!==message)return;
      run=data;
      const label=data.events.at(-1)?.label;
      const key=data.tasks.map(t=>t.agent+':'+t.state).join()+' '+label;
      if(key!==latest){
        latest=key;
        console.log(new Date().toLocaleTimeString('pt-BR'),data.tasks.filter(t=>t.state==='done').length,'prontos,',data.tasks.find(t=>t.state==='running')?.agent||data.state,label);
        if(data.tasks.length>1&&!n++)console.log(data.tasks.map(t=>t.agent).join(' → '));
        write('verificacao.json',JSON.stringify({message,agent:data.agent,model:data.model,effort:data.effort,state:data.state,events:data.events.map(({agent,label,at})=>({agent,label,at})),tasks:data.tasks.map(({agent,model,effort,state,images,kind})=>({agent,model,effort,state,kind,images:images.length}))},null,2));
      }
    };
    p.on('response',async res=>{
      if(![origin+'/api/desk/send',origin+'/api/desk/run',origin+'/api/desk/history'].includes(res.url())||!res.ok())return;
      try{const d=await res.json();summarize(d.runs?.find(t=>t.message===message)||d)}catch{}
    });
    if(process.env.ORBITA_TESTE_VSL===topic){
      assert(!fs.existsSync(record),'Já foi enviado');
      const tasks=require(path.join(out,'Orbita-Mac/mestre.cjs')).plan({message,agent:'Automático',lastAgent:'Funil',previousRequest:require('./qa-funis-pedidos.cjs').relacionamento}).tasks;
      assert.deepEqual(tasks.map(t=>t.agent),['VSL','Funil']);
      assert.equal(require('./vsl.cjs').spec(tasks[0].segment||message,previous.quiz).keep,previous.quiz);
      assert.ok(require('./funil.cjs').spec(tasks[1].segment||message));
      await l('.m-list button[data-id="'+source.chat+'"]').click();
      await l('#r-'+source.id+' .orb-quiz').waitFor();
      await l('#m-choice-0').selectOption('Automático');
      assert.equal(await l('#m-choice-0').inputValue(),'Automático');
      await l('#m-choice-1').selectOption(model);
      await l('#m-choice-2').selectOption(effort);
      await l('.m-box textarea').fill(message);
      assert.equal(await p.locator('.m-log article').count(),1);
      const [reply]=await Promise.all([p.waitForResponse(r=>r.url()===origin+'/api/desk/send'),l('#mesa-codex [data-act=send]').click()]);
      const d=await reply.json();
      assert.ok(reply.ok(),d.error||'Falha no envio');
      fs.writeFileSync(record,JSON.stringify({id:d.id,chat:d.chat}),{mode:0o600,flag:'wx'});
      assert.equal(d.chat,source.chat);assert.equal(d.message,message);assert.equal(sends,1);
    }else{
      const {chat}=JSON.parse(fs.readFileSync(record));
      await l('.m-list button[data-id="'+chat+'"]').click();
    }
    const {id}=JSON.parse(fs.readFileSync(record));
    for(let i=0;i<765&&(!run||run.state==='running');i++)await p.waitForTimeout(1000);
    assert.ok(run&&run.id===id,'Não encontrou o pedido');
    assert.equal(run.state,'done',run.error||run.state);
    assert.equal(run.agent,'Automático');assert.equal(run.model,model);assert.equal(run.effort,effort);
    assert.ok(sends<=1);
    const row=l('#r-'+run.id);
    await row.locator('.m-live').waitFor({state:'detached'});
    assert.equal(await p.locator('.m-log article').count(),2);
    await p.mouse.move(1,1);
    console.log('Rota',await row.locator('summary').first().innerText());
    assert.equal(await row.locator('.m-answer').count(),run.tasks.length-1);
    for(const t of run.tasks.slice(1)){
      assert.equal(t.state,'done');assert.equal(t.model,model);assert.equal(t.effort,effort);
      assert.ok(run.events.some(e=>e.label==='Enviou para '+t.agent));
    }
    assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','VSL','Funil']);
    const quiz=run.tasks[1].quiz, funnel=run.tasks[2].funnel;
    assert.ok(quiz?.vsl&&funnel);const {vsl,...original}=quiz;assert.deepEqual(original,previous.quiz);
    fs.writeFileSync(path.join(__dirname,'../qa-funil-'+topic+'-dados.json'),JSON.stringify({quiz,funnel},null,2));
    console.log(topic,run.chat,quiz.title,quiz.questions.length,quiz.profiles.length,funnel.steps.map(s=>s.name),funnel.economics.price);
    const download=async(name,selector)=>{
      const block=row.locator('.m-answer').filter({has:row.page().locator(selector)}).first();
      const [file]=await Promise.all([p.waitForEvent('download'),block.locator('[data-act=quiz-save]').click()]);
      await file.saveAs(path.join(dir,name+'.html'));
    };
    await download('VSL','.orb-vsl');
    await download('Funil','.orb-funil');
    assert.deepEqual(errors,[]);
    assert.equal(sends,process.env.ORBITA_TESTE_VSL===topic?1:0);
  }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.replace(/#local=\S+/g,'#local=…').slice(0,550));process.exitCode=1});
