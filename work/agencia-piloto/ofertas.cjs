'use strict';

const niches=require('./nichos.cjs');
const {downloadable}=require('./creative-download.cjs');
const {safeUrl,relatedPage}=require('./minerador.cjs');
const uuid=x=>typeof x==='string'&&/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(x);
const adID=x=>typeof x==='string'&&/^[1-9]\d{0,39}$/.test(x);
const clean=(x,n)=>typeof x==='string'?x.slice(0,n).replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim():'';
const fold=x=>x.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const count=(x,min)=>Number.isInteger(x)&&x>=min&&x<=999999999?x:null;
const unknown='Anunciante desconhecido';
const storeKey=({domain,page})=>domain?'domain:'+domain:fold(page)===fold(unknown)?null:'page:'+fold(page);
const pageSize=12;
function fail(message,status=400){throw Object.assign(new Error(message),{status})}
function validateOwner(owner){if(!uuid(owner))fail('Abra o Órbita no seu Mac.',401)}
function formatKey(format) {
  const key=fold(format).toUpperCase();
  if(['IMAGEM','IMAGE','PHOTO','FOTO'].includes(key))return 'IMAGE';
  if(['CARROSSEL','CAROUSEL','MULTI_IMAGES'].includes(key))return 'CAROUSEL';
  return key;
}

