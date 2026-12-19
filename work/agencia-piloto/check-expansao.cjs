'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{randomUUID}=require('node:crypto');
const master=require('./mestre.cjs'),motion=require('./hyperframes.cjs'),{createDesk}=require('./mesa.cjs');
const scene={duration:3,title:'Na sua varanda',line:'Comece com ervas'};
const film={format:'9:16',palette:'forest',scenes:[scene]};
const names=message=>master.plan({message,agent:'Automático'}).tasks.map(t=>t.agent);
test('Mestre distingue design, interfaces, projetos, roteiros, edição e vídeo',()=>{
  for(const [agent,items] of Object.entries({
    'UI/UX Pro Max':['Faça uma auditoria de UX do checkout','Crie o design de uma tela de login','Revise a experiência de compra da minha loja','Desenhe uma interface de vendas','Melhore o layout do checkout'],
    AIOX:['@architect, planeje um sistema','@dev e @qa revisem a implementação','Planeje uma arquitetura de software','Crie um PRD e um plano de testes'],
    'Vórtex':['Edite meu vídeo e tire os respiros','Reduza as pausas na gravação. Faça cortes de vídeo','Plano de edição de vídeo','Vortex: confira a transcrição'],
    HyperFrames:['Cria uma animação de 10 segundos','Crie um MP4 animado','Gere um vídeo de 6 segundos em MP4 para minha loja','Faça um reel animado','Quero uma animação','Crie uma vinheta para canal'],
    Desenvolvimento:['Crie uma animação CSS para um botão'],
    'Página de vendas':['Crie uma página de vendas do kit de ervas'],
    Copy:['Crie uma legenda sobre UX','Escreva uma legenda com o texto “AIOX”'],
    Design:['Crie um banner','Não use AIOX, crie um banner','Crie um banner com o texto “Experiência do usuário”'],
    'Vídeo UGC':['Crie um roteiro de vídeo para reels','Crie um vídeo UGC de moda']
  }))for(const q of items)assert.deepEqual(names(q),[agent],q);
  assert.deepEqual(names('Faça uma auditoria de UX e escreva uma legenda'),['UI/UX Pro Max','Copy']);
  assert.deepEqual(names('Edite meu vídeo e gere uma vinheta'),['Vórtex','HyperFrames']);
  assert.deepEqual(names('Crie uma animação e escreva uma legenda'),['HyperFrames','Copy']);
  assert.equal(master.plan({agent:'Copy',message:'Crie um vídeo animado'}).tasks[0].agent,'Copy');
  for(const agent of ['HyperFrames','UI/UX Pro Max','AIOX','Vórtex']){
    const task=master.plan({agent,message:'Explique sua função'}).tasks[0];
    assert.equal(task.agent,agent);assert.equal(task.search||task.generateImage,false);
    assert(master.instructions({task,context:{},history:[],previousResults:[]}).includes(agent));
  }
});
test('HyperFrames só renderiza criação e valida a linha do tempo e os campos',()=>{
  for(const ask of ['Como criar uma animação?','Apenas o roteiro do vídeo','Não gere vídeo','Quero ideias para uma vinheta','Explique o MP4'])assert.equal(motion.wantsVideo(ask),false,ask);
  assert(motion.wantsVideo('Crie uma animação vertical em MP4'));
  assert.equal(motion.validate(film).height,1920);
  for(const input of [null,{},{...film,format:{toString:1}},{...film,palette:'__proto__'},{...film,scenes:[]},
    {...film,scenes:Array(9).fill(scene)},{...film,scenes:Array(8).fill({...scene,duration:5})},
    ...[NaN,-2,500,0,'3'].map(duration=>({...film,scenes:[{...scene,duration}]})),
    {...film,scenes:[{...scene,photo:1}]},{...film,scenes:[{...scene,photo:'file:///etc'}]}])assert.equal(motion.validate(input),null);
  const html=motion.composition(motion.validate({...film,scenes:[{...scene,title:'</h1><script>evil()</script>'}]}));
  assert(!html.includes('<script>evil'));assert(html.includes('&lt;script&gt;'));assert(html.includes('window.__timelines'));
});
test('Mesa guarda o MP4 fora do histórico e só permite acesso ao titular',async t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-expansao-'));
  const createBridge=()=>({status:async()=>({ready:true,models:[{id:'mock',efforts:['ultra']}]}),close(){},run:async input=>{
    assert(input.prompt.includes('HyperFrames'));assert(input.prompt.includes('exclusivamente JSON'));
    assert.equal(input.generateImage||input.search,false);
    input.onEvent({type:'delta',text:'nunca mostre o JSON bruto'});
    return {text:JSON.stringify(film),threadId:randomUUID(),model:'mock',effort:'ultra'};
  }});
  t.mock.method(motion,'render',async spec=>{assert.equal(spec.duration,3);return Buffer.from('ensaio')});
  const open=()=>createDesk({directory,createBridge,schedulerOptions:{intervalMs:0,meta:{}}});
  let desk=open();t.after(async()=>{await desk.close();fs.rmSync(directory,{force:true,recursive:true})});
  const id=randomUUID(),chat=randomUUID(),owner=randomUUID();
  let run=await desk.handle(owner,'send',{id,chat,message:'Gere uma animação tipográfica vertical',agent:'Automático',model:'mock',effort:'ultra'});
  for(let i=0;run.state==='running'&&i<100;i++){
    await new Promise(r=>setTimeout(r,15));run=await desk.handle(owner,'run',{id});
  }
  assert.equal(run.state,'done',run.error);assert(!run.tasks[1].text.includes('JSON bruto'));
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','HyperFrames']);
  await desk.close();desk=open();
  const data={id,task:1,motion:true};
  const history=await desk.handle(owner,'history',{chat});assert(!JSON.stringify(history).includes('data:video'));
  const attachment=await desk.handle(owner,'attachment',data);
  assert.equal(attachment.src,'data:video/mp4;base64,'+Buffer.from('ensaio').toString('base64'));
  await assert.rejects(desk.handle(randomUUID(),'attachment',data),{status:404});
  await assert.rejects(desk.handle(owner,'attachment',{...data,task:0}),{status:400});
});
