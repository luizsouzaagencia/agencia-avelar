'use strict';
// Conta, catálogo e arquivos isolados. Nenhum áudio é cobrado.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createStudio}=require('./voz-estudio.cjs');
const {createClient}=require('./voz.cjs');

const roles=['Mestre','Copy','Design','Marca','Quiz'];
const catalog=[
  {id:'estrangeira',language:'pt-PT',name:'Simão'},
  {id:'nativa1',language:'pt-BR',name:'Lia'},
  {id:'nativa2',language:'pt-BR',name:'Paula'},
  {id:'nativa3',language:'pt-BR',name:'Otávio'},
  {id:'nativa4',language:'pt-BR',name:'Bia'},
  {id:'nativa5',language:'pt-BR',name:'Joaquim'},
  {id:'semRegiao',language:'pt',name:'José'},
  {id:'ingles',language:'en',name:'Mary'}
];
function fixture(t,list=catalog){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-ptbr-'));
  const calls=[];
  fs.mkdirSync(path.join(directory,'Voz'),{mode:0o700});
  fs.writeFileSync(path.join(directory,'Voz','.env'),require('./windows-local.cjs').protect('ELEVENLABS_API_KEY=teste-sem-rede\n'),{mode:0o600});
  const client=()=>({
    async voices(){return list.slice()},
    async synthesize(input){calls.push(input);return {audio:Buffer.from('ID3-teste')}}
  });
  let db,studio;
  function reopen(){
    db?.close();
    db=new DatabaseSync(path.join(directory,'teste.sqlite3'));
    studio=createStudio({directory,db,client});
  }
  t.after(()=>{db?.close();fs.rmSync(directory,{recursive:true,force:true})});
  reopen();
  const signal=new AbortController().signal;
  function ask(input={},owner='alice',authorize=()=>{}){
    return studio.conference(input,roles,signal,authorize,owner);
  }
  return {ask,calls,reopen};
}
const mestre=res=>res.voices.find(v=>v.agent==='Mestre');
const alternative=res=>res.options.find(v=>v.voice!==mestre(res).voice);

test('Reunião • mostra apenas vozes brasileiras, sem reutilizar locutores',async t=>{
  const {ask,calls}=fixture(t);
  const {voices,options}=await ask();
  assert.deepEqual(options.map(o=>o.name).sort(),['Bia','Joaquim','Lia','Otávio','Paula']);
  assert.deepEqual(voices.map(v=>v.agent).sort(),[...roles].sort());
  assert.equal(new Set(options.map(o=>o.voice)).size,5);
  assert.equal(new Set(voices.map(v=>v.voice)).size,5);
  for(const item of [...voices,...options]){
    assert.equal(item.language,'pt-BR');
    assert.ok(item.voice);
    assert.equal('id' in item,false);
    assert.ok(!catalog.some(v=>v.id===item.voice));
    assert.ok(options.some(o=>o.voice===item.voice&&o.name===item.name));
  }
  assert.equal(calls.length,0);
  for(const {agent,name} of voices){
    const text='Olá! Tudo bem?';
    const result=await ask({agent,text});
    const last=calls.at(-1);
    assert.equal(last.voiceId,catalog.find(v=>v.name===name).id);
    assert.deepEqual(last.lines,[text]);
    assert.equal(last.live,true);
    assert.equal(result.name,name);
  }
  assert.equal(calls.length,roles.length);
});

test('Reunião • personalização por pessoa e agente persiste ao reabrir e pode ser restaurada',async t=>{
  const {ask,calls,reopen}=fixture(t);
  const first=await ask();
  const chosen=alternative(first);
  const save={agent:'Mestre',action:'save',choice:chosen.voice};
  await ask(save);
  reopen();
  const second=await ask();
  assert.equal(mestre(second).voice,chosen.voice);
  const swapped=first.voices.find(v=>v.voice===chosen.voice).agent;
  assert.equal(second.voices.find(v=>v.agent===swapped).voice,mestre(first).voice);
  const team=res=>res.voices.filter(v=>v.agent!==save.agent&&v.agent!==swapped);
  assert.deepEqual(team(second),team(first));
  assert.deepEqual((await ask({},'bia')).voices,first.voices);
  assert.equal(calls.length,0);
  assert.equal((await ask({agent:save.agent,text:'Oi!'})).name,chosen.name);
  assert.equal((await ask({agent:save.agent,text:'Oi!'},'bia')).name,mestre(first).name);
  await ask({...save,choice:''});
  assert.deepEqual((await ask()).voices,first.voices);
});

