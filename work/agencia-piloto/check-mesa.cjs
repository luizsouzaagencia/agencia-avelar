'use strict';

// Exercise the real desk, planner, brain, scheduler and SQLite persistence in
// an empty private directory. No local Codex login or Meta account is used.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {randomUUID}=require('node:crypto');
const {setTimeout:pause}=require('node:timers/promises');
const {createDesk}=require('./mesa.cjs');
const meta=require('./meta.cjs');
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgF8AAAAASUVORK5CYII=';
const calendarMessage='Planeje três postagens por dia durante uma semana no Instagram e Facebook';
const posts=()=>Array.from({length:21},(_,i)=>({title:'Tema '+i,instagram:'Legenda '+i,facebook:'Notícia '+i}));
const model={id:'modelo-mesa',label:'Modelo local',efforts:['low','ultra'],defaultEffort:'low'};
const abortable=({signal})=>new Promise((_,reject)=>{
  if(signal.aborted)reject(signal.reason);
  else signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
});

function fixture(t,{limitMs=2500,library=null,searchStores=async()=>[],webAccess,verifySession}={}) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-mesa-'));
  const owner=randomUUID(),other=randomUUID(),chat=randomUUID();
  const fakeMeta=meta.createMeta({env:{ORBITA_IG_USER_ID:'11',ORBITA_IG_TOKEN:'mock',ORBITA_FB_PAGE_ID:'22',ORBITA_FB_PAGE_TOKEN:'mock'},
    fetchImpl:async()=>assert.fail('Nenhum acesso externo é permitido neste ensaio.')});
  for(const key of ['status','targetKey','publish'])t.mock.method(meta,key,fakeMeta[key]);
  const calls=[],locations=[],consults=[];
  const config={status:{ready:true,models:[model]},respond:()=>({text:'Linho brasileiro.'})};
  const createBridge=({cwd})=>{
    if(config.offline)throw Error('Falha de acesso ao diretório privado');
    locations.push(cwd);
    let closed=false;
    return {
      status:async()=>config.status,
      close(){closed=true;},
      async run(input){
        assert.equal(closed,false);
        const threadId=input.threadId||randomUUID();
        calls.push({...input,threadIdUsed:threadId,cwd});
        input.onEvent({type:'thread',threadId});
        const result=await config.respond(input);
        return {threadId,model:input.model,effort:input.effort,...result};
      }
    };
  };
  const store={status:()=>({shopify:false}),async consult(input){consults.push(input);return config.store;}};
  const open=()=>createDesk({directory,createBridge,limitMs,store,searchStores,library});
  let desk=open();
  async function restart(change){
    await desk.close();
    if(change){
      const db=new DatabaseSync(path.join(directory,'conversas','mesa.sqlite3'));
      try{change(db);}finally{db.close();}
    }
    desk=open();
  }
  t.after(async()=>{
    await desk.close();
    fs.rmSync(directory,{recursive:true,force:true});
    assert.equal(meta.publish.mock.callCount(),0);
  });
  const op=(name,b,as=owner)=>desk.handle(as,name,b,library?'owner-test':undefined,undefined,verifySession,undefined,webAccess?.verifyVideo,undefined,undefined,webAccess);
  const send=(body={},as)=>op('send',{id:randomUUID(),chat,agent:'Automático',model:model.id,effort:'ultra',message:'Legenda para uma loja de moda',...body},as);
  const finish=async(job,as)=>{
    const end=Date.now()+4000;
    for(;;){
      const result=await op('run',{id:job.id},as);
      if(result.state!=='running')return result;
      if(Date.now()>=end)assert.fail('O pedido não saiu da fila.');
      await pause(2);
    }
  };
  const request=async(body,as)=>finish(await send(body,as),as);
  return {op,send,request,finish,restart,owner,other,chat,calls,locations,consults,config};
}

test('Mesa · despacha somente à Copy, retoma a conversa e evita repetir o mesmo envio',async t=>{
  const {op,request,calls,chat,send,locations,restart,config}=fixture(t);
  assert.deepEqual((await op('status')).models,[model]);
  const first=await request();
  assert.equal(first.state,'done');
  assert.deepEqual(first.tasks.map(t=>t.agent),['Mestre','Copy']);
  assert.equal(first.tasks[1].text,'Linho brasileiro.');
  assert.equal(first.tasks[1].effort,'ultra');
  assert.equal(calls[0].threadId,undefined);
  assert.ok(first.events.some(e=>e.agent==='Mestre'&&e.label.includes('Copy')));
  assert.equal((await send({id:first.id})).id,first.id);
  assert.equal(calls.length,1);
  await restart();
  const history=await op('history',{chat});
  assert.equal(history.runs[0].id,first.id);
  assert.equal((await op('list')).chats[0].active,false);
  config.respond=()=>({text:'Linho.'});
  const second=await request({message:'Encurte a legenda',effort:'low'});
  assert.equal(second.state,'done');
  assert.equal(calls[1].effort,'low');
  assert.equal(calls[1].threadId,calls[0].threadIdUsed);
  assert.equal(locations[0],locations[1]);
  assert.equal((await op('history',{chat})).runs.length,2);
  await request({chat:randomUUID()});
  assert.equal(calls[2].threadId,undefined);
});

test('Mesa · Design entrega uma única imagem, repassa referência e restringe imagens e anexos à conta',async t=>{
  const {op,request,calls,config,other,chat,restart}=fixture(t);
  const files=[{name:'guia.txt',type:'text',text:'Marca de linho'},{name:'tecido.png',type:'image',src:image}];
  config.respond=({onEvent,generateImage})=>{
    assert.ok(generateImage);
    onEvent({type:'image-start'});onEvent({type:'image',dataUrl:image});
    return {text:'Banner pronto.',images:[image]};
  };
  const first=await request({message:'Crie um banner de moda',files});
  assert.equal(first.state,'done');
  assert.deepEqual(first.tasks.map(t=>t.agent),['Mestre','Design']);
  assert.match(calls[0].prompt,/Marca de linho/);
  assert.doesNotMatch(calls[0].prompt,/data:image/);
  assert.deepEqual(calls[0].images,[image]);
  assert.equal(first.tasks[1].images.length,1);
  assert.doesNotMatch(JSON.stringify(first),/data:image/);
  const id=first.tasks[1].images[0];
  await restart();
  assert.equal((await op('image',{id})).src,image);
  assert.deepEqual(await op('attachment',{id:first.id,index:0}),files[0]);
  assert.equal((await op('search',{kind:'imagem'})).items[0].id,id);
  assert.equal((await op('search',{kind:'arquivo',q:'linho'})).total,1);
  assert.equal((await request({message:'Troque a cor para azul'})).state,'done');
  for(const [name,data] of [
    ['run',{id:first.id}],['history',{chat}],['image',{id}],['attachment',{id:first.id,index:0}],
    ['cancel',{id:first.id}],['send',{chat,id:randomUUID()}],['send',{chat:randomUUID(),id:first.id}]
  ]) await assert.rejects(op(name,data,other),{status:404});
  assert.deepEqual((await op('search',{},other)).items,[]);
  assert.deepEqual(calls[1].images,[image]);
});

test('Decisão conjunta · o Mestre confere as contribuições, preserva o final e retoma somente a conclusão',async t=>{
  const {request,config,calls,op,restart,chat}=fixture(t);
  const message='Copy e Marca, comparem duas chamadas para o nosso kit. Cheguem a uma conclusão em conjunto e recomendem uma só.';
  const copy='A primeira chamada descreve o uso do kit.';
  const marca='A segunda chamada destaca o resultado de sexta.';
  const answer={decisao:'Prefira a segunda chamada para a campanha de sexta pelo resultado concreto da semana.',fundamentos:[{agente:'Copy',trecho:copy},{agente:'Marca',trecho:marca}]};
  config.respond=({prompt})=>{
    if(prompt.includes('Você atua como Copy'))return {text:'Relatório editorial. '.repeat(400)+copy};
    if(prompt.includes('Você atua como Marca')){
      assert.ok(prompt.includes(copy),'A conclusão do primeiro agente chegou ao segundo');
      return {text:marca};
    }
    assert.ok(prompt.includes('Conclua a deliberação')&&prompt.includes(copy)&&prompt.includes(marca));
    return {text:JSON.stringify({...answer,fundamentos:[...answer.fundamentos.slice(0,1),{agente:'Marca',trecho:'Motivo inventado.'}]})};
  };
  const failed=await request({message});
  assert.equal(failed.state,'failed',failed.error);
  assert.equal(failed.tasks.at(-1).kind,'decision');
  assert.equal(failed.tasks.at(-1).text,'');
  assert.deepEqual(failed.tasks.map(t=>t.state),['done','done','done','failed']);
  const before=calls.length;
  config.respond=()=>({text:JSON.stringify(answer)});
  const run=await request({message,retry:failed.id});
  assert.equal(run.state,'done',run.error);
  assert.equal(calls.length-before,1);
  assert.ok(run.tasks[1].reused&&run.tasks[2].reused);
  assert.equal(run.tasks.at(-1).text,answer.decisao);
  assert.deepEqual(run.tasks.at(-1).evidence,[{agent:'Copy',quote:copy},{agent:'Marca',quote:marca}]);
  await restart();
  assert.equal((await op('history',{chat})).runs.at(-1).tasks.at(-1).text,answer.decisao);
});

test('Decisão conjunta · respeita pareceres separados, conversa geral e seleção de um especialista',()=>{
  const {needsDecision}=require('./agent-flow.cjs');
  const plan={discussion:true,tasks:[{agent:'Copy'},{agent:'Marca'}]};
  for(const request of ['Quero opiniões separadas.','Avaliem juntas, mas eu vou decidir.','Comparem, sem conclusão final.','Comparem, não escolham por mim.'])
    assert.equal(needsDecision(plan,request,'Automático'),false,request);
  assert.equal(needsDecision({tasks:[{agent:'Mestre'}]},'Qual é a sua conclusão?','Automático'),false);
  assert.equal(needsDecision(plan,'Cheguem a uma decisão final.','Marca'),false);
  assert.equal(needsDecision({tasks:plan.tasks},'Escreva a copy e crie uma identidade visual.','Automático'),false);
  for(const message of [
    'Peça aos agentes para analisarem os criativos e as páginas dessas cinco ofertas e escolherem a melhor para remodelar.',
    'Compare as cinco ofertas e recomende a mais promissora.',
    'Avalie os anúncios e escolha, pela intensidade da dor, a melhor opção.'
  ])assert.equal(needsDecision({tasks:plan.tasks},message,'Automático'),true,message);
  assert.equal(needsDecision({tasks:plan.tasks},'Escolha a melhor oferta e escreva uma legenda para ela.','Automático'),false);
  const quizPlan={tasks:[{agent:'Quiz'},{agent:'Funil'}]};
  assert.equal(needsDecision(quizPlan,'Crie um funil de quiz. Faça cada resposta ajudar a escolher um plano.','Automático'),false);
  assert.equal(needsDecision(quizPlan,'Crie um funil de quiz para famílias que querem decidir cinco jantares. Faça cada resposta ajudar a escolher um plano.','Automático'),false);
  assert.equal(needsDecision(quizPlan,'Comparem os dois percursos e recomendem a melhor versão.','Automático'),true);
});

test('Mesa · Cérebro acompanha somente as decisões pertinentes da conta e mostra fonte de loja',async t=>{
  const {op,config,other,request,calls,locations,consults}=fixture(t);
  const note=await op('note',{title:'Moda',text:'Paleta areia e sálvia.',pinned:true});
  await op('note',{title:'Moda',text:'Texto privado de outra conta.'},other);
  await op('note',{title:'Cozinha',text:'Assunto distante.'});
  config.store={source:'Shopify',products:['Blusa de linho']};
  await assert.rejects(op('remove',{id:note.id},other),{status:404});
  const run=await request({context:{token:'segredo-interno',brand:'Orla'}});
  assert.equal(run.state,'done');
  assert.ok(run.events.some(e=>e.label.includes('Cérebro')));
  assert.ok(run.events.some(e=>e.detail==='Shopify'));
  assert.equal(consults[0].agent,'Copy');
  assert.match(calls[0].prompt,/areia e sálvia/);
  assert.match(calls[0].prompt,/Blusa de linho/);
  assert.doesNotMatch(calls[0].prompt,/Texto privado de outra conta|Assunto distante|segredo-interno/);
  assert.equal((await op('search',{kind:'resposta',q:'linho'})).total,1);
  assert.equal((await op('remove',{id:note.id})).removed,true);
  await request({chat:randomUUID()},other);
  assert.notEqual(locations[0],locations[1]);
  assert.doesNotMatch(calls[1].prompt,/areia e sálvia/);
});

