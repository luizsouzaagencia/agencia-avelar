'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {register,build}=require('./capcut-draft.cjs');
const {timelineRequest}=require('./capcut-route.cjs');
const {createMac}=require('./mac-local.cjs');
const name='Orbita-9FED32AB';
function files(t){
  const base=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'orbita-test-')));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const root=path.join(base,'library'),directory=path.join(base,'media');
  fs.mkdirSync(root);fs.mkdirSync(directory);
  const index=path.join(root,'root_meta_info.json');
  const old=JSON.stringify({all_draft_store:[{draft_name:'anterior'}],draft_ids:1,root_path:root});
  fs.writeFileSync(index,old);
  const tracks=[];
  function add(file,kind,frames,text='media'){
    file=path.join(directory,file);fs.writeFileSync(file,text);
    tracks.push({file,kind,frames,digest:require('./capcut-assets.cjs').sha(text)});
  }
  add('C01.mp4','video',26);add('C02.mp4','video',4);
  add('Voz.wav','audio');add('Musica.wav','audio');
  add('Fala.srt','subtitle',null,'1\n00:00:00,000 --> 00:00:00,866\nPrimeira cena.\n\n2\n00:00:00,866 --> 00:00:01,000\nFim.');
  return {prepared:{directory,tracks,frames:30,width:1080,height:1920},root,index,old};
}
test('Automático distingue montar um criativo no padrão de apenas abrir um projeto',()=>{
  for(const message of [
    'Monte o criativo do Pequenos Semeadores inteiro no CapCut, com tudo editável.',
    'Monte o criativo do Pequenos Semeadores com tudo editável no CapCut.',
    'Monte o criativo completo do Pequenos Semeadores no CapCut.'
  ])assert.deepEqual(timelineRequest(message),{title:'pequenos semeadores',defaultCreative:true});
  assert.deepEqual(timelineRequest('Abra esse criativo na timeline do CapCut com tudo editável.'),{title:''});
  assert.deepEqual(timelineRequest('Monte o vídeo do Pequenos Semeadores no CapCut.'),{title:'pequenos semeadores'});
  for(const s of ['Abra esse vídeo no CapCut','Não monte esse vídeo no CapCut','Como montar esse vídeo no CapCut?',
    'Monte o criativo estático no CapCut.', 'Monte o criativo, só o texto no CapCut.',
    'Monte o criativo no CapCut e publique','Exemplo "monte o vídeo no CapCut"','Crie um vídeo no CapCut'])assert.equal(timelineRequest(s),undefined);
});
test('Automático · pedido explícito de voz continua separado do padrão de criativos',()=>{
  for(const message of [
    'Monte o criativo completo do Pequenos Semeadores no CapCut com narração do ElevenLabs e música em faixas separadas, tudo editável.',
    'Monte o criativo do Pequenos Semeadores com a voz também, tudo editável no CapCut.',
    'Monte o vídeo do Pequenos Semeadores com locução no CapCut com tudo editável.'
  ]){
    assert.deepEqual(timelineRequest(message),{title:'pequenos semeadores',narrate:true});
    assert.deepEqual(require('./mestre.cjs').plan({agent:'Automático',message}).tasks.map(t=>t.agent),['Voz','CapCut']);
  }
  for(const message of [
    'Monte o criativo do Pequenos Semeadores no CapCut com tudo editável.',
    'Monte o vídeo sem voz no CapCut.', 'Monte o vídeo no CapCut com voz sem gastar créditos.',
    'Monte o vídeo no CapCut com voz?', 'Abra a edição no CapCut com voz.',
    'Não monte o vídeo no CapCut com narração.', 'Exemplo: “Monte o criativo no CapCut com voz.”'
  ])assert(!timelineRequest(message)?.narrate,message);
});
test('26 quadros, textos e duas faixas independentes. Sem lacuna, sobrescrita ou dependência do zoom',t=>{
  const {prepared,root,index,old}=files(t);
  const result=register(prepared,name,root,'cover',()=>{});
  assert.deepEqual(result,{name,clips:2,captions:2,audio:2,frames:30});
  const entries=JSON.parse(fs.readFileSync(index)).all_draft_store;
  assert.deepEqual(entries.slice(1),JSON.parse(old).all_draft_store);
  const d=JSON.parse(fs.readFileSync(entries[0].draft_json_file));
  assert.deepEqual(d.tracks.map(t=>t.type),['video','text','audio','audio']);
  assert.deepEqual(d.tracks[0].segments.map(s=>s.target_timerange),[{start:0,duration:866666},{start:866666,duration:133334}]);
  assert.deepEqual(d.tracks[0].segments.map(s=>s.target_timerange),d.tracks[1].segments.map(s=>s.target_timerange));
  assert.equal(JSON.parse(d.materials.texts[1].content).text,'Fim.');
  for(const a of [...d.materials.videos,...d.materials.audios]){
    assert.equal(path.dirname(a.path),path.join(root,name,'Resources','Media'));
    assert.equal(fs.readFileSync(a.path,'utf8'),'media');
  }
  const ids=Object.values(d.materials).flat().map(m=>m.id);
  assert.equal(new Set(ids).size,ids.length);
  for(const seg of d.tracks.flatMap(t=>t.segments))for(const id of [seg.material_id,...seg.extra_material_refs])assert(ids.includes(id));
  assert.equal(fs.readFileSync(path.join(prepared.directory,'indice-anterior.json'),'utf8'),old);
  assert.throws(()=>register(prepared,name,root,'cover',()=>{}));
  assert.equal(fs.readFileSync(entries[0].draft_cover,'utf8'),'cover');
});
test('mudança da biblioteca e revogação de acesso impedem registro parcial',t=>{
  for(const race of [true,false]){
    const {prepared,root,index,old}=files(t);
    let n=0;
    assert.throws(()=>register(prepared,name,root,'cover',()=>{
      if(++n===3+prepared.tracks.length){if(race)fs.appendFileSync(index,' ');else throw new Error('encerrado')}
    }));
    assert.equal(fs.readFileSync(index,'utf8'),old+(race?' ':''));
    assert.deepEqual(fs.readdirSync(root),['root_meta_info.json']);
  }
});
test('aborta quando falta um corte, o nome sai da pasta ou a legenda não cabe na duração',t=>{
  const {prepared,root}=files(t);
  assert.throws(()=>build(prepared,'../video',root));
  assert.throws(()=>build({...prepared,frames:31},name,root));
  fs.writeFileSync(prepared.tracks.at(-1).file,'1\n00:00:00,000 --> 00:00:02,000\nTexto');
  assert.throws(()=>build(prepared,name,root));
});
test('ação da timeline só roda uma vez para a sessão que confirmou a prévia',async()=>{
  const mac=createMac({log(){},persist(){},apps(){throw new Error('não usar comandos genéricos')}});
  const job={run:{id:'a',tasks:[],events:[]},owner:'o',macSession:'s',controller:new AbortController(),verifyMac:()=>true};
  let n=0;
  mac.reviewTimeline(job,'Montagem',async()=>{n++;return 'ok'});
  const b={id:'a',ticket:job.run.mac.ticket};
  assert.equal(n,0);
  assert.throws(()=>mac.claim('o','s',{...b,name:'outra pasta'}));
  assert.throws(()=>mac.claim('o','outra',b));
  await mac.execute(job,mac.claim('o','s',b));
  assert.equal(job.run.state,'done');assert.equal(n,1);
  assert.throws(()=>mac.claim('o','s',b));
});
test('editor ativo recebe a pasta pronta sem alterar o índice em uso',t=>{
 const {root,prepared,index,old}=files(t);
 register(prepared,name,root,'cover',()=>{},()=>true);
 assert.equal(fs.readFileSync(index,'utf8'),old);
 const draft=JSON.parse(fs.readFileSync(path.join(root,name,'draft_info.json')));
 for(const v of [...draft.materials.videos,...draft.materials.audios])assert(fs.existsSync(v.path));
});

