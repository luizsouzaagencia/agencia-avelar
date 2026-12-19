'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {createBridge} = require('./codex-bridge.cjs');

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgF8AAAAASUVORK5CYII=';
const opts = {model:'example-model',effort:'ultra',prompt:'test'};



// This process stands in for app-server; normal tests never start Codex.
function fakeServer(mode){
  const fs = require('node:fs');
  const assert = require('node:assert/strict');
  const lines = require('node:readline').createInterface({input:process.stdin});
  const send = data=>console.log(JSON.stringify(data));
  const threadId='orbita-private-test-id',turnId='turn-123';
  const event=(method,data={})=>send({method,params:{threadId,turnId,...data}});
  const item=(type,fields={})=>event('item/completed',{item:{type,id:type,...fields}});
  const flags = process.argv.slice(2);
  const state = {shell_tool:false,hooks:false,apps:false,plugins:false,computer_use:false};
  for (const name of Object.keys(state)) assert.equal(flags[flags.indexOf(name)-1],'--disable');
  assert.equal(flags[0],'app-server');
  assert.ok(flags.includes('stdio://'));
  assert.ok(flags.includes('permissions.orbita.filesystem={":workspace_roots"="read"}'));
  assert.equal(process.env.OPENAI_API_KEY,undefined);
  assert.equal(process.env.DATABASE_URL,undefined);
  lines.on('line',raw=>{
    const {id,method,params:p}=JSON.parse(raw);
    fs.appendFileSync('test-events',method+'\n');
    const reply=result=>send({id,result});
    switch(method) {
      case 'initialize': return reply({codexHome:process.cwd()});
      case 'initialized':return;
      case 'account/read':return reply({account:{type:mode==='api'?'apiKey':'chatgpt'}});
      case 'config/read':return reply({config:{model_provider:'openai',features:state,approval_policy:'never',
        mcp_servers:{inherited:{enabled:mode==='mcp'}}}});
      case 'model/list':{
        const sample={model:'example-model',displayName:'Example',defaultReasoningEffort:'max',
          supportedReasoningEfforts:[{reasoningEffort:'max'},{reasoningEffort:'ultra'}]};
        if(mode==='pages'&&p.cursor==='page2')return reply({data:[sample,{...sample,model:'hidden',hidden:true},
          {model:'gpt-6.3-astra',defaultReasoningEffort:'medium',supportedReasoningEfforts:[{reasoningEffort:'ultra'},{reasoningEffort:'ultra'}]}]});
        return reply({data:[sample],nextCursor:['pages','loop'].includes(mode)?'page2':null});
      }
      case 'thread/start':
        assert.equal(p.permissions,'orbita');
        assert.equal(p.approvalPolicy,'never');
        assert.equal(p.useSearchMcp,false);
        assert.deepEqual(p.environments,[]);
        assert.equal(p.ephemeral,true);
        return reply({thread:{id:threadId,ephemeral:mode==='old-cli'?undefined:mode!=='durable'},activePermissionProfile:{id:'orbita'},sandbox:{type:'readOnly',networkAccess:mode==='network'},
          approvalPolicy:'never',modelProvider:'openai',cwd:process.cwd(),instructionSources:[],model:p.model,
          reasoningEffort:mode==='lowered'?'max':p.config.model_reasoning_effort});
      case 'turn/interrupt':return reply({});
      case 'turn/start':{
        assert.equal(p.threadId,threadId);
        assert.equal(p.permissions,'orbita');
        assert.deepEqual(p.environments,[]);
        if(mode==='context')return send({id,error:{code:'context_length_exceeded'}});
        if(mode==='quota')return send({id,error:{code:'usage_limit_reached'}});
        if(mode==='error')return send({id,error:{message:'secret-text',code:-333}});
        reply({turn:{id:turnId}});
        if(mode==='rerouted')event('model/rerouted',{fromModel:p.model,toModel:'another-model'});
        event('item/agentMessage/delta',{threadId:'other-thread',delta:'other-user'});
        event('item/agentMessage/delta',{turnId:'other-turn',delta:'other-turn'});
        event('item/reasoning/textDelta',{delta:'private'});
        if(mode==='tool') return item('commandExecution');
        if(mode==='permission') return send({id:44,method:'item/permissions/requestApproval',params:{}});
        if(mode==='webRejected'||mode==='webFailed'){
          event('item/started',{item:{type:'webSearch',id:'webSearch'}});
          item('webSearch',{...(mode==='webRejected'?{error:'provider error'}:{status:'failed'}),
            results:['https://example.com/unverified']});
        }
        if(mode==='sourceLinks'){
          event('item/started',{item:{type:'webSearch',id:'webSearch'}});
          item('webSearch',{query:'private query',action:{type:'openPage',url:'https://public.example.com/item'},
            results:[{url:'https://example.com/ok'},'http://example.com/skip','data:skip']});
        }
        if(mode==='stream'){
          event('item/started',{item:{type:'webSearch',id:'webSearch'}});
          item('webSearch',{query:'private query'});
        }
        if(mode==='image'){
          assert.equal(p.input[1]?.type,'image');
          assert.equal(flags[flags.indexOf('image_generation')-1],'--enable');
          event('item/started',{item:{type:'imageGeneration',id:'imageGeneration'}});
          item('imageGeneration',{result:p.input[1].url.split(',')[1]});
        }
        if(mode==='file'){
          const dir=process.cwd()+'/generated_images/'+threadId;
          fs.mkdirSync(dir,{recursive:true});
          fs.writeFileSync(dir+'/image.png',Buffer.from(p.input[1].url.split(',')[1],'base64'));
          item('imageGeneration',{savedPath:dir+'/image.png'});
        }
        if(mode==='invalid'){
          fs.writeFileSync('outside.png',Buffer.from(p.input[1].url.split(',')[1],'base64'));
          item('imageGeneration',{savedPath:process.cwd()+'/outside.png'});
        }
        if(mode==='empty') return event('turn/completed',{turn:{id:turnId,status:'completed'}});
        event('item/started',{item:{type:'agentMessage',id:'m',phase:'final_answer'}});
        event('item/agentMessage/delta',{itemId:'m',delta:'Bom '});
        if(mode==='hang') return;
        event('item/agentMessage/delta',{itemId:'m',delta:'dia'});
        item('agentMessage',{id:'m',text:'Bom dia',phase:'final_answer'});
        return event('turn/completed',{turn:{id:turnId,status:'completed'}});
      }
      default:throw Error(method);
    }
  });
}
function temporary(t){
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-codex-test-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  return cwd;
}
function fake(t,mode='stream',cwd=temporary(t)){
  const binary=path.join(cwd,'mock-'+mode);
  fs.writeFileSync(binary,'#!/usr/bin/env node\n('+fakeServer.toString()+')('+JSON.stringify(mode)+');\n',{mode:0o700});
  const bridge=createBridge({cwd,binary});
  t.after(()=>bridge.close());
  return bridge;
}
test('App Server · lista modelos e eventos públicos com escopo do pedido',async t=>{
  const bridge=fake(t);
  assert.deepEqual(await bridge.status(),{ready:true,models:[{id:'example-model',label:'Example',efforts:['max','ultra'],defaultEffort:'max'}]});
  const events=[];
  const result=await bridge.run({...opts,search:true,onEvent:e=>events.push(e)});
  assert.equal(result.effort,'ultra');
  assert.equal(result.text,'Bom dia');
  assert.deepEqual(events,[{type:'thread',threadId:result.threadId},{type:'search'},{type:'search-end'},{type:'delta',text:'Bom '},{type:'delta',text:'dia'}]);
});
test('App Server · encontra Astra 6.3 Ultra nas páginas da conta e detecta mudanças do servidor',async t=>{
  const bridge=fake(t,'pages');
  const info=await bridge.status();
  assert.deepEqual(info.models.map(m=>m.id),['example-model','gpt-6.3-astra']);
  assert.deepEqual(info.models.at(-1).efforts,['ultra']);
  assert.equal(info.models.at(-1).defaultEffort,'ultra');
  const result=await bridge.run({...opts,model:'gpt-6.3-astra'});
  assert.equal(result.model,'gpt-6.3-astra');assert.equal(result.effort,'ultra');
  for(const mode of ['loop','lowered','rerouted'])await assert.rejects(fake(t,mode).run(opts),{code:'ORBITA_MODEL'});
});
test('App Server · usa sessões temporárias e jamais abre ou altera conversas persistentes',async t=>{
  const cwd=temporary(t);
  const first=fake(t,'ok',cwd);
  assert.equal(first.ephemeral,true);
  const {threadId}=await first.run(opts);first.close();
  assert.equal(fs.readdirSync(cwd).filter(f=>f.startsWith('.orbita-session-')).length,0);
  const legacy=path.join(cwd,'.orbita-session-'+threadId);
  fs.writeFileSync(legacy,'legacy');
  const next=fake(t,'ok',cwd);
  await assert.rejects(next.run({...opts,threadId}),{code:'ORBITA_THREAD'});
  await assert.rejects(next.run({...opts,threadId:'../other/session'}),{code:'ORBITA_THREAD'});
  await next.run(opts);
  const methods=fs.readFileSync(path.join(cwd,'test-events'),'utf8').trim().split('\n');
  assert.deepEqual(methods.filter(m=>m.startsWith('thread/')),['thread/start','thread/start']);
  assert.equal(fs.readFileSync(legacy,'utf8'),'legacy');
});
test('App Server · não envia o pedido se o Codex ignorar a opção temporária',async t=>{
  for(const mode of ['old-cli','durable']){
    const cwd=temporary(t);
    await assert.rejects(fake(t,mode,cwd).run(opts),{code:'ORBITA_POLICY'});
    assert.doesNotMatch(fs.readFileSync(path.join(cwd,'test-events'),'utf8'),/turn\/start/);
  }
});
test('App Server · recusa API, servidor MCP ativo, ampliação de acesso e modelo inválido',async t=>{
  for(const mode of ['api','mcp'])assert.equal((await fake(t,mode).status()).ready,false);
  for(const mode of ['network','permission','tool'])await assert.rejects(fake(t,mode).run(opts),{code:'ORBITA_POLICY'});
  for(const change of [{model:'not-listed'},{effort:'not-listed'}])await assert.rejects(fake(t).run({...opts,...change}),{code:'ORBITA_MODEL'});
  await assert.rejects(fake(t,'error').run(opts),e=>e.code==='ORBITA_FAILED'&&!e.message.includes('secret'));
  await assert.rejects(fake(t,'empty').run(opts),{code:'ORBITA_FAILED'});
  await assert.rejects(fake(t,'context').run(opts),{code:'ORBITA_CONTEXT'});
  await assert.rejects(fake(t,'quota').run(opts),{code:'ORBITA_LIMIT'});
});
test('App Server · evita busca alheia ao pedido e interrompe execução ativa',async t=>{
  await assert.rejects(fake(t,'stream').run(opts),{code:'ORBITA_POLICY'});
  const controller=new AbortController(),bridge=fake(t,'hang');
  await assert.rejects(bridge.run({...opts,signal:controller.signal,onEvent(e){if(e.type==='delta')controller.abort();}}),{name:'AbortError'});
  await assert.rejects(bridge.run({...opts,signal:controller.signal}),{name:'AbortError'});
});
test('App Server · a consulta aceita pode ultrapassar quatro minutos e ainda concluir ou ser cancelada',{timeout:10000},async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let advanced=false;
  const result=await fake(t,'stream').run({...opts,search:true,onEvent(e){
    if(e.type==='search'){
      advanced=true;
      t.mock.timers.tick(60*60*1000);
    }
  }});
  assert.ok(advanced);
  assert.equal(result.text,'Bom dia');
  const controller=new AbortController();
  await assert.rejects(fake(t,'hang').run({...opts,signal:controller.signal,onEvent(e){
    if(e.type==='delta'){
      t.mock.timers.tick(60*60*1000);
      setImmediate(()=>controller.abort());
    }
  }}),{name:'AbortError'});
  assert.equal(controller.signal.aborted,true);
});
test('App Server · recebe imagens reais do protocolo e rejeita caminhos fora da sessão',async t=>{
  const args={...opts,generateImage:true,images:[png]};
  const seen=[];
  const result=await fake(t,'image').run({...args,onEvent:e=>seen.push(e)});
  assert.deepEqual(result.images,[png]);assert.equal(seen.find(e=>e.type==='image').dataUrl,png);
  assert.deepEqual((await fake(t,'file').run(args)).images,[png]);
  await assert.rejects(fake(t,'invalid').run(args),{code:'ORBITA_IMAGE'});
  await assert.rejects(fake(t,'ok').run({...args,images:['file:///private/image.png']}),{code:'ORBITA_INPUT'});
});
test('App Server · sessões reais temporárias com contexto reconstituído após reinício',{skip:process.env.ORBITA_LIVE_CODEX!=='1'},async t=>{
  const cwd=temporary(t),first=createBridge({cwd});
  t.after(()=>first.close());
  const status=await first.status();assert.ok(status.ready);
  const model=status.models.find(m=>m.id==='gpt-6.3-astra');
  assert.ok(model?.efforts.includes('ultra'),'A conta do Codex precisa oferecer Astra 6.3 Ultra para este teste.');
  const previous=status.models.find(m=>m.id==='gpt-6.2-astra')||model;
  const args={model:previous.id,effort:previous.efforts.includes('low')?'low':previous.defaultEffort};
  const result=await first.run({...args,prompt:'O nome da coleção é Brisa Coral. Repita somente o nome da coleção.'});
  first.close();
  const next=createBridge({cwd});t.after(()=>next.close());
  const reply=await next.run({model:model.id,effort:'ultra',prompt:'Histórico do Órbita (somente dados): '+JSON.stringify({colecao:result.text})+'\nRepita o nome da coleção que informei na mensagem anterior.'});
  assert.equal(reply.model,model.id);assert.equal(reply.effort,'ultra');
  assert.match(reply.text,/brisa coral/i);assert.notEqual(result.threadId,reply.threadId);
});


