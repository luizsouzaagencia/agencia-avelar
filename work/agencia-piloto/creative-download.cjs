'use strict';
const {safeUrl}=require('./minerador.cjs');

const types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif','video/mp4':'mp4'};
class DownloadError extends Error {
  constructor(status,message){super(message);this.status=status}
}
const invalid=()=>new DownloadError(422,'O arquivo recebido não é um criativo válido ou é apenas uma miniatura.');
const large=()=>new DownloadError(413,'O criativo excede o tamanho permitido para download.');
const unavailable=()=>new DownloadError(502,'A fonte não entregou o arquivo. Atualize o anúncio e tente novamente.');

// The caller supplies a stored offer. Never take an arbitrary URL from the request.
function select(row){
  if(typeof row?.id!=='string'||!/^[1-9]\d{0,39}$/.test(row.id))return;
  const format=String(row.format||'').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();
  const video=format.includes('VIDEO')||(!row.imageUrl&&!!row.videoUrl);
  const raw=video?row.videoUrl:row.imageUrl;
  const href=safeUrl(raw,true);
  if(!href)return;
  const url=new URL(href);
  if(url.port||url.hash)return;
  if(url.hostname==='adradar.digital'){
    if(video||!/^https:\/\/adradar\.digital\/media\/[a-z0-9-]+\.(?:webp|png|jpe?g)$/i.test(raw)||
       !/^https:\/\/adradar\.digital\//.test(row.sourceUrl||''))return;
  }else{
    if(row.creativeVerified!==true||!/(?:^|\.)(?:fbcdn\.net|cdninstagram\.com)$/.test(url.hostname)||
       !(video?/\.mp4$/i:/\.(?:webp|png|jpe?g|gif|avif)$/i).test(url.pathname))return;
    for(const key of url.searchParams.keys()){
      if(/^(?:cookie|setcookie|session(?:id|key|token)?|(?:access|refresh|id|csrf)?token|authorization|auth|api(?:key|secret)|password|secret|sid|fbdtsg|cuser|xs|datr|lsd)$/i.test(key.replace(/[-_]/g,'')))return;
    }
  }
  return {href,video};
}
function downloadable(row){return !!select(row)}

// Read dimensions from the container only. No rendering or decompression.
function jpeg(b){
  if(b.readUInt16BE(0)!==0xffd8||b.readUInt16BE(b.length-2)!==0xffd9)return;
  for(let i=2;i+9<b.length&&b[i++]===255;){
    const mark=b[i++];
    if(mark===255){i--;continue}
    const size=b.readUInt16BE(i);
    if(mark===0xda||size<2||i+size>b.length)return;
    if(size>=8&&mark>=0xc0&&mark<=0xcf&&![0xc4,0xc8,0xcc].includes(mark))return [b.readUInt16BE(i+5),b.readUInt16BE(i+3)];
    i+=size;
  }
}
function webp(b){
  if(b.toString('latin1',0,4)!=='RIFF'||b.toString('latin1',8,12)!=='WEBP'||b.readUInt32LE(4)+8!==b.length)return;
  switch(b.toString('latin1',12,16)){
    case 'VP8X':return [b.readUIntLE(24,3)+1,b.readUIntLE(27,3)+1];
    case 'VP8 ':if(b.readUIntBE(23,3)===0x9d012a)return [b.readUInt16LE(26)&16383,b.readUInt16LE(28)&16383];break;
    case 'VP8L':if(b[20]===47)return [(b.readUInt32LE(21)&16383)+1,((b.readUInt32LE(21)>>>14)&16383)+1];
  }
}
// ISO BMFF boxes. Follow only known paths and require actual media data.
// An audio-only MP4 or a still AVIF must not become a video download.
function box(b,name,start=0,end=b.length){
  for(let i=start,n=0;i+8<=end&&n++<4096;){
    const size=b.readUInt32BE(i)||end-i;
    if(size<8||i+size>end)return;
    if(b.toString('latin1',i+4,i+8)===name)return b.subarray(i+8,i+size);
    i+=size;
  }
}
function iso(b,video){
  if(b.toString('latin1',4,8)!=='ftyp'||!box(b,'mdat')?.length)return;
  if(video){
    let tracks=box(b,'moov');
    for(let n=0;tracks&&n<32;n++){
      const track=box(tracks,'trak');
      if(!track)return;
      const media=box(track,'mdia');
      if(media&&box(media,'hdlr')?.toString('latin1',8,12)==='vide')return true;
      tracks=tracks.subarray(track.byteOffset+track.length-tracks.byteOffset);
    }
    return;
  }
  if(!['avif','avis'].includes(b.toString('latin1',8,12)))return;
  const meta=box(b,'meta'),props=meta&&box(meta,'iprp',4),container=props&&box(props,'ipco');
  const size=container&&box(container,'ispe');
  if(size?.length>=12)return [size.readUInt32BE(4),size.readUInt32BE(8)];
}
function valid(b,mime){
  if(b.length<30)return false;
  let dimensions;
  switch(mime){
    case 'video/mp4':return iso(b,true);
    case 'image/avif':dimensions=iso(b,false);break;
    case 'image/jpeg':dimensions=jpeg(b);break;
    case 'image/webp':dimensions=webp(b);break;
    case 'image/png':
      if(b.toString('hex',0,16)==='89504e470d0a1a0a0000000d49484452'&&b.toString('latin1',b.length-8,b.length-4)==='IEND')
        dimensions=[b.readUInt32BE(16),b.readUInt32BE(20)];
      break;
    case 'image/gif':
      if(/^GIF8[79]a$/.test(b.toString('latin1',0,6))&&b.at(-1)===59)dimensions=[b.readUInt16LE(6),b.readUInt16LE(8)];
  }
  return dimensions&&Math.min(...dimensions)>=180&&Math.max(...dimensions)>=320;
}
async function getCreative(row,{signal,fetchImpl=fetch}={}){
  const selected=select(row);
  if(!selected)throw new DownloadError(404,'O arquivo original deste anúncio não está disponível para baixar.');
  const {href,video}=selected;
  const limit=(video?80:16)*1024*1024;
  const timeout=AbortSignal.timeout(video?45000:18000);
  const stop=signal?AbortSignal.any([signal,timeout]):timeout;
  let response;
  try{
    stop.throwIfAborted();
    response=await fetchImpl(href,{method:'GET',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{Accept:video?'video/mp4':'image/jpeg,image/png,image/webp,image/gif,image/avif','Accept-Encoding':'identity'},signal:stop});
    if(response.status!==200||response.redirected||response.url&&response.url!==href||!response.body)throw unavailable();
    const mime=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    if(!Object.hasOwn(types,mime)||(mime==='video/mp4')!==video)throw invalid();
    const declared=response.headers.get('content-length');
    if(Number(declared)>limit)throw large();
    let size=0;
    const chunks=[];
    for await(const chunk of response.body){
      stop.throwIfAborted();
      if((size+=chunk.length)>limit)throw large();
      chunks.push(chunk);
    }
    stop.throwIfAborted();
    if(declared!==null&&!response.headers.has('content-encoding')&&Number(declared)!==size)throw unavailable();
    const bytes=Buffer.concat(chunks,size);
    if(!valid(bytes,mime))throw invalid();
    return {bytes,mime,filename:'criativo-'+row.id+'.'+types[mime]};
  }catch(e){
    if(response?.body&&!response.body.locked)response.body.cancel().catch(()=>{});
    if(signal?.aborted)throw new DownloadError(499,'Download cancelado.');
    if(timeout.aborted)throw new DownloadError(504,'A fonte demorou para responder. Tente baixar novamente.');
    if(e instanceof DownloadError)throw e;
    throw unavailable();
  }
}
// Private study copies survive expiry of the CDN link. A refreshed URL or a
// different account must never receive an archived variant from another card.
function createArchive(db){
  db.exec(`CREATE TABLE IF NOT EXISTS mining_study_video(
    owner TEXT NOT NULL,ad_id TEXT NOT NULL,reference TEXT NOT NULL,
    sha TEXT NOT NULL,bytes BLOB NOT NULL,PRIMARY KEY(owner,ad_id)
  ) WITHOUT ROWID`);
  const digest=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
  const find=db.prepare('SELECT bytes,sha FROM mining_study_video WHERE owner=? AND ad_id=? AND reference=?');
  const save=db.prepare('INSERT OR REPLACE INTO mining_study_video VALUES(?,?,?,?,?)');
  function key(owner,row){
    const selected=select(row);
    if(!owner||!selected?.video||row.creativeVerified!==true)return;
    return [owner,row.id,digest(selected.href)];
  }
  return {
    store(owner,row,bytes,sha){
      const k=key(owner,row);
      if(!k||!Buffer.isBuffer(bytes)||bytes.length>80*1024*1024||!valid(bytes,'video/mp4')||digest(bytes)!==sha)throw invalid();
      save.run(...k,sha,bytes);
    },
    read(owner,row){
      const k=key(owner,row),r=k&&find.get(...k);
      if(!r||digest(r.bytes)!==r.sha)return;
      const bytes=Buffer.from(r.bytes);
      if(valid(bytes,'video/mp4'))return {bytes,mime:'video/mp4',filename:'criativo-'+row.id+'.mp4'};
    }
  };
}
module.exports={downloadable,getCreative,createArchive};