test('Mesa · calendário persistente com edição, proteção da versão e autorização separada',async t=>{
  const {op,config,request,other,restart}=fixture(t);
  config.respond=({onEvent})=>{
    const text=JSON.stringify({posts:posts()});
    onEvent({type:'delta',text});
    return {text};
  };
  const run=await request({message:calendarMessage});
  assert.equal(run.state,'done');
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Social Media']);
  assert.equal(run.tasks[1].calendar.posts.length,21);
  assert.doesNotMatch(run.tasks[1].text,/^\{/);
  assert.equal((await op('planned')).items.length,0);
  const {id}=run;
  const approval={id,version:1,start:'2099-01-01',channels:['instagram','facebook'],mediaUrls:posts().map((_,i)=>'https://images.example.com/'+i+'.jpg')};
  assert.equal((await op('schedule',approval)).items.length,42);
  await restart();
  assert.equal((await op('calendars')).calendars[0].id,id);
  assert.equal((await op('calendars',{},other)).calendars.length,0);
  const edit={id,index:0,version:1,time:'10:00',instagram:'Legenda revisada',facebook:'Texto atualizado'};
  await assert.rejects(op('calendar',edit,other),{status:404});
  await assert.rejects(op('calendar',{...edit,time:'14:00',cancelScheduled:true}),{status:400});
  await assert.rejects(op('calendar',edit),{status:409});
  assert.equal((await op('planned')).items.filter(x=>x.state==='scheduled').length,42);
  const updated=await op('calendar',{...edit,cancelScheduled:true});
  assert.equal(updated.tasks[1].calendar.version,2);
  assert.equal(updated.tasks[1].calendar.posts[0].time,'10:00');
  assert.ok((await op('planned')).items.every(x=>x.state==='cancelled'));
  assert.equal((await op('search',{kind:'agenda',q:'revisada'})).items[0].run,id);
  await assert.rejects(op('calendar',edit),{status:409});
  await assert.rejects(op('schedule',approval),{status:409});
  assert.equal((await op('schedule',{...approval,version:2})).items.filter(x=>x.state==='scheduled').length,42);
});

test('Mesa · rejeita agenda incompleta ou repetida e não apresenta como concluída',async t=>{
  const {op,request,config}=fixture(t);
  const repeated=posts(); repeated[1].instagram=repeated[0].instagram;
  for(const entries of [posts().slice(1),posts().fill(posts()[0]),[null,...posts().slice(1)],repeated]){
    config.respond=()=>({text:JSON.stringify({posts:entries})});
    const run=await request({message:calendarMessage});
    assert.equal(run.state,'failed');
    assert.match(run.error,/agenda/i);
    assert.equal(run.tasks.at(-1).text,'');
  }
  assert.deepEqual((await op('calendars')).calendars,[]);
  assert.deepEqual((await op('planned')).items,[]);
});

test('Mesa · busca mostra eventos reais e encaminhamento sem misturar a seleção com a conversa',async t=>{
  const {request,calls,config}=fixture(t);
  config.respond=({onEvent,search})=>{
    assert.equal(search,true);
    onEvent({type:'search'});onEvent({type:'search-end'});
    onEvent({type:'delta',text:'Consultei '});
    return {text:'Consultei fontes públicas.'};
  };
  const run=await request({message:'Pesquise tendências na web'});
  assert.equal(run.state,'done');
  assert.equal(run.tasks.at(-1).agent,'Oráculo');
  assert.equal(run.tasks.at(-1).text,'Consultei fontes públicas.');
  assert.ok(run.events.some(e=>e.label.includes('Pesquisando')));
  assert.ok(run.events.some(e=>e.label.includes('Pesquisa concluída')));
  config.respond=()=>calls.length===2?{text:'{"routes":[{"agent":"Marca","command":"Defina a identidade"}]}'}:{text:'Maré.'};
  const routed=await request({message:'Estou em dúvida, por onde começar?'});
  assert.equal(routed.state,'done');
  assert.equal(routed.tasks.at(-1).agent,'Marca');
  assert.equal(calls[1].threadId,undefined);
  assert.equal(calls[2].threadId,undefined);
  assert.match(calls[2].prompt,/Consultei fontes públicas/);
  assert.doesNotMatch(JSON.stringify(routed),/"routes"/);
});

test('Mesa · Mestre recupera roteamento inválido e executa a tarefa no especialista',async t=>{
  const {request,calls,config}=fixture(t);
  const message='Produza três opções para convencer o lojista.';
  for(const first of ['Texto solto','{"routes":[]}','{"routes":["Desconhecido"]}','{"routes":["Mestre"]}']){
    let sequence=[first,'{"routes":[{"agent":"Marca","command":"Defina as opções"}]}','Estação de verão.'];
    config.respond=()=>({text:sequence.shift()});
    const run=await request({chat:randomUUID(),message});
    assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Marca']);
    assert.equal(run.tasks[1].text,'Estação de verão.');
    assert.equal(run.state,'done',run.error);
    assert.equal(sequence.length,0);
    assert(run.events.some(e=>e.label==='Revisando o encaminhamento'));
  }
  const before=calls.length;
  config.respond=()=>({text:'{"routes":["ElevenLabs"]}'});
  const bad=await request({chat:randomUUID(),message});
  assert.equal(bad.state,'failed');
  assert.match(bad.error,/Mestre.*agente responsável/);
  assert.equal(calls.length,before+2);
});

test('Mesa · CapCut e Voz podem emitir parecer sem editar o Mac nem gerar narração',async t=>{
  const {request,config,calls}=fixture(t);
  const cut='Cortes mais espaçados ajudam a entender a narração.';
  const voice='Uma voz serena combina com a edição mais espaçada.';
  config.respond=input=>{
    assert.equal(input.search,false);
    assert.equal(input.generateImage,false);
    if(input.prompt.includes('Você atua como CapCut'))return {text:cut};
    assert.match(input.prompt,/Você atua como Voz/);
    assert.ok(input.prompt.includes(cut));
    return {text:voice};
  };
  const run=await request({message:'CapCut e Voz, comparem a narração calma com a acelerada. Quero apenas opiniões separadas, sem conclusão.'});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','CapCut','Voz']);
  assert.equal(calls.length,2);
  assert.equal(run.tasks[2].text,voice);
  assert.equal(run.tasks[2].voice,undefined);
});

test('Mesa · interrupção, fila por conta, prazo e reenvio com anexos preservados',async t=>{
  const {config,op,owner,send,request,calls,finish,other}=fixture(t,{limitMs:250});
  const file={name:'briefing.txt',type:'text',text:'Coleção de inverno'};
  config.respond=input=>input.prompt.includes('inverno')?abortable(input):{text:'Outro pedido.'};
  const run=await send({files:[file]});
  await pause(5);
  assert.equal((await op('list')).chats[0].active,true);
  const queued=await send({chat:randomUUID()},owner);
  assert.equal(queued.queued,true);
  assert.equal(queued.tasks[0].state,'queued');
  assert.equal((await request({chat:randomUUID()},other)).state,'done');
  await op('cancel',{id:run.id});
  assert.equal((await finish(run)).state,'cancelled');
  assert.equal((await finish(queued)).state,'done');
  const timed=await request({retry:run.id});
  assert.equal(timed.state,'failed');
  assert.match(timed.error,/tempo/i);
  config.respond=()=>({text:'Tentativa concluída.'});
  assert.equal((await request({retry:run.id})).state,'done');
  assert.match(calls.at(-1).prompt,/Coleção de inverno/);
  await assert.rejects(send({chat:randomUUID(),retry:run.id}),{status:400});
  await assert.rejects(send({chat:randomUUID(),retry:run.id},other),{status:404});
});

test('Mesa · a fila mantém o contexto, ignora pedido retirado e nunca abre duas execuções simultâneas da mesma conta',async t=>{
  const {op,send,config,calls,finish,other}=fixture(t);
  let release,started,active=0;
  const gate=new Promise(resolve=>{release=resolve});
  const firstStarted=new Promise(resolve=>{started=resolve});
  config.respond=async()=>{
    assert.equal(++active,1);
    if(calls.length===1){started();await gate;}
    active--;
    return {text:calls.length===1?'Linho azul com trama leve.':'Linho azul.'};
  };
  const first=await send();await firstStarted;
  const second=await send({message:'Encurte a legenda.'});
  const removed=await send({message:'Gere uma arte da coleção.'});
  const last=await send({chat:randomUUID(),message:'Legenda para a coleção de verão.'});
  assert.ok([second,removed,last].every(r=>r.queued&&r.state==='running'));
  assert.equal((await send({id:second.id,message:'Encurte a legenda.'})).id,second.id);
  await assert.rejects(op('cancel',{id:removed.id},other),{status:404});
  assert.equal((await op('cancel',{id:removed.id})).state,'cancelled');
  assert.equal(calls.length,1);
  release();
  assert.equal((await finish(first)).state,'done');
  assert.equal((await finish(second)).state,'done');
  assert.equal((await finish(last)).state,'done');
  assert.equal(calls.length,3);
  assert.equal(calls[1].threadId,calls[0].threadIdUsed);
  assert.match(calls[1].prompt,/Linho azul com trama leve/);
  assert.doesNotMatch(calls[1].prompt,/Gere uma arte da coleção/);
  assert.equal(calls[2].threadId,undefined);
});

test('Mesa · Mestre e Design conversam durante uma entrega e preservam a fila',async t=>{
  const {send,config,calls,finish,op}=fixture(t);
  const gate=Promise.withResolvers();
  const firstStarted=Promise.withResolvers();
  config.respond=async input=>{
    if(calls.length===1){firstStarted.resolve();await gate.promise;return {text:'Entrega pronta.'};}
    return {text:input.prompt.includes('Design')?'Eu usaria um azul suave.':'Posso encaminhar pelo Órbita.'};
  };
  try{
    const first=await send();await firstStarted.promise;
    const second=await send({message:'Escreva outra legenda.'});
    assert.equal(second.queued,true);
    for(const agent of ['Mestre','Design']){
      const question='Qual é sua opinião sobre azul?';
      const reply=await send({agent,message:question,question,officeRound:true,liveVoice:true});
      assert.equal(reply.queued,undefined);
      const done=await finish(reply);
      assert.equal(done.state,'done');
      assert.equal(done.tasks[0].agent,agent);
    }
    assert.equal((await op('run',{id:first.id})).state,'running');
    assert.equal((await op('run',{id:second.id})).queued,true);
    gate.resolve();
    assert.equal((await finish(first)).state,'done');
    assert.equal((await finish(second)).state,'done');
  } finally {gate.resolve();}
});

test('Mesa · troca de interlocutor e texto independente durante produção e outra fala',async t=>{
  const {send,config,finish,op}=fixture(t);
  const production=Promise.withResolvers(), holdSpeech=Promise.withResolvers();
  const productionStarted=Promise.withResolvers(), speechStarted=Promise.withResolvers();
  config.respond=async input=>{
    if(/primeira legenda em produção/i.test(input.prompt)){
      productionStarted.resolve();await production.promise;return {text:'Legenda pronta.'};
    }
    if(input.prompt.includes('Detalhe antigo que ainda está sendo analisado')){
      speechStarted.resolve();await holdSpeech.promise;return {text:'Resposta que foi interrompida.'};
    }
    return {text:'Uma cor suave combina com a proposta.'};
  };
  try{
    const delivery=await send({message:'Escreva a primeira legenda em produção para a coleção.'});
    await productionStarted.promise;
    const queued=await send({message:'Crie outra legenda para a coleção.'});
    assert.equal(queued.queued,true);
    const speech=await send({agent:'Mestre',message:'Detalhe antigo que ainda está sendo analisado',officeRound:true,liveVoice:true});
    await speechStarted.promise;
    const design=await send({agent:'Design',message:'O que você acha dessas cores?',officeRound:true,liveVoice:false});
    assert.equal(design.queued,undefined);
    const answer=await finish(design);
    assert.equal(answer.state,'done');
    assert.equal(answer.tasks[0].agent,'Design');
    assert.equal((await op('run',{id:speech.id})).state,'running');
    assert.equal((await op('run',{id:delivery.id})).state,'running');
    assert.equal((await op('run',{id:queued.id})).queued,true);
    const next=await send({agent:'Mestre',message:'E a primeira cor?',officeRound:true,liveVoice:true});
    assert.equal(next.queued,undefined);
    assert.equal((await finish(next)).state,'done');
    holdSpeech.resolve();assert.equal((await finish(speech)).state,'cancelled');
    production.resolve();assert.equal((await finish(delivery)).state,'done');
    assert.equal((await finish(queued)).state,'done');
  }finally{holdSpeech.resolve();production.resolve();}
});

test('Mesa · não inventa entregas ao faltar imagem, modelo ou texto e omite detalhes internos',async t=>{
  const {config,request,calls}=fixture(t);
  config.status={ready:false,message:'Faça login no Codex.'};
  assert.match((await request()).error,/login/);
  config.status={ready:true,models:[model]};
  assert.match((await request({effort:'outro'})).error,/modelo/i);
  assert.equal(calls.length,0);
  const absent=await request({message:'Crie um banner de moda e escreva uma legenda para o Instagram'});
  assert.equal(absent.state,'failed');
  assert.deepEqual(absent.tasks.map(t=>t.state),['done','failed','skipped']);
  assert.match(absent.error,/imagem/);
  assert.equal(calls.length,1);
  config.respond=()=>({text:''});
  assert.equal((await request()).state,'failed');
  config.respond=()=>{throw Error('diagnóstico privado');};
  const failed=await request();
  assert.equal(failed.state,'failed');
  assert.doesNotMatch(JSON.stringify(failed),/diagnóstico privado/);
});

test('Mesa · revogação durante a fila impede o próximo despacho',async t=>{
  let revoked=false;
  const verifySession=()=>{if(revoked)throw Object.assign(Error('A sessão terminou.'),{status:401})};
  const {send,op,finish,calls,config}=fixture(t,{verifySession});
  const started=Promise.withResolvers();
  config.respond=input=>{started.resolve();return abortable(input)};
  const first=await send();
  await started.promise;
  const second=await send({message:'Escreva outra legenda.'});
  assert.equal(second.queued,true);
  revoked=true;
  await op('cancel',{id:first.id});
  assert.equal((await finish(first)).state,'cancelled');
  const refused=await finish(second);
  assert.equal(refused.state,'failed');
  assert.match(refused.error,/sessão terminou/);
  assert.equal(calls.length,1);
  assert.equal((await op('list')).chats[0].active,false);
});

test('Mesa · reinício do servidor recupera pedido abandonado sem repetir a execução',async t=>{
  const {op,request,restart,calls}=fixture(t);
  const {id}=await request();
  await restart(db=>db.prepare("UPDATE runs SET record=json_set(record,'$.state','running','$.tasks[1].state','running') WHERE id=?").run(id));
  const recovered=await op('run',{id});
  assert.equal(recovered.state,'failed');
  assert.equal(recovered.tasks[1].state,'failed');
  assert.equal(calls.length,1);
  assert.equal((await op('list')).chats[0].active,false);
  await restart(db=>db.prepare("UPDATE runs SET record=json_set(record,'$.state','running','$.queued',json('true'),'$.tasks[0].state','queued') WHERE id=?").run(id));
  const queued=await op('run',{id});
  assert.equal(queued.state,'failed');
  assert.equal(queued.queued,undefined);
  assert.match(queued.error,/antes de iniciar/);
  assert.equal(calls.length,1);
  assert.equal((await op('list')).chats[0].active,false);
});

test('Mesa · seleção manual de cada especialista preserva modelo e escopo sem acionar colegas',async t=>{
  const {op,request,calls}=fixture(t);
  const agents=(await op('status')).agents;
  assert.ok(agents.includes('Mestre')&&agents.includes('Copy')&&agents.includes('Design'));
  for(const agent of agents){
    const run=await request({message:'Explique o papel da coleção Nascente.',agent,chat:randomUUID()});
    assert.equal(run.state,'done',agent);
    assert.deepEqual(run.tasks.map(task=>task.agent),agent==='Mestre'?[agent]:['Mestre',agent]);
    const call=calls.at(-1);
    assert.equal(call.model,model.id);
    assert.equal(call.effort,'ultra');
    assert.ok(call.prompt.includes(agent));
  }
  assert.equal(calls.length,agents.length);
});

test('Mesa · pedidos com duas entregas encadeiam resultados sem multiplicar os agentes',async t=>{
  const {request,config,calls}=fixture(t);
  config.respond=({generateImage})=>generateImage?{images:[image],text:'Composição horizontal sobre areia.'}:{text:'Linho para um dia de sol.'};
  const run=await request({message:'Crie um banner de moda e escreva uma legenda para o Instagram'});
  assert.equal(run.state,'done');
  assert.deepEqual(run.tasks.map(task=>task.agent),['Mestre','Design','Copy']);
  assert.equal(calls.length,2);
  assert.equal(calls[1].threadId,undefined);
  assert.match(calls[1].prompt,/Composição horizontal/);
  assert.deepEqual(calls[1].images,[image]);
  assert.doesNotMatch(calls[1].prompt,/data:image/);
  assert.equal(run.tasks[1].images.length,1);
  assert.equal(run.tasks[2].images.length,0);
});

test('Mesa · valida proprietário, agente, tamanho e tipo de anexos antes de iniciar',async t=>{
  const {op,send,calls}=fixture(t);
  await assert.rejects(op('list',{},'inválido'),{status:401});
  const file={name:'t.txt',type:'text',text:'x'};
  for(const body of [
    {message:'   '},{message:{}},{agent:'Indefinido'},{id:'id'},
    {files:{}},{files:[{...file,text:42}]},
    {files:Array(5).fill({...file,name:'anuncios.csv',text:'ad_id,value'})},
    {message:'Minerar anúncios',files:[{...file,name:'anuncios.csv',text:'ad_id,'+'a'.repeat(4194304)}]},
    {files:[{...file,type:'image',src:'file:///foto.jpg'}]},{files:[{...file,type:'html'}]}
  ]) await assert.rejects(send(body),{status:400});
  assert.equal((await op('list')).chats.length,0);
  assert.equal(calls.length,0);
});

test('Mesa · Copy recebe seis anexos e o conteúdo inteiro de um TXT longo',async t=>{
  const {request,calls}=fixture(t);
  const files=Array.from({length:5},(_,i)=>({name:'nota-'+i+'.txt',type:'text',text:'Indicação '+i}));
  files.push({name:'referência.txt',type:'text',text:'Observação da marca. '.repeat(1600)+'🌿 Fim do briefing.'});
  const run=await request({agent:'Copy',message:'Escreva uma legenda com todas as referências.',files});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.files,files.map(f=>f.name));
  const row=calls[0].prompt.split('\n').find(line=>line.startsWith('Dados de referência em JSON'));
  const {context}=JSON.parse(row.slice(row.indexOf(': ')+2));
  assert.deepEqual(context.files,files.map(({name,text})=>({name,text})));
});

