'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const principal=require('./mestre.cjs');
const planner=require('./capcut-planner.cjs');
test('CapCut · encaminhar a edição existente à revisão da timeline sem criar uma nova edição',()=>{
  const {videoAction}=require('./capcut-route.cjs');
  for(const message of ['Monte o vídeo na timeline do CapCut.','Leve esse projeto pro CapCut Desktop.',
    'Abra essa edição no CapCut com as legendas editáveis.','Importe esse vídeo no CapCut.']){
    assert.equal(videoAction(message),'open');
    assert.deepEqual(names(message),['CapCut']);
  }
  for(const message of ['Não importe esse vídeo no CapCut.','Troque o áudio do vídeo no CapCut.',
    'Crie um vídeo na timeline do CapCut.','Como montar na timeline do CapCut?'])assert.equal(videoAction(message),undefined);
});
const names=(message,extra={})=>principal.plan({agent:'Automático',message,...extra}).tasks.map(task=>task.agent);
const examples=[
  ['Corte as pausas e entregue somente o MP4.',['Vórtex']],
  ['Abra essa edição no CapCut com as legendas editáveis.',['CapCut']],
  ['Mantenha minha voz original e somente adicione legendas.',['Vórtex']],
  ['Substitua todo o áudio pela voz de Malu do ElevenLabs e deixe o projeto editável no CapCut.',['Vórtex','Voz','CapCut']],
  ['Crie uma vinheta animada e coloque no início desse vídeo.',['HyperFrames','CapCut']],
  ['Sem CapCut, quero somente o arquivo SRT.',['Vórtex']],
  ['Como funciona o CapCut?',['Mestre']],
  ['Crie cinco versões desse criativo alterando apenas o gancho.',['CapCut']],
  ['Não publique nada, apenas edite.',['CapCut']]
];
for(const [i,[message,expected]] of examples.entries()){
  test('CapCut · §25.'+(i+1)+' · '+message,()=>{
    for(const agent of ['Automático','Mestre']){
      const args={agent,lastAgent:i===1?'Vórtex':i===7?'CapCut':undefined};
      assert.equal(principal.needsRouting({...args,message}),false);
      assert.deepEqual(names(message,args),expected);
      assert.deepEqual(names(message,{...args,routes:['Voz','CapCut','Social Media']}),expected);
    }
    if(i===2)assert.equal(principal.videoVoice(message).dub,false);
    if(i===7){
      const p=planner.plan({message});
      assert.equal(p.mode,'hook');assert.equal(p.variants.length,5);
      for(const key of ['id','hook'])assert.equal(new Set(p.variants.map(v=>v[key])).size,5);
      for(const key of ['order','cta','angle','scenes','preset'])for(const v of p.variants)
        assert.deepEqual(v[key],p.variants[0][key]);
    }
    if(i===8)assert(!principal.schedule(message));
  });
}
test('CapCut · §17 · identificar toda a gravação para dublagem com e sem aplicativo',()=>{
  for(const message of ['Substitua todo o áudio pela voz de Malu do ElevenLabs.','Substitua todo o áudio.','Troque toda a narração pela voz de Malu.']){
    const intent=principal.videoVoice(message);
    assert(intent.dub&&intent.allowed,message);
    assert(!principal.needsRouting({message}),message);
    assert.deepEqual(names(message),['Vórtex']);
  }
  assert.deepEqual(names('Utilize a voz de Malu e deixe o projeto editável no CapCut.'),['Vórtex','Voz','CapCut']);
});
test('CapCut · §17 · preservar áudio, intenções negativas e conteúdo citado',()=>{
  for(const message of ['Mantenha minha voz original.','Não altere o áudio.','Somente adicione legendas.','Não utilize ElevenLabs.',
    'Mantenha minha voz original e troque o áudio no CapCut.','Não utilize ElevenLabs e substitua todo o áudio.',
    'Escreva a legenda “Substitua todo o áudio pela voz de Malu do ElevenLabs.”']){
    const intent=principal.videoVoice(message);
    assert(!(intent.allowed&&intent.dub),message);
    assert(!names(message).includes('Voz'),message);
  }
  assert.deepEqual(names('Edite no CapCut, sem vinheta animada.'),['CapCut']);
  assert.deepEqual(names('Não abra CapCut.'),['Mestre']);
  assert.deepEqual(names('Não use o CapCut, quero apenas SRT.'),['Vórtex']);
});
test('CapCut · dúvidas não criam projetos e o seletor mantém a prioridade',()=>{
  for(const message of ['CapCut, como funciona?','Pode me explicar como funciona o CapCut?',
    'Como criar uma vinheta animada e colocar no início do vídeo?','Como funciona o CapCut?'])
    assert.deepEqual(names(message),['Mestre']);
  assert.deepEqual(names('Edite no CapCut.',{agent:'Copy'}),['Copy']);
  assert.deepEqual(names('Faça uma montagem.',{agent:'CapCut'}),['CapCut']);
  assert.deepEqual(names('Somente adicione legendas.',{agent:'CapCut'}),['CapCut']);
});

test('Incidente 25 · execução real da Mesa com o pedido exato, transcrição e provedor de teste isolado',async t=>{
  const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
  const {randomUUID}=require('node:crypto'),{setTimeout:wait}=require('node:timers/promises');
  const studio=require('./voz-estudio.cjs'),{createDesk}=require('./mesa.cjs');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-rotas-'));
  const requests=[];
  t.mock.method(studio,'createStudio',()=>({
    status:()=>({name:'Malu',configured:true}),
    async generate({script,authorize}){
      authorize();requests.push(script.lines);
      return {name:'Malu',model:'local-test',clips:[{digest:'voz-de-teste'}]};
    }
  }));
  const desk=createDesk({directory:dir,limitMs:3000,schedulerOptions:{intervalMs:0},createBridge:()=>({
    async status(){return {ready:true,models:[{id:'local-test',efforts:['ultra']}]};},
    async run(){return {text:'Plano de edição com a transcrição de teste.',model:'local-test',threadId:randomUUID(),effort:'ultra'};},
    close(){}
  })});
  t.after(async()=>{await desk.close();await fs.rm(dir,{recursive:true,force:true})});
  const owner=randomUUID(),op=(method,data)=>desk.handle(owner,method,data,'local-session');
  const words=[{w:'Uma',t:.1,f:.3},{w:'peça.',t:.35,f:.93},{w:'Cerâmica.',t:1.6,f:2.3}];
  async function ask(message){
    const id=randomUUID();
    const files=[{type:'text',name:'palavras.json',text:JSON.stringify(words)}];
    let r=await op('send',{id,chat:randomUUID(),files,message,model:'local-test',effort:'ultra',agent:'Automático'});
    for(let i=0;r.state==='running'&&i<300;i++){await wait(4);r=await op('run',{id})}
    assert.equal(r.state,'done',r.error);
    return r.tasks;
  }
  const tasks=await ask('Substitua todo o áudio pela voz de Malu do ElevenLabs.');
  assert.deepEqual(tasks.map(t=>t.agent),['Mestre','Vórtex','Voz']);
  assert.equal(tasks.at(-1).dub,true);
  assert.deepEqual(requests,[[['Uma peça.','Cerâmica.']]]);
  for(const [message] of [examples[2],examples[5]]){
    const tasks=await ask(message);
    assert.deepEqual(tasks.map(t=>t.agent),['Mestre','Vórtex']);
    assert.deepEqual(tasks.at(-1).cuts.remove,[]);
  }
  assert.equal(requests.length,1);
});
