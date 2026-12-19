'use strict';

// Só usa o MP3 já gerado e recuperado pelo estúdio local da conta.
// Nenhuma URL, caminho, texto da narração ou comando é aceito do cliente.
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process');
const bin=path.join(os.homedir(),'Library','Application Support','Orbita','Motion','bin');
const limit=24*1024*1024,rate=48000,frame=rate/30;
const samples=seconds=>Math.round(seconds*rate);
const error=(message,status=422,code='ORBITA_VOZ_MONTAGEM')=>Object.assign(new Error(message),{status,code});
const invalid=()=>error('As marcações da narração não correspondem às frases do vídeo.');
const lengthError=(why='Encurte a narração ou aumente a duração do vídeo.')=>
  error('A fala não cabe no vídeo com um ritmo natural. '+why,422,'ORBITA_VOZ_DURACAO');

function phrases(track,count){
  const {times,words}=track||{};
  if(!Array.isArray(times)||times.length!==count||times[0]!==0||
     !Array.isArray(words)||!words.length||words.length>10000)throw invalid();
  let last=0;
  for(const word of words){
    if(!Number.isFinite(word?.start)||!Number.isFinite(word.end)||word.start<0||word.start<last-0.001||
        word.end<word.start||typeof word.text!=='string'||!word.text.trim())throw invalid();
    last=word.end;
  }
  let first=0;
  return times.map((time,i)=>{
    if(!Number.isFinite(time)||i&&time<=times[i-1]||i&&(!words[first]||Math.abs(words[first].start-time)>1e-6))throw invalid();
    const from=words[first]?.start;
    while(first<words.length&&(i===count-1||words[first].start<times[i+1]-1e-6))first++;
    const to=words[first-1]?.end;
    if(!(to>from)||to>times[i+1]+0.001)throw invalid();
    return {from,to};
  });
}

// Respirações já presentes no MP3 fazem parte da duração mínima. Só estender
// intervalos entre frases, sem acelerar a voz ou desacelerar o filme pronto.
function sync(spec,track){
  const scenes=spec?.scenes;
  if(!Array.isArray(scenes)||!scenes.length||scenes.length>8||
      scenes.some(s=>!Number.isFinite(s?.duration)||s.duration<1||s.duration>12))throw invalid();
  const parts=phrases(track,scenes.length);
  if(parts.at(-1).to>30)throw lengthError('Use no máximo 30 segundos de narração.');
  const wanted=scenes.map(s=>Math.round(s.duration*30));
  const original=wanted.reduce((a,b)=>a+b,0);
  if(original<60||original>900)throw invalid();
  const frames=parts.map((p,i)=>{
    const start=Math.round(track.times[i]*30);
    const end=parts[i+1]?Math.round(parts[i+1].from*30):Math.ceil(p.to*30);
    const length=end-start;
    if(length<30&&parts[i+1]&&parts[i+1].from-p.to<0.04)
      throw lengthError('Use uma pausa clara entre as frases curtas.');
    return Math.max(30,length);
  });
  const sum=()=>frames.reduce((a,b)=>a+b,0);
  if(sum()>900||frames.some(n=>n>360))throw lengthError('Use até 12 segundos por cena e 30 segundos no total.');
  // Respiro final, inclusive para o atraso do codificador MP3. Não ultrapassa
  // os limites de duração quando a última fala já chega ao fim do vídeo.
  const final=frames.length-1;
  const tail=Math.max(0,Math.ceil((parts[final].to+0.15)*30)-Math.round(track.times[final]*30)-frames[final]);
  const spare=sum()<=original?original-sum():900-sum();
  frames[final]+=Math.min(360-frames[final],spare,tail);
  while(sum()<original){
    let best=-1;
    for(let i=0;i<frames.length;i++){
      if(frames[i]>=360||i!==final&&parts[i+1].from-parts[i].to<0.04)continue;
      if(best===-1||wanted[i]-frames[i]>wanted[best]-frames[best])best=i;
    }
    if(best===-1)throw lengthError('Use pausas entre as frases da narração.');
    frames[best]++;
  }
  let start=0;
  const synced=scenes.map((scene,i)=>{
    const next={...scene,start:start/30,duration:frames[i]/30};
    start+=frames[i];
    return next;
  });
  return {...spec,scenes:synced,duration:start/30};
}

