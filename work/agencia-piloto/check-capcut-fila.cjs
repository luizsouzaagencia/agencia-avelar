'use strict';

// Fila real e mídia de entrada real, com a renderização substituída por uma
// barreira controlada. A saída desse dublê serve só para verificar hashes e
// retomadas. Os renders reais são validados separadamente em check-capcut-media.
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {Readable,Writable}=require('node:stream');
const {setTimeout:delay}=require('node:timers/promises');
const {create}=require('./capcut.cjs');
const {sha}=require('./capcut-assets.cjs');
const {run}=require('./capcut-media-io.cjs');
const session='sessao-local-de-teste',owner='titular-A',other='titular-B';
const brief='Edite sem legendas e sem música. Não publique.';
const synthetic='[{"w":"Uma","t":0.1,"f":0.5},{"w":"fala","t":0.51,"f":0.8}]';
const denied=()=>{throw Object.assign(new Error('Sessão expirada'),{status:403})};
function signature(p){return {id:p.id,hash:p.hash,revision:p.revision}}
function input(p,kind,name,data){
  const req=Readable.from([Buffer.from(data)]);
  req.headers={'x-orbita-project':p.id,'x-orbita-kind':kind,'x-orbita-name':encodeURIComponent(name)};
  return req;
}
async function until(read,label){
  for(let i=0;i<250;i++){
    const result=read();
    if(result)return result;
    await delay(8);
  }
  throw Error('A fila não chegou a '+label);
}
async function fixture(t){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-capcut-fila-'));
  const db=new DatabaseSync(':memory:');
  const calls=[],blocked=new Map(),control={pause:false,fail:false,pending:0,peak:0};
  const renderer={
    async render(options){
      const {id,dir,signal,onProgress}=options;
      const result={id,dir,variant:options.variant,format:options.format,project:path.basename(path.dirname(dir))};
      calls.push(result);
      control.peak=Math.max(control.peak,++control.pending);
      try{
        onProgress('Controles de teste',34);
        if(control.pause)await new Promise((resolve,reject)=>{
          const aborted=()=>reject(signal.reason);
          signal.addEventListener('abort',aborted,{once:true});
          blocked.set(id,()=>{signal.removeEventListener('abort',aborted);resolve()});
        });
        signal.throwIfAborted();
        if(control.fail)throw Error('detalhe interno do processo de teste');
        onProgress('Exportação de teste',61);
        const folder='edicao-'+id;
        await fs.mkdir(path.join(dir,folder),{mode:0o700});
        const files={video:folder+'/edicao.mp4',clean:folder+'/limpo.mp4'};
        for(const dest of Object.values(files))await fs.writeFile(path.join(dir,dest),'arquivo de teste '+id,{flag:'wx'});
        onProgress('Revisão de teste',90);
        return {files,width:1080,height:1920,duration:1,fps:30,timeline:{captionSource:'none'},quality:{status:'passed',warnings:[]}};
      }finally{
        blocked.delete(id);control.pending--;
      }
    }
  };
  const studio={
    status:()=>({configured:true,name:'Malu',voiceId:'voz-local-de-teste'}),
    generate:async()=>{throw Error('Geração indevida no teste local')}
  };
  const options={directory,db,renderer,studio,spokenLines:words=>[words.map(w=>w.w).join(' ')]};
  let jobs=create(options);
  t.after(async()=>{await jobs.close();db.close();await fs.rm(directory,{recursive:true,force:true})});
  await run({dir:directory},['-f','lavfi','-i','color=c=teal:s=96x72','-frames:v','1','foto.png']);
  const photo=await fs.readFile(path.join(directory,'foto.png'));
  const call=async(action,body={},o=owner,verify)=> (await jobs.handle(o,{...body,action},session,verify)).project;
  const act=(action,p,o=owner,verify)=>call(action,signature(p),o,verify);
  const add=async(p,o=owner)=> (await jobs.upload(o,input(p,'image','Foto local.png',photo),()=>{})).project;
  const ready=async(extra={},o=owner)=>add(await call('create',{message:brief,...extra},o),o);
  const get=(p,o=owner)=>jobs.get(o,p.id);
  const wait=(p,state,o=owner)=>until(()=>{const fresh=get(p,o);return fresh.state===state&&fresh},state);
  const folder=(p,o=owner)=>path.join(directory,'CAPCUT','PROJETOS',sha(o).slice(0,20),p.id,'r'+(p.folderRevision||p.revision));
  const restart=async()=>{await jobs.close();jobs=create(options)};
  const unblock=async index=>{
    const release=await until(()=>blocked.get(calls[index]?.id),'barreira '+index);release();
  };
  return {get jobs(){return jobs},db,studio,photo,call,act,get,wait,ready,add,calls,control,folder,restart,unblock};
}

