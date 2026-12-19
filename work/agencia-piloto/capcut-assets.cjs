'use strict';
const fs=require('node:fs'),path=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const {Transform,Readable}=require('node:stream');
const vortex=require('./vortex.cjs');
const {context,stage}=require('./capcut-media-io.cjs');
const {bad}=require('./capcut-timeline.cjs');
const video=['.mov','.webm','.mp4'],images=['.jpg','.jpeg','.png'];
const kinds={video,reference:[...video,...images],intro:video,image:images,voice:['.wav','.mp3'],music:['.wav','.mp3'],transcript:['.json'],captions:['.srt']};
const sha=data=>createHash('sha256').update(data).digest('hex');
function mkdir(root,...children){
  let dir=fs.realpathSync(root);
  for(const child of children){
    if(!/^[a-zA-Z0-9_-]+$/.test(child))throw bad('Identificador de pasta inválido.');
    dir=path.join(dir,child);
    try{fs.mkdirSync(dir,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
    if(!fs.lstatSync(dir).isDirectory()||fs.realpathSync(dir)!==dir)throw bad('A pasta do projeto precisa estar neste Mac, sem atalhos.');
  }
  return dir;
}
function local(root,relative){
  const parts=String(relative).split('/');
  for(const piece of parts){
    if(!/^[a-z0-9_][a-z0-9_.-]*$/i.test(piece))throw bad('Arquivo fora do projeto.');
    root=path.join(root,piece);
    const st=fs.lstatSync(root);
    if(st.isSymbolicLink()||st.isFile()&&st.nlink!==1)throw bad('Arquivo vinculado a outra pasta.');
  }
  if(!fs.statSync(root).isFile())throw bad('Arquivo inválido.');
  return root;
}
const flags=fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW;
async function digest(file){
  const h=createHash('sha256');
  for await(const chunk of fs.createReadStream(file,{flags}))h.update(chunk);
  return h.digest('hex');
}
function readText(dir,asset){
  const file=local(dir,asset.file);
  if(fs.statSync(file).size>4194304)throw bad('Texto muito longo.');
  const data=fs.readFileSync(file,{flag:flags});
  if(sha(data)!==asset.sha256)throw bad('A transcrição mudou. Anexe de novo.');
  return new TextDecoder('utf-8',{fatal:true}).decode(data);
}
function parse(text,kind){
  if(kind==='transcript'){
    const words=vortex.words([{name:'tempo.json',text}],{maxChars:4194304});
    if(!words||words.length>6000)throw bad('Use um JSON com uma linha do tempo completa de até 6 mil palavras.');
    return words;
  }
  // Cues are indivisible. Never invent word-level sync from a subtitle interval.
  const clock=s=>{const [h,m,sec,ms]=s.split(/[:,.]/).map(Number);return 3600*h+60*m+sec+ms/1000};
  const rows=text.trim().replace(/\r/g,'').split(/\n[ \t]*\n+/);
  let end=0;
  if(!rows.length||rows.length>2000)throw bad('Revise o SRT.');
  return rows.map(row=>{
    const match=/^(?:\d+\n)?(\d\d:[0-5]\d:[0-5]\d[,.]\d{3})\s*-->\s*(\d\d:[0-5]\d:[0-5]\d[,.]\d{3})[ \t]*\n([\s\S]+)$/.exec(row.trim());
    if(!match)throw bad('Use legendas SRT em UTF-8 com os tempos de início e fim.');
    const t=clock(match[1]),f=clock(match[2]),w=match[3].replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
    if(!w||t<end||f<=t||f>1800)throw bad('As legendas estão vazias, fora de ordem ou sobrepostas.');
    end=f;return {w,t,f};
  });
}
function transcript(dir,assets){
  const item=assets.find(a=>['transcript','captions'].includes(a.kind));
  return item?parse(readText(dir,item),item.kind):[];
}
async function attach(dir,{kind,name,source,verify=()=>{},signal}){
  if(!Object.hasOwn(kinds,kind)||typeof name!=='string'||name.length>220||/[\\/\x00-\x1f\u202a-\u202e]/.test(name))throw bad('Confira o nome e o tipo do material.');
  const ext=path.extname(name).toLowerCase(),id=randomUUID();
  if(!kinds[kind].includes(ext))throw bad('Extensão incompatível com esse material.');
  const max=1048576*(images.includes(ext)?16:video.includes(ext)?250:['voice','music'].includes(kind)?50:4);
  const folder=mkdir(dir,'originais'),file='originais/'+id+ext,dest=path.join(folder,id+ext);
  let size=0;
  const h=createHash('sha256');
  const meter=new Transform({transform(chunk,_,callback){
    size+=chunk.length;
    if(size>max)return callback(bad('O arquivo excede o tamanho permitido.'));
    h.update(chunk);callback(null,chunk);
  }});
  const src=Buffer.isBuffer(source)?Readable.from([source]):source;
  const handle=await fs.promises.open(dest,'wx',0o600);
  try{
    await pipeline(src,meter,handle.createWriteStream(),{signal});
    verify();
    if(!size)throw bad('Arquivo vazio.');
    const item={id,kind,name,file,size,sha256:h.digest('hex')};
    if(['transcript','captions'].includes(kind))transcript(dir,[item]);
    else{
      const ctx=await context(dir,signal);
      try{
        const m=await stage(ctx,file);
        if(m.hash!==item.sha256||(['voice','music'].includes(kind)?!m.audio||m.video:!m.video))throw bad('O conteúdo não corresponde ao tipo escolhido.');
        Object.assign(item,{width:m.width,height:m.height,duration:m.duration,hasAudio:!!m.audio,fps:m.video?.avg_frame_rate,codec:m.video?.codec_name||m.audio?.codec_name});
      }finally{await fs.promises.rm(ctx.dir,{recursive:true,force:true})}
    }
    verify();return item;
  }catch(e){await handle.close().catch(()=>{});await fs.promises.unlink(dest).catch(()=>{});throw e}
}
async function clone(dir,other,items){
  mkdir(dir,'originais');
  for(const a of items){
    const dest=path.join(dir,a.file);
    await fs.promises.copyFile(local(other,a.file),dest,fs.constants.COPYFILE_EXCL|fs.constants.COPYFILE_FICLONE);
    if(await digest(dest)!==a.sha256)throw bad('Uma fonte mudou desde a última revisão. Selecione o arquivo novamente.');
  }
}
async function download(dir,p,relative,res,verify=()=>{}){
  const entry=p.results.find(r=>Object.values(r.files).includes(relative));
  if(typeof relative!=='string'||!entry)throw bad('Selecione uma exportação deste projeto.');
  const file=local(dir,relative),ext=path.extname(file);
  const type={'.mp4':'video/mp4','.jpg':'image/jpeg','.wav':'audio/wav','.srt':'application/x-subrip','.json':'application/json'}[ext]||'application/octet-stream';
  const role=Object.keys(entry.files).find(k=>entry.files[k]===relative);
  if(await digest(file)!==entry.digests[role])throw bad('O arquivo mudou depois da exportação. Abra uma nova revisão.');
  verify();
  const handle=await fs.promises.open(file,flags),stream=handle.createReadStream();
  res.writeHead(200,{'Content-Type':type,'Content-Disposition':'attachment; filename="'+path.basename(file)+'"','Content-Length':(await handle.stat()).size,'Cross-Origin-Resource-Policy':'same-origin'});
  await pipeline(stream,res);
}
module.exports={sha,mkdir,local,attach,clone,transcript,parse,digest,download};