test('Reunião • a prévia fala uma amostra fixa, sem salvar nem transmitir texto livre',async t=>{
  const {ask,calls}=fixture(t);
  const first=await ask();
  const chosen=alternative(first);
  const preview={action:'preview',agent:'Mestre',choice:chosen.voice};
  const result=await ask(preview);
  assert.equal(result.name,chosen.name);
  assert.match(result.src,/^data:audio\/mpeg;base64,/);
  assert.equal(calls.length,1);
  assert.ok(calls[0].lines.join(' ').trim());
  assert.equal(calls[0].voiceId,catalog.find(v=>v.name===chosen.name).id);
  await assert.rejects(ask({...preview,text:'Conteúdo privado da conversa'}),{status:400});
  assert.equal(calls.length,1);
  assert.deepEqual((await ask()).voices,first.voices);
});

test('Reunião • recusa voz de Portugal, opção inexistente e alterações sem autorização',async t=>{
  const {ask,calls}=fixture(t);
  const initial=await ask();
  const deny=()=>{throw Object.assign(new Error('Sem autorização'),{status:403})};
  for(const action of ['preview','save']){
    const req={agent:'Mestre',action,choice:alternative(initial).voice};
    for(const choice of ['estrangeira','inexistente'])await assert.rejects(ask({...req,choice}));
    await assert.rejects(ask(req,'alice',deny),{status:403});
  }
  assert.equal(calls.length,0);
  assert.deepEqual((await ask()).voices,initial.voices);
});

test('Reunião • sem voz brasileira a equipe não usa nenhum outro sotaque',async t=>{
  const {ask,calls}=fixture(t,catalog.filter(v=>v.language!=='pt-BR'));
  await assert.rejects(ask(),{status:409,message:/brasileir/i});
  await assert.rejects(ask({agent:'Mestre',text:'Oi!'}),{status:409,message:/brasileir/i});
  assert.equal(calls.length,0);
});

test('ElevenLabs • uma voz compatível com síntese em pt-BR não comprova sotaque nativo',async()=>{
  const voices=[
    {voice_id:'br',labels:{language:'pt',accent:'brazilian'}},
    {voice_id:'br2',labels:{language:'pt',country:'BR'}},
    {voice_id:'br3',labels:{locale:'pt_BR'}},
    {voice_id:'pt',labels:{language:'pt',accent:'european',locale:'pt-PT'}},
    {voice_id:'en',labels:{language:'en',accent:'american'}},
    {voice_id:'ptBRconflict',labels:{language:'pt-BR',accent:'portugal'}},
    {voice_id:'enBR',labels:{language:'en',country:'BR'}},
    {voice_id:'desconhecida',name:'Voz brasileira',description:'Português do Brasil'}
  ].map(v=>({...v,verified_languages:[{language:'pt',locale:'pt-BR'}]}));
  const api=createClient({key:'teste',fetchImpl:async()=>Response.json({voices})});
  const filtered=await api.voices(true);
  assert.deepEqual(filtered.map(v=>v.id).sort(),['br','br2','br3']);
  assert.ok(filtered.every(v=>v.language==='pt-BR'));
  assert.equal((await api.voices()).length,voices.length);
});

test('Reunião • o MP3 de uma resposta não depende das marcações de legenda do vídeo', async()=>{
  const audio=Buffer.from('ID3-teste');
  const client=createClient({key:'teste',fetchImpl:async()=>Response.json({audio_base64:audio.toString('base64')})});
  const request={lines:['São 3 opções.'],voiceId:'teste'};
  const live=await client.synthesize({...request,live:true});
  assert.deepEqual(live.audio,audio);
  assert.equal(live.model,'eleven_flash_v2_5');
  await assert.rejects(client.synthesize(request),{code:'ORBITA_VOZ_TIMING'});
});

