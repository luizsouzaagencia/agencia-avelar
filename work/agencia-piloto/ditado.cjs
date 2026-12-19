'use strict';
// Ditado do chat. O navegador envia PCM, nunca caminhos, URLs ou argumentos.
// A voz entra por stdin. Só a transcrição sai do processo, por stdout.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const childProcess=require('node:child_process');
const hz=16000,maxBytes=180*hz*2;
let busy=false;

function problem(status,message){return Object.assign(new Error(message),{status})}
const quiet=()=>problem(422,'Não ouvi sua fala. Confira o microfone e grave novamente.');
function config(){
  if(process.platform==='win32')return require('../../windows/whisper.cjs')();
  const root=path.join(os.homedir(),'Library','Application Support','Orbita','Motion');
  const usable=(file,mode)=>{
    try{
      const s=fs.statSync(file);
      if(!s.isFile()||!s.size||(s.mode&0o022)||![0,process.getuid()].includes(s.uid))return false;
      fs.accessSync(file,mode);
      return true;
    }catch{return false}
  };
  const cli=[path.join(root,'bin','whisper-cli'),'/opt/homebrew/bin/whisper-cli','/usr/local/bin/whisper-cli']
    .find(file=>usable(file,fs.constants.X_OK));
  const model=['small','base','medium','tiny','large-v3'].map(id=>path.join(root,'models','ggml-'+id+'.bin'))
    .find(file=>usable(file,fs.constants.R_OK));
  return cli&&model?{cli,model}:null;
}
const available=()=>!!config()||installed();