test('Sessão, escopo de conta, assinatura da revisão e entradas recusadas',async t=>{
  const f=await fixture(t);
  await assert.rejects(f.jobs.handle(owner,{action:'create',message:brief},null),{status:403});
  for(const action of ['desktop','importDesktop','prepareDesktop','open'])
    await assert.rejects(f.jobs.handle(owner,{action,confirmEmpty:1},'web'),{status:403});
  await assert.rejects(f.call('create',{message:brief},owner,denied),{status:403});
  await assert.rejects(f.call('create',{message:brief,variants:11}));
  const empty=await f.call('create',{message:brief});
  await assert.rejects(f.act('approve',empty),/vídeo ou uma imagem/);
  for(const [kind,name,data] of [['video','../teste.mp4','x'],['video','sem.mp4',''],['image','foto.png','incompatível'],
     ['transcript','fala.json','[{"w":"x","t":2,"f":1}]'],['captions','a.srt','texto solto'],['outro','x.txt','x']]){
    await assert.rejects(f.jobs.upload(owner,input(empty,kind,name,data),()=>{}));
  }
  assert.equal(f.get(empty).assets.length,0);
  const p=await f.add(empty);
  assert.notEqual(empty.hash,p.hash);assert.equal(p.state,'waiting_permission');
  await assert.rejects(f.act('approve',empty),/plano mudou/);
  await assert.rejects(f.act('approve',{...p,hash:'0'.repeat(64)}),{status:409});
  await assert.rejects(f.act('approve',{...p,revision:p.revision+1}),{status:409});
  await assert.rejects(f.add(p),/já está na montagem/);
  for(const op of ['get','approve','update','cancel','detach','narrate','priority','accept'])
    await assert.rejects(f.act(op,p,other),{status:404});
  await assert.rejects(f.add(p,other),{status:404});
  await assert.rejects(f.act('approve',p,owner,denied),{status:403});
  await assert.rejects(f.call('desconhecida',signature(p)),{status:422});
  assert.equal(f.calls.length,0);
  const dropped=await f.call('detach',{...signature(p),assetId:p.assets[0].id});
  assert.equal(dropped.assets.length,0);
  assert.notEqual(p.hash,dropped.hash);
  await assert.rejects(f.act('approve',p),{status:409});
  await f.act('cancel',dropped);
  await assert.rejects(f.act('approve',dropped),{status:409});
});

test('Fila exclusiva, ordem de prioridade, duplicação por titular e isolamento de parada',async t=>{
  const f=await fixture(t);
  f.control.pause=true;
  const a=await f.ready(),copy=await f.ready(),second=await f.ready({format:'4:5'});
  const third=await f.ready({format:'16:9'}),b=await f.ready({},other);
  await f.act('approve',a);await f.wait(a,'editing');
  await assert.rejects(f.act('approve',a),{status:409});
  await assert.rejects(f.act('approve',copy),/idêntica/);
  await f.act('approve',second);await f.act('approve',third);await f.act('approve',b,other);
  await f.act('priority',third);assert.equal(f.get(third).state,'pending');
  await assert.rejects(f.act('priority',a),{status:409});
  await f.unblock(0);
  await f.wait(third,'editing');
  assert.equal(f.get(a).state,'completed');
  assert.equal(f.get(second).state,'pending');
  assert.equal(f.calls[1].project,third.id);
  await f.call('emergency',{id:third.id});
  assert.equal(f.get(third).state,'paused');
  assert.equal(f.get(second).state,'paused');
  await f.wait(b,'editing',other);await f.unblock(2);await f.wait(b,'completed',other);
  assert.equal(f.control.peak,1);
  assert.equal(f.get(copy).state,'waiting_permission');
  await f.act('cancel',second);
  await assert.rejects(f.act('resume',second),{status:409});
});

