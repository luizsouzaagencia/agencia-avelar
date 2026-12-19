'use strict';
// Only accepts the verified, account-scoped bytes returned by creative-download.
// No URL, filename, filter, command or filesystem path comes from the ad.
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {input,probe,run}=require('./capcut-media-io.cjs');
const whisper=require('./capcut-transcribe.cjs');
const dictation=require('./ditado.cjs');
const fail=message=>Object.assign(new Error(message),{status:422});
const round=n=>Math.round(n*1000)/1000;
const name='anuncio.mp4';
const video=[...input(name),'-map','0:V:0','-an','-sn','-dn','-map_metadata','-1','-vsync','0'];

async function indexFrames(ctx,duration){
  // Score every decoded frame (including variable frame rate) and keep the
  // actual presentation timestamps, never positions inferred from average FPS.
  const filter='setpts=PTS-STARTPTS,scale=128:128,metadata=mode=delete,select=gte(scene\\,0),metadata=mode=print:key=lavfi.scene_score:file=-';
  const log=await run(ctx,[...video,'-vf',filter,'-f','null','-'],{binary:true,max:4*1024*1024,timeout:45000});
  const frames=[];
  for(const m of log.toString('utf8').matchAll(/^frame:(\d+)\s+pts:-?\d+\s+pts_time:([\d.e+-]+)\r?\nlavfi\.scene_score=([\d.e+-]+)/gm)){
    const f={n:Number(m[1]),t:Number(m[2]),score:Number(m[3])};
    if(f.n!==frames.length||!Number.isFinite(f.t)||f.t<(frames.at(-1)?.t||0)||!Number.isFinite(f.score))
      throw fail('Não consegui confirmar os tempos do vídeo original.');
    frames.push(f);
  }
  if(frames.length<2||Math.abs(frames.at(-1).t-duration)>Math.max(1,duration*.03))
    throw fail('O vídeo original parece incompleto. Atualize o criativo no Minerador.');
  return frames;
}

function sample(frames){
  // Opening, ending and interior of distinct shots. Avoid frames in the middle
  // of a transition. Fill remaining slots by subdividing the longest gaps.
  const last=frames.at(-1),count=Math.min(24,frames.length>=6?Math.floor(frames.length/6)*6:frames.length);
  const picks=new Set([frames[0],last]);
  const add=(target,spacing=0)=>{
    if(picks.size>=count||target<0||target>last.t)return;
    let frame=frames.reduce((a,b)=>Math.abs(b.t-target)<Math.abs(a.t-target)?b:a);
    if(![...picks].some(f=>Math.abs(f.t-frame.t)<spacing))picks.add(frame);
  };
  for(const t of [.55,1.6,last.t-1.25,last.t-3])add(t,.2);
  const cuts=frames.filter(f=>f.score>=.18);
  const shots=cuts.map((f,i)=>({score:f.score,t:f.t+Math.min(.3,((cuts[i+1]||last).t-f.t)/2)}));
  for(const shot of shots.sort((a,b)=>b.score-a.score))add(shot.t,.18);
  const sorted=()=>[...picks].sort((a,b)=>a.n-b.n);
  while(picks.size<count){
    const list=sorted();
    let widest=-1,next;
    for(let i=1;i<list.length;i++){
      const a=list[i-1],b=list[i];
      if(b.n-a.n>1&&b.t-a.t>widest){
        widest=b.t-a.t;
        next=frames[Math.floor((a.n+b.n)/2)];
      }
    }
    if(!next)break;
    picks.add(next);
  }
  return sorted();
}

async function sheets(ctx,info,picks){
  const portrait=info.height>=info.width,per=Math.min(6,picks.length);
  const cols=per===6?(portrait?3:2):Math.ceil(per/2),rows=Math.ceil(per/cols);
  const size=portrait?'432:672':'672:432';
  const select=picks.map(f=>'eq(n\\,'+f.n+')').join('+');
  const vf='select='+select+',scale='+size+':force_original_aspect_ratio=decrease,setsar=1,tile='+cols+'x'+rows+':nb_frames='+per+':padding=4';
  await run(ctx,[...video,'-vf',vf,'-q:v','3','-frames:v',String(picks.length/per),'prancha-%d.jpg'],{timeout:45000});
  const images=[],pranchas=[];
  for(let i=0;i<picks.length;i+=per){
    const imagem=images.length+1;
    const jpg=await fs.readFile(path.join(ctx.dir,'prancha-'+imagem+'.jpg'));
    if(jpg.length>3*1024*1024||jpg.readUInt16BE(0)!==0xffd8||jpg.readUInt16BE(jpg.length-2)!==0xffd9)
      throw fail('Não consegui extrair os quadros do criativo.');
    images.push('data:image/jpeg;base64,'+jpg.toString('base64'));
    pranchas.push({imagem,colunas:cols,linhas:rows,segundos:picks.slice(i,i+per).map(f=>round(f.t))});
  }
  return {images,pranchas};
}

