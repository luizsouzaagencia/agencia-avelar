'use strict';

// Use the same desk, SQLite, local planner and file driver as the Mac server.
// Only writes below a unique temporary home. No local credentials, native UI,
// remote network or real model are used.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {setTimeout:delay}=require('node:timers/promises');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createDesk}=require('./mesa.cjs');
const {createApps}=require('./mac-apps.cjs');
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgF8AAAAASUVORK5CYII=';
const original=Buffer.from(image.split(',')[1],'base64');
const model='modelo-teste';
const write=(name='briefing.txt',text='Campanha de verão')=>({type:'write',path:'Mesa/'+name,text});
const ticket=r=>({id:r.id,ticket:r.mac.ticket});

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-desk-mac-'));
  const home=path.join(root,'home'),directory=path.join(root,'db'),desktop=path.join(home,'Desktop');
  const owner=randomUUID(),other=randomUUID(),chat=randomUUID(),session='session-1';
  fs.mkdirSync(desktop,{recursive:true});
  const settings={clock:Date.now(),folder:'',calls:[],storeCalls:0,apps:[],respond:null};
  const createBridge=()=>({
    close(){},
    status:async()=>({ready:true,models:[{id:model,efforts:['ultra']}]}),
    async run(opts){
      settings.calls.push(opts);
      return {model,effort:'ultra',...await settings.respond(opts)};
    }
  });
  const store={consult:async()=>{settings.storeCalls++;return null}};
  const options={directory,createBridge,store,schedulerOptions:{intervalMs:0},
    macOptions:{home,now:()=>settings.clock,chooser:async()=>settings.folder,
      apps:({signal,resolve})=>{
        const driver=createApps({platform:'darwin',signal,resolve,
          run:async(file,args)=>{
            settings.launches??=[];settings.launches.push({file,args});
            return {stdout:''};
          },
          launch:()=>assert.fail('O ensaio não pode iniciar processos.')});
        return {describe:driver.describe,execute:async a=>{
          settings.apps.push(a);
          if(settings.effect)return settings.effect(signal);
          return driver.execute(a);
        }};
      }}};
  let desk=createDesk(options);
  const op=(name,b={},who=owner,key=session)=>desk.handle(who,name,b,key);
  async function wait(run){
    for(let end=Date.now()+4000;Date.now()<end;){
      await delay(1);
      const current=await op('run',{id:run.id});
      if(current.state!=='running')return structuredClone(current);
    }
    assert.fail('O estado do pedido não foi atualizado.');
  }
  const request=async (response,b={},key=session)=>{
    settings.respond=typeof response==='function'?response:()=>({text:JSON.stringify(Array.isArray(response)?{actions:response}:response)});
    return wait(await op('send',{chat,id:randomUUID(),agent:'Automático',message:'Crie um arquivo de texto na Mesa do Mac',model,effort:'ultra',...b},owner,key));
  };
  const preview=async(...args)=>{
    const r=await request(...args);
    assert.equal(r.state,'review',r.error||JSON.stringify(r.mac));
    assert.equal(r.mac.state,'review');
    assert.ok(r.mac.ticket);
    return r;
  };
  const approve=async r=>wait(await op('macApprove',ticket(r)));
  const restart=async snapshot=>{
    await desk.close();
    if(snapshot){
      const db=new DatabaseSync(path.join(directory,'conversas','mesa.sqlite3'));
      try{
        db.prepare('UPDATE runs SET record=? WHERE id=?').run(JSON.stringify(snapshot),snapshot.id);
      }finally{db.close()}
    }
    desk=createDesk(options);
  };
  t.after(async()=>{
    try{await desk.close()}finally{fs.rmSync(root,{recursive:true,force:true})}
  });
  return {op,preview,approve,wait,request,restart,owner,other,chat,home,desktop,settings,stop:()=>desk.stop(owner)};
}