const metaRoot='https://www.facebook.com/ads/library/?';
const bloomReport=/^https:\/\/bloom10x\.com\/breakdowns\/([a-z0-9-]+)$/;
const radarRoot='https://adradar.digital/';
const country=x=>typeof x==='string'&&/^(?:[A-Z]{2}|ALL)$/.test(x);
function metaSource(raw,row){
  // The ordinary destination sanitizer excludes library URLs. Only this
  // exact path and a single value per filter form a page-level observation.
  if(typeof raw!=='string'||raw.length>4096||!raw.startsWith(metaRoot)||
    /[#\\<>"\s\p{Cc}\p{Cf}]/u.test(raw)||!adID(row.pageId)||!country(row.country))return '';
  const params=new URL(raw).searchParams;
  const keys=[...params.keys()].map(k=>k.toLowerCase());
  if(new Set(keys).size!==keys.length||params.get('active_status')!=='active'||params.get('ad_type')!=='all'||
     params.get('country')!==row.country||params.get('view_all_page_id')!==row.pageId)return '';
  // Preserve public evidence only, never cookies or incidental session data.
  return metaRoot+'active_status=active&ad_type=all&country='+row.country+'&view_all_page_id='+row.pageId;
}
function publicLink(value,media=false){
  const link=safeUrl(value,media);
  if(!link)return '';
  const u=new URL(link);
  if(u.hash)return '';
  for(const key of u.searchParams.keys()){
    if(/^(?:cookie|setcookie|session(?:id|key|token)?|(?:access|refresh|id|csrf)?token|authorization|auth|api(?:key|secret)|password|secret|sid|fbdtsg|cuser|xs|datr|lsd)$/i.test(key.replace(/[-_]/g,'')))return '';
  }
  return link;
}
function webMedia(value,sourceUrl,video){
  const link=publicLink(value,true);
  if(!link||!sourceUrl)return '';
  const u=new URL(link);
  if(u.port)return '';
  if(sourceUrl.startsWith(radarRoot))return !video&&/^https:\/\/adradar\.digital\/media\/[a-z0-9-]+\.(?:webp|png|jpe?g)$/i.test(link)?link:'';
  const slug=sourceUrl.match(bloomReport)?.[1];
  if(slug)return !video&&link.startsWith('https://bloom10x.com/images/breakdowns/'+slug+'/')&&
    /^\/images\/breakdowns\/[a-z0-9-]+\/ad-[a-z0-9-]+\.(?:jpe?g|webp|png)$/.test(u.pathname)&&!u.search?link:'';
  if(sourceUrl.startsWith(metaRoot)&&/(^|\.)(?:fbcdn\.net|cdninstagram\.com)$/.test(u.hostname)&&
     (video?/\.(?:mp4|webm)$/i:/\.(?:webp|png|jpe?g|avif|gif)$/i).test(u.pathname))return link;
  return '';
}

// Only the server's web result can supply a separate observation of a store.
function storeInfo(latest,source){
  if(source!=='web')return {};
  const info={};
  const storePage=publicLink(latest.storePage);
  if(storePage)info.storePage=storePage;
  const raw=latest.sourceUrl,url=publicLink(raw);
  if(url.startsWith(radarRoot)){
    info.sourceUrl=url;
    if(latest.country==='US')info.country='US';
  }else{
    if(url===raw&&bloomReport.test(url)&&latest.country==='US'&&adID(latest.pageId))info.sourceUrl=url;
    else info.sourceUrl=metaSource(raw,latest);
    if(!info.sourceUrl)return storePage?{storePage}:{};
    info.country=latest.country;info.pageId=latest.pageId;
  }
  if(typeof latest.approximate==='boolean')info.approximate=latest.approximate;
  const ads=count(latest.storeAds,0);
  if(ads!==null)info.storeAds=ads;
  const s=latest.snapshot;
  if(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Date.parse(s)<=Date.now()&&
      new Date(s).toISOString().slice(0,10)===s)info.snapshot=s;
  return info;
}
// A product sample is a separate observation, never the advertiser's total or
// the number of variants in one card. Only a verified web creative may own it.
function productInfo(latest,page,productUrl,days,store){
  const proof=latest.productProof;
  if(!proof||latest.active!==true||days===null||!productUrl||
     latest.page!==page||proof.page!==page||fold(page)===fold(unknown)||
     publicLink(proof.productUrl)!==productUrl)return;
  const {country,snapshot,observations}=proof;
  const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
    Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  if(!['BR','PT','ES'].includes(country)||!validDate(snapshot)||Date.parse(snapshot)>Date.now()||
     latest.country!=null&&latest.country!==country||latest.snapshot!=null&&latest.snapshot!==snapshot||
     store.sourceUrl&&(store.country!==country||store.snapshot!==snapshot)||
     !Array.isArray(observations)||observations.length<=30||observations.length>4000)return;
  const ids=new Map(),when=Date.parse(snapshot);
  let recent=false;
  for(const observation of observations){
    if(!adID(observation?.id)||!validDate(observation.start))return;
    const {id,start}=observation;
    const age=(when-Date.parse(start))/86400000;
    if(age<0||ids.has(id)&&ids.get(id)!==start)return;
    if(age<6)recent=true;
    ids.set(id,start);
  }
  const start=ids.get(latest.id);
  if(ids.size<=30||recent&&ids.size<50||!start||latest.start&&latest.start!==start||(when-Date.parse(start))/86400000!==days)return;
  return {country,snapshot,start,productAds:ids.size,
    productProof:{country,snapshot,page,productUrl,observations:Array.from(ids,([id,start])=>({id,start}))}};
}
// Never splice together metrics from different observations. In particular,
// a later record with unknown activity must not inherit an earlier active flag.
function merge(latest,older={},source){
  const id=latest.id;
  const field=(key,n)=>clean(latest[key],n)||clean(older[key],n);
  const store=storeInfo(latest,source);
  const checked=source==='web'&&latest.creativeVerified===true;
  const media=key=>{
    if(checked)return webMedia(latest[key],metaRoot,key==='videoUrl');
    // A dated store sample must carry its own authorized creative. Regular
    // exports and search citations were separately checked by the importer.
    if(source==='web'&&latest.sourceUrl)return webMedia(latest[key],store.sourceUrl,key==='videoUrl');
    return publicLink(latest[key],true)||publicLink(older[key],true);
  };
  const productUrl=publicLink(latest.productUrl)||(!checked&&publicLink(older.productUrl));
  const imageUrl=media('imageUrl'),videoUrl=media('videoUrl');
  const host=field('domain',253);
  const domain=(store.storePage||productUrl?new URL(store.storePage||productUrl).hostname:/^[a-z0-9.-]+$/i.test(host)?host:'')
    .toLowerCase().replace(/^www\./,'');
  const relatedUrl=relatedPage(source==='web'&&publicLink(latest.relatedUrl),domain)||(!checked&&relatedPage(publicLink(older.relatedUrl),domain));
  const local=latest.changes||older.changes;
  const changes=local&&{title:clean(local.title,160),relatedUrl:relatedPage(publicLink(local.relatedUrl),domain),...(local.niche&&niches.valid(local.niche)&&{niche:local.niche})};
  const days=count(latest.days,0),variants=count(latest.variants,1);
  const active=typeof latest.active==='boolean'?latest.active:null;
  const score=days===null||variants===null?null:days+2*variants;
  const stage=active===false?'encerrado':days===null?'outro':days>=7?'persistente':variants>=3?'recente':'outro';
  let page=clean(latest.page,120);
  if(!page||fold(page)===fold(unknown))page=clean(older.page,120)||unknown;
  const verified=checked&&downloadable({id,imageUrl,videoUrl,format:latest.format,creativeVerified:true});
  return {id,page,nicheHint:field('nicheHint',80),category:field('category',60),title:field('title',160),body:field('body',240),days,variants,score,format:field('format',40),
    domain,...(productUrl&&{productUrl}),...(imageUrl&&{imageUrl}),...(videoUrl&&{videoUrl}),
    cta:field('cta',70),start:field('start',10),active,url:'https://www.facebook.com/ads/library/?id='+id,stage,
    ...(verified&&{creativeVerified:true,multipleVariants:latest.multipleVariants===true}),
    ...store,...(verified&&productInfo(latest,page,productUrl,days,store)),
    ...(relatedUrl&&{relatedUrl}),...(changes&&{changes})};
}
const filters={
  escala:'escala=1',todos:'1',salvos:'saved=1',recentes:'active=1 AND days<7',encerrados:'active=0',
  lojas:'escala=1 AND store_key IS NOT NULL'
};
const order='escala DESC, score DESC, at DESC, length(ad_id), ad_id';

function searchText(row,niche){
  return fold([niches.labels[niche],row.id,row.page,row.changes?.title||row.title,row.body,row.domain,row.cta,row.format].join(' '));
}

// O anúncio é uma referência de terceiros. Só passam para o chat campos
// públicos da ficha, nunca a exportação, as provas completas ou a URL da mídia.
const normalized=s=>fold(s||'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const credential=/\b(?:password|senha|secret|bearer|authorization|(?:access|refresh|id)?[_ -]?token|session(?:id)?|api[_ -]?key|cookie|chave privada)\b|\b(?:sk|ghp|github_pat|xoxb|shpat)[_-]|[\w+/=-]{48,}/i;
function excerpt(text,n){
  const s=clean(text,n).replace(/(?:https?:\/\/|www\.|data:)\S+|\S+@\S+/gi,'').replace(/[<>]/g,'').trim();
  return credential.test(s)?'':s;
}
function referenceLink(raw){
  const link=publicLink(raw);
  if(!link||link.length>512)return '';
  const url=new URL(link);
  if(url.port||credential.test(url.pathname)||/%(?:25|40|2f)/i.test(url.pathname))return '';
  for(const [key,value] of url.searchParams){
    if(!/^(?:p|id|item|product_id|variant|sku|page_id)$/i.test(key)||!/^[\w-]{1,36}$/.test(value))return '';
  }
  return link;
}
function reference(row,record){
  const page=excerpt(row.page,120)||unknown,body=excerpt(row.body,240);
  const title=excerpt(row.changes?.title,160)||excerpt(row.title,160)||body.slice(0,90)||'Campanha de '+page;
  const offer={id:record.ad_id,title,page,body,cta:excerpt(row.cta,70),format:row.videoUrl&&record.source==='web'?'VIDEO':excerpt(row.format,40),
    niche:niches.labels[record.niche]||niches.labels.indefinido,source:record.source,
    url:metaRoot+'id='+record.ad_id,material:'Somente metadados e texto da ficha. Mídia não analisada.'};
  if(record.at>0&&record.at<=8640000000000000)offer.recordedAt=new Date(record.at).toISOString();
  const productUrl=referenceLink(row.productUrl);
  const relatedUrl=referenceLink(row.changes?.relatedUrl??row.relatedUrl);
  if(productUrl)offer.productUrl=productUrl;
  else if(relatedUrl)offer.relatedUrl=relatedUrl;
  if(typeof row.active==='boolean')offer.active=row.active;
  if(count(row.days,0)!==null)offer.days=row.days;
  if(count(row.variants,1)!==null)offer.variants=row.variants;
  if(record.source==='web'){
    if(country(row.country))offer.country=row.country;
    if(/^\d{4}-\d{2}-\d{2}$/.test(row.snapshot))offer.snapshot=row.snapshot;
    const sourceUrl=metaSource(row.sourceUrl,row)||referenceLink(row.sourceUrl);
    if(sourceUrl)offer.sourceUrl=sourceUrl;
    if(sourceUrl&&count(row.storeAds,0)!==null){
      offer.storeAds=row.storeAds;
      if(typeof row.approximate==='boolean')offer.approximate=row.approximate;
    }
    if(row.productProof&&productUrl&&count(row.productAds,31)!==null)offer.productAds=row.productAds;
  }
  return offer;
}

function offerQuery(message){
  const text=fold(clean(message));
  // Preserve IDs as strings, including values larger than Number.MAX_SAFE_INTEGER.
  const ids=new Set();
  for(const m of text.matchAll(/(?:^|[\s([])id\b\s*[:#-]?\s*([^\s)\],;.!?]*)|\b(?:anuncio|oferta)\s*#(\d+)\b/g))ids.add(m[1]??m[2]);
  for(const m of text.matchAll(/https:\/\/(?:www\.|m\.)?facebook\.com\/ads\/library\/?\?[^\s)]+/g)){
    for(const id of new URL(m[0]).searchParams.getAll('id'))ids.add(id);
  }
  if(ids.size)return {id:ids.size===1?[...ids][0]:''};
  const quote=text.match(/["“«‘']([^"”»’']{1,240})["”»’']/);
  if(quote)return {query:normalized(quote[1])};
  const terms=text.replace(/^.*?\b(?:oferta|anuncio|produto)\b\s*|^remodel[ae]r?\s+/,'')
    .replace(/^(?:(?:minerad[ao]|salv[ao]|do minerador|chamad[ao]|de|do|da)\b\s*)*[:\s]*/,'')
    .split(/[,.!?;\n]|(?:^|\s)(?:para|pra|pro|com|sem|usando|seguindo|e crie|no modelo|(?:antes|depois) de (?:assistir|ver|ler|analisar|estudar)|e (?:assista|veja|leia|analise|estude))\s+/)[0];
  const query=normalized(terms);
  if(/^\d{6,}$/.test(query))return {id:query};
  if(/^(?:essa|esta|aquela|ela|primeira|segunda|terceira|anterior|mesma|ultima|dela|isso)$/.test(query))return {};
  return {query};
}
function matchOffer(query,row){
  const title=normalized(row.changes?.title||row.title),page=normalized(row.page);
  if(query===title)return 4;
  const contains=s=>(' '+s+' ').includes(' '+query+' ');
  if(contains(title)||contains(page))return 3;
  if(contains(normalized(row.title))||contains(normalized(row.body)))return 2;
  const words=query.split(' ').filter(w=>w.length>2||/^\d+$/.test(w));
  const fields=new Set((title+' '+page).split(' '));
  return words.length>=2&&words.every(w=>fields.has(w))?1:0;
}
function groupOffer(row){
  // Um domínio ou um título sozinho não identifica uma oferta. Não misture
  // anunciantes homônimos, nem deduza que a loja inteira é o produto.
  if(!row.productUrl||!row.page||row.page===unknown)return row.id;
  const url=new URL(row.productUrl);
  url.pathname=url.pathname.replace(/\/+$/,'');
  url.searchParams.sort();
  const scope=url.pathname==='/'&&!url.search?normalized(row.changes?.title||row.title):'produto';
  if(!scope)return row.id;
  return JSON.stringify([row.pageId||normalized(row.page),url.href,scope]);
}

function createOffers(db){
  db.exec(`CREATE TABLE IF NOT EXISTS mining_offers(
    owner TEXT NOT NULL, ad_id TEXT NOT NULL, data TEXT NOT NULL, searchable TEXT NOT NULL,
    format TEXT NOT NULL, active INTEGER, days INTEGER, score INTEGER, escala INTEGER NOT NULL,
    store_key TEXT, volume_day TEXT, saved INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, source TEXT NOT NULL,
    chat TEXT, run TEXT, PRIMARY KEY(owner,ad_id)
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS mining_order ON mining_offers(owner,escala DESC,score DESC,at DESC);
  CREATE TABLE IF NOT EXISTS mining_backfills(owner TEXT PRIMARY KEY);`);
  const sql=text=>db.prepare(text);
  // Classify pre-existing offers in the same transaction as the schema change.
  // Never rebuild the ads or their owner, chat and bookmark associations.
  if(!sql('PRAGMA table_info(mining_offers)').all().some(c=>c.name==='niche'))atomic(()=>{
    db.exec("ALTER TABLE mining_offers ADD COLUMN niche TEXT NOT NULL DEFAULT 'indefinido'");
    const update=sql('UPDATE mining_offers SET niche=?,searchable=? WHERE owner=? AND ad_id=?');
    for(const {data,owner,ad_id} of sql('SELECT data,owner,ad_id FROM mining_offers').iterate()){
      const row=JSON.parse(data),niche=niches.classify(row);
      update.run(niche,searchText(row,niche),owner,ad_id);
    }
  });
  db.exec('CREATE INDEX IF NOT EXISTS mining_niche ON mining_offers(owner,niche,escala)');
  // Reclassify only explicit topic hints. Manually edited niches win.
  atomic(()=>{
    const update=sql('UPDATE mining_offers SET niche=?,searchable=? WHERE owner=? AND ad_id=?');
    const topics=sql(`SELECT owner,ad_id,niche,data FROM mining_offers
      WHERE json_extract(data,'$.nicheHint') IN ('pedagogia','receitas para emagrecer','receitas','relacionamento')
      AND json_extract(data,'$.changes.niche') IS NULL`);
    for(const {owner,ad_id,niche,data} of topics.all()){
      const row=JSON.parse(data),next=niches.classify(row);
      if(niche!==next)update.run(next,searchText(row,next),owner,ad_id);
    }
  });
  const prior=sql('SELECT data,at,source,chat,run FROM mining_offers WHERE owner=? AND ad_id=?');
  const write=sql(`INSERT INTO mining_offers(owner,ad_id,data,searchable,format,active,days,score,escala,store_key,volume_day,at,source,chat,run,niche)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,ad_id) DO UPDATE SET
      data=excluded.data,searchable=excluded.searchable,format=excluded.format,active=excluded.active,
      days=excluded.days,score=excluded.score,escala=excluded.escala,store_key=excluded.store_key,
      volume_day=excluded.volume_day,at=excluded.at,source=excluded.source,chat=excluded.chat,run=excluded.run,niche=excluded.niche`);
  function atomic(fn){
    db.exec('SAVEPOINT orbita_mining');
    try{const out=fn();db.exec('RELEASE orbita_mining');return out}
    catch(err){db.exec('ROLLBACK TO orbita_mining; RELEASE orbita_mining');throw err}
  }
  function ingest(owner,rows,meta,historical=false){
    const seen=new Set();
    const earliest=new Date(Date.now()-60*86400000).toISOString().slice(0,10);
    let added=0,updated=0;
    for(const incoming of rows){
      if(!adID(incoming?.id)){
        if(historical)continue;
        fail('Identificador de anúncio inválido.');
      }
      const id=incoming.id,existing=prior.get(owner,id);
      const old=existing&&JSON.parse(existing.data);
      const keep=existing&&(existing.at>meta.at||historical&&existing.at===meta.at);
      const {at,source,chat,run}=keep?existing:meta;
      const row=keep?merge(old,incoming,source):merge(incoming,old,source);
      const {format,days,variants,active,score}=row;
      const niche=niches.classify(row),text=searchText(row,niche);
      const scale=active===true&&days>=7&&variants>=3;
      // Meta/BLOOM10X count the whole page independently of the age of an
      // example creative. AdRadar still needs a creative of seven days.
      const observed=!!(row.pageId&&row.country)||days>=7;
      const volumeDay=active!==false&&(row.productProof||observed&&row.storeAds>=50)&&row.snapshot>=earliest?row.snapshot:null;
      write.run(owner,id,JSON.stringify(row),text,formatKey(format),active===null?null:Number(active),
        days,score,Number(scale),storeKey(row),volumeDay,at,source,chat,run,niche);
      if(!seen.has(id)){if(existing)updated++;else added++;seen.add(id)}
    }
    return {added,updated};
  }
  function add(owner,report,{source='arquivo',chat=null,run=null,at=Date.now()}={}){
    validateOwner(owner);
    if(!Array.isArray(report?.rows)||source!=='web'&&report.rows.length>1000)fail('Relatório de anúncios inválido.');
    if(!['arquivo','web'].includes(source)||chat!==null&&!uuid(chat)||run!==null&&!uuid(run)||
       !Number.isSafeInteger(at)||at<0)fail('Origem de anúncio inválida.');
    return atomic(()=>ingest(owner,report.rows,{source,chat,run,at}));
  }
  // Rebuild the index once per owner from the original immutable task results.
  // The marker and imported rows commit together, even during concurrent opens.
  function backfill(owner){
    if(sql('SELECT 1 FROM mining_backfills WHERE owner=?').get(owner))return;
    if(sql("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('chats','runs')").get().n!==2)return;
    atomic(()=>{
      if(!sql('INSERT OR IGNORE INTO mining_backfills(owner) VALUES(?)').run(owner).changes)return;
      const history=sql(`SELECT r.chat,r.id AS run,r.at,r.record FROM runs r JOIN chats c ON c.id=r.chat
        WHERE c.owner=? AND instr(r.record,'"mining"')>0 ORDER BY r.at DESC, r.rowid DESC`);
      for(const {chat,run,at,record} of history.iterate(owner)){
        if(!uuid(chat)||!uuid(run))continue;
        let data;
        try{data=JSON.parse(record)}catch{continue}
        if(!Array.isArray(data?.tasks))continue;
        for(const task of data.tasks){
          if(!Array.isArray(task?.mining?.rows)||task.state&&task.state!=='done')continue;
          const source=task.mining.source==='web'||task.source==='web'?'web':'arquivo';
          ingest(owner,task.mining.rows.slice(0,1000),{source,chat,run,at:Number.isSafeInteger(at)?at:0},true);
        }
      }
    });
  }
  function list(owner,{filter='escala',q='',offset=0,format='',niche='',ids}={}){
    validateOwner(owner);
    if(!niches.valid(niche)||typeof filter!=='string'||!Object.hasOwn(filters,filter)||!['','IMAGE','VIDEO','CAROUSEL'].includes(format)||
        typeof q!=='string'||q.length>300||!Number.isSafeInteger(offset)||offset<0||
        ids!==undefined&&(!Array.isArray(ids)||![...ids].every(adID)))fail('Filtros de anúncios inválidos.');
    backfill(owner);
    // Recheck the observation date at read time so old store snapshots drop
    // out of both lists automatically without altering the original report.
    const now=Date.now(),date=ms=>new Date(ms).toISOString().slice(0,10);
    const earliest=date(now-60*86400000),today=date(now);
    const clauses=['owner=?'],args=[earliest,today,owner];
    if(ids!==undefined){
      // One bound parameter even when a verified run spans many pages.
      clauses.push('ad_id IN (SELECT value FROM json_each(?))');
      args.push(JSON.stringify(ids));
    }
    if(niche){clauses.push('niche=?');args.push(niche)}
    if(format){clauses.push('format=?');args.push(format)}
    for(const word of new Set(fold(clean(q,300)).split(' ').filter(Boolean))){
      clauses.push('instr(searchable,?)>0');args.push(word);
    }
    const selected=`WITH selected AS (
      SELECT ad_id,store_key,active,days,score,saved,at,
        CASE WHEN escala=1 OR volume_day BETWEEN ? AND ? THEN 1 ELSE 0 END AS escala
      FROM mining_offers WHERE `+clauses.join(' AND ')+') ';
    const counts={...sql(selected+`SELECT COUNT(*) AS todos, COUNT(*) FILTER(WHERE escala=1) AS escala,
      COUNT(*) FILTER(WHERE saved=1) AS salvos, COUNT(*) FILTER(WHERE active=1 AND days<7) AS recentes,
      COUNT(*) FILTER(WHERE active=0) AS encerrados,
      COUNT(DISTINCT store_key) FILTER(WHERE escala=1) AS lojas FROM selected`).get(...args)};
    const total=counts[filter];
    if(offset>=total)offset=total?Math.floor((total-1)/pageSize)*pageSize:0;
    const base='FROM selected WHERE '+filters[filter];
    // Keep large ad payloads outside the window calculation and page them
    // only after choosing the strongest ad per store.
    const ranked=filter==='lojas'?
      `SELECT ad_id,escala,storeCount FROM (
        SELECT ad_id,escala,score,at,COUNT(*) OVER(PARTITION BY store_key) AS storeCount,
          ROW_NUMBER() OVER(PARTITION BY store_key ORDER BY `+order+') AS pos '+base+') WHERE pos=1':
      'SELECT ad_id,escala,NULL AS storeCount '+base;
    const page=sql(selected+'SELECT m.data,m.niche,m.saved,m.at,m.source,m.chat,m.run,m.escala AS individual,p.escala,p.storeCount FROM ('+
      ranked+' ORDER BY '+order+' LIMIT ? OFFSET ?) AS p '+
      'JOIN mining_offers AS m ON p.ad_id=m.ad_id AND m.owner=? ORDER BY p.escala DESC,m.score DESC,m.at DESC,length(m.ad_id),m.ad_id');
    const rows=page.all(...args,pageSize,offset,owner).map(({data,niche,saved,escala,individual,at,source,chat,run,storeCount})=>{
      const {productProof,...row}=JSON.parse(data);
      const productSignal=!!productProof&&row.snapshot>=earliest&&row.snapshot<=today;
      return {...row,niche,saved:!!saved,escala:!!escala,storeSignal:!!escala&&!individual&&!productSignal,
        ...(productProof&&{productSignal}),at,source,chat,run,...(storeCount!==null&&{storeCount})};
    });
    for(const r of rows)if(r.source==='web'){
      r.refreshable=true;
      r.downloadable=r.creativeVerified===true&&downloadable(r);
    }
    return {rows,total,counts,offset};
  }
  function save(owner,{id,saved}={}){
    validateOwner(owner);
    if(!adID(id)||typeof saved!=='boolean')fail('Favorito inválido.');
    if(!sql('UPDATE mining_offers SET saved=? WHERE owner=? AND ad_id=?').run(Number(saved),owner,id).changes)
      fail('Anúncio não encontrado.',404);
    return {saved};
  }
  function edit(owner,{id,title,url,niche='',reset=false}={}){
    validateOwner(owner);
    if(!niches.valid(niche))fail('Escolha um nicho da lista.');
    if(!adID(id)||typeof reset!=='boolean')fail('Identificador de anúncio inválido.');
    return atomic(()=>{
      const current=prior.get(owner,id);
      if(!current)fail('Anúncio não encontrado.',404);
      const row=JSON.parse(current.data);
      if(reset)delete row.changes;
      else{
        if(!clean(title,160)||title.length>160||typeof url!=='string')fail('Dê um nome de até 160 caracteres à oferta.');
        const related=relatedPage(publicLink(url),row.domain);
        if(url&&!related)fail('Use um link HTTPS para o produto no domínio da loja.');
        row.changes={title:clean(title,160),relatedUrl:related,...(niche&&{niche})};
      }
      const category=niches.classify(row);
      sql('UPDATE mining_offers SET data=?,searchable=?,niche=? WHERE owner=? AND ad_id=?')
        .run(JSON.stringify(row),searchText(row,category),category,owner,id);
      return {edited:!!row.changes};
    });
  }
  function creative(owner,id){
    validateOwner(owner);
    if(!adID(id))fail('Identificador de anúncio inválido.');
    const stored=prior.get(owner,id);
    if(stored?.source!=='web')fail('Anúncio não encontrado no Minerador.',404);
    return JSON.parse(stored.data);
  }
  function knownOffers(owner){
    validateOwner(owner);
    const ids=new Set(),destinations=new Set();
    const {offerDestination}=require('./mining-query.js');
    for(const {ad_id,data} of sql('SELECT ad_id,data FROM mining_offers WHERE owner=?').iterate(owner)){
      ids.add(ad_id);
      const destination=offerDestination(JSON.parse(data));
      if(destination)destinations.add(destination);
    }
    return {ids,destinations};
  }
  function comparisonSet(owner,chat,run,ids){
    validateOwner(owner);
    if(!uuid(chat)||!uuid(run)||!Array.isArray(ids)||!ids.every(adID))fail('Seleção de ofertas inválida.');
    const selection='SELECT ad_id,data,source,niche,at FROM mining_offers WHERE owner=?';
    // The run's saved IDs survive updates to the same ad in a later search.
    // Old runs without IDs can still resolve records tied to their chat and run.
    const records=ids.length?sql(selection+' AND ad_id IN (SELECT value FROM json_each(?))').all(owner,JSON.stringify(ids)):
      sql(selection+' AND chat=? AND run=? ORDER BY score DESC,ad_id').all(owner,chat,run);
    const order=new Map(ids.map((id,i)=>[id,i]));
    if(ids.length)records.sort((a,b)=>order.get(a.ad_id)-order.get(b.ad_id));
    const groups=new Map();
    for(const record of records){
      const row=JSON.parse(record.data),key=groupOffer(row),previous=groups.get(key);
      if(!previous||!previous.verified&&row.creativeVerified===true)
        groups.set(key,{offer:reference(row,record),verified:row.creativeVerified===true});
    }
    return [...groups.values()].map(x=>x.offer);
  }
  function pickReference(owner){
    validateOwner(owner);
    // When the user delegates the choice, prefer a verified video with a
    // destination. Preserve the Miner's ranking within each tier.
    const today=new Date().toISOString().slice(0,10);
    const ad=sql(`SELECT ad_id,score,at,
      CASE WHEN escala=1 OR volume_day BETWEEN date(?, '-60 days') AND ? THEN 1 ELSE 0 END AS escala
      FROM mining_offers WHERE owner=? AND active IS NOT 0
      AND (length(trim(json_extract(data,'$.body')))>0 OR length(trim(json_extract(data,'$.title')))>0)
      ORDER BY CASE WHEN source='web' AND json_extract(data,'$.creativeVerified')=1
        AND json_extract(data,'$.videoUrl') IS NOT NULL AND json_extract(data,'$.productUrl') IS NOT NULL
        THEN 0 ELSE 1 END, `+order+' LIMIT 1').get(today,today,owner);
    return ad?remodel(owner,'ID '+ad.ad_id):{status:'missing',message:'Ainda não encontrei uma oferta com título ou texto e sem indicação de encerramento nesta conta. Salve uma referência no Minerador ou informe o ID da oferta.'};
  }
  function remodel(owner,message){
    validateOwner(owner);
    const {id,query}=offerQuery(message);
    const missing={status:'missing',message:'Não identifiquei essa oferta nesta conta. No Minerador, abra a ficha e escolha “Remodelar oferta” ou informe o ID do anúncio.'};
    if(id!==undefined?!adID(id):!query)return missing;
    // Never call list/backfill from a chat lookup. An explicit ID must resolve
    // to that exact ad in this workspace, even if another title would match.
    const projection='SELECT ad_id,data,source,at,niche,store_key FROM mining_offers WHERE owner=?';
    const records=id?sql(projection+' AND ad_id=?').iterate(owner,id):
      sql(projection+' ORDER BY at DESC,ad_id').iterate(owner);
    const matches=new Map();
    let best=0;
    for(const record of records){
      const row=JSON.parse(record.data);
      const score=id?5:matchOffer(query,row);
      if(!score||score<best)continue;
      if(score>best){matches.clear();best=score}
      const key=groupOffer(row);
      const current=matches.get(key);
      const paired=!!(record.source==='web'&&row.creativeVerified&&row.videoUrl&&referenceLink(row.productUrl));
      if((matches.size<4&&!current)||(current&&!current.paired&&paired))
        matches.set(key,{key,offer:reference(row,record),store:record.store_key,paired});
    }
    if(!matches.size)return missing;
    if(matches.size>1){
      const choices=Array.from(matches.values(),({offer:{title,page,id,url}})=>({title,page,id,url}));
      return {status:'ambiguous',choices,message:'Encontrei mais de uma oferta. Qual devo remodelar? Informe o ID do anúncio.\n'+
        choices.map(c=>c.title+' · '+c.page+' (ID '+c.id+')').join('\n')};
    }
    const {key,offer,store}=matches.values().next().value;
    const variants=[];
    if(store&&key!==offer.id){
      const rows=sql(projection+' AND store_key=? AND ad_id<>? ORDER BY at DESC,ad_id').iterate(owner,store,offer.id);
      for(const record of rows){
        const row=JSON.parse(record.data);
        if(groupOffer(row)!==key)continue;
        const {id,title,body,cta,url}=reference(row,record);
        if([offer,...variants].some(v=>v.title===title&&v.body===body&&v.cta===cta))continue;
        variants.push({id,title,body,cta,url});
        if(variants.length===3)break;
      }
    }
    return {status:'found',offer,variants};
  }
  function updateCreative(owner,original,asset){
    return atomic(()=>{
      const row=creative(owner,original.id);
      const stale=['page','domain','imageUrl','videoUrl','storePage','productUrl','creativeVerified'].some(k=>row[k]!==original[k]);
      if(stale||asset?.id!==row.id||asset.creativeVerified!==true)
        fail('O anúncio mudou. Atualize o painel e tente novamente.',409);
      const imageUrl=webMedia(asset.imageUrl,metaRoot,false),videoUrl=webMedia(asset.videoUrl,metaRoot,true);
      const incoming={id:row.id,imageUrl,videoUrl,format:asset.format,creativeVerified:true};
      if(!['IMAGE','VIDEO'].includes(asset.format)||!downloadable(incoming))fail('A Meta não exibiu o arquivo original.',422);
      // Do not reinsert the offer. Preserve the user's bookmark, edits, niche,
      // observation date, historical volume, position and conversation.
      delete row.imageUrl;delete row.videoUrl;
      if(imageUrl)row.imageUrl=imageUrl;
      if(videoUrl)row.videoUrl=videoUrl;
      row.format=asset.format;
      row.creativeVerified=true;
      row.multipleVariants=asset.multipleVariants===true;
      const dest=publicLink(asset.storePage);
      if(row.productProof&&(dest!==row.productProof.productUrl||asset.page!==row.productProof.page))
        fail('O destino ou anunciante mudou. Pesquise novamente para conferir o volume da oferta.',409);
      const domain=dest?new URL(dest).hostname.replace(/^www\./,''):'';
      delete row.productUrl;delete row.relatedUrl;
      if(dest&&(!row.domain||row.domain===domain)){
        row.storePage=dest;row.domain=domain;
        if(asset.productUrl===dest||row.productProof)row.productUrl=dest;
        else if(asset.relatedUrl===dest)row.relatedUrl=dest;
      }else if(row.storePage)row.storePage=new URL(row.storePage).origin+'/';
      row.title=clean(asset.title,160)||'Anúncio de '+row.page;
      const niche=niches.classify(row);
      sql('UPDATE mining_offers SET data=?,searchable=?,format=?,niche=?,store_key=? WHERE owner=? AND ad_id=?')
        .run(JSON.stringify(row),searchText(row,niche),row.format,niche,storeKey(row),owner,row.id);
      return {ok:true};
    });
  }
  return {add,list,save,edit,creative,knownOffers,updateCreative,remodel,pickReference,comparisonSet};
}
module.exports={createOffers};
