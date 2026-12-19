'use strict';

// AdRadar is a dated sample of brand activity. No request is made to the
// advertiser, Meta or the media files. User text never becomes a URL.
const {analyze,safeUrl}=require('./minerador.cjs');
const {parse}=require('./mining-query.js');
const host='https://adradar.digital';
const day=86400000;
const categories=[
  ['supplements',/\b(?:nutra(?:s|ceutic[oa]s?|ceuticals?)?|suplement(?:os?|acao|os? alimentares?)|supplements?|(?:multi|poli)?vitamin(?:as?|s|ic[ao]s?)?|whey|creatina|colageno|omega[- ]?3|proteina em po|probioticos?)\b/],
  ['fitness',/\b(?:fitness|academia|musculacao|treino|esporte|esportiv[ao]s?|sportswear|wearables?|leggings?|yoga)\b/],
  ['beauty',/\b(?:beleza|cosmeticos?|beauty|skin ?care|maquiagem|dermocosmeticos?|perfumaria|cuidados com a pele)\b/],
  ['furniture',/\b(?:casa|moveis|mobiliario|sofas?|decoracao|furniture|home decor)\b/],
  ['food',/\b(?:alimentacao|alimentos?|comidas?|food|bebidas?|snacks?)\b/],
  ['fashion',/\b(?:moda|roupas?|vestuarios?|fashion|calcados?|tenis|sapatos?|apparel|camisetas?)\b/]
];
const simplify=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
let namedCountry;
function restricted(s){
  if(!namedCountry){
    const regions=new Set();
    for(const lang of ['pt','en','es']){
      const names=new Intl.DisplayNames(lang,{type:'region',fallback:'none'});
      for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){
        const label=names.of(String.fromCharCode(a,b));
        if(label)regions.add(simplify(label).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
      }
    }
    namedCountry=new RegExp('\\b(?:'+[...regions].join('|')+')\\b');
  }
  return namedCountry.test(s)||/\b(?:br|brasil\w*|portugues\w*|pt|eua|usa|uk|latam|naciona(?:l|is)|loca(?:l|is)|(?:norte |sul )?american\w*|europ\w*|asiatic\w*|frances\w*|alema\w*|espanho\w*|italian\w*|mexican\w*|argentin\w*|canadense\w*|chines\w*|japones\w*|ingles\w*|britanic\w*|america latina)\b/u.test(s)||/\p{Regional_Indicator}/u.test(s);
}
function request(message){
  if(typeof message!=='string')return;
  const text=message.replaceAll('🇺🇸',' EUA '),s=simplify(text);
  if(!/\b(?:lojas?|marcas?)\b/.test(s))return;
  const {country,limit,minAds}=parse(text);
  if(!minAds&&!/\bescal(?:a|adas?|ados?|ando|ou|aram|am)\b/.test(s))return;
  if(country!=='ALL'&&country!=='US')return;
  // The shared parser selects one country. Do not silently turn a request
  // covering multiple markets into a US-only sample.
  const scope=country==='US'?s.replace(/\b(?:estados unidos(?: da america)?|united states(?: of america)?|e\.?\s*u\.?\s*a|u\.?\s*s(?:\.?\s*a)?|norte[- ]american[ao]s?|estadunidenses?|american[ao]s?)\b/g,' '):s;
  if(restricted(scope)||/\bsul[- ]american[ao]s?\b/.test(s))return;
  const category=categories.find(([,re])=>re.test(s))?.[0];
  // The public industry index has no supplements sample. Let the web
  // researcher handle these, even when the prompt also says "fitness".
  if(category==='supplements'||/\bcasas? de (?:apostas?|cambio|shows?|festas?)\b/.test(s))return;
  if(!category){
    // Defaults are for an open-ended search, never a substitute for a
    // specific unsupported vertical.
    const rest=s.replace(/\b(?:sinais|indicadores|evidencias|indicios) de escala\b/g,'')
      .replace(/\b(?:em|de) (?:qualquer|todos os) (?:pais|paises|nicho|setor|segmento)\b/g,'');
    if(/\b(?:lojas?|marcas?|escalad[ao]s?|escala|escalando|nicho|segmento|setor) (?:de|do|da) (?!e-?commerce\b|comercio eletronico\b|varejo\b|mundo\b|biblioteca\b|meta\b|facebook\b|instagram\b)/.test(rest)||
       /\b(?:eletronicos?|pets?|joias|tecnologia|software|aplicativos?|turismo|viagem|brinquedos?|games?|automotivo|livros?)\b/.test(s))return;
  }
  return {category:category||'fashion',country,minAds:Math.max(50,minAds??0),
    limit:limit??(/\b(?:loja|marca)\b/.test(s)?1:3)};
}
async function read(path,fetchImpl,signal){
  if(!/^\/(?:examples\/[a-z]+\/meta|ads\/[a-z0-9][a-z0-9-]{0,60})\/$/.test(path))return '';
  const url=host+path;
  const max=512*1024;
  const timeout=AbortSignal.any([signal,AbortSignal.timeout(5000)]);
  try{
    timeout.throwIfAborted();
    const response=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',headers:{Accept:'text/html'},signal:timeout});
    if(!response.ok||response.redirected||response.url&&response.url!==url||
       Number(response.headers.get('content-length'))>max||
       !/^text\/html(?:;|$)/i.test(response.headers.get('content-type')||'')){
      await response.body?.cancel();return '';
    }
    const chunks=[];
    let size=0;
    for await(const chunk of response.body){
      if((size+=chunk.length)>max)return '';
      chunks.push(chunk);
    }
    timeout.throwIfAborted();
    return Buffer.concat(chunks).toString('utf8').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
  }catch{return ''}
}
function attr(attrs,key){
  const m=attrs.match(new RegExp('(?:^|\\s)'+key+'\\s*=\\s*(["\'])(.*?)\\1','i'));
  return m?m[2].replace(/&amp;/gi,'&'):'';
}
function has(attrs,cls){return attr(attrs,'class').split(/\s+/).includes(cls)}
function* elements(html,tag){
  for(const part of html.split(new RegExp('<'+tag+'\\b','i')).slice(1)){
    const start=part.indexOf('>'),end=part.indexOf('</'+tag+'>');
    if(start>=0&&end>start)yield [part.slice(0,start),part.slice(start+1,end)];
  }
}
function plain(v){
  return v.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&(?:nbsp|#160);/g,' ')
    .replace(/&(?:middot|#183);/g,'·').replace(/\s+/g,' ').trim();
}
function label(html,cls){
  const m=html.match(new RegExp('<(?:span|p|div)\\b[^>]*\\bclass=["\']'+cls+'["\'][^>]*>([^<]*)','i'));
  return m?plain(m[1]):'';
}
function slug(html){
  return html.match(/\shref=["']\/ads\/([a-z0-9][a-z0-9-]{0,60})\/["']/)?.[1];
}
function dates(html,now){
  const match=plain(html).match(/\bStarted ([A-Z][a-z]{2}) (\d{1,2}), (\d{4}) · (\d{1,5}) days?\b/);
  if(!match)return;
  const [,m,d,y,duration]=match;
  const month='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(m);
  const start=new Date(Date.UTC(+y,month,+d)),days=Number(duration);
  const snapshot=start.getTime()+days*day;
  const age=Math.floor(now/day)-Math.floor(snapshot/day);
  if(month===-1||start.getUTCDate()!==+d||days<7||!Number.isFinite(age)||age<0||age>60)return;
  return {days,start:start.toISOString().slice(0,10),snapshot:new Date(snapshot).toISOString().slice(0,10)};
}
function sampleCountry(html){
  // Only the dated editorial introduction describes the sample's market.
  // The company headquarters and words inside creatives are not evidence.
  const intro=plain(html.split(/<article\b/i,1)[0]);
  if(/\bData from [A-Z][a-z]+ \d{1,2}(?: to (?:[A-Z][a-z]+ )?\d{1,2})?, \d{4}, United States(?:\.|$)/.test(intro))return 'US';
}
function brands(html,now,minAds){
  const bySlug=new Map();
  for(const [attrs,body] of elements(html,'li')){
    if(!has(attrs,'s-brand')||!has(attrs,'ds-row'))continue;
    const id=slug(body),name=label(body,'ds-row__title'),count=label(body,'ds-num');
    if(id&&name&&/^\d{1,7}$/.test(count)&&Number(count)>=minAds)bySlug.set(id,{id,name,count:Number(count)});
  }
  for(const [attrs,body] of elements(html,'article')){
    if(!has(attrs,'ds-ad'))continue;
    const brand=bySlug.get(slug(body));
    if(!brand)continue;
    const id=body.match(/\shref=["']https:\/\/www\.facebook\.com\/ads\/library\/?\?id=([1-9]\d{0,39})["']/)?.[1];
    const image=body.match(/\ssrc=["'](\/media\/[a-z0-9-]+\.(?:webp|png|jpe?g))["']/i)?.[1];
    const when=dates(body,now);
    if(!id||!image||!when||brand.ad&&brand.ad.days>=when.days)continue;
    const [,format,cta]=label(body,'ds-ad__tag').split(/\s*·\s*/);
    const offerClue=label(body,'ds-ad__text').replace(/[<>\p{Cc}\p{Cf}]/gu,' ').trim()
      .slice(0,220).replace(/[\ud800-\udbff]$/,'').trim();
    const title=offerClue.split(' ').slice(0,4).join(' ').slice(0,45);
    brand.ad={id,...when,image:host+image,format,cta,title,offerClue};
  }
  return [...bySlug.values()].filter(b=>b.ad).sort((a,b)=>b.count-a.count||b.ad.days-a.ad.days);
}
function productPage(html,brand){
  let collection;
  for(const [,row] of elements(html,'li')){
    const kind=label(row,'ds-row__cat');
    for(const [attrs] of elements(row,'a')){
      if(!has(attrs,'more'))continue;
      const link=safeUrl(attr(attrs,'href'));
      if(!link)continue;
      const url=new URL(link);
      // The source sometimes labels store locators as products and shopping
      // categories as content. Ignore locators and only recognize alternate
      // category paths on the checked retailer's own domain.
      if(url.pathname==='/'||/(?:^|\.)(?:adradar\.digital|facebook\.com)$/.test(url.hostname)||
         /(?:^|[/-])(?:store-locator|stores|locations|login|account|cart|checkout|contact|support|help)(?:[./-]|$)/i.test(url.pathname))continue;
      const catalog=brand==='nike'&&url.hostname==='www.nike.com'&&/^\/w\/[^/]+$/.test(url.pathname)||
        brand==='crocs'&&url.hostname==='www.crocs.com'&&/^\/c\/[^/]+\/[^/]+/.test(url.pathname)||
        brand==='wayfair'&&url.hostname==='www.wayfair.com'&&/^\/brand\/bnd\/[^/]+\.html$/.test(url.pathname)||
        brand==='purple'&&url.hostname==='purple.com'&&/^\/mattresses\/[^/]+/.test(url.pathname)||
        brand==='ikea'&&url.hostname==='www.ikea.com'&&/^\/[a-z]{2}\/[a-z]{2}\/cat\/[^/]+/.test(url.pathname);
      if(!catalog&&!/^(?:Product|Collection)$/i.test(kind))continue;
      if(/\/(?:products?|p|dp)\/[^/]+/i.test(url.pathname))return link;
      collection??=link;
    }
  }
  return collection;
}
async function stores(message,{signal,fetchImpl=fetch,now=Date.now()}={}){
  const target=request(message);
  if(!target?.limit)return [];
  signal?.throwIfAborted();
  const combined=signal??new AbortController().signal;
  const path='/examples/'+target.category+'/meta/';
  const html=await read(path,fetchImpl,combined);
  signal?.throwIfAborted();
  const country=sampleCountry(html);
  if(target.country!=='ALL'&&target.country!==country)return [];
  const candidates=brands(html,Number(now),target.minAds);
  const rows=[],seen=new Set();
  // At most two simultaneous brand requests. Stop as soon as the requested
  // amount of dated samples with both a preview and a store page is available.
  for(let i=0;i<candidates.length&&rows.length<target.limit&&!combined.aborted;){
    const batch=candidates.slice(i,i+Math.min(2,target.limit-rows.length));
    i+=batch.length;
    const results=await Promise.all(batch.map(async brand=>{
      const storePage=productPage(await read('/ads/'+brand.id+'/',fetchImpl,combined),brand.id);
      if(!storePage)return;
      const {id,days,start,snapshot,title,format,cta,image}=brand.ad;
      const ad={ad_id:id,page_name:brand.name,days_running:days,start_date:start,title,format,cta,image_url:image};
      const row=analyze([{name:'amostra.json',text:JSON.stringify([ad])}]).rows[0];
      const domain=new URL(storePage).hostname.replace(/^www\./,'');
      return {...row,...(country&&{country}),category:target.category,storeAds:brand.count,snapshot,sourceUrl:host+path,storePage,domain,offerClue:brand.ad.offerClue};
    }));
    signal?.throwIfAborted();
    for(const row of results)if(row&&!seen.has(row.id)){
      seen.add(row.id);rows.push(row);
    }
  }
  return rows;
}
module.exports={stores};
