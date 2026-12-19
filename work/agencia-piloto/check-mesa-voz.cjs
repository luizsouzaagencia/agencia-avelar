'use strict';
// Local desk, real SQLite and configuration files in a fresh temporary folder.
// Both providers are fakes. A request to the network fails the test.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {setTimeout:pause}=require('node:timers/promises');
const {createDesk}=require('./mesa.cjs');
const {MODEL}=require('./voz.cjs');
const model={id:'modelo-de-teste',efforts:['ultra']};
const key='teste-'+randomUUID();
const voice={id:'id-de-teste',name:'Voz de teste',language:'pt-BR',gender:'male',description:'Dado interno.'};
const message='Crie uma VSL com uma pergunta e três perfis para uma loja de linho.';
const presentation={
  mode:'perfil',title:'Seu linho',intro:'Qual é o seu estilo?',
  questions:[{text:'Onde vai usar?',options:['Na praia','Em reunião','No fim de semana'],keys:[1,2,3]}],
  profiles:[
    {name:'Leve',description:'Use com shorts.'},
    {name:'Clássico',description:'Use com blazer.'},
    {name:'Urbano',description:'Use com jeans.'}
  ],
  vsl:{opening:'Olá, {nome}.',cta:'Ver opções',paths:[
    ['A brisa no rosto.','Corte leve e solto.'],
    ['Reunião logo cedo.','Escolha um corte reto.'],
    ['Hora de passear.','Experimente dobrar as mangas.']
  ]}
};
const roles=r=>r.tasks.map(t=>t.agent);
function fixture(t){
  const external=t.mock.method(globalThis,'fetch',async()=>assert.fail('Acesso externo inesperado.'));
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-voz-'));
  const owner=randomUUID(),chat=randomUUID(),other=randomUUID();
  const prompts=[],calls=[],config={};
  const createBridge=()=>({
    status:async()=>({ready:true,models:[model]}),
    close(){},
    async run(input){
      prompts.push(input.prompt);
      return {model:model.id,threadId:randomUUID(),effort:'ultra',text:config.replies?.shift()??JSON.stringify(config.presentation||presentation)};
    }
  });
  function voiceClient(credentials){
    assert.deepEqual(credentials,{key});
    return {
      async voices(){return [voice]},
      async synthesize(input){
        const {lines,voiceId,signal}=input;
        assert.equal(voiceId,voice.id);
        assert.deepEqual(Object.keys(input).sort(),['lines','signal','voiceId']);
        signal.throwIfAborted();
        calls.push([...lines]);
        if(config.pause)await config.pause;
        signal.throwIfAborted();
        if(config.failAt===calls.length)throw Object.assign(Error('Indisponibilidade simulada do ElevenLabs.'),{status:503});
        const words=lines.join(' ').split(' ').map((text,i)=>({text,start:i,end:i+0.8}));
        const times=lines.map((_,i)=>i?lines.slice(0,i).join(' ').split(' ').length:0);
        return {model:MODEL,voiceId,times,words,audio:Buffer.from('ID3-teste-'+calls.length)};
      }
    };
  }
  const open=()=>createDesk({directory,createBridge,voiceClient,limitMs:3500});
  let desk=open();
  const restart=async()=>{await desk.close();desk=open()};
  t.after(async()=>{
    await desk.close();
    fs.rmSync(directory,{recursive:true,force:true});
    assert.equal(external.mock.callCount(),0);
  });
  const op=(method,data,as=owner,session='sessao-local')=>desk.handle(as,method,data,session);
  const preferences=()=>op('voice',{mode:'status'});
  async function connect(auto=true){
    const {revision}=await preferences();
    return op('voice',{mode:'save',key,revision,auto,voiceId:voice.id});
  }
  const send=(text,extra={})=>op('send',{message:text,agent:'Automático',chat,id:randomUUID(),model:model.id,effort:'ultra',...extra});
  async function finish({id}){
    const end=Date.now()+(process.platform==='win32'?90000:4000);
    do{
      const run=await op('run',{id});
      if(run.state!=='running')return run;
      await pause(2);
    }while(Date.now()<end);
    assert.fail('A fila da mesa não finalizou o pedido.');
  }
  const request=async(...args)=>finish(await send(...args));
  return {op,preferences,connect,owner,other,chat,config,prompts,calls,request,send,finish,directory,restart};
}

