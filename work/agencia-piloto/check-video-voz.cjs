'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const motion=require('./hyperframes.cjs'),sound=require('./motion-sound.cjs'),mestre=require('./mestre.cjs');
const {createDesk}=require('./mesa.cjs');
const words=[{w:'Luz',t:0.1,f:0.43},{w:'suave.',t:0.49,f:0.8},{w:'Barro.',t:1.25,f:1.92}];
const files=[{type:'text',name:'fala.json',text:JSON.stringify(words)}];
const roles=run=>run.tasks.map(t=>t.agent);
function setup(t,web=false){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orb-voice-video-'));
  const voiceDirectory=web?path.join(directory,'mac'):undefined;
  const dir=path.join(voiceDirectory||directory,'Voz');
  fs.mkdirSync(dir,{recursive:true});
  const key=randomUUID();
  fs.writeFileSync(path.join(dir,'.env'),require('./windows-local.cjs').protect('ELEVENLABS_API_KEY='+key+'\n'),{mode:0o600});
  const status={autoVideo:true,grant:!web,calls:[],prompts:[],mux:0};
  const prefs=()=>fs.writeFileSync(path.join(dir,'preferencias.json'),JSON.stringify({voiceId:'approved',auto:true,autoVideo:status.autoVideo}),{mode:0o600});
  prefs();
  const owner=randomUUID(),chat=randomUUID(),model={id:'test',efforts:['ultra']};
  const createBridge=()=>({
    status:async()=>({ready:true,models:[model]}),close(){},
    async run({prompt}){status.prompts.push(prompt);return {model:model.id,threadId:randomUUID(),effort:'ultra',text:JSON.stringify(status.output||{
      format:'9:16',style:'editorial',palette:'clay',scenes:[
        {duration:3,title:'Barro',speech:'Feito à mão.'},{duration:3,title:'Mesa',speech:'Para sua casa.'}
      ]})}}
  });
  const voiceClient=({key:credential})=>({
    async voices(){assert.equal(credential,key);return [{id:'approved',name:'Malu'}]},
    async synthesize({lines,voiceId}){
      assert.equal(voiceId,'approved');status.calls.push(lines);
      return {model:'test',voiceId,times:[0,2],words:lines.map((text,i)=>({text,start:i*2,end:i*2+1.4})),audio:Buffer.from('ID3-test')};
    }
  });
  t.mock.method(motion,'render',async()=>Buffer.from('mp4'));
  t.mock.method(sound,'mux',async(bytes,spec,track)=>{
    status.mux++;
    if(status.fail)throw Object.assign(new Error('Falha de montagem'),{status:422});
    assert.ok(track.src.startsWith('data:audio/mpeg;base64,'));
    return Buffer.from('mp4-aac');
  });
  const desk=createDesk({directory,voiceDirectory,createBridge,voiceClient,limitMs:3000});
  t.after(async()=>{await desk.close();fs.rmSync(directory,{recursive:true,force:true})});
  const op=(method,b)=>desk.handle(owner,method,b,'local',undefined,undefined,()=>status.grant);
  const ask=async(message,extra={})=>{
    const id=randomUUID();prefs();
    let r=await op('send',{id,chat,message,model:'test',effort:'ultra',agent:'Automático',...extra});
    for(let i=0;i<300&&r.state==='running';i++){await wait(2);r=await op('run',{id})}
    return r;
  };
  return {op,ask,status,desk,owner};
}
test('Automático · HyperFrames e Voz entregam um MP4 narrado e um MP3 da mesma conta',async t=>{
  const {op,ask,status}=setup(t);
  const r=await ask('Crie um vídeo animado vertical de 6 segundos de uma loja de cerâmica.');
  assert.equal(r.state,'done',r.error);assert.deepEqual(roles(r),['Mestre','HyperFrames','Voz']);
  assert.deepEqual(status.calls,[['Feito à mão.','Para sua casa.']]);
  assert.equal(r.tasks[2].voiceFor,1);assert.equal(r.tasks[2].motion.duration,6);
  assert.ok(!r.tasks[1].motionKey);assert.equal(status.mux,1);
  const saved=await op('attachment',{motion:true,id:r.id,task:2});
  assert.equal(Buffer.from(saved.src.split(',')[1],'base64').toString(),'mp4-aac');
  assert.ok((await op('attachment',{voiceIndex:0,id:r.id,task:2})).src);
});
test('Automático · título literal, sem áudio, só roteiro e revisão posterior',async t=>{
  const {ask,status}=setup(t);
  for(const message of ['Crie uma vinheta sem áudio','Crie um vídeo animado sem gastar créditos','Crie uma animação silenciosa','Crie uma animação sem narração']){
    const r=await ask(message);
    assert.equal(r.state,'done',r.error);assert.deepEqual(roles(r),['Mestre','HyperFrames']);assert.ok(r.tasks[1].motion);
  }
  assert.equal(status.calls.length,0);
  const r=await ask('Narre os títulos do vídeo anterior');
  assert.equal(r.state,'done',r.error);assert.deepEqual(roles(r),['Mestre','Voz']);
  assert.deepEqual(status.calls,[['Barro','Mesa']]);assert.ok(r.tasks[1].motion);
  assert.equal(mestre.videoVoice('Crie uma vinheta sem música, com narração.').allowed,true);
  assert.equal(mestre.videoVoice('Crie uma vinheta sem música nem voz.').allowed,false);
  assert.equal(mestre.videoVoice('Como criar uma animação narrada?').allowed,false);
  assert.equal(mestre.videoVoice('Crie uma vinheta com o título “Narre com ElevenLabs”').asked,false);
});
test('Vórtex · recusar dublagem impede o disparo de Voz mesmo com transcrição e voz automática',async t=>{
  const {ask,status}=setup(t);
  const message='Vórtex, confira as marcas da transcrição da locução do Pequenos Semeadores. Apenas legendas, sem dublagem e sem cortar pausas. Indique em que momentos mostrar o jogo da memória e os cartões de conversa.';
  const r=await ask(message,{files});
  assert.equal(r.state,'done',r.error);
  assert.deepEqual(roles(r),['Mestre','Vórtex']);
  assert.equal(status.calls.length,0);
  for(const text of [message,'Vórtex, edite o vídeo e não duble.','CapCut, sincronize as legendas sem dublar.']){
    assert.equal(mestre.videoVoice(text).allowed,false,text);
    assert.equal(mestre.videoVoice(text).dub,false,text);
  }
  assert.equal(mestre.videoVoice('Vórtex, duble esta gravação.').dub,true);
  assert.equal(mestre.allowsVoice('Narre este texto: “Sem dublagem.”'),true);
});
test('Vórtex · substituição de todo o áudio encaminha ao agente de voz, menção à voz original não',async t=>{
  const {ask,status}=setup(t);
  assert.equal(mestre.videoVoice('Edite o vídeo com voz original').dub,false);
  assert.equal(mestre.videoVoice('Edite o vídeo e mantenha todo o áudio, com a voz de Malu.').dub,false);
  const r=await ask('Edite o vídeo da loja de cerâmica usando esta transcrição. O original tem 16 segundos. Remova as pausas longas entre as quatro falas em ritmo natural e substitua todo o áudio pela voz de Malu do ElevenLabs. Preserve as 33 palavras e gere as legendas em português. Não publique.',{files});
  assert.equal(r.state,'done',r.error);
  assert.deepEqual(roles(r),['Mestre','Vórtex','Voz']);
  assert.ok(status.prompts.some(p=>p.includes('Revisar e dublar')));
  assert.equal(status.calls.length,1);
});
test('Vórtex · preserva gravações, só dubla por pedido e com transcrição validada',async t=>{
  const {ask,status,desk,owner}=setup(t);
  const normal=await ask('Edite o vídeo da loja, retire as pausas e preserve a voz.',{files});
  assert.deepEqual(roles(normal),['Mestre','Vórtex']);assert.equal(status.calls.length,0);
  const message='Edite o vídeo da loja e substitua a voz por Malu do ElevenLabs.';
  const empty=await ask(message);assert.equal(empty.state,'failed');assert.match(empty.error,/transcrição/);assert.equal(status.calls.length,0);
  const r=await ask(message,{files});assert.equal(r.state,'done',r.error);
  assert.deepEqual(roles(r),['Mestre','Vórtex','Voz']);assert.equal(r.tasks[2].dub,true);
  assert.deepEqual(status.calls,[['Luz suave.','Barro.']]);
  assert.deepEqual(desk.dubbing(owner,r.id).words,words);
  assert.deepEqual(desk.dubbing(owner,r.id).lines,status.calls[0]);
  assert.throws(()=>desk.dubbing(owner,normal.id));assert.throws(()=>desk.dubbing(randomUUID(),r.id));
});
test('Conta web · bloqueia ElevenLabs sem concessão, respeita modo manual e usa só a voz escolhida',async t=>{
  const {ask,status}=setup(t,true);
  const request='Crie uma animação vertical';
  const denied=await ask(request+' com voz do ElevenLabs');
  assert.equal(denied.state,'failed');assert.match(denied.error,/Reconecte/);
  assert.deepEqual(roles(await ask(request)),['Mestre','HyperFrames']);
  status.grant=true;status.autoVideo=false;
  assert.deepEqual(roles(await ask(request)),['Mestre','HyperFrames']);assert.equal(status.calls.length,0);
  const allowed=await ask('Crie um vídeo de 6 segundos com a voz da Malu do ElevenLabs');
  assert.equal(allowed.state,'done',allowed.error);assert.equal(allowed.tasks.at(-1).voice.name,'Malu');
});
test('Montagem · falha preserva roteiro e MP3 para concluir sem cobrar duas vezes',async t=>{
  const {ask,status}=setup(t);
  const message='Crie um vídeo animado vertical com narração.';
  status.fail=true;
  const first=await ask(message);assert.equal(first.state,'failed');assert.equal(status.calls.length,1);
  status.fail=false;
  const retry=await ask(message,{retry:first.id});
  assert.equal(retry.state,'done',retry.error);assert.equal(status.calls.length,1);
  assert.equal(status.prompts.length,1);assert.equal(retry.tasks[1].reused,true);
});