// O controlador real roda isolado. Nenhum comando sai do teste e todos os
// arquivos de autorização, resultado e bloqueio ficam no diretório temporário.
function desktop(t){
  const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'orbita-desktop-')));
  const data=path.join(home,'Library','Application Support','Orbita');
  const dir=path.join(data,'CAPCUT','Controlador');
  t.after(()=>{
    try{assert.deepEqual(fs.readdirSync(dir),['versao.json'])}
    finally{fs.rmSync(home,{recursive:true,force:true})}
  });
  const bin=path.join(home,'Applications','Órbita CapCut.app','Contents','MacOS','OrbitaCapCut');
  const draft=path.join(home,'Movies/CapCut/User Data/Projects/com.lveditor.draft',name);
  for(const folder of [dir,path.dirname(bin),draft])fs.mkdirSync(folder,{recursive:true});
  const {sha}=require('./capcut-assets.cjs');
  fs.writeFileSync(bin,'teste');
  fs.writeFileSync(path.join(dir,'versao.json'),JSON.stringify({
    hash:sha(fs.readFileSync(path.join(__dirname,'capcut-desktop.swift'))),binaryHash:sha('teste')
  }));
  const state={calls:[],result:{opened:name},lock:true,allowed:true};
  function execFile(command,args,opts,done){
    if(command==='/usr/bin/codesign'&&args[0]==='--verify')return done(null);
    assert.equal(command,'/usr/bin/open');
    if(args[0]==='-g'){
      assert.deepEqual(Array.from(args),['-g','-a','/Applications/CapCut.app']);
      state.calls.push('open');
    }else{
      const i=args.indexOf('--args');
      assert.ok(i>0);
      assert.equal(args[i+1],'showDraft');
      assert.equal(args[i+2],name);
      assert.ok(fs.existsSync(args.at(-1)));
      state.calls.push('showDraft');
      if(state.lock)fs.writeFileSync(path.join(draft,'.locked'),'');
      fs.writeFileSync(args[args.indexOf('--stdout')+1],JSON.stringify(state.result));
    }
    if(state.revokeAt===state.calls.at(-1))state.allowed=false;
    done(null);
  }
  const mod={exports:{}};
  require('node:vm').runInNewContext(fs.readFileSync(require.resolve('./capcut-controller.cjs'),'utf8'),{
    module:mod,__dirname,process:{platform:'darwin',env:{}},AbortSignal,AbortController,setInterval,clearInterval,
    require(id){
      if(id==='node:child_process')return {execFile};
      if(id==='node:os')return {homedir:()=>home};
      return require(id);
    }
  });
  state.show=(project=name,signal=new AbortController().signal)=>mod.exports.showDraft(data,project,signal,()=>{
    if(!state.allowed)throw Error('acesso revogado');
  });
  return state;
}
test('showDraft recusa nomes inválidos, revogação e cancelamento antes de ativar o CapCut',async t=>{
  const app=desktop(t);
  for(const invalid of ['../'+name,name+'/outro','Orbita-1234',name.toLowerCase()])await assert.rejects(app.show(invalid));
  app.allowed=false;
  await assert.rejects(app.show(),/acesso revogado/);
  app.allowed=true;
  await assert.rejects(app.show(name,AbortSignal.abort()));
  assert.deepEqual(app.calls,[]);
  assert.equal(await app.show(),true);
});
test('showDraft revalida o acesso após ativar o CapCut e após a resposta do controlador',async t=>{
  for(const stage of ['open','showDraft']){
    const app=desktop(t);
    app.revokeAt=stage;
    await assert.rejects(app.show(),/acesso revogado/);
    assert.deepEqual(app.calls,stage==='open'?['open']:['open','showDraft']);
  }
});
test('showDraft só permite uma abertura por vez e libera a reserva após falha de foco',async t=>{
  const app=desktop(t);
  app.lock=false;
  app.result={error:'O CapCut perdeu o foco.'};
  const first=assert.rejects(app.show(),/perdeu o foco/);
  await assert.rejects(app.show(),/em andamento/);
  await first;
  assert.deepEqual(app.calls,['open','showDraft']);
  app.lock=true;
  app.result={opened:name};
  assert.equal(await app.show(),true);
  assert.deepEqual(app.calls,['open','showDraft','open','showDraft']);
});
test('showDraft exige o nome exato e o arquivo .locked do projeto para confirmar a abertura',async t=>{
  for(const [opened,lock] of [[name,false],['Orbita-11111111',true],[name,true]]){
    const app=desktop(t);
    app.result={opened};
    app.lock=lock;
    assert.equal(await app.show(),opened===name&&lock);
    assert.deepEqual(app.calls,['open','showDraft']);
  }
});

test('o Automático dirige a seleção ao CapCut sem ativação ou mouse global',()=>{
  const native=fs.readFileSync(path.join(__dirname,'capcut-desktop.swift'),'utf8')
    .split('func showDraft(')[1].split('func performCommand')[0];
  assert.doesNotMatch(native,/\.activate\(|\.post\(tap:|kAXFrontmostAttribute|CGWarpMouseCursorPosition/);
  assert.match(native,/desktopIndependentWindow:win/);
  assert.match(native,/down\.postToPid\(pid\)/);
  assert.match(native,/up\.postToPid\(pid\)/);
});