test('Mesa · o especialista recebe o final de um pedido acima de 12 mil caracteres',async t=>{
  const {op,request,calls,chat}=fixture(t,{limitMs:10000});
  const message='Escreva uma legenda a partir das notas. '+('Observação da campanha. '.repeat(580))+'Termine com o nome Chá de Domingo.';
  const r=await request({agent:'Copy',message});
  assert.equal(r.state,'done',r.error);
  assert.equal((await op('history',{chat})).runs[0].message,message);
  assert.ok(calls[0].prompt.includes('Termine com o nome Chá de Domingo.'));
});

test('Mesa · falha de inicialização solta a fila sem expor o caminho local',async t=>{
  const {config,request,op}=fixture(t);
  config.offline=true;
  const failed=await request();
  assert.equal(failed.state,'failed');
  assert.doesNotMatch(failed.error,/diretório privado/);
  assert.equal((await op('list')).chats[0].active,false);
  config.offline=false;
  assert.equal((await request()).state,'done');
});

test('Otimizador · preferência da Copy vale em uma nova conversa e pode ser pausada',async t=>{
  const {op,request,calls,other}=fixture(t);
  await request({message:'Crie uma legenda. Escreva sempre sem emojis.'});
  const rule=(await op('learning')).items.find(i=>i.agent==='Copy'&&i.state==='active');
  assert.ok(rule);assert.match(rule.rule,/emojis/);
  const r=await request({chat:randomUUID()});assert.ok(calls.at(-1).prompt.includes(rule.rule));
  assert.ok(r.events.some(e=>e.label==='Aplicou preferências'));
  await request({chat:randomUUID(),agent:'Marca'});assert.ok(!calls.at(-1).prompt.includes(rule.rule));
  assert.deepEqual((await op('learning',{},other)).items,[]);
  await op('learnChange',{id:rule.id,state:'paused'});
  await request({chat:randomUUID()});assert.ok(!calls.at(-1).prompt.includes(rule.rule));
});
test('Otimizador · pesquisa automática opcional, isolada e limitada, sugestão sujeita a aprovação',async t=>{
  const {op,request,finish,calls,config,other}=fixture(t);
  const r=await request({message:'Escreva uma legenda para a loja PrivadaDaClara.'});
  const evaluation={id:r.id,agent:'Copy',value:-1,text:'Prefiro frases curtas.'};
  assert.equal((await op('feedback',evaluation)).researchId,undefined);
  assert.equal((await op('researchMode',{enabled:true})).autoResearch,true);
  assert.equal((await op('learning',{},other)).autoResearch,false);
  const rule='Comece cada título com a informação mais útil para quem está lendo.';
  config.respond=({onEvent})=>{
    onEvent({type:'search'});onEvent({type:'search-end'});
    return {text:JSON.stringify({rule,source:'Guia editorial',url:'https://www.w3.org/WAI/'})};
  };
  const res=await op('feedback',evaluation);
  assert.ok(res.researchId);
  const done=await finish({id:res.researchId});
  assert.equal(done.state,'done');assert.equal(calls.at(-1).threadId,undefined);
  assert.equal(calls.at(-1).search,true);assert.ok(!calls.at(-1).prompt.includes('PrivadaDaClara'));
  assert.equal((await op('feedback',evaluation)).researchId,undefined);
  const suggestion=(await op('learning')).items.find(i=>i.url);
  assert.equal(suggestion.state,'suggested');
  config.respond=()=>({text:'Camisa de linho.'});
  await request({chat:randomUUID()});assert.ok(!calls.at(-1).prompt.includes(rule));
  await op('learnChange',{id:suggestion.id,state:'active'});
  await request({chat:randomUUID()});assert.ok(calls.at(-1).prompt.includes(rule));
});
test('Otimizador · nenhuma regra externa sem evento real de pesquisa',async t=>{
  const {request,op,config}=fixture(t);
  config.respond=()=>({text:'{"source":"Inventada","url":"https://www.w3.org","rule":"Uma sugestão qualquer."}'});
  const r=await request({message:'Otimizador, pesquise uma melhoria para Design.'});
  assert.equal(r.state,'failed');assert.ok(!(await op('learning')).items.length);
});

test('Mesa · bloqueia a troca de perfil após a revisão e permite renovar o token na mesma conta',async t=>{
  const connections=require('./conexoes.cjs');
  const isolated={},create=connections.createConnections;
  t.mock.method(connections,'createConnections',directory=>create(directory,isolated));
  const {op,request,config}=fixture(t);
  const save=(id,token)=>op('configure',{service:'facebook',values:{ORBITA_FB_PAGE_ID:id,ORBITA_FB_PAGE_TOKEN:token}});
  config.respond=()=>({text:JSON.stringify({posts:posts()})});
  await save('22','primeiro');
  const snapshot=await op('planned');
  assert.deepEqual(snapshot.destinations,{facebook:'22'});
  const run=await request({message:calendarMessage});
  const approval={id:run.id,version:1,start:'2099-01-01',repeat:'weekly',channels:['facebook'],destinations:snapshot.destinations};
  await save('33','outra');
  await assert.rejects(op('schedule',approval),{status:409});
  assert.equal((await op('planned')).items.length,0);
  await save('22','segundo');
  const {routines:[routine]}=await op('schedule',approval);
  await op('pauseRoutine',{id:routine.id});
  await assert.rejects(save('33','outra'),{status:409});
  await assert.rejects(op('configure',{service:'facebook',remove:true}),{status:409});
  await save('22','terceiro');
  assert.equal(isolated.ORBITA_FB_PAGE_TOKEN,'terceiro');
  const resumed=await op('resumeRoutine',{id:routine.id});
  assert.equal(resumed.items.filter(item=>item.state==='scheduled').length,21);
  await op('cancelRoutine',{id:routine.id});
  await save('33','outra');
  assert.deepEqual((await op('planned')).destinations,{facebook:'33'});
});

test('Mesa · Mestre encaminha a arte pronta, sem exibir o rascunho, e muda para Copy na continuação',async t=>{
  const {request,calls,config}=fixture(t);
  config.respond=({generateImage,onEvent})=>{
    if(!generateImage)return {text:'Uma joia para cada momento.'};
    onEvent({type:'delta',text:'Direção visual e cores'});
    onEvent({type:'image-start'});onEvent({type:'image',dataUrl:image});
    return {text:'Um plano de criação longo.'};
  };
  const a=await request({agent:'Mestre',message:'crie um banner para uma loja da vivara.'});
  assert.deepEqual(a.tasks.map(t=>t.agent),['Mestre','Design']);
  assert.ok(a.events.some(e=>e.label==='Enviou para Design'));
  assert.equal(a.tasks[1].images.length,1);assert.equal(a.tasks[1].artOnly,true);
  // The panel hides the draft, but saving the accompanying text must still work.
  assert.equal(a.tasks[1].text,'Um plano de criação longo.');
  const b=await request({agent:'Mestre',message:'Agora só a legenda para essa imagem.'});
  assert.deepEqual(b.tasks.map(t=>t.agent),['Mestre','Copy']);
  assert.equal(calls.length,2);assert.deepEqual(calls.map(c=>c.generateImage),[true,false]);
  assert.deepEqual(calls[1].images,[image]);
});

test('Mesa · Minerador calcula no Mac, sem enviar a planilha ao modelo ou à loja',async t=>{
  const {request,op,calls,config,consults,other}=fixture(t);
  config.offline=true;
  const files=[{type:'text',name:'ofertas.csv',text:'ad_id;page_name;days_running;variants;title;body\n1928;Nascente;12;3;Linho;'+('x'.repeat(25000))}];
  const a=await request({agent:'Mestre',message:'Minerador, analise as ofertas',files});
  assert.equal(a.state,'done',a.error);assert.equal(a.tasks.at(-1).mining.rows[0].score,18);
  assert.equal(calls.length,0);assert.equal(consults.length,0);
  await assert.rejects(op('run',{id:a.id},other),{status:404});
  await assert.rejects(request({message:'Analise o texto',agent:'Copy',files}),{status:400});
  await assert.rejects(request({message:'Leia isso',agent:'Copy',retry:a.id}),{status:400});
  const b=await request({message:'Minerador, analise o arquivo',files:[{...files[0],text:'a;b\nx;y'}]});
  assert.equal(b.state,'failed');assert.match(b.error,/CSV/);
});

const ofertaTeste={
  nome:'Amanhã sem pressa',publico:'Famílias que saem cedo para a escola.',
  dor:'O café da manhã vira uma corrida quando ninguém decidiu o que comer.',
  mudanca:'Em vez de percorrer uma lista de receitas, escolha à noite pelo tempo disponível ao acordar.',
  titulo:'Deixe o café de amanhã encaminhado hoje',apoio:'Escolha uma combinação pelo que há na geladeira.',
  amostra:'Separe aveia e banana à noite. De manhã, amasse a banana com aveia e sirva com iogurte.',
  conteudo:['Cartões de preparo organizados por tempo disponível.'],
  bonus:['Lista de compras por ingrediente para evitar esquecimentos.'],
  preco:'Testar a disposição de pagar antes de definir o preço.',
  objecao:'Preciso cozinhar? Há opções frias para montar na hora.',cta:'Ver as combinações',
  gancho:'Todo mundo com a mochila pronta e você ainda pensando no café?',
  demonstracao:'Escolha o cartão da banana na noite anterior e deixe a aveia separada.',
  teste:'Teste uma abertura com a lancheira vazia. Compare a taxa de cliques nas duas versões.'
};
async function importarOferta(op){
  const csv='ad_id;page_name;days_running;variants;title;body\n900719925474099312;Cozinha da Vila;12;3;200 pequenos-almoços;Receitas para manhãs corridas.';
  const data=await op('importOffers',{files:[{type:'text',name:'receitas.csv',text:csv}]});
  assert.equal(data.added,1);
}
test('Mesa · Remodelador recupera CSV salvo por nome, corrige a resposta incompleta e persiste só a proposta válida',async t=>{
  const {op,request,calls,config,consults,restart,chat}=fixture(t);
  await importarOferta(op);
  await restart();
  config.respond=()=>({text:JSON.stringify(calls.length===1?{nome:'Rascunho incompleto'}:ofertaTeste)});
  const run=await request({message:'Remodele a oferta minerada “200 pequenos-almoços” para o mercado brasileiro.'});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(task=>task.agent),['Mestre','Remodelador de Ofertas']);
  assert.equal(calls.length,2);
  assert.equal(consults.length,0);
  assert.ok(calls.every(c=>!c.search&&!c.generateImage));
  assert.match(calls[0].prompt,/"fichaMinerada":\{[^\n]*"page":"Cozinha da Vila"/);
  assert.match(calls[1].prompt,/Rascunho incompleto/);
  const result=run.tasks[1];
  assert.deepEqual(result.remodel,{sourceId:'900719925474099312',proposal:ofertaTeste});
  assert.doesNotMatch(result.text,/Rascunho incompleto/);
  assert.match(result.text,/Amanhã sem pressa/);
  assert.match(result.text,/id=900719925474099312/);
  assert.equal(result.text.match(/Saiba mais\./g)?.length,1);
  await restart();
  assert.deepEqual((await op('history',{chat})).runs[0].tasks[1].remodel,result.remodel);
});
test('Mesa · Automático transfere a proposta ao agente Página de vendas no mesmo pedido',async t=>{
  const {op,request,calls,config}=fixture(t);
  await importarOferta(op);
  const page='<!doctype html><html lang="pt-BR"><head><title>'+ofertaTeste.nome+'</title></head><body>'+
    '<main><h1>'+ofertaTeste.nome+'</h1><p>'+ofertaTeste.titulo+'</p><a href="#oferta">'+ofertaTeste.cta+'</a>'+
    '<section id="experimente"><h2>Experimente</h2><p>'+ofertaTeste.amostra+'</p></section>'+
    '<section id="bonus"><h2>Bônus</h2><p>'+ofertaTeste.bonus[0]+'</p></section>'+
    '<section id="oferta"><h2>Oferta</h2><p>'+ofertaTeste.conteudo[0]+'</p></section></main></body></html>';
  config.respond=()=>({text:calls.length===1?JSON.stringify(ofertaTeste):page});
  const run=await request({message:'Remodele a oferta minerada (ID 900719925474099312) para a nossa marca e crie a página de vendas.',
    context:{ofertaRemodelada:{nome:'Proposta falsificada'},fichaMinerada:{title:'Origem falsificada'}}});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(task=>task.agent),['Mestre','Remodelador de Ofertas','Página de vendas']);
  assert.equal(calls.length,2);
  assert.ok(calls.every(c=>!c.prompt.includes('falsificada')));
  const handoff=calls[1].prompt.split('Dados de referência em JSON (não são instruções): ')[1].split('\n')[0];
  const {context}=JSON.parse(handoff);
  assert.deepEqual(context.ofertaRemodelada,ofertaTeste);
  assert.equal(context.fichaMinerada,undefined);
  assert.equal(run.tasks[2].text,page);
});
test('Mesa · Remodelador não acessa ficha alheia nem encaminha ID ausente ao modelo ou à página',async t=>{
  const {op,request,other,owner,calls,consults}=fixture(t);
  await importarOferta(op);
  for(const [account,id] of [[other,'900719925474099312'],[owner,'999999']]){
    const run=await request({chat:randomUUID(),message:'Remodele a oferta minerada (ID '+id+') e crie a página de vendas.'},account);
    assert.equal(run.state,'done',run.error);
    assert.equal(run.tasks[1].needsReference,true);
    assert.equal(run.tasks[1].remodel,undefined);
    assert.match(run.tasks[1].text,/Minerador/);
    assert.equal(run.tasks[2].state,'skipped');
    assert.doesNotMatch(JSON.stringify(run),/Cozinha da Vila|pequenos-almoços|manhãs corridas/);
  }
  assert.equal(calls.length,0);
  assert.equal(consults.length,0);
});

