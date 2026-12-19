'use strict';

const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {pipeline}=require('node:stream/promises');
const {createHash}=require('node:crypto');
const {spawn}=require('node:child_process');
const {bad}=require('./capcut-timeline.cjs');
const bin=path.join(os.homedir(),'Library','Application Support','Orbita','Motion','bin');
function executable(probe){
  const name=probe?'ffprobe':'ffmpeg';
  if(process.platform!=='win32')return path.join(bin,name);
  for(const folder of process.env.PATH.split(';')){
    if(!path.isAbsolute(folder))continue;
    const candidate=path.join(folder,name+'.exe');
    if(require('node:fs').existsSync(candidate))return candidate;
  }
  throw bad('Instale FFmpeg e FFprobe no PATH do Windows.');
}
const maxBytes=512*1024*1024;
const video=['h264','hevc','vp8','vp9'],audio=['aac','opus','vorbis','mp3','mp3float','pcm_s16le','pcm_s24le','pcm_f32le'];
const image=['png','mjpeg'];
function run({dir,signal},args,{probe=false,timeout=420000,binary=false,max=2097152}={}){
  signal?.throwIfAborted();
  const init=probe?['-v','error']:['-nostdin','-nostats','-hide_banner','-xerror','-n',
    '-filter_threads','2','-filter_complex_threads','2',...(process.platform==='win32'?[]:['-timelimit','720'])];
  return new Promise((resolve,reject)=>{
    const child=spawn(executable(probe),[...init,'-max_alloc','134217728',...args],
      {cwd:dir,shell:false,windowsHide:true,env:{TMPDIR:dir,SystemRoot:process.env.SystemRoot},stdio:['ignore','pipe','pipe']});
    let error,log='',size=0;
    const chunks=[];
    const stop=e=>{error ||= e;child.kill('SIGKILL')};
    const abort=()=>stop(signal.reason);
    const timer=setTimeout(()=>stop(bad('A montagem excedeu o tempo local. Reduza a duração ou a resolução.')),timeout);
    signal?.addEventListener('abort',abort,{once:true});
    child.on('error',()=>{error=bad('Instale o mecanismo local pelo “Preparar vídeo.command”.')});
    child.stdout.on('data',chunk=>{
      size+=chunk.length;
      if(size>max)return stop(bad('O arquivo ultrapassa o limite de análise.'));
      chunks.push(chunk);
    });
    child.stderr.on('data',chunk=>{log=(log+chunk).slice(-262144)});
    child.once('close',code=>{
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
      if(error)return reject(error);
      if(code){
        const failure=bad('Falha ao '+(probe?'identificar':'processar')+' a mídia. Verifique se ela está íntegra e em formato compatível.');
        Object.defineProperty(failure,'diagnostic',{value:log.slice(-1800)});
        return reject(failure);
      }
      resolve(binary?Buffer.concat(chunks):probe?Buffer.concat(chunks).toString('utf8'):log);
    });
  });
}
function formatOf(buf){
  if(buf.length>12){
    if(buf.readUInt32BE(0)===0x1a45dfa3)return 'matroska';
    if(['ftyp','moov','mdat','wide','free'].includes(buf.toString('latin1',4,8)))return 'mov';
    if(buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WAVE')return 'wav';
    if(buf.toString('hex',0,8)==='89504e470d0a1a0a')return 'png_pipe';
    if(buf.readUInt16BE(0)===0xffd8)return 'jpeg_pipe';
    if(buf.toString('ascii',0,3)==='ID3'||(buf.readUInt16BE(0)&0xffe0)===0xffe0)return 'mp3';
  }
  throw bad('Use MP4, MOV, WebM, PNG, JPEG, WAV ou MP3.');
}
function input(file,format='mov',extra=[]){
  return ['-threads','2','-max_streams','8','-max_pixels','16777216','-protocol_whitelist','file',
    '-codec_whitelist',[...video,...audio,...image].join(','),'-f',format,
    ...(format==='mov'?['-enable_drefs','0','-use_absolute_path','0']:[]),...extra,'-i',file];
}
async function probe(ctx,file,format='mov'){
  const result=await run(ctx,[...input(file,format),'-show_entries',
    'format=duration:stream=codec_type,codec_name,width,height,color_space,color_transfer,sample_aspect_ratio,avg_frame_rate,r_frame_rate,duration,channels,sample_rate,start_time,nb_frames,pix_fmt:stream_disposition=attached_pic:stream_tags=rotate',
    '-of','json'],{probe:true,timeout:20000,max:65536});
  const info=JSON.parse(result);
  const videos=info.streams?.filter(s=>s.codec_type==='video'&&!s.disposition?.attached_pic)||[];
  const audios=info.streams?.filter(s=>s.codec_type==='audio')||[];
  const v=videos[0],a=audios[0],still=format.endsWith('_pipe');
  const duration=still?0:Number(v?.duration||info.format?.duration||a?.duration);
  const [num,den]=String(v?.avg_frame_rate).split('/').map(Number);
  if(videos.length>1||audios.length>1||(!v&&!a)||(!still&&!(duration>0&&duration<=1800))||
     (v&&(!((still?image:video).includes(v.codec_name))||v.width<8||v.height<8||v.width*v.height>(still?16777216:8294400)||
       ['smpte2084','arib-std-b67'].includes(v.color_transfer)||(!still&&!(num/den>=1&&num/den<=120))))||
     (a&&(!audio.includes(a.codec_name)||![1,2].includes(a.channels)||!(a.sample_rate>=8000&&a.sample_rate<=192000))))
    throw bad('Use mídia SDR com uma imagem, vídeo de até 4K ou áudio mono/estéreo, até 30 minutos.');
  const turn=Math.abs(v?.tags?.rotate)%180===90;
  return {file,format,duration,still,video:v,audio:a,width:(turn?v.height:v?.width)||0,height:(turn?v.width:v?.height)||0};
}

// O diretório raiz é estabelecido pelo serviço local. Todos os demais nomes
// fornecidos ao FFmpeg são internos e relativos ao espaço privado da tarefa.
async function stage(ctx,relative){
  if(typeof relative!=='string'||!relative||relative.length>512||path.isAbsolute(relative)||/[\\:\0\r\n]/.test(relative))
    throw bad('Use somente um arquivo do projeto autorizado.');
  if(ctx.assets.has(relative))return ctx.assets.get(relative);
  const parts=relative.split('/');
  let name=ctx.root;
  for(const part of parts){
    if(!part||part.startsWith('.'))throw bad('Caminho de mídia inválido.');
    name=path.join(name,part);
    if((await fs.lstat(name)).isSymbolicLink())throw bad('Não são permitidos atalhos ou links simbólicos.');
  }
  if(await fs.realpath(name)!==name)throw bad('O caminho saiu do projeto autorizado.');
  const fd=await fs.open(name,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  const file='material-'+ctx.assets.size;
  const dest=path.join(ctx.dir,file);
  let hash,format;
  try{
    const stat=await fd.stat();
    if(!stat.isFile()||stat.nlink!==1||!stat.size||stat.size>maxBytes||ctx.bytes+stat.size>2*maxBytes)
      throw bad('Cada mídia deve ter até 512 MB. Use apenas arquivos locais do projeto, até 1 GB ao todo.');
    const buf=Buffer.alloc(16);
    await fd.read(buf,0,buf.length,0);
    format=formatOf(buf);
    const extensions={mov:['.mp4','.mov'],matroska:['.webm'],mp3:['.mp3'],wav:['.wav'],jpeg_pipe:['.jpg','.jpeg'],png_pipe:['.png']};
    if(!extensions[format].includes(path.extname(relative).toLowerCase()))
      throw bad('A extensão não corresponde ao conteúdo do material.');
    const stream=fd.createReadStream({start:0,end:stat.size-1,autoClose:false});
    const h=createHash('sha256');
    const out=await fs.open(dest,'wx',0o600);
    stream.on('data',chunk=>h.update(chunk));
    try{await pipeline(stream,out.createWriteStream(),{signal:ctx.signal})}finally{await out.close()}
    const updated=await fd.stat();
    if(Math.abs(stat.mtimeMs-updated.mtimeMs)>0.001||stat.size!==(await fs.stat(dest)).size)throw bad('Aguarde a cópia do material terminar.');
    hash=h.digest('hex');ctx.bytes+=stat.size;
  }finally{await fd.close()}
  const info={...await probe(ctx,file,format),relative,hash};
  ctx.assets.set(relative,info);
  return info;
}
async function context(root,signal){
  if(typeof root!=='string'||!path.isAbsolute(root)||(await fs.lstat(root)).isSymbolicLink())
    throw bad('Diretório de projeto inválido.');
  const real=await fs.realpath(root);
  if(real==='/'||real===os.homedir())throw bad('Use uma pasta exclusiva do projeto.');
  signal?.throwIfAborted();
  const dir=await fs.mkdtemp(path.join(real,'.orbita-edicao-'));
  return {dir,root:real,assets:new Map(),bytes:0,signal};
}
module.exports={executable,run,input,probe,stage,context,maxBytes};
