'use strict';
// Acervo privado do serviço local. Os caminhos devolvidos só podem circular no
// servidor. Nem arquivo, nem subpasta, nem URL vêm de parâmetros do chat.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {sha,local}=require('./capcut-assets.cjs');
const {bad}=require('./capcut-timeline.cjs');
const key=/^[a-z0-9][a-z0-9_-]{0,63}$/;
const validFile=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}\.(?:mp4|mov|png|jpg|jpeg|webp|mp3|wav)$/;
const flags=fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK;
const MB=1024*1024;
function check(ok){if(!ok)throw bad('Revise o manifesto e as mídias do produto no acervo local.')}
function text(s,n){
  check(typeof s==='string'&&s.trim()&&s.length<=n&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s));
  return s.trim();
}
function range(x,min,max){check(Number.isFinite(x)&&x>=min&&x<=max);return x}
function folder(root,part){
  const dir=path.join(root,part);
  check(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===dir);
  return dir;
}
function openFile(dir,name,limit,read){
  const file=local(dir,name);
  check(fs.realpathSync(file)===file);
  const fd=fs.openSync(file,flags);
  try{
    const st=fs.fstatSync(fd);
    check(st.isFile()&&st.nlink===1&&st.size>0&&st.size<=limit);
    const value=read(fd,st,file);
    const current=fs.lstatSync(file);
    check(current.isFile()&&current.nlink===1&&current.ino===st.ino&&current.dev===st.dev&&current.ctimeMs===st.ctimeMs);
    return value;
  }finally{fs.closeSync(fd)}
}
// O cadastro mede formatos e durações com ffprobe. Na leitura, cada mídia
// precisa corresponder ao mesmo SHA-256. Cortes distintos compartilham a leitura.
function header(buf,ext){
  const has=(offset,tag)=>buf.toString('latin1',offset,offset+tag.length)===tag;
  switch(ext){
    case '.mov':case '.mp4':return ['ftyp','moov','mdat','wide','free'].some(t=>has(4,t));
    case '.png':return buf.toString('hex',0,8)==='89504e470d0a1a0a';
    case '.jpeg':case '.jpg':return buf.readUInt16BE(0)===0xffd8;
    case '.webp':return has(0,'RIFF')&&has(8,'WEBP');
    case '.wav':return has(0,'RIFF')&&has(8,'WAVE');
    case '.mp3':return has(0,'ID3')||(buf.readUInt16BE(0)&0xffe0)===0xffe0;
    default:return false;
  }
}
function digest(fd,size,ext){
  const hash=createHash('sha256'),buf=Buffer.allocUnsafe(Math.min(size,256*1024));
  for(let i=0;i<size;){
    const n=fs.readSync(fd,buf,0,Math.min(size-i,buf.length),i);
    check(n>0&&(i>0||(n>=16&&header(buf,ext))));hash.update(buf.subarray(0,n));i+=n;
  }
  return hash.digest('hex');
}
function product(dir,id,ownerHash){
  const m=openFile(dir,'manifest.json',256*1024,fd=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(fd))));
  check(m?.schema===1&&m.id===id&&m.ownerHash===ownerHash&&m.files&&typeof m.files==='object');
  check(Array.isArray(m.aliases)&&m.aliases.length<=32&&Array.isArray(m.media)&&m.media.length>0&&m.media.length<=64);
  const assets=new Map(),ids=new Set();
  let total=0;
  function asset(file,kind){
    check(typeof file==='string'&&validFile.test(file)&&Object.hasOwn(m.files,file));
    const meta=m.files[file];
    check(meta?.kind===kind);
    if(assets.has(file))return assets.get(file);
    const ext=path.extname(file),image=kind==='image';
    check((image?['.jpg','.jpeg','.png','.webp']:kind==='video'?['.mp4','.mov']:kind==='voice'?['.mp3']:['.mp3','.wav']).includes(ext));
    const duration=image?0:range(meta.duration,.001,1800);
    const result=openFile(dir,file,(image?16:kind==='video'?250:kind==='voice'?12:50)*MB,(fd,stat,absolute)=>{
      total+=stat.size;check(total<=512*MB&&stat.size===meta.size&&digest(fd,stat.size,ext)===meta.sha256);
      return {file:absolute,duration};
    });
    assets.set(file,result);
    return result;
  }
  function medium(row){
    const {id,kind}=row;
    check(typeof id==='string'&&key.test(id)&&!ids.has(id)&&['video','image'].includes(kind));ids.add(id);
    const {file,duration}=asset(row.file,kind);
    const style=row.style??(kind==='image'?'fit':'cover');
    check(['cover','fit','clean','full'].includes(style));
    const out={id,kind,file,style,label:text(row.label,200)};
    if(row.source!==undefined){
      // Crédito informativo. O renderizador nunca baixa o conteúdo de source.
      const url=new URL(text(row.source,512));
      check(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash);
      out.source=url.href;
    }
    if(kind==='video'){
      out.start=range(row.start??0,0,duration);
      out.duration=range(row.duration??(duration-out.start),1/30,duration);
      check(out.start+out.duration<=duration+1e-6);
      out.zoom=range(row.zoom??1,1,2);out.x=range(row.x??.5,0,1);out.y=range(row.y??.5,0,1);
    }
    if(kind==='image'&&style==='cover'&&row.x!==undefined)out.x=range(row.x,0,1);
    if(kind==='image'&&style==='fit'&&['left','right'].includes(row.page))out.page=row.page;
    return out;
  }
  const out={id,title:text(m.title,120),aliases:m.aliases.map(a=>text(a,100)),brief:text(m.brief,4096),
    price:text(m.price,50),cta:text(m.cta,80),media:m.media.map(medium)};
  // A ficha só aponta para IDs locais já validados e nunca para caminhos.
  if(m.showcase){
    const {cover,detail,examples,extras,opening,result}=m.showcase;
    const has=(id,kind)=>out.media.some(x=>x.id===id&&x.kind===kind);
    check(Array.isArray(examples)&&examples.length>=1&&examples.length<=3&&Array.isArray(extras)&&extras.length<=2);
    const ids=[cover,detail,...examples,...extras];
    check(new Set(ids).size===ids.length&&ids.every(id=>has(id,'image'))&&has(opening,'video')&&has(result,'video'));
    const anchors={};
    for(const id of ids){
      const keys=m.showcase.anchors?.[id];
      check(Array.isArray(keys)&&keys.length>0&&keys.length<=12&&keys.every(x=>typeof x==='string'&&/^[a-z0-9]{1,32}$/.test(x)));
      anchors[id]=keys;
    }
    out.showcase={cover,detail,examples,extras,opening,result,anchors};
    if(m.showcase.format==='guia'){
      check(opening!==result&&examples.length===2&&extras.length===2);
      out.showcase.format='guia';
    }
  }
  if(m.theme==='industrial')out.theme='industrial';
  if(m.script!==undefined)out.script=text(m.script,6000);
  if(m.voice!==undefined){
    const v=m.voice,{file,duration}=asset(v.file,'voice');
    check(Array.isArray(v.words)&&v.words.length>0&&v.words.length<=1600&&Array.isArray(v.times)&&v.times.length<=1600);
    let prev=0;
    const words=v.words.map(w=>{
      const start=range(w.start,prev,duration),end=range(w.end,start,duration+.100001);
      check(end>start);prev=end;
      return {text:text(w.text,128),start,end};
    });
    check(out.script?.replace(/\s+/g,' ')===words.map(w=>w.text).join(' '));
    const times=v.times.map((t,i)=>range(t,i?v.times[i-1]:0,duration));
    out.voice={file,words,times,voiceName:text(v.voiceName,128),model:text(v.model,128)};
  }
  if(m.music!==undefined)out.music=asset(m.music.file,'music');
  return out;
}
function list({directory,owner}={}){
  if(typeof owner!=='string'||!owner.trim()||typeof directory!=='string'||!path.isAbsolute(directory))return [];
  let root,entries;
  const ownerHash=sha(owner);
  try{
    if(!fs.lstatSync(directory).isDirectory())return [];
    root=fs.realpathSync(directory);
    for(const part of ['CAPCUT','ACERVO',ownerHash.slice(0,20)])root=folder(root,part);
    entries=fs.readdirSync(root,{withFileTypes:true});
  }catch{return []}
  const result=[];
  for(const entry of entries){
    if(!entry.isDirectory()||!key.test(entry.name))continue;
    try{result.push(product(folder(root,entry.name),entry.name,ownerHash))}
    catch{/* Uma ficha incompleta ou adulterada nunca libera partes isoladas. */}
  }
  return result.sort((a,b)=>a.id.localeCompare(b.id));
}
module.exports={list};