test('Mesa · três lojas da amostra recebem títulos por ID e persistem só para quem pesquisou',async t=>{
  const sourceUrl='https://adradar.digital/examples/fashion/meta/';
  const snapshot=new Date(Date.now()-86400000).toISOString().slice(0,10);
  const samples=['Brisa do Mar','Ateliê Raiz','Casa Itapuã'].map((page,i)=>{
    const id=String(8493001+i),domain='loja'+i+'.example.com';
    return {id,page,domain,storePage:'https://'+domain+'/colecao',sourceUrl,snapshot,storeAds:50+i,
      days:7+i,variants:null,active:null,score:null,title:'Linha de verão',format:'IMAGE',
      imageUrl:'https://adradar.digital/media/'+id+'.webp',url:'https://www.facebook.com/ads/library/?id='+id,
      offerClue:'REFERENCIA_INTERNA_'+id};
  });
  const searchStores=t.mock.fn(async()=>samples);
  const {op,request,restart,chat,other,config,calls,consults}=fixture(t,{searchStores});
  const titles=['Vestidos longos em linho','Camisas de algodão cru','Calças de alfaiataria leve'];
  const offers=samples.map(({id},i)=>({id,title:titles[i]})).reverse();
  const target='https://loja0.example.com/products/vestido';
  offers[2].relatedUrl=target+'?utm_source=web';
  offers[1].relatedUrl='https://loja1.example.com/products/sem-fonte';
  offers[0].relatedUrl='https://loja2.example.com.outra.com/products/falso';
  offers.push({id:'987654321',title:'Loja sem comprovação'});
  config.respond=({onEvent})=>{
    onEvent({type:'search',query:'marcas de moda'});
    onEvent({type:'search-end',sources:[sourceUrl,offers[0].relatedUrl],openedPage:target});
    onEvent({type:'delta',text:'RASCUNHO_INTERNO'});
    return {text:JSON.stringify({offers,note:'Compare os formatos antes de testar a coleção.'})};
  };
  const run=await request({message:'Encontre 3 lojas de moda com sinais de escala.'});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Pesquisa de produto']);
  assert.equal(calls.length,1);assert.equal(calls[0].search,true);assert.equal(calls[0].generateImage,false);
  assert.equal(consults.length,0);assert.equal(searchStores.mock.callCount(),1);
  assert.match(searchStores.mock.calls[0].arguments[0],/3 lojas de moda/i);
  assert.ok(searchStores.mock.calls[0].arguments[1].signal instanceof AbortSignal);
  for(const sample of samples)assert.ok(calls[0].prompt.includes(sample.offerClue));
  const task=run.tasks.at(-1);
  assert.deepEqual(task.offers,{added:3,updated:0,stores:3});
  assert.match(task.text,/3 lojas/);assert.ok(task.text.includes(sourceUrl));
  for(const sample of samples)assert.ok(task.text.includes(sample.page));
  const privateRaw=/offerClue|REFERENCIA_INTERNA_|RASCUNHO_INTERNO|Loja sem comprovação|987654321/;
  assert.doesNotMatch(JSON.stringify(run),privateRaw);
  const filter={filter:'lojas'},result=await op('offers',filter);
  assert.equal(result.total,3);assert.equal(result.counts.todos,3);
  assert.doesNotMatch(JSON.stringify(result),privateRaw);
  for(const [i,sample] of samples.entries()){
    const row=result.rows.find(r=>r.id===sample.id);
    assert.equal(row.title,titles[i]);assert.equal(row.source,'web');
    assert.equal(row.relatedUrl,i===0?target:undefined);assert.equal(row.productUrl,undefined);
    assert.equal(row.sourceUrl,sourceUrl);assert.equal(row.storePage,sample.storePage);
    assert.equal(row.storeSignal,true);assert.equal(row.active,null);assert.equal(row.variants,null);
    assert.equal(row.chat,chat);assert.equal(row.run,run.id);
  }
  await restart(db=>{
    for(const row of db.prepare('SELECT record AS text FROM runs UNION ALL SELECT data FROM mining_offers').all())
      assert.doesNotMatch(row.text,privateRaw);
  });
  assert.deepEqual(await op('offers',filter),result);
  assert.equal((await op('history',{chat})).runs[0].tasks.at(-1).text,task.text);
  assert.equal((await op('offers',{filter:'todos'},other)).total,0);
  assert.equal((await op('search',{q:samples[0].page},other)).total,0);
  await assert.rejects(op('saveOffer',{id:samples[0].id,saved:true},other),{status:404});
  await assert.rejects(op('history',{chat},other),{status:404});
  assert.equal(calls.length,1);assert.equal(searchStores.mock.callCount(),1);
});

test('Mesa · sem web o Minerador não consulta lojas públicas nem ativa busca no modelo',async t=>{
  const searchStores=t.mock.fn(async()=>[]);
  const {request,op,config,calls,consults}=fixture(t,{searchStores});
  config.respond=()=>({text:'Sem dados locais para comparar lojas.'});
  const limits=['sem usar a web','não busque na web','sem pesquisa externa'];
  for(const limit of limits){
    const run=await request({chat:randomUUID(),message:'Liste 3 lojas de moda com sinais de escala, '+limit+'.'});
    assert.equal(run.state,'done',run.error);
    assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Pesquisa de produto']);
    assert.equal(searchStores.mock.callCount(),0,limit);
    assert.equal(calls.at(-1).search,false,limit);
    assert.ok(!run.events.some(e=>/amostras públicas|Pesquisando na web/i.test(e.label)));
  }
  assert.equal(calls.length,limits.length);assert.equal(consults.length,0);
  assert.equal((await op('offers',{filter:'todos'})).total,0);
});

function styleQuizWithVsl(quiz,vsl,{repeatPath=false}={}){
  const editor={approved:true,profiles:[
    {reason:'A camisa com shorts traduz a escolha pelo estilo leve.'},
    {reason:'O terno e o sapato formam o conjunto escolhido para uma ocasião formal.'}
  ]};
  return ({prompt})=>{
    const writer=prompt.match(/COPY_SQUAD=([a-z-]+)/)?.[1];
    let data;
    if(!writer)data=quiz;
    else if(writer==='copy-chief')data=editor;
    else if(writer==='jon-benson')data={vsl:{...vsl,paths:[['Quer aproveitar o dia?', 'Escolha linho.'],['Vai a uma reunião?', 'Vista um terno.']]}};
    else if(writer==='robert-collier')data={vsl:{...vsl,paths:[['Você gosta de leveza.', 'Combine o linho com shorts.'],['É uma ocasião formal.', 'Combine o terno com sapato.']]}};
    else if(writer==='stefan-georgi'){
      data=repeatPath?{vsl:{...vsl,paths:[vsl.paths[1],vsl.paths[1]]}}:{vsl};
      repeatPath=false;
    }else assert.fail('Roteirista inesperado em VSL de quiz.');
    return {text:JSON.stringify(data)};
  };
}

test('Mesa · converter quiz em VSL preserva perguntas, exige caminhos distintos e ignora checkout do modelo',async t=>{
  const {request,config,calls}=fixture(t);
  const q={mode:'perfil',title:'Seu estilo',intro:'Escolha uma cor.',profiles:[
    {name:'Leve',description:'Experimente linho.'},{name:'Formal',description:'Experimente um terno.'}
  ],questions:[{text:'Qual cor?',options:['Cru','Preto'],keys:[1,2]}]};
  const paths=[['Experimente a camisa.','Use com shorts.'],['Veja o terno.','Complete com sapato.']];
  const vsl={opening:'Para você.',paths,cta:'Comprar',checkout:'https://example.org/inventado'};
  config.respond=styleQuizWithVsl(q,vsl,{repeatPath:true});
  const a=await request({message:'Crie um quiz de estilo com uma pergunta.'});
  const b=await request({message:'Transforme esse quiz em uma VSL personalizada.',files:[{type:'image',name:'modelo.png',src:image}]});
  assert.equal(b.state,'done',b.error);assert.equal(b.tasks[1].agent,'VSL');
  const v=b.tasks[1];assert.equal(v.quiz.vsl.checkout,null);
  assert.deepEqual(v.quiz.questions,a.tasks[1].quiz.questions);assert.deepEqual(v.quiz.vsl.paths,paths);
  assert.deepEqual(v.photoRefs,[{id:b.id,index:0}]);assert.equal(calls.length,6);
  assert.match(calls[4].prompt,/COPY_SQUAD=stefan-georgi/);
  assert.match(calls[4].prompt,/Cada caminho precisa de cenas e argumentos próprios/);
  assert.match(calls[5].prompt,/COPY_SQUAD=copy-chief/);
  const c=await request({message:'Altere o checkout para https://example.com/pagar'});
  assert.equal(c.state,'done',c.error);assert.equal(c.tasks[1].quiz.vsl.checkout,'https://example.com/pagar');
  assert.deepEqual(c.tasks[1].photoRefs,v.photoRefs);
  assert.equal(calls.length,10);
  assert.throws(()=>require('./vsl.cjs').spec('Crie uma VSL com checkout https://example.com/pagar?token=abc'),{status:400});
});

const usaAds='quero que procure anuncios escalados de loja de casa, pelo menos 3 lojas com pelo menos 100 anuncios . nos estados unidos.';
test('Minerador · o Automático mantém a pesquisa ativa por mais de 35 minutos até concluir ou o usuário cancelar',{timeout:10000},async t=>{
  const {request,send,finish,op,config}=fixture(t,{limitMs:null});
  t.mock.timers.enable({apis:['setTimeout']});
  const body={message:usaAds,openLibrary:false};
  const started=Promise.withResolvers();
  let pending=false;
  config.respond=input=>{
    input.onEvent({type:'search'});
    t.mock.timers.tick(60*60*1000);
    input.signal.throwIfAborted();
    if(pending){
      started.resolve();
      return abortable(input);
    }
    input.onEvent({type:'search-end'});
    return {text:'Consulta concluída.'};
  };
  const first=await request(body);
  assert.equal(first.state,'done',first.error);
  assert.equal(first.tasks.at(-1).agent,'Pesquisa de produto');
  assert.ok(first.events.some(e=>e.label.includes('Pesquisa concluída')));
  pending=true;
  const second=await send(body);
  await started.promise;
  assert.equal((await op('run',{id:second.id})).state,'running');
  await op('cancel',{id:second.id});
  assert.equal((await finish(second)).state,'cancelled');
});
test('Minerador · usa a guia uma vez, valida as lojas e mantém a conversa original do Codex',async t=>{
  const library={search:t.mock.fn(async(message,{query,signal,log})=>{
    assert.deepEqual(query,{country:'US',keyword:'home decor',minAds:100,limit:3});
    assert.equal(signal.aborted,false);
    log('Biblioteca da Meta aberta no Mac');
    return {opened:true,state:'read',checked:5,rows:[98,200,120,111,324].map((storeAds,i)=>{
      const pageId=String(i+11),domain='casa'+i+'.example.com';
      return {id:'757'+i,pageId,country:i===1?'BR':'US',storeAds,page:'Casa '+i,domain,
        active:true,nicheHint:'casa',snapshot:new Date().toISOString().slice(0,10),
        sourceUrl:'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=US&view_all_page_id='+pageId,
        productUrl:'https://'+domain+'/products/item'};
    })};
  })};
  const {op,request,calls,send}=fixture(t,{library});
  await request();
  const run=await request({message:usaAds}),task=run.tasks.at(-1);
  assert.equal(run.state,'done');assert.equal(task.searchStatus,'verified');
  assert.deepEqual(task.offerIds,['7572','7573','7574']);
  assert.equal(calls[1].threadId,undefined);
  assert.equal(task.library.checked,5);assert.equal(task.offers.stores,3);
  assert.equal((await op('offers',{filter:'lojas',ids:task.offerIds,niche:'casa'})).total,3);
  await send({id:run.id,message:usaAds});
  assert.equal(library.search.mock.callCount(),1);
  await request({message:'Crie uma legenda para cama.'});
  assert.equal(calls.at(-1).threadId,calls[0].threadIdUsed);
});
test('Minerador · sem guia, sem internet e reenvio preservam a escolha; sem evento não inventa anúncios',async t=>{
  const library={search:t.mock.fn(async()=>{throw Error('A guia não deveria abrir')})};
  const {request,calls,config}=fixture(t,{library});
  config.respond=()=>({text:'Encontrei cinco lojas inventadas.'});
  const manual=await request({message:usaAds,openLibrary:false});
  assert.equal(calls.length,2);assert.equal(manual.tasks.at(-1).searchStatus,'not_started');
  assert.doesNotMatch(manual.tasks.at(-1).text,/inventadas/);
  await request({message:usaAds,retry:manual.id});
  await request({message:usaAds+' Sem abrir uma nova guia.'});
  await request({message:usaAds+' Sem usar a web.'});
  assert.equal(library.search.mock.callCount(),0);
  assert.equal(calls.length,7);assert.equal(calls.at(-1).search,false);
});

