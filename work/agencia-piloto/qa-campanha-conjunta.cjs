'use strict';
// An explicit opt-in for a single real request. Read-only mode reopens the same thread.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const executablePath=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out=path.resolve(__dirname,'../../outputs'),dir=path.join(out,'Orbita-Mare-Baixa'),origin='http://127.0.0.1:43817';
const {navigate}=require('./check-navigation.cjs');
const message="Mestre, crie uma campanha completa para a loja de roupas Nascente, coleção “Maré Baixa”. A peça principal é a camisa de linho cru de R$ 249. Use português do Brasil, sem descontos nem promessas inventadas. Deixe tudo no painel em rascunho, sem publicar nem agendar.\nDefina o posicionamento e a identidade visual em poucas linhas.\nEscreva um e-mail curto de lançamento com assunto e chamada para descobrir como usar a camisa.\nCrie um banner fotográfico horizontal 2:1 para a loja com uma modelo adulta vestindo a camisa à beira-mar em Recife. Foto editorial realista com luz da manhã, textura do linho e movimento natural à direita. À esquerda, escreva exatamente “Nascente” e “Maré Baixa”, sem outros textos.\nMonte um quiz de estilo com 4 perguntas e 3 perfis que recomendem maneiras diferentes de usar a camisa.\nCrie uma VSL interativa para esse quiz usando o banner, com um roteiro por perfil e sem checkout.\nMonte um funil de vendas de 5 etapas ligando a descoberta, o quiz, a apresentação, a compra e o pós-compra.\nPrepare um calendário de 3 postagens por dia às 9h, 14h e 19h por 7 dias no Instagram e Facebook com legendas próprias por rede.\nAnalise como melhorar o agente que criou o banner e sugira um ajuste concreto para a próxima campanha em uma frase, sem alterar configurações.\nRevise a campanha completa e confira a coerência das peças com o pedido em até 4 linhas.";
const write=(name,text)=>fs.writeFileSync(path.join(dir,name),text);
const model='gpt-6.3-astra',effort='ultra';
const record=path.join(__dirname,'../qa-conjunto-id.json');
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
    if(process.env.ORBITA_PEDIDO_UNICO==='1'){
      assert(!fs.existsSync(record),'Já foi enviado');
      await l('#mesa-codex [data-act=new]').click();
      assert.equal(await l('#m-choice-0').inputValue(),'Automático');
      await l('#m-choice-1').selectOption(model);
      await l('#m-choice-2').selectOption(effort);
      await l('.m-box textarea').fill(message);
      assert.equal(await p.locator('.m-log article').count(),0);
      assert.equal(await p.locator('.m-list button[title^="Mestre, crie uma campanha completa para a loja de roupas Nascente"]').count(),0);
      const [reply]=await Promise.all([p.waitForResponse(r=>r.url()===origin+'/api/desk/send'),l('#mesa-codex [data-act=send]').click()]);
      const d=await reply.json();
      assert.ok(reply.ok(),d.error||'Falha no envio');
      fs.writeFileSync(record,JSON.stringify({id:d.id,chat:d.chat}),{mode:0o600,flag:'wx'});
      assert.equal(d.message,message);assert.equal(sends,1);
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
    assert.equal(await p.locator('.m-log article').count(),1);
    await p.mouse.move(1,1);
    console.log('Rota',await row.locator('summary').first().innerText());
    assert.equal(await row.locator('.m-answer').count(),run.tasks.length-1);
    for(const t of run.tasks.slice(1)){
      assert.equal(t.state,'done');assert.equal(t.model,model);assert.equal(t.effort,effort);
      assert.ok(run.events.some(e=>e.label==='Enviou para '+t.agent));
    }
    const verify=require('./qa-campanha-entregas.cjs');
    await verify({run,p,row,dir,write,errors});
    assert.equal(sends,process.env.ORBITA_PEDIDO_UNICO==='1'?1:0);
  }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.replace(/#local=\S+/g,'#local=…').slice(0,550));process.exitCode=1});