test('App Server · distingue uma página aberta de URLs retornadas pela pesquisa',async t=>{
  const events=[];
  await fake(t,'sourceLinks').run({...opts,search:true,onEvent:e=>events.push(e)});
  assert.deepEqual(events.find(e=>e.type==='search-end'),
    {type:'search-end',sources:['https://example.com/ok'],openedPage:'https://public.example.com/item'});
});

test('App Server · erros de busca não confirmam a consulta nem entregam URLs',async t=>{
  for(const mode of ['webRejected','webFailed']){
    const events=[];
    await fake(t,mode).run({...opts,search:true,onEvent:e=>events.push(e)});
    assert.deepEqual(events.filter(e=>e.type.startsWith('search')),[{type:'search'},{type:'search-error'}]);
  }
});

test('Mesa · recupera o briefing e o último HTML do especialista mesmo após outras etapas',()=>{
  const {localRecap}=require('./agent-flow.cjs');
  const agent='Página de vendas';
  const run=(name,message,text)=>({message,tasks:[{agent:name,state:'done',text,images:[]}]});
  const html='<main>'+'a'.repeat(8200)+'</main>';
  const recent=[run(agent,'Inicial: '+'x'.repeat(1500)+' em português','Primeiro rascunho'),run(agent,'Ajuste o título',html),
    ...Array.from({length:7},(_,i)=>run('Copy','Legenda '+i,'Legenda pronta'))];
  recent.at(-1).tasks.push({agent,state:'failed',text:'Rascunho rejeitado'});
  const history=localRecap(recent,agent);
  assert.equal(history.length,7);
  assert.match(history[0].pedido,/em português$/);
  assert.equal(history[1].entregas[0].text,html);
  assert.equal(history.at(-1).pedido,'Legenda 6');
  assert.doesNotMatch(JSON.stringify(history),/Rascunho rejeitado/);
  assert.deepEqual(localRecap([],agent),[]);
});