async function run(dir,signal,tool,options){
  signal?.throwIfAborted();
  const probe=tool==='ffprobe';
  const args=probe?['-v','error']:['-nostdin','-hide_banner','-nostats','-xerror','-y','-filter_threads','1'];
  return new Promise((resolve,reject)=>{
    const child=spawn(process.platform==='win32'?require('./capcut-media-io.cjs').executable(tool==='ffprobe'):path.join(bin,tool),[...args,'-max_alloc','33554432',...options],
      {cwd:dir,windowsHide:true,env:{TMPDIR:dir,SystemRoot:process.env.SystemRoot},shell:false,stdio:['ignore','pipe','pipe']});
    let out='',log='',failure;
    const stop=reason=>{failure ||= reason;child.kill('SIGKILL')};
    const abort=()=>stop(signal.reason);
    const timer=setTimeout(()=>stop(error('A montagem de áudio demorou demais neste Mac.',504)),60000);
    signal?.addEventListener('abort',abort,{once:true});
    child.stdout.on('data',s=>{out=(out+s).slice(-16384)});
    child.stderr.on('data',s=>{log=(log+s).slice(-16384)});
    child.once('error',()=>{failure=error('Execute “Preparar vídeo.command” na pasta do Órbita para habilitar a narração.',503)});
    child.once('close',code=>{
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
      if(failure||code)reject(failure||error('Não foi possível processar o vídeo ou o MP3 da narração.'));
      else resolve(probe?out:log);
    });
  });
}

const fileArgs=['-protocol_whitelist','file','-threads','1','-max_streams','2'];
const pcmArgs=[...fileArgs,'-f','f32le','-ar',String(rate),'-ac','1'];
const movArgs=[...fileArgs,'-codec_whitelist','h264,aac','-max_pixels','2073600',
  '-f','mov','-enable_drefs','0','-use_absolute_path','0'];

async function decode(track,dir,signal,seconds){
  const prefix='data:audio/mpeg;base64,';
  if(typeof track.src!=='string'||!track.src.startsWith(prefix)||track.src.length>seconds*40000+65536)
    throw error('A narração precisa ser um MP3 válido do agente Voz.');
  const data=track.src.slice(prefix.length);
  if(!/^[a-zA-Z0-9+/]+={0,2}$/.test(data))throw invalid();
  await fs.writeFile(path.join(dir,'voz.mp3'),Buffer.from(data,'base64'),{mode:0o600,flag:'wx'});
  await run(dir,signal,'ffmpeg',[...fileArgs,'-codec_whitelist','mp3,mp3float','-f','mp3','-i','voz.mp3',
    '-map','0:a:0','-t',String(seconds+1),'-ac','1','-ar',String(rate),'-f','f32le','voz.pcm']);
  const count=(await fs.stat(path.join(dir,'voz.pcm'))).size/4;
  if(count>samples(seconds+0.1))throw lengthError();
  // A última marca do ElevenLabs pode incluir uma pequena pausa ausente
  // no MP3. Nunca aceite uma palavra inteira fora da faixa decodificada.
  const last=track.words.at(-1);
  const over=samples(last.end)-count;
  if(!count||samples(last.start)>=count||over>samples(.08))throw invalid();
  // Um erro de alinhamento de 60–80 ms só é aceito quando o último
  // intervalo possui sinal de fala seguido de uma cauda realmente quieta.
  // Evitar aceitar um final abrupto só porque o contêiner MP3 é válido.
  if(over>samples(.06)){
    const start=Math.max(samples(last.start),count-samples(2));
    const tail=samples(.015);
    if(count-start<tail+samples(.015))throw invalid();
    const pcm=await fs.open(path.join(dir,'voz.pcm'),'r');
    const data=Buffer.alloc((count-start)*4);
    try{
      if((await pcm.read(data,0,data.length,start*4)).bytesRead!==data.length)throw invalid();
    }finally{await pcm.close()}
    const signal=new Float32Array(data.buffer,data.byteOffset,data.length/4);
    let peak=0,quiet=0;
    for(let i=0;i<signal.length-tail;i++)peak=Math.max(peak,Math.abs(signal[i]));
    for(let i=signal.length-tail;i<signal.length;i++)quiet+=signal[i]**2;
    if(!(peak>.002&&Math.sqrt(quiet/tail)<=Math.min(.006,peak*.04)))throw invalid();
  }
  return count;
}

