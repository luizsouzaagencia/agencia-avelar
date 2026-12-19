'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {navigate,legacyChatHtml}=require('./check-navigation.cjs');
const account={id:'qa-progress',name:'QA',email:'agentes@example.test'};
const key='orbita-estudio-v1:'+account.id;
const html=legacyChatHtml();
const seed={brand:{name:'',tagline:'',tone:'',handle:'',url:'',platform:'',color:''},products:[],drafts:[],runs:[],workspaceVersion:2,messages:
  Array.from({length:40},(_,i)=>({who:i%2?'assistant':'user',body:i===1?'Guia de referência para a peça [1].':'Mensagem '+i+' — '+('Uma descrição do trabalho de revisão. '.repeat(5)),...(i===1?{sources:[{title:'Referência pública de teste',url:'https://example.test/fonte'}]}:{})}))};
let browser;
test.before(async()=>{browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});});
test.after(()=>browser?.close());
function gate(action) {
  let lift,arrived;
  const arrival=new Promise(resolve=>{arrived=resolve;});
  return {
    wait:new Promise(resolve=>{lift=resolve;}),release:()=>lift(),arrive:()=>arrived(),
    get started(){
      let timer;
      const timeout=new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('A interface não chamou /api/'+action+' durante o teste.')),10000);
      });
      return Promise.race([arrival,timeout]).finally(()=>clearTimeout(timer));
    }
  };
}
async function setup(t,held=[]) {
  const ctx=await browser.newContext({viewport:{width:1280,height:850}});
  const gates=new Map(held.map(name=>[name,gate(name)]));
  const plans={fail:false}, events=[],packets=[];
  t.after(async()=>{for(const g of gates.values())g.release();await ctx.close();});
  await ctx.addInitScript(({key,seed})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));},{key,seed});
  await ctx.route('**/*',async route=>{
    const p=new URL(route.request().url()).pathname;
    if(p==='/')return route.fulfill({contentType:'text/html',body:html});
    if(p==='/api/account')return route.fulfill({json:{account}});
    if(p==='/api/status')return route.fulfill({json:{service:'orbita-local',accountRequired:true,authenticated:true,ready:true,model:'fixture'}});
    const action=p.slice(5);
    if(!['chat','compose','design','research'].includes(action))return route.abort();
    const data=route.request().postDataJSON();
    events.push(action);
    if(action==='chat') packets.push(data);
    const barrier=gates.get(action);
    if(barrier){barrier.arrive();await barrier.wait;}
    let json,status=200;
    if(action==='chat' && plans.fail){status=503;json={error:'Falha transitória simulada.'};}
    else if(action==='chat'){
      const turn=/pesquis/i.test(data.message)?'research':/^crie/i.test(data.message)?'create':'reply';
      json={action:turn,answer:turn==='reply'?'Explicação concluída.':'Pedido encaminhado.',brief:turn==='create'?'Crie um banner para uma loja de roupas.':turn==='research'?'Como escolher tecido?':'',draftId:'',model:'fixture'};
    } else if(action==='compose')json={edits:data.drafts.map((_,index)=>({index,headline:'Uma escolha para você',body:'Explore nossa proposta de moda.',cta:'Conheça',slides:[]})),model:'fixture'};
    else if(action==='design')json={designs:data.drafts.map((_,index)=>({index,layout:'editorial',position:'centro',reason:'Leitura centralizada.'})),model:'fixture'};
    else json={answer:'Uma referência de pesquisa [1].',sources:[{title:'Guia simulado',url:'https://example.test/tecido'}],model:'fixture'};
    await route.fulfill({status,json}).catch(()=>{});
  });
  async function open(){
    const page=await ctx.newPage();
    page.setDefaultTimeout(6000);
    await page.goto('http://127.0.0.1:44813/');
    await navigate(page,'chat');
    return page;
  }
  const a=await open();
  return {a,open,gates,plans,events,packets};
}
const send=async(page,request)=>{await page.locator('#chat-input').fill(request);await page.locator('#chat-input').press('Enter');};
const waitState=(page,fn)=>page.waitForFunction(({key,fn})=>new Function('s','return '+fn)(JSON.parse(localStorage.getItem(key))),{key,fn});
const read=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
async function readingPosition(page) {
  // Finish the tab's initial jump to the newest message before simulating a reader scrolling back.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.evaluate(()=>{
    const thread=document.querySelector('#thread');
    const control=document.querySelector('#messages article:nth-child(2) a');
    window.selectedControl=control;
    thread.scrollTop+=control.getBoundingClientRect().top-thread.getBoundingClientRect().top-40;
    control.focus({preventScroll:true});
    window.readingTop=thread.scrollTop;
  });
}
async function inspect(page){
  return page.evaluate(()=>({top:Math.round(document.querySelector('#thread').scrollTop),previous:Math.round(window.readingTop),attached:window.selectedControl.isConnected,
    focus:document.activeElement===window.selectedControl,dom:document.querySelectorAll('#messages article').length,history:JSON.parse(localStorage.getItem('orbita-estudio-v1:qa-progress')).messages.length}));
}