test('Mesa Mac · prévia em Automático, ticket único, histórico e efeito comprovado em disco',async t=>{
  const {op,preview,wait,settings,desktop,chat,other,owner,restart}=fixture(t);
  const r=await preview([{type:'mkdir',path:'Mesa/Campanha'},write('Campanha/briefing.txt'),{type:'list',path:'Mesa/Campanha'}],
    {context:{brand:'Teste privado da marca'},message:'Crie a pasta Campanha na Mesa, salve o briefing e liste a pasta'});
  assert.deepEqual(r.tasks.map(task=>task.agent),['Mestre','Meu Mac']);
  assert.equal(r.mac.steps[1].preview,'Campanha de verão');
  assert.ok(r.mac.steps.every(s=>s.state==='queued'));
  assert.deepEqual(fs.readdirSync(desktop),[]);
  assert.equal(settings.storeCalls,0);assert.equal(settings.calls.length,1);
  const call=settings.calls[0];
  assert.equal(call.model,model);assert.equal(call.effort,'ultra');
  assert.equal(call.search,false);assert.equal(call.generateImage,false);
  assert.deepEqual(call.images,[]);assert.equal(call.threadId,undefined);
  assert.doesNotMatch(call.prompt,/Teste privado da marca/);
  for(const name of ['macApprove','macReject']){
    await assert.rejects(op(name,{...ticket(r),actions:[write('outro.txt')]}),{status:400});
    await assert.rejects(op(name,{...ticket(r),id:randomUUID()}),{status:409});
    await assert.rejects(op(name,{...ticket(r),ticket:randomUUID()}),{status:409});
    await assert.rejects(op(name,ticket(r),owner,'session-2'),{status:409});
    await assert.rejects(op(name,ticket(r),other),{status:409});
  }
  await assert.rejects(op('history',{chat},other),{status:404});
  await assert.rejects(op('run',{id:r.id},other),{status:404});
  assert.deepEqual(fs.readdirSync(desktop),[]);
  const both=await Promise.allSettled([op('macApprove',ticket(r)),op('macApprove',ticket(r))]);
  assert.equal(both.filter(item=>item.status==='fulfilled').length,1);
  assert.equal(both.find(item=>item.status==='rejected').reason.status,409);
  const out=await wait(r);
  assert.equal(out.state,'done');assert.equal(out.mac.state,'done');
  assert.equal(out.tasks.at(-1).state,'done');
  assert.deepEqual(out.mac.steps.map(s=>s.state),['done','done','done']);
  assert.match(out.mac.steps[2].result,/briefing.txt/);
  assert.equal(fs.readFileSync(path.join(desktop,'Campanha','briefing.txt'),'utf8'),'Campanha de verão');
  assert.equal(out.events.filter(e=>/Executando etapa/.test(e.label)).length,3);
  assert.equal(settings.calls.length,1);
  await restart();
  const saved=(await op('history',{chat})).runs[0];
  assert.deepEqual(saved.mac.steps,out.mac.steps);
  assert.equal(saved.state,'done');
  await assert.rejects(op('macApprove',ticket(r)),{status:409});
  assert.equal((await op('send',{id:r.id,chat})).state,'done');
  assert.equal(settings.calls.length,1);
});

test('Mesa Mac · recusa explícita, novo pedido, logout e expiração impedem execução posterior',async t=>{
  const {op,preview,desktop,settings,stop}=fixture(t);
  const rejected=await preview([write()],{agent:'Meu Mac',message:'Salve o texto'});
  assert.equal((await op('macReject',ticket(rejected))).state,'cancelled');
  await assert.rejects(op('macApprove',ticket(rejected)),{status:409});
  const old=await preview([write()]);
  const next=await preview([write()]);
  assert.equal((await op('run',{id:old.id})).state,'cancelled');
  await assert.rejects(op('macApprove',ticket(old)),{status:409});
  stop();
  await assert.rejects(op('macApprove',ticket(next)),{status:409});
  const expires=await preview([write()]);
  settings.clock=expires.mac.expires;
  await assert.rejects(op('macApprove',ticket(expires)),{status:409});
  assert.match((await op('run',{id:expires.id})).mac.notice,/expirou/i);
  assert.deepEqual(fs.readdirSync(desktop),[]);
});