test('Voz · conexão restrita à sessão local e revisão da janela, chave privada após reinício',async t=>{
  const {op,preferences,connect,directory,owner,restart,calls}=fixture(t);
  for(const mode of ['status','voices','save','disconnect'])
    await assert.rejects(op('voice',{mode},owner,null),{status:403});
  const first=await preferences();
  assert.equal(first.configured,false);
  const {revision}=first;
  await assert.rejects(op('voice',{mode:'voices',key:'invalida',revision}),{status:400});
  const catalog=await op('voice',{mode:'voices',key,revision});
  assert.deepEqual(catalog,{voices:[{id:voice.id,name:voice.name,language:'pt-BR'}],preferred:voice.id});
  assert.equal((await preferences()).configured,false);
  const saved=await connect(false);
  assert.equal(saved.configured,true);
  assert.equal(saved.auto,false);
  assert.equal(saved.voiceId,voice.id);
  assert.equal(saved.model,MODEL);
  assert(!JSON.stringify(saved).includes(key));
  await assert.rejects(op('voice',{mode:'disconnect',revision}),{status:409});
  const file=path.join(directory,'Voz','.env');
  if(process.platform==='win32'){
    require('./windows-test-acl.cjs')(file);
    assert.match(fs.readFileSync(file,'utf8'),/^DPAPI:/)
  }else assert.equal(fs.statSync(file).mode&0o077,0);
  await restart();
  const next=await preferences();
  assert.equal(next.configured,true);
  assert.equal(next.auto,false);
  assert(!JSON.stringify(next).includes(key));
  const result=await op('voice',{mode:'disconnect',revision:next.revision});
  assert.equal(result.configured,false);
  assert.equal(fs.existsSync(file),false);
  assert.equal(calls.length,0);
});

test('Voz · texto direto dispensa o Codex e mantém áudio e legendas no anexo autorizado',async t=>{
  const {op,connect,chat,other,calls,prompts,request,restart}=fixture(t);
  await connect();
  await op('note',{title:'Nota privada',text:'Dado reservado.',pinned:true});
  const text='Uma camisa de linho.';
  const input='Narre este texto: “'+text+'”';
  const run=await request(input,{context:{brand:'Contexto privado'}});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(roles(run),['Mestre','Voz']);
  assert.equal(run.tasks[1].kind,'voice');
  assert.equal(run.tasks[1].voice.clips.length,1);
  assert.equal(prompts.length,0);
  assert.deepEqual(calls,[[text]]);
  assert.ok(run.events.some(e=>e.agent==='Mestre'&&e.label.includes('Voz')));
  assert.ok(run.events.some(e=>e.agent==='Voz'&&e.label.includes('Narrando')));
  const history=JSON.stringify(await op('history',{chat}));
  assert(!history.includes(key));
  assert.doesNotMatch(history,/data:audio|Dado reservado|Contexto privado/);
  const data={id:run.id,task:1,voiceIndex:0};
  const first=await op('attachment',data);
  assert.equal(first.src,'data:audio/mpeg;base64,'+Buffer.from('ID3-teste-1').toString('base64'));
  assert.deepEqual(first.times,[0]);
  assert.equal(first.words.map(w=>w.text).join(' '),text);
  assert.equal(first.voiceId,voice.id);
  await assert.rejects(op('attachment',data,other),{status:404});
  await assert.rejects(op('attachment',data,'inválido'),{status:401});
  for(const invalid of [{task:0},{task:'1'},{voiceIndex:-1},{voiceIndex:1},{voiceIndex:'0'}])
    await assert.rejects(op('attachment',{...data,...invalid}),{status:400});
  await restart();
  assert.deepEqual(await op('attachment',data),first);
  const again=await request(input);
  assert.equal(again.state,'done',again.error);
  assert.equal(calls.length,1);
  assert.ok(again.events.some(e=>e.label.includes('Reutilizando')));
});

