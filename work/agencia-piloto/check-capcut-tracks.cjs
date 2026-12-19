'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {digest,parse}=require('./capcut-assets.cjs');
const {srt}=require('./capcut-timeline.cjs');
const {run,input}=require('./capcut-media-io.cjs');
const {prepare}=require('./capcut-tracks.cjs');
const project='Orbita-5AA1BE01';
const cue=(text,startUs,endUs)=>({text,startUs,endUs});

async function privatePath(name,mode){
  if(process.platform!=='win32')return assert.equal((await fs.stat(name)).mode&0o777,mode);
  const script="$ErrorActionPreference='Stop'; $p=$env:AVELAR_CHECK_FILE; $acl=if([IO.Directory]::Exists($p)){[IO.Directory]::GetAccessControl($p)}else{[IO.File]::GetAccessControl($p)}; $me=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value; if($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $me){exit 1}; foreach($ace in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){if($ace.AccessControlType -eq 'Allow' -and $ace.IdentityReference.Value -in 'S-1-1-0','S-1-5-11','S-1-5-32-545'){exit 2}}";
  require('node:child_process').execFileSync(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,env:{...process.env,AVELAR_CHECK_FILE:name}});
}
async function fixture(t,{multi=false,sound=false,words=true}={}){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-faixas-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const prefix='edicao-ensaio',out=path.join(dir,prefix),ctx={dir:out};
  await fs.mkdir(out);
  const row={files:{},digests:{}},time=multi?2:1;
  const plan={schema:1,id:'ensaio',fps:{num:30,den:1},width:64,height:64,frames:time*30,durationUs:time*1000000,
    introUs:0,events:[{}],cues:words?[cue('Uma fala.',200000,750000)]:[],hook:'Gancho',cta:'Confira'};
  async function add(role,name,data){
    if(data!=null)await fs.writeFile(path.join(out,name),data);
    row.files[role]=prefix+'/'+name;
    row.digests[role]=await digest(path.join(out,name));
  }
  const reserved={schema:1,reserved:project,variant:{preset:{musicVolume:.13}}};
  async function save(){
    await add('timeline','edit-plan.json',JSON.stringify(plan));
    const {manifest,...files}=row.files;
    await add('manifest','manifest.json',JSON.stringify({...reserved,files,timeline:plan}));
  }
  await run(ctx,['-f','lavfi','-i','testsrc2=s=64x64:r=30:d='+time,'-an','-c:v','libx264','limpo.mp4']);
  await add('clean','limpo.mp4');
  if(words)await add('srt','legendas.srt',srt(plan.cues));
  if(multi){
    plan.events.push({});
    plan.clips=[];
    for(const [i,role] of ['clipe01','clipe02'].entries()){
      const file=role+'.mp4';
      await run(ctx,['-f','lavfi','-i','color=c='+(i?'blue':'red')+':s=64x64:r=30:d=1','-an','-c:v','libx264',file]);
      await add(role,file);
      plan.clips.push({role,file,frames:30,startFrame:i*30,endFrame:(i+1)*30});
    }
  }
  if(sound){
    for(const [role,name,hz] of [['music','musica.wav',220],['original','original.wav',330],['voice','voz.wav',440],['sfx','efeitos.wav',550]]){
      await run(ctx,['-f','lavfi','-i','sine=frequency='+hz+':duration='+time,'-ar','48000','-ac','2','-c:a','pcm_s16le',name]);
      await add(role,name);
    }
  }
  await save();
  return {dir,row,project,out,plan,save,reserved};
}
test('CapCut nativo • ordena clipes e restaura faixas independentes com ganho e voz escolhida',async t=>{
  const f=await fixture(t,{multi:true,sound:true});
  const {tracks,directory}=await prepare(f);
  assert.deepEqual(tracks.map(x=>[x.kind,path.basename(x.file),x.frames]),[
    ['video','C01.mp4',30],['video','C02.mp4',30],['audio','Voz.wav',undefined],['audio','Musica.wav',undefined],
    ['audio','Efeito.wav',undefined],['subtitle','Fala.srt',undefined]]);
  await privatePath(directory,0o700);
  assert.equal((await fs.readdir(directory)).length,tracks.length);
  for(const item of tracks){
    assert(path.isAbsolute(item.file));assert.equal(path.dirname(item.file),directory);
    await privatePath(item.file,0o600);
  }
  for(const [i,role] of ['clipe01','clipe02','voice',null,'sfx','srt'].entries())if(role)
    assert.equal(await digest(tracks[i].file),f.row.digests[role]);
  const pcm=await run({dir:directory},[...input('Musica.wav','wav'),'-f','s16le','pipe:1'],{binary:true});
  const samples=new Int16Array(pcm.buffer,pcm.byteOffset,pcm.byteLength/2);
  const peak=samples.reduce((peak,v)=>Math.max(peak,Math.abs(v)),0);
  assert(peak>0&&peak<450,'A trilha deve ser reduzida sem ser silenciada.');
  const existing=await prepare({...f,ensureMusic:true});
  assert.deepEqual(existing.tracks.map(t=>t.digest),tracks.map(t=>t.digest));
  if(process.platform==='win32'){
    require('./windows-video.cjs').exchange({...existing,width:64,height:64,frames:60});
    const xml=await fs.readFile(path.join(existing.directory,'timeline.mlt'),'utf8');
    assert.equal(xml.match(/<entry /g).length,5);
    assert.equal(xml.match(/<track /g).length,4);
  }
  const voiceDigest=f.row.digests.voice;
  delete f.row.files.voice;delete f.row.digests.voice;
  await f.save();
  const second=await prepare(f);
  assert.notEqual(second.directory,directory);
  assert.equal(await digest(second.tracks[2].file),f.row.digests.original);
  assert.equal(await digest(tracks[2].file),voiceDigest);
  for(const [k,file] of Object.entries(f.row.files))assert.equal(await digest(path.join(f.dir,file)),f.row.digests[k]);
});