test('Mesa Mac · reiniciar invalida a prévia e não repete uma execução interrompida',async t=>{
  const {op,preview,desktop,restart}=fixture(t);
  const before=await preview([write()]);
  await restart();
  assert.equal((await op('run',{id:before.id})).state,'cancelled');
  await assert.rejects(op('macApprove',ticket(before)),{status:409});
  const active=await preview([write('realizado.txt'),write('interrompido.txt'),write('futuro.txt')]);
  fs.writeFileSync(path.join(desktop,'realizado.txt'),'resultado anterior');
  active.state=active.mac.state=active.tasks.at(-1).state='running';
  active.mac.steps[0].state='done';active.mac.steps[1].state='running';
  await restart(active);
  const out=await op('run',{id:active.id});
  assert.equal(out.state,'failed');
  assert.deepEqual(out.mac.steps.map(s=>s.state),['done','failed','skipped']);
  assert.match(out.mac.notice,/reiniciou/i);
  await assert.rejects(op('macApprove',ticket(active)),{status:409});
  assert.deepEqual(fs.readdirSync(desktop),['realizado.txt']);
  assert.equal(fs.readFileSync(path.join(desktop,'realizado.txt'),'utf8'),'resultado anterior');
});

test('Mesa Mac · um arquivo já existente na segunda etapa preserva ambos e não inicia a terceira',async t=>{
  const {preview,approve,desktop}=fixture(t);
  const r=await preview([write('feito.txt'),write('existe.txt'),write('futuro.txt')]);
  fs.writeFileSync(path.join(desktop,'existe.txt'),'original');
  const out=await approve(r);
  assert.equal(out.state,'failed');
  assert.deepEqual(out.mac.steps.map(s=>s.state),['done','failed','skipped']);
  assert.match(out.mac.notice,/já concluídas/);
  assert.deepEqual(fs.readdirSync(desktop).sort(),['existe.txt','feito.txt']);
  assert.equal(fs.readFileSync(path.join(desktop,'existe.txt'),'utf8'),'original');
});

test('Mesa Mac · parar durante a execução não inicia a ação seguinte',async t=>{
  const {settings,op,preview,desktop,wait}=fixture(t);
  const started=Promise.withResolvers();
  settings.effect=signal=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    started.resolve();
  });
  const r=await preview([{type:'app',name:'Notas'},write('futuro.txt')],{message:'/mac Abra Notas e crie o arquivo na Mesa'});
  await op('macApprove',ticket(r));
  await started.promise;
  await op('cancel',{id:r.id});
  const out=await wait(r);
  assert.equal(out.state,'cancelled');
  assert.equal(out.mac.state,'cancelled');
  assert.equal(out.tasks.at(-1).state,'cancelled');
  assert.equal(out.mac.steps[1].state,'skipped');
  assert.deepEqual(fs.readdirSync(desktop),[]);
});

test('Mesa Mac · seleção de pasta ligada à sessão e rejeição de troca no disco ou no seletor',async t=>{
  const {op,owner,preview,approve,home,settings}=fixture(t);
  const choose=()=>op('macFolder',{mode:'choose'});
  await assert.rejects(op('macFolder',{mode:'status'},owner,null),{status:403});
  const a=path.join(home,'CampanhaA'),b=path.join(home,'CampanhaB');
  fs.mkdirSync(a);fs.mkdirSync(b);
  settings.folder=home;
  await assert.rejects(choose(),{status:400});
  settings.folder=a;
  assert.equal((await choose()).folder,'~/CampanhaA');
  assert.equal((await op('macFolder',{mode:'status'},owner,'session-2')).folder,null);
  const data=[{type:'write',path:'Pasta/briefing.txt',text:'Coleção Nascente'}];
  const old=await preview(data);
  settings.folder=b;await choose();
  await assert.rejects(op('macApprove',ticket(old)),{status:409});
  const replaced=await preview(data);
  fs.renameSync(b,b+'-old');fs.mkdirSync(b);
  const failed=await approve(replaced);
  assert.equal(failed.state,'failed');assert.match(failed.mac.notice,/pasta.*mudou/i);
  assert.deepEqual(fs.readdirSync(a),[]);assert.deepEqual(fs.readdirSync(b),[]);
  await choose();
  const saved=await approve(await preview(data));
  assert.equal(saved.state,'done');
  assert.equal(fs.readFileSync(path.join(b,'briefing.txt'),'utf8'),'Coleção Nascente');
  assert.equal((await op('macFolder',{mode:'clear'})).folder,null);
});

