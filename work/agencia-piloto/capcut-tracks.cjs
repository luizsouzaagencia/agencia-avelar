'use strict';

// O Desktop pode manter referências aos arquivos. Cada tentativa tem sua
// própria pasta persistente. Não mova os originais nem reutilize a anterior.
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const assets=require('./capcut-assets.cjs');
const {input,run,probe,maxBytes}=require('./capcut-media-io.cjs');
const {bad,cues,speech,srt,text,US}=require('./capcut-timeline.cjs');

const names={video:'edicao.mp4',clean:'limpo.mp4',thumbnail:'capa.jpg',original:'original.wav',
  voice:'voz.wav',music:'musica.wav',sfx:'efeitos.wav',srt:'legendas.srt',ass:'texto.ass',
  timeline:'edit-plan.json',quality:'quality-report.json',manifest:'manifest.json'};
const invalid='A edição mudou ou está incompleta. Confira os arquivos e abra uma nova revisão.';
function check(ok,message=invalid){if(!ok)throw bad(message)}
const isClip=role=>/^clipe(?:0[1-9]|1[0-9]|20)$/.test(role);
const flags=fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW;
async function checkedText(dir,row,role){
  const file=assets.local(dir,row.files[role]);
  check((await fs.stat(file)).size<=16*1024*1024);
  const bytes=await fs.readFile(file,{flag:flags});
  check(assets.sha(bytes)===row.digests[role]);
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
async function inspect(dir,row,project,guard){
  check(row?.files&&row.digests&&typeof row.files.timeline==='string'&&row.files.clean);
  const folder=path.dirname(row.files.timeline);
  check(/^edicao-[-A-Za-z0-9_]{1,200}$/.test(folder));
  const roles=Object.keys(row.files);
  check(roles.length===Object.keys(row.digests).length&&roles.length<=32);
  for(const role of roles){
    guard();
    const name=isClip(role)?role+'.mp4':Object.hasOwn(names,role)?names[role]:null;
    check(name&&row.files[role]===folder+'/'+name&&/^[0-9a-f]{64}$/.test(row.digests[role]));
    const file=assets.local(dir,row.files[role]),size=(await fs.stat(file)).size;
    check(size>0&&size<=maxBytes&&await assets.digest(file)===row.digests[role]);
  }
  guard();
  const plan=JSON.parse(await checkedText(dir,row,'timeline'));
  check(plan?.schema===1&&'edicao-'+plan.id===folder&&plan.fps?.num===30&&plan.fps.den===1&&
    Number.isInteger(plan.frames)&&plan.frames>0&&plan.frames<=9000&&plan.durationUs===Math.round(plan.frames*US/30)&&
    Number.isInteger(plan.introUs)&&plan.introUs>=0&&plan.introUs<plan.durationUs&&
    Array.isArray(plan.cues)&&!!plan.cues.length===!!row.files.srt);
  check(plan.captionLineLimit===undefined||plan.captionLineLimit===48);
  if(row.files.srt)check(srt(plan.cues,plan.captionLineLimit)===await checkedText(dir,row,'srt'));
  let gain=.24;
  if(row.files.manifest){
    const m=JSON.parse(await checkedText(dir,row,'manifest'));
    check(m?.schema===1&&m.reserved===project&&m.timeline?.id===plan.id&&
      Object.keys(m.files||{}).length===roles.length-1&&roles.every(k=>k==='manifest'||m.files[k]===row.files[k]));
    gain=m.variant?.preset?.musicVolume??gain;
  }
  check(Number.isFinite(gain)&&gain>=0&&gain<=1);
  const clips=plan.clips??[];
  check(Array.isArray(clips)&&clips.length===roles.filter(isClip).length);
  if(!clips.length){
    check(plan.events?.length===1,'Faltam clipes separados para montar os cortes no CapCut. Confira a revisão.');
    return {plan,gain,clips:[{role:'clean',frames:plan.frames}]};
  }
  let end=0;
  check(plan.events?.length===clips.length);
  for(const [i,c] of clips.entries()){
    const role='clipe'+String(i+1).padStart(2,'0');
    check(c?.role===role&&row.files[role]&&c.file===role+'.mp4'&&Number.isInteger(c.frames)&&
      c.frames>0&&c.startFrame===end&&c.endFrame===end+c.frames);
    end=c.endFrame;
  }
  check(end===plan.frames);
  return {plan,gain,clips};
}

function legacyTitles(plan){
  // Repete a grade em centésimos do ASS de capcut-media-text.cjs.
  const begin=Math.ceil(plan.introUs/10000),end=Math.floor(plan.durationUs/10000);
  const span=Math.min(270,Math.floor((end-begin)*(plan.hook&&plan.cta ? .42 : .76)));
  const cues=[];
  if(plan.hook||plan.cta)check(span>0,'O tempo após a vinheta é curto demais para os títulos.');
  if(plan.hook)cues.push({startUs:begin*10000,endUs:(begin+span)*10000,text:text(plan.hook)});
  if(plan.cta)cues.push({startUs:(end-span)*10000,endUs:end*10000,text:text(plan.cta)});
  return cues;
}

// Uma só faixa de texto. A fala sempre tem prioridade sobre os títulos.
// Em versões anteriores sem janelas calculadas, só incluímos títulos
// legados se não houver legendas de fala.
function subtitles(plan){
  const combined=[];
  const fits=cue=>cue&&Number.isSafeInteger(cue.startUs)&&Number.isSafeInteger(cue.endUs)&&
    cue.startUs>=plan.introUs&&cue.endUs<=plan.durationUs+1000&&cue.endUs>cue.startUs&&
    typeof cue.text==='string'&&cue.text&&cue.text===text(cue.text);
  for(const cue of plan.cues){
    check(fits(cue)&&(!combined.length||cue.startUs>=combined.at(-1).endUs),'Revise os intervalos das falas.');
    combined.push(cue);
  }
  const titles=plan.titleCues??(combined.length?[]:legacyTitles(plan));
  check(Array.isArray(titles)&&titles.length<=2);
  for(const cue of titles){
    check(fits(cue));
    if(!combined.some(c=>c.startUs<cue.endUs&&cue.startUs<c.endUs))combined.push(cue);
  }
  return srt(combined.sort((a,b)=>a.startUs-b.startUs),plan.captionLineLimit);
}

// A partitura original usa 10 a 60 segundos. Ajuste a duração da trilha
// na cópia de trabalho antes de aplicar o mesmo tratamento da renderização.
async function scoreBed(ctx,plan,guard){
  const seconds=plan.frames/30,samples=plan.frames*1600;
  guard();
  await require('./capcut-campaign-sound.cjs').score({...ctx,seconds:Math.max(10,Math.min(60,seconds)),style:plan.preset});
  guard();
  const fadeIn=Math.min(.12,seconds/4),fadeOut=Math.min(.36,seconds/3);
  const filters=['atrim=end_sample='+samples,'loudnorm=I=-17:TP=-3:LRA=10','aresample=48000',
    'apad=whole_len='+samples,'atrim=end_sample='+samples,'afade=t=in:d='+fadeIn,
    'afade=t=out:st='+(seconds-fadeOut)+':d='+fadeOut];
  await run(ctx,['-stream_loop','-1',...input('Musica.wav','wav'),'-af',filters.join(','),
    '-ar','48000','-ac','2','-c:a','pcm_s16le','Trilha.wav'],{timeout:45000});
  await fs.unlink(path.join(ctx.dir,'Musica.wav'));
  guard();
}

// O WAV da trilha foi normalizado na renderização. Aplicar o mesmo ganho e
// a mesma redução durante a fala deixa a música editável, sem misturar a voz.
async function music(ctx,gain,spoken){
  const args=input('Trilha.wav','wav');
  const bed='[0:a]aformat=sample_fmts=dbl:channel_layouts=stereo,volume='+gain+':precision=double';
  if(spoken)args.push(...input('Voz.wav','wav'));
  const graph=bed+(spoken?'[bed];[1:a]aformat=sample_fmts=dbl:channel_layouts=stereo'+(process.platform==='win32'?',apad=pad_dur=2':'')+'[key];'+
    '[bed][key]sidechaincompress=threshold=0.02:ratio=6:attack=15:release=260':'')+'[out]';
  await run(ctx,[...args,'-filter_complex',graph,'-map','[out]','-ar','48000','-ac','2',
    '-c:a','pcm_s16le','Musica.wav'],{timeout:45000});
  await fs.chmod(assets.local(ctx.dir,'Musica.wav'),0o600);
  await fs.unlink(path.join(ctx.dir,'Trilha.wav'));
}

// As legendas de uma edição silenciosa marcam o tempo de leitura. Reutilize
// o texto, mas reserve espaço para cada frase realmente gravada. Desloque o
// início o mínimo possível, deixando uma pausa e espaço para a última fala.
async function voiceFromCaptions(ctx,plan,narrate,guard){
  const lines=plan.cues.map(c=>c.text);
  check(lines.length>0&&lines.length<=120&&lines.join(' ').length<=6000,
    'Para narrar a montagem, aprove uma edição com legendas de fala de até 120 trechos.');
  guard();
  const track=await narrate(lines);
  guard();
  const {words,times}=track;
  check(Array.isArray(words)&&times?.length===lines.length&&times[0]===0,'A voz veio sem as marcas de tempo das frases.');
  let pos=0;
  const spans=lines.map((line,i)=>{
    const count=line.split(/\s+/).length,part=words.slice(pos,pos+count);
    pos+=count;
    check(part.map(w=>w.text).join(' ')===line,'A gravação não corresponde às legendas aprovadas.');
    const span=part.at(-1).end-part[0].start;
    check(Number.isFinite(span)&&span>0);
    return span;
  });
  check(pos===words.length);
  const duration=plan.durationUs/US,begin=plan.introUs/US,gap=.08,tail=.1;
  const room=duration-begin-tail-gap*(lines.length-1);
  const total=spans.reduce((n,v)=>n+v,0);
  // dub preserva o tom e a cauda de cada palavra. Reserve a margem do
  // filtro de tempo só se as falas excederem a duração disponível.
  const factor=total<=room?1:total/(room-.03*lines.length);
  check(factor>=1&&factor<=1.12,'A voz não cabe sem cortar palavras. Aumente a duração do vídeo ou encurte a fala.');
  const lengths=spans.map(v=>factor===1?v:v/factor+.03);
  let latest=duration-tail;
  const limits=[];
  for(let i=lines.length-1;i>=0;i--){
    limits[i]=latest-lengths[i];
    latest=limits[i]-gap;
  }
  let cursor=begin;
  const anchors=plan.cues.map((cue,i)=>{
    const start=Math.max(cursor,Math.min(cue.startUs/US,limits[i]));
    const end=start+lengths[i];
    cursor=end+gap;
    return {start,end};
  });
  const scratch=await fs.mkdtemp(path.join(ctx.dir,'.voz-'));
  try{
    const dub=await require('./motion-sound.cjs').dub(track,anchors,duration,scratch,ctx.signal);
    guard();
    await run({dir:scratch,signal:ctx.signal},[...dub.input,'-af',dub.filter,
      '-ar','48000','-ac','2','-c:a','pcm_s16le','Voz.wav'],{timeout:45000});
    await fs.chmod(path.join(scratch,'Voz.wav'),0o600);
    await fs.rename(path.join(scratch,'Voz.wav'),path.join(ctx.dir,'Voz.wav'));
  }finally{await fs.rm(scratch,{recursive:true,force:true})}
  guard();
  plan.cues=plan.cues.map((cue,i)=>({...cue,startUs:Math.round(anchors[i].start*US),
    endUs:Math.round(Math.min(anchors[i+1]?.start??duration,Math.max(cue.endUs/US,anchors[i].end))*US)}));
}

// A voz da edição já está na linha de tempo final, inclusive a vinheta.
// Use só a cópia conferida da narração, sem refazer os cortes ou a voz.
async function captionsFromVoice(ctx,plan,language,guard){
  guard();
  const words=await require('./capcut-transcribe.cjs').transcribe({...ctx,file:'Voz.wav',language});
  guard();
  const timed=speech(words,plan.durationUs).filter(w=>w.endUs>plan.introUs);
  check(timed.length,'Não encontrei falas depois da vinheta para legendar.');
  timed[0].startUs=Math.max(timed[0].startUs,plan.introUs);
  const captions=cues(timed,'dynamic');
  const frame=us=>Math.round(30*(Math.round(us/1000)/1000));
  check(captions.every(c=>frame(c.endUs)>frame(c.startUs)),
    'Uma fala ficou curta demais para a legenda. Confira a transcrição.');
  return captions;
}

async function prepare({dir,row,project,signal,verify=()=>{},outputDir,narrate,ensureMusic=false,ensureCaptions=false,language='pt-BR'}){
  const guard=()=>{signal?.throwIfAborted();verify();signal?.throwIfAborted()};
  guard();
  check(typeof project==='string'&&/^Orbita-[A-F0-9]{8}$/.test(project)&&
    typeof dir==='string'&&path.isAbsolute(dir),'Confira o projeto reservado no Mac.');
  let directory;
  try{
    check((await fs.lstat(dir)).isDirectory());
    const root=await fs.realpath(dir);
    check(root!=='/'&&root!==os.homedir());
    const {plan,clips,gain}=await inspect(root,row,project,guard);
    guard();
    // A origem sempre é o projeto aprovado. Só o serviço escolhe o destino
    // reservado ao utilitário de montagem. Não compartilhar o banco local.
    const target=outputDir||root;
    check(target!=='/'&&target!==os.homedir()&&path.isAbsolute(target)&&
      (await fs.lstat(target)).isDirectory()&&await fs.realpath(target)===target);
    guard();
    directory=await fs.mkdtemp(path.join(target,project+'-'));
    const tracks=[],ctx={dir:directory,signal};
    async function copy(role,name){
      guard();
      const source=assets.local(root,row.files[role]),dest=path.join(directory,name);
      await fs.copyFile(source,dest,fs.constants.COPYFILE_EXCL|fs.constants.COPYFILE_FICLONE);
      await fs.chmod(dest,0o600);
      check(await assets.digest(assets.local(directory,name))===row.digests[role]);
      guard();
      return dest;
    }
    for(const [i,clip] of clips.entries()){
      const name='C'+String(i+1).padStart(2,'0')+'.mp4';
      const file=await copy(clip.role,name),{video:v,audio}=await probe(ctx,name);
      check(!audio&&v?.codec_name==='h264'&&Number(v.nb_frames)===clip.frames&&v.avg_frame_rate==='30/1'&&
        v.width===plan.width&&v.height===plan.height&&Math.abs(Number(v.start_time))<.002&&
        Math.abs(Number(v.duration)-clip.frames/30)<.002,'Os quadros do clipe não correspondem à edição aprovada.');
      tracks.push({kind:'video',file,frames:clip.frames});
    }
    const generated=narrate&&!row.files.voice;
    if(generated){
      subtitles(plan);
      await voiceFromCaptions(ctx,plan,narrate,guard);
    }
    const spoken=generated||row.files.voice?'voice':row.files.original?'original':null;
    const compose=ensureMusic===true&&!row.files.music;
    for(const [role,name] of [[spoken,'Voz.wav'],['music','Musica.wav'],['sfx','Efeito.wav']]){
      const ready=role==='voice'&&generated;
      if(!role||!ready&&!row.files[role]&&!(role==='music'&&compose))continue;
      if(role==='music'){
        if(compose)await scoreBed(ctx,plan,guard);
        else await copy(role,'Trilha.wav');
        // O preset “Sem música” grava volume zero. Ao incluir uma trilha
        // nova, use o ganho discreto do Órbita nesse caso.
        await music(ctx,compose&&gain===0?.13:gain,spoken);
      }else if(!ready)await copy(role,name);
      const {video,audio,duration}=await probe(ctx,name,'wav');
      check(!video&&audio?.codec_name==='pcm_s16le'&&Number(audio.sample_rate)===48000&&
        Math.abs(duration-plan.durationUs/US)<.002,'Uma faixa de áudio não coincide com a duração da edição.');
      tracks.push({kind:'audio',file:assets.local(directory,name)});
    }
    if(ensureCaptions===true&&!plan.cues.length&&row.files.voice)
      plan.cues=await captionsFromVoice(ctx,plan,language,guard);
    const captions=subtitles(plan);
    if(captions){
      guard();
      const file=path.join(directory,'Fala.srt');
      await fs.writeFile(file,captions,{flag:'wx',mode:0o600});
      tracks.push({kind:'subtitle',file});
    }
    guard();
    for(const track of tracks){guard();track.digest=await assets.digest(track.file)}
    guard();
    return {directory,tracks,frames:plan.frames,width:plan.width,height:plan.height,wide:plan.captionLineLimit===48};
  }catch(e){
    // Esta pasta ainda não foi entregue ao controlador nem vinculada ao Desktop.
    if(directory)await fs.rm(directory,{force:true,recursive:true}).catch(()=>{});
    if(e.status||signal?.aborted)throw e;
    throw bad(invalid);
  }
}
module.exports={prepare};