test('Retoma variantes sem refazer arquivo concluído e exige nova autorização',async t=>{
  const f=await fixture(t);
  const p=await f.ready({variants:2});
  f.control.pause=true;
  await f.act('approve',p);await f.unblock(0);
  await until(()=>f.calls.length===2,'segunda variante');
  const paused=await f.act('pause',p);
  assert.equal(paused.results.length,1);assert.equal(paused.progress>=50,true);
  assert.equal(paused.state,'paused');
  const priorExecution=paused.execution;
  await f.restart();
  assert.equal(f.get(p).state,'paused');
  assert.equal(f.calls.length,2);
  await assert.rejects(f.act('resume',{...p,hash:'alterada'}),{status:409});
  f.control.pause=false;
  await f.act('resume',paused);
  const done=await f.wait(p,'completed');
  assert.equal(done.results.length,2);assert.equal(done.progress,100);
  assert.notEqual(done.execution,priorExecution);
  assert.deepEqual(f.calls.map(x=>x.variant),[1,2,2]);
  assert.equal(f.calls[1].id,f.calls[2].id);
  assert.equal(done.results[0].digests.video,paused.results[0].digests.video);
  const manifest=JSON.parse(await fs.readFile(path.join(f.folder(done),done.results[0].files.manifest),'utf8'));
  assert.equal(manifest.planHash,p.hash);assert.equal(manifest.owner,sha(owner));
  assert.equal(manifest.project,p.id);assert.equal(manifest.run,priorExecution);
  const history=f.db.prepare('SELECT data FROM capcut_ops WHERE project=? ORDER BY rowid').all(p.id).map(x=>JSON.parse(x.data));
  for(const state of ['preparing','editing','reviewing','exporting','paused','completed'])assert(history.some(x=>x.state===state));
  const accepted=await f.act('accept',done);
  assert.equal(accepted.approved,true);
  await assert.rejects(f.act('accept',done),{status:409});
  await assert.rejects(f.act('resume',done),{status:409});
  await assert.rejects(f.call('importDesktop',{...signature(done),desktopName:'outra janela'}),{status:409});
  const rev=await f.call('update',{id:done.id,message:'Troque o CTA para “Confira a peça”'});
  assert.equal(rev.parent,done.id);assert.equal(rev.revision,done.revision+1);
  assert.notEqual(rev.id,p.id);assert.notEqual(rev.hash,p.hash);
  assert.equal(f.get(p).approved,true);assert.equal(rev.approved,false);
  assert.deepEqual(rev.results,[]);assert.deepEqual(rev.assets,p.assets);
});

test('Falhas, cancelamento, revogação da sessão e falha de integridade',async t=>{
  const f=await fixture(t);
  const failed=await f.ready();
  f.control.fail=true;
  await f.act('approve',failed);
  const failure=await f.wait(failed,'failed');
  assert(!failure.error.includes('interno'));
  assert.deepEqual(failure.results,[]);
  f.control.fail=false;f.control.pause=true;
  const stop=await f.ready();
  await f.act('approve',stop);await f.wait(stop,'editing');
  await f.act('cancel',stop);
  assert.equal(f.get(stop).state,'cancelled');
  const expired=await f.ready();
  let good=true;
  await f.act('approve',expired,owner,()=>{if(!good)denied()});
  await f.wait(expired,'editing');good=false;await f.unblock(2);
  await f.wait(expired,'paused');
  const changed=await f.ready();
  await fs.appendFile(path.join(f.folder(changed),changed.assets[0].file),'alteração privada de teste');
  await f.act('approve',changed);
  assert.match((await f.wait(changed,'failed')).error,/conteúdo.*mudou/);
  assert.equal(f.calls.length,3);
});