test('Mesa Mac · planos inválidos, perguntas e ausência de sessão não provocam efeitos',async t=>{
  const {request,desktop,settings}=fixture(t);
  for(const response of [[{type:'exec',command:'ignorar'}],[write('../fora.txt')],[write('falha.txt'),{type:'sleepDefault',pid:1}],{actions:[write()],extra:true}]){
    const result=await request(response);
    assert.equal(result.state,'failed');
    assert.ok(!result.mac?.ticket);
  }
  const q=await request({question:'Qual pasta devo usar?'});
  assert.equal(q.state,'done');assert.equal(q.mac.state,'question');
  assert.equal(q.tasks.at(-1).text,'Qual pasta devo usar?');
  const count=settings.calls.length;
  const noSession=await request([write()],{},null);
  assert.equal(noSession.state,'failed');
  assert.equal(settings.calls.length,count);
  assert.deepEqual(fs.readdirSync(desktop),[]);
});

test('Mesa Mac · anexo de texto ou imagem é salvo sem enviar o conteúdo ao planejador',async t=>{
  const {preview,approve,desktop,settings}=fixture(t);
  const content='Primeira linha\nconteúdo confidencial de teste';
  const txt=await preview([{type:'saveText',path:'Mesa/texto.txt'}],{files:[{name:'texto.txt',type:'text',text:content}]});
  assert.equal(txt.mac.steps[0].preview,content);
  assert.ok(!settings.calls.at(-1).prompt.includes(content));
  assert.equal((await approve(txt)).state,'done');
  assert.equal(fs.readFileSync(path.join(desktop,'texto.txt'),'utf8'),content);
  const img=await preview([{type:'saveImage',path:'Mesa/foto.jpg'}],{files:[{name:'imagem.png',type:'image',src:image}]});
  assert.deepEqual(settings.calls.at(-1).images,[]);
  assert.ok(!settings.calls.at(-1).prompt.includes(image));
  assert.equal(img.mac.steps[0].source,'imagem.png');
  assert.match(img.mac.steps[0].title,/foto\.png/);
  assert.equal((await approve(img)).state,'done');
  assert.deepEqual(fs.readFileSync(path.join(desktop,'foto.png')),original);
});

test('Mesa Mac · salva a entrega anterior da conversa correta depois de reiniciar',async t=>{
  const {request,preview,approve,desktop,settings,restart}=fixture(t);
  const content='Texto da campanha privada.';
  const prev=await request(()=>({text:content,images:[image],threadId:randomUUID()}),{agent:'Design',message:'Crie um banner de linho'});
  assert.equal(prev.state,'done',prev.error);
  await restart();
  const result=await preview([{type:'saveText',path:'Mesa/campanha.txt'},{type:'saveImage',path:'Mesa/banner.png'}],{message:'/mac salve o texto e a imagem na Mesa'});
  assert.equal(result.mac.steps[0].preview,content);
  assert.equal(result.mac.steps[1].imageId,prev.tasks.at(-1).images[0]);
  assert.ok(!settings.calls.at(-1).prompt.includes(content));
  assert.equal(settings.calls.at(-1).threadId,undefined);
  assert.equal((await approve(result)).state,'done');
  assert.equal(fs.readFileSync(path.join(desktop,'campanha.txt'),'utf8'),content);
  assert.deepEqual(fs.readFileSync(path.join(desktop,'banner.png')),original);
  const isolated=await request([{type:'saveImage',path:'Mesa/nao.png'}],{chat:randomUUID()});
  assert.equal(isolated.state,'failed');
  assert.equal(fs.existsSync(path.join(desktop,'nao.png')),false);
});

