'use strict';

// Default is an isolated browser fixture. --online submits one research request to the deployed UI.
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {navigate,signOut}=require('../agencia-piloto/check-navigation.cjs');
const {status,question,fixtures,actualModel}=require('./check-openai-direta.cjs');
let chromium;
try {({chromium}=require('playwright'));} catch {({chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));}
const online=process.argv[2]==='--online';
assert.deepEqual(process.argv.slice(2),online?['--online']:[]);
const base=online?'https://orbita-estudio.vercel.app':'http://127.0.0.1:44939';
const html=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),online?'orbita-indicador-producao-':'orbita-indicador-local-'));
const stages={chat:['Orquestrador','Pensando…'],compose:['Copy','Escrevendo…'],design:['Design','Criando…'],research:['Oráculo','Pesquisando…']};
function box(selector) {
  const el=document.querySelector(selector),r=el.getBoundingClientRect();
  const center=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  const thread=document.querySelector('#thread');
  return {inViewport:r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1&&r.height>0,
    unobstructed:!!center&&el.contains(center),coveredBy:center?.id||center?.className,top:Math.round(r.top),bottom:Math.round(r.bottom),
    threadEnd:Math.round(thread.getBoundingClientRect().bottom),scroll:thread.scrollTop,height:thread.scrollHeight,visible:thread.clientHeight};
}
function barrier(){let close;const wait=new Promise(resolve=>{close=resolve;});return {wait,close};}
async function run(browser,width) {
  const isMobile=width<600;
  const ctx=await browser.newContext({viewport:{width,height:isMobile?844:900},hasTouch:isMobile,isMobile,reducedMotion:'reduce'});
  const page=await ctx.newPage();page.setDefaultTimeout(online?15000:6500);
  const captures=[],calls=[],errors=[];
  const gates=new Map(),arrivals=new Map(),receipts=[];
  let logged=false,sendAt=0;
  const identity={id:'capture-'+width,name:'Teste de progresso',email:'qa-atividade-'+crypto.randomUUID()+'@example.com'};
  const pwd=crypto.randomBytes(24).toString('base64url');
  const report={width,mode:online?'produção':'fixture',calls,captures,errors};
  const save=()=>fs.writeFileSync(path.join(dir,'resultado-'+width+'.json'),JSON.stringify(report,null,2));
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{
    const action=new URL(req.url()).pathname.slice(5);
    if(Object.hasOwn(stages,action))calls.push({action,t:Date.now()-sendAt});
  });
  page.on('response',response=>{
    const action=new URL(response.url()).pathname.slice(5);
    if(!Object.hasOwn(stages,action))return;
    const entry=calls.findLast(call=>call.action===action);
    receipts.push(response.json().then(result=>{
      entry.status=response.status();entry.ms=Date.now()-sendAt-entry.t;entry.model=result.model;
      if(result.error)entry.error=result.error;
    }).catch(e=>errors.push(e.message)));
  });
  if(!online)await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==base)return route.abort();
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
    if(url.pathname==='/api/account')return route.fulfill({json:{account:identity}});
    if(url.pathname==='/api/status')return route.fulfill({json:{service:'orbita-local',provider:'openai',ready:true,accountRequired:true,authenticated:true,model:'fixture'}});
    const action=url.pathname.slice(5);
    if(!Object.hasOwn(stages,action))return route.abort();
    const gate=barrier();gates.set(action,gate);arrivals.get(action)?.close();
    await gate.wait;
    const data=req.postDataJSON();
    let result;
    if(action==='chat')result={action:/oráculo/i.test(data.message)?'research':'create',answer:'Pedido recebido.',brief:data.message,draftId:''};
    if(action==='compose')result={edits:data.drafts.map((draft,index)=>({index,headline:draft.heading,body:draft.copy,cta:draft.cta,slides:[]}))};
    if(action==='design')result={designs:data.drafts.map((_,index)=>({index,layout:'editorial',position:'centro',reason:'Texto centralizado para facilitar a leitura.'}))};
    if(action==='research')result={answer:'Imagens informativas pedem uma descrição [1].',sources:fixtures.slice(0,1)};
    await route.fulfill({json:{...result,model:'fixture'}}).catch(()=>{});
  });
  async function submit(prompt){
    await page.locator('#chat-input').fill(prompt);
    sendAt=Date.now();await page.locator('#send').click();
  }
  async function stage(action){
    const [role,label]=stages[action],indicator=page.locator('#chat-progress');
    if(!online && !gates.has(action)){
      const started=barrier();arrivals.set(action,started);
      let timer;
      try {await Promise.race([started.wait,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Endpoint não alcançado: '+action)),6500);})]);}
      finally {clearTimeout(timer);arrivals.delete(action);}
    }
    await indicator.locator('.chat-progress-label').getByText(label,{exact:true}).waitFor({timeout:online?155000:6500});
    assert.equal(await indicator.getAttribute('data-agent'),role);
    assert.equal(await indicator.getAttribute('role'),'status');
    assert.equal(await indicator.getAttribute('aria-live'),'polite');
    const cancel=page.getByRole('button',{name:'Interromper pedido',exact:true});
    assert.ok(await cancel.isEnabled() && await cancel.isVisible());
    assert.ok(await page.locator('#send').isDisabled());
    assert.equal(await page.locator('#messages #chat-progress').count(),0);
    const details=await indicator.locator('small').textContent();
    if(action!=='chat')assert.ok(details.includes(role),'Agente ausente nos detalhes do status.');
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const position=await page.evaluate(box,'#chat-progress'),stop=await page.evaluate(box,'#cancel-run');
    const image=path.join(dir,width+'-'+(captures.length+1)+'-'+action+'.png');
    await page.screenshot({path:image,animations:'disabled'});
    captures.push({action,label,role,details,position,stop,image});save();
    assert.ok(position.inViewport&&position.unobstructed,'Indicador fora de vista '+JSON.stringify(position));
    assert.ok(stop.inViewport&&stop.unobstructed,'Interromper fora de vista '+JSON.stringify(stop));
    if(!online){gates.get(action).close();gates.delete(action);}
    console.log(width+' px · '+label+' · '+role+' · botão e indicador dentro da janela');
  }
  async function ended(expected) {
    await page.locator('#chat-progress').waitFor({state:'hidden',timeout:online?155000:6500});
    assert.ok(await page.locator('#cancel-run').isHidden());
    assert.equal(await page.locator('#messages article').count(),expected);
    const persisted=await page.evaluate(()=>JSON.parse(localStorage.getItem('orbita-estudio-v1:'+window.OrbitaAccount.current().id)));
    assert.equal(persisted.messages.length,expected);
    assert.equal(persisted.messages.filter(m=>m.who==='user').length,expected/2);
    assert.equal(persisted.messages.filter(m=>m.who==='assistant').length,expected/2);
    assert.ok(!persisted.messages.some(m=>m.retry));
    return persisted;
  }
  try {
    const response=await page.goto(base);
    const markup=await response.text();
    report.sha1=crypto.createHash('sha1').update(markup).digest('hex');
    assert.ok(markup.includes('id="chat-progress"'));
    if(online){
      if(process.env.ORBITA_EXPECT_SHA1)assert.equal(report.sha1,process.env.ORBITA_EXPECT_SHA1);
      await page.locator('#account-switch').click();await page.locator('#account-name').fill(identity.name);
      await page.locator('#account-email').fill(identity.email);await page.locator('#account-password').fill(pwd);
      await page.locator('#account-submit').click();await page.locator('#orbita-shell').waitFor();logged=true;
      await status(page);
    }
    await navigate(page,'chat');
    if(!online){
      await submit('Crie um banner para uma loja de roupas.');
      await stage('chat');await stage('compose');await stage('design');await ended(2);
    }
    await submit(question);await stage('chat');await stage('research');
    const final=await ended(online?2:4);
    const answer=final.messages.at(-1);
    assert.equal(answer.agent,'Oráculo');assert.ok(answer.sources?.length>0);
    assert.ok(answer.sources.every(s=>['w3.org','www.w3.org'].includes(new URL(s.url).hostname)));
    const last=page.locator('#messages article').last();
    assert.equal(await last.locator('.message-author').innerText(),'Oráculo');
    const rendered=await last.locator('.research-sources a').evaluateAll(nodes=>nodes.map(a=>a.href));
    assert.deepEqual(rendered,answer.sources.map(s=>s.url));
    assert.match(answer.body,/\[\d+\]/);
    report.sources=rendered;
    if(online){
      const citationLinks=await last.locator('.bubble > p a').evaluateAll(nodes=>nodes.map(a=>a.href));
      assert.deepEqual([...new Set(citationLinks)].sort(),[...rendered].sort());
      await Promise.all(rendered.map(async url=>{
        assert.equal(new URL(url).protocol,'https:');
        const source=await fetch(url,{signal:AbortSignal.timeout(15000)});
        await source.body?.cancel();
        assert.ok(source.ok,'Fonte inacessível (HTTP '+source.status+')');
        assert.match(source.headers.get('content-type'),/html/i);
      }));
    }
    assert.deepEqual(calls.map(c=>c.action),online?['chat','research']:['chat','compose','design','chat','research']);
    await Promise.all(receipts);
    for(const c of calls){assert.equal(c.status,200,c.error);if(online){actualModel(c.model);assert.ok(c.model.startsWith('gpt-6.2-astra'));}}
    await page.screenshot({path:path.join(dir,width+'-concluido.png')});
    assert.deepEqual(errors,[]);
    report.messages=final.messages.length;save();
  } finally{
    for(const g of gates.values())g.close();
    if(logged){await signOut(page);await page.locator('#account-form').waitFor();}
    await ctx.close();save();
  }
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  console.log('Evidências em '+dir);
  try{for(const width of online?[390]:[1440,390])await run(browser,width);}
  finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
