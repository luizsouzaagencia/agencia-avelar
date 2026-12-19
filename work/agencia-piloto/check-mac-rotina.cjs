'use strict';
// No process launches, credentials, network requests, or writes to user data.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createApps}=require('./mac-apps.cjs');
const {detect,parse,shortcut}=require('./mac-plan.cjs');
const {createMac,isRequest,isShortcut}=require('./mac-local.cjs');

test('Meu Mac · atalhos em português só preparam prévias completas',()=>{
  for(const [message,steps] of [
    ['Deixa a tela do notebook ligada por cinco horas',[{type:'awake',minutes:300}]],
    ['Deixe a tela do meu MacBook ligada por duas horas.',[{type:'awake',minutes:120}]],
    ['Mantenha a tela ligada por meia hora.',[{type:'awake',minutes:30}]],
    ['Não deixe a tela apagar por 15 min.',[{type:'awake',minutes:15}]],
    ['Cancele o temporizador de tela do Órbita',[{type:'sleepDefault'}]],
    ['Confira a bateria e o espaço livre no disco do meu Mac.',[{type:'system',info:'battery'},{type:'system',info:'disk'}]],
    ['Quanto espaço tenho no meu Mac?', [{type:'system',info:'disk'}]],
    ['Qual é a versão do macOS?', [{type:'system',info:'version'}]],
    ['Abra o Finder na pasta Downloads',[{type:'reveal',path:'Downloads'}]],
    ['Revele a pasta Documentos no Finder',[{type:'reveal',path:'Documentos'}]],
    ['Por favor, abra o Finder',[{type:'app',name:'Finder'}]],
    ['Mestre, pode abrir o Chrome?', [{type:'app',name:'Google Chrome'}]],
    ['Abra o aplicativo CapCut no meu Mac!', [{type:'app',name:'CapCut'}]],
    ['Abra no meu Mac o WhatsApp', [{type:'app',name:'WhatsApp'}]],
    ['Abra o WhatsApp Web', [{type:'web',url:'https://web.whatsapp.com/'}]],
    ['Abra o TikTok', [{type:'web',url:'https://www.tiktok.com/'}]],
    ['Abra o Instagram no navegador', [{type:'web',url:'https://www.instagram.com/'}]],
    ['Abra o Muse no Chrome', [{type:'web',url:'https://muse.ai/',browser:'Chrome'}]],
    ['Abra a Biblioteca de Anúncios da Meta', [{type:'web',url:'https://www.facebook.com/ads/library/'}]]
  ]){
    assert.equal(detect(message),true,message);
    assert.equal(isShortcut(message),true,message);
    assert.equal(isRequest({agent:'Automático',message}),true,message);
    assert.equal(isRequest({agent:'Mestre',message}),true,message);
    assert.equal(isRequest({agent:'Copy',message}),false,message);
    assert.deepEqual(shortcut(message),steps,message);
  }
  assert.throws(()=>shortcut('Deixe a tela ligada por 6 horas'),/300 minutos/);
  assert.throws(()=>shortcut('Deixe a tela ligada por 0 minutos'),/300 minutos/);
});

test('Meu Mac · sem atalhos parciais para perguntas, negações, envios ou edições',()=>{
  for(const message of [
    'Não abra o WhatsApp', 'Abra o WhatsApp e envie o vídeo', 'Como abrir o WhatsApp Web?',
    'Abra a Biblioteca de Anúncios e procure produtos', 'Abra o TikTok e baixe esse vídeo',
    'Abra o Instagram e publique', 'Abra o CapCut e edite o vídeo', 'Quanto custa a bateria do Mac?',
    'Crie uma campanha para o Instagram', 'Explique como manter a tela do Mac ligada', 'Abra o Muse e depois o WhatsApp',
    'Abra o Muse no site fake.org', 'Abra o Muse e faça o upload', 'Poste no Instagram',
    'Faça um diagnóstico da campanha', 'Abra o Telegram', 'Mande o vídeo no WhatsApp'
  ]){
    assert.equal(detect(message),false,message);
    assert.equal(shortcut(message),null,message);
  }
  for(const message of [
    'Abra o Finder e crie uma pasta', 'Mantenha a tela ligada por -5 horas',
    'Mantenha a tela ligada por 1,5 horas','Abra o Chrome e o Finder', 'Abra o WhatsApp; mande mensagem',
    'Abra o TikTok/usuario', 'Abra o Muse. Abra o Chrome.'
  ])assert.equal(shortcut(message),null,message);
});