test('Reinício inesperado recupera todos os estados ativos sem disparar o render',async t=>{
  const f=await fixture(t),projects=[];
  const update=f.db.prepare('UPDATE capcut_jobs SET data=? WHERE id=?');
  for(const state of ['pending','preparing','analyzing','editing','reviewing','exporting']){
    const p=await f.call('create',{message:brief});
    projects.push(p);
    update.run(JSON.stringify({...p,state}),p.id);
  }
  await f.restart();
  for(const p of projects){
    const restored=f.get(p);
    assert.equal(restored.state,'paused');
    assert.match(restored.events.at(-1).label,/reiniciou/);
  }
  assert.equal(f.calls.length,0);
});

test('Chat usa o projeto certo, preserva revisões e não reautoriza por texto',async t=>{
  const f=await fixture(t);
  const signal=new AbortController().signal;
  const chat=(message,extra={},o=owner)=>f.jobs.chat(o,{session,signal,message,...extra});
  const created=await chat(brief,{files:[{type:'image',src:'data:image/png;base64,'+f.photo.toString('base64')}]});
  const p=f.get(created.project),ref=p.id;
  assert.equal(p.assets.length,1);
  assert((await chat('/listar-projetos')).text.includes(p.desktopName));
  assert(!(await chat('/listar-projetos',{},other)).text.includes(p.desktopName));
  await assert.rejects(chat('/status',{ref},other),{status:404});
  const {project:rev}=await chat('Troque apenas o gancho',{ref});
  assert.equal(f.get(rev).parent,ref);
  assert.deepEqual(f.get(rev).assets,p.assets);
  const separate=await chat('Crie uma nova edição do zero',{ref});
  assert.equal(f.get(separate.project).assets.length,0);
  assert.equal(f.get(separate.project).parent,undefined);
  f.control.pause=true;
  await f.act('approve',p);await f.wait(p,'editing');
  assert.equal((await chat('/pausar',{ref})).project.state,'paused');
  await chat('/continuar',{ref});
  assert.equal(f.get(p).state,'paused');
  assert.equal((await chat('/cancelar',{ref})).project.state,'cancelled');
  assert.equal(f.calls.length,1);
});

test('Somente resultados deste titular podem ser baixados em caminhos autorizados',async t=>{
  const f=await fixture(t),p=await f.ready();
  await f.act('approve',p);const done=await f.wait(p,'completed');
  const video=done.results[0].files.video;
  const download=async(o,file)=>{
    let header;
    const chunks=[];
    const res=new Writable({write(buf,enc,cb){chunks.push(buf);cb()}});
    res.writeHead=(status,h)=>{assert.equal(status,200);header=h};
    await f.jobs.download(o,{id:p.id,file},res);
    return {header,body:Buffer.concat(chunks)};
  };
  await assert.rejects(download(other,video),{status:404});
  await assert.rejects(download(owner,'../originais/entrada.mp4'),{status:422});
  await assert.rejects(download(owner,p.assets[0].file),{status:422});
  const {header,body}=await download(owner,video);
  assert.equal(header['Cross-Origin-Resource-Policy'],'same-origin');
  assert.equal(header['Content-Type'],'video/mp4');
  assert.equal(header['Content-Length'],body.length);
  assert.equal(sha(body),done.results[0].digests.video);
  const target=path.join(f.folder(done),video);
  await fs.appendFile(target,'alteração da exportação no teste');
  await assert.rejects(download(owner,video),/mudou/);
  await assert.rejects(f.act('accept',done),/mudou/);
  assert.equal(f.get(p).approved,false);
  await fs.unlink(target);
  await fs.symlink(path.join(f.folder(done),p.assets[0].file),target);
  await assert.rejects(download(owner,video));
});

