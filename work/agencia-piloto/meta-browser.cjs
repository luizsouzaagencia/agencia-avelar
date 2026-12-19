'use strict';
// The local owner's server owns a visible context, separate from personal Chrome.
// The model never receives a browser handle, script executor or arbitrary URL tool.
const path=require('node:path'),os=require('node:os');
const {safeUrl,relatedPage}=require('./minerador.cjs');
const {domainKey,exclusions,offerDestination}=require('./mining-query.js');
const base='https://www.facebook.com/ads/library/';
const numeric=s=>typeof s==='string'&&/^[1-9]\d{0,39}$/.test(s);
const clean=(s,n=120)=>String(s||'').replace(/[\p{Cc}\p{Cf}<>]/gu,' ').replace(/\s+/g,' ').trim().slice(0,n);
const fold=s=>clean(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const adMark=/(?:identifica[cç][aã]o da biblioteca|id da biblioteca|library id|identificador de la biblioteca)\s*:\s*[1-9]\d*/i;
function libraryUrl(query,pageId){
  if(!/^(?:ALL|[A-Z]{2})$/.test(query.country)||pageId!==undefined&&!numeric(pageId))throw Error('Filtro inválido');
  const params=new URLSearchParams({active_status:'active',ad_type:'all',country:query.country});
  if(pageId)params.set('view_all_page_id',pageId);
  else{
    params.set('media_type','all');
    params.set('search_type','keyword_unordered');
    params.set('q',clean(query.keyword,90));
  }
  return base+'?'+params;
}
function sameLibrary(value,country,pageId){
  if(!URL.canParse(value))return false;
  const u=new URL(value),p=u.searchParams;
  if(u.origin!=='https://www.facebook.com'||!/^\/ads\/library\/?$/.test(u.pathname)||u.username||u.password)return false;
  if(new Set(p.keys()).size!==[...p.keys()].length||p.has('id'))return false;
  for(const [k,v] of Object.entries({active_status:'active',ad_type:'all',country})){
    if(p.getAll(k).length!==1||p.get(k)!==v)return false;
  }
  return pageId===undefined?!p.has('view_all_page_id'):
    numeric(pageId)&&p.getAll('view_all_page_id').length===1&&p.get('view_all_page_id')===pageId&&!p.get('q');
}
function volume(header){
  if(/\b(?:inactive ads|anúncios inativos|anuncios inactivos)\b/i.test(header)||!/\b(?:anúncios ativos|active ads|anuncios activos)\b/i.test(header))return null;
  const hits=[...header.matchAll(/^[ \t]*([~≈>]?)\s*(\d{1,3}(?:[., \u00a0\u202f]\d{3})+|\d{1,9})\s+(?:resultados?|results?)[ \t]*$/gim)];
  if(hits.length!==1)return null;
  const storeAds=Number(hits[0][2].replace(/\D/g,''));
  return storeAds>0&&storeAds<=999999999?{storeAds,approximate:!!hits[0][1]}:null;
}
function destination(raw){
  if(!URL.canParse(raw))return '';
  const u=new URL(raw);
  if(['l.facebook.com','lm.facebook.com'].includes(u.hostname)&&u.pathname==='/l.php')raw=u.searchParams.get('u');
  const publicLink=safeUrl(raw);
  if(!publicLink)return '';
  const link=new URL(publicLink);
  if(link.port||/(^|\.)(?:facebook\.com|fb\.me|fbcdn\.net|instagram\.com|whatsapp\.com|messenger\.com)$/.test(link.hostname))return '';
  link.search='';
  return link.href;
}
function media(raw){
  const url=safeUrl(raw,true);
  if(!url)return '';
  const u=new URL(url);
  if([...u.searchParams.keys()].some(k=>/^(?:access_token|token|cookie|session|auth|password)$/i.test(k)))return '';
  return !u.port&&/\.(?:fbcdn\.net|cdninstagram\.com)$/.test(u.hostname)&&!/[?&](?:access_token|token|cookie|session|auth|password)=/i.test(u.search)?url:'';
}
// Executed only in the named Meta tab. Read rendered cards and visible filters.
function inspectCards(markers,limit=20){
  const label=/(?:identifica[cç][aã]o da biblioteca|id da biblioteca|library id|identificador de la biblioteca)\s*:\s*([1-9]\d{0,39})\b/i;
  const header=document.body.innerText.slice(0,4000).split(label)[0].replace(/[\u200b-\u200f]/g,'');
  const cards=[];
  for(const mark of markers.slice(0,limit)){
    if(!mark.getClientRects().length)continue;
    const id=mark.innerText.match(label)?.[1];
    if(!id)continue;
    let block=mark;
    for(let i=0;i<16&&block&&!block.querySelector('a[href]');i++)block=block.parentElement;
    if(!block||block===document.body)continue;
    const text=block.innerText.replace(/[\u200b-\u200f]/g,'');
    if(!/^\s*(?:ativo|active|activo)\s*$/im.test(text)||text.split(label).length!==3)continue;
    const links=[...block.querySelectorAll('a[href]')].filter(a=>a.getClientRects().length);
    const brand=links.find(a=>/^(?:www\.|m\.)?facebook\.com$/.test(a.hostname)&&a.innerText.trim()&&!a.pathname.startsWith('/ads/'));
    if(!brand)continue;
    const target=links.find(a=>a.hostname&&!/^(?:www\.|m\.)?facebook\.com$/.test(a.hostname));
    const picture=block.querySelector('video')||[...block.querySelectorAll('img')].find(e=>e.width>95||e.naturalWidth>150);
    const video=picture?.tagName==='VIDEO';
    const variants=text.match(/\b(\d+) (?:anúncios usam|ads use|anuncios usan)/i);
    cards.push({id,period:text.split(label).at(-1).trim().split(/\n/).slice(0,4).join(" ").slice(0,170),brandPath:brand.pathname.slice(0,150),page:brand.innerText.trim().slice(0,100),to:target?.href.slice(0,4096),
      caption:target?.innerText.slice(0,150),clue:text.split(/(?:Patrocinado|Sponsored|Publicidad)\s*\n/i)[1]?.slice(0,240),
      variants:variants?Number(variants[1]):null,image:(video?picture.poster:picture?.currentSrc||picture?.src)?.slice(0,4096),
      video:video?(picture.currentSrc||picture.src)?.slice(0,4096):undefined,
      format:video?'VIDEO':picture?'IMAGE':''});
  }
  return {header,cards};
}
const {adAge}=require('./mining-sources.cjs');
function parsePage({header,cards,url},query,pageId,now=new Date()){
  if(!sameLibrary(url,query.country,pageId))return [];
  if(!pageId&&query.keyword&&new URL(url).searchParams.get('q')!==query.keyword)return [];
  const counts=pageId&&volume(header);
  if(pageId&&(!counts||counts.storeAds<Math.max(50,query.minAds||0)))return [];
  const lines=header.split('\n').map(fold);
  const country=query.country;
  if(country!=='ALL'&&!['pt-BR','en','es'].some(locale=>lines.includes(fold(new Intl.DisplayNames(locale,{type:'region'}).of(country)))))return [];
  const snapshot=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Recife'}).format(now);
  const ads=[];
  for(const item of cards){
    const page=clean(item.page,100);
    if(!numeric(item.id)||!page||pageId&&!lines.includes(fold(page)))continue;
    const age=adAge(item.period,snapshot);
    if(query.minDays&&(!pageId&&!query.minAds&&!query.limit||pageId)&&!(age?.days>=query.minDays))continue;
    const target=destination(item.to),imageUrl=media(item.image);
    const domain=target?new URL(target).hostname.replace(/^www\./,''):'';
    const related=relatedPage(target,domain);
    const product=related&&/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:products?|p|dp|item|produto|shop\/product)\//i.test(new URL(related).pathname);
    ads.push({id:item.id,page,country,domain,nicheHint:query.keyword,format:item.format,
      ...(item.brandPath&&{brandPath:item.brandPath}),
      url:base+'?id='+item.id,active:true,days:null,...age,variants:item.variants||null,
      offerClue:clean(item.clue||item.caption,230),imageUrl,
      ...(target&&{storePage:target}),...(product?{productUrl:target}:related?{relatedUrl:related}:{}),
      ...(pageId&&{pageId,snapshot,sourceUrl:libraryUrl(query,pageId),...counts})});
  }
  const weight=a=>(a.productUrl?6:a.relatedUrl?4:a.domain?2:0)+(a.imageUrl?8:0);
  return ads.sort((a,b)=>weight(b)-weight(a));
}

