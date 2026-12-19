'use strict';

// Adaptador local para um diretório reservado pelo servidor. Não abre a
// interface nem cria arquivos privados do CapCut. Usa somente arquivos locais.
const fs=require('node:fs/promises'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {US,micros,formats,bad,text,prepare,narration,speech,cues,srt}=require('./capcut-timeline.cjs');
const {context,run,input,stage,maxBytes,probe}=require('./capcut-media-io.cjs');
const {subtitles,scheduleTitles}=require('./capcut-media-text.cjs');
const quality=require('./capcut-quality.cjs');

const wav=['-ar','48000','-ac','2','-c:a','pcm_s16le'];
const mp4=['-c:v','libx264','-threads:v','3','-preset','veryfast','-crf','17','-pix_fmt','yuv420p',
  '-map_metadata','-1','-map_chapters','-1','-movflags','+faststart','-fs',String(maxBytes)];
const sec=us=>(us/US).toFixed(6);
function frameRate(fps){
  if([24,25,30,50,60].includes(fps))return {num:fps,den:1};
  if([23.976,29.97,59.94].includes(fps))return {num:Math.round(fps*1001),den:1001};
  throw bad('Use 24, 25, 30, 50 ou 60 FPS ou as taxas fracionárias compatíveis.');
}
async function analyze({dir,file,signal}){
  const ctx=await context(dir,signal);
  try{
    const media=await stage(ctx,file);
    if(!media.video)throw bad('Escolha uma referência em vídeo ou imagem.');
    const result=await quality.inspect(ctx,media,{reference:true});
    return {...result,hash:media.hash,fps:media.still?null:media.video.avg_frame_rate.split('/').map(Number).reduce((a,b)=>a/b)};
  }finally{await fs.rm(ctx.dir,{recursive:true,force:true})}
}

function pad(media,w,h,index){
  const [sarX,sarY]=String(media.video.sample_aspect_ratio||'1:1').split(':').map(Number);
  const ratio=media.width/media.height*(sarY&&sarX?(media.width===media.video.width?sarX/sarY:sarY/sarX):1);
  if(!(ratio>=.05&&ratio<=20))throw bad('Proporção de imagem não compatível.');
  const fitW=Math.max(2,Math.round(Math.min(w,h*ratio)/2)*2),fitH=Math.max(2,Math.round(Math.min(h,w/ratio)/2)*2);
  const fit='scale='+fitW+':'+fitH+':flags=bicubic,setsar=1,format=yuv420p';
  if(fitW===w&&fitH===h)return fit;
  // A camada nítida permanece inteira. Somente a cópia de fundo é recortada.
  return fit+',split=2[front'+index+'][back'+index+'];[back'+index+']scale='+Math.round(w/6/2)*2+':'+Math.round(h/6/2)*2+
    ':force_original_aspect_ratio=increase,crop='+Math.round(w/6/2)*2+':'+Math.round(h/6/2)*2+
    ',boxblur=12:2,eq=brightness=-0.16:saturation=0.76,scale='+w+':'+h+',setsar=1[blur'+index+'];'+
    '[blur'+index+'][front'+index+']overlay=(W-w)/2:(H-h)/2:shortest=1';
}
function rangeFilter(remove,unit){
  let total=0,drop=0;
  return remove.map(c=>{
    total+=c.outUs-c.inUs;
    const start=Math.round(c.inUs*unit/US);
    const after=Math.round(total*unit/US);
    const count=after-drop;
    drop=after;
    return count?'between(n,'+start+','+(start+count-1)+')':'0';
  }).join('+');
}

// A mesma grade de quadros usada em rangeFilter delimita os cortes.
// Cada início recebe um IDR na primeira codificação. O muxer segment só
// remonta pacotes H.264 em MP4 independentes, sem nova perda de qualidade.
function clipGrid(plan,enabled){
  const {events,frames,fps}=plan;
  if(events.length<=1)return {starts:[]}; // limpo.mp4 já é o único clipe.
  if(!enabled)return {starts:[],warning:'A separação em clipes foi desativada.'};
  if(events.length>20)return {starts:[],warning:'Use a base limpa e a timeline. Há mais de 20 trechos.'};
  const frame=us=>Math.round(us*fps.num/(US*fps.den));
  const starts=events.map(event=>{
    const cut=plan.cuts.find(c=>c.atUs===event.startUs);
    if(cut)return frame(cut.inUs+plan.introUs)-frame(cut.inUs+plan.introUs-cut.atUs);
    return frame(event.startUs);
  });
  if(starts[0]!==0||starts.some((n,i)=>n>=(starts[i+1]??frames)))
    return {starts:[],warning:'Há trechos menores que um quadro. Use o vídeo limpo e a timeline.'};
  return {starts};
}

async function clipsFromClean(ctx,plan,grid,report,output){
  const {starts,warning}=grid;
  const warn=message=>{report.status='review';report.warnings.push(message)};
  if(warning)return warn(warning);
  if(!starts.length)return;
  try{
    await run(ctx,[...input('limpo.mp4'),'-map','0:V:0','-an','-c:v','copy','-map_metadata','-1',
      '-avoid_negative_ts','disabled','-f','segment','-segment_format','mp4','-segment_frames',starts.slice(1).join(','),
      '-segment_start_number','1','-reset_timestamps','1','clipe%02d.mp4']);
    const verified=[];
    for(const [i,startFrame] of starts.entries()){
      const role='clipe'+String(i+1).padStart(2,'0');
      const file=role+'.mp4',endFrame=starts[i+1]??plan.frames;
      const {video:v,audio,width,height}=await probe(ctx,file);
      const [n,d]=String(v?.avg_frame_rate).split('/').map(Number);
      const expected=(endFrame-startFrame)*plan.fps.den/plan.fps.num;
      if(audio||v?.codec_name!=='h264'||width!==plan.width||height!==plan.height||
         n*plan.fps.den!==d*plan.fps.num||Number(v.nb_frames)!==endFrame-startFrame||
         !(Math.abs(Number(v.start_time))<.002&&Math.abs(Number(v.duration)-expected)<.002))
        throw bad('Não consegui confirmar todos os quadros.');
      verified.push({role,file,startFrame,endFrame,frames:endFrame-startFrame,durationUs:micros(expected)});
    }
    for(const clip of verified)output[clip.role]=clip.file;
    plan.clips=verified;
    report.clips={count:verified.length,frames:verified.reduce((n,c)=>n+c.frames,0),streamCopy:true};
  }catch(err){
    ctx.signal?.throwIfAborted();
    warn('Não consegui separar os clipes com precisão. O MP4 principal e a base limpa foram preservados.');
  }
}

async function assemble(ctx,clips,plan,preset,grid){
  const {width:w,height:h,fps,frames,durationUs,cuts}=plan;
  const rate=fps.num+'/'+fps.den;
  const args=[],graph=[],names=[];
  for(const [i,clip] of clips.entries()){
    const {media,length}=clip;
    args.push(...input(media.file,media.format,media.still?['-loop','1','-framerate',rate]:[]));
    const duration=length.toFixed(6);
    const label='[v'+i+'][a'+i+']';
    const fade=preset.transition==='fade'&&length>.8;
    const transition=fade?(i?',fade=t=in:d=0.10':'')+(i+1<clips.length?',fade=t=out:st='+(length-.10).toFixed(6)+':d=0.10':''):'';
    // O filtro fps utiliza PTS reais antes da normalização de VFR para CFR.
    const movement=media.still&&Number(preset.motion)>0?
      ",zoompan=z='1+"+(Math.min(100,Number(preset.motion))*.0005).toFixed(5)+"*on/"+Math.max(1,Math.round(length*fps.num/fps.den))+
      "':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s="+w+'x'+h+':fps='+rate:'';
    graph.push('['+i+':V:0]fps='+rate+':start_time=0,trim=duration='+duration+',setpts=PTS-STARTPTS,'+
      pad(media,w,h,i)+movement+transition+',setsar=1[v'+i+']');
    const src=media.audio?'['+i+':a:0]aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo,apad':
      'anullsrc=r=48000:cl=stereo';
    graph.push(src+',atrim=duration='+duration+',asetpts=N/SR/TB[a'+i+']');
    names.push(label);
  }
  graph.push(names.join('')+'concat=n='+names.length+':v=1:a=1[fullv][fulla]');
  const remove=cuts.map(c=>({inUs:c.inUs+plan.introUs,outUs:c.outUs+plan.introUs}));
  const filterVideo=remove.length?"select='not("+rangeFilter(remove,fps.num/fps.den)+")',":'';
  graph.push('[fullv]fps='+rate+','+filterVideo+'setpts=N,tpad=stop_mode=clone:stop=-1,trim=end_frame='+frames+',setpts=N,format=yuv420p[v]');
  let af='';
  if(remove.length){
    af="asetnsamples=n=48:p=0,aselect='not("+rangeFilter(remove,1000)+")',asetpts=N/SR/TB,";
    // Rampas de 4 ms nas emendas, sem pular fonemas.
    for(const c of cuts){
      const t=c.atUs/US;
      if(t>=.004)af+='afade=t=out:st='+(t-.004).toFixed(6)+':d=0.004:enable=between(t\\,'+(t-.004).toFixed(6)+'\\,'+t+'),';
      af+='afade=t=in:st='+t+':d=0.004:enable=between(t\\,'+t+'\\,'+(t+.004).toFixed(6)+'),';
    }
  }
  graph.push('[fulla]'+af+'apad,atrim=duration='+sec(durationUs)+'[a]');
  const keys=grid.starts.length?['-force_key_frames','expr:'+grid.starts.slice(1).map(n=>'eq(n,'+n+')').join('+')]:[];
  await run(ctx,[...args,'-filter_complex',graph.join(';'),'-map','[v]','-an',...(process.platform==='win32'?['-r',rate,'-fps_mode','cfr']:['-vsync','0']),...mp4,...keys,'limpo.mp4',
    '-map','[a]','-vn',...wav,'original.wav']);
  if((await fs.stat(path.join(ctx.dir,'limpo.mp4'))).size>=maxBytes)throw bad('Reduza a duração do vídeo para exportar.');
}

async function voiceTrack(ctx,voice,source,clock,plan,voiceWords){
  if(!voice)return null;
  if(Buffer.isBuffer(voice))voice={src:voice};
  const track=typeof voice==='string'?null:{...voice};
  const buffer=track&&(track.buffer||track.mp3||track.src);
  if(Buffer.isBuffer(buffer)&&buffer.length<=16*1024*1024)track.src='data:audio/mpeg;base64,'+buffer.toString('base64');
  let file=voice;
  if(track){
    const prefix='data:audio/mpeg;base64,';
    if(typeof track.src!=='string'||!track.src.startsWith(prefix)||track.src.length>24*1024*1024||
       !/^[a-zA-Z0-9+/]+={0,2}$/.test(track.src.slice(prefix.length)))throw bad('Faixa do agente Voz inválida.');
    const target=path.join(ctx.dir,'fala.mp3');
    const bytes=Buffer.from(track.src.slice(prefix.length),'base64');
    if(bytes.length<16||(bytes.toString('ascii',0,3)!=='ID3'&&(bytes.readUInt16BE(0)&0xffe0)!==0xffe0))
      throw bad('A voz do histórico não é um MP3 válido.');
    await fs.writeFile(target,bytes,{flag:'wx',mode:0o600});
    file='fala.mp3';
  }
  const media=track?{file,format:'mp3'}:await stage(ctx,file);
  if(!track&&!media.audio)throw bad('A nova narração não possui áudio.');
  const args=input(media.file,media.format);
  await run(ctx,[...args,'-map','0:a:0','-vn','-t','601','-ar','48000','-ac','1','-f','s16le','voz-bruta.pcm']);
  const seconds=(await fs.stat(path.join(ctx.dir,'voz-bruta.pcm'))).size/96000;
  if(!(seconds>0&&seconds<=600))throw bad('Narração ausente ou longa demais.');
  const aligned=track?narration(track,source,clock,seconds):null;
  let audio,filter,words=[];
  if(aligned){
    const dub=await require('./motion-sound.cjs').dub(track,aligned.anchors,plan.durationUs/US,ctx.dir,ctx.signal);
    audio=dub.input;filter=dub.filter;
    plan.voiceRegions=aligned.anchors.map(g=>({startUs:micros(g.start),endUs:micros(g.end),speed:g.speed}));
    words=aligned.words;
  }else{
    const room=(plan.durationUs-plan.introUs)/US;
    if(seconds>room+.001)throw bad('A voz excede a duração da montagem. Aumente o vídeo para preservar a última fala.');
    audio=args;
    filter='adelay='+Math.round(plan.introUs/1000)+':all=1,highpass=f=65,loudnorm=I=-16:TP=-2.5:LRA=11';
    if(!track&&voiceWords?.length){
      // O SRT de uma voz importada está no relógio dessa faixa. Nunca
      // reutilizar as legendas do original nem aplicar o corte pela segunda vez.
      words=speech(voiceWords,micros(seconds)).map(w=>({...w,
        startUs:w.startUs+plan.introUs,endUs:w.endUs+plan.introUs}));
    }else if(track?.words){
      const last=track.words?.at(-1);
      if(!last||last.start>=seconds||last.end>seconds+.1)throw bad('A última palavra está fora da narração.');
      words=speech(track.words.map(w=>({...w,end:Math.min(w.end,seconds)})),micros(seconds))
        .map(w=>({...w,startUs:w.startUs+plan.introUs,endUs:w.endUs+plan.introUs}));
    }
    if(!words.length)plan.voiceRegions=[{startUs:plan.introUs,endUs:plan.introUs+micros(seconds),speed:1}];
  }
  await run(ctx,[...audio,'-map','0:a:0','-vn','-af',filter+',apad,atrim=duration='+sec(plan.durationUs),
    '-ar','48000','-ac','1','-c:a','pcm_s16le','voz.wav']);
  return words;
}

// Texturas originais geradas localmente. Um ataque curto na abertura e
// deslocamento de ar discreto antes das mudanças, sem sample de terceiros.
async function effects(ctx,plan){
  const samples=us=>Math.round(us*48000/US);
  const length=samples(plan.durationUs);
  const bytes=Buffer.alloc(length*2);
  const events=[];
  let seed=711,noise=0;
  for(const {startUs} of plan.events){
    if(events.length&&startUs-events.at(-1).atUs<850000)continue;
    if(events.length>=40)break;
    const first=!events.length;
    const position=Math.max(0,samples(startUs)-(first?0:4800));
    const count=Math.min(length-position,first?9600:6720);
    if(count<2000)continue;
    for(let i=0;i<count;i++){
      const t=i/48000,u=i/count;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      noise+=.19*(seed/2147483648-1-noise);
      const pulse=.72*Math.sin(2*Math.PI*(392*t-250*t*t))+.28*Math.sin(2*Math.PI*784*t);
      const audio=first?pulse*.052*(1-Math.exp(-t*420))*Math.exp(-t*24):noise*.062;
      const envelope=first?Math.min(1,(1-u)*5):Math.sin(Math.PI*u)**2;
      bytes.writeInt16LE(Math.round(audio*envelope*32767),(position+i)*2);
    }
    events.push({atUs:startUs,inUs:Math.round(position*US/48000),outUs:Math.round((position+count)*US/48000),
      kind:first?'opening':'transition'});
  }
  if(!events.length)throw bad('Vídeo curto demais para efeitos de som.');
  await fs.writeFile(path.join(ctx.dir,'efeitos.pcm'),bytes,{mode:0o600,flag:'wx'});
  await run(ctx,['-protocol_whitelist','file','-f','s16le','-ar','48000','-ac','1','-i','efeitos.pcm',
    ...wav,'efeitos.wav']);
  plan.effects=events;
}
async function mix(ctx,music,voice,plan,preset,hasText){
  const seconds=sec(plan.durationUs);
  const bed=music&&await stage(ctx,music);
  const args=input(voice?'voz.wav':'original.wav','wav');
  const volume=Number(preset.musicVolume??.24);
  if(!Number.isFinite(volume)||volume<0||volume>1)throw bad('O volume da música deve ficar entre 0 e 1.');
  let graph='[1:a:0]anull[base]';
  if(bed){
    if(!bed.audio)throw bad('A música não possui áudio.');
    await run(ctx,['-stream_loop','-1',...input(bed.file,bed.format),'-map','0:a:0','-vn','-t',seconds,'-af',
      'atrim=duration='+seconds+',loudnorm=I=-17:TP=-3:LRA=10,afade=t=in:d=0.12,afade=t=out:st='+Math.max(0,+seconds-.36)+':d=0.36',
      ...wav,'musica.wav']);
    args.push(...input('musica.wav','wav'));
    graph='[1:a:0]aformat=sample_fmts=dbl:channel_layouts=stereo,asplit=2[voice][key];[2:a:0]aformat=sample_fmts=dbl:channel_layouts=stereo,volume='+volume+':precision=double[bed];'+
      '[bed][key]sidechaincompress=threshold=0.02:ratio=6:attack=15:release=260[quiet];'+
      '[voice][quiet]amix=inputs=2:duration=first:normalize=0[base]';
  }
  if(plan.effects){
    args.push(...input('efeitos.wav','wav'));
    graph+=';[base]['+(bed?3:2)+':a:0]amix=inputs=2:duration=first:normalize=0[fx]';
  }
  // Compensar o lookahead do alimiter (1 ms em 48 kHz) na cópia mesclada.
  graph+=';'+(plan.effects?'[fx]':'[base]')+(bed||plan.effects?
    'alimiter=limit=0.88:level=false:attack=1,atrim=start_sample=47,asetpts=N/SR/TB,apad,atrim=duration='+seconds:'anull')+'[mix]';
  await run(ctx,[...input('limpo.mp4'),...args,'-filter_complex',graph,'-map','0:V:0','-map','[mix]',
    ...(hasText?['-vf','ass=texto.ass',...mp4]:['-c:v','copy','-movflags','+faststart','-fs',String(maxBytes)]),
    '-c:a','aac','-ar','48000','-b:a','192k','-threads:a','1','edicao.mp4']);
  await run(ctx,[...input('edicao.mp4'),'-ss',String(Math.min(.75,+seconds*.3)),'-map','0:V:0','-frames:v','1',
    '-vf','scale=480:480:force_original_aspect_ratio=decrease','-q:v','2','capa.jpg']);
}

async function render({dir,videos,format='9:16',fps=30,duration,mode='hook',preset={},variant=1,variantCount=1,
  reviewNotes=[],intro,music,voice,voiceWords,sfx=false,splitClips=true,captions=true,words=[],cuts,hook='',cta='',signal,onProgress,id=randomUUID()}){
  if(!Array.isArray(videos)||!videos.length||videos.length>20||!Object.hasOwn(formats,format)||
     !Number.isInteger(variant)||variant<1||variant>10||!['hook','creative'].includes(mode)||
     typeof id!=='string'||!/^[-A-Za-z0-9_]{1,200}$/.test(id)||!preset||typeof preset!=='object')
    throw bad('Confira a edição, o identificador e os materiais do projeto.');
  if(duration!=null&&!(Number.isFinite(duration)&&duration>=1&&duration<=300))throw bad('Use duração de 1 a 300 segundos.');
  if(!Array.isArray(words)||hook?.length>180||cta?.length>180)throw bad('Confira a transcrição e os textos da edição.');
  const [width,height]=formats[format],rational=frameRate(fps);
  const ctx=await context(dir,signal);
  const step=async(message,progress)=>{signal?.throwIfAborted();await onProgress?.(message,progress);signal?.throwIfAborted()};
  try{
    await step('Analisando materiais',4);
    const clips=[];
    const lead=intro?await stage(ctx,intro):null;
    if(lead&&(!lead.video||lead.still))throw bad('Use uma vinheta em vídeo.');
    for(const file of videos){
      const media=await stage(ctx,file);
      if(!media.video)throw bad('A sequência precisa de imagens ou vídeos.');
      clips.push({media,length:media.duration});
    }
    const start=lead?.duration||0;
    if(mode==='creative'&&!words.length&&!cuts?.length&&clips.length>1){
      clips.push(...clips.splice(0,(variant-1)%clips.length));
    }
    const total=clips.reduce((a,c)=>a+c.length,0);
    const stills=clips.filter(c=>c.media.still);
    // Sem fala cronometrada, distribuir o tempo entre os takes em vez de
    // perder o produto e o fechamento ao cortar apenas o fim da sequência.
    if(duration&&duration>start&&!words.length&&!cuts?.length&&clips.length>1&&
       duration-start<total+stills.length*3){
      let time=duration-start,remaining=clips.slice();
      while(remaining.length){
        const share=time/remaining.length;
        const short=remaining.filter(c=>!c.media.still&&c.length<share);
        if(!short.length){for(const c of remaining)c.length=share;break}
        for(const c of short)time-=c.length;
        remaining=remaining.filter(c=>!short.includes(c));
      }
      if(clips.some(c=>c.length<.2))throw bad('Há muitos materiais para a duração escolhida.');
    }
    if(stills.some(c=>!c.length)){
      const each=duration&&duration>start+total?(duration-start-total)/stills.length:3;
      if(each<.2)throw bad('Aumente o tempo para as imagens.');
      for(const clip of stills)clip.length=each;
    }
    const original=clips.reduce((a,c)=>a+c.length,0);
    if(original+start>1800)throw bad('Use até 30 minutos de material original.');
    const externalCaptions=typeof voice==='string'&&voiceWords?.length;
    const prep=prepare({duration:original,intro:start,words:externalCaptions?[]:words,cuts,preset});
    const {clock}=prep;
    const target=duration||clock.durationUs/US;
    if(target>300||target<.2||target<=start)throw bad('Confira a duração final da montagem. Limite de 5 minutos.');
    const frames=Math.round(target*rational.num/rational.den);
    const durationUs=micros(frames*rational.den/rational.num);
    if(prep.words.at(-1)?.endUs>durationUs+1000&&!voice)throw bad('O tempo solicitado cortaria uma fala. Aumente a duração.');
    const extend=(durationUs-clock.durationUs)/US;
    if(extend>.1){
      const last=clips.at(-1);
      if(!last.media.still&&extend>Math.min(2,target*.1))throw bad('Faltam imagens para completar o tempo solicitado. Adicione outro clipe ou foto.');
    }
    if(lead)clips.unshift({media:lead,length:start});
    let cursor=0;
    const sources=clips.map(({media,length},i)=>{
      const inUs=micros(cursor);cursor+=length;
      return {relative:media.relative,sourceUs:inUs,endUs:micros(cursor),type:lead&&i===0?'intro':media.still?'image':'video'};
    });
    const events=[];
    for(const span of clock.keep){
      for(const clip of sources){
        if(clip.type==='intro')continue;
        const from=Math.max(clip.sourceUs-micros(start),span.inUs);
        const to=Math.min(clip.endUs-micros(start),span.outUs);
        const outputStart=clock.map(from);
        const available=Math.min(to-from,durationUs-outputStart);
        if(available<=0)continue;
        const inputStart=Math.round(from-clip.sourceUs+start*US);
        events.push({asset:clip.relative,inUs:inputStart,outUs:inputStart+available,
          startUs:outputStart,endUs:outputStart+available,speed:1});
      }
    }
    if(lead)events.unshift({asset:lead.relative,inUs:0,outUs:micros(start),startUs:0,endUs:micros(start),speed:1});
    const plan={schema:1,id,variant,mode,format,fps:rational,width,height,frames,durationUs,
      introUs:micros(start),sources,cuts:clock.remove,keep:clock.keep,events,
      hook:text(hook||''),cta:text(cta||''),assets:[],tracks:[],preset:String(preset.name||'').slice(0,80)};
    await step('Montando a sequência',18);
    const grid=clipGrid(plan,splitClips);
    await assemble(ctx,clips,plan,preset,grid);
    await step('Sincronizando áudio e legendas',52);
    const newWords=await voiceTrack(ctx,voice,prep.source,clock,plan,voiceWords);
    plan.captionSource=newWords?'voice':prep.words.length?'original':'none';
    plan.words=newWords??prep.words;
    if(plan.words.some(w=>w.startUs<0||w.endUs<=w.startUs))throw bad('A voz tem uma marcação inválida.');
    if(plan.words.at(-1)?.endUs>durationUs+1000)throw bad('A voz ultrapassaria a duração da montagem.');
    plan.cues=captions?cues(plan.words,preset.captionStyle):[];
    if(plan.preset==='Filme de marca'&&width>height)plan.captionLineLimit=48;
    const notes=[...reviewNotes];
    plan.titleCues=scheduleTitles(plan,notes,variantCount);
    const hasText=Boolean(plan.titleCues.length||plan.cues.length);
    if(plan.titleCues.length&&!voice&&!plan.words.length&&clips.some(c=>c.media!==lead&&c.media.audio))
      notes.push('Áudio original sem tempos de fala. Confira os títulos ou anexe a transcrição com os tempos.');
    if(plan.cues.length)await fs.writeFile(path.join(ctx.dir,'legendas.srt'),srt(plan.cues,plan.captionLineLimit),{mode:0o600,flag:'wx'});
    if(hasText)await fs.writeFile(path.join(ctx.dir,'texto.ass'),subtitles(plan,preset),{mode:0o600,flag:'wx'});
    await step('Exportando edição',65);
    if(sfx===true)await effects(ctx,plan);
    await mix(ctx,music,voice,plan,preset,hasText);
    const output={video:'edicao.mp4',clean:'limpo.mp4',thumbnail:'capa.jpg',
      ...(clips.some(c=>c.media.audio)?{original:'original.wav'}:{}),
      ...(plan.effects?{sfx:'efeitos.wav'}:{}),...(voice?{voice:'voz.wav'}:{}),...(music?{music:'musica.wav'}:{}),
      ...(plan.cues.length?{srt:'legendas.srt'}:{}),...(hasText?{ass:'texto.ass'}:{}),
      timeline:'edit-plan.json',quality:'quality-report.json'};
    plan.assets=[...ctx.assets.values()].map(m=>({relative:m.relative,sha256:m.hash,width:m.width,height:m.height,
      sourceDurationUs:micros(m.duration),colorSpace:m.video?.color_space||null,fps:m.video?.avg_frame_rate||null}));
    plan.tracks=Object.keys(output).filter(k=>!['thumbnail','quality','timeline','video'].includes(k))
      .map(role=>({role,file:output[role],muted:role==='original'&&!!voice}));
    await step('Conferindo imagem e som',84);
    const report=await quality.check(ctx,output.video,plan,output.voice||((!prep.grouped&&plan.words.length&&output.original)||null));
    if(hasText&&clips.some(c=>!c.media.still&&c.media!==lead))
      report.manual.push('Confira se os clipes já têm texto gravado na imagem. Use o original sem legendas para evitar duplicação.');
    if(notes.length){report.status='review';report.warnings.push(...notes)}
    if(grid.starts.length)await step('Conferindo os clipes individuais',93);
    await clipsFromClean(ctx,plan,grid,report,output);
    if(extend>.1){
      report.status='review';report.warnings.push('Fechamento com o último quadro por '+extend.toFixed(2)+' s para completar a duração solicitada.');
    }
    if(captions&&!plan.cues.length){
      report.status='review';report.warnings.push('Não há palavras com tempos da voz atual para gerar legendas.');
    }
    await fs.writeFile(path.join(ctx.dir,output.timeline),JSON.stringify(plan,null,2),{flag:'wx',mode:0o600});
    await fs.writeFile(path.join(ctx.dir,output.quality),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
    const folder='edicao-'+id,dest=path.join(ctx.root,folder);
    const files={};
    signal?.throwIfAborted();
    await fs.mkdir(dest,{mode:0o700});
    try{
      for(const [key,file] of Object.entries(output)){
        signal?.throwIfAborted();
        await fs.chmod(path.join(ctx.dir,file),0o600);
        await fs.rename(path.join(ctx.dir,file),path.join(dest,file));
        files[key]=folder+'/'+file;
      }
      await step('Edição pronta para revisão',100);
    }catch(e){
      // Nunca remova uma pasta inteira depois que ela passou a ser visível.
      for(const file of Object.values(files))await fs.unlink(path.join(ctx.root,file)).catch(()=>{});
      await fs.rmdir(dest).catch(()=>{});
      throw e;
    }
    return {timeline:plan,quality:report,files,duration:durationUs/US,width,height,fps};
  }finally{await fs.rm(ctx.dir,{recursive:true,force:true})}
}
module.exports={render,analyze};