test('CapCut nativo • um SRT preserva a fala e só admite títulos sem sobreposição',async t=>{
  const f=await fixture(t);
  const captions=async()=>{
    await f.save();
    const {tracks}=await prepare(f);
    assert.equal(tracks.length,2);
    assert.equal(tracks[0].frames,30);assert.equal(await digest(tracks[0].file),f.row.digests.clean);
    assert.equal(path.basename(tracks[1].file),'Fala.srt');
    return parse(await fs.readFile(tracks[1].file,'utf8'),'captions').map(c=>c.w);
  };
  assert.deepEqual(await captions(),['Uma fala.']);
  f.plan.titleCues=[cue('Gancho',0,200000),cue('Confira',750000,1000000)];
  assert.deepEqual(await captions(),['Gancho','Uma fala.','Confira']);
  f.plan.titleCues[0].endUs=220000;
  assert.deepEqual(await captions(),['Uma fala.','Confira']);
  f.plan.titleCues[1].startUs=680000;
  assert.deepEqual(await captions(),['Uma fala.']);
  f.plan.titleCues=[];
  assert.deepEqual(await captions(),['Uma fala.']);
});

test('CapCut nativo • sem falas, usa os títulos fora da vinheta ou só o vídeo',async t=>{
  const f=await fixture(t,{words:false});
  f.plan.introUs=200000;await f.save();
  const {tracks}=await prepare(f);
  assert.equal(tracks.length,2);
  const list=parse(await fs.readFile(tracks[1].file,'utf8'),'captions');
  assert.deepEqual(list.map(c=>c.w),['Gancho','Confira']);
  assert.equal(list[0].t,.2);assert.equal(list[1].f,1);
  f.plan.titleCues=[];await f.save();
  assert.equal((await prepare(f)).tracks.length,1);
});

