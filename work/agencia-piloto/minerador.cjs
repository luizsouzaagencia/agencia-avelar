'use strict';

// Read only the exported ad data. No network, browser, scraper, HTML renderer
// or executable content. Input formats follow mandarrari-del/minerador-ofertas.
const maxBytes=4*1024*1024,maxRows=4000;
const library='https://www.facebook.com/ads/library/?id=';
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const invalid=message=>{throw Object.assign(new Error(message),{status:400})};
const rowLimit=()=>invalid('Selecione até 4.000 anúncios por análise, incluindo as repetições.');
const asString=v=>typeof v==='string'?v.trim():Number.isSafeInteger(v)?String(v):'';
const numericID=v=>/^[1-9]\d{0,39}$/.test(asString(v))?asString(v):'';
const count=(v,min=0)=>{
  const s=asString(v);
  return /^\d{1,9}$/.test(s)&&Number(s)>=min?Number(s):null;
};
function clean(v,size) {
  if(typeof v!=='string')return '';
  return v.slice(0,size*8).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
    .replace(/<[^>]*>/g,' ').replace(/[<>\p{Cc}\p{Cf}]/gu,' ')
    .replace(/&(?:nbsp|lt|gt);/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"')
    .replace(/\s+/gu,' ').trim().slice(0,size).replace(/[\ud800-\udbff]$/,'').trim();
}
// Pure URL validation for display. Never resolve, fetch, unwrap redirects or
// build destinations from captions. This is not a network request policy.
function publicUrl(value){
  if(typeof value!=='string'||value.length>4096)return null;
  const s=value.trim();
  if(!/^https:\/\/[^/?#]+/i.test(s)||/^https:\/\/[^/?#]*@/i.test(s)||
    /[<>"\\\s\p{Cc}\p{Cf}]|%(?:3c|3e|0a|0d|00)/iu.test(s))return null;
  try{
    const u=new URL(s),h=u.hostname;
    if(u.username||u.password||h.length>253||u.href.length>4096||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(h)||
      /\.(?:localhost|local|internal|lan|home|corp|intranet|test|example|invalid|onion|arpa)$/.test(h)||
      /(?:^|\.)(?:nip\.io|sslip\.io|localtest\.me|lvh\.me)$/.test(h))return null;
    return u;
  }catch{return null}
}
const tracking=/^(?:utm_.+|hsa_.+|mc_(?:cid|eid)|fbclid|gclid|dclid|gclsrc|gbraid|wbraid|msclkid|ttclid|srsltid|twclid|igshid|igsh|clickid|ref|ref_src|referrer|_ga|_gl|_fbp|_fbc|mkt_tok)$/i;
function safeUrl(value,media=false){
  const u=publicUrl(value);
  if(!u)return '';
  if(/(?:^|\.)facebook\.com$/.test(u.hostname)&&/^\/ads\/library(?:\/|$)/i.test(u.pathname))return '';
  // A CDN signature can cover the encoding, order, case and duplicate keys.
  if(media)return u.href;
  u.hash='';
  if(u.search)u.search=u.search.slice(1).split('&').filter(item=>{
    const key=item.split('=',1)[0];
    try{return !tracking.test(decodeURIComponent(key))}catch{return false}
  }).join('&');
  return u.href;
}
function fromLibrary(value) {
  const u=publicUrl(value);
  if(!u||!['https://facebook.com','https://www.facebook.com','https://m.facebook.com'].includes(u.origin)||
    !/^\/ads\/library\/?$/.test(u.pathname)||u.searchParams.getAll('id').length!==1)return '';
  return numericID(u.searchParams.get('id'));
}
const products=['link_url','product_url','destination_url','landing_page_url','website_url','target_url','outbound_url','url_produto','link'];
const images=['image_url','original_image_url','resized_image_url','watermarked_resized_image_url','photo_url','image_src','image'];
const previews=['video_preview','video_preview_image_url','thumbnail_url','preview_image_url','thumbnail'];
const videos=['video_url','video_hd_url','video_sd_url','video_src','video'];
function list(v){
  if(typeof v==='string'&&v.startsWith('[')&&v.length<65536){
    try{v=JSON.parse(v)}catch{return []}
  }
  return Array.isArray(v)?v.slice(0,64):v?[v]:[];
}
function links(ad,snapshot,evidence){
  const sources=[ad,snapshot,...list(ad.cards),...list(snapshot.cards)].filter(record);
  function first(keys,media=false,arrayKey=''){
    for(const src of sources){
      for(const key of keys){
        const url=safeUrl(src[key],media);
        if(url&&(!evidence||(media?evidence.media:evidence.products).has(url)))return url;
      }
      if(!arrayKey)continue;
      for(const entry of list(src[arrayKey])){
        const candidates=record(entry)?[...keys.map(k=>entry[k]),...(keys===previews?[]:[entry.url,entry.src])]:
          keys===previews?[]:[entry];
        for(const raw of candidates){
          const url=safeUrl(raw,true);
          if(url&&(!evidence||evidence.media.has(url)))return url;
        }
      }
    }
    return '';
  }
  const productUrl=first(products);
  const imageUrl=first(images,true,'images')||first(previews,true,'videos');
  const videoUrl=first(videos,true,'videos');
  // Old HTTP exports retain the descriptive domain only. Do not make an
  // HTTPS link up for a destination that did not provide one.
  const old=!evidence&&typeof ad.link_url==='string'&&/^http:\/\//i.test(ad.link_url)?
    publicUrl(ad.link_url.replace(/^http:/i,'https:')):null;
  const domain=(productUrl?new URL(productUrl).hostname:old?.hostname||'').replace(/^www\./,'');
  return {domain,...(productUrl&&{productUrl}),...(imageUrl&&{imageUrl}),...(videoUrl&&{videoUrl})};
}
function isoDate(s) {
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';
  const ms=Date.parse(s);
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s?s:'';
}
function collected(s) {
  if(typeof s!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s)||!isoDate(s.slice(0,10)))return null;
  const t=Date.parse(s);
  return Number.isFinite(t)?t:null;
}
function activeStatus(v) {
  if(v===true||/^(?:true|1|ativo|active)$/i.test(asString(v)))return true;
  if(v===false||/^(?:false|0|inativo|inactive|encerrado)$/i.test(asString(v)))return false;
  return null;
}
function column(key){
  return key.trim().replace(/([a-z0-9])([A-Z])/g,'$1_$2').toLowerCase().replace(/[ -]+/g,'_');
}
function fieldsOf(input){
  if(!record(input))return {};
  return Object.fromEntries(Object.entries(input).map(([k,v])=>[column(k),v]));
}

// The repository's CSV stores the ID in library_url. Preserve quoted
// separators, doubled quotes, CRLF, BOM and line breaks inside cells.
function csv(source,add) {
  let columns,fields=[],cell='',quoted=false,closed=false;
  const separator=source.match(/[;,\t]/)?.[0]||';';
  const malformed=()=>invalid('CSV inválido. Confira as aspas e o separador das colunas.');
  function endCell(){
    if(fields.length>=100)malformed();
    fields.push(cell.trim());cell='';closed=false;
  }
  function endRow(){
    endCell();
    if(fields.length>1||fields[0]){
      if(!columns){
        columns=fields.map(column);
        if(columns.some(k=>!k)||new Set(columns).size!==columns.length||
          !columns.some(k=>['library_url','ad_id','ad_archive_id'].includes(k)))
          invalid('O CSV precisa de um cabeçalho com library_url ou ad_id. Use a planilha de ofertas da Biblioteca de Anúncios.');
      }else add(fields.length===columns.length?Object.fromEntries(columns.map((k,i)=>[k,fields[i]])):null);
    }
    fields=[];
  }
  for(let i=0;i<source.length;i++){
    const c=source[i];
    if(quoted){
      if(c!=='"')cell+=c;
      else if(source[i+1]==='"'){cell+='"';i++}
      else {quoted=false;closed=true}
    }else if(c===separator)endCell();
    else if(c==='\r'||c==='\n'){
      endRow();
      if(c==='\r'&&source[i+1]==='\n')i++;
    }else if(closed){
      if(c!==' '&&c!=='\t')malformed();
    }else if(c==='"'){
      if(cell.trim())malformed();
      cell='';quoted=true;
    }else cell+=c;
  }
  if(quoted)malformed();
  endRow();
}
function json(source,add) {
  let data;
  try{
    // Large numeric IDs can exceed Number.MAX_SAFE_INTEGER. Read the original
    // token directly so that ID and link never point at a rounded neighbour.
    data=JSON.parse(source,(key,v,ctx)=>{
      if(typeof v==='number'&&['ad_id','ad_archive_id','page_id','collation_id'].includes(column(key)))
        return ctx?.source??asString(v);
      return v;
    });
  }catch{invalid('JSON inválido. Escolha o arquivo exportado pelo minerador de ofertas.')}
  const rows=Array.isArray(data)?data:data?.ads;
  if(!Array.isArray(rows))invalid('O JSON deve conter uma lista de anúncios ou um objeto com a lista ads.');
  if(rows.length>maxRows)rowLimit();
  const at=collected(data.scraped_at);
  for(const row of rows)add(row,at);
}
function normalize(input,at,evidence){
  if(!record(input))return null;
  const ad=fieldsOf(input);
  const raw=ad.ad_id??ad.ad_archive_id;
  const linked=fromLibrary(ad.library_url);
  const id=raw==null||raw===''?linked:numericID(raw);
  if(!id||linked&&id!==linked||evidence&&(!evidence.ids.has(id)||ad.library_url&&!linked))return null;
  const snapshot=fieldsOf(ad.snapshot??ad.creative);
  const firstCard=snapshot.cards?.[0]??ad.cards?.[0];
  const page=clean(ad.page_name||snapshot.page_name,120),pageId=numericID(ad.page_id??snapshot.page_id);
  const collation=asString(ad.collation_id);
  const active=activeStatus(ad.is_active),start=isoDate(ad.start_date);
  let days=count(ad.days_running);
  const variants=count(ad.variants??ad.collation_count,1);
  // Derive only from recorded dates, never from the current computer clock.
  if(days===null&&ad.days_running==null&&start){
    const end=isoDate(ad.end_date);
    const until=active===false&&end?Date.parse(end):active===true?at:null;
    if(until!=null&&until>=Date.parse(start))days=Math.max(1,Math.round((until-Date.parse(start))/86400000));
  }
  const score=days===null||variants===null?null:days+2*variants;
  const stage=active===false?'encerrado':days===null?'outro':days>=7?'persistente':variants>=3?'recente':'outro';
  const row={id,page:page||(pageId?'Página '+pageId:'Anunciante desconhecido'),
    title:clean(ad.title||snapshot.title||firstCard?.title,160),
    body:clean(ad.body?.text||ad.body||snapshot.body?.text||snapshot.body||firstCard?.body,240),
    days,variants,score,format:clean(ad.format||snapshot.display_format,40),
    ...links(ad,snapshot,evidence),cta:clean(ad.cta||snapshot.cta_text||firstCard?.cta_text,70),start,active,url:library+id,stage};
  const nicheHint=clean(ad.nicho||ad.niche||ad.categoria||ad.category||snapshot.category,80);
  if(nicheHint)row.nicheHint=nicheHint;
  return {row,at,pageId,name:page.toLocaleLowerCase('pt-BR'),
    creative:/^[a-zA-Z0-9_-]{1,80}$/.test(collation)&&collation!=='0'?collation:''};
}
const compare=(a,b)=>(b.score??-1)-(a.score??-1)||(b.days??-1)-(a.days??-1)||
  (b.variants??-1)-(a.variants??-1)||a.id.length-b.id.length||a.id.localeCompare(b.id);
function preferred(item,previous){
  if(!previous)return true;
  if(item.at!==previous.at)return (item.at??-Infinity)>(previous.at??-Infinity);
  // A matching CSV and JSON can have identical metrics. The JSON usually
  // carries more evidence about the page, active state and creative group.
  const order=compare(item.row,previous.row);
  if(order)return order<0;
  const metadata=v=>Number(!!v.pageId)+Number(!!v.creative)+Number(v.row.active!==null)+Number(!!v.name);
  return metadata(item)>metadata(previous);
}
function analyze(files){return analyzeFiles(files,null)}
function analyzeFiles(files,evidence){
  if(!Array.isArray(files)||!files.length||files.length>4)invalid('Selecione de um a quatro arquivos CSV ou JSON de anúncios.');
  let total=0,discarded=0;
  const ids=new Map();
  for(const file of files){
    if(typeof file?.name!=='string'||!(/\.(?:json|csv)$/i.test(file.name))||typeof file.text!=='string')
      invalid('Use arquivos CSV ou JSON de anúncios em formato de texto.');
    if(Buffer.byteLength(file.text)>maxBytes)invalid('Cada arquivo pode ter até 4 MB.');
    const source=file.text.replace(/^\uFEFF/,'').trim();
    if(!source)invalid('Um dos arquivos está vazio. Escolha uma exportação com anúncios.');
    let valid=0;
    const parse=/\.json$/i.test(file.name)?json:csv;
    parse(source,(value,at=null)=>{
      if(++total>maxRows)rowLimit();
      const item=normalize(value,evidence?null:at,evidence);
      if(!item){discarded++;return}
      valid++;
      const previous=ids.get(item.row.id);
      const best=preferred(item,previous)?item:previous,other=best===item?previous:item;
      // A CSV and its JSON may carry complementary links. Only fill omissions
      // on the same ID with compatible page, collection time and destination.
      if(other&&(!best.pageId||!other.pageId||best.pageId===other.pageId)&&
         (best.at==null||other.at==null||best.at===other.at)&&
         (!best.row.productUrl||!other.row.productUrl||best.row.productUrl===other.row.productUrl)){
        if(!best.row.productUrl&&other.row.productUrl){
          best.row.productUrl=other.row.productUrl;best.row.domain=other.row.domain;
        }
        for(const key of ['imageUrl','videoUrl','nicheHint'])if(!best.row[key]&&other.row[key])best.row[key]=other.row[key];
      }
      ids.set(item.row.id,best);
    });
    if(!valid)invalid('Um dos arquivos não tem anúncios válidos. Confira ad_id ou o link da Biblioteca de Anúncios.');
  }
  // CSV has no page_id. Resolve a name to an ID only when it identifies
  // exactly one advertiser in the batch. Keep unknown advertisers separate.
  const pages=new Map(),groups=new Map(),counts=new Map();
  for(const {name,pageId} of ids.values()){
    if(name&&pageId)pages.set(name,!pages.has(name)||pages.get(name)===pageId?pageId:null);
  }
  for(const {row,pageId,name,creative} of ids.values()){
    const advertiser=pageId||pages.get(name);
    const key=advertiser?'page:'+advertiser:name?'name:'+name:'unknown:'+row.id;
    if(advertiser||name){
      const n=counts.get(key)||{page:row.page,count:0};
      n.count++;counts.set(key,n);
    }
    const group=creative?JSON.stringify([key,creative]):'ad:'+row.id;
    const previous=groups.get(group);
    // Keep a single real ad as the representative, not a synthetic score
    // combining the age of one campaign with another one's variant count.
    if(!previous||compare(row,previous)<0)groups.set(group,row);
  }
  const rows=[...groups.values()].sort(compare).slice(0,1000);
  const advertisers=[...counts.values()].sort((a,b)=>b.count-a.count||a.page.localeCompare(b.page,'pt-BR')).slice(0,10);
  return {total,unique:ids.size,grouped:groups.size,discarded,rows,advertisers};
}
function fromWeb(text,sources){
  if(typeof text!=='string'||Buffer.byteLength(text)>maxBytes||!Array.isArray(sources))return null;
  const open=/^[ \t]*```orbita-ads[ \t]*\r?\n/im.exec(text);
  if(!open)return null;
  const response=text.slice(open.index+open[0].length);
  const end=response.search(/^[ \t]*```[ \t]*\r?$/m);
  if(end<0)return null;
  const payload=response.slice(0,end).trim();
  if(!payload.startsWith('{'))return null;
  const evidence={ids:new Set(),products:new Set(),media:new Set()};
  for(const src of sources){
    const id=fromLibrary(src);
    if(id){evidence.ids.add(id);continue}
    const product=safeUrl(src),media=safeUrl(src,true);
    if(product)evidence.products.add(product);
    if(media)evidence.media.add(media);
  }
  if(!evidence.ids.size)return null;
  // Only the search provider's source list attests a URL. Never use a
  // citation written into the response itself to authorize its own links.
  try{return analyzeFiles([{name:'pesquisa.json',text:payload}],evidence)}
  catch(e){if(e.status===400)return null;throw e}
}
// References can be product or collection pages. They never override the
// original destination from ad data and the server never fetches these URLs.
function relatedPage(value,domain){
  const url=safeUrl(value);
  if(!url||!domain)return '';
  const {hostname,pathname,port}=new URL(url);
  if(port||hostname.replace(/^www\./,'')!==domain.toLowerCase().replace(/^www\./,'')||
    pathname==='/'||/(?:^|\/)(?:account|login|logout|stores|store-locator|help|privacy|search|cart|checkout|contact|redirect|out|support)(?:[.\/-]|$)/i.test(pathname))return '';
  return url;
}
module.exports={analyze,fromWeb,safeUrl,relatedPage};
