'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const os=require('node:os'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {chromium}=require(fs.existsSync(local)?local:'playwright');
const shell=path.join(os.homedir(),'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const quiz={mode:'perfil',title:'Estilo',intro:'Escolha seu estilo',profiles:[
  {name:'Urbano',description:'Alfaiataria'},{name:'Praia',description:'Linho'},{name:'Esporte',description:'Conforto'}
],questions:[{text:'Qual ambiente?',options:['Rua','Campo','Mar'],keys:[1,3,2]}]};
const step=(name,copy,yes)=>({name,yes,no:null,copy,metric:'Compras',objective:'Conhecer'});
const funnel={title:'Moda',strategy:'Apenas para o lojista',steps:[
  step('Teste','Qual seu estilo?',2),step('Resultado','Confira seu perfil',3),
  step('Oferta principal · Guia de tecidos','Escolha o tecido para o dia a dia.',4),step('Oferta adicional','Oferta interna',null)
],economics:{price:47.5,cost:18,extras:[]}};

async function browserFor(t){
  const browser=await chromium.launch({headless:true,...(fs.existsSync(shell)?{executablePath:shell}:{})});
  t.after(()=>browser.close());
  return browser;
}

test('Quiz · oferta informada, sem assumir etapa fixa ou vazar os detalhes do funil',async t=>{
  const browser=await browserFor(t);
  const page=await browser.newPage({offline:true});
  await page.addScriptTag({path:path.join(__dirname,'quiz.js')});
  const check=(q,f)=>page.evaluate(([a,b])=>window.OrbitaQuiz.withOffer(a,b),[q,f]);
  for(const q of [{...quiz,vsl:{}},{...quiz,mode:'conhecimento'}])assert.deepEqual(await check(q,funnel),q);
  for(const steps of [[],[step('Comprar','não usar',null)],[step('Oferta adicional','não usar',null)],
        [step('Oferta','A',2),step('Oferta','B',null)]]){
    assert.deepEqual(await check(quiz,{...funnel,steps}),quiz);
  }
  assert.deepEqual(await check(quiz),quiz);
  for(const name of ['Oferta','Oferta principal','Oferta principal · Guia de tecidos']){
    const q=await check(quiz,{...funnel,steps:[step(name,'Oferta escolhida',2),step('Saída','Obrigado',null)]});
    assert.deepEqual(q.offer,{name,copy:'Oferta escolhida',price:47.5});
  }
});

test('Quiz · oferta chega ao final sem perder respostas e funciona offline por perfil',async t=>{
  const browser=await browserFor(t);
  const page=await browser.newPage({offline:true});
  const errors=[];
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  const css=fs.readFileSync(path.join(__dirname,'quiz.css'),'utf8');
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:
    '<style id="orbita-quiz-styles">'+css+'</style><div id="view-chat"><div id="chat-layout"></div></div>'+
    '<div id="view-catalog"><div class="view-head"></div></div><div id="view-instagram"><div class="view-head"></div></div>'}));
  await page.goto('http://localhost/');
  for(const name of ['quiz','funil','mesa'])await page.addScriptTag({path:path.join(__dirname,name+'.js')});
  await page.evaluate(({quiz,funnel})=>{
    window.AgencyFiles={mount:()=>({snapshot:()=>[],clear(){},busy:()=>false})};
    window.OrbitaOffers={libraryChoice:'<label><input type="checkbox" data-open-library></label>',mount:()=>({})};
    window.OrbitaMac={create:()=>({})};
    const task=(agent,extra={})=>({agent,state:'done',text:agent,images:[],...extra});
    const run={chat:'conversa',id:'teste',state:'running',rev:1,message:'Crie um funil de quiz',files:[],events:[{agent:'Mestre',label:'Criando',at:0}],
      tasks:[task('Mestre',{text:''}),task('Quiz',{quiz}),task('Funil',{state:'running',text:''})]};
    const chats=[{id:run.chat,active:true,title:'Campanha'}];
    window.fetch=async url=>{
      const op=url.split('/').pop();
      if(op==='run')await new Promise(resolve=>{window.finish=()=>{
        run.rev++;run.tasks[2]=task('Funil',{funnel});run.state='done';chats[0].active=false;resolve();
      }});
      return Response.json(({status:{ready:true,models:[],chats},history:{runs:[run]},run,list:{chats},learning:{feedback:[]}})[op]);
    };
    window.OrbitaDesk.mount({account:{id:'qa'},activity(){},switchView(){},context:()=>({})});
  },{quiz,funnel});
  const play=async(p,i)=>{
    await p.locator('.q-option').nth(quiz.questions[0].keys.indexOf(i+1)).click();
    await p.locator('.q-next').click();
    assert.equal(await p.locator('.q-title').textContent(),quiz.profiles[i].name);
  };
  const offer=async(p,i)=>{
    assert.ok((await p.locator('.q-invite').innerText()).includes(quiz.profiles[i].name));
    await p.getByRole('button',{name:'Ver oferta'}).click();
    assert.equal(await p.locator('.q-offer .q-title').textContent(),funnel.steps[2].name);
    assert.equal(await p.locator('.q-offer-copy').textContent(),funnel.steps[2].copy);
    assert.match(await p.locator('.q-price').innerText(),/R\$\s*47,50/);
    assert.equal(await p.locator('.q-offer a, .q-offer form').count(),0);
    assert.ok(await p.locator('.orb-quiz').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await p.locator('.q-decline').click();
    assert.equal(await p.locator('.q-title').textContent(),quiz.profiles[i].name);
    await p.locator('.q-view-offer').click();
    for(const choice of ['accept','refuse']){
      assert.match(await p.locator('.q-label').innerText(),/Simulação da oferta/);
      assert.match(await p.locator('.q-offer .q-help').innerText(),/Não há compra nem cobrança/);
      assert.ok(await p.locator('.orb-quiz').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      await p.locator('.q-'+choice).click();
      assert.match(await p.locator('.q-label').innerText(),/Simulação concluída/);
      assert.match(await p.locator('.q-finish .q-title').innerText(),choice==='accept'?/aceitar/:/recusar/);
      assert.match(await p.locator('.q-finish .q-description').innerText(),/Nenhuma compra ou cobrança/);
      assert.equal(await p.locator('.q-restart').innerText(),'Refazer quiz');
      assert.equal(await p.locator('.orb-quiz a, .orb-quiz form').count(),0);
      assert.ok(await p.locator('.orb-quiz').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      if(choice==='accept')await p.locator('.q-revisit').click();
    }
  };
  await page.locator('.q-next').click();
  await play(page,2);
  assert.equal(await page.locator('.q-invite').count(),0);
  await page.locator('.q-review summary').click();
  await page.waitForFunction(()=>typeof window.finish==='function');
  await page.evaluate(()=>window.finish());
  await page.locator('.q-invite').waitFor();
  assert.equal(await page.locator('.q-review[open]').count(),1);
  await offer(page,2);
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('.orb-quiz + .m-quiz-foot button').click()]);
  const saved=await file.path();
  const text=fs.readFileSync(saved,'utf8');
  assert.doesNotMatch(text,/Apenas para o lojista|Oferta interna|economics/);
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-quiz-oferta-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const html=path.join(folder,'Quiz.html');fs.writeFileSync(html,text);
  const offline=await browser.newPage({offline:true,viewport:{width:320,height:690}});
  offline.on('pageerror',e=>errors.push(e.message));
  offline.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('Rede externa')});
  offline.setDefaultTimeout(4500);
  await offline.goto(pathToFileURL(html).href);
  await offline.locator('.q-next').click();
  for(const i of [0,1,2]){
    assert.ok(await offline.locator('.q-next').isDisabled());
    await play(offline,i);
    await offer(offline,i);
    await offline.locator('.q-next').click();
  }
  assert.deepEqual(errors,[]);
});