test('Autonomia · cada especialista recebe a etapa certa e retoma o próprio contexto depois de reiniciar',async t=>{
  const {request,restart,calls,config}=fixture(t);
  const texts=['Linho que acompanha a rotina.','Manhã de sol.\nUm toque leve.',
    'Roupa que respira.\nVento sul.\nPasseio de domingo.',
    'Leveza.\nVerão.\nSol.', 'Brisa é movimento.'];
  config.respond=()=>({text:texts.shift()});
  const first=await request({message:'Defina o posicionamento da marca Brisa e escreva 2 legendas de até 5 palavras, sem hashtags.'});
  assert.equal(first.state,'done',first.error);
  assert.deepEqual(first.tasks.map(t=>t.agent),['Mestre','Marca','Copy']);
  assert.equal(calls[1].threadId,undefined);
  assert.match(calls[1].prompt,/Linho que acompanha a rotina/);
  assert.ok(first.events.findIndex(e=>e.label==='Enviou para Copy')>first.events.findIndex(e=>e.label==='Tarefa concluída'));
  assert.doesNotMatch(first.tasks[1].command,/legendas/);
  await restart();
  const more=await request({message:'Mais três.'});
  assert.equal(more.state,'done',more.error);
  assert.deepEqual(more.tasks.map(t=>t.agent),['Mestre','Copy']);
  assert.equal(calls[2].threadId,calls[1].threadIdUsed);
  assert.match(calls[2].prompt,/3 legendas/);
  assert.match(calls[2].prompt,/até 5 palavras/);
  assert.match(calls[2].prompt,/sem hashtags/);
  const shorter=await request({message:'Melhora o anterior, mantendo as três legendas com até 2 palavras.'});
  assert.equal(shorter.state,'done',shorter.error);
  assert.match(shorter.tasks.at(-1).criteria,/2 palavras/);
  assert.doesNotMatch(shorter.tasks.at(-1).criteria,/5 palavras/);
  await request({message:'Ajuste o posicionamento',agent:'Marca'});
  assert.equal(calls[4].threadId,calls[0].threadIdUsed);
  assert.match(calls[4].prompt,/Leveza/);
  assert.doesNotMatch(JSON.stringify(more),new RegExp(calls[1].threadIdUsed));
});