function timedText(words){
  let text='',start=-10;
  for(const {w,t} of words){
    if(t-start>=4){start=t;text+=(text?'\n':'')+'['+t.toFixed(2)+' s]'}
    text+=' '+w;
  }
  return text.slice(0,8000);
}

async function speech(ctx,info,language){
  const missing=audio=>({audio,transcricao:null});
  if(!info.audio)return missing('Sem faixa de áudio.');
  if(!whisper.available())return missing('Whisper local indisponível.');
  const signal=AbortSignal.any([ctx.signal,AbortSignal.timeout(65000)]);
  try{
    // Reject silence before recognition. Whisper can hallucinate speech on
    // empty tracks. On short PT ads use the dictation recognizer first.
    // Its phrase-level decoding preserves more context than word splitting.
    const pcm=await run({...ctx,signal},[...input(name),'-map','0:a:0','-vn','-t','300','-ar','16000','-ac','1','-f','s16le','-'],{binary:true,max:9600000,timeout:15000});
    let active=0;
    for(let i=0;i+1<pcm.length;i+=2)if(Math.abs(pcm.readInt16LE(i))>100)active++;
    if(active<800)return missing('Sem som suficiente para confirmar fala.');
    let transcricao;
    if(/^pt(?:-|$)/i.test(language)&&pcm.length<=5760000&&dictation.available()){
      try{transcricao=await dictation.transcribe({audio:pcm.toString('base64'),signal})}
      catch(e){
        signal.throwIfAborted();
        if(e.status===422)return missing('Não identifiquei fala.');
      }
    }
    if(!transcricao)transcricao=timedText(await whisper.transcribe({dir:ctx.dir,file:name,language,signal}));
    if(!transcricao.replace(/\[[^\]]*\]|\([^)]*\)/g,'').match(/\p{L}/u))return missing('Não identifiquei fala.');
    return {audio:'Whisper local. Transcrição aproximada sujeita a erros.',transcricao:transcricao.slice(0,8000)};
  }catch{
    ctx.signal.throwIfAborted();
    return missing('Não foi possível confirmar a transcrição do áudio.');
  }
}

async function analyzeVideo({file,signal,language='pt'}={}){
  signal?.throwIfAborted();
  if(file?.mime!=='video/mp4'||!Buffer.isBuffer(file.bytes)||file.bytes.length>80*1024*1024||file.bytes.toString('latin1',4,8)!=='ftyp')
    throw fail('Não recebi o MP4 original do Minerador.');
  const timeout=AbortSignal.timeout(120000);
  const ctx={dir:await fs.mkdtemp(path.join(os.tmpdir(),'orbita-remodelar-')),signal:signal?AbortSignal.any([signal,timeout]):timeout};
  try{
    await fs.writeFile(path.join(ctx.dir,name),file.bytes,{mode:0o600,flag:'wx',signal:ctx.signal});
    const info=await probe(ctx,name);
    if(!info.video||info.duration>300)throw fail('A análise local requer um vídeo de até 5 minutos.');
    const frames=await indexFrames(ctx,info.duration),picks=sample(frames);
    const {images,pranchas}=await sheets(ctx,info,picks);
    const audio=await speech(ctx,info,language);
    ctx.signal.throwIfAborted();
    return {images,evidence:{duracao:round(info.duration),totalQuadros:frames.length,quadros:picks.map(f=>round(f.t)),pranchas,
      leitura:'Amostras visuais em segundos, da esquerda para a direita e de cima para baixo. Não inferir cenas ou falas ausentes.',...audio}};
  }catch(e){
    signal?.throwIfAborted();
    if(timeout.aborted)throw fail('O vídeo ultrapassou o tempo de análise local.');
    if(e.status===422)throw e;
    throw fail('Não consegui abrir o vídeo original neste Mac.');
  }finally{await fs.rm(ctx.dir,{recursive:true,force:true})}
}
module.exports={analyzeVideo};
