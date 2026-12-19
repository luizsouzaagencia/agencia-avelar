'use strict';

// Exclusivo do servidor local. O painel envia o próprio vídeo e intervalos a
// remover. Nomes de arquivo, executáveis e opções nunca vêm do navegador.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {pipeline} = require('node:stream/promises');

const bin = path.join(os.homedir(),'Library','Application Support','Orbita','Motion','bin');
const maxInput = 200*1024*1024;
const maxOutput = 320*1024*1024;
const maxSeconds = 600;
const videoCodecs = ['h264','hevc','vp8','vp9'];
const audioCodecs = ['aac','opus','vorbis','mp3','pcm_s16le','pcm_s24le','pcm_f32le'];
const problem = (status,message) => Object.assign(new Error(message),{status});
const invalid = () => problem(422,'O vídeo precisa ter imagem e áudio compatíveis. Confira o original ou use o navegador.');

function readCuts(header,allowEmpty=false){
  const bad = () => problem(400,'Confira os intervalos de corte no vídeo original.');
  let list;
  try { list=JSON.parse(header); } catch { throw bad(); }
  if(!Array.isArray(list)||(!list.length&&!allowEmpty)||list.length>120)throw bad();
  let previous=0;
  return list.map(item=>{
    if(!Number.isFinite(item?.start)||!Number.isFinite(item.end)||Object.keys(item).length!==2)throw bad();
    // Converter para milissegundos por dentro de cada pausa, preservando a fala.
    const start=Math.ceil(item.start*1000-1e-9),end=Math.floor(item.end*1000+1e-9);
    if(start<previous+10||end<=start||end>=maxSeconds*1000)throw bad();
    previous=end;
    return {start,end};
  });
}

function run(executable,args,dir,signal,timeout){
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const child=spawn(process.platform==='win32'?require('./capcut-media-io.cjs').executable(executable==='ffprobe'):path.join(bin,executable),args,{
      cwd:dir,windowsHide:true,env:{TMPDIR:dir,SystemRoot:process.env.SystemRoot},stdio:['ignore','pipe','ignore'],shell:false
    });
    let error,output='';
    function stop(reason){
      error ||= reason;
      child.kill('SIGKILL');
    }
    const abort=()=>stop(signal.reason);
    const timer=setTimeout(()=>stop(problem(504,'O vídeo excedeu o tempo de exportação neste Mac.')),timeout);
    signal.addEventListener('abort',abort,{once:true});
    child.stdout.setEncoding('utf8');
    child.stdout.on('data',chunk=>{
      if(output.length+chunk.length>65536)stop(invalid());
      else output+=chunk;
    });
    child.on('error',()=>{ error=problem(503,'Use “Preparar vídeo” no Mac para ativar a exportação local.'); });
    // Esperar também o fechamento dos descritores antes de remover os arquivos.
    child.on('close',code=>{
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
      if(error||code!==0)reject(error||invalid());
      else resolve(output);
    });
  });
}

async function identify(file){
  const fd=await fs.promises.open(file,'r');
  try{
    const bytes=Buffer.alloc(12);
    if((await fd.read(bytes)).bytesRead!==12)throw invalid();
    if(bytes.readUInt32BE(0)===0x1a45dfa3)return 'matroska';
    if(['ftyp','moov','mdat','wide','free'].includes(bytes.toString('latin1',4,8)))return 'mov';
    throw problem(415,'Escolha um arquivo MP4, MOV ou WebM.');
  }finally{await fd.close()}
}

// Forçar o contêiner, desativar referências externas do MOV e não permitir
// playlists, protocolos de rede ou seleção de codecs pelo conteúdo de texto.
function input(format,file){
  return ['-v','error','-max_alloc','134217728','-max_pixels','8294400','-max_streams','8',
    '-threads','2','-protocol_whitelist','file','-codec_whitelist',[...videoCodecs,...audioCodecs].join(','),
    '-f',format,...(format==='mov'?['-enable_drefs','0','-use_absolute_path','0']:[]),'-i',file];
}