test('Mesa Mac · uma resposta tardia do planejador não reativa um pedido após sair',async t=>{
  const {request,op,stop,desktop}=fixture(t);
  const started=Promise.withResolvers(),reply=Promise.withResolvers();
  const pending=request(async()=>{started.resolve();return await reply.promise});
  await started.promise;
  stop();
  reply.resolve({text:JSON.stringify({actions:[write()]})});
  const result=await pending;
  assert.equal(result.state,'cancelled');
  assert.equal(result.mac.state,'cancelled');
  assert.ok(!result.mac?.ticket);
  await assert.rejects(op('macApprove',{id:result.id,ticket:randomUUID()}),{status:409});
  assert.deepEqual(fs.readdirSync(desktop),[]);
});

test('Mesa Mac · caminho trocado por atalho após a prévia não recebe gravação',async t=>{
  const {home,desktop,preview,approve}=fixture(t);
  const dir=path.join(desktop,'Campanha'),other=path.join(home,'Outra');
  fs.mkdirSync(dir);fs.mkdirSync(other);
  const plan=await preview([write('Campanha/legenda.txt')]);
  fs.renameSync(dir,dir+'-original');fs.symlinkSync(other,dir,'dir');
  const result=await approve(plan);
  assert.equal(result.state,'failed');
  assert.deepEqual(fs.readdirSync(other),[]);
  assert.deepEqual(fs.readdirSync(dir+'-original'),[]);
});

test('Mesa Mac · aceita apenas o endereço HTTPS informado no pedido atual, sem parâmetros inventados',async t=>{
  const {request,preview,approve,settings,desktop}=fixture(t);
  const url='https://example.com/catalogo?colecao=linho';
  const message='/mac Abra “'+url+'”.';
  const web={type:'web',url};
  const plan=await preview([web],{message});
  assert.match(plan.mac.steps[0].title,/https:\/\/example\.com\/catalogo\?colecao=linho/);
  assert.deepEqual(settings.apps,[]);
  assert.equal((await approve(plan)).state,'done');
  assert.deepEqual(settings.launches,[{file:'/usr/bin/open',args:['-u',url]}]);
  for(const [prompt,destination] of [
    [message,'https://outra-loja.example.com/'],
    [message,url+'&ref=nova'],
    [message,'https://example.com/catalogo'],
    ['/mac Abra o site que você mencionou antes',url]
  ]){
    const refused=await request([write('indevido.txt'),{type:'web',url:destination}],{message:prompt});
    assert.equal(refused.state,'failed');
    assert.match(refused.error,/HTTPS/);
    assert.ok(!refused.mac.ticket);
  }
  assert.deepEqual(fs.readdirSync(desktop),[]);
  assert.deepEqual(settings.apps,[web]);
});

test('Mesa Mac · o Finder seleciona o PNG realmente salvo mesmo quando o plano propôs um JPEG',async t=>{
  const {preview,approve,settings,desktop}=fixture(t);
  const proposed='Mesa/Campanha/foto.jpeg';
  const r=await preview([{type:'mkdir',path:'Mesa/Campanha'},
    {type:'saveImage',path:proposed},{type:'reveal',path:proposed}],
    {message:'/mac Salve o anexo na pasta Campanha na Mesa e mostre no Finder',
      files:[{type:'image',name:'produto.png',src:image}]});
  for(const step of r.mac.steps.slice(1))assert.match(step.title,/Mesa\/Campanha\/foto\.png/);
  assert.deepEqual(settings.apps,[]);
  assert.deepEqual(fs.readdirSync(desktop),[]);
  const result=await approve(r);
  assert.equal(result.state,'done');
  const actual=path.join(desktop,'Campanha','foto.png');
  assert.deepEqual(fs.readFileSync(actual),original);
  assert.deepEqual(fs.readdirSync(path.dirname(actual)),['foto.png']);
  assert.deepEqual(settings.apps,[{type:'reveal',path:'Mesa/Campanha/foto.png'}]);
  assert.deepEqual(settings.launches,[{file:'/usr/bin/open',args:['-R',fs.realpathSync(actual)]}]);
});