test('CapCut nativo • recupera a legenda da voz isolada em uma só faixa sem trocar a narração',async t=>{
  const f=await fixture(t,{sound:true,words:false});
  f.plan.introUs=150000;
  f.plan.titleCues=[cue('Gancho',150000,200000),cue('Confira',800000,1000000)];
  await f.save();
  const approved=structuredClone(f.row);
  const local=require('./capcut-transcribe.cjs');
  const whisper=t.mock.method(local,'transcribe',async ({dir,file,language})=>{
    assert.notEqual(dir,f.out);
    assert.equal(file,'Voz.wav');
    assert.equal(language,'pt-BR');
    assert.equal(await digest(path.join(dir,file)),approved.digests.voice);
    return local.wordsFromWhisper({transcription:[
      {text:' Uma',offsets:{from:100,to:360}},{text:' fala.',offsets:{from:400,to:700}}
    ]},1);
  });
  await prepare(f);
  await prepare({...await fixture(t,{sound:true}),ensureCaptions:true});
  assert.equal(whisper.mock.callCount(),0);
  const {tracks}=await prepare({...f,ensureCaptions:true,narrate:async()=>assert.fail('A voz existente tem prioridade.')});
  assert.equal(whisper.mock.callCount(),1);
  assert.equal(tracks[1].digest,approved.digests.voice);
  const subtitles=tracks.filter(x=>x.kind==='subtitle');
  assert.equal(subtitles.length,1);
  assert.deepEqual(parse(await fs.readFile(subtitles[0].file,'utf8'),'captions'),[
    {w:'Uma fala.',t:.15,f:.7},{w:'Confira',t:.8,f:1}]);
  assert.deepEqual(f.row,approved);
  for(const [k,file] of Object.entries(approved.files))assert.equal(await digest(path.join(f.dir,file)),approved.digests[k]);
  delete f.row.files.voice;delete f.row.digests.voice;
  await f.save();
  await prepare({...f,ensureCaptions:true});
  assert.equal(whisper.mock.callCount(),1,'O som original não deve ser transcrito como narração.');
});

test('CapCut nativo • erro local de transcrição não entrega só títulos nem deixa montagem incompleta',async t=>{
  const f=await fixture(t,{sound:true,words:false});
  t.mock.method(require('./capcut-transcribe.cjs'),'transcribe',async()=>{
    throw Object.assign(new Error('Whisper indisponível'),{status:503});
  });
  await assert.rejects(prepare({...f,ensureCaptions:true}),{status:503});
  assert.deepEqual(await fs.readdir(f.dir),['edicao-ensaio']);
});

test('CapCut nativo • rejeita hash fora de uso, links, troca de projeto e caminhos externos',async t=>{
  const f=await fixture(t);
  await assert.rejects(prepare({...f,project:'../x'}),{status:422});
  await assert.rejects(prepare({...f,project:'Orbita-ABC98765'}),{status:422});
  const key='thumbnail';
  f.row.files[key]='edicao-ensaio/capa.jpg';f.row.digests[key]='0'.repeat(64);
  await fs.writeFile(path.join(f.out,'capa.jpg'),'arquivo alterado');
  await assert.rejects(prepare(f),{status:422});
  f.row.files[key]='../fora.jpg';
  await assert.rejects(prepare(f),{status:422});
  delete f.row.files[key];delete f.row.digests[key];
  const target=path.join(f.out,'limpo.mp4');
  await fs.rename(target,target+'.original');
  await fs.symlink(target+'.original',target);
  await assert.rejects(prepare(f),{status:422});
  assert.deepEqual(await fs.readdir(f.dir),['edicao-ensaio']);
});

test('CapCut nativo • interrupção e inconsistências de frames não deixam pastas incompletas',async t=>{
  const f=await fixture(t,{multi:true});
  const abort=new AbortController();
  await assert.rejects(prepare({...f,signal:abort.signal,verify(){
    if(require('node:fs').readdirSync(f.dir).length>1)abort.abort();
  }}),{name:'AbortError'});
  f.plan.clips[1].frames=29;
  await f.save();
  await assert.rejects(prepare(f),{status:422});
  f.plan.clips[1].frames=30;
  f.plan.clips[0].file='clipe02.mp4';
  await f.save();
  await assert.rejects(prepare(f),{status:422});
  assert.deepEqual(await fs.readdir(f.dir),['edicao-ensaio']);
});