function pcmFrom(audio){
  const invalid=()=>problem(400,'A gravação chegou incompleta. Grave novamente.');
  if(typeof audio!=='string'||!audio.length||audio.length%4)throw invalid();
  if(audio.length>maxBytes*4/3)throw problem(413,'Cada gravação pode ter até 3 minutos.');
  const bytes=Buffer.from(audio,'base64');
  if(bytes.length%2||bytes.toString('base64')!==audio||
    (bytes.toString('latin1',0,4)==='RIFF'&&bytes.toString('latin1',8,12)==='WAVE'))throw invalid();
  if(bytes.length<hz/2)throw problem(422,'O áudio ficou curto. Grave a frase novamente.');
  // Desconsidere silêncio, offset contínuo e um estalo isolado. Preserve
  // meio segundo nas extremidades para incluir fonemas pouco audíveis.
  const frame=hz/50;
  let first=-1,end=0,active=0;
  for(let start=0;start+frame*2<=bytes.length;start+=frame*2){
    let sum=0,squares=0;
    for(let j=start;j<start+frame*2;j+=2){
      const n=bytes.readInt16LE(j);
      sum+=n;squares+=n*n;
    }
    if(squares/frame-(sum/frame)**2<40**2)continue;
    if(first<0)first=start;
    end=start+frame*2;active++;
  }
  if(active<5)throw quiet();
  return bytes.subarray(Math.max(0,first-hz),end+hz);
}
function header(size){
  const h=Buffer.alloc(44);
  h.write('RIFF');h.writeUInt32LE(36+size,4);h.write('WAVEfmt ',8);
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);
  h.writeUInt32LE(hz,24);h.writeUInt32LE(hz*2,28);h.writeUInt16LE(2,32);
  h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(size,40);
  return h;
}
function recognize({cli,model},dir,pcm,signal){
  const fail=()=>problem(502,'O Whisper deste Mac não conseguiu transcrever. Tente novamente.');
  return new Promise((resolve,reject)=>{
    // Whisper encoder positions span 20 ms (640 bytes of mono PCM16 at 16 kHz).
    // Include all samples plus at least 2.56 s of context. Leave long utterances
    // on the model's full window and keep beam search, language and model intact.
    const small=pcm.length<20*hz*2;
    const nCtx=Math.max(512,Math.ceil((pcm.length/640+128)/64)*64);
    const threads=small?Math.min(6,os.availableParallelism()):3;
    const args=['-m',model,'-l','pt','-t',String(threads),...(small?['-ac',String(nCtx)]:[]),'-np','-nt','-sns','-f','-','-otxt','-of','-'];
    const child=childProcess.spawn(cli,args,{cwd:dir,stdio:['pipe','pipe','ignore'],shell:false,windowsHide:true,env:{TMPDIR:dir,...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{})}});
    let error,size=0;
    const chunks=[];
    const stop=e=>{if(!error){error=e;child.kill('SIGKILL')}};
    const abort=()=>stop(signal.reason);
    const timer=setTimeout(()=>stop(problem(504,'A transcrição demorou demais. Grave em partes menores.')),90000);
    signal?.addEventListener('abort',abort,{once:true});
    child.on('error',()=>{error ||= fail()});
    child.stdin.on('error',()=>stop(fail()));
    child.stdout.on('error',()=>stop(fail()));
    child.stdout.on('data',chunk=>{
      size+=chunk.length;
      if(size>65536)return stop(fail());
      chunks.push(chunk);
    });
    child.once('close',code=>{
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
      if(error||code!==0)return reject(error||fail());
      const result=Buffer.concat(chunks).toString('utf8').replace(/[\s\p{Cc}]+/gu,' ').trim();
      if(!/[\p{L}\p{N}]/u.test(result)||/^\[(?:silêncio|silence|música|music|blank_audio|inaudível)\]$/iu.test(result))return reject(quiet());
      resolve(result);
    });
    child.stdin.write(header(pcm.length));
    child.stdin.end(pcm);
  });
}
// Local only. SpeechTranscriber is optional. Do not send audio to a remote fallback.
let listening,blockedUntil=0;
const tool=path.join(__dirname,'voz-pt');
function installed(){
  if(process.platform!=='darwin'||Date.now()<blockedUntil)return false;
  try{
    const f=fs.lstatSync(tool);
    return f.isFile()&&!!(f.mode&0o100)&&!(f.mode&0o022)&&[0,process.getuid()].includes(f.uid);
  }catch{return false}
}
function prepare(){
  if(listening||!installed())return;
  // Empty, single-use recognizer, waiting for PCM on stdin. No access to the mic.
  const child=childProcess.execFile(tool,[],{timeout:40000,maxBuffer:32768,env:{LANG:'pt_BR.UTF-8'}},(err,out)=>{
    if(listening===item)listening=null;
    if(err?.code===2||err?.code==='ENOEXEC')blockedUntil=Date.now()+60000;
    const t=err?'':out.replace(/[\s\p{Cc}]+/gu,' ').trim();
    item.resolve(/[\p{L}\p{N}]/u.test(t)?t:'');
  });
  const item={child,born:Date.now()};
  item.result=new Promise(resolve=>item.resolve=resolve);
  child.stdin.on('error',()=>{});listening=item;
}
// A variable amount of leading silence changes the native decoder's frame
// boundaries. Keep the original quiet phonemes, align only the outer edges.
// Work on a copy so Whisper still receives the original recording if needed.
function alignSpeech(pcm){
  const margin=hz*2/5; // 200 ms of 16 kHz mono PCM16 at either edge
  let start=0,end=pcm.length;
  while(start<end&&Math.abs(pcm.readInt16LE(start))<50)start+=2;
  while(end>start&&Math.abs(pcm.readInt16LE(end-2))<50)end-=2;
  const size=end-start+2*margin;
  if(start===end||size>28*hz*2)return pcm;
  const audio=Buffer.alloc(size);
  pcm.copy(audio,Math.max(0,margin-start),Math.max(0,start-margin),Math.min(pcm.length,end+margin));
  return audio;
}
async function nativeSpeech(pcm,signal){
  if(pcm.length>28*hz*2||!installed())return '';
  if(listening&&Date.now()-listening.born>36500){listening.child.kill();listening=null}
  prepare();
  const item=listening;listening=null;
  if(!item)return '';
  const stop=()=>item.child.kill('SIGKILL'),timer=setTimeout(stop,2200);
  signal?.addEventListener('abort',stop,{once:true});
  try{item.child.stdin.end(alignSpeech(pcm));return await item.result}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
}
async function transcribe({audio,signal}={}){
  signal?.throwIfAborted();
  if(busy)throw problem(429,'Já há um áudio em transcrição neste Mac. Aguarde a conclusão.');
  const pcm=pcmFrom(audio);

  busy=true;
  let dir;
  try{
    const native=await nativeSpeech(pcm,signal);
    signal?.throwIfAborted();
    if(native)return native;
    const setup=config();
    if(!setup)throw problem(503,'Ative o ditado em português ou instale o Whisper neste Mac.');
    // Mesmo uma versão antiga do CLI que escreva arquivos auxiliares
    // só terá a pasta temporária exclusiva desta chamada como diretório.
    dir=await fs.promises.mkdtemp(path.join(os.tmpdir(),'orbita-ditado-'));
    signal?.throwIfAborted();
    const text=await recognize(setup,dir,pcm,signal);
    signal?.throwIfAborted();
    return text;
  }catch(e){
    signal?.throwIfAborted();
    if(e?.status)throw e;
    throw problem(503,'Não consegui iniciar o ditado neste Mac. Confira o Whisper local.');
  }finally{
    try{if(dir)await fs.promises.rm(dir,{recursive:true,force:true})}
    finally{busy=false}
  }
}
module.exports={transcribe,available,prepare};