test('Voz · um pedido cria a VSL e narra cada caminho sem transmitir perguntas, contexto ou nome do público',async t=>{
  const {op,connect,calls,prompts,request,config}=fixture(t);
  await connect();
  config.presentation=structuredClone(presentation);
  config.presentation.vsl.paths[0][0]='E para {{nome}}?';
  const run=await request(message,{context:{campaign:'Privada'}});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(roles(run),['Mestre','VSL','Voz']);
  assert.equal(prompts.length,1);
  assert(!prompts[0].includes(key));
  assert.equal(run.tasks[2].voiceFor,1);
  const expected=structuredClone(presentation.vsl.paths);
  expected[0][0]='E para você?';
  assert.deepEqual(calls,expected);
  assert.deepEqual(run.tasks[2].voice.clips.map(c=>c.label),presentation.profiles.map(p=>p.name));
  for(const [voiceIndex,lines] of expected.entries()){
    const response=await op('attachment',{id:run.id,task:2,voiceIndex});
    assert.deepEqual(response.times,[0,lines[0].split(' ').length]);
    assert.equal(response.words.map(w=>w.text).join(' '),lines.join(' '));
  }
});

test('Voz · repetir após falha no segundo perfil reaproveita roteiro e áudio concluído',async t=>{
  const {connect,calls,prompts,request,config,op}=fixture(t);
  await connect();
  config.failAt=2;
  const first=await request(message);
  assert.equal(first.state,'failed');
  assert.match(first.error,/ElevenLabs/);
  assert.deepEqual(first.tasks.map(task=>task.state),['done','done','failed']);
  assert.equal(calls.length,2);
  await assert.rejects(op('attachment',{id:first.id,task:2,voiceIndex:0}),{status:400});
  const second=await request(message,{retry:first.id});
  assert.equal(second.state,'done',second.error);
  assert.equal(second.tasks[1].reused,true);
  assert.equal(second.tasks[2].voice.clips.length,3);
  assert.equal(prompts.length,1);
  const [a,b,c]=presentation.vsl.paths;
  assert.deepEqual(calls,[a,b,b,c]);
});

test('Voz · respeita modo manual, pedido sem áudio, depois narra a VSL preservada',async t=>{
  const {connect,calls,prompts,request}=fixture(t);
  await connect(false);
  const initial=await request(message);
  assert.equal(initial.state,'done',initial.error);
  assert.deepEqual(roles(initial),['Mestre','VSL']);
  await connect(true);
  const silent=await request(message+' Não gere áudio.');
  assert.equal(silent.state,'done',silent.error);
  assert.deepEqual(roles(silent),['Mestre','VSL']);
  assert.equal(calls.length,0);
  const after=await request('Narre a VSL anterior.');
  assert.equal(after.state,'done',after.error);
  assert.deepEqual(roles(after),['Mestre','Voz']);
  assert.deepEqual(after.tasks[1].quiz,silent.tasks[1].quiz);
  assert.deepEqual(calls,presentation.vsl.paths);
  assert.equal(prompts.length,2);
});

test('Voz · bloqueia links e credenciais antes da síntese, aceita texto de um único anexo',async t=>{
  const {connect,request,calls,prompts}=fixture(t);
  await connect();
  for(const item of ['https://exemplo.invalid/teste','senha: exemplo','token=exemplo','sk_abcde12345678']){
    const run=await request('Narre este texto: '+item);
    assert.equal(run.state,'failed',item);
    assert.match(run.error,/credenciais/);
    assert(!run.error.includes(item));
  }
  assert.equal(calls.length,0);
  const result=await request('Narre o texto em anexo.',{files:[{type:'text',name:'fala.txt',text:'Leia só este trecho.'}]});
  assert.equal(result.state,'done',result.error);
  assert.deepEqual(calls,[['Leia só este trecho.']]);
  assert.equal(prompts.length,0);
});

test('Voz · sem chave uma solicitação explícita informa a conexão pendente, sem fala substituta',async t=>{
  const {request,calls,prompts}=fixture(t);
  const attempt=await request('Narre este texto: Feito de linho.');
  assert.equal(attempt.state,'failed');
  assert.match(attempt.error,/ElevenLabs/);
  assert.equal(prompts.length,0);
  const quiet=await request(message);
  assert.equal(quiet.state,'done',quiet.error);
  assert.deepEqual(roles(quiet),['Mestre','VSL']);
  const narrated=await request(message+' Com narração.');
  assert.equal(narrated.state,'failed');
  assert.match(narrated.error,/ElevenLabs/);
  assert.equal(narrated.tasks[1].state,'done');
  assert.equal(calls.length,0);
});