async function probe(file,format,dir,signal){
  const data=await run('ffprobe',[...input(format,file),'-show_entries',
    'format=duration:stream=codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate,channels,sample_rate,duration,start_time,color_transfer,pix_fmt:stream_disposition=attached_pic',
    '-of','json'],dir,signal,15000);
  const info=JSON.parse(data);
  const videos=info.streams?.filter(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
  const audios=info.streams?.filter(s=>s.codec_type==='audio');
  if(videos?.length!==1||audios?.length!==1)throw invalid();
  return {video:videos[0],audio:audios[0],duration:Number(info.format?.duration)};
}

function sourceRate({video,audio,duration}){
  if(!(duration>0&&duration<=maxSeconds))throw problem(422,'Escolha um vídeo com duração conhecida de até 10 minutos.');
  if(!videoCodecs.includes(video.codec_name)||!audioCodecs.includes(audio.codec_name)||
     !(video.width>=16&&video.height>=16&&video.width<=3840&&video.height<=3840&&video.width*video.height<=8294400)||
     ![1,2].includes(audio.channels)||!(audio.sample_rate>=8000&&audio.sample_rate<=192000))throw invalid();
  if(['smpte2084','arib-std-b67'].includes(video.color_transfer))
    throw problem(422,'A exportação local usa SDR. Converta o original HDR para SDR para preservar as cores.');
  for(const rate of [video.avg_frame_rate,video.r_frame_rate]){
    if(!/^\d{1,8}\/\d{1,8}$/.test(rate))continue;
    const [num,den]=rate.split('/').map(Number);
    if(!(num>0&&den>0))continue;
    if(num/den>60.1)throw problem(422,'A exportação local aceita vídeos de até 60 quadros por segundo.');
    // Manter inclusive as cadências fracionárias (23,976 / 29,97 / 59,94).
    if(num/den>=23.9&&num<=65535)return {rate,fps:num/den};
    return {rate:'30',fps:30};
  }
  throw invalid();
}

// Orçamento por duração, já com folga para áudio, índice e buffer. Assim um
// vídeo longo não esbarra em -fs no fim e um clipe 4K não fica limitado à
// mesma taxa de dados de um vídeo pequeno.
function encoding({video},{expected}){
  const big=video.width*video.height>1920*1080;
  const available=Math.floor((maxOutput*8*0.95/(expected+2)-192000)/1000);
  const kbps=Math.min(available,big?72000:30000);
  return ['-c:v','libx264','-preset','veryfast','-crf','17','-threads:v','2',
    '-x264-params',big?'rc-lookahead=5:sync-lookahead=0':'rc-lookahead=10:sync-lookahead=0',
    '-maxrate',kbps+'k','-bufsize',2*kbps+'k','-c:a','aac','-b:a','192k','-threads:a','1'];
}

// A árvore balanceada testa apenas um ramo por quadro, mesmo com 120 pausas.
// Todos os números abaixo derivam de inteiros validados, nunca de texto livre.
function selectKept(ranges){
  if(!ranges.length)return '1';
  const mid=ranges.length>>1;
  const {start,end}=ranges[mid];
  return 'if(lt(n,'+start+'),'+selectKept(ranges.slice(0,mid))+',if(lt(n,'+end+'),0,'+selectKept(ranges.slice(mid+1))+'))';
}

function nearestJoin(joins,clock){
  if(joins.length===1)return String(joins[0]);
  const mid=joins.length>>1;
  return 'if(lt('+clock+','+(joins[mid-1]+joins[mid])/2+'),'+nearestJoin(joins.slice(0,mid),clock)+','+nearestJoin(joins.slice(mid),clock)+')';
}

function timeline(cuts,duration,{rate,fps}){
  if(cuts.at(-1)?.end>duration*1000-10)throw problem(422,'Os cortes ultrapassam a duração deste vídeo.');
  let removed=0,removedFrames=0,previous=0;
  const frames=[],joins=[];
  for(const cut of cuts){
    joins.push(cut.start-removed);
    removed+=cut.end-cut.start;
    // Arredondar o total, não cada corte. O erro não acumula entre emendas.
    const target=Math.round(removed*fps/1000);
    const start=Math.max(previous,Math.round(cut.start*fps/1000));
    const end=start+target-removedFrames;
    if(end>start)frames.push({start,end});
    previous=end;
    removedFrames=target;
  }
  const expected=duration-removed/1000;
  if(expected<0.2)throw problem(422,'Mantenha pelo menos 0,2 segundo de vídeo.');
  const video=['fps='+rate+':start_time=0',"select='"+selectKept(frames)+"'",'setpts=N',
    'tpad=stop_mode=clone:stop=2','trim=end_frame='+Math.round(expected*fps),
    'pad=ceil(iw/2)*2:ceil(ih/2)*2','format=yuv420p'].join(',');
  // Um único fluxo evita duplicar o vídeo inteiro a cada trecho. A 48 kHz,
  // 48 amostras são 1 ms. Remontar em blocos de 10 ms e aplicar uma rampa
  // de 4 ms por amostra só nas emendas, sem comprimir ou renormalizar a voz.
  if(!joins.length)return {video,expected,fps};
  const distance='abs(t*1000-'+nearestJoin(joins,'t*1000')+')';
  const blockDistance='abs(t*1000+5-'+nearestJoin(joins,'t*1000+5')+')';
  const audio=['aresample=48000:async=1:first_pts=0','asetnsamples=n=48:p=0',
    "aselect='"+selectKept(cuts)+"'",'asetpts=N/SR/TB','asetnsamples=n=480:p=0',
    "aeval=exprs='val(ch)*sin(PI/2*min(1,"+distance+"/4))':c=same:enable='lte("+blockDistance+",9.1)'",
    'atrim=end_sample='+Math.round(expected*48000)].join(',');
  return {video,audio,expected,fps};
}

function verifyOutput({video,audio,duration},{expected,fps},source){
  const tolerance=1/fps+0.002;
  const dimensions=v=>[v.width+v.width%2,v.height+v.height%2].sort().join('x');
  const durations=[duration,Number(video.duration),Number(audio.duration)];
  if(video.codec_name!=='h264'||video.pix_fmt!=='yuv420p'||audio.codec_name!=='aac'||
      Number(audio.sample_rate)!==48000||audio.channels!==source.audio.channels||dimensions(video)!==dimensions(source.video)||
      durations.some(s=>!Number.isFinite(s)||Math.abs(s-expected)>tolerance)||
      Math.max(...durations)-Math.min(...durations)>tolerance||
      [video,audio].some(s=>!(Math.abs(Number(s.start_time))<tolerance)))
    throw problem(422,'O resultado não passou na conferência de imagem, áudio e duração. O original foi preservado.');
}

function narrationAnchors({track,words,lines},cuts,duration){
  const bad=()=>problem(422,'A narração não corresponde à transcrição deste vídeo.');
  if(!Array.isArray(words)||!words.length||words.length>10000||!Array.isArray(lines)||
     lines.length>120||lines.length!==track?.times?.length)throw bad();
  const anchors=[];
  let previous=0,index=0,removed=0;
  for(const word of words){
    if(!Number.isFinite(word?.t)||!Number.isFinite(word.f)||word.t<previous||word.f<=word.t||
       word.f>duration+0.001||typeof word.w!=='string'||!word.w.trim())throw bad();
    while(index<cuts.length&&cuts[index].end<=word.t*1000+1e-6){
      const cut=cuts[index++];
      removed+=(cut.end-cut.start)/1000;
    }
    if(cuts[index]?.start<word.f*1000-1e-6)throw problem(422,'Um dos cortes atingiria uma palavra da narração.');
    if(!anchors.length||word.t-previous>=0.45-1e-6)
      anchors.push({start:word.t-removed,text:[]});
    anchors.at(-1).end=word.f-removed;
    anchors.at(-1).text.push(word.w);
    previous=word.f;
  }
  const normalize=s=>s.normalize('NFC').trim().replace(/\s+/gu,' ');
  if(anchors.length!==lines.length||anchors.some((a,i)=>typeof lines[i]!=='string'||
     normalize(a.text.join(' '))!==normalize(lines[i])))throw bad();
  return anchors;
}

async function exportVideo(req,res,signal,verifySession,dub){
  const size=Number(req.headers['content-length']);
  if(!Number.isSafeInteger(size)||size<=0)throw problem(411,'Envie o vídeo original com tamanho conhecido.');
  if(size>maxInput)throw problem(413,'A exportação local aceita arquivos de até 200 MB.');
  if(req.headers['content-encoding']||!['application/octet-stream','video/mp4','video/quicktime','video/webm'].includes(req.headers['content-type']))
    throw problem(415,'Envie os bytes do vídeo original, sem compressão.');
  const requested=req.headers['x-orbita-dub'];
  if((requested!==undefined||dub)&&(!dub||requested!==dub.id||!/^([a-f0-9]{8})-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(requested)))
    throw problem(422,'Não foi possível confirmar a narração selecionada para este vídeo.');
  const cuts=readCuts(req.headers['x-orbita-cuts'],Boolean(dub));
  const dir=await fs.promises.mkdtemp(path.join(os.tmpdir(),'orbita-vortex-render-'));
  try{
    await fs.promises.chmod(dir,0o700);
    const src=path.join(dir,'original'),out=path.join(dir,'vortex.mp4');
    await pipeline(req,fs.createWriteStream(src,{flags:'wx',mode:0o600}),{signal});
    if((await fs.promises.stat(src)).size!==size)throw invalid();
    verifySession();
    const format=await identify(src);
    const source=await probe(src,format,dir,signal);
    const plan=timeline(cuts,source.duration,sourceRate(source));
    const voice=dub&&await require('./motion-sound.cjs').dub(dub.track,
      narrationAnchors(dub,cuts,source.duration),plan.expected,dir,signal);
    verifySession();
    await run('ffmpeg',['-nostdin','-n','-xerror','-filter_threads','1','-timelimit','540',
      ...input(format,src),...(voice?voice.input:[]),'-map','0:V:0','-map',voice?'1:a:0':'0:a:0',
      '-map_metadata','-1','-map_chapters','-1','-vf',plan.video,'-af',voice?voice.filter:plan.audio,
      '-vsync','0',...encoding(source,plan),
      '-movflags','+faststart','-max_muxing_queue_size','256','-fs',String(maxOutput),'-f','mp4',out],dir,signal,300000);
    const {size:bytes}=await fs.promises.stat(out);
    if(!bytes||bytes>=maxOutput)throw problem(422,'O vídeo exportado excedeu o tamanho permitido.');
    verifyOutput(await probe(out,'mov',dir,signal),plan,voice?{...source,audio:{channels:1}}:source);
    verifySession();
    signal.throwIfAborted();
    res.writeHead(200,{'Content-Type':'video/mp4','Content-Length':bytes,
      ...(voice?{'X-Orbita-Dub':dub.id}:{}),
      'Content-Disposition':'attachment; filename="orbita-vortex.mp4"','Cross-Origin-Resource-Policy':'same-origin'});
    await pipeline(fs.createReadStream(out),res,{signal});
  }catch(error){
    if(signal.aborted)throw problem(499,'Exportação cancelada.');
    throw error;
  }finally{
    await fs.promises.rm(dir,{recursive:true,force:true});
  }
}

module.exports={exportVideo};