test('ElevenLabs • catálogo brasileiro cobre os 25 papéis com vozes exclusivas mesmo sem favoritos',async()=>{
  const {agents}=require('./mestre.cjs');
  const client=createClient({key:'teste',fetchImpl:async url=>{
    assert.equal(new URL(url).pathname,'/v2/voices');
    return Response.json({voices:[],has_more:false});
  }});
  const items=await client.meetingVoices();
  assert.equal(items.length,25);
  assert.deepEqual(items.map(v=>v.agent).sort(),[...agents].sort());
  assert.ok(items.every(v=>v.language==='pt-BR'&&v.id?.trim()&&v.name?.trim()));
  assert.equal(new Set(items.map(v=>v.id)).size,25);
  assert.equal(new Set(items.map(v=>v.name.trim().toLocaleLowerCase('pt-BR'))).size,25);
  assert.equal(items.filter(v=>v.gender==='male').length,13);
  assert.equal(items.filter(v=>v.gender==='female').length,12);
});

test('Reunião • trocar uma voz ocupada permuta apenas o par, persiste por conta e restaura os 25 padrões',async t=>{
  const {agents}=require('./mestre.cjs');
  const entries=agents.map((agent,i)=>({
    agent,id:'testeBr'+i,name:'Locução '+i,language:'pt-BR',gender:i%2?'female':'male'
  }));
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-25-'));
  let db,studio;
  t.after(()=>{db?.close();fs.rmSync(directory,{recursive:true,force:true})});
  fs.mkdirSync(path.join(directory,'Voz'),{mode:0o700});
  fs.writeFileSync(path.join(directory,'Voz','.env'),require('./windows-local.cjs').protect('ELEVENLABS_API_KEY=teste-sem-rede\n'),{mode:0o600});
  const client=()=>({
    async meetingVoices(){return entries.map(v=>({...v})).reverse()},
    async synthesize(){assert.fail('A troca de voz não deve chamar a síntese')}
  });
  function reopen(){
    db?.close();
    db=new DatabaseSync(path.join(directory,'teste.sqlite3'));
    studio=createStudio({directory,db,client});
  }
  const signal=new AbortController().signal;
  async function roster(owner,input={}){
    const {voices}=await studio.conference(input,agents,signal,()=>{},owner);
    assert.equal(voices.length,25);
    assert.deepEqual(voices.map(v=>v.agent).sort(),[...agents].sort());
    assert.equal(new Set(voices.map(v=>v.voice)).size,25);
    assert.ok(voices.every(v=>v.voice&&v.language==='pt-BR'&&!('id' in v)));
    return Object.fromEntries(voices.map(v=>[v.agent,{name:v.name,voice:v.voice,gender:v.gender}]));
  }
  reopen();
  const defaults=await roster('alice');
  for(const {agent,name,gender} of entries){
    assert.equal(defaults[agent].name,name);
    assert.equal(defaults[agent].gender,gender);
  }
  const expected={...defaults,Mestre:defaults.Design,Design:defaults.Mestre};
  const save={action:'save',agent:'Mestre',choice:defaults.Design.voice};
  assert.deepEqual(await roster('alice',save),expected);
  reopen();
  assert.deepEqual(await roster('alice'),expected);
  assert.deepEqual(await roster('bia'),defaults);
  assert.deepEqual(await roster('alice',{...save,choice:''}),defaults);
  reopen();
  assert.deepEqual(await roster('alice'),defaults);
  assert.deepEqual(await roster('bia'),defaults);
});

test('Chat por voz • o áudio rápido recebe MP3 direto e não repete uma chamada com falha',async()=>{
  const calls=[];
  const api=createClient({key:'teste',fetchImpl:async(url,opt)=>{
    calls.push(url);
    assert.match(url,/\/stream\?/);
    assert.equal(opt.headers.accept,'audio/mpeg');
    return calls.length===1?new Response(Buffer.from('ID3-voz'),{headers:{'Content-Type':'audio/mpeg'}}):new Response('{}',{status:503});
  }});
  const input={lines:['Ideia inicial'],voiceId:'teste',live:true};
  assert.equal((await api.synthesize(input)).audio.toString(),'ID3-voz');
  await assert.rejects(api.synthesize(input));
  assert.equal(calls.length,2);
});