test('Quiz · transforma as chamadas em botões e não repete o preço do texto',async t=>{
  const browser=await browserFor(t);
  const p=await browser.newPage({offline:true});
  p.setDefaultTimeout(4000);
  await p.addScriptTag({path:path.join(__dirname,'quiz.js')});
  for(const [copy,yes,no,inline] of [
    ['Leve o guia por R$ 47,50.\n\nSimular compra\n\nNão quero','Simular compra','Não quero',true],
    ['Receba o guia.\n\nQuero o guia','Quero o guia','Recusar oferta',false],
    ['Quero o guia é uma frase dentro do texto.','Aceitar oferta','Recusar oferta',false],
    ['Uma opção adicional custa R$ 7,50.','Aceitar oferta','Recusar oferta',false]
  ]){
    await p.evaluate(q=>window.OrbitaQuiz.play(document.body,q),{...quiz,offer:{name:'Oferta',price:47.5,copy}});
    await p.locator('.q-next').click();await p.locator('.q-option').first().click();
    await p.locator('.q-next').click();await p.locator('.q-view-offer').click();
    assert.equal(await p.locator('.q-accept').textContent(),yes);
    assert.equal(await p.locator('.q-refuse').textContent(),no);
    assert.equal(await p.locator('.q-offer-copy').textContent(),copy.split('\n')[0]);
    assert.equal(await p.locator('.q-price.q-inline').count(),Number(inline));
    assert.equal((await p.locator('body').innerText()).match(/R\$\s*47,50/g)?.length,1);
  }
});

test('VSL · usa somente a confirmação de teste ligada ao aceite da oferta no mesmo funil',async t=>{
  const browser=await browserFor(t);
  const p=await browser.newPage({offline:true});
  await p.addScriptTag({path:path.join(__dirname,'quiz.js')});
  const a={...quiz,vsl:{paths:[['a'],['b'],['c']],checkout:null}};
  const end=step('Confirmação simulada','Exemplo depois do aceite.',null);
  const before=step('Oferta','Conhecer a seleção.',4);
  const check=(s,video=a)=>p.evaluate(([model,plan])=>window.OrbitaQuiz.withOffer(model,plan),
    [video,{...funnel,steps:[...funnel.steps.slice(0,2),...s]}]);
  const q=await check([before,end]);
  assert.deepEqual(q.offer,{name:'Oferta',copy:before.copy,price:47.5,confirmation:end.copy});
  assert.ok(!JSON.stringify(q.offer).includes('Compras'));
  for(const after of [{...end,yes:5},{...end,name:'Pós-compra'},{...end,name:'Oferta adicional'}]){
    const {offer}=await check([before,after]);
    assert.equal(offer.confirmation,undefined);
  }
  assert.equal((await check([{...before,yes:null,no:4},end])).offer.confirmation,undefined);
  assert.equal((await check([before,end],{...a,vsl:{...a.vsl,checkout:'https://exemplo.invalid/'}})).offer,undefined);
});
