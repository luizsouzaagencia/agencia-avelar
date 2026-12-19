'use strict';

// Read-only store connectors. Chat gets aggregates and public product attributes.
// Public order numbers and payment times are reserved for the sales dashboard.
const {readFile} = require('node:fs/promises');
const {isAbsolute} = require('node:path');
const {sign} = require('node:crypto');
const shopAuth=require('./shopify-auth.cjs');
const {apiVersion}=shopAuth;
const authURL='https://oauth2.googleapis.com/token';
const recife='America/Recife';
const shopifyWindow=60*86400000;
const dateKey = new Intl.DateTimeFormat('sv-SE',{timeZone:recife,year:'numeric',month:'2-digit',day:'2-digit'});
const normalize = v => String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const fields=['id','amount','refunded','currency','status','createdAt','paidAt','refundedAt'];
const states=['pending','paid','cancelled','refunded','partially_refunded'];
const collectionPath=/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+)*$/;
class StoreError extends Error {
  constructor(message) {
    super(message);
    this.code='ORBITA_STORE';
  }
}
function check(ok,reason='Os registros da loja são incompletos ou inconsistentes. Confira o mapeamento antes de calcular os valores.') {
  if (!ok) throw new StoreError(reason);
}
function parseFields(mapping) {
  let spec;
  try {spec=JSON.parse(mapping);} catch {return null;}
  return spec && fields.every(k=>typeof spec[k]==='string' && /^[a-zA-Z_]\w*$/.test(spec[k])) &&
    new Set(fields.map(k=>spec[k])).size===fields.length && ['cents','decimal'].includes(spec.unit) &&
    spec.statuses && typeof spec.statuses==='object' && !Array.isArray(spec.statuses) &&
    Object.keys(spec.statuses).every(k=>k.trim()===k&&k.length) && Object.values(spec.statuses).includes('paid') &&
    Object.values(spec.statuses).every(s=>states.includes(s)) ? spec : null;
}
const numberWords=new Map(['zero','um','dois','tres','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','quatorze','quinze','dezesseis','dezessete','dezoito','dezenove'].map((word,i)=>[word,i]));
for(const [word,n] of [['uma',1],['duas',2],['catorze',14],['dezasseis',16],['dezassete',17],['dezanove',19]])numberWords.set(word,n);
const units=[...numberWords].filter(([,value])=>value>=1&&value<=9);
for(const [i,tens] of ['vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'].entries()){
  const n=(i+2)*10;
  numberWords.set(tens,n);
  for(const [word,value] of units)numberWords.set(tens+' e '+word,n+value);
}
function relativeDays(text){
  const spans=[...text.matchAll(/\b(dias|semanas)\b/g)];
  if(!spans.length)return null;
  const help='Informe um único período com a quantidade de dias. Por exemplo, “últimos 15 dias”.';
  check(spans.length===1,help);
  const prefix=text.slice(0,spans[0].index).trimEnd();
  const number=prefix.match(/\b(\d+|[a-z]+(?: e [a-z]+)?)$/)?.[1];
  const count=/^\d+$/.test(number)?Number(number):numberWords.get(number);
  // Reject partial matches such as "7 e 30 dias" or "cento e vinte e dois dias".
  check(Number.isSafeInteger(count)&&!/(?:\d[.,]|\be |\bproxim[oa]s )$/.test(prefix.slice(0,-number.length)),help);
  return count*(spans[0][1]==='semanas'?7:1);
}
function timeRange(text,now) {
  text=text.replace(/\s+/g,' ');
  const today=dateKey.format(now);
  const shift=n=>new Date(Date.parse(today+'T03:00:00Z')+n*86400000).toISOString().slice(0,10);
  let first=today, last=today;
  const explicit=[...text.matchAll(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})\b/g)];
  const days=relativeDays(text);
  const calendar=text.match(/\b(?:anos?|semana|mes|meses|trimestres?|bimestres?|todo o periodo|historico completo)\b/g)||[];
  const recent=text.match(/\b(?:hoje|ontem|anteontem)\b/g)||[];
  const recentRange=text.match(/\b(anteontem|ontem)\s+(?:a|ate|[-–—])\s+(ontem|hoje)\b/);
  const periodHelp='Informe um único período. Para comparar, faça uma consulta por vez.';
  check(!/\b(?:amanha|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|dia \d{1,2}(?![/-]))\b/.test(text),
    'Informe o período com datas no formato dia/mês/ano ou a quantidade de dias.');
  check((!calendar.length||calendar.length===1&&!explicit.length&&days===null&&!recent.length)
    &&(!explicit.length||(days===null&&!recent.length))
    &&(days===null||!recent.length||recent.length===1&&/\b(?:dias|semanas) ate hoje\b/.test(text))
    &&(recent.length<=1||recent.length===2&&recentRange),periodHelp);
  if (explicit.length) {
    const dates=explicit.map(([date])=>{
      const [y,m,d]=date.includes('-') ? date.split('-') : date.split('/').reverse();
      const key=[y,m.padStart(2,'0'),d.padStart(2,'0')].join('-');
      check(Number.isFinite(Date.parse(key)) && new Date(key).toISOString().slice(0,10)===key,'Data inválida.');
      return key;
    });
    first=dates[0];last=dates.at(-1);
    if (dates.length>1) {
      const joiner=text.slice(explicit[0].index+explicit[0][0].length,explicit[1].index).trim();
      check(dates.length===2&&/^(?:ate|a|[-–—])$/.test(joiner)&&last>=first,
        'Informe um único intervalo, com data inicial e final em ordem.');
    }
    check(Date.parse(last)-Date.parse(first)<366*86400000,'Consulte até 366 dias de cada vez.');
  } else if (/\b\d{1,2}\/\d{1,2}\b|\b\d{4}-\d\d\b/.test(text)) {
    throw new StoreError('Inclua o dia, o mês e o ano na data.');
  } else if (recentRange) {
    first=shift(recentRange[1]==='anteontem'?-2:-1);
    last=shift(recentRange[2]==='ontem'?-1:0);
  } else if (/\banteontem\b/.test(text)) first=last=shift(-2);
  else if (/\bontem\b/.test(text)) first=last=shift(-1);
  else if (days!==null) {
    check(days>=1 && days<=366,'Informe um período entre 1 e 366 dias.');
    first=shift(1-days);
  } else if (/\b(?:ultimo mes|mes passado|mes anterior)\b/.test(text)) {
    last=shift(-Number(today.slice(-2)));
    first=last.slice(0,8)+'01';
  } else if (/\b(?:ultima semana|semana passada|semana anterior)\b/.test(text)) {
    const monday=-((new Date(today).getUTCDay()+6)%7);
    first=shift(monday-7);last=shift(monday-1);
  } else if (/\b(?:este|esse|no|neste|nesse|do) mes\b/.test(text)) first=today.slice(0,8)+'01';
  else if (/\b(?:esta|essa|nesta|nessa|na) semana\b/.test(text)) first=shift(-((new Date(today).getUTCDay()+6)%7));
  else if (calendar.length) throw new StoreError('Informe uma data com dia, mês e ano ou a quantidade de dias a consultar.');
  return {first,last,zone:recife,start:first+'T03:00:00Z',end:new Date(Date.parse(last+'T03:00:00Z')+86400000).toISOString()};
}
function timestamp(s) {
  check(typeof s==='string' && /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(s)
    && Number.isFinite(Date.parse(s)) && new Date(s.slice(0,10)).toISOString().slice(0,10)===s.slice(0,10));
  return Date.parse(s);
}
function money(value,unit) {
  check(typeof value==='string'||typeof value==='number');
  const [major,minor='']=String(value).split('.');
  check((unit==='cents'?/^\d+$/:/^\d+(?:\.\d{1,2}0*)?$/).test(String(value)));
  const cents=unit==='cents'?Number(value):Number(major)*100+Number(minor.padEnd(2,'0').slice(0,2));
  check(Number.isSafeInteger(cents));
  return cents;
}
// Connection checks and sales aggregation must use the exact same field
// types and financial rules. Firestore Timestamp filters ignore strings.
function firebaseOrder(doc,spec) {
  const get=k=>doc.fields?.[spec[k]];
  const scalar=k=>{const v=get(k);return v?.stringValue??v?.integerValue??v?.doubleValue};
  const date=k=>{
    const v=get(k);
    if(!v||v.nullValue===null||v.nullValue==='NULL_VALUE')return null;
    timestamp(v.timestampValue);
    return v.timestampValue;
  };
  const id=String(scalar('id')??'').trim();
  const label=get('status')?.stringValue;
  check(id&&typeof label==='string'&&Object.hasOwn(spec.statuses,label));
  const state=spec.statuses[label],currency=get('currency')?.stringValue;
  const createdAt=date('createdAt'),paidAt=date('paidAt'),refundedAt=date('refundedAt');
  const amount=money(scalar('amount'),spec.unit),refunded=money(scalar('refunded'),spec.unit);
  check(createdAt && refunded<=amount);
  if(state==='pending'||state==='cancelled')check(!paidAt&&!refunded);
  else {
    check(paidAt && /^[A-Z]{3}$/.test(currency||''));
    check(state==='paid'?refunded===0:state==='refunded'?refunded===amount:refunded>0&&refunded<amount);
  }
  if(refunded)check(refundedAt && timestamp(refundedAt)>=timestamp(paidAt));
  else check(!refundedAt);
  return {id,state,currency,createdAt,paidAt,refundedAt,amount,refunded};
}
const countryNames=new Intl.DisplayNames('pt-BR',{type:'region',fallback:'none'});
function paymentCountries(payments,unavailable,dashboard) {
  const counts=new Map();
  let unlocated=0,unlocatedGrossCents=0;
  for(const payment of payments.values()){
    const {code,grossCents}=payment;
    if(unavailable||typeof code!=='string'||!/^[A-Z]{2}$/.test(code)||code==='ZZ'||!countryNames.of(code)){
      payment.code='';
      unlocated++;
      unlocatedGrossCents+=grossCents;
      continue;
    }
    if(!counts.has(code))counts.set(code,{code,orders:0,grossCents:0});
    const group=counts.get(code);
    group.orders++;
    group.grossCents+=grossCents;
  }
  const countries=Array.from(counts.values())
    .sort((a,b)=>b.orders-a.orders||a.code.localeCompare(b.code));
  const result={countries,unlocated,unlocatedGrossCents};
  if(unavailable)result.geographyUnavailable=true;
  if(dashboard){
    result.paidOrders=Array.from(payments.values()).sort((a,b)=>b.latest-a.latest).slice(0,20)
      .map(({name,code,grossCents,latest})=>({name,code,grossCents,paidAt:new Date(latest).toISOString()}));
  }
  return result;
}
function ledger(period) {
  const orders=new Set(), payments=new Map(), seen=new Map();
  const totals={ordersCreated:0,ordersWithPayment:0,grossCents:0,refundedCents:0,netCents:0,currency:null};
  const start=Date.parse(period.start),end=Date.parse(period.end);
  const includes=ms=>ms>=start&&ms<end;
  return {
    created(id,when) {if (includes(timestamp(when))) orders.add(id);},
    entry(id,tx,kind,when,cents,currency,country=null,name='') {
      const at=timestamp(when);
      if (!includes(at)) return;
      // Count orders once, even across split captures and page boundaries.
      // Conflicting destinations cannot be attributed to either country.
      const previous=payments.get(id);
      if(kind==='payment'&&previous&&previous.code!==country)previous.code=null;
      const fingerprint=JSON.stringify([id,kind,when,cents,currency]);
      if (seen.has(tx)) return check(seen.get(tx)===fingerprint,'Um pagamento aparece com valores conflitantes. Confira a origem.');
      seen.set(tx,fingerprint);
      check(typeof currency==='string' && /^[A-Z]{3}$/.test(currency) && (!totals.currency||totals.currency===currency),'Não foi possível confirmar uma única moeda. Confira as moedas do período.');
      totals.currency=currency;
      if (kind==='payment') {
        totals.grossCents+=cents;
        if(previous){
          previous.grossCents+=cents;
          previous.latest=Math.max(previous.latest,at);
        }else payments.set(id,{name,code:country,grossCents:cents,latest:at});
      }else totals.refundedCents+=cents;
      check(Number.isSafeInteger(totals.grossCents) && Number.isSafeInteger(totals.refundedCents));
    },
    finish(geography=false,unavailable=false,dashboard=false) {
      const result={...totals,ordersCreated:orders.size,ordersWithPayment:payments.size,netCents:totals.grossCents-totals.refundedCents};
      return geography?Object.assign(result,paymentCountries(payments,unavailable,dashboard)):result;
    }
  };
}
function describe(sales,period) {
  const format=cents=>sales.currency ? new Intl.NumberFormat('pt-BR',{style:'currency',currency:sales.currency}).format(cents/100) : '0';
  const result='Período de '+period.first+' a '+period.last+' em Recife. Pedidos criados: '+sales.ordersCreated+
    '. Pedidos com pagamento confirmado no período: '+sales.ordersWithPayment+
    '. Recebido: '+format(sales.grossCents)+'. Estornado: '+format(sales.refundedCents)+
    '. Após estornos: '+format(sales.netCents)+'. Os pagamentos podem ser de pedidos criados em outra data.';
  if(sales.geographyUnavailable)return result+' A Shopify não retornou os países dos pedidos.';
  if(!sales.countries||!sales.ordersWithPayment)return result;
  const distribution=sales.countries.map(({code,orders,grossCents})=>countryNames.of(code)+' ('+orders+') '+format(grossCents));
  if(sales.unlocated)distribution.push('sem país informado ('+sales.unlocated+') '+format(sales.unlocatedGrossCents));
  return result+' Pedidos com pagamento por país de entrega ou, na falta dele, de cobrança: '+distribution.join(', ')+'.';
}
async function request(fetch,url,options) {
  const res=await fetch(url,{...options,redirect:'error'});
  check(res.status!==429,'A loja limitou as consultas. Aguarde alguns minutos e tente novamente.');
  check(res.ok,'A loja não confirmou a consulta. Confira o acesso, as permissões e a configuração.');
  return res.json();
}
function skuFilter(message) {
  const match=message.match(/\bsku[\s:#=]+(?:["“]([^"”\n]+)["”]|'([^'\n]+)'|([^\s,;?!]+))/i);
  if(!match)return null;
  const text=(match[1]??match[2]??match[3].replace(/[.)]+$/,'')).trim();
  if(!text||match[3]&&/^(?:do|da|dos|das|de|e|que|é|na|no|para|em|com|por|tem)$/i.test(text))return null;
  check(text.length<=255&&!/[\p{C}*]/u.test(text),'Informe um SKU exato. Para códigos com espaços, use aspas.');
  return text;
}
function shopify(env,fetch,signal,now) {
  const graphql=shopAuth.reader(env,fetch,signal,now);
  return {
    async socialPhotos() {
      // Use the CDN rendition only. originalSource can contain private signed URLs.
      const photos=[], seen=new Set();
      let after=null;
      for(let page=0;page<3;page++){
        const {products}=await graphql('query SocialPhotos($after:String){products(first:30,after:$after,query:"status:active",sortKey:UPDATED_AT,reverse:true){nodes{title status onlineStoreUrl media(first:4){nodes{... on MediaImage {status mimeType image {url width height}}}}} pageInfo{hasNextPage endCursor}}}',{after});
        check(Array.isArray(products?.nodes));
        for(const product of products.nodes){
          if(product.status!=='ACTIVE'||!product.onlineStoreUrl)continue;
          for(const {image,status,mimeType} of product.media?.nodes||[]){
            if(status!=='READY'||!image?.url||mimeType&&mimeType!=='image/jpeg')continue;
            let u;try{u=new URL(image.url)}catch{continue}
            const ratio=image.width/image.height;
            if(u.origin!=='https://cdn.shopify.com'||u.username||u.password||!/^\/s\/files\//.test(u.pathname)||
               !/\.jpe?g$/i.test(u.pathname)||seen.has(u.pathname)||!(ratio>=0.8&&ratio<=1.91)||image.width<320)continue;
            seen.add(u.pathname);
            photos.push({title:String(product.title||'Produto').slice(0,150),url:u.href});
          }
        }
        if(!products.pageInfo?.hasNextPage||!products.pageInfo.endCursor||photos.length>=85)break;
        after=products.pageInfo.endCursor;
      }
      return photos;
    },
    async catalog(message) {
      const sku=skuFilter(message);
      const query=sku?'sku:"'+sku.replace(/["\\:()]/g,'\\$&')+'"':null;
      const {shop,productVariants}=await graphql('query Products($q:String){shop{currencyCode} productVariants(first:50,query:$q){nodes{title sku price inventoryQuantity product{title status}} pageInfo{hasNextPage}}}',{q:query});
      check(Array.isArray(productVariants?.nodes)&&typeof productVariants.pageInfo?.hasNextPage==='boolean'
        &&/^[A-Z]{3}$/.test(shop?.currencyCode||''));
      return {currency:shop.currencyCode,partial:productVariants.pageInfo.hasNextPage,
        products:productVariants.nodes.filter(v=>!sku||normalize(v.sku)===normalize(sku)).map(v=>({
          title:v.product.title,variant:v.title,sku:v.sku,priceCents:money(v.price,'decimal'),stock:v.inventoryQuantity,status:v.product.status
        }))};
    },
    async customers() {
      const {customersCount}=await graphql('query Customers{customersCount(limit:null){count precision}}');
      check(Number.isSafeInteger(customersCount?.count)&&customersCount.count>=0&&customersCount.precision==='EXACT','A Shopify não devolveu uma contagem exata dos clientes.');
      return customersCount.count;
    },
    async historyPeriod(at) {
      const {shop,currentAppInstallation}=await graphql('query HistoryAccess {shop{createdAt} currentAppInstallation{accessScopes{handle}}}');
      const created=timestamp(shop?.createdAt),scopes=currentAppInstallation?.accessScopes;
      check(created<=at&&Array.isArray(scopes)&&scopes.every(s=>typeof s?.handle==='string'),
        'A Shopify não confirmou o período de acesso aos pedidos.');
      // Keep the exact rolling boundary, including the partial first day in Recife.
      const cutoff=at-shopifyWindow;
      const limited=created<cutoff&&!scopes.some(s=>s.handle==='read_all_orders');
      const start=limited?cutoff:created;
      return {...timeRange('hoje',at),first:dateKey.format(start),start:new Date(start).toISOString(),limited};
    },
    async sales(period,now,geography=false,dashboard=false,includeCreated=false) {
      check((dashboard&&typeof period.limited==='boolean')||now-Date.parse(period.start)<shopifyWindow,
        'O período pode ultrapassar o histórico disponível na Shopify. Selecione datas nos últimos 60 dias.');
      const totals=ledger(period), cursors=new Set(), recent=new Map();
      // Shopify resolves displayAddress to shipping, then billing. Only ask
      // for its country code, never the address, coordinates or customer.
      const page=(after,withCountry)=>graphql('query Sales($q:String!,$after:String){'+
        (dashboard&&!after?'shop{name currencyCode} ':'')+
        'orders(first:20,after:$after,query:$q,sortKey:UPDATED_AT){pageInfo{endCursor hasNextPage}nodes{id test createdAt '+
        (dashboard?'name ':'')+(includeCreated?'displayFinancialStatus cancelledAt currentTotalPriceSet{shopMoney{amount currencyCode}} ':'')+(withCountry?'displayAddress{countryCodeV2} ':'')+
        'transactionsCount{count precision} transactions{ id test status kind processedAt amountSet{shopMoney{amount currencyCode}} }}}}',
        {q:"updated_at:>='"+period.start+"'",after});
      let after=null,unavailable=false,shopName='',shopCurrency=null;
      do {
        let response;
        try {response=await page(after,geography&&!unavailable);}
        catch(error) {
          // Country access can be restricted independently of financial data.
          // Retry the same page without it and suppress any partial distribution.
          if(!geography||unavailable||signal.aborted||error?.code!=='ORBITA_STORE'||error.status!==502)throw error;
          unavailable=true;
          response=await page(after,false);
        }
        if(dashboard&&!after&&response.shop){
          const {name,currencyCode}=response.shop;
          if(typeof name==='string')shopName=name.replace(/[\p{C}<>]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100);
          if(typeof currencyCode==='string'&&/^[A-Z]{3}$/.test(currencyCode))shopCurrency=currencyCode;
        }
        const {orders}=response;
        check(Array.isArray(orders.nodes)&&typeof orders.pageInfo?.hasNextPage==='boolean');
        for (const order of orders.nodes) {
          if (order.test) continue;
          check(order.id&&Array.isArray(order.transactions));
          if(order.transactionsCount!=null){
            const {count,precision}=order.transactionsCount;
            check(precision==='EXACT'&&count===order.transactions.length&&new Set(order.transactions.map(t=>t.id)).size===count,
              'A Shopify não devolveu todas as transações do pedido. Tente novamente antes de usar os totais.');
          }
          totals.created(order.id,order.createdAt);
          // Order.name is the merchant's public order reference (#1001, EN1001, 1001-A).
          // Never fall back to an internal ID, customer name or confirmation token.
          const name=dashboard&&typeof order.name==='string'&&/^[\p{L}0-9#._/-]{1,48}$/u.test(order.name)&&/\d/.test(order.name)?order.name:'';
          if(includeCreated&&timestamp(order.createdAt)>=Date.parse(period.start)&&timestamp(order.createdAt)<Date.parse(period.end)){
            const price=order.currentTotalPriceSet?.shopMoney;
            const financial=order.displayFinancialStatus;
            const status=['PENDING','AUTHORIZED','PAID','PARTIALLY_PAID','REFUNDED','PARTIALLY_REFUNDED','VOIDED','EXPIRED'].includes(financial)?financial:null;
            const country=order.displayAddress?.countryCodeV2;
            const amount=price&&price.currencyCode===shopCurrency&&/^\d+(?:\.\d{1,2}0*)?$/.test(price.amount)?money(price.amount,'decimal'):null;
            recent.set(order.id,{name,createdAt:new Date(timestamp(order.createdAt)).toISOString(),status,
              cancelled:!!order.cancelledAt,code:typeof country==='string'&&/^[A-Z]{2}$/.test(country)?country:'',totalCents:amount});
          }
          for (const tx of order.transactions) {
            if (tx.test || tx.status!=='SUCCESS' || !['CAPTURE','SALE','REFUND'].includes(tx.kind)) continue;
            check(tx.processedAt,'A Shopify devolveu um pagamento ou estorno sem data de processamento. Não foi possível confirmar os totais do período.');
            const amount=tx.amountSet?.shopMoney;
            check(tx.id && amount);
            totals.entry(order.id,tx.id,tx.kind==='REFUND'?'refund':'payment',tx.processedAt,money(amount.amount,'decimal'),amount.currencyCode,
              geography&&!unavailable?order.displayAddress?.countryCodeV2:null,name);
          }
        }
        after=orders.pageInfo.hasNextPage?orders.pageInfo.endCursor:null;
        check(!orders.pageInfo.hasNextPage || after&&!cursors.has(after));
        cursors.add(after);
      } while (after);
      const result=totals.finish(geography,unavailable,dashboard);
      if(includeCreated){
        result.recentOrders=[...recent.values()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,20);
        if(unavailable)for(const row of result.recentOrders)row.code='';
      }
      if(shopName)result.shopName=shopName;
      if(!result.currency&&shopCurrency)result.currency=shopCurrency;
      return result;
    }
  };
}

// The credential is read only for a local, authorized request. Token endpoints are fixed.
async function firestore(live,fetch,signal,read,now) {
  const env=Object.fromEntries(['FIREBASE_SERVICE_ACCOUNT_PATH','FIREBASE_ORDERS_COLLECTION',
    'FIREBASE_CUSTOMERS_COLLECTION','FIREBASE_ORDER_FIELDS'].map(k=>[k,live[k]]));
  const sameStore=()=>check(Object.keys(env).every(k=>env[k]===live[k]),'A conexão do Firebase mudou. Faça a consulta novamente.');
  const account=JSON.parse(await read(env.FIREBASE_SERVICE_ACCOUNT_PATH,'utf8'));
  sameStore();
  check(account.type==='service_account' && /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(account.project_id)
    && typeof account.client_email==='string' && typeof account.private_key==='string','Verifique a conta de serviço do Firebase.');
  const iat=Math.floor(now/1000);
  const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const claim=b64({alg:'RS256',typ:'JWT'})+'.'+b64({iss:account.client_email,scope:'https://www.googleapis.com/auth/datastore',aud:authURL,iat,exp:iat+3600});
  const assertion=claim+'.'+sign('RSA-SHA256',Buffer.from(claim),account.private_key).toString('base64url');
  const token=await request(fetch,authURL,{signal,method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
  sameStore();
  check(typeof token.access_token==='string'&&token.access_token);
  async function query(collection,params,count=false,readTime) {
    sameStore();
    check(collectionPath.test(collection));
    const segments=collection.split('/'),collectionId=segments.pop();
    const base='https://firestore.googleapis.com/v1/projects/'+account.project_id+'/databases/(default)/documents';
    const endpoint=[base,...segments].join('/')+(count?':runAggregationQuery':':runQuery');
    const structuredQuery={from:[{collectionId}],...params};
    const body=count?{structuredAggregationQuery:{structuredQuery,aggregations:[{alias:'total',count:{}}]}}:{structuredQuery};
    if(readTime)body.readTime=readTime;
    const rows=await request(fetch,endpoint,{signal,method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token.access_token},body:JSON.stringify(body)});
    sameStore();
    check(Array.isArray(rows)&&rows.length&&!rows.some(row=>row.error));
    return rows;
  }
  return {
    async verifyCollections() {
      const notes=[];
      let warning=false;
      for(const [name,collection] of [['clientes',env.FIREBASE_CUSTOMERS_COLLECTION],['pedidos',env.FIREBASE_ORDERS_COLLECTION]]){
        if(!collection)continue;
        const spec=name==='pedidos'?parseFields(env.FIREBASE_ORDER_FIELDS):null;
        const projection=spec?fields.map(k=>spec[k]):['__name__'];
        let rows;
        try{
          rows=await query(collection,{limit:1,select:{fields:projection.map(fieldPath=>({fieldPath}))}});
        }catch{throw new StoreError('Não consegui consultar a coleção de '+name+'. Confira o caminho, a rede e o acesso de leitura no Firestore.')}
        const doc=rows.find(r=>r.document)?.document;
        if(!doc){
          check(rows.some(row=>typeof row.readTime==='string'),'O Firebase não confirmou a consulta de '+name+'.');
          warning=true;
          notes.push('Sem registros de '+name+'. Confira o caminho se esperava dados.');
        }else if(spec){
          try{firebaseOrder(doc,spec)}
          catch{throw new StoreError('O Firebase respondeu, mas o pedido de amostra não corresponde ao mapeamento. Confira os campos, os estados de pagamento, os estornos e as datas do tipo Timestamp.')}
          notes.push('Campos de um pedido conferidos.');
        }
      }
      return {message:('Leitura confirmada no Firestore. '+notes.join(' ')).trim(),warning};
    },
    async customers() {
      const rows=await query(env.FIREBASE_CUSTOMERS_COLLECTION,{},true);
      const values=rows.filter(row=>row.result);
      const value=values[0]?.result?.aggregateFields?.total?.integerValue;
      check(values.length===1 && typeof value==='string' && /^\d+$/.test(value),'O Firebase não confirmou a contagem de clientes.');
      const n=Number(value);
      check(Number.isSafeInteger(n)&&n>=0);
      return n;
    },
    async sales(period) {
      const spec=parseFields(env.FIREBASE_ORDER_FIELDS);
      check(spec,'Configure os campos e estados de pagamento do Firebase antes de consultar as vendas.');
      const select={fields:fields.map(k=>({fieldPath:spec[k]}))};
      const totals=ledger(period), seen=new Map();
      let readTime;
      for (const key of ['createdAt','paidAt','refundedAt']) {
        const dateFilter=(op,timestampValue)=>({fieldFilter:{field:{fieldPath:spec[key]},op,value:{timestampValue}}});
        const where={compositeFilter:{op:'AND',filters:[dateFilter('GREATER_THAN_OR_EQUAL',period.start),dateFilter('LESS_THAN',period.end)]}};
        const rows=await query(env.FIREBASE_ORDERS_COLLECTION,{select,where},false,readTime);
        // An empty runQuery has a readTime marker. Do not silently turn a
        // malformed response into zero sales. Pin later queries to the first
        // snapshot so a payment arriving mid-query cannot skew the total.
        for(const row of rows){
          check(row.document||row.readTime,'O Firebase não confirmou a leitura dos pedidos.');
          if(row.readTime)timestamp(row.readTime);
        }
        if(key==='createdAt')readTime=rows.at(-1).readTime;
        for (const {document} of rows) {
          if (!document) continue;
          const order=firebaseOrder(document,spec);
          const {id,createdAt,paidAt,refundedAt,amount,refunded,currency}=order;
          const fingerprint=JSON.stringify(order);
          if (seen.has(id)) {
            check(seen.get(id)===fingerprint,'Existem registros conflitantes do mesmo pedido no Firebase.');
            continue;
          }
          seen.set(id,fingerprint);
          totals.created(id,createdAt);
          if(paidAt)totals.entry(id,id+'/paid','payment',paidAt,amount,currency);
          if(refunded)totals.entry(id,id+'/refund','refund',refundedAt,refunded,currency);
        }
      }
      return totals.finish();
    }
  };
}

function createStore({env=process.env,fetch=globalThis.fetch,read=readFile,now=Date.now}={}) {
  function status() {
    return {shopify:!!shopAuth.settings(env),
      firebase:!!(isAbsolute(env.FIREBASE_SERVICE_ACCOUNT_PATH||'') && (
        collectionPath.test(env.FIREBASE_CUSTOMERS_COLLECTION||'') ||
        collectionPath.test(env.FIREBASE_ORDERS_COLLECTION||'') && parseFields(env.FIREBASE_ORDER_FIELDS)))};
  }
  async function consult({message,agent,signal,geography=false,history=false,includeCreated=false}={}) {
    const configured=status();
    if (!configured.shopify&&!configured.firebase) return null;
    const text=normalize(message);
    // A worked example must not silently pull a real account's figures.
    // Avoid conflating a ban on web search with a ban on the store itself.
    const access=text.replace(/\b(?:sem (?:consultar|usar|pesquisar)|nao (?:consulte|use|pesquise)) (?:n?[ao] )?(?:web|internet|google)\b/g,'');
    if (/\b(?:integrar|integre|conecte|implemente|codigo)\b/.test(access) ||
      /\b(?:loja|marca|empresa|exemplo|dados|vendas|pedidos|clientes|catalogo|produtos?) (?:fictici[oa]s?|simulad[oa]s?|de exemplo)\b/.test(access) ||
      /\b(?:sem (?:consultar|usar|acessar|utilizar)|nao (?:consulte|use|acesse|utilize))\b/.test(access) ||
      /\b(?:sem|nao tenho|nao quero|nao preciso) (?:precisar de |de )?(?:o |um |meu |o meu )?catalogo\b/.test(access))return null;
    const metrics=agent==='Desempenho'||agent==='Mestre'||!agent;
    const wantsSales=metrics && /\b(?:vendas|fatur\w*|pagos?|pagaram|pedidos?|receita|entrou|recebi|vendi|vendeu|vendemos|venderam|compraram|pagamentos?|estornos?|reembolsos?|ticket medio)\b/.test(text);
    const wantsCustomers=metrics && /\bclientes?\b/.test(text);
    const wantsCatalog=configured.shopify && !/\bfirebase\b/.test(text) &&
      /\b(?:estoque|catalogo|sku|variantes?|produtos (?:da|na) (?:(?:minha|nossa) )?(?:loja|shopify))\b/.test(text);
    if (!wantsSales&&!wantsCustomers&&!wantsCatalog) return null;
    const liveSignal=signal?AbortSignal.any([signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000);
    const shop=shopify(env,fetch,liveSignal,now);
    const at=now();
    let fire;
    const data={},sources=new Set(),summary=[];
    async function source(collection) {
      if (configured.firebase && env[collection] && !/\bshopify\b/.test(text)) {
        sources.add('Firebase');
        return fire??=await firestore(env,fetch,liveSignal,read,at);
      }
      if (configured.shopify && !/\bfirebase\b/.test(text)) {
        sources.add('Shopify');
        return shop;
      }
    }
    try {
      if (wantsSales) {
        const src=await source('FIREBASE_ORDERS_COLLECTION');
        if (src) {
          data.period=history===true&&geography===true&&src===shop?await shop.historyPeriod(at):timeRange(text,at);
          const byCountry=geography===true||(/\b(?:por pais(?:es)?|quais paises|qual pais|de que pais(?:es)?|de onde|origem (?:das? vendas|dos? pedidos)|paises de (?:entrega|cobranca))\b/.test(text)
            &&!/\b(?:sem|nao)\b[^.,;?!\n]*\bpais(?:es)?\b/.test(text));
          data.sales=await src.sales(data.period,at,byCountry,geography===true,includeCreated===true&&geography===true);
          summary.push(describe(data.sales,data.period));
        }
      }
      if (wantsCustomers) {
        const src=await source('FIREBASE_CUSTOMERS_COLLECTION');
        if (src) {
          data.customers=await src.customers();
          summary.push('Clientes cadastrados em toda a loja, sem filtro de data: '+data.customers+'.');
        }
      }
      if (wantsCatalog) {
        data.catalog=await shop.catalog(message);
        sources.add('Shopify');
        summary.push('Catálogo Shopify: '+data.catalog.products.length+' variantes consultadas.'+(data.catalog.partial?' Lista parcial.':''));
      }
      return sources.size?{source:[...sources].join(' + '),summary:summary.join(' '),...data}:null;
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      if (error instanceof StoreError||error?.code==='ORBITA_STORE') throw error;
      throw new StoreError('Não consegui ler os dados da loja. Confira a conexão e tente novamente.');
    }
  }
  async function socialPhotos(){
    check(status().shopify,'Conecte a Shopify para acessar as fotos da loja.');
    const domain=env.SHOPIFY_STORE_DOMAIN;
    const results=await shopify(env,fetch,AbortSignal.timeout(25000),now).socialPhotos();
    check(domain===env.SHOPIFY_STORE_DOMAIN);
    return results;
  }
  async function verifyFirebase(){
    check(status().firebase,'Configure o Firebase antes de testar.');
    try{
      const client=await firestore(env,fetch,AbortSignal.timeout(15000),read,now());
      return await client.verifyCollections();
    }catch(error){
      if(error instanceof StoreError&&/Firebase|Firestore|coleção/.test(error.message))throw error;
      throw new StoreError('Não consegui autenticar no Firebase. Confira a conta de serviço e a conexão com a internet.');
    }
  }
  async function shopifyQuery(query,variables,signal) {
    const timeout=AbortSignal.timeout(30000);
    const readShop=shopAuth.reader(env,fetch,signal?AbortSignal.any([signal,timeout]):timeout,now);
    return readShop(query,variables);
  }
  return {status,consult,socialPhotos,verifyFirebase,shopifyQuery};
}
// Only read aggregate sales and the recent payment references needed for the dashboard.
async function dashboardMetrics(store,selected,requestSignal){
  const flags=store?.status?.();
  const periods={today:'de hoje',yesterday:'de ontem','7d':'dos últimos 7 dias','30d':'dos últimos 30 dias'};
  if(flags?.shopify)periods.history='desde a criação da loja';
  const range=typeof selected==='string'&&Object.hasOwn(periods,selected)?selected:'today';
  if(!flags?.firebase&&!flags?.shopify)return {configured:false,range};
  const response={configured:true,range},sources=new Set();
  const sourceShop=flags.shopify?' da Shopify':'';
  for(const message of ['Pagamentos e vendas '+periods[range]+sourceShop,'Quantos clientes cadastrados'+sourceShop+'?']){
    requestSignal?.throwIfAborted();
    try{
      const result=await store.consult({message,agent:'Desempenho',geography:!!flags.shopify,includeCreated:!!flags.shopify,history:range==='history',signal:requestSignal});
      if(result?.sales){response.sales=result.sales;response.period=result.period}
      if(Number.isSafeInteger(result?.customers))response.customers=result.customers;
      if(result?.source)sources.add(result.source);
    }catch(e){response.error??=e.code==='ORBITA_STORE'?e.message:'Falha ao consultar a loja.'}
  }
  return {...response,source:[...sources].join(' + ')};
}
module.exports={...createStore(),createStore,apiVersion,dashboardMetrics};
