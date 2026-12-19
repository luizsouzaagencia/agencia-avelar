'use strict';
// Integração opcional com whisper.cpp local. Não inicia instalações, downloads,
// comandos do usuário ou busca de executáveis em diretórios de trabalho.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const {context,run,stage,input}=require('./capcut-media-io.cjs');
const {bad,text}=require('./capcut-timeline.cjs');
const vortex=require('./vortex.cjs');
const root=path.join(os.homedir(),'Library','Application Support','Orbita','Motion');
function local(file,mode){
  try{
    const stat=fs.statSync(file);
    if(!stat.isFile()||!stat.size||(stat.mode&2)||![0,process.getuid()].includes(stat.uid))return false;
    fs.accessSync(file,mode);
    return true;
  }catch{return false}
}
function detection(){
  if(process.platform==='win32')return require('../../windows/whisper.cjs')();
  const cli=[path.join(root,'bin','whisper-cli'),'/opt/homebrew/bin/whisper-cli','/usr/local/bin/whisper-cli']
    .find(f=>local(f,fs.constants.X_OK));
  const model=['small','base','medium','tiny','large-v3'].map(name=>path.join(root,'models','ggml-'+name+'.bin'))
    .find(f=>local(f,fs.constants.R_OK));
  return cli&&model?{cli,model}:null;
}
const available=()=>!!detection();
function wordsFromWhisper(data,duration){
  const fail=()=>bad('Não consegui confirmar a transcrição por palavra. Confira a voz ou anexe o JSON com os tempos.');
  if(!(duration>0&&Number.isFinite(duration))||!Array.isArray(data?.transcription)||!data.transcription.length||data.transcription.length>10000)throw fail();
  const result=[],pending=[];
  let sharedStart,estimatedCount=0;
  for(const row of data.transcription){
    const w=text(row?.text),start=row?.offsets?.from,end=row?.offsets?.to;
    if(!w)continue;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||w.length>128||/\s/u.test(w))throw fail();
    const t=start/1000,f=Math.min(duration,end/1000);
    if(t>duration||pending.length&&start!==sharedStart)throw fail();
    if(/^[\p{P}…]+$/u.test(w)){
      if(!result.length||pending.length||t<result.at(-1).t||result.at(-1).w.length+w.length>128)throw fail();
      result.at(-1).w+=w;
      result.at(-1).f=Math.max(f,result.at(-1).f);
      continue;
    }
    if(t<(result.at(-1)?.f||0)||t>=duration)throw fail();
    // O Whisper às vezes localiza o início de um grupo ("Na caneca"),
    // mas só o último item tem duração. Nunca descarte a palavra nem use
    // uma pausa vizinha para preencher o tempo. Divida só o trecho comum.
    if(start===end){
      sharedStart=start;
      pending.push(w);
      continue;
    }
    if(!pending.length){result.push({w,t,f});continue}
    pending.push(w);
    estimatedCount+=pending.length;
    const weights=pending.map(word=>Math.max(1,word.replace(/\p{P}/gu,'').length));
    const total=weights.reduce((a,b)=>a+b,0);
    let from=t,offset=0;
    for(const [index,word] of pending.entries()){
      offset+=weights[index];
      const to=offset===total?f:Math.round(start+(f*1000-start)*offset/total)/1000;
      if(to-from<.009999)throw fail();
      result.push({w:word,t:from,f:to});
      from=to;
    }
    pending.length=0;
  }
  if(!result.length||pending.length)throw fail();
  // Não altere o contrato JSON de palavras que o Vórtex recebe.
  Object.defineProperties(result,{approximate:{value:true},estimatedCount:{value:estimatedCount}});
  return result;
}
async function prepareWav(ctx,file){
  const source=await stage(ctx,file);
  if(!source.audio||source.duration>300)throw bad('Transcreva um arquivo com áudio de até 5 minutos.');
  await run(ctx,[...input(source.file,source.format),'-map','0:a:0','-vn','-t','300','-af','aresample=16000:async=1:first_pts=0',
    '-ar','16000','-ac','1','-c:a','pcm_s16le','transcrever.wav']);
  return source.duration;
}
function safeCuts(words,duration,pace,metadata){
  const plan=vortex.analyze([{name:'fala.json',text:JSON.stringify(words)}],
    {duration,maxChars:4194304,message:pace==='fast'?'ritmo rápido':'ritmo natural'});
  if(!plan)throw bad('Confira a transcrição antes de reduzir as pausas.');
  const silence=[];
  let start;
  for(const line of metadata.split(/\r?\n/)){
    const hit=line.match(/^lavfi\.silence_(start|end)=(\d+(?:\.\d+)?)$/);
    if(!hit)continue;
    const at=Number(hit[2]);
    if(!Number.isFinite(at))return [];
    if(hit[1]==='start'){
      if(start!==undefined||at<(silence.at(-1)?.end??0))return [];
      start=at;
    }else{
      if(start===undefined||at<=start)return [];
      silence.push({start,end:at});
      start=undefined;
    }
  }
  // Nunca ampliar um corte para encontrar um silêncio. Conservar uma
  // margem audível dos dois lados e não cortar em silêncio inconclusivo.
  return plan.remove.filter(c=>silence.some(s=>c.start>=s.start+.060&&c.end<=s.end-.060));
}
async function transcribe({dir,file,language='pt-BR',pace='soft',signal}){
  signal?.throwIfAborted();
  const config=detection();
  if(!config)throw Object.assign(bad('O Whisper local precisa do whisper-cli e de um modelo multilíngue em Motion/models. Anexe o JSON da fala para continuar sem ele.'),{status:503});
  const lang=String(language).split('-')[0].toLowerCase();
  if(!['pt','es','en','fr','it','de','auto'].includes(lang))throw bad('Idioma não compatível com esta transcrição.');
  const ctx=await context(dir,signal);
  try{
    const duration=await prepareWav(ctx,file);
    signal?.throwIfAborted();
    await new Promise((resolve,reject)=>{
      const args=['-m',config.model,'-f','transcrever.wav','-l',lang,'-t','3','-ml','1','-sow','-oj','-of','fala','-np'];
      const child=spawn(config.cli,args,{cwd:ctx.dir,stdio:'ignore',shell:false,env:{TMPDIR:ctx.dir}});
      let failure;
      const stop=reason=>{failure ||=reason;child.kill('SIGKILL')};
      const abort=()=>stop(signal.reason);
      const timer=setTimeout(()=>stop(bad('A transcrição atingiu o limite de 10 minutos.')),600000);
      signal?.addEventListener('abort',abort,{once:true});
      child.on('error',()=>stop(bad('Falha ao iniciar o Whisper local.')));
      child.once('close',code=>{
        clearTimeout(timer);signal?.removeEventListener('abort',abort);
        if(failure||code!==0)reject(failure||bad('O Whisper local não concluiu a transcrição.'));
        else resolve();
      });
    });
    signal?.throwIfAborted();
    const output=path.join(ctx.dir,'fala.json'),stat=await fs.promises.lstat(output);
    if(!stat.isFile()||stat.size>8388608)throw bad('Resultado de transcrição inválido.');
    const words=wordsFromWhisper(JSON.parse(await fs.promises.readFile(output,'utf8')),duration);
    // Leia ambos os canais do original, antes da conversão para mono.
    // Elimine metadados da fonte e leia só os eventos gerados pelo filtro.
    const source=await stage(ctx,file);
    const metadata=await run(ctx,[...input(source.file,source.format),'-map','0:a:0','-vn','-t','300',
      '-af','aresample=48000:async=1:first_pts=0,ametadata=mode=delete,silencedetect=noise=-50dB:d=0.32,ametadata=mode=print:file=-',
      '-f','null','-'],{binary:true,max:262144});
    Object.defineProperty(words,'safeCuts',{value:safeCuts(words,duration,pace,metadata.toString('utf8'))});
    return words;
  }finally{await fs.promises.rm(ctx.dir,{recursive:true,force:true})}
}
module.exports={available,transcribe,wordsFromWhisper,prepareWav,safeCuts};
