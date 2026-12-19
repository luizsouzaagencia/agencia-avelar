'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {createFiles}=require('./mac-files.cjs');
const {createApps,appNames,appName,systemInfo,openFileApp}=require('./mac-apps.cjs');
function fake(custom={}){
  const calls=[];
  const timer={child:null};
  const driver=createApps({platform:'darwin',timer,
    run:async(file,args,options)=>{calls.push({file,args,options});return {stdout:''}},
    launch:(file,args,options)=>{
      calls.push({file,args,options});
      const child=new EventEmitter();
      child.kill=s=>{assert.equal(s,'SIGTERM');calls.push('stop');queueMicrotask(()=>child.emit('exit',0));return true};
      child.unref=()=>{};
      queueMicrotask(()=>child.emit('spawn'));
      return child;
    },...custom});
  return {...driver,calls,timer};
}
const blocked=e=>e.code==='ORBITA_MAC'&&!e.message.includes('fixture-secret');

test('Mac · sete diagnósticos de leitura pelo próprio macOS, sem números de série ou caminhos',{skip:process.platform!=='darwin'},async()=>{
  const driver=createApps();
  assert.equal(systemInfo.length,7);
  for(const info of systemInfo){
    const output=await driver.execute({type:'system',info});
    assert.equal(typeof output,'string');
    assert.ok(output.length>3&&output.length<125);
    assert.doesNotMatch(output,/\/dev\/|\/Users\/|id=|serial/i);
  }
});

test('Mac · abertura por ID fixo, endereço visível e Finder resolve o item só na hora de executar',async()=>{
  let resolved=0;
  const {calls,execute,describe}=fake({resolve:p=>{
    assert.equal(p,'Órbita/Nova coleção');resolved++;
    return path.resolve('/pasta de teste/Nova coleção');
  }});
  const reveal={type:'reveal',path:'Órbita/Nova coleção'};
  assert.match(describe(reveal),/Nova coleção/);
  assert.equal(resolved,0);
  const url='https://example.com/novidades?campanha=dezembro&cor=verde';
  assert.equal(describe({type:'web',url}),'Abrir no navegador · '+url);
  assert.ok(appNames.includes('Notas'));assert.equal(appName('chrome'),'Google Chrome');
  assert.equal(appName('com.qualquer.app'),undefined);
  for(const name of appNames)assert.match(describe({type:'app',name}),/Abrir/);
  assert.deepEqual(calls,[]);
  await execute({type:'app',name:'Chrome'});
  await execute({type:'web',url});
  await execute(reveal);
  assert.equal(resolved,1);
  assert.deepEqual(calls.map(c=>c.args),[['-b','com.google.Chrome'],['-u',url],['-R',path.resolve('/pasta de teste/Nova coleção')]]);
  for(const {file,options} of calls){
    assert.equal(file,'/usr/bin/open');assert.equal(options.shell,false);
    assert.deepEqual(Object.keys(options.env).sort(),['LC_ALL','PATH']);assert.ok(options.timeout>0&&options.timeout<=15000);
  }
});

test('Mac · rejeita destinos privados, argumentos extras e comandos fora da lista antes de executar',async()=>{
  const {describe,execute,calls}=fake();
  const tests=[null,{},[],{type:'exec',command:'date'},{type:'system',info:'toString'},
    {type:'system',info:'version',args:['--extra']},{type:'system',info:'id'},
    {type:'app',name:'Chrome --args'},{type:'app',name:'Finder\n'},{type:'app',name:'Terminal'},
    {type:'reveal',path:'Mesa/../outro'},{type:'reveal',path:'/Applications/App'},
    {type:'sleepDefault',pid:42},...[0,301,1.9,'60',NaN].map(minutes=>({type:'awake',minutes})),
    ...['http://example.com','file:///Users/a','https://127.0.0.1','https://[::1]/','https://0x7f000001/',
      'https://user:pass@example.com/','https://host.local/','https://example.com:444/',
      'https://example.com/?access_token=abc','https://example.com/?passWord=abc',
      'https://example.com/?%73ession=x','https://example.com/%0d%0a',
      'https://example.com/a.command','https://example.com/%61%2Edmg',
      'https://example.com/\u202e','https://example.com/#auth'].map(url=>({type:'web',url}))];
  for(const data of tests){
    assert.throws(()=>describe(data),blocked);
    await assert.rejects(execute(data),blocked);
  }
  assert.deepEqual(calls,[]);
});

test('Mac · cancelamento, resultado inválido ou pasta inacessível não expõem logs',async()=>{
  const signal=AbortSignal.abort();
  const aborted=fake({signal});
  await assert.rejects(aborted.execute({type:'system',info:'date'}),blocked);
  assert.deepEqual(aborted.calls,[]);
  const failure=()=>{throw Error('fixture-secret')};
  const {execute}=fake({resolve:failure,run:failure});
  await assert.rejects(execute({type:'app',name:'Finder'}),blocked);
  await assert.rejects(execute({type:'reveal',path:'Órbita/novo'}),blocked);
  await assert.rejects(fake({run:async()=>({stdout:'fixture-secret'})}).execute({type:'system',info:'version'}),blocked);
  await assert.rejects(fake({platform:'other'}).execute({type:'system',info:'date'}),blocked);
});

