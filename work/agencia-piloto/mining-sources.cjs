'use strict';
const radar=require('./adradar.cjs');
const {safeUrl}=require('./minerador.cjs');
const {parse,domainKey,exclusions}=require('./mining-query.js');
const day=86400000;
const base='https://bloom10x.com';
// A directory of public reports, not a results table. Only return observations
// read during this request, with the market, date, count, creative and ad ID.
const reports={
  casa:['brooklinen','burrow','caraway','ruggable','parachute','eight-sleep','made-in','our-place','purple','hatch','solo-stove'],
  vestuario:['allbirds','alo-yoga','bombas','chubbies','comfrt','cuts-clothing','djerf-avenue','gymshark','skims','true-classic','vuori'],
  nutraceuticos:['ag1','arrae','bloom-nutrition','create-wellness','cymbiotika','gruns','im8','ritual','seed-health'],
  beleza:['beauty-of-joseon','bubble-skincare','glossier','glow-recipe','medicube','prose','rhode','summer-fridays','tower-28'],
};
const sectors=new Map([
  ['home decor','casa'],['decoração','casa'],['fashion','vestuario'],['moda','vestuario'],
  ['supplements','nutraceuticos'],['suplementos','nutraceuticos'],['beauty','beleza'],['cosméticos','beleza']
]);
function date(text){
  const m=/^([A-Z][a-z]{2}) (\d{1,2}), (20\d{2})$/.exec(text);
  if(!m)return '';
  const month='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(m[1]);
  const d=new Date(Date.UTC(+m[3],month,+m[2]));
  if(month===-1||d.getUTCDate()!==+m[2])return '';
  return d.toISOString().slice(0,10);
}
function decode(txt){
  return txt.replaceAll('&amp;','&').replaceAll('&#39;',"'").replaceAll('&quot;','"')
    .replace(/&(?:middot|#183);/gi,'·').replace(/\s+/g,' ').trim();
}
function identity(html,slug){
  const name=html.match(/<title>([^<>]{1,78}) marketing(?: strategy)?:/i)?.[1];
  if(!name)return;
  const page=decode(name).replace(/[\p{Cc}\p{Cf}]/gu,'').trim();
  const key=page.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
  if(!key.startsWith(slug.replaceAll('-','')))return;
  const ids=new Set();
  for(const m of html.matchAll(/\shref="(https:\/\/www\.facebook\.com\/ads\/library\/?\?[^"]{1,1024})"/g)){
    const params=new URL(decode(m[1])).searchParams;
    if(params.getAll('active_status').join()!=='active'||params.getAll('country').join()!=='US'||
       params.getAll('ad_type').join()!=='all')continue;
    const id=params.getAll('view_all_page_id').join();
    if(/^[1-9]\d{0,39}$/.test(id))ids.add(id);
  }
  if(ids.size===1)return {page,pageId:[...ids][0]};
}
function observation(html,now){
  const stamp=html.match(/Screenshots of active US ads in the Meta Ad Library, taken ([A-Z][a-z]{2} \d{1,2}, 20\d{2})\./)?.[1];
  const snapshot=date(stamp),age=Math.floor(now/day)-Date.parse(snapshot)/day;
  if(!Number.isFinite(age)||age<0||age>60)return;
  for(const part of html.split(/<div class="bd-metric">/).slice(1)){
    const metric=decode(part.split('</div>')[0]);
    const n=metric.match(/<span class="n">(~?)([1-9]\d{0,8}|[1-9]\d{0,2}(?:,\d{3}){1,2})<\/span>/);
    const label=metric.match(/<span class="w">([^<>]{1,320})<\/span>/)?.[1];
    if(!n||!/^Active (?:US )?(?:Meta )?ads\b/i.test(label)||
       /\b(?:across|matching|worldwide|globally|combined)\b/i.test(label)||
       !metric.includes('Meta Ad Library · '+stamp+'</span>'))continue;
    const storeAds=Number(n[2].replaceAll(',',''));
    return {storeAds,approximate:!!n[1],snapshot};
  }
}
function readReport(html,slug,niche,now,candidatesOnly){
  const identityData=identity(html,slug);
  if(!identityData)return;
  const volume=observation(html,now);
  const brand=slug.replaceAll('-','');
  const storePage=[...html.matchAll(/\shref="(https:\/\/[^"]{1,1024})"/g)].map(m=>safeUrl(decode(m[1]))).find(url=>{
    if(!url)return false;
    const u=new URL(url),parts=u.hostname.replace(/^www\./,'').split('.');
    return parts.length===2&&parts[0].replaceAll('-','')===brand&&
      /^\/(?:products?|collections?|p)\/[^/]+/.test(u.pathname);
  });
  const domain=storePage?domainKey(new URL(storePage).hostname):'';
  // A page ID is a lead for a separate Meta lookup. Historical numbers
  // only influence lookup order. Never pass them to the live count.
  if(candidatesOnly)return {candidate:identityData,volume,domain};
  if(!volume||volume.storeAds<50||!domain)return;
  const cards=html.split(/<div role="tabpanel"/).slice(1);
  for(const panel of cards){
    const section=panel.split('</section>')[0];
    const image=section.match(/<img src="(\/images\/breakdowns\/[a-z0-9-]+\/ad-[a-z0-9-]+\.(?:jpe?g|webp|png))"[^>]*\balt="([^"]{1,1000})"/);
    const ids=new Set([...section.matchAll(/\shref="https:\/\/www\.facebook\.com\/ads\/library\/?\?id=([1-9]\d{0,39})"/g)].map(m=>m[1]));
    const start=date(section.match(/Meta Ad Library · started ([A-Z][a-z]{2} \d{1,2}, 20\d{2})</)?.[1]);
    if(ids.size!==1||!image||!image[1].startsWith('/images/breakdowns/'+slug+'/')||!start||start>volume.snapshot)continue;
    const id=[...ids][0];
    const clue=decode(image[2]).replace(/^Screenshot: /,'').replace(/[<>\p{Cc}\p{Cf}]/gu,' ').slice(0,220);
    return {id,...identityData,domain,storePage,...volume,start,
      country:'US',nicheHint:niche,offerClue:clue,format:/video ad/i.test(clue)?'VIDEO':'',
      sourceUrl:base+'/breakdowns/'+slug,imageUrl:base+image[1],url:'https://www.facebook.com/ads/library/?id='+id,
      active:null,variants:null,days:null,score:null};
  }
}
async function fetchReport(slug,niche,{signal,fetchImpl,now,candidatesOnly}){
  const url=base+'/breakdowns/'+slug;
  const timeout=AbortSignal.any([signal,AbortSignal.timeout(5000)]);
  try{
    timeout.throwIfAborted();
    const r=await fetchImpl(url,{credentials:'omit',redirect:'error',signal:timeout,headers:{Accept:'text/html'}});
    if(!r.ok||r.redirected||(r.url&&r.url!==url)||!/^text\/html(?:;|$)/i.test(r.headers.get('content-type')||'')||
        Number(r.headers.get('content-length'))>524288){await r.body?.cancel();return}
    const chunks=[];let size=0;
    for await(const chunk of r.body){
      timeout.throwIfAborted();
      if((size+=chunk.length)>524288)return;
      chunks.push(chunk);
    }
    timeout.throwIfAborted();
    const visible=Buffer.concat(chunks).toString('utf8').replace(/<!--[\s\S]*?-->|<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
    return readReport(visible,slug,niche,now,candidatesOnly);
  }catch{signal.throwIfAborted()}
}
function matches(row,query){
  return !!row&&(!query.minAds||Number.isSafeInteger(row.storeAds)&&row.storeAds>=query.minAds)&&
    (!query.minDays||Number.isSafeInteger(row.days)&&row.days>=query.minDays)&&
    (query.country==='ALL'||row.country===query.country);
}
function currentOnly(message){
  return typeof message==='string'&&/\b(?:hoje|agora|atualmente|atual|atuais|neste (?:exato )?momento|em tempo real|ao vivo|ultim[ao]s? (?:\d+|tres|sete|quinze|trinta) (?:dias?|horas?|semanas?))\b/.test(message.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase());
}
function supportedMarket(message,country){
  if(!['ALL','US'].includes(country))return false;
  // A US report cannot answer a multi-market request. Look for additional
  // countries after removing the first market's aliases.
  const text=message.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/🇺🇸/gu,' ');
  if(/\b(?:latam|europ\w*|asiatic\w*|america (?:latina|do sul)|sul[- ]american\w*)\b|\p{Regional_Indicator}/u.test(text))return false;
  if(country==='ALL')return true;
  const rest=text.replace(/\b(?:estados unidos(?: da america)?|united states(?: of america)?|e\.?\s*u\.?\s*a|u\.?\s*s(?:\.?\s*a)?|norte[- ]american[ao]s?|estadunidenses?|american[ao]s?)\b/g,' ');
  return parse(rest).country==='ALL';
}
async function stores(message,{signal,fetchImpl=fetch,now=Date.now(),onSource=()=>{},candidatesOnly=false,exclude=[]}={}){
  signal?.throwIfAborted();
  if(typeof message!=='string'||!message.trim())return [];
  const query=parse(message);
  if(!supportedMarket(message,query.country)||!candidatesOnly&&currentOnly(message))return [];
  const blocked=exclusions(exclude),limit=candidatesOnly?6:Math.min(10,query.limit||3),rows=[],reserve=[],seen=new Set();
  function add(row){
    if(!row||rows.length>=limit||blocked.has(domainKey(row.domain)))return;
    if(candidatesOnly){
      if(seen.has(row.candidate.pageId))return;
      seen.add(row.candidate.pageId);
      const priority=row.volume?.storeAds>=Math.max(50,query.minAds||0);
      (priority?rows:reserve).push(row.candidate);
    }else if(matches(row,query)&&!seen.has(domainKey(row.domain))){
      rows.push(row);seen.add(domainKey(row.domain));
    }
  }
  // The AdRadar samples do not identify the Meta page. Only use them
  // for historical reports, never in candidate discovery mode.
  if(!candidatesOnly){
    // Replace previously seen stores before returning this batch.
    const expanded=blocked.size||query.limit>limit?(limit+blocked.size)+' lojas. '+message:message;
    const radarRows=await radar.stores(expanded,{signal,fetchImpl,now});
    signal?.throwIfAborted();
    for(const row of radarRows)add(row);
  }
  const niche=sectors.get(query.keyword);
  if(rows.length<limit&&niche&&(candidatesOnly||query.minAds||query.country==='US')){
    const list=reports[niche];
    onSource('BLOOM10X');
    const combined=signal??new AbortController().signal;
    for(let i=0;i<list.length&&!combined.aborted&&rows.length<limit;){
      const batch=list.slice(i,i+Math.min(2,limit-rows.length));i+=batch.length;
      const pages=await Promise.allSettled(batch.map(slug=>fetchReport(slug,niche,{signal:combined,fetchImpl,now,candidatesOnly})));
      signal?.throwIfAborted();
      for(const r of pages)if(r.status==='fulfilled')add(r.value);
    }
  }
  signal?.throwIfAborted();
  return candidatesOnly?rows.concat(reserve).slice(0,limit):rows;
}
function candidates(message,options){return stores(message,{...options,candidatesOnly:true})}
const months='jan fev mar abr mai jun jul ago set out nov dez'.split(' ');
// Use only the start line printed by the library. Dates in ad copy,
// creative filenames or source URLs do not establish duration.
function adAge(period,snapshot){
  const s=String(period||'').replace(/[\p{Cc}\p{Cf}<>]/gu,' ').replace(/\s+/g,' ').trim().slice(0,170).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const local=s.match(/^(?:veiculacao iniciada em|en circulacion desde el|empezo a circular el) (\d{1,2}) (?:de )?([a-z]{3,10})\.? (?:de )?(20\d\d)\b/);
  const en=s.match(/^started running on ([a-z]{3,10})\.? (\d{1,2}),? (20\d\d)\b/);
  if(!local&&!en)return;
  const day=Number(local?.[1]||en[2]),year=Number(local?.[3]||en[3]);
  const prefix=(local?.[2]||en[1]).slice(0,3);
  const month=months.indexOf(({ene:'jan',feb:'fev',apr:'abr',may:'mai',aug:'ago',sep:'set',oct:'out',dec:'dez',dic:'dez'})[prefix]||prefix);
  if(month<0||day<1)return;
  const date=new Date(Date.UTC(year,month,day));
  const days=(Date.parse(snapshot)-date.getTime())/86400000;
  if(date.getUTCDate()!==day||!Number.isSafeInteger(days)||days<0)return;
  return {days,start:date.toISOString().slice(0,10)};
}
module.exports={adAge,stores,matches,currentOnly,candidates};