test('CapCut nativo • narra a edição aprovada em uma cópia, com música separada e uma só legenda',async t=>{
  const f=await fixture(t,{sound:true});
  for(const role of ['voice','original','sfx']){
    delete f.row.files[role];delete f.row.digests[role];
  }
  await f.save();
  const approved=structuredClone(f.row);
  const before=await prepare(f);
  const mp3=await run({dir:f.dir},['-f','lavfi','-i','sine=frequency=880:duration=0.54','-f','mp3','pipe:1'],{binary:true});
  const calls=[];
  const {tracks,directory}=await prepare({...f,narrate:async lines=>{
    calls.push(lines);
    return {src:'data:audio/mpeg;base64,'+mp3.toString('base64'),times:[0],
      words:[{text:'Uma',start:.04,end:.21},{text:'fala.',start:.23,end:.5}]};
  }});
  assert.deepEqual(calls,[['Uma fala.']]);
  assert.notEqual(directory,before.directory);
  assert.deepEqual(tracks.map(a=>[a.kind,path.basename(a.file)]),[
    ['video','C01.mp4'],['audio','Voz.wav'],['audio','Musica.wav'],['subtitle','Fala.srt']]);
  assert.deepEqual(parse(await fs.readFile(tracks[3].file,'utf8'),'captions').map(c=>c.w),['Uma fala.']);
  assert.equal(tracks[0].digest,approved.digests.clean);
  // A voz de teste usa 880 Hz. A trilha do projeto usa 220 Hz.
  for(const [name,hz] of [['Voz.wav',880],['Musica.wav',220]]){
    const pcm=await run({dir:directory},[...input(name,'wav'),'-ac','1','-ar','48000','-f','s16le','pipe:1'],{binary:true});
    assert.equal(pcm.length,48000*2);
    const samples=new Int16Array(pcm.buffer,pcm.byteOffset,pcm.byteLength/2);
    let cycles=0;
    for(let i=12000;i<21600;i++)if(samples[i-1]<=0&&samples[i]>0)cycles++;
    assert(Math.abs(cycles-hz*.2)<=2,name+' precisa conter o sinal da faixa correspondente.');
  }
  assert.deepEqual(f.row,approved);
  for(const [k,file] of Object.entries(approved.files))assert.equal(await digest(path.join(f.dir,file)),approved.digests[k]);
  for(const track of before.tracks)assert.equal(await digest(track.file),track.digest);
});

test('CapCut nativo • valida a legenda e a integridade antes de pedir a voz',async t=>{
  let calls=0;
  const narrate=async()=>{calls++;throw new Error('A voz não deveria ser acionada.')};
  const empty=await fixture(t,{words:false});
  const changed=await fixture(t);
  changed.row.digests.srt='0'.repeat(64);
  for(const f of [empty,changed]){
    await assert.rejects(prepare({...f,narrate}),{status:422});
    assert.equal(calls,0);
    assert.deepEqual(await fs.readdir(f.dir),['edicao-ensaio']);
  }
});

test('CapCut nativo • completa a trilha ausente no criativo curto e reduz a música durante a fala',async t=>{
  const f=await fixture(t,{sound:true});
  for(const role of ['music','original','sfx']){
    delete f.row.files[role];delete f.row.digests[role];
  }
  await f.save();
  const approved=structuredClone(f.row);
  const before=await prepare(f);
  assert(!before.tracks.some(a=>path.basename(a.file)==='Musica.wav'));
  const withVoice=await prepare({...f,ensureMusic:true});
  assert.deepEqual(withVoice.tracks.map(a=>path.basename(a.file)),['C01.mp4','Voz.wav','Musica.wav','Fala.srt']);
  assert.equal(withVoice.tracks[1].digest,f.row.digests.voice);
  assert.deepEqual(f.row,approved);
  for(const [k,file] of Object.entries(approved.files))assert.equal(await digest(path.join(f.dir,file)),approved.digests[k]);
  for(const track of before.tracks)assert.equal(await digest(track.file),track.digest);
  async function energy({directory,tracks}){
    assert.equal((await fs.readdir(directory)).length,tracks.length);
    const pcm=await run({dir:directory},[...input('Musica.wav','wav'),'-f','s16le','pipe:1'],{binary:true});
    assert.equal(pcm.length,48000*2*2);
    const samples=new Int16Array(pcm.buffer,pcm.byteOffset,pcm.byteLength/2);
    assert(Math.abs(samples.at(-1))<10,'O fim da trilha curta precisa de fade.');
    return samples.reduce((n,v)=>n+v*v,0);
  }
  const quiet=await energy(withVoice);
  delete f.row.files.voice;delete f.row.digests.voice;
  await f.save();
  const solo=await energy(await prepare({...f,ensureMusic:true}));
  assert(quiet>0&&quiet<solo*.75);
  f.reserved.variant.preset.musicVolume=0;
  await f.save();
  const formerlyMuted=await energy(await prepare({...f,ensureMusic:true}));
  assert.equal(formerlyMuted,solo);
});