test('Retomada recusa saídas alteradas e diretórios sem confirmação',async t=>{
  const f=await fixture(t);
  f.control.pause=true;
  const p=await f.ready({variants:2});
  await f.act('approve',p);await f.unblock(0);
  await until(()=>f.calls.length===2,'segundo vídeo ativo');
  const paused=await f.act('pause',p);
  await fs.appendFile(path.join(f.folder(p),paused.results[0].files.clean),'produto alterado');
  await f.act('resume',paused);
  assert.match((await f.wait(p,'failed')).error,/exportação anterior mudou/);
  assert.equal(f.calls.length,2);
  const orphan=await f.ready();
  await f.act('approve',orphan);await f.wait(orphan,'editing');
  const stopped=await f.act('pause',orphan);
  await fs.mkdir(path.join(f.folder(stopped),'edicao-'+stopped.inflight.id));
  await f.act('resume',stopped);
  assert.match((await f.wait(stopped,'failed')).error,/sem confirmação/);
  assert.equal(f.calls.length,3);
});

test('Voz exige autorização distinta e não repete geração incerta após reiniciar',async t=>{
  const f=await fixture(t);
  let requests=0;
  f.studio.generate=async ({authorize,script})=>{
    authorize();requests++;assert.deepEqual(script.lines,[['Uma fala']]);throw Error('Sem confirmação do teste');
  };
  const p=await f.ready({message:'Substitua todo o áudio pela voz de Malu do ElevenLabs no CapCut.'});
  assert.equal(p.plan.needsVoice,true);
  const a=(await f.jobs.upload(owner,input(p,'transcript','fala.json',synthetic),()=>{})).project;
  await assert.rejects(f.act('approve',a),/narração/);
  await assert.rejects(f.act('narrate',a,owner,denied),{status:403});
  await assert.rejects(f.act('narrate',a,other),{status:404});
  await assert.rejects(f.act('narrate',p),{status:409});
  assert.equal(requests,0);
  await assert.rejects(f.act('narrate',a));
  assert.equal(f.get(a).narrationUncertain,true);
  await f.restart();
  await assert.rejects(f.act('narrate',a),/sem confirmação/);
  assert.equal(requests,1);assert.equal(f.calls.length,0);
});

test('A voz aprovada fica vinculada à revisão e não pode ser paga duas vezes',async t=>{
  const f=await fixture(t);
  let calls=0;
  const digest=sha('voz temporária');
  f.studio.generate=async ({authorize,progress})=>{
    authorize();calls++;progress(0,false,'Malu');
    return {clips:[{digest}]};
  };
  f.studio.audio=(o,key)=>{assert.equal(o,owner);assert.equal(key,digest);return {src:'dublê do teste'}};
  const p=await f.ready({message:'Troque toda a narração pela voz de Malu do ElevenLabs.'});
  const a=(await f.jobs.upload(owner,input(p,'transcript','fala.json',synthetic),()=>{})).project;
  const voice=await f.act('narrate',a);
  assert.equal(voice.voiceReady,true);assert.notEqual(voice.hash,a.hash);
  await assert.rejects(f.act('narrate',voice),{status:409});
  await assert.rejects(f.act('approve',a),{status:409});
  assert.equal(calls,1);assert.equal(f.calls.length,0);
  await f.act('approve',voice);await f.wait(voice,'completed');
  assert.equal(calls,1);assert.equal(f.calls.length,1);
});