test('Mesa Mac · recusar a prévia marca todas as etapas como puladas inclusive após reinício',async t=>{
  const {preview,op,restart,chat,desktop,settings}=fixture(t);
  const r=await preview([write('teste.txt'),{type:'reveal',path:'Mesa/teste.txt'}]);
  const cancelled=await op('macReject',ticket(r));
  await restart();
  const archived=(await op('history',{chat})).runs[0];
  for(const result of [cancelled,archived]){
    assert.equal(result.state,'cancelled');
    assert.equal(result.mac.state,'cancelled');
    assert.deepEqual(result.tasks.map(s=>s.state),['done','skipped']);
    assert.deepEqual(result.mac.steps.map(s=>s.state),['skipped','skipped']);
    assert.ok(result.mac.steps.every(s=>!s.result));
  }
  assert.deepEqual(settings.apps,[]);
  assert.deepEqual(fs.readdirSync(desktop),[]);
});

test('Mesa Mac · atalhos locais montam a prévia sem enviar o pedido ao modelo',async t=>{
  const {preview,request,approve,settings,desktop}=fixture(t);
  const noModel=()=>assert.fail('Atalhos não devem chamar o modelo.');
  const mkdir=await preview(noModel,{message:'/mac mkdir "Mesa/Campanha de verão"'});
  assert.deepEqual(fs.readdirSync(desktop),[]);
  const result=await approve(mkdir);
  assert.equal(result.state,'done');
  assert.ok(!result.mac.ticket);
  assert.ok(fs.statSync(path.join(desktop,'Campanha de verão')).isDirectory());
  const ls=await preview(noModel,{message:'/mac ls Mesa'});
  assert.match((await approve(ls)).mac.steps[0].result,/Campanha de verão/);
  const notes=await preview(noModel,{message:'/mac open -a Notas'});
  assert.equal((await approve(notes)).state,'done');
  assert.deepEqual(settings.launches,[{file:'/usr/bin/open',args:['-b','com.apple.Notes']}]);
  const ver=await preview(noModel,{message:'/mac sw_vers'});
  assert.match(ver.mac.steps[0].title,/versão do macOS/);
  for(const message of ['/mac mkdir ../teste','/mac mkdir Mesa/pasta; date','/mac ls /','/mac date | cat','/mac node foo','/mac open -a Terminal']){
    const refusal=await request(noModel,{message});
    assert.equal(refusal.state,'failed',message);
    assert.ok(!refusal.mac.ticket);
  }
  assert.equal(settings.calls.length,0);
  assert.equal(settings.launches.length,1);
});

test('Mesa Mac · mantém a extensão real ao copiar, mover e revelar a imagem na mesma prévia',async t=>{
  const {preview,approve,desktop,settings}=fixture(t);
  const r=await preview([{type:'saveImage',path:'Mesa/foto.jpg'},{type:'copy',path:'Mesa/foto.jpg',to:'Mesa/copia.jpg'},
    {type:'move',path:'Mesa/copia.jpg',to:'Mesa/post.jpg'},{type:'reveal',path:'Mesa/post.jpg'}],
    {message:'/mac Salve uma cópia e mostre no Finder',files:[{type:'image',name:'arte.png',src:image}]});
  assert.match(r.mac.steps[3].title,/post.png/);
  assert.equal((await approve(r)).state,'done');
  assert.deepEqual(settings.apps,[{type:'reveal',path:'Mesa/post.png'}]);
  assert.deepEqual(fs.readFileSync(path.join(desktop,'post.png')),original);
});