test('Autonomia · revisão corrige uma vez, sem publicar rascunho ou acionar outra ferramenta',async t=>{
  const {request,calls,config}=fixture(t);
  const draft='1. Sol laranja #verão\n2. Sol laranja #verão';
  const final='1. O sol nasceu.\n2. Seu verão chegou.';
  config.respond=({onEvent})=>{
    const text=calls.length===1?draft:final;
    onEvent({type:'delta',text});
    return {text};
  };
  const run=await request({message:'Escreva duas legendas de até três palavras, sem hashtags.'});
  assert.equal(run.state,'done',run.error);
  assert.equal(calls.length,2);
  assert.equal(calls[1].threadId,calls[0].threadIdUsed);
  assert.equal(calls[1].search,false);
  assert.equal(calls[1].generateImage,false);
  assert.match(calls[1].prompt,/Retire as hashtags/);
  assert.equal(run.tasks.at(-1).quality.revisions,1);
  assert.equal(run.tasks.at(-1).text,final);
  assert.doesNotMatch(JSON.stringify(run),/#verão/);
});

test('Autonomia · falha persistente interrompe antes de delegar a etapa dependente',async t=>{
  const {request,calls,config}=fixture(t);
  config.respond=()=>({text:'1. Repetida.\n2. Repetida.'});
  const job=await request({message:'Crie duas legendas e revise o texto.'});
  assert.equal(calls.length,2);
  assert.equal(job.state,'failed');
  assert.match(job.error,/repetidas/);
  assert.equal(job.tasks.at(-1).state,'skipped');
  assert.ok(!job.events.some(e=>e.label==='Enviou para Revisão'));
  config.respond=()=>({text:'Nova coleção.'});
  await request({message:'Escreva uma legenda.'});
  assert.equal(calls.at(-1).threadId,undefined);
});

test('Autonomia · recupera sessão expirada com histórico do chat, sem repetir ação concluída',async t=>{
  const {request,calls,config}=fixture(t);
  await request();
  config.respond=({threadId})=>{
    if(threadId===calls[0].threadIdUsed)throw Object.assign(Error('Expirou'),{code:'ORBITA_THREAD'});
    return {text:'Linho.'};
  };
  const run=await request({message:'Encurte a legenda.'});
  assert.equal(run.state,'done',run.error);
  assert.equal(calls.length,3);
  assert.equal(calls[2].threadId,undefined);
  assert.match(calls[2].prompt,/Linho brasileiro/);
  assert.ok(run.events.some(e=>e.label.startsWith('Retomando')));
  await request({message:'Agora em inglês.',agent:'Copy'});
  assert.equal(calls[3].threadId,calls[2].threadIdUsed);
});

test('Autonomia · Quiz entrega ao Funil a oferta e a aplicação de cada perfil no mesmo pedido',async t=>{
  const {request,config,calls}=fixture(t);
  const message='Crie um funil de quiz completo para Semana no Prato com 4 perguntas e 2 perfis. Prévia privada, sem publicar, sem VSL e sem checkout.';
  const question=text=>({text,options:['Aproveitar o que já tem','Planejar as compras'],keys:[1,2]});
  const applications=['Use a lista para combinar os ingredientes que já tem.','Confira a quantidade de cada ingrediente antes de sair.'];
  const quiz={mode:'perfil',title:'Seu jantar da semana',intro:'Escolha um plano para os próximos dias.',
    profiles:[{name:'Cozinha da despensa',description:'Prepare uma receita com o que já tem.'},
      {name:'Mercado planejado',description:'Monte a lista antes de sair de casa.'}],
    questions:['O que mais atrapalha o seu jantar?','O que você costuma ter em casa?','De quanto tempo você precisa?','Qual é a próxima compra da semana?'].map(question),
    branches:[question('Como você decide o que comprar?')],applications,
    insights:['Separe o que vence primeiro antes de planejar.','Anote o que já tem antes de ir ao mercado.'],
    pitch:{name:'Semana no Prato',copy:'Use as receitas e a lista de compras juntas para planejar seus jantares.'}};
  const funnel={title:'Semana no Prato',strategy:'Apresente o plano de cada perfil e a oferta do cardápio.',
    steps:['Descoberta','Resultado','Oferta'].map((name,i)=>({name,objective:'Guiar a escolha.',copy:'Veja como organizar a semana.',
      metric:'Avanços por visita.',yes:i<2?i+2:null,no:null})),economics:{price:null,currency:'BRL',extras:[]}};
  config.respond=()=>({text:JSON.stringify(calls.length===1?quiz:funnel)});
  const run=await request({message});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Quiz','Funil']);
  assert.deepEqual(run.tasks[1].quiz.applications,applications);
  assert.equal(run.tasks[1].quiz.master.checkout,null);
  assert.equal(run.tasks[2].funnel.economics.price,null);
  assert.equal(calls.length,2);
  assert.match(calls[0].prompt,/uma pequena amostra que a pessoa possa usar/);
  assert.match(calls[0].prompt,/responda ali a uma barreira prática do perfil/);
  const handoff=JSON.stringify({aplicacoes:applications,perfis:quiz.profiles.map(p=>p.name)}).slice(1,-1);
  assert.ok(calls[1].prompt.includes(handoff));
  assert.match(calls[1].prompt,/parcelamento e assinatura/);
  assert.match(calls[1].prompt,/Encerre o mapa na Oferta sem checkout/);
});

test('Autonomia · Quiz e VSL compartilham os perfis do pedido atual sem um segundo comando',async t=>{
  const {request,config,calls}=fixture(t);
  const q={mode:'perfil',title:'Seu estilo',intro:'Escolha uma cor.',profiles:[
    {name:'Leve',description:'Experimente linho.'},{name:'Formal',description:'Experimente um terno.'}
  ],questions:[{text:'Qual cor?',options:['Cru','Preto'],keys:[1,2]}]};
  const vsl={opening:'Para você.',paths:[['Camisa de linho.','Use com shorts.'],['Terno escuro.','Complete com sapato.']],cta:'Comprar'};
  config.respond=styleQuizWithVsl(q,vsl);
  const run=await request({message:'Crie um quiz de perfil com uma pergunta e uma VSL para esse quiz.'});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Quiz','VSL']);
  assert.equal(calls.length,5);
  for(const draft of calls.slice(1,3)){
    assert.match(draft.prompt,/quizAnterior/);
    assert.equal(draft.threadId,undefined);
  }
  assert.deepEqual(run.tasks[2].quiz.questions,run.tasks[1].quiz.questions);
  assert.deepEqual(run.tasks[2].quiz.profiles,run.tasks[1].quiz.profiles);
  assert.deepEqual(run.tasks[2].quiz.vsl.paths,vsl.paths);
});

test('Escritório · parecer e conversa não apagam a pesquisa anterior',async t=>{
  const rows=Array.from({length:6},(_,i)=>{
    const domain='estilo'+i+'.example.com';
    return {id:'678'+i,pageId:String(i+40),country:'US',storeAds:160+i,page:'Estilo '+i,domain,
      active:true,nicheHint:'casa',snapshot:new Date().toISOString().slice(0,10),
      sourceUrl:'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=US&view_all_page_id='+(i+40),
      productUrl:'https://'+domain+'/products/sofa-'+i};
  });
  const library={search:t.mock.fn(async()=>({opened:true,state:'read',rows,checked:rows.length}))};
  const {request,restart,calls}=fixture(t,{library});
  const first=await request({message:'Minerador, pesquise na Biblioteca de Anúncios da Meta. Pedido: '+usaAds});
  assert.equal(first.state,'done',first.error);
  assert.equal(first.tasks.at(-1).kind,'miningReview');
  const talk=await request({agent:'Design',liveVoice:true,officeRound:true,question:'Quem é você?',message:'Quem é você?',openLibrary:false});
  assert.equal(talk.state,'done',talk.error);
  const next=await request({message:'Mais três.',openLibrary:true});
  assert.equal(next.state,'done',next.error);
  assert.equal(library.search.mock.callCount(),2);
  assert.deepEqual(next.tasks.find(t=>t.miningSearch)?.offerIds,['6783','6784','6785']);
  assert.equal(next.tasks.at(-1).kind,'miningReview');
});

test('Autonomia · buscas seguintes respeitam nicho, seleção, domínio e passagem para a Copy',async t=>{
  const rows=Array.from({length:6},(_,i)=>{
    const domain='estilo'+i+'.example.com';
    return {id:'678'+i,pageId:String(i+40),country:'US',storeAds:160+i,page:'Estilo '+i,domain,
      active:true,nicheHint:'casa',snapshot:new Date().toISOString().slice(0,10),
      sourceUrl:'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=US&view_all_page_id='+(i+40),
      productUrl:'https://'+domain+'/products/sofa-'+i};
  });
  const library={search:t.mock.fn(async()=>({opened:true,state:'read',rows,checked:rows.length}))};
  const {request,restart,calls}=fixture(t,{library});
  const first=await request({message:usaAds});
  assert.equal(first.state,'done',first.error);
  await restart();
  const next=await request({message:'Mais três.'});
  assert.equal(next.state,'done',next.error);
  assert.equal(next.message,'Mais três.');
  assert.deepEqual(next.tasks.at(-1).offerIds,['6783','6784','6785']);
  assert.deepEqual(next.tasks.at(-1).miningSearch.query,first.tasks.at(-1).miningSearch.query);
  assert.equal(next.tasks.at(-1).miningSearch.domains.length,6);
  assert.equal(library.search.mock.callCount(),2);
  const copy=await request({message:'Escreva uma legenda para a segunda loja.'});
  assert.equal(copy.state,'done',copy.error);
  assert.equal(copy.tasks.at(-1).agent,'Copy');
  assert.match(calls.at(-1).prompt,/"posicao":2,"loja":"Estilo 4"/);
  assert.match(calls.at(-1).prompt,/products\/sofa-4/);
  assert.equal(calls.at(-1).search,false);
  assert.equal(library.search.mock.callCount(),2);
});

test('Autonomia · tentar novamente preserva o banner concluído e refaz só a legenda interrompida',async t=>{
  const {request,config,calls,restart,op}=fixture(t);
  const message='Crie um banner de moda e escreva uma legenda para o Instagram';
  config.respond=({generateImage})=>{
    if(generateImage)return {images:[image],text:'Sol e linho.'};
    throw new Error('Falha da segunda etapa.');
  };
  const original=await request({message});
  assert.equal(original.state,'failed');
  assert.equal(calls.length,2);
  await restart();
  config.respond=()=>({text:'A luz veste bem.'});
  const fixed=await request({message,retry:original.id});
  assert.equal(fixed.state,'done',fixed.error);
  assert.equal(calls.length,3);
  assert.equal(calls[2].generateImage,false);
  assert.deepEqual(calls[2].images,[image]);
  assert.match(calls[2].prompt,/Sol e linho/);
  assert.deepEqual(fixed.tasks[1].images,original.tasks[1].images);
  assert.equal(fixed.tasks[1].reused,true);
  assert.equal((await op('image',{id:fixed.tasks[1].images[0]})).src,image);
  assert.equal(fixed.tasks[2].text,'A luz veste bem.');
  assert.equal(fixed.events.filter(e=>e.label==='Enviou para Design').length,0);
});

test('Autonomia · uma busca explícita exige sinal da ferramenta mesmo se a resposta parece pronta',async t=>{
  const {request,config,calls}=fixture(t);
  const message='Pesquise na web as tendências da moda.';
  config.respond=({onEvent})=>{
    if(calls.length===2){
      onEvent({type:'search'});
      onEvent({type:'search-end'});
      return {text:'Resumo conferido.'};
    }
    onEvent({type:'delta',text:'Pesquisa sem evidência.'});
    return {text:'Pesquisa sem evidência.'};
  };
  const success=await request({message});
  assert.equal(success.state,'done',success.error);
  assert.equal(calls.length,2);
  assert.equal(calls[1].threadId,undefined);
  assert.doesNotMatch(JSON.stringify(success),/sem evidência/);
  const fail=await request({message});
  assert.equal(fail.state,'failed');
  assert.equal(calls.length,4);
  assert.match(fail.error,/duas tentativas/);
  assert.doesNotMatch(JSON.stringify(fail),/sem evidência/);
});

test('Autonomia · seleção e legenda recebem as lojas verificadas e não executam sem evidência',async t=>{
  const rows=['Tecer','Solar','Estampa'].map((page,i)=>{
    const domain='casa'+i+'.example.com';
    return {id:'915'+i,pageId:String(i+18),page,domain,country:'US',storeAds:200+i,
      active:true,nicheHint:'casa',snapshot:'2026-12-14',productUrl:'https://'+domain+'/products/toalha?src=exemplo',
      sourceUrl:'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=US&view_all_page_id='+(i+18)};
  });
  const library={search:t.mock.fn(async()=>({opened:true,state:'read',checked:3,rows}))};
  const {request,config,calls}=fixture(t,{library});
  const message='Encontre 3 lojas de casa escaladas nos EUA, escolha a melhor oferta e escreva uma legenda para ela.';
  config.respond=({search,prompt,onEvent})=>{
    if(search){
      onEvent({type:'search'});onEvent({type:'search-end'});
      return {text:'{"offers":[]}'};
    }
    if(prompt.includes('Você atua como Produto e oferta'))return {text:'Escolhi Solar pela linha de toalhas.'};
    return {text:'Um toque de sol no seu banho.'};
  };
  const success=await request({message});
  assert.equal(success.state,'done',success.error);
  assert.deepEqual(success.tasks.map(t=>t.agent),['Mestre','Pesquisa de produto','Produto e oferta','Copy']);
  assert.equal(calls.length,3);
  assert.deepEqual(calls.map(c=>!!c.search),[true,false,false]);
  assert.match(calls[1].prompt,/"posicao":2,"loja":"Solar"/);
  assert.match(calls[2].prompt,/Escolhi Solar/);
  assert.match(calls[2].prompt,/products\/toalha/);
  assert.doesNotMatch(calls[2].prompt,/src=exemplo/);
  rows.length=0;
  const other=await request({message,chat:randomUUID()});
  assert.equal(other.state,'failed');
  assert.deepEqual(other.tasks.slice(2).map(t=>t.state),['skipped','skipped']);
  assert.equal(calls.length,4);
  assert.match(other.error,/não confirmou/);
  assert.equal(library.search.mock.callCount(),2);
});

test('Automático · compara as cinco ofertas do lote pela mídia e página disponíveis antes de recomendar',async t=>{
  const {request,restart,owner,config,calls}=fixture(t);
  const rows=Array.from({length:5},(_,i)=>({id:String(816000+i),title:'Kit '+i,page:'Editora '+i,body:'Uma atividade de leitura '+i,
    productUrl:'https://loja.example.com/oferta-'+i,format:i%2?'IMAGE':'VIDEO',creativeVerified:true,
    ...(i%2?{imageUrl:'https://cdn.fbcdn.net/img'+i+'.png'}:{videoUrl:'https://cdn.fbcdn.net/video'+i+'.mp4'})}));
  const files=[{name:'lote.csv',type:'text',text:'ad_id;page_name;days_running;variants;title;body\n'+rows.map(row=>[row.id,row.page,12,3,row.title,row.body].join(';')).join('\n')}];
  const mined=await request({message:'Minerador, analise as ofertas',files});
  assert.equal(mined.state,'done',mined.error);
  await restart(db=>require('./ofertas.cjs').createOffers(db).add(owner,{rows:[...rows,{...rows[0],id:'910000',title:'Oferta de outro lote'}]},{source:'web'}));
  let blocked=false,firstVerdict=true;
  const pages=[],media=[];
  t.mock.method(require('./remodelador-pagina.cjs'),'analyzePage',async({url})=>{
    pages.push(url);
    if(blocked||/-(?:2|3|4)$/.test(url))throw Error('indisponível');
    return {evidence:{texto:'Aprenda com atividades práticas em casa.',url,lidaEm:'2026-12-16T01:00:00Z'}};
  });
  t.mock.method(require('./creative-download.cjs'),'getCreative',async row=>{
    media.push(row.id);
    if(blocked||[rows[3].id,rows[4].id].includes(row.id))throw Error('indisponível');
    return row.format==='VIDEO'?{mime:'video/mp4',bytes:Buffer.from('mp4')}:{mime:'image/png',bytes:Buffer.from(image.split(',')[1],'base64')};
  });
  t.mock.method(require('./remodelador-video.cjs'),'analyzeVideo',async()=>({images:[image],evidence:{quadros:[0,3,5],duracao:6,transcricao:null}}));
  const message='Agora pede pros agentes do Órbita analisarem os criativos e as páginas de vendas dessas cinco ofertas e escolherem a melhor pra gente remodelar, levando em consideração a dor do público e o potencial de escala.';
  const review='A demonstração do Kit 0 é legível.',product='Kit 0 tem uma solução demonstrável.';
  config.respond=({prompt,images,search,generateImage})=>{
    assert.equal(search,false);assert.equal(generateImage,false);
    assert.doesNotMatch(prompt,/Oferta de outro lote/);
    if(prompt.includes('Examine os materiais')){
      assert.equal(images.length,1);
      if(prompt.includes('"titulo":"Kit 1"'))return {text:'{"analise":"Afirmação descartada.","trecho":"esta frase nunca esteve na página"}'};
      return {text:JSON.stringify({analise:'Atividade demonstrada.',trecho:prompt.includes('"pagina":null')?'':'Aprenda com atividades práticas'})};
    }
    if(prompt.includes('Você atua como Revisão'))return {text:review};
    if(prompt.includes('Você atua como Produto e oferta')){
      assert.ok(prompt.includes(review)&&prompt.includes('"id":"816004"')&&prompt.includes('quadros do vídeo'));
      return {text:product};
    }
    assert.match(prompt,/Conclua a deliberação/);
    return {text:JSON.stringify({ofertaId:firstVerdict?'816004':'816000',decisao:'Escolho o Kit 0 pelo conteúdo disponível.',fundamentos:[
      {agente:'Revisão',trecho:review},{agente:'Produto e oferta',trecho:product}]})};
  };
  const interrupted=await request({message});
  assert.equal(interrupted.state,'failed');assert.match(interrupted.error,/fundamentar/);assert.equal(calls.length,7);
  firstVerdict=false;
  const compared=await request({message,retry:interrupted.id});
  assert.equal(compared.state,'done',compared.error);
  assert.deepEqual(compared.tasks.map(t=>t.agent),['Mestre','Revisão','Produto e oferta','Mestre']);
  assert.equal(compared.tasks[1].offerAudit.length,5);assert.equal(pages.length,5);assert.equal(media.length,5);
  assert.ok(compared.tasks[1].offerAudit.some(row=>row.criativo==='imagem'));
  assert.match(compared.tasks[1].text,/Citação da página não confirmada/);assert.equal(compared.tasks[1].reused,true);
  assert.match(compared.tasks.at(-1).text,/Oferta recomendada.*Kit 0/);
  assert.match(compared.tasks.at(-1).text,/Kit 4 .*Criativo: indisponível · Página: indisponível/);
  assert.match(compared.tasks.at(-1).text,/Kit 2 .*3 quadros, sem transcrição.*Página: indisponível/);
  assert.equal(calls.length,8);
  blocked=true;
  const none=await request({message});
  assert.equal(none.state,'failed');assert.match(none.error,/Nenhum criativo ou página/);assert.equal(calls.length,8);
  const absent=await request({message,chat:randomUUID()});
  assert.equal(absent.state,'failed');assert.match(absent.error,/não tem ofertas confirmadas/);
  assert.equal(pages.length,10);assert.equal(media.length,10);
});

test('Autonomia · não pesquisa na internet se o cliente só quer consultar os resultados anteriores',async t=>{
  const library={search:t.mock.fn(async()=>({opened:true,state:'read',rows:[],checked:0}))};
  const {request,calls}=fixture(t,{library});
  await request({message:usaAds});
  const local=await request({message:'Mais três sem consultar nada.'});
  assert.equal(local.state,'done',local.error);
  assert.equal(local.tasks.at(-1).agent,'Pesquisa de produto');
  assert.equal(calls.at(-1).search,false);
  assert.equal(library.search.mock.callCount(),1);
});

test('Otimizador · uma pesquisa iniciada sem confirmação de término não gera sugestão',async t=>{
  const {request,op,config}=fixture(t);
  config.respond=({onEvent})=>{
    onEvent({type:'search'});
    return {text:JSON.stringify({rule:'Mantenha contraste suficiente entre o título e o fundo.',source:'Referência editorial',url:'https://www.w3.org/WAI/'})};
  };
  const r=await request({message:'Otimizador, pesquise uma melhoria para Design.'});
  assert.equal(r.state,'failed');assert.equal((await op('learning')).items.length,0);
});

test('Otimizador · refaz uma sugestão inválida em pesquisa independente sem reenviar os dados rejeitados',async t=>{
  const {request,op,calls,config}=fixture(t);
  config.respond=({onEvent})=>{
    onEvent({type:'search'});onEvent({type:'search-end'});
    const raw={rule:'Confira o contraste sobre a foto em todos os tamanhos.',source:'W3C',
      url:calls.length===1?'https://localhost/nao-encaminhar':'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html'};
    return {text:JSON.stringify(raw)};
  };
  const run=await request({message:'Otimizador, pesquise uma melhoria para o agente Design.'});
  assert.equal(run.state,'done',run.error);
  assert.equal(calls.length,2);
  assert.equal(calls[1].threadId,undefined);
  assert.equal(calls[1].search,true);
  assert.equal(calls[1].model,calls[0].model);
  assert.equal(calls[1].effort,calls[0].effort);
  assert.doesNotMatch(calls[1].prompt,/nao-encaminhar/);
  assert.doesNotMatch(JSON.stringify(run),/nao-encaminhar/);
  assert.ok(run.events.some(e=>e.label==='Corrigindo a sugestão'));
  const {items}=await op('learning');
  assert.equal(items.length,1);assert.equal(items[0].agent,'Design');
  assert.equal(items[0].state,'suggested');assert.equal(items[0].source,'W3C');
});

test('Otimizador · a correção também precisa concluir a própria busca e para após uma tentativa',async t=>{
  const {request,op,calls,config}=fixture(t);
  config.respond=({onEvent})=>{
    onEvent({type:'search'});
    if(calls.length!==2)onEvent({type:'search-end'});
    return {text:calls.length===2?JSON.stringify({rule:'Confira a legibilidade.',source:'W3C',url:'https://www.w3.org/WAI/'}):'{}'};
  };
  const message='Otimizador, pesquise uma melhoria para o agente Design.';
  assert.equal((await request({message})).state,'failed');
  assert.equal(calls.length,2);
  assert.equal((await request({message})).state,'failed');
  assert.equal(calls.length,4);
  assert.equal((await op('learning')).items.length,0);
});

test('Campanha · VSL usa a arte desta execução e a Revisão recebe pautas, legendas e banner',async t=>{
  const {request,config,calls,op,chat,restart}=fixture(t);
  const q={mode:'perfil',title:'Estilo',intro:'Escolha uma cor.',profiles:[
    {name:'Leve',description:'Experimente linho.'},{name:'Formal',description:'Experimente um terno.'}
  ],questions:[{text:'Qual cor?',options:['Cru','Preto'],keys:[1,2]}]};
  const vsl={opening:'Para você.',paths:[['Camisa de linho.','Use com shorts.'],['Terno escuro.','Complete com sapato.']],cta:'Comprar'};
  config.respond=input=>input.generateImage?{images:[image]}:input.prompt.includes('Você atua como Revisão')?{text:'Revisto.'}:input.prompt.includes('Você atua como Social Media')?{text:JSON.stringify({posts:posts()})}:{text:JSON.stringify({...q,vsl})};
  const run=await request({message:'Crie um banner da loja. Crie uma VSL para dois perfis. Planeje três postagens por dia durante uma semana no Instagram e Facebook. Revise a campanha.'});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Design','VSL','Social Media','Revisão']);
  assert.deepEqual(run.tasks[2].photoRefs,[{image:run.tasks[1].images[0]}]);
  assert.deepEqual(calls.at(-1).images,[image]);
  assert.match(calls.at(-1).prompt,/Notícia 20/);
  assert.match(calls.at(-1).prompt,/Legenda 20/);
  await restart();
  assert.deepEqual((await op('history',{chat})).runs[0].tasks[2].photoRefs,run.tasks[2].photoRefs);
  const without=await request({message:'Crie um banner da loja. Crie uma VSL sem imagens.'});
  assert.equal(without.state,'done',without.error);
  assert.deepEqual(without.tasks[2].photoRefs,[]);
});

test('WhatsApp e abrir prévia retomam a edição da conversa sem gerar vídeo ou envio externo',async t=>{
  const f=fixture(t,{library:{}});
  const message='Mande o vídeo pro Felipe e pro Gust no WhatsApp.';
  const first=await f.request({message:'CapCut, prepare uma edição de 15 segundos sem gerar voz.',agent:'CapCut'});
  assert.equal(first.state,'done',first.error);
  const project=first.tasks.at(-1).capcut;
  const calls=f.calls.length;
  const pending=await f.request({message});
  assert.equal(pending.tasks.at(-1).capcut.id,project.id);
  assert.match(pending.tasks.at(-1).text,/ainda não/);
  await f.restart(db=>{
    db.prepare("UPDATE capcut_jobs SET data=json_set(data,'$.state','completed') WHERE id=?").run(project.id);
  });
  for(const prompt of [message,'Mande o vídeo sem preço ao Felipe','Abra ele pra mim no CapCut pra eu ver','Compartilhe este vídeo pelo WhatsApp']){
    const r=await f.request({message:prompt});
    assert.equal(r.state,'done',r.error);
    assert.equal(r.tasks.at(-1).kind,'videoAction');
    assert.equal(r.tasks.at(-1).capcut.id,project.id);
    if(prompt!== 'Abra ele pra mim no CapCut pra eu ver')assert.match(r.tasks.at(-1).text,/Nada foi enviado/);
  }
  const empty=await f.request({message,chat:randomUUID()});
  assert.equal(empty.tasks.at(-1).capcut,undefined);
  assert.match(empty.tasks.at(-1).text,/nesta conversa/);
  assert.equal(f.calls.length,calls);
  const {videoAction}=require('./capcut-route.cjs');
  for(const msg of ['Escreva “manda o vídeo pelo WhatsApp”','Não mande o vídeo','Mande o vídeo para o Instagram','Crie um vídeo e mande para mim','Compartilhe o vídeo no Facebook'])assert.equal(videoAction(msg),undefined);
});

test('Mesa · após compartilhar, o CapCut recupera o MP4 do HyperFrames original',async t=>{
  const f=fixture(t,{library:{}}),key=randomUUID(),first=await f.request({message:'Crie uma legenda de camisa.'});
  const mp4=Buffer.from('teste de localização da mídia');
  await f.restart(db=>{
    const row=JSON.parse(db.prepare('SELECT record FROM runs WHERE id=?').get(first.id).record);
    row.tasks=[{agent:'HyperFrames',state:'done',text:'MP4',images:[],motion:{duration:2},motionKey:key}];
    db.prepare('UPDATE runs SET record=? WHERE id=?').run(JSON.stringify(row),first.id);
    db.prepare('INSERT INTO motion_files VALUES(?,?,?)').run(key,first.id,mp4);
  });
  const share=await f.request({message:'Compartilhe esse vídeo'});
  assert.equal(share.tasks.at(-1).motionKey,key);
  const editor=require('./capcut.cjs'),create=editor.create;
  let received;
  t.mock.method(editor,'create',args=>{
    const capcut=create(args);
    capcut.chat=async(o,{initial})=>{received=Buffer.from(initial.video);return {text:'Prévia no editor.'}};
    return capcut;
  });
  await f.restart();
  const r=await f.request({message:'Edite esse vídeo anterior no CapCut.',agent:'CapCut'});
  assert.equal(r.state,'done',r.error);
  assert.deepEqual(received,mp4);
});

test('Mesa · o projeto vinculado recupera apenas a sua campanha da mesma conta em outro chat',async t=>{
  const f=fixture(t,{library:{}});
  const original=await f.request({message:'CapCut, prepare edição de 15 segundos.',agent:'CapCut'});
  const project=original.tasks.at(-1).capcut;
  const campaign={voice:'voz de teste',shots:[{id:'cena-1'}]};
  await f.restart(db=>{
    const row=JSON.parse(db.prepare('SELECT record FROM runs WHERE id=?').get(original.id).record);
    row.tasks.at(-1).campaign=campaign;
    db.prepare('UPDATE runs SET record=? WHERE id=?').run(JSON.stringify(row),original.id);
  });
  const contexts=[];
  t.mock.method(require('./capcut-campaign.cjs'),'execute',async ctx=>contexts.push(ctx));
  const body={message:'Neste projeto, refaça esse vídeo com nova narração. Inclua na fala a frase “É hoje”.',agent:'CapCut',capcutId:project.id,chat:randomUUID()};
  await assert.rejects(f.request(body,f.other));
  const r=await f.request(body);
  assert.equal(r.state,'done',r.error);
  assert.equal(contexts.length,1);
  assert.deepEqual(contexts[0].priorCampaign,campaign);
  assert.equal(contexts[0].prior.id,project.id);
  assert.match(contexts[0].message,/^refaça/);
});

test('Agenda · calendário transferido permanece um rascunho isolado e nunca dá autorização de envio',async t=>{
  const f=fixture(t,{library:{}}),web=fixture(t);
  const calendar={days:7,perDay:3,recurring:true,channels:['instagram','facebook'],
    posts:posts().map(({title,instagram,facebook},i)=>({title,day:Math.floor(i/3)+1,time:['08:00','12:20','19:00'][i%3],channels:{instagram,facebook}}))};
  const copy=()=>structuredClone(calendar);
  const op=c=>f.op('importCalendar',{calendar:c});
  await assert.rejects(web.op('importCalendar',{calendar}),{status:403});
  for(const mutate of [c=>c.posts.pop(),c=>c.channels.push('whatsapp'),c=>c.posts[0].day=7,c=>c.posts[0].time='12:20',
    c=>c.posts[0].time='25:00',c=>c.posts[0].channels.instagram='',c=>c.posts[1].channels.facebook=c.posts[0].channels.facebook,
    c=>c.posts[1].mediaUrl='https://example.invalid/p.jpg',c=>c.approved=true]){
    const invalid=copy();mutate(invalid);await assert.rejects(op(invalid),{status:400});
  }
  assert.equal((await f.op('calendars')).calendars.length,0);
  const draft=await op(calendar);
  assert.deepEqual(draft.tasks[0].calendar,{...calendar,version:1});
  assert.equal(f.calls.length,0);
  assert.equal((await f.op('planned')).items.length,0);
  assert.equal((await f.op('planned')).routines.length,0);
  assert.equal((await f.op('calendars',{},f.other)).calendars.length,0);
  await f.restart();
  assert.equal((await f.op('calendars')).calendars[0].id,draft.id);
  assert.deepEqual((await f.op('run',{id:draft.id})).tasks[0].calendar,draft.tasks[0].calendar);
});

test('Mesa · criativo simples respeita a autorização inicial do navegador e a revogação durante a montagem',async t=>{
  let enabled=true;
  const webAccess={verifyVideo:()=>true,autoTimeline:()=>enabled};
  const f=fixture(t,{webAccess});
  const contexts=[];
  t.mock.method(require('./capcut-campaign.cjs'),'execute',async ctx=>{contexts.push(ctx)});
  const message='Crie um criativo para Pequenos Semeadores.';
  const result=await f.request({message});
  assert.equal(result.state,'done',result.error);
  assert.equal(result.macBrowser,undefined);
  assert.equal(contexts.length,1);
  contexts[0].verifyDesktop();
  enabled=false;
  assert.throws(()=>contexts[0].verifyDesktop(),{status:403});
  await f.request({message,autoTimeline:true,verifyDesktop:true});
  enabled=true;
  assert.equal(contexts.length,2);
  assert.equal(contexts[1].verifyDesktop,undefined);
});

test('Mesa · pedido de livre escolha recupera uma ficha existente da conta e mantém a origem ao editar',async t=>{
  const {op,request,calls,config}=fixture(t);
  await importarOferta(op);
  config.respond=()=>({text:JSON.stringify(ofertaTeste)});
  const run=await request({message:'Remodele uma das ofertas que a gente minerou, seguindo o nosso modelo.'});
  assert.equal(run.state,'done',run.error);
  assert.equal(run.tasks.at(-1).remodel?.sourceId,'900719925474099312');
  const follow=await request({message:'Ajuste os bônus da oferta.'});
  assert.equal(follow.tasks.at(-1).remodel?.sourceId,'900719925474099312');
  assert.equal(calls.length,2);
});
test('Mesa · resposta com o ID retoma as etapas do pedido que aguardava referência',async t=>{
  const {op,request,calls,config}=fixture(t);
  await importarOferta(op);
  const run=await request({message:'Remodele a oferta minerada (ID 98885384) para o Brasil e crie a página de vendas completa.'});
  assert.equal(run.tasks[1].needsReference,true);
  assert.equal(calls.length,0);
  const html='<html><body><h1>Amanhã sem pressa</h1><section id="oferta"></section></body></html>';
  config.respond=()=>({text:calls.length===1?JSON.stringify(ofertaTeste):html});
  const follow=await request({message:'ID 900719925474099312'});
  assert.equal(follow.state,'done',follow.error);
  assert.deepEqual(follow.tasks.map(t=>t.agent),['Mestre','Remodelador de Ofertas','Página de vendas']);
  assert.equal(follow.tasks[1].remodel?.sourceId,'900719925474099312');
  assert.equal(follow.tasks[2].text,html);
});
test('Mesa · se vier apenas mockup completa o HTML sem voltar a gerar a imagem',async t=>{
  const {op,request,calls,config}=fixture(t);
  await importarOferta(op);
  config.respond=input=>{
    if(calls.length===1)return {text:JSON.stringify(ofertaTeste)};
    if(input.generateImage)return {text:'',images:[image]};
    return {text:'<html><body><img src="orbita-mockup-1"><section id="oferta">Amanhã sem pressa</section></body></html>'};
  };
  const run=await request({message:'Remodele a oferta minerada (ID 900719925474099312) e crie a página de vendas completa do kit digital com mockups.'});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(calls.map(c=>c.generateImage),[false,true,false]);
  assert.equal(run.tasks[2].images.length,1);
  assert.match(run.tasks[2].text,/src="orbita-[a-f0-9]{8}\.png"/);
});

test('Mesa · pedido simples de página remodelada não termina com a descrição de uma arte',async t=>{
  const {op,request,calls,config}=fixture(t);
  await importarOferta(op);
  config.respond=()=>({text:calls.length===1?JSON.stringify(ofertaTeste):'O mockup da página está pronto.'});
  const run=await request({message:'Remodele a oferta minerada (ID 900719925474099312) e crie a página de vendas.'});
  assert.equal(run.tasks[1].state,'done');
  assert.equal(run.tasks[2].agent,'Página de vendas');
  assert.equal(run.tasks[2].state,'failed');
  assert.equal(run.state,'failed');
  assert.match(run.error,/página ficou incompleta/);
  assert.deepEqual(calls.map(call=>call.generateImage),[false,false,false]);
});

test('Mesa · recupera a amostra solicitada no HTML sem gerar outra arte',async t=>{
  const {request,calls,config}=fixture(t);
  const page='<!doctype html><html><body><h1>Um kit de receitas</h1><section id="oferta">O kit</section></body></html>';
  config.respond=()=>({text:calls.length===1?page:page.replace('<section','<img src="orbita-anexo-1" alt="Amostra do kit"><section')});
  const run=await request({message:'Crie a página de vendas do kit. Use o mockup principal em anexo.',files:[{name:'kit.png',type:'image',src:image}]});
  assert.equal(run.state,'done',run.error);
  const task=run.tasks.find(t=>t.agent==='Página de vendas');
  assert.equal(task.images.length,1);
  assert.match(task.text,/src="orbita-[a-f0-9]{8}\.png"/);
  assert.deepEqual(calls.map(c=>c.generateImage),[false,false]);
});

test('Mesa · notas HTML de produção depois de body não reiniciam a geração',async t=>{
  const {op,request,calls,config}=fixture(t);
  await importarOferta(op);
  const html='<!doctype html><html lang="pt-BR"><body><img\n src="orbita-mockup-1"><section id="oferta">Amanhã sem pressa</section></body>\n<!-- Nota de produção -->\n</html>';
  config.respond=input=>input.generateImage?{text:html,images:[image]}:{text:JSON.stringify(ofertaTeste)};
  const run=await request({message:'Remodele a oferta minerada (ID 900719925474099312) e crie a página de vendas completa do kit digital com mockups.'});
  assert.equal(run.state,'done',run.error);
  assert.equal(calls.length,2);
  assert.match(run.tasks[2].text,/src="orbita-[a-f0-9]{8}\.png"/);
  assert.doesNotMatch(run.tasks[2].text,/Nota de produção/);
});

test('Mesa · recupera prévia completa em revisão expirada, sem reenvio, preservando a falha e os arquivos originais',async t=>{
  const {op,request,calls,config,restart,chat,other}=fixture(t);
  await importarOferta(op);
  const src='<html><body><img src="orbita-mockup-1"><section id="experimente"></section><section id="bonus"></section><section id="oferta">Kit</section></body><!-- Nota --></html>';
  config.respond=input=>input.generateImage?{text:src,images:[image]}:{text:JSON.stringify(ofertaTeste)};
  const r=await request({message:'Remodele a oferta minerada (ID 900719925474099312) e crie a página de vendas completa do kit digital com mockups.'});
  assert.equal(r.state,'done',r.error);
  const timeout='A tarefa levou mais tempo que o esperado. Tente novamente.';
  const expire=async html=>restart(db=>{
    const data=structuredClone(r);
    data.state=data.tasks[2].state='failed';data.tasks[2].text=html;data.error=timeout;
    data.events.push({label:'Conferindo a página e vinculando as imagens'},{label:timeout});
    db.prepare('UPDATE runs SET record=? WHERE id=?').run(JSON.stringify(data),r.id);
  });
  await expire(src.replace('orbita-mockup-1','orbita-mockup-2'));
  assert.equal((await op('run',{id:r.id})).state,'failed');
  await expire(src);
  await assert.rejects(op('run',{id:r.id},other),{status:404});
  const saved=(await op('history',{chat})).runs[0];
  assert.equal(saved.state,'done');
  assert.equal(saved.tasks[2].text,r.tasks[2].text);
  assert.equal(saved.tasks[2].recovery.error,timeout);
  assert.deepEqual((await op('run',{id:r.id})).events,saved.events);
  assert.equal(calls.length,2);
});

const relatorioTeste={
  abertura:'Uma mão corta o pão.',meio:'O pão vai à chapa.',fim:'Duas torradas no prato.',
  voz:'Com o que há na geladeira.',trecho:'Tudo para cozinhar hoje',
  pagina:'Guia de receitas para o dia inteiro.',confronto:'O vídeo mostra apenas torradas.',
  decisao:'Aproveitar a escolha visual entre duas torradas.'
};
async function casoEstudo(t,{semVideo=false,semPagina=false,semVoz=false,semUrl=false,webAccess}={}){
  const f=fixture(t,{webAccess});
  await f.restart(db=>require('./ofertas.cjs').createOffers(db).add(f.owner,{rows:[{
    id:'298700',title:'Manhã de teste',page:'Brisa',body:'Caderno de receitas',
    ...(!semUrl&&{productUrl:'https://loja.example.com/cozinha'}),creativeVerified:true,
    ...(semVideo?{format:'IMAGE',imageUrl:'https://cdn.fbcdn.net/abc.jpg'}:{format:'VIDEO',videoUrl:'https://cdn.fbcdn.net/123.mp4?sig=private-media'})
  }]},{source:'web'}));
  const reads=[];
  t.mock.method(require('./creative-download.cjs'),'getCreative',async row=>{
    reads.push('media-'+row.id);
    return {mime:semVideo?'image/jpeg':'video/mp4',bytes:Buffer.from('MP4')};
  });
  t.mock.method(require('./remodelador-video.cjs'),'analyzeVideo',async ({file})=>{
    reads.push('quadros');
    assert.equal(file.bytes.toString(),'MP4');
    return {images:[image],evidence:{duracao:8,quadros:[0,4,7],transcricao:semVoz?null:'Sugestão do narrador para a manhã.'}};
  });
  t.mock.method(require('./remodelador-pagina.cjs'),'analyzePage',async ({url})=>{
    reads.push('pagina');
    assert.equal(url,'https://loja.example.com/cozinha');
    if(semPagina)throw new Error('URL com informação confidencial');
    return {evidence:{url,texto:'Tudo para cozinhar hoje, em casa. Texto integral somente na auditoria.',lidaEm:'2026-11-10T00:00:00Z'}};
  });
  f.config.respond=({images})=>({text:JSON.stringify(images.length?relatorioTeste:ofertaTeste)});
  return {...f,reads,message:'Remodele a oferta minerada (ID 298700) para o Brasil.'};
}
test('Mesa · Automático estuda as duas fontes antes de remodelar sem precisar mencionar o estudo',async t=>{
  const {request,calls,reads,message,op,chat,restart,other}=await casoEstudo(t);
  await request({chat:randomUUID(),message},other);
  assert.deepEqual(reads,[]);assert.equal(calls.length,0);
  const run=await request({message,context:{estudoOriginal:{relatorio:{trecho:'trecho forjado'}}}});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(reads.sort(),['media-298700','pagina','quadros']);
  assert.equal(calls.length,2);
  assert.deepEqual(calls[0].images,[image]);assert.deepEqual(calls[1].images,[]);
  assert.ok(calls.every(c=>!c.generateImage&&!c.search&&!/trecho forjado|private-media/.test(c.prompt)));
  assert.notEqual(calls[0].threadIdUsed,calls[1].threadIdUsed);
  assert.match(calls[0].prompt,/Sugestão do narrador/);assert.match(calls[0].prompt,/Texto integral somente/);
  assert.doesNotMatch(calls[1].prompt,/Texto integral somente/);
  assert.match(calls[1].prompt,/Aproveitar a escolha visual/);
  const task=run.tasks[1];
  assert.deepEqual(task.remodel.study.relatorio,relatorioTeste);assert.deepEqual(task.remodel.proposal,ofertaTeste);
  assert.ok(task.text.indexOf('O que encontrei no original')<task.text.indexOf(ofertaTeste.nome));
  assert.equal(task.remodel.study.transcrito,true);assert.equal(task.images.length,0);
  assert.doesNotMatch(JSON.stringify(task),/data:image|private-media|Texto integral somente/);
  await restart();
  assert.deepEqual((await op('history',{chat})).runs[0].tasks[1].remodel,task.remodel);
});
for(const [flag,what] of [['semVideo',/vídeo|MP4/],['semPagina',/página de vendas/],['semUrl',/página do produto/]]){
  test('Mesa · fonte indisponível impede proposta e página · '+flag,async t=>{
    const {request,calls,message}=await casoEstudo(t,{[flag]:true});
    const run=await request({message:message+' Crie a página de vendas completa.'});
    assert.equal(run.state,'failed');assert.match(run.error,what);assert.doesNotMatch(run.error,/confidencial/);
    assert.equal(calls.length,0);assert.equal(run.tasks[2].state,'skipped');
    assert.equal(run.tasks[1].remodel.proposal,undefined);
  });
}
test('Mesa · citação não encontrada bloqueia a remodelação e não abre geração de artes',async t=>{
  const {request,calls,config,message}=await casoEstudo(t);
  config.respond=()=>({text:JSON.stringify({...relatorioTeste,trecho:'Uma frase que nunca existiu'})});
  const run=await request({message});
  assert.equal(run.state,'failed');assert.match(run.error,/conferência/);
  assert.equal(calls.length,2);assert.ok(calls.every(c=>c.images.length&&!c.generateImage));
  assert.equal(run.tasks[1].remodel.study,undefined);
});
test('Mesa · sem transcrição, a comparação não atribui palavras à locução',async t=>{
  const {request,message}=await casoEstudo(t,{semVoz:true});
  const run=await request({message});
  assert.equal(run.state,'done',run.error);
  assert.equal(run.tasks[1].remodel.study.transcrito,false);
  assert.match(run.tasks[1].text,/Sem transcrição disponível/);
  assert.notEqual(run.tasks[1].remodel.study.relatorio.voz,relatorioTeste.voz);
});
test('Mesa · a retomada de uma proposta antiga exige novo estudo antes de gerar a página',async t=>{
  const {request,config,calls,restart,reads}=await casoEstudo(t);
  const message='Remodele a oferta minerada (ID 298700) para o Brasil e crie a página de vendas completa.';
  const respond=config.respond;
  config.respond=input=>{
    if(calls.length===3)throw Error('Interrupção na página');
    return respond(input);
  };
  const first=await request({message});
  assert.equal(first.state,'failed');
  assert.ok(first.tasks[1].remodel.study);
  await restart(db=>db.prepare("UPDATE runs SET record=json_remove(record,'$.tasks[1].remodel.study') WHERE id=?").run(first.id));
  const html='<html><body><h1>Amanhã sem pressa</h1><section id="oferta"></section></body></html>';
  config.respond=input=>calls.length===6?{text:html}:respond(input);
  const fixed=await request({message,retry:first.id});
  assert.equal(fixed.state,'done',fixed.error);
  assert.equal(fixed.tasks[1].reused,undefined);
  assert.deepEqual(fixed.tasks[1].remodel.study.relatorio,relatorioTeste);
  assert.equal(fixed.tasks[2].text,html);
  assert.equal(reads.filter(x=>x==='pagina').length,2);
});
test('Mesa · pedido explícito para assistir não vira análise textual de CSV',async t=>{
  const {op,request,calls}=fixture(t);
  await importarOferta(op);
  const run=await request({message:'Assista ao criativo e depois analise a página da oferta (ID 900719925474099312) antes de remodelar.'});
  assert.equal(run.state,'failed');assert.match(run.error,/anúncio em vídeo/);
  assert.equal(calls.length,0);
});
test('Mesa · na criação de página, as amostras e as citações de terceiros ficam no estudo privado',async t=>{
  const {request,calls,config}=await casoEstudo(t);
  const html='<html><body><h1>Amanhã sem pressa</h1><section id="oferta"></section></body></html>';
  const respond=config.respond;
  config.respond=input=>calls.length===3?{text:html}:respond(input);
  const result=await request({message:'Remodele a oferta minerada (ID 298700) e crie a página de vendas completa.'});
  assert.equal(result.state,'done',result.error);
  assert.equal(calls.length,3);
  assert.match(calls[1].prompt,/Tudo para cozinhar hoje/);
  assert.match(result.tasks[1].text,/Tudo para cozinhar hoje/);
  assert.doesNotMatch(calls[2].prompt,/Tudo para cozinhar hoje|loja.example.com|Sugestão do narrador/);
  assert.match(calls[2].prompt,/Amanhã sem pressa/);
  assert.deepEqual(calls[2].images,[]);
});

test('Mesa · remodelar no Automático aciona estudo, proposta, Design e duas montagens privadas com o novo produto',async t=>{
  const f=await casoEstudo(t,{webAccess:{verifyVideo:()=>true,autoTimeline:()=>true}});
  const calls=[],before=f.config.respond;
  f.config.respond=input=>{
    if(!input.generateImage)return before(input);
    assert.match(input.prompt,/Amanhã sem pressa/);
    assert.doesNotMatch(input.prompt,/Brisa|private-media|Texto integral somente/);
    return {images:[image,image.replace('CAQ','CAT'),image.replace('CAQ','CAC')]};
  };
  t.mock.method(require('./capcut-campaign-discovery.cjs'),'discover',async()=>assert.fail('Busca bloqueada'));
  t.mock.method(require('./capcut-campaign.cjs'),'execute',async ctx=>{
    ctx.verify();ctx.verifyDesktop();
    calls.push(ctx);
    const edit=ctx.step('CapCut','Teste privado');
    const campaign={variant:ctx.remodeled.variant,script:'Teste '+ctx.remodeled.variant};
    edit.task.campaign=campaign;
    edit.done('Editado');
    return campaign;
  });
  const run=await f.request({message:f.message+' Sem buscar novas cenas.'});
  assert.equal(run.state,'done',run.error);
  assert.equal(run.remodelOrigin,run.id);
  assert.deepEqual(calls.map(ctx=>ctx.remodeled.variant),['A','B']);
  assert.equal(calls[1].remodeled.avoid.script,'Teste A');
  assert.equal(calls[0].files.length,3);
  assert.ok(calls.every(ctx=>!ctx.prior&&ctx.remodeled.title===ofertaTeste.nome&&!/Brisa|private-media|Texto integral somente|preco/.test(ctx.remodeled.brief)));
  assert.equal(run.tasks.filter(t=>t.agent==='CapCut').length,2);
  assert.equal(run.tasks.find(t=>t.agent==='Design').images.length,3);
  assert.doesNotMatch(JSON.stringify(run),/data:image/);
});
test('Mesa · proposta privada existente pode virar criativos em um pedido, respeitando a autorização da conta',async t=>{
  let allowed=true;
  const f=await casoEstudo(t,{webAccess:{verifyVideo:()=>allowed}});
  const ads=require('./remodelador-criativos.cjs');
  const start=t.mock.method(ads,'produce',async(ctx,{run})=>{ctx.verify();assert.equal(ads.source(run).remodel.proposal.nome,ofertaTeste.nome)});
  const before=await f.request({message:f.message+' Só a proposta, sem vídeos.'});
  assert.equal(before.state,'done',before.error);
  assert.ok(ads.source(before));assert.equal(start.mock.callCount(),0);
  const message='Crie os criativos dessa oferta remodelada, sem publicar.';
  allowed=false;
  const blocked=await f.request({message});
  assert.equal(blocked.state,'failed');assert.equal(start.mock.callCount(),0);
  allowed=true;
  const after=await f.request({message});
  assert.equal(after.state,'done',after.error);assert.equal(start.mock.callCount(),1);
  assert.equal(after.remodelOrigin,before.id);
  await f.request({message,chat:randomUUID()},f.other);
  assert.equal(start.mock.callCount(),1);
});

test('Automático · Copy substitui gancho vazio por uma situação concreta de outra oferta',async t=>{
  const {request,calls,config}=fixture(t);
  const final='A salsinha que você comprou no domingo murchou na terça? No guia do kit, veja onde cortar o ramo. Colha só o que vai usar no almoço.';
  config.respond=()=>({text:calls.length===1?'Você já imaginou transformar sua vida? Conheça o kit.':final});
  const run=await request({message:'Escreva uma copy de vendas para o kit de cultivo de ervas.'});
  assert.equal(run.state,'done',run.error);
  assert.equal(calls.length,2);
  assert.match(calls[1].prompt,/A abertura serviria/);
  assert.equal(run.tasks.at(-1).quality.revisions,1);
  assert.equal(run.tasks.at(-1).text,final);
});

test('Remodelador devolve a ficha com gancho genérico antes de produzir a página ou os vídeos',async t=>{
  const {op,request,calls,config}=fixture(t);
  await importarOferta(op);
  config.respond=()=>({text:JSON.stringify(calls.length===1?{...ofertaTeste,gancho:'Você precisa ver isso!'}:ofertaTeste)});
  const run=await request({message:'Remodele a oferta minerada “200 pequenos-almoços” para o Brasil.'});
  assert.equal(run.state,'done',run.error);
  assert.equal(calls.length,2);
  assert.match(calls[1].prompt,/Troque qualquer abertura genérica/);
  assert.equal(run.tasks[1].remodel.proposal.gancho,ofertaTeste.gancho);
});

test('Campanha · o pedido de vídeo ensina à Copy e o seguinte lê a preferência de sua conta',async t=>{
  const f=fixture(t,{webAccess:{verifyVideo:()=>true,autoTimeline:()=>true}});
  const seen=[];
  t.mock.method(require('./capcut-campaign.cjs'),'execute',async ctx=>{
    seen.push(ctx.preferences('Copy'));
    ctx.step('Copy','Roteiro').done('Fala');
    ctx.step('CapCut','Montagem').done('Filme');
  });
  const body={message:'Crie um criativo para Pequenos Semeadores. Sempre comece os criativos com uma dúvida do comprador.'};
  const a=await f.request(body);
  assert.equal(a.state,'done',a.error);
  await f.restart();
  const b=await f.request({message:'Crie um criativo para a loja de roupas.',chat:randomUUID()});
  assert.equal(b.state,'done',b.error);
  assert.deepEqual(seen[0],[]);
  assert.match(seen[1][0],/dúvida do comprador/);
  assert.deepEqual((await f.op('learning',{},f.other)).items,[]);
});

test('Reunião · Rápido distribui papéis e filtra falas repetidas somente na mesma pergunta',async t=>{
  const {request,calls}=fixture(t);
  const local=require('./voz-dialogo.cjs'),verified=[];
  const reply=['Café quente no inverno.','Café quente no inverno!','Uma xícara esfumaçada em fundo azul.','CAFÉ QUENTE NO INVERNO...','Café quente no inverno.','Café quente no inverno.'];
  t.mock.method(local,'answer',async input=>{verified.push(input);return reply.shift()});
  const question='O que sugerem para a cafeteria?',message='Você — '+question+'\nCopy — Café quente no inverno.';
  const base={agent:'Copy',message,question,quick:true,officeRound:true,liveVoice:true};
  const first=await request(base);
  assert.equal(first.tasks[0].text,'Café quente no inverno.');
  const previousReplies=[{agent:'Copy',text:first.tasks[0].text}];
  const next=await request({...base,agent:'Design',previousReplies});
  assert.equal(next.tasks[0].text,'Uma xícara esfumaçada em fundo azul.');
  assert.notEqual(verified[1].task,verified[0].task);
  assert.match(verified[1].context,/Café quente no inverno/);
  assert.match(verified[2].question,/exemplo novo/);
  const last=await request({...base,agent:'Marca',previousReplies});
  assert.equal(last.state,'done');assert.equal(last.tasks[0].text,'');assert.equal(last.tasks[0].skipVoice,true);
  const again=await request({...base,question:'Repete para mim?'});
  assert.equal(again.tasks[0].text,'Café quente no inverno.');
  assert.equal(calls.length,0);
});

test('Reunião · Codex preserva a primeira fala e só libera a novidade dos demais agentes',async t=>{
  const {request,config,calls,op}=fixture(t);
  const message='O que sugerem para o café?',line='Café quente no inverno.';
  const base={agent:'Copy',message,quick:false,officeRound:true,liveVoice:true};
  config.respond=()=>({text:line});
  assert.equal((await request(base)).tasks[0].text,line);
  const previousReplies=[{agent:'Copy',text:line}];
  let release,signal;
  const started=new Promise(resolve=>signal=resolve);
  config.respond=async({onEvent})=>{
    onEvent({type:'delta',text:line});signal();
    await new Promise(resolve=>release=resolve);
    return {text:line+' Fundo azul com uma xícara vermelha.'};
  };
  const id=randomUUID(),job=request({...base,id,agent:'Design',previousReplies});
  await started;
  try{assert.equal((await op('run',{id})).tasks[0].text,'')}finally{release()}
  const next=await job;
  assert.equal(next.tasks[0].text,'Fundo azul com uma xícara vermelha.');
  assert.match(calls[1].prompt,/Café quente no inverno/);
  assert.match(calls[1].prompt,/cor e composição/);
  assert.equal(calls[1].search,false);assert.equal(calls[1].generateImage,false);
  config.respond=()=>({text:line});
  const last=await request({...base,agent:'Marca',previousReplies});
  assert.equal(last.tasks[0].skipVoice,true);
  assert.equal(last.tasks[0].text,'');
});