function scenario(t,opts={}){
  const launches=[];
  const driver=o=>createApps({...o,platform:'darwin',run:async(file,args)=>{
    launches.push([file,...args]);
    await opts.effect?.();
    return {stdout:''};
  },launch:()=>assert.fail('Nenhum processo real'),...opts.driver});
  const mac=createMac({apps:driver,chooser:opts.chooser,log(){},persist(){}});
  const owner=randomUUID();
  const preview=async(message,session,verifyMac)=>{
    const run={id:randomUUID(),message,tasks:[{}],events:[]};
    const job={run,owner,controller:new AbortController(),verifyMac};
    await mac.plan({job,session,prior:[],inputs:{files:[]},
      options:{signal:job.controller.signal},bridge:{run:opts.model||(()=>assert.fail('Nenhuma chamada ao modelo'))}});
    const key={id:run.id,ticket:run.mac.ticket};
    const claim=()=>mac.claim(owner,session,key,false);
    return {run,claim,execute:()=>mac.execute(job,claim())};
  };
  t.after(()=>mac.close());
  return {mac,launches,owner,preview};
}

test('Meu Mac · a abertura de um destino fixo exige a aprovação original',async t=>{
  const {launches,preview}=scenario(t);
  const p=await preview('Abra o Muse no Chrome',randomUUID());
  assert.equal(p.run.state,'review');
  assert.match(p.run.mac.steps[0].title,/Chrome .*https:\/\/muse\.ai\//);
  assert.deepEqual(launches,[]);
  await p.execute();
  assert.equal(p.run.state,'done');
  assert.deepEqual(launches,[['/usr/bin/open','-b','com.google.Chrome','-u','https://muse.ai/']]);
  assert.throws(p.claim,{status:409});
});

test('Meu Mac · o modelo não injeta um destino de atalho, nem escolhe o navegador',async t=>{
  const action={type:'web',url:'https://muse.ai/'};
  const {launches,preview}=scenario(t,{model:async()=>({text:JSON.stringify({actions:[action]})})});
  await assert.rejects(preview('Abra o site mencionado',randomUUID()),/HTTPS/);
  assert.throws(()=>parse(JSON.stringify({actions:[{...action,browser:'Chrome'}]})),{code:'ORBITA_MAC'});
  const app=createApps({run:()=>assert.fail()});
  assert.throws(()=>app.describe({...action,browser:'Terminal'}),{code:'ORBITA_MAC'});
  assert.deepEqual(launches,[]);
});

test('Meu Mac · revogar uma sessão alcança somente as prévias e o seletor dessa sessão',async t=>{
  const first={},second={};
  const signals=[];
  const chooser=signal=>new Promise(resolve=>{
    signals.push(signal);
    signal.addEventListener('abort',()=>resolve(''),{once:true});
  });
  const {mac,owner,preview,launches}=scenario(t,{chooser});
  const p=await preview('Abra o Finder',first),q=await preview('Abra o WhatsApp',second);
  const a=mac.folder(owner,first,'choose'),b=mac.folder(owner,second,'choose');
  mac.revokeSession(first);
  await a;
  assert.equal(signals[0].aborted,true);
  assert.equal(signals[1].aborted,false);
  assert.throws(p.claim,{status:409});
  assert.equal(p.run.state,'cancelled');
  assert.equal(q.run.state,'review');
  mac.revokeSession(second);
  await b;
  assert.equal(signals[1].aborted,true);
  assert.equal(q.run.state,'cancelled');
  assert.deepEqual(launches,[]);
});

test('Meu Mac · a sessão revogada durante o planejamento não recebe prévia',async t=>{
  let valid=true;
  const {preview,launches}=scenario(t,{model:async()=>{
    valid=false;
    return {text:JSON.stringify({actions:[{type:'app',name:'Notas'}]})};
  }});
  await assert.rejects(preview('Abra o aplicativo citado',randomUUID(),()=>valid),{status:403});
  assert.deepEqual(launches,[]);
});

test('Meu Mac · revogação antes da execução bloqueia todos os efeitos',async t=>{
  let valid=true;
  const {preview,launches}=scenario(t);
  const p=await preview('Abra o Finder',randomUUID(),()=>valid);
  valid=false;
  await p.execute();
  assert.equal(p.run.state,'failed');
  assert.deepEqual(launches,[]);
});

test('Meu Mac · a resposta de uma etapa em curso é descartada ao perder acesso',async t=>{
  let valid=true;
  const {preview,launches}=scenario(t,{effect:()=>{valid=false}});
  const p=await preview('Confira a bateria e o espaço livre no disco do meu Mac.',randomUUID(),()=>{
    if(!valid)throw Error('dado privado da sessão');
  });
  await p.execute();
  assert.equal(p.run.state,'failed');
  assert.deepEqual(p.run.mac.steps.map(x=>x.state),['failed','skipped']);
  assert.doesNotMatch(p.run.mac.notice,/dado privado/);
  assert.equal(p.run.mac.steps[0].result,undefined);
  assert.deepEqual(launches,[['/usr/bin/pmset','-g','batt']]);
});

test('Meu Mac · trocar a pasta só revoga prévias da sessão que mudou de pasta',async t=>{
  const {mac,owner,preview}=scenario(t);
  const first=randomUUID(),second=randomUUID();
  const a=await preview('Abra o Finder',first),b=await preview('Abra o Finder',second);
  await mac.folder(owner,first,'clear');
  assert.equal(a.run.state,'cancelled');
  assert.equal(b.run.state,'review');
  assert.throws(a.claim,{status:409});
  mac.stop(owner);
  assert.equal(b.run.state,'cancelled');
});

const nativeCommand='Execute o atalho Organizar fotos no meu Mac';
const nativeList='Liste os atalhos do Órbita no meu Mac';
function shortcuts(t){
  const {EventEmitter}=require('node:events');
  const config={folder:randomUUID(),id:randomUUID(),calls:[],launches:[],valid:true};
  const setup=scenario(t,{driver:{
    run:async(file,args,opts)=>{
      config.calls.push([file,...args]);
      assert.equal(opts.shell,false);
      if(config.failure)throw Error('Falha privada '+config.folder);
      if(config.revoke===config.calls.length)config.valid=false;
      return {stdout:args[1]==='--folders'
        ?config.folders??('Outra pasta ('+randomUUID()+')\nÓrbita ('+config.folder+')\n')
        :config.entries??('Organizar fotos ('+config.id+')\n')};
    },
    launch:(file,args,opts)=>{
      config.launches.push({file,args,opts});
      const child=new EventEmitter();
      queueMicrotask(()=>child.emit('close',config.status??0));
      return child;
    }
  }});
  return {...setup,config,ask:(message=nativeCommand)=>setup.preview(message,randomUUID(),()=>config.valid)};
}

test('Atalhos · apenas nome literal, sem comandos compostos ou ações criadas pelo modelo',()=>{
  assert.equal(detect(nativeCommand),true);
  assert.equal(detect(nativeList),true);
  assert.deepEqual(shortcut('Execute o atalho “Organizar fotos” no meu Mac.'),[{type:'shortcutRun',name:'Organizar fotos'}]);
  for(const message of [
    'Não execute o atalho Organizar fotos no meu Mac',
    'Como executar o atalho Organizar fotos no meu Mac?',
    'Execute o atalho Organizar fotos e envie o vídeo no meu Mac',
    'Execute o atalho Organizar fotos no meu Mac e abra o Finder',
    'Execute o atalho --opção no meu Mac',
    'Execute o atalho Nome;ls no meu Mac',
    'Execute o atalho '+randomUUID()+' no meu Mac',
    'Execute o atalho Organizar fotos no meu Mac?'
  ]){
    assert.equal(isShortcut(message),false,message);
    assert.throws(()=>shortcut(message),{code:'ORBITA_MAC'});
  }
  for(const action of [{type:'shortcutList'},{type:'shortcutRun',name:'Organizar fotos',folderId:randomUUID(),shortcutId:randomUUID()}])
    assert.throws(()=>parse(JSON.stringify({actions:[action]})),{code:'ORBITA_MAC'});
});

test('Atalhos · lista somente nomes únicos da pasta Órbita e só após confirmação',async t=>{
  const {ask,config}=shortcuts(t);
  config.entries=['Organizar fotos','Repetido','Repetido','--nome', 'Exportar vídeos'].map(name=>name+' ('+randomUUID()+')').join('\n');
  const p=await ask(nativeList);
  assert.deepEqual(config.calls,[]);
  await p.execute();
  assert.equal(p.run.state,'done');
  assert.deepEqual(config.calls,[
    ['/usr/bin/shortcuts','list','--folders','--show-identifiers'],
    ['/usr/bin/shortcuts','list','--folder-name',config.folder,'--show-identifiers']
  ]);
  assert.match(p.run.mac.steps[0].result,/Organizar fotos.*Exportar vídeos/s);
  assert.doesNotMatch(p.run.mac.steps[0].result,/Repetido|nome\b.*--|Outra pasta|[\da-f]{8}-/);
  assert.deepEqual(config.launches,[]);
});

test('Atalhos · aprova uma vez, revalida a pasta e o atalho, executa pelo UUID, sem entrada e sem saída',async t=>{
  const {ask,config}=shortcuts(t);
  const p=await ask();
  assert.equal(p.run.state,'review');
  assert.match(p.run.mac.steps[0].title,/Organizar fotos.*outros apps.*confia/);
  assert.equal(config.calls.length,2);
  assert.deepEqual(config.launches,[]);
  await p.execute();
  assert.equal(p.run.state,'done');
  assert.deepEqual(config.calls.slice(2),config.calls.slice(0,2));
  assert.equal(config.launches.length,1);
  const [{file,args,opts}]=config.launches;
  assert.equal(file,'/usr/bin/shortcuts');
  assert.deepEqual(args,['run',config.id]);
  assert.equal(opts.shell,false);
  assert.equal(opts.stdio,'ignore');
  assert.doesNotMatch(JSON.stringify(p.run),new RegExp(config.id+'|'+config.folder));
  assert.throws(p.claim,{status:409});
});

test('Atalhos · sem prévia para homônimos, itens ausentes ou inválidos e falhas do aplicativo',async t=>{
  const {ask,config}=shortcuts(t);
  await assert.rejects(ask('Execute o atalho organizar fotos no meu Mac'),/nome exato/);
  for(const entries of ['', 'Organizar fotos (invalido)', 'Organizar fotos ('+config.id+')\nOutro ('+config.id+')',
    'Organizar fotos ('+config.id+')\nOrganizar fotos ('+randomUUID()+')']){
    config.entries=entries;
    await assert.rejects(ask(),{code:'ORBITA_MAC'});
  }
  delete config.entries;
  config.folders='Órbita ('+config.folder+')\nÓrbita ('+randomUUID()+')';
  await assert.rejects(ask(),/uma única pasta/);
  config.failure=true;
  await assert.rejects(ask(),e=>e.code==='ORBITA_MAC'&&!e.message.includes(config.folder));
  assert.deepEqual(config.launches,[]);
});

test('Atalhos · alteração de identidade ou sessão durante a conferência interrompe a execução',async t=>{
  const {ask,config}=shortcuts(t);
  for(const key of ['id','folder']){
    const p=await ask();
    config[key]=randomUUID();
    await p.execute();
    assert.equal(p.run.state,'failed');
    assert.match(p.run.mac.notice,/mudou desde a prévia/);
  }
  const p=await ask();
  config.revoke=config.calls.length+2;
  await p.execute();
  assert.equal(p.run.state,'failed');
  assert.deepEqual(config.launches,[]);
});