// O arquivo final terá exatamente uma amostra para cada 1/48.000 s da linha
// do tempo. Regiões livres ficam em silêncio, sem repetir sílabas ou a trilha.
async function assemble(dir,signal,segments,duration){
  const source=await fs.open(path.join(dir,'voz.pcm'),'r');
  let output;
  try{
    output=await fs.open(path.join(dir,'fala.pcm'),'wx',0o600);
    await output.truncate(samples(duration)*4);
    for(const {from,to,at,until,tempo=1} of segments){
      signal?.throwIfAborted();
      if(from<0||to<=from||at<0||until<=at||until>samples(duration))throw invalid();
      let chunk=Buffer.alloc((to-from)*4);
      const {bytesRead}=await source.read(chunk,0,chunk.length,from*4);
      if(bytesRead!==chunk.length)throw invalid();
      if(tempo!==1){
        // atempo mantém o tom. Nunca tente compensar uma fala muito longa
        // escondendo o excesso no início da próxima frase.
        await fs.writeFile(path.join(dir,'trecho.pcm'),chunk,{mode:0o600});
        await run(dir,signal,'ffmpeg',[...pcmArgs,'-i','trecho.pcm','-af','atempo='+tempo.toFixed(6),'-f','f32le','ajuste.pcm']);
        chunk=await fs.readFile(path.join(dir,'ajuste.pcm'));
        if(chunk.length<4||Math.abs(chunk.length/4-(to-from)/tempo)>samples(0.07))throw lengthError();
      }
      const floats=new Float32Array(chunk.buffer,chunk.byteOffset,chunk.length/4);
      if(floats.length>until-at){
        // Só descartar a cauda silenciosa do codec. Se restar sinal audível,
        // interromper e manter o MP3 intacto em vez de entregar voz truncada.
        for(let k=until-at;k<floats.length;k++)if(Math.abs(floats[k])>0.002)throw lengthError();
        chunk=chunk.subarray(0,(until-at)*4);
      }
      const n=chunk.length/4,ramp=Math.min(samples(0.003),Math.floor(n/2));
      for(let j=0;j<ramp;j++){
        const factor=Math.sin(j*Math.PI/(2*ramp));
        floats[j]*=factor;floats[n-1-j]*=factor;
      }
      for(let offset=0;offset<chunk.length;){
        const {bytesWritten}=await output.write(chunk,offset,chunk.length-offset,at*4+offset);
        if(!bytesWritten)throw error('O Mac não conseguiu salvar a narração.');
        offset+=bytesWritten;
      }
    }
  }finally{await source.close();await output?.close()}
  // Medir primeiro e usar um único ganho para todo o programa. A margem de
  // pico real protege a recodificação AAC sem achatar as variações da fala.
  const log=await run(dir,signal,'ffmpeg',[...pcmArgs,'-i','fala.pcm','-af','loudnorm=I=-16:TP=-2:LRA=11:print_format=json','-f','null','-']);
  const stats=JSON.parse(log.slice(log.lastIndexOf('{'),log.lastIndexOf('}')+1));
  const loudness=Number(stats.input_i),peak=Number(stats.input_tp);
  if(!Number.isFinite(peak)||peak<-65)throw error('Não detectei voz no MP3 recebido. Confira a narração.');
  const gain=Math.min(-2.5-peak,Number.isFinite(loudness)?-16-loudness:-6-peak,30);
  return {input:[...pcmArgs,'-i','fala.pcm'],filter:'volume='+gain.toFixed(3)+'dB'};
}

function sceneSegments(spec,track,count){
  const parts=phrases(track,spec.scenes.length);
  const list=[];
  let from=0,offset=0;
  for(let i=1;i<parts.length;i++){
    const change=framesAt(spec.scenes[i].start)-framesAt(track.times[i]);
    if(change===offset)continue;
    if(change<offset)throw lengthError();
    const mid=samples((parts[i-1].to+parts[i].from)/2);
    list.push({from,to:mid,at:from+offset,until:mid+offset});
    offset=change;
    from=mid;
  }
  list.push({from,to:count,at:from+offset,until:samples(spec.duration)});
  return list;
}
const framesAt=seconds=>Math.round(seconds*30)*frame;