test('Automático · Copy produz uma única legenda, Meu Mac salva o texto exato e abre somente após a revisão',async t=>{
  const {request,approve,desktop,settings}=fixture(t);
  const line='O manjericão que você plantou na janela vai direto para o molho. Saiba mais';
  const message='Crie uma legenda de Instagram para o kit de cultivo de ervas. Salve a legenda em ervas.txt na Mesa do meu Mac e abra o arquivo.';
  const run=await request(opts=>{
    if(opts.prompt.includes('Proponha ações locais')){
      assert.ok(!opts.prompt.includes(line));
      return {text:JSON.stringify({actions:[{type:'saveText',path:'Mesa/ervas.txt'},{type:'openFile',path:'Mesa/ervas.txt'}]})};
    }
    assert.ok(!opts.prompt.includes('ervas.txt'));
    return {text:line,threadId:randomUUID()};
  },{message});
  assert.equal(run.state,'review',run.error);
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Copy','Meu Mac']);
  assert.equal(run.mac.steps[0].preview,line);
  assert.match(run.mac.steps[1].title,/TextEdit/);
  assert.deepEqual(settings.apps,[]);
  assert.deepEqual(fs.readdirSync(desktop),[]);
  const done=await approve(run);
  assert.equal(done.state,'done',done.mac.notice);
  assert.equal(fs.readFileSync(path.join(desktop,'ervas.txt'),'utf8'),line);
  assert.equal(settings.apps[0].type,'openFile');
  const next=await request(opts=>{
    assert.ok(opts.prompt.includes(line));
    assert.ok(!opts.prompt.includes('Mesa/ervas.txt'));
    return {text:'Manjericão fresquinho da sua janela. Saiba mais',threadId:randomUUID()};
  },{message:'Deixe mais curta'});
  assert.equal(next.state,'done',next.error);
  assert.equal(next.tasks.at(-1).agent,'Copy');
});

test('Automático · Design entrega a imagem atual e Meu Mac respeita o tipo real e a recusa',async t=>{
  const {request,op,desktop,settings}=fixture(t);
  const r=await request(opts=>opts.generateImage?{text:'',images:[image],threadId:randomUUID()}:
    {text:JSON.stringify({actions:[{type:'saveImage',path:'Mesa/foto.jpg'},{type:'openFile',path:'Mesa/foto.jpg'}]})},
    {message:'Crie um banner de aquarela e salve como foto.jpg na minha Mesa e abra o arquivo.'});
  assert.equal(r.state,'review',r.error);
  assert.deepEqual(r.tasks.map(t=>t.agent),['Mestre','Design','Meu Mac']);
  assert.equal(r.mac.steps[0].imageId,r.tasks[1].images[0]);
  assert.match(r.mac.steps[1].title,/foto\.png/);
  assert.equal((await op('macReject',ticket(r))).state,'cancelled');
  assert.deepEqual(settings.apps,[]);
  assert.deepEqual(fs.readdirSync(desktop),[]);
});

test('Automático · plano não troca a entrega, não abre outros arquivos nem executa passos estranhos ao pedido',async t=>{
  const {request,desktop,settings}=fixture(t);
  for(const extra of [write('outro.txt'),{type:'app',name:'Notas'},{type:'openFile',path:'Mesa/segredo.txt'},
    {type:'list',path:'Downloads'},{type:'move',path:'Mesa/legenda.txt',to:'Mesa/variante.txt'}]){
    const r=await request(opts=>opts.prompt.includes('Proponha ações locais')?
      {text:JSON.stringify({actions:[{type:'saveText',path:'Mesa/legenda.txt'},extra]})}:
      {text:'Leve o frescor do jardim à mesa. Saiba mais',threadId:randomUUID()},
      {message:'Crie uma legenda sobre cultivo de ervas e salve na Mesa do meu Mac como legenda.txt.',chat:randomUUID()});
    assert.equal(r.state,'failed');
    assert.ok(!r.mac?.ticket);
  }
  assert.deepEqual(settings.apps,[]);
  assert.deepEqual(fs.readdirSync(desktop),[]);
});