test('Voz · o mesmo envio não duplica a chamada e uma conexão em uso não pode ser trocada',async t=>{
  const {connect,op,send,finish,config,calls}=fixture(t);
  const {revision}=await connect();
  const gate=Promise.withResolvers();
  config.pause=gate.promise;
  const input='Narre este texto: Tecido leve e solto.';
  const first=await send(input);
  let queued;
  try{
    const end=Date.now()+1000;
    while(!calls.length&&Date.now()<end)await pause(2);
    assert.equal(calls.length,1);
    assert.equal((await send(input,{id:first.id})).id,first.id);
    queued=await send('Narre este texto: Outro tecido.');
    assert.equal(queued.queued,true);
    assert.equal((await send('Narre este texto: Outro tecido.',{id:queued.id})).id,queued.id);
    assert.equal(calls.length,1);
    await assert.rejects(op('voice',{mode:'disconnect',revision}),{status:409});
    await assert.rejects(op('voice',{mode:'save',revision,voiceId:voice.id,auto:false}),{status:409});
    await op('cancel',{id:first.id});
  }finally{gate.resolve()}
  assert.equal((await finish(first)).state,'cancelled');
  assert.equal((await finish(queued)).state,'done');
  assert.deepEqual(calls,[['Tecido leve e solto.'],['Outro tecido.']]);
  await assert.rejects(op('attachment',{id:first.id,task:1,voiceIndex:0}),{status:400});
});

test('Voz · revisa todos os perfis antes de iniciar qualquer síntese',async t=>{
  const {connect,request,calls,config}=fixture(t);
  await connect();
  const link=await request('Narre https://exemplo.invalid');
  assert.equal(link.state,'failed');
  config.presentation=structuredClone(presentation);
  config.presentation.vsl.paths[2][1]='token=exemplo';
  const invalid=await request(message);
  assert.match(invalid.error,/credenciais/);
  assert.equal(calls.length,0);
});
test('Reunião · chamada direta identifica o especialista sem delegar ao modelo',async t=>{
 const r=fixture(t);
 for(const agent of require('./mestre.cjs').agents){
  const question='Se apresente em uma frase como '+agent+' e pergunte como pode ajudar.';
  const result=await r.request('Reunião por voz em português do Brasil. Responda como '+agent,{agent,officeRound:true,quick:true,liveVoice:true,question});
  assert.equal(result.state,'done',result.error);
  assert.deepEqual(roles(result),[agent]);
  assert.ok(result.tasks[0].text.includes(agent==='Pesquisa de produto'?'Minerador':agent));
 }
 assert.equal(r.prompts.length,0)
});
test('Design pertence ao Órbita e reconhece a chegada de voz',async t=>{
 const r=fixture(t);
 for(const [question,pattern] of [['Você faz parte da Órbita?',/Design, da equipe do Órbita/],['Tá me ouvindo agora, Yasmin?',/Sua voz chegou/]]){
  const result=await r.request(question,{agent:'Design',officeRound:true,quick:true,liveVoice:true,question});
  assert.match(result.tasks[0].text,pattern)
 }
 const d=require('./voz-dialogo.cjs');
 assert.match(d.guard('Design','Não sou da Órbita. Procure especialista em marca.'),/Design, da equipe do Órbita/);
 assert.equal(d.guard('Design','Eu usaria azul no título.'),'Eu usaria azul no título.');
});
test('Mestre · consulta do time não repete falta de vagas inventada',async t=>{
 const r=fixture(t);
 const ask=question=>r.request(question,{agent:'Mestre',officeRound:true,liveVoice:true,quick:true,question});
 r.config.replies=['Não há vagas imediatas.','São 25 agentes, incluindo o Mestre.','São 25 agentes, incluindo o Mestre.','A Revisão pode conferir as entregas.'];
 const first=await ask('São 24 ou 25 agentes?');
 assert.equal(first.tasks[0].text,'São 25 agentes, incluindo o Mestre.');
 assert.match(r.prompts[0],/São 25 agentes cadastrados/);
 const next=await ask('E quem testa isso?');
 assert.equal(next.tasks[0].text,'A Revisão pode conferir as entregas.');
 assert.equal(r.prompts.length,4);
});