test('Ler um trecho e focar uma fonte durante a escrita sobrevive à próxima etapa',async t=>{
  const {a,gates}=await setup(t,['compose','design']);
  await send(a,'Crie um banner para a minha loja de roupas.');
  await gates.get('compose').started;
  await readingPosition(a);
  const before=await inspect(a);
  gates.get('compose').release();
  await gates.get('design').started;
  await a.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const after=await inspect(a);
  assert.deepEqual({historicoIntegro:after.dom===after.history,foco:after.focus,linkOriginal:after.attached,leituraPreservada:Math.abs(after.top-before.top)<3},
    {historicoIntegro:true,foco:true,linkOriginal:true,leituraPreservada:true},'DOM/foco/scroll antes e depois: '+JSON.stringify({before,after}));
  gates.get('design').release();
  await waitState(a,'s.drafts.length===1');
  const final=await inspect(a);
  assert.ok(final.focus && final.attached && Math.abs(final.top-before.top)<3,'A entrega final tampouco interrompe a leitura');
});

test('Outra aba recebe as novas mensagens sem remover o link já focado ou reposicionar a leitura',async t=>{
  const {a,open,gates}=await setup(t,['chat']);
  const b=await open();
  await readingPosition(b);
  await send(a,'Explique planejamento de uma loja.');
  await gates.get('chat').started;
  gates.get('chat').release();
  await b.locator('#messages').getByText('Explicação concluída.',{exact:true}).waitFor();
  const after=await inspect(b);
  assert.deepEqual({foco:after.focus,linkOriginal:after.attached,leituraPreservada:Math.abs(after.top-after.previous)<3},
    {foco:true,linkOriginal:true,leituraPreservada:true},'Estado na aba que lia a conversa: '+JSON.stringify(after));
});

test('O indicador acompanha Orquestrador, Copy e Design e fica fora das mensagens persistidas',async t=>{
  const {a,gates}=await setup(t,['chat','compose','design']);
  await a.evaluate(()=>{
    window.visibleStages=[];
    const indicator=document.querySelector('#chat-progress');
    new MutationObserver(()=>{
      const label=indicator.hidden?'':indicator.querySelector('.chat-progress-label')?.textContent;
      if(label && label!==window.visibleStages.at(-1))window.visibleStages.push(label);
    }).observe(indicator,{attributes:true,childList:true,characterData:true,subtree:true});
  });
  await send(a,'Crie um banner institucional.');
  for(const [action,label] of [['chat',/Pensando/i],['compose',/Escrevendo/i],['design',/Criando/i]]){
    await gates.get(action).started;
    const stage=a.locator('#chat-progress');
    await stage.waitFor();
    assert.match(await stage.innerText(),label);
    assert.equal(await a.locator('#messages article').count(),(await read(a)).messages.length);
    assert.equal(await stage.evaluate(el=>el.closest('#messages')!==null),false);
    gates.get(action).release();
  }
  await waitState(a,'s.drafts.length===1');
  await a.locator('#chat-progress').waitFor({state:'hidden'});
  const stages=await a.evaluate(()=>window.visibleStages);
  assert.ok(stages.includes('Revisando…'),JSON.stringify(stages));
  assert.equal((await read(a)).messages.length,42);
});