test('Materiais · a ordem faz parte da aprovação e pode mudar antes de montar',async t=>{
  const f=await fixture(t),one=await f.ready();
  const folder=f.folder(one);
  await run({dir:folder},['-f','lavfi','-i','color=c=orange:s=96x72','-frames:v','1','outra.png']);
  const two=(await f.jobs.upload(owner,input(one,'image','outra.png',await fs.readFile(path.join(folder,'outra.png'))),()=>{})).project;
  const id=two.assets[1].id;
  const swapped=await f.call('earlier',{...signature(two),assetId:id});
  assert.equal(swapped.assets[0].id,id);
  assert.equal(f.folder(swapped),folder);
  await assert.rejects(f.act('approve',two),/mudou/);
  await assert.rejects(f.call('earlier',{...signature(swapped),assetId:id}),/limite/);
  const back=await f.call('later',{...signature(swapped),assetId:id});
  assert.equal(back.assets[1].id,id);
  assert.notEqual(back.hash,two.hash);
  await f.act('approve',back);await f.wait(back,'completed');
  await assert.rejects(f.call('earlier',{...signature(back),assetId:id}),/revisão/);
});
test('Direção · Codex só redige, mantém CTA, sem comandos nem mídia e valida a resposta',async t=>{
  const f=await fixture(t),signal=new AbortController().signal;
  const message='Crie dois anúncios no CapCut para o produto "Canecas" em 9:16, CTA “Veja as cores”.';
  let count=0;
  const direct=async prompt=>{
    count++;assert.match(prompt,/Canecas/);
    assert.doesNotMatch(prompt,/file:|data:image|originais\/|\.png/);
    return JSON.stringify({variantes:['Qual é a cor do seu café?','O esmalte muda sob a luz'].map(gancho=>({gancho,cena:'Luz sobre a caneca',chamada:'Confira',executor:'open'}))});
  };
  const chat=(message,fn=direct)=>f.jobs.chat(owner,{message,direct:fn,session,signal,files:[{type:'image',src:'data:image/png;base64,'+f.photo.toString('base64')}]});
  const res=await chat(message),p=f.get(res.project);
  assert.equal(p.plan.direction,'codex');
  assert.equal(p.plan.variants[0].hook,'Qual é a cor do seu café?');
  assert(p.plan.variants.every(x=>x.cta==='Veja as cores'&&!x.executor));
  assert.equal(p.state,'waiting_permission');
  assert.equal((await chat(message,async()=>'{}')).project.plan.direction,'fallback');
  await chat(message+' Somente local.');
  await chat('Edite no CapCut, sem legendas.');
  assert.equal(count,1);
  const saved=await f.jobs.chat(owner,{session,signal,message:'/aprender Quero legendas dinâmicas'});
  assert.match(saved.text,/salva/);
  assert.equal((await chat('Monte um vídeo no CapCut.')).project.plan.preset.captionStyle,'dynamic');
});

test('Compartilhar no Mac usa apenas a versão aprovada e íntegra do titular',async t=>{
  const f=await fixture(t),p=await f.ready();
  const copy=t.mock.method(require('./capcut-controller.cjs'),'copyVideo',async()=>{});
  await f.act('approve',p);
  const done=await f.wait(p,'completed');
  const payload={action:'copyVideo',...signature(done),index:0,file:'/etc/hosts'};
  const request=(overrides={},o=owner,key=session,verify=()=>{})=>f.jobs.handle(o,{...payload,...overrides},key,verify);
  await assert.rejects(request(),{status:409});
  await f.act('accept',done);
  await assert.rejects(request({},other),{status:404});
  await assert.rejects(request({},owner,'web'),{status:403});
  await assert.rejects(request({index:-1}),{status:409});
  await assert.rejects(request({hash:'alterado'}),{status:409});
  await assert.rejects(request({},owner,session,denied),{status:403});
  assert.equal(copy.mock.callCount(),0);
  assert.deepEqual(await request(),{copied:true});
  const file=path.join(f.folder(done),done.results[0].files.video);
  assert.equal(copy.mock.calls[0].arguments[0].file,await fs.realpath(file));
  await fs.writeFile(file,'trocado');
  await assert.rejects(request(),/mudou/);
  assert.equal(copy.mock.callCount(),1);
});
