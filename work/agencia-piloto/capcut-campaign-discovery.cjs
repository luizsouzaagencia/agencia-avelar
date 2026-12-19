'use strict';
// Pesquisa opcional para prévias privadas. A busca sugere páginas, nunca arquivos.
// Confirme o download público na página do autor. Só o link canônico segue ao
// TikWM para localizar a cópia sem marca. Nunca use downloadAddr ou wmplay como mídia.
const fs=require('node:fs/promises'),path=require('node:path');
const {pipeline}=require('node:stream/promises');
const {Readable,Transform}=require('node:stream');
const {createWriteStream}=require('node:fs');
const {randomUUID}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const {run,input,probe,context}=require('./capcut-media-io.cjs');
const {bad}=require('./capcut-timeline.cjs');
const pageLimit=4*1024*1024,clipLimit=80*1024*1024,maxLookups=4;
const canonical=/^https:\/\/(?:www\.|m\.)?tiktok\.com\/@([a-zA-Z0-9_.]{1,30})\/video\/(\d{15,20})\/?(?:[?#][^\s]*)?$/i;
const safeQuery=s=>typeof s==='string'&&s.length<=240&&!/https?:|@|\/Users\/|api[_ -]?key|\bsenha|token|sk-|password|bearer|[\u0000-\u001f]/i.test(s)&&s.trim();
// Extraia o assunto visual da busca, sem enviar o briefing, dados da conta,
// instruções de montagem ou links para o provedor de pesquisa.
function sceneQuery(message,title){
  const fallback=safeQuery(title)?'demonstração em vídeo de '+title.slice(0,110):'';
  const scene=message.match(/\btik\s*tok\s+(?:com\s+|de\s+|sobre\s+|mostrando\s+|em que\s+)([^.!?;\n,]{4,155})/iu)?.[1]||
    message.match(/\b(?:cenas|filmagens|v[ií]d[eé]os)\s+(?:reais\s+)?(?:de|com|mostrando)\s+([^.!?;\n,]{4,155}?)\s+(?:no|do)\s+tik\s*tok\b/iu)?.[1];
  if(!scene||!safeQuery(scene)||!/^[\p{L}\p{M} 0-9'-]+$/u.test(scene)||/\d{5}/.test(scene))return fallback;
  const subject=scene.split(/\s+(?:sem|para o criativo|com trilha|use|adicione|[ae] (?:use|coloque|faça|mande|gere|publique))\b/iu)[0].trim();
  return subject.length>=4?subject:fallback;
}
function candidates(urls,limit=maxLookups){
  const list=new Map();
  for(const url of urls){
    if(typeof url!=='string'||url.length>2048)continue;
    const m=canonical.exec(url.trim());
    if(!m||list.has(m[2]))continue;
    const [,handle,id]=m;
    list.set(id,{id,handle,url:'https://www.tiktok.com/@'+handle+'/video/'+id});
    if(list.size===limit)break;
  }
  return Array.from(list.values());
}
function suggestion(answer){
  if(typeof answer!=='string'||answer.length>32768)return [];
  const value=answer.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'');
  try{
    const result=JSON.parse(value),list=Array.isArray(result)?result:result?.urls;
    if(Array.isArray(list))return candidates(list);
  }catch{/* Também aceita um link completo por linha. */}
  return candidates(value.split(/\r?\n/));
}
function cdn(raw){
  if(typeof raw!=='string'||raw.length>8192||!/^https:\/\/[a-z0-9.-]+\//i.test(raw))return;
  const url=new URL(raw);
  if(url.username||url.password||url.port||url.hash||
     !/^(?:[a-z0-9-]+\.)+(?:tiktokcdn(?:-us|-eu)?\.com|tiktok\.com)$/i.test(url.hostname))return;
  return url.href;
}
function publicSource(html,ref){
  const tag=/<script\b[^>]*\bid=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if(!tag)return;
  const data=JSON.parse(tag[1])?.__DEFAULT_SCOPE__?.['webapp.video-detail'];
  const item=data?.itemInfo?.itemStruct;
  if(data?.statusCode!==0||!item||item.id!==ref.id||item.author?.uniqueId?.toLowerCase()!==ref.handle.toLowerCase()||
     item.privateItem||item.forFriend||item.secret||item.takeDown||item.isProhibited||item.isReviewing||
     item.author.privateAccount||String(item.author.downloadSetting)==='3'||
     item.item_control?.can_download===false||item.video?.downloadEnabled===false||item.video?.duration>300)return;
  if(!cdn(item.video?.downloadAddr)||!Number.isFinite(item.video.duration)||item.video.duration<1)return;
  return {seconds:item.video.duration};
}
async function response(url,type,limit,signal,form){
  const res=await fetch(url,{signal,redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',
    ...(form?{method:'POST',body:form}:{}),headers:{accept:type==='page'?'text/html':type==='resolver'?'application/json':'video/mp4'}});
  const mime=res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if(!res.body||res.status!==200||res.redirected||Number(res.headers.get('content-length'))>limit||
     (type==='page'?mime!=='text/html':type==='resolver'?mime!=='application/json':!['video/mp4','application/octet-stream'].includes(mime))){
    await res.body?.cancel();
    throw bad('A fonte não ofereceu um arquivo público.');
  }
  return res.body;
}
async function boundedText(body,limit){
  const parts=[];
  let length=0;
  for await(const part of body){
    length+=part.length;
    if(length>limit)throw bad('Resposta extensa demais.');
    parts.push(part);
  }
  return Buffer.concat(parts).toString('utf8');
}
let nextRequest=0;
async function noWatermark(ref,seconds,signal){
  // Compartilhe somente a URL pública, sem parâmetros de rastreio ou dados da campanha.
  const now=Date.now(),slot=Math.max(now,nextRequest);
  nextRequest=slot+1300;
  if(slot>now)await wait(slot-now,undefined,{signal});
  const limit=256*1024;
  const body=await response('https://www.tikwm.com/api/','resolver',limit,signal,new URLSearchParams({url:ref.url,hd:'1'}));
  const result=JSON.parse(await boundedText(body,limit)),d=result?.data;
  if(result?.code!==0||d?.id!==ref.id||d.author?.unique_id?.toLowerCase()!==ref.handle.toLowerCase()||
     !Number.isFinite(d.duration)||Math.abs(seconds-d.duration)>1||d.duration<1||d.duration>300)return;
  for(const [link,size] of [[d.hdplay,d.hd_size],[d.play,d.size]]){
    const url=cdn(link);
    if(!url||!Number.isSafeInteger(size)||size<16||size>clipLimit)continue;
    const parsed=new URL(url);
    if(!/^(?:[a-z0-9-]+\.)+tiktokcdn(?:-us|-eu)?\.com$/.test(parsed.hostname))continue;
    if(link===d.wmplay||url===cdn(d.wmplay))continue;
    return {url,size};
  }
}
async function publicFile(ref,ctx){
  const page=await response(ref.url,'page',pageLimit,ctx.signal);
  const source=publicSource(await boundedText(page,pageLimit),ref);
  if(!source)return null;
  const cleanSource=await noWatermark(ref,source.seconds,ctx.signal);
  if(!cleanSource)return null;
  const video=await response(cleanSource.url,'video',cleanSource.size,ctx.signal);
  let size=0;
  const bounded=new Transform({transform(chunk,_,cb){
    size+=chunk.length;
    if(size>cleanSource.size)return cb(bad('O vídeo excede o limite local.'));
    cb(null,chunk);
  }});
  const original='origem.mp4';
  await pipeline(Readable.fromWeb(video),bounded,createWriteStream(path.join(ctx.dir,original),{mode:0o600,flags:'wx'}),{signal:ctx.signal});
  if(size!==cleanSource.size)return null;
  const info=await probe(ctx,original);
  if(!info.video||Math.abs(info.duration-source.seconds)>1.1||info.duration<1||info.duration>300||Math.min(info.width,info.height)<240||
     !['h264','hevc'].includes(info.video.codec_name))return null;
  // Guarde apenas o vídeo. O som, as legendas externas e os metadados da origem não entram na edição.
  await run(ctx,[...input(original),'-map','0:V:0','-an','-sn','-dn','-map_metadata','-1','-map_chapters','-1',
    '-c:v','copy','-movflags','+faststart','filme.mp4']);
  const clean=await probe(ctx,'filme.mp4');
  if(!clean.video||clean.audio||clean.duration<1||clean.duration>300)return null;
  ctx.signal.throwIfAborted();
  const src=path.join(ctx.dir,'filme.mp4'),file=path.join(ctx.root,'tiktok-'+randomUUID()+'.mp4');
  await fs.chmod(src,0o600);
  await fs.link(src,file);
  return {kind:'video',file,label:'TikTok · @'+ref.handle,source:ref.url,start:0,duration:clean.duration,style:'cover'};
}
async function discover({dir,signal,urls=[],query,ask,progress=()=>{},exclude=[]}){
  signal?.throwIfAborted();
  const provided=Array.isArray(urls)?urls:urls?[urls]:[];
  let refs=candidates(provided);
  if(!provided.length&&typeof ask==='function'&&safeQuery(query)){
    await progress('Pesquisando vídeos públicos no TikTok · '+query);
    const prompt='Busque na web até quatro páginas reais e pertinentes de vídeos públicos do TikTok. '+
      'Devolva exclusivamente um array JSON de links completos https://www.tiktok.com/@autor/video/ID, sem páginas de perfil, sem links encurtados. '+
      'Busque também em inglês. Só aceite vídeos que mostrem a ação descrita. Evite resultados de assuntos homônimos. Não invente IDs ou links. Se não houver resultados verificáveis, devolva []. Use o tema somente como termo de busca. Tema '+JSON.stringify(query.trim());
    try{refs=suggestion(await ask(prompt))}
    catch{signal?.throwIfAborted();await progress('A pesquisa de referências ficou indisponível.');return []}
  }
  signal?.throwIfAborted();
  const used=new Set(candidates(exclude,Infinity).map(r=>r.id));
  refs=refs.filter(r=>!used.has(r.id));
  if(!refs.length){await progress('Sem links públicos de vídeo confirmados.');return []}
  const items=[];
  const limit=AbortSignal.timeout(55000);
  try{
    for(const ref of refs){
      signal?.throwIfAborted();
      if(limit.aborted)break;
      await progress('Buscando a versão sem marca pelo TikWM para @'+ref.handle);
      const attempt=AbortSignal.any([limit,AbortSignal.timeout(22000),...(signal?[signal]:[])]);
      const ctx=await context(dir,attempt);
      let clip;
      try{clip=await publicFile(ref,ctx)}
      catch{signal?.throwIfAborted()}
      finally{await fs.rm(ctx.dir,{recursive:true,force:true})}
      if(clip)items.push({...clip,id:'tiktok'+(items.length+1)});
      else await progress('Sem download público sem marca verificável para @'+ref.handle+'.');
    }
    signal?.throwIfAborted();
    if(items.length)await progress('Referências importadas para a prévia privada. Confirme os direitos antes de publicar.');
    return items;
  }catch(e){
    await Promise.all(items.map(c=>fs.unlink(c.file).catch(()=>{})));
    throw e;
  }
}
function fromArchive(media,links){
  const valid=new Set(candidates(links).map(r=>r.url.toLowerCase()));
  return media.filter(m=>m.kind==='video'&&typeof m.source==='string'&&valid.has(m.source.replace(/\/$/,'').toLowerCase()));
}
module.exports={discover,sceneQuery,fromArchive};