// An advertiser can serve different dynamic variants on the grid and in
// the permalink. Take media, headline and destination from ONE rendering.
function readCreative(dialog,id){
  const text=dialog.innerText.replace(/[\u200b-\u200f]/g,'');
  const ids=[...text.matchAll(/(?:identifica[cç][aã]o da biblioteca|id da biblioteca|library id|identificador de la biblioteca)\s*:\s*(\d+)/ig)];
  if(ids.length!==1||ids[0][1]!==id)return null;
  const visible=el=>{
    if(el.closest('[aria-hidden="true"],[hidden]'))return false;
    const r=el.getBoundingClientRect(),style=getComputedStyle(el);
    return r.width>0&&r.height>0&&style.visibility!=='hidden'&&Number(style.opacity)>0;
  };
  const links=[...dialog.querySelectorAll('a[href]')].filter(visible);
  const brand=links.find(a=>/^(?:www\.|m\.)?facebook\.com$/.test(a.hostname)&&a.innerText.trim()&&!a.pathname.startsWith('/ads/'));
  if(!brand)return null;
  const outbound=links.filter(a=>a.hostname&&!/^(?:www\.|m\.)?facebook\.com$/.test(a.hostname));
  const pieces=[...dialog.querySelectorAll('video,img')].filter(el=>{
    const rect=el.getBoundingClientRect();
    return visible(el)&&rect.width>=125&&rect.height>=105&&
      (el.tagName==='VIDEO'||(el.naturalWidth>=160&&el.naturalHeight>=160));
  });
  // Only a single creative from this ad. Never choose an avatar or a
  // generic thumbnail outside the ad, even if the actual video has no URL.
  const part=pieces.find(e=>e.tagName==='VIDEO')||pieces.find(e=>outbound.includes(e.closest('a')))||
    (pieces.length===1?pieces[0]:null);
  if(!part)return null;
  const video=part.tagName==='VIDEO';
  const cta=outbound.find(a=>a.contains(part))||(outbound.length===1?outbound[0]:null);
  const raw=video?[part.currentSrc,part.src,...[...part.querySelectorAll('source')].map(e=>e.src)].find(s=>/^https:\/\//.test(s)):null;
  if(video&&!raw)return null;
  return {id,page:brand.innerText.trim().slice(0,100),image:(video?part.poster:part.currentSrc||part.src)?.slice(0,4096),
    video:raw?.slice(0,4096),to:cta?.href.slice(0,4096),caption:cta?.innerText.slice(0,240),
    clue:text.split(/(?:Patrocinado|Sponsored|Publicidad)\s*\n/i)[1]?.slice(0,220),
    multiple:/várias versões|multiple versions|varias versiones/i.test(text)};
}
function confirmed(row,item){
  if(!item||!numeric(row.id)||row.id!==item.id||!fold(item.page))return;
  const target=destination(item.to),domain=target?new URL(target).hostname.replace(/^www\./,''):'';
  const match=fold(row.page)===fold(item.page);
  if(!match&&(!domain||domain!==row.domain))return;
  const imageUrl=media(item.image),videoUrl=media(item.video);
  if(item.video?!videoUrl||!new URL(videoUrl).pathname.toLowerCase().endsWith('.mp4'):!imageUrl)return;
  const productUrl=target&&/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:collections\/[^/]+\/)?(?:products?|p|dp|item|produto|shop\/product)\//i.test(new URL(target).pathname)?target:'';
  const headline=item.caption?.split('\n').map(t=>clean(t,100)).find(t=>t&&!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(t)&&!/^https?:/i.test(t));
  return {id:row.id,page:clean(item.page),creativeVerified:true,multipleVariants:item.multiple===true,
    format:videoUrl?'VIDEO':'IMAGE',imageUrl,videoUrl,storePage:target,productUrl,
    relatedUrl:productUrl?'':relatedPage(target,domain),domain,
    title:headline||'Anúncio de '+clean(item.page),offerClue:clean(item.caption||item.clue,220)};
}
function unavailable(){return Object.assign(new Error('A Meta não exibiu o criativo deste anúncio. Confira o ID na Biblioteca.'),{status:422})}
async function detail(page,row,signal){
  if(!numeric(row?.id))throw unavailable();
  signal.throwIfAborted();
  await page.goto(base+'?id='+row.id,{waitUntil:'domcontentloaded',timeout:15000});
  const scope=page.locator('[role=dialog]').filter({hasText:row.id});
  await scope.first().waitFor({timeout:7500});
  for(let i=0;i<7;i++){
    signal.throwIfAborted();
    const u=new URL(page.url());
    if(u.origin+u.pathname!==base||u.searchParams.getAll('id').length!==1||u.searchParams.get('id')!==row.id)throw unavailable();
    const data=await scope.evaluate(readCreative,row.id,{timeout:1800});
    const ad=confirmed(row,data);
    if(ad&&page.url()===u.href)return ad;
    await page.waitForTimeout(300);
  }
  throw unavailable();
}