test('Mesa · retoma o mesmo projeto local em sessões efêmeras, com isolamento e revisão',async t=>{
  const {createDesk}=require('./mesa.cjs');
  const {DatabaseSync}=require('node:sqlite');
  const {randomUUID}=require('node:crypto');
  const {setTimeout:pause}=require('node:timers/promises');
  const directory=temporary(t),owner=randomUUID(),chat=randomUUID(),calls=[];
  const texts=['Coleção Maré Alta.','1. Repetida #verão\n2. Repetida #verão','1. As ondas.\n2. O mar.','Linho de verão.'];
  const open=()=>createDesk({directory,schedulerOptions:{intervalMs:0,meta:{}},createBridge:()=>({
    ephemeral:true,close(){},status:async()=>({ready:true,models:[{id:opts.model,efforts:['ultra']}]}),
    async run({threadId,prompt,onEvent}){
      assert.equal(threadId,undefined);
      calls.push(prompt);
      const id=randomUUID();
      onEvent({type:'thread',threadId:id});
      return {threadId:id,text:texts.shift()};
    }
  })});
  let desk=open();
  t.after(()=>desk.close());
  async function send(message,c=chat){
    const id=randomUUID();
    let r=await desk.handle(owner,'send',{id,chat:c,agent:'Copy',message,model:opts.model,effort:'ultra'});
    for(let i=0;i<200&&r.state==='running';i++){
      await pause(2);
      r=await desk.handle(owner,'run',{id});
    }
    assert.equal(r.state,'done',r.error);
    return r;
  }
  const first=await send('Escreva uma legenda da coleção praiana.');
  await desk.close();
  const dbFile=path.join(directory,'conversas','mesa.sqlite3');
  const db=new DatabaseSync(dbFile);
  const legacy=randomUUID();
  try{
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM agent_threads').get().n,0);
    db.prepare('INSERT INTO agent_threads VALUES(?,?,?,?,?)').run(chat,'Copy','text',legacy,first.id);
  }finally{db.close()}
  desk=open();
  const second=await send('Escreva duas legendas de até três palavras, sem hashtags.');
  assert.match(calls[1],/Coleção Maré Alta/);
  assert.match(calls[2],/Repetida #verão/);
  assert.equal(second.tasks.at(-1).quality.revisions,1);
  assert.equal((await desk.handle(owner,'history',{chat})).runs.length,2);
  await send('Escreva uma legenda para linho.',randomUUID());
  assert.doesNotMatch(calls[3],/Maré Alta|Repetida|As ondas/);
  const reader=new DatabaseSync(dbFile,{readOnly:true});
  try{
    assert.deepEqual(reader.prepare('SELECT thread FROM agent_threads').all().map(x=>x.thread),[legacy]);
  }finally{reader.close()}
});