async function mux(videoBuffer,spec,track,signal){
  signal?.throwIfAborted();
  if(!Buffer.isBuffer(videoBuffer)||!videoBuffer.length||videoBuffer.length>limit)throw error('O vídeo precisa ter até 24 MB.');
  const plan=sync(spec,track);
  if(plan.duration!==spec.duration||plan.scenes.some((s,i)=>s.start!==spec.scenes[i].start||s.duration!==spec.scenes[i].duration))
    throw error('Sincronize as cenas com a narração antes de renderizar o vídeo.');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-voz-motion-'));
  try{
    await fs.chmod(dir,0o700);
    const count=await decode(track,dir,signal,30);
    const sound=await assemble(dir,signal,sceneSegments(spec,track,count),spec.duration);
    await fs.writeFile(path.join(dir,'filme.mp4'),videoBuffer,{mode:0o600,flag:'wx'});
    await run(dir,signal,'ffmpeg',[...movArgs,'-i','filme.mp4',...sound.input,
      '-map','0:v:0','-map','1:a:0','-map_metadata','-1','-map_chapters','-1',
      '-c:v','copy','-af',sound.filter,'-c:a','aac','-b:a','160k','-threads:a','1',
      '-movflags','+faststart','-fs',String(limit),'-f','mp4','narrado.mp4']);
    const file=path.join(dir,'narrado.mp4');
    if((await fs.stat(file)).size>=limit)throw error('O MP4 narrado excede 24 MB. Encurte o vídeo.');
    const report=await run(dir,signal,'ffprobe',[...movArgs,'-i','narrado.mp4','-show_entries',
      'stream=codec_name,duration,nb_frames,width,height,channels,sample_rate,start_time','-of','json']);
    const {streams}=JSON.parse(report),[v,a]=streams;
    if(streams.length!==2||v.codec_name!=='h264'||a.codec_name!=='aac'||v.width!==spec.width||v.height!==spec.height||
        Number(v.nb_frames)!==Math.round(spec.duration*30)||a.channels!==1||Number(a.sample_rate)!==rate||
        streams.some(s=>!(Math.abs(+s.duration-spec.duration)<0.035&&Math.abs(+s.start_time)<0.035)))
      throw error('O MP4 não passou na conferência de imagem, narração e duração.');
    signal?.throwIfAborted();
    return await fs.readFile(file);
  }finally{await fs.rm(dir,{recursive:true,force:true})}
}

// No Vórtex as cenas já estão prontas. Ancorar cada frase no tempo editado,
// usando o silêncio disponível antes de ajustar levemente a cadência da voz.
async function dub(track,anchors,duration,dir,signal){
  const parts=phrases(track,anchors.length);
  if(parts.at(-1).to>600)throw lengthError();
  const count=await decode(track,dir,signal,600);
  const segments=parts.map(({from,to},i)=>{
    const {start,end}=anchors[i];
    const next=anchors[i+1]?.start??duration;
    const gap=Math.max(0,next-end);
    const room=end-start+Math.min(0.14,Math.max(0,gap-0.06));
    if(i===parts.length-1)to=Math.min(to,count/rate);
    const span=to-from;
    // Conservar o tom e nunca acelerar além de 12%. Uma fala mais curta
    // pode terminar antes, sem esticar suas sílabas nem atrasar a próxima.
    const tempo=span<=room?1:span/Math.max(0.01,room-0.025);
    if(tempo>1.12)throw lengthError('Encurte a frase '+(i+1)+' ou mantenha uma pausa maior.');
    const left=Math.min(0.035,(from-(parts[i-1]?.to||0))/2,start,i?(start-anchors[i-1].end)/4:start);
    const right=Math.min(0.055,((parts[i+1]?.from??(count/rate))-to)/2,
      Math.max(0,next-start-span/tempo-(anchors[i+1]?0.04:0)));
    const srcStart=Math.max(0,samples(from-Math.max(0,left)));
    return {from:srcStart,to:Math.min(count,samples(to+Math.max(0,right))),
      at:Math.max(0,samples(start-(from-srcStart/rate)/tempo)),tempo};
  });
  for(const [i,s] of segments.entries())s.until=segments[i+1]?.at??samples(duration);
  return assemble(dir,signal,segments,duration);
}

module.exports={sync,mux,dub};