function driver(){
  const cached=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  try{return require(cached).chromium}catch{return require('playwright').chromium}
}
async function launch(){
  const chromium=driver();
  const options={headless:false,chromiumSandbox:true,timeout:14000};
  let browser;
  try{browser=await chromium.launch({...options,channel:'chrome'})}
  catch{browser=await chromium.launch(options)}
  try{return await browser.newContext({acceptDownloads:false,locale:'pt-BR',viewport:null})}
  catch(e){await browser.close();throw e}
}
async function readPage(page,query,pageId,signal,limit=20){
  signal.throwIfAborted();
  const valid=()=>sameLibrary(page.url(),query.country,pageId);
  if(!valid())throw Error('outside');
  const emptyLabel=/nenhum resultado|nenhum anúncio corresponde|não encontramos|no ads match|no results|^0 resultados?$/i;
  const markers=page.getByText(adMark);
  try{
    const empty=page.getByText(emptyLabel);
    await (markers.or?.(empty)??markers).first().waitFor({state:'visible',timeout:12500});
    if(!valid())throw Error('outside');
    // Meta briefly paints the empty state before the cards arrive.
    if(markers.or&&await empty.first().isVisible()&&!await markers.first().isVisible())
      await markers.first().waitFor({state:'visible',timeout:2200});
  }catch{
    signal.throwIfAborted();
    if(!valid())throw Error('outside');
    const blocked=await page.getByText(/access denied|bloquead[ao] temporariamente|temporarily blocked|verificação de segurança|security check|confirme que você|confirm you are|entrar para continuar|log in to continue|aceitar todos os cookies|allow all cookies/i).first().isVisible();
    if(blocked)throw Error('blocked');
    const empty=await page.getByText(emptyLabel).first().isVisible();
    if(empty)return [];
    throw Error('unreadable');
  }
  if(!valid())throw Error('outside');
  const data=await page.getByText(adMark).evaluateAll(inspectCards,limit);
  signal.throwIfAborted();
  return parsePage({...data,url:page.url()},query,pageId);
}
// Match the content being offered, not an incidental keyword in the ad.
const specialties=new Map([
  ['pedagogia',{terms:['atividades para imprimir','material pedagógico','pedagogia'],
    match:/pedagog|alfabetiza|atividades (?:infantis|escolares|prontas|para imprimir)|caderno de (?:leitura|atividades)|apostila|caligrafia|planejamento escolar|plano de aula|educacao infantil|para professores/}],
  ['receitas',{terms:['livro de receitas','receitas em pdf','receitas'],
    match:/\b(?:receitas?|refeicoes|cozinha|confeitaria|cozinhar|cardapio)\b|receitas?\d|\dreceitas/,
    skip:/\b(?:miniprocessador|processador|liquidificador|eletrodomesticos|sanduicheiras?|grills?|croche|trico|perfumaria|artesanato|faturamento|receita federal)\b/}]
]);
function topicMatch(ad,keyword){
  const rule=specialties.get(keyword);
  if(!rule)return true;
  const text=[ad.page,ad.offerClue,ad.storePage,ad.title].join(' ').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  return rule.match.test(text)&&!rule.skip?.test(text);
}
async function choose(page,name,query,signal){
  if(!sameLibrary(page.url(),query.country))return;
  const field=page.locator('input[placeholder*="palavra-chave" i],input[placeholder*="keyword" i],input[type=search]').first();
  if(!await field.isVisible())return;
  await field.fill(name,{timeout:2500});
  const option=page.getByRole('option').filter({hasText:name}).first();
  try{await option.waitFor({state:'visible',timeout:3000})}catch{return}
  signal.throwIfAborted();
  const options=page.getByRole('option');
  for(const item of await options.all()){
    signal.throwIfAborted();
    // The quoted exact-phrase action normalizes to the advertiser's name.
    const text=await item.innerText({timeout:1200}),title=clean(text.split('\n')[0]);
    if(/^["“«]/.test(title)||/frase exata|exact phrase|frase exacta/i.test(text)||fold(title)!==fold(name))continue;
    if(!sameLibrary(page.url(),query.country))return;
    await item.click({timeout:3000});
    await page.waitForURL(url=>numeric(url.searchParams.get('view_all_page_id')),{timeout:6500,waitUntil:'domcontentloaded'});
    const id=new URL(page.url()).searchParams.get('view_all_page_id');
    return sameLibrary(page.url(),query.country,id)?id:null;
  }
}
const notices={
  unavailable:'Não consegui iniciar o navegador neste Mac. Confira se o Chrome e o Playwright estão instalados.',
  blocked:'A Meta pediu uma verificação. Confira a guia da Biblioteca no Mac.',
  outside:'A Biblioteca mudou de página. Parei a leitura para preservar sua navegação.',
  closed:'A guia da Biblioteca foi fechada antes de concluir a busca.',
  unreadable:'Não consegui ler os resultados na guia da Meta.',
  timeout:'A consulta na guia da Meta excedeu o tempo disponível.'
};
// Scoped to a paired owner. Keep original Meta timestamps and never mix
// different days when a fresh search is partial or unavailable.
function scanHistory(dir){
  const fs=require('node:fs'),crypto=require('node:crypto');
  const ttl=86400000;
  const stamp=at=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Recife'}).format(new Date(at));
  const file=(country,term,day)=>path.join(dir,crypto.createHash('sha256').update(JSON.stringify([country,term,day])).digest('hex')+'.json');
  function read(country,term,day){
    try{
      const records=JSON.parse(fs.readFileSync(file(country,term,day),'utf8'));
      return records.filter(r=>stamp(r.seenAt)===day&&Date.now()-r.seenAt>=0&&Date.now()-r.seenAt<ttl);
    }catch{return []}
  }
  function store(data,at=Date.now()){
    if(!dir||!data?.rows?.length||!Number.isFinite(at)||at>Date.now()||Date.now()-at>=ttl)return;
    const url=new URL(data.source),country=url.searchParams.get('country'),term=url.searchParams.get('q');
    if(url.origin+url.pathname!==base||url.searchParams.get('active_status')!=='active'||!term||
       !['BR','PT','ES'].includes(country)||!['pt-BR','es','en'].some(locale=>data.header.split('\n').map(fold).includes(fold(new Intl.DisplayNames(locale,{type:'region'}).of(country)))))return;
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    const day=stamp(at),target=file(country,term,day),tmp=target+'.'+crypto.randomUUID();
    const all=new Map(read(country,term,day).map(r=>[r.id,r]));
    for(const row of data.rows){
      if(!numeric(row.id))continue;
      const prev=all.get(row.id);
      const asset=row.asset||(prev?.page===row.page&&prev.productUrl===row.productUrl?prev.asset:undefined);
      if(!prev||prev.seenAt<=at)all.set(row.id,{...row,asset,market:country,seenAt:at,observedDay:day});
    }
    fs.writeFileSync(tmp,JSON.stringify([...all.values()]),{flag:'wx',mode:0o600});
    fs.renameSync(tmp,target);
    for(const f of fs.readdirSync(dir))if(/^[0-9a-f]{64}\.json$/.test(f)&&Date.now()-fs.statSync(path.join(dir,f)).mtimeMs>ttl)fs.unlinkSync(path.join(dir,f));
  }
  function recent(country,keyword){
    if(!dir)return [];
    return [stamp(Date.now()),stamp(Date.now()-ttl)].flatMap(day=>read(country,keyword,day));
  }
  function related(country,keyword){
    const types={
      'pedagogia':/pedagog|alfabetiza|caligrafia|bncc|atividades (?:infantis|escolares|para imprimir)|educacao infantil|material didatico|plano[s]? de aula/,
      'relacionamento':/reconquist|anti.?separacao|salvar (?:seu |o |meu )?casamento|relacionamento amoroso|voltar com (?:a |o )?ex/,
      'receitas para emagrecer':/(?=.*(?:receitas?|cardapio))(?=.*(?:emagrec|baixa[s]? caloria|dieta|perder peso|lanches saudaveis|refeicoes saudaveis|receitas saudaveis.{0,130}congel|receitas saudaveis.{0,130}jantar leve|jantar leve.{0,170}receitas saudaveis))/
    };
    const filter=Object.hasOwn(types,keyword)&&types[keyword];
    if(!dir||!filter||!fs.existsSync(dir))return [];
    const groups=new Map();
    for(const file of fs.readdirSync(dir)){
      if(!/^[a-f0-9]{64}\.json$/.test(file))continue;
      let records;
      try{records=JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'))}catch{continue}
      if(!Array.isArray(records))continue;
      for(const row of records){
        if(row.market!==country||!(row.seenAt<=Date.now()&&Date.now()-row.seenAt<ttl)||stamp(row.seenAt)!==row.observedDay)continue;
        const key=JSON.stringify([row.observedDay,row.page,row.productUrl]);
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(row);
      }
    }
    return [...groups.values()].filter(group=>group.some(r=>filter.test([r.body,r.caption,r.productUrl,r.page].join(' ').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()))).flat();
  }
  return {store,recent,related};
}
function createLibrary({cacheDir,openContext=launch,discover=require('./mining-sources.cjs').candidates}={}){
  let context;
  let opening;
  async function getContext(){
    if(context?.browser()?.isConnected())return context;
    opening??=openContext().finally(()=>{opening=null});
    return context=await opening;
  }
  async function refresh(row,{signal=AbortSignal.timeout(30000)}={}){
    let tab;
    const stop=()=>tab?.close().catch(()=>{});
    try{
      signal.throwIfAborted();
      tab=await (await getContext()).newPage();
      signal.addEventListener('abort',stop,{once:true});
      return await detail(tab,row,signal);
    }catch{signal.throwIfAborted();throw unavailable()}
    finally{signal.removeEventListener('abort',stop);await stop()}
  }
  async function search(message,{query,stores,signal,log=()=>{},exclude=[],keywords,known,visitedDestinations}){
    const stop=signal;
    const blocked=exclusions(exclude),rows=[],seen=new Set(blocked);
    const liveDiscovery=!!known;
    const seenDestinations=new Set(visitedDestinations);
    const seenOffer=ad=>known?.ids.has(ad.id)||known?.destinations.has(offerDestination(ad))||seenDestinations.has(offerDestination(ad));
    let page,checked=0,opened=false,expected,unreadable=0;
    const abort=()=>{if(page&&!page.isClosed()&&page.url().startsWith(base))page.close().catch(()=>{})};
    function done(state){
      if(notices[state])log(notices[state]);
      return {rows,checked,opened,state,notice:notices[state]};
    }
    async function confirm(ad){
      try{
        log('Conferindo o criativo de '+ad.page);
        const asset=await refresh(ad,{signal:stop});
        return {...ad,...asset,domain:asset.domain||ad.domain};
      }catch{
        stop.throwIfAborted();
        log('Criativo indisponível para '+ad.page);
        const {imageUrl,videoUrl,productUrl,relatedUrl,storePage,...unverified}=ad;
        return unverified;
      }
    }
    async function visit(pageId,term=query){
      stop.throwIfAborted();
      if(expected&&expected!==page.url())throw Error('outside');
      const url=libraryUrl(term,pageId);
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:24000});
      expected=page.url();
      if(!opened){opened=true;log('Biblioteca da Meta aberta no Mac',[term.keyword,term.country].join(' · '))}
      try{
        const result=await readPage(page,term,pageId,stop);
        expected=page.url();
        return result;
      }catch(error){
        stop.throwIfAborted();
        if(!pageId||page.isClosed()||error.message!=='unreadable'||
            !sameLibrary(page.url(),query.country,pageId))throw error;
        // A single empty or slow advertiser must not end the whole search.
        expected=page.url();
        unreadable++;
        log('Não consegui ler este anunciante. Continuando a busca.');
        return [];
      }
    }
    async function scroll(term,amount,limit){
      stop.throwIfAborted();
      if(expected!==page.url())throw Error('outside');
      await page.mouse.wheel(0,amount);
      await page.waitForTimeout(750);
      if(expected!==page.url())throw Error('outside');
      return readPage(page,term,undefined,stop,limit);
    }
    async function discoverAds(){
      const ids=new Set();
      const limit=Number.isSafeInteger(query.resultLimit)&&query.resultLimit>0?Math.min(10,query.resultLimit):10;
      for(const keyword of keywords||[query.keyword]){
        stop.throwIfAborted();
        const term={...query,keyword};
        log('Pesquisando por “'+keyword+'”',query.country);
        const cards=new Map();
        for(const ad of await visit(undefined,term))cards.set(ad.id,ad);
        let stale=0;
        // Scroll at least once when the page has results. Fall through to
        // the next keyword after the current results stop changing.
        for(let viewport=0;cards.size;viewport++){
          if(page.mouse?.wheel){
            const before=cards.size;
            for(const ad of await scroll(term,3400,cards.size+50))cards.set(ad.id,ad);
            stale=cards.size===before?stale+1:0;
          }
          for(const ad of cards.values()){
            if(rows.length>=limit)break;
            if(ids.has(ad.id)||seenOffer(ad)||!offerDestination(ad)||!topicMatch(ad,query.keyword)||blocked.has(domainKey(ad.domain)))continue;
            ids.add(ad.id);checked++;
            const result=await confirm(ad),dest=offerDestination(result);
            if(result.creativeVerified!==true||!dest||seenOffer(result)||blocked.has(domainKey(result.domain)))continue;
            rows.push(result);seenDestinations.add(dest);
          }
          if(rows.length>=limit||!page.mouse?.wheel||stale>=3||viewport>=7)break;
        }
        log('Anúncios lidos para “'+keyword+'”',String(cards.size));
        if(rows.length>=limit)break;
      }
      return done(rows.length?'read':'empty');
    }
    try{
      stop.throwIfAborted();
      await getContext();
      stop.throwIfAborted();
      page=await context.newPage();
      stop.addEventListener('abort',abort,{once:true});
      await page.bringToFront();
      if(liveDiscovery&&!stores)return await discoverAds();
      const seeds=stores&&!liveDiscovery?discover(message,{signal:stop,exclude:[...blocked]}).catch(()=>[]):Promise.resolve([]);
      const specialty=stores&&specialties.get(query.keyword);
      const cards=[];
      let lastLoaded=false;
      let term=query;
      for(const keyword of keywords||specialty?.terms||[query.keyword]){
        term={...query,keyword};
        if(liveDiscovery)log('Pesquisando por “'+keyword+'”',query.country);
        const loaded=await visit(undefined,term);
        lastLoaded=loaded.length>0;
        cards.push(...loaded);
        if((specialty||liveDiscovery)&&loaded.length&&page.mouse?.wheel){
          cards.push(...await scroll(term,5200,60));
        }
      }
      if(!stores){
        const unique=new Set();
        const limit=Number.isSafeInteger(query.resultLimit)&&query.resultLimit>0?Math.min(10,query.resultLimit):10;
        for(const ad of cards){
          if(rows.length>=limit)break;
          if(unique.has(ad.id)||blocked.has(domainKey(ad.domain)))continue;
          const result=await confirm(ad);
          if(!blocked.has(domainKey(result.domain)))rows.push(result);
          unique.add(ad.id);
        }
        return done(rows.length?'read':'empty');
      }
      const initial=await seeds;
      const limit=Math.min(10,query.limit||3);
      const eligible=cards=>new Set(cards.filter(a=>a.domain&&a.page?.length<80&&topicMatch(a,query.keyword)&&!seenOffer(a)&&!blocked.has(domainKey(a.domain))).map(a=>a.page));
      const names=eligible(cards),byId=new Map(cards.map(a=>[a.id,a]));
      // Continue through a viewport of previous ads until no new IDs load.
      if(lastLoaded&&page.mouse?.wheel){
        for(let stale=0;stale<3&&names.size<limit+2;){
          const next=await scroll(term,1550,byId.size+40);
          const before=byId.size;
          for(const ad of next)byId.set(ad.id,ad);
          stale=before===byId.size?stale+1:0;
          for(const name of eligible(next))names.add(name);
        }
      }
      const relevant=ad=>specialty?/\b(?:apostila|atividades|livro|e-?book|curso|pdf|imprimir|caderno|\d+ receitas)\b/i.test(ad.offerClue):fold([ad.page,ad.offerClue,ad.storePage].join(' ')).includes(fold(query.keyword));
      const topics=Map.groupBy([...byId.values()].sort((a,b)=>Number(relevant(b))-Number(relevant(a))),a=>a.page);
      const queue=initial.concat([...topics.keys()].filter(page=>names.has(page)).map(page=>({page})));
      const attempted=new Set();
      for(const candidate of queue){
        stop.throwIfAborted();
        if(rows.length>=limit)break;
        const name=clean(candidate.page,95);
        if(!name||attempted.has(fold(name))||blocked.has(domainKey(candidate.domain)))continue;
        attempted.add(fold(name));
        let pageId=candidate.pageId,ads;
        if(!numeric(pageId)){
          if(expected!==page.url())throw Error('outside');
          if(!sameLibrary(page.url(),query.country))await visit();
          try{pageId=await choose(page,name,query,stop)}
          catch(e){
            stop.throwIfAborted();
            if(e.name!=='TimeoutError'||expected!==page.url())throw e;
            continue;
          }
          if(!pageId)continue;
          // Use the canonical advertiser filter, never the keyword total.
          expected=page.url();
        }
        log('Conferindo '+name+' na Meta');
        ads=await visit(pageId);
        checked++;
        // Keep the creative found for this topic. Only the advertiser
        // filter can establish its volume, never the keyword search.
        const hits=topics.get(name);
        let ad;
        if(hits){
          for(const hit of hits){
            if(!hit.domain||seenOffer(hit)||!topicMatch(hit,query.keyword)||query.minDays&&!(hit.days>=query.minDays))continue;
            const proof=ads.find(a=>a.id===hit.id||a.page===hit.page&&
              /^\/[\w.\-]+\/?$/.test(hit.brandPath)&&hit.brandPath!=='/profile.php'&&hit.brandPath===a.brandPath);
            if(!proof)continue;
            const {pageId,snapshot,sourceUrl,storeAds,approximate}=proof;
            ad={...hit,pageId,snapshot,sourceUrl,storeAds,approximate};
            break;
          }
        }else ad=ads.find(a=>a.domain);
        if(!ad||seenOffer(ad)||seen.has(domainKey(ad.domain))||seen.has(ad.pageId))continue;
        const checkedAd=await confirm(ad);
        if((specialty||liveDiscovery)&&(!checkedAd.creativeVerified||!topicMatch(checkedAd,query.keyword)))continue;
        if(seenOffer(checkedAd)||seen.has(domainKey(checkedAd.domain)))continue;
        const dest=offerDestination(checkedAd);
        if(dest)seenDestinations.add(dest);
        rows.push(checkedAd);seen.add(domainKey(checkedAd.domain));seen.add(ad.pageId);
        log(ad.page+' · '+(ad.approximate?'≈ ':'')+ad.storeAds+' anúncios ativos',ad.sourceUrl);
      }
      return done(rows.length>=limit?'read':unreadable?'unreadable':rows.length?'read':'empty');
    }catch(e){
      signal.throwIfAborted();
      return done(!page?'unavailable':page.isClosed()?'closed':e.name==='TimeoutError'?'timeout':Object.hasOwn(notices,e.message)?e.message:'unreadable');
    }finally{
      stop.removeEventListener('abort',abort);
    }
  }
  const history=scanHistory(cacheDir);
  async function scan(query,options={}){
    if(!options.product)return scanLive(query,options);
    const terms=new Map([['pedagogia','atividades para imprimir'],['receitas','livro de receitas'],['relacionamento','reconquistar o ex']]);
    const keyword=query.country==='BR'&&terms.get(query.keyword)||query.keyword;
    const previous=options.reuse?[...history.recent(query.country,keyword),...history.related(query.country,query.keyword)]:[];
    let result;
    try{
      result=await scanLive({...query,keyword},options);
    }catch(e){
      if(!previous.length)throw e;
      return {rows:[],previous,unavailable:true};
    }
    try{history.store(result)}catch{} // A cache failure must not hide a live result.
    return {...result,previous};
  }
  async function scanLive(query,{signal=AbortSignal.timeout(90000),log=()=>{},batches=1,pageId,until,includeCreative=false}={}){
    if(!Number.isInteger(batches)||batches<1||batches>50||until!=null&&
       (typeof until!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(until)||!Number.isFinite(Date.parse(until))||
       new Date(until).toISOString().slice(0,10)!==until))throw Error('Filtro inválido');
    signal.throwIfAborted();
    const tab=await (await getContext()).newPage();
    const close=()=>tab.close().catch(()=>{});
    signal.addEventListener('abort',close,{once:true});
    try{
      const u=new URL(libraryUrl(query,pageId));
      if(until)u.searchParams.set('start_date[max]',until);
      if(query.video)u.searchParams.set('media_type','video');
      await tab.goto(u.href,{waitUntil:'domcontentloaded',timeout:22000});
      const valid=()=>sameLibrary(tab.url(),query.country,pageId)&&
        (pageId||new URL(tab.url()).searchParams.get('q')===query.keyword)&&
        (!until||new URL(tab.url()).searchParams.get('start_date[max]')===until);
      if(!valid())throw Error('outside');
      const marks=tab.getByText(adMark);
      const empty=tab.getByText(/nenhum anúncio corresponde|no ads match|ningún anuncio coincide/i);
      await (marks.or?.(empty)??marks).first().waitFor({state:'visible',timeout:11000}).catch(()=>{});
      if(marks.or&&await empty.first().isVisible()&&!await marks.first().isVisible())
        await marks.first().waitFor({state:'visible',timeout:2200}).catch(()=>{});
      let last=0,stale=0,header='';
      const rows=new Map();
      for(let i=0;i<batches;i++){
        signal.throwIfAborted();
        if(!valid())throw Error('outside');
        const data=await tab.getByText(adMark).evaluateAll(inspectCards,800);
        if(!valid())throw Error('outside');
        if(!i)header=data.header;
        const lines=data.header.split('\n').map(fold);
        if(!['pt-BR','en','es'].some(locale=>lines.includes(fold(new Intl.DisplayNames(locale,{type:'region'}).of(query.country)))))break;
        for(const a of data.cards){
          const url=destination(a.to);
          if(!url)continue;
          const row={id:a.id,page:clean(a.page),brandPath:a.brandPath,period:a.period,productUrl:url,format:a.format,caption:clean(a.caption),body:clean(a.clue,220),variants:a.variants};
          if(includeCreative&&a.format==='VIDEO'&&a.video&&a.to){
            const asset=confirmed(row,a);
            if(asset?.videoUrl&&asset.storePage===url)row.asset=asset;
          }
          if(!rows.get(a.id)?.asset||row.asset)rows.set(a.id,row);
        }
        if(!i&&!data.cards.length)break;
        if(rows.size===last)stale++;else stale=0;
        last=rows.size;
        if(stale>=3||i+1===batches)break;
        const more=tab.getByRole('button',{name:/^(?:Ver mais|See more|Mostrar más|Carregar mais|Load more)$/i}).last();
        if(await more.isVisible()&&await more.evaluate(b=>!b.closest('[role=dialog],a,[role=article],article,[role=link]')&&!!(b.compareDocumentPosition(
            [...document.querySelectorAll('video')].at(-1)||document.body)&Node.DOCUMENT_POSITION_PRECEDING)))
          await more.click({timeout:1200}).catch(()=>{});
        else await tab.mouse.wheel(0,11000);
        await tab.waitForTimeout(950);
      }
      log(query.country,query.keyword,rows.size);
      return {header:header.slice(0,550),rows:[...rows.values()],source:u.href};
    }finally{signal.removeEventListener('abort',close);await close()}
  }
  return {search,refresh,scan,async close(){await context?.browser()?.close().catch(()=>{});context=null}};
}
module.exports={scanHistory,readCreative,confirmed,createLibrary,libraryUrl,parsePage,volume,sameLibrary,adAge};