test('Mac · temporizador simulado usa duração limitada e encerra somente o próprio processo',async()=>{
  const {calls,timer,execute}=fake();
  const request={type:'awake',minutes:300};
  assert.match(await execute(request),/300 min/);
  assert.equal(calls[0].file,'/usr/bin/caffeinate');
  assert.equal(calls[0].options.shell,false);
  assert.deepEqual(calls[0].args,['-d','-i','-t','18000','-w',String(process.pid)]);
  await assert.rejects(execute(request),blocked);
  assert.equal(calls.length,1);
  const other=fake({timer});
  assert.match(await other.execute({type:'sleepDefault'}),/encerrado/);
  assert.equal(calls[1],'stop');assert.equal(timer.child,null);
  assert.match(await other.execute({type:'sleepDefault'}),/Não há/);
  await execute({type:'awake',minutes:1});
  timer.child.emit('exit',0);
  assert.equal(timer.child,null);
});

function fixture(t){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-mac-abrir-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const dir=path.join(home,'Downloads');
  fs.mkdirSync(dir);
  const files=createFiles({home});
  return {dir,files,...fake({resolve:files.resolve})};
}

test('Mac · abre entregas por extensão em um aplicativo fixo, inclusive depois de salvar',async t=>{
  const {dir,files,describe,execute,calls}=fixture(t);
  for(const [name,id,types] of [
    ['TextEdit','com.apple.TextEdit',['.txt','.md','.CSV']],
    ['Pré-Visualização','com.apple.Preview',['.jpeg','.jpg','.png','.webp','.pdf']],
    ['QuickTime Player','com.apple.QuickTimePlayerX',['.mp4','.mov','.m4v','.m4a','.mp3','.wav']]
  ]){
    for(const ext of types){
      const file='Campanha de verão'+ext;
      const action={type:'openFile',path:'Downloads/'+file};
      assert.equal(openFileApp(action.path),name);
      assert.equal(describe(action),'Abrir com '+name+' · '+action.path);
      if(name==='TextEdit')files.execute({...action,type:'write',text:'fixture-secret'});
      else fs.writeFileSync(path.join(dir,file),'fixture-secret');
      const result=await execute(action);
      assert.ok(result.includes(name));
      assert.doesNotMatch(result,/fixture-secret/);
      const call=calls.at(-1);
      assert.equal(call.file,'/usr/bin/open');
      assert.deepEqual(call.args,['-b',id,files.resolve(action.path)]);
      assert.equal(call.options.shell,false);
    }
  }
  assert.equal(calls.length,14);
});

test('Mac · bloqueia pastas e arquivos incompatíveis, links ou nomes trocados desde a prévia',async t=>{
  const {dir,describe,execute,calls}=fixture(t);
  for(const bad of ['Entrega.zip','comando.sh','Abrir.app','atalho.webloc','Planilha.xlsx','nome.html',
    '../outro.txt','.oculto.md','../outra/demo.jpg','arquivo.pdf/','arquivo.mov\n','arquivo.mov:teste.md']){
    const action={type:'openFile',path:'Downloads/'+bad};
    assert.throws(()=>describe(action),blocked);
    await assert.rejects(execute(action),blocked);
  }
  const action={type:'openFile',path:'Downloads/Texto.txt'};
  const file=path.join(dir,'Texto.txt');
  assert.match(describe(action),/TextEdit/);
  await assert.rejects(execute(action),blocked);
  fs.mkdirSync(file);
  await assert.rejects(execute(action),blocked);
  fs.rmdirSync(file);
  const other=path.join(dir,'Outro.txt');
  fs.writeFileSync(other,'fixture-secret');
  fs.symlinkSync(other,file);
  await assert.rejects(execute(action),blocked);
  fs.unlinkSync(file);
  fs.linkSync(other,file);
  await assert.rejects(execute(action),blocked);
  fs.unlinkSync(file);
  fs.writeFileSync(file,'fixture-secret',{mode:0o700});
  if(process.platform==='win32'){
    // Windows does not expose the POSIX execute bit. Reject executable extensions and ADS.
    for(const name of ['Texto.txt.exe','Texto.txt:run.cmd','Texto.txt.lnk','Texto.txt.bat']){
      await assert.rejects(execute({...action,path:'Downloads/'+name}),blocked);
    }
  }else{
    await assert.rejects(execute(action),blocked);
    fs.chmodSync(file,0o600);
  }
  await assert.rejects(execute({...action,app:'Terminal'}),blocked);
  await assert.rejects(execute({...action,args:['--args']}),blocked);
  const wrong=fake({resolve:()=>other});
  await assert.rejects(wrong.execute(action),blocked);
  assert.deepEqual(wrong.calls,[]);
  assert.deepEqual(calls,[]);
});