test('Cancelar a pesquisa, falhar e retomar preservam um único pedido e encerram o progresso',async t=>{
  const {a,gates,plans,events}=await setup(t,['research']);
  await send(a,'Pesquise como escolher tecido.');
  await gates.get('research').started;
  const status=a.locator('#chat-progress');
  await status.waitFor();
  assert.match(await status.innerText(),/Pesquisando/i);
  await a.locator('#cancel-run').click();
  const retry=a.locator('#messages [data-retry]');
  await retry.waitFor();
  gates.get('research').release();
  await status.waitFor({state:'hidden'});
  const cancelled=await read(a);
  assert.match(cancelled.runs.at(-1).error,/interrompido/);
  assert.equal(cancelled.runs.at(-1).tasks.find(task=>task.agent==='Oráculo').state,'failed');
  assert.equal(cancelled.drafts.length,0);
  await a.reload();
  await navigate(a,'chat');
  plans.fail=true;
  await retry.click();
  await a.locator('#messages').getByText('Falha transitória simulada.').waitFor();
  await status.waitFor({state:'hidden'});
  plans.fail=false;
  await retry.click();
  await waitState(a,'s.runs.at(-1).sources?.length===1');
  await status.waitFor({state:'hidden'});
  assert.equal(await retry.count(),0);
  assert.equal((await read(a)).messages.filter(m=>m.who==='user' && m.body==='Pesquise como escolher tecido.').length,1);
  assert.deepEqual(events,['chat','research','chat','chat','research']);
});

test('O retry do Orquestrador envia o pedido uma vez e omite o erro operacional do histórico',async t=>{
  const {a,plans,packets}=await setup(t);
  const message='Explique como calcular conversão deste site.';
  plans.fail=true;
  await send(a,message);
  const retry=a.locator('#messages [data-retry]');
  await retry.waitFor();
  plans.fail=false;
  await retry.click();
  await a.locator('#messages').getByText('Explicação concluída.',{exact:true}).waitFor();
  const last=packets.at(-1);
  assert.equal(last.message,message);
  assert.deepEqual(last.history.filter(item=>item.content===message || item.content==='Falha transitória simulada.'),[],
    'O turno que falhou não deve se repetir entre as mensagens de contexto da mesma tentativa.');
});

test('Cancelar ainda no Orquestrador descarta a resposta tardia e permite um novo assunto',async t=>{
  const {a,gates}=await setup(t,['chat']);
  await send(a,'Crie um banner institucional.');
  await gates.get('chat').started;
  await a.locator('#cancel-run').click();
  await a.locator('#messages [data-retry]').waitFor();
  gates.get('chat').release();
  await send(a,'Explique o que é tipografia.');
  await a.locator('#messages').getByText('Explicação concluída.',{exact:true}).waitFor();
  const state=await read(a);
  assert.deepEqual(state.pendingRuns,[]);
  assert.equal(state.drafts.length,0);
  assert.equal(state.messages.filter(m=>m.body==='Explicação concluída.').length,1);
  assert.equal(state.runs.filter(r=>r.error).length,1);
  assert.equal(await a.locator('#messages article').count(),state.messages.length);
});

test('Uma pesquisa concluída volta ao editor depois de remover o anexo, sem consultar o Oráculo duas vezes',async t=>{
  const {a,events}=await setup(t);
  await send(a,'Pesquise como escolher tecido.');
  await waitState(a,'s.runs.at(-1)?.sources?.length===1');
  const saved=(await read(a)).messages.at(-1);
  const use=a.locator('#messages article').filter({hasText:'Guia simulado'}).getByRole('button',{name:'Usar pesquisa em um pedido'});
  const remove=a.getByRole('button',{name:'Remover pesquisa-do-oraculo.txt'});
  const editor=a.locator('#chat-input');
  const expectedText=[saved.body,'','Fontes consultadas',...saved.sources.map(source=>source.title+' — '+source.url)].join('\n');
  for(let selection=0;selection<2;selection++){
    assert.ok(await use.isEnabled());
    await use.click();
    await a.locator('#attachment-status').filter({hasText:'1 arquivo pronto para envio.'}).waitFor();
    const selected=await a.evaluate(k=>JSON.parse(sessionStorage.getItem(k+'-editor-files')).entries,key);
    assert.equal(selected.length,1);
    assert.equal(selected[0].name,'pesquisa-do-oraculo.txt');
    assert.equal(selected[0].text,expectedText);
    assert.match(await editor.inputValue(),/usando a pesquisa em anexo/i);
    assert.ok(await use.isEnabled());
    if(selection===0){
      await remove.click();
      assert.equal(await a.locator('#chat-attachments .attachment-chip').count(),0);
      await editor.fill('');
    }
  }
  assert.deepEqual(events,['chat','research']);
  assert.equal((await read(a)).messages.length,42);
});
