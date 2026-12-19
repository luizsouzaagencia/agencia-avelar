'use strict';

// Server only. Keep installed app secrets and rotating tokens out of process.env,
// child processes, browser responses and URLs.
const apiVersion='2026-10';
const managed=new WeakMap();
const tokens=new WeakMap();
const validToken=v=>typeof v==='string'&&/^[!-~]{1,8192}$/.test(v);
const domainPattern=/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$/i;
const fail=(message,status=502)=>{throw Object.assign(new Error(message),{status,code:'ORBITA_STORE'})};
const limited=()=>fail('A Shopify limitou as consultas. Aguarde alguns minutos e tente novamente.',429);

function domain(input) {
  if(typeof input!=='string')return '';
  const name=input.trim().toLowerCase();
  const value=name.startsWith('https://')?name.slice(8).replace(/\/$/,''):
    name.includes('.')?name:name+'.myshopify.com';
  return domainPattern.test(value)?value:'';
}

function settings(env) {
  const saved=managed.get(env);
  if(saved&&(env.SHOPIFY_CLIENT_ID||env.SHOPIFY_CLIENT_SECRET||
     saved.SHOPIFY_STORE_DOMAIN!==env.SHOPIFY_STORE_DOMAIN))return null;
  const id=saved?.SHOPIFY_CLIENT_ID||env.SHOPIFY_CLIENT_ID;
  const secret=saved?.SHOPIFY_CLIENT_SECRET||env.SHOPIFY_CLIENT_SECRET;
  const token=env.SHOPIFY_ADMIN_TOKEN;
  const host=domain(env.SHOPIFY_STORE_DOMAIN);
  if(!host)return null;
  if(token){
    if(id||secret||!validToken(token)||!domainPattern.test(env.SHOPIFY_STORE_DOMAIN))return null;
    return {domain:host,token};
  }
  if(!validToken(id)||!validToken(secret)||
    ![env.SHOPIFY_SKIP_CART,env.SHOPIFY_SYNC_COUPONS].every(v=>v==null||v==='1'||v==='0'))return null;
  return {domain:host,id,secret,skipCart:env.SHOPIFY_SKIP_CART==='1',syncCoupons:env.SHOPIFY_SYNC_COUPONS==='1'};
}

function install(env,values) {
  managed.delete(env);
  tokens.delete(env);
  if(values.SHOPIFY_CLIENT_ID){
    managed.set(env,values);
    // Reuse the token obtained by VerifyShop. Only the credentials are persisted.
    const verified=tokens.get(values);
    if(verified)tokens.set(env,verified);
  }
}

function same(a,b) {
  return !!a&&!!b&&a.domain===b.domain&&a.id===b.id&&a.secret===b.secret&&a.token===b.token&&
    a.syncCoupons===b.syncCoupons&&a.skipCart===b.skipCart;
}

async function post(fetch,url,headers,body,signal) {
  let response,result;
  try{
    response=await fetch(url,{method:'POST',redirect:'error',headers,body,signal});
    try{result=await response.json()}catch{result=null}
  }catch{fail('A Shopify não respondeu. Confira sua conexão e tente novamente.')}
  if(response.status===429||Array.isArray(result?.errors)&&result.errors.some(e=>e?.extensions?.code==='THROTTLED'))limited();
  return {response,result};
}

async function exchange(config,fetch,signal,now) {
  const start=now();
  const {response,result}=await post(fetch,'https://'+config.domain+'/admin/oauth/access_token',
    {'Content-Type':'application/x-www-form-urlencoded'},
    new URLSearchParams({grant_type:'client_credentials',client_id:config.id,client_secret:config.secret}),signal);
  if(!response.ok||result?.error||result?.errors||!validToken(result?.access_token)||
     !Number.isSafeInteger(result.expires_in)||result.expires_in<1)
    fail('A Shopify não autorizou o aplicativo. Confira a loja, o Client ID, o Client Secret e se o app está instalado na mesma organização.');
  const ttl=Math.min(result.expires_in,86400)*1000;
  return {token:result.access_token,start,renewAt:start+ttl-Math.min(60000,ttl/10)};
}

// Bind each paginated read to one store. Refresh once per environment, even
// when the dashboard, catalog and scheduler request data at the same time.
function reader(env,fetch,signal,now=Date.now) {
  const config=settings(env);
  function current() {
    if(!config)fail('Conecte a Shopify antes de consultar a loja.',400);
    if(!same(config,settings(env)))fail('A conexão da Shopify mudou durante a consulta. Confira a loja e tente de novo.',409);
    signal?.throwIfAborted();
  }
  async function access() {
    if(config.token)return config.token;
    let entry=tokens.get(env);
    if(!same(entry?.config,config)){
      entry={config};
      tokens.set(env,entry);
    }
    if(!entry.token||now()<entry.start||now()>=entry.renewAt){
      entry.pending??=exchange(config,fetch,signal,now).then(data=>Object.assign(entry,data))
        .finally(()=>{delete entry.pending});
      await entry.pending;
      current();
      if(now()>=entry.renewAt)fail('O acesso à Shopify expirou. Tente novamente.');
    }
    return entry.token;
  }
  return async function graphql(query,variables={}) {
    current();
    if(typeof query!=='string'||!/^\s*(?:query\b|\{)/.test(query)||/\b(?:mutation|subscription)\b/i.test(query))
      fail('A conexão com a Shopify permite apenas consultas de leitura.',400);
    for(let attempt=0;attempt<2;attempt++){
      const token=await access();
      current();
      const {response,result}=await post(fetch,'https://'+config.domain+'/admin/api/'+apiVersion+'/graphql.json',
        {'Content-Type':'application/json','X-Shopify-Access-Token':token},JSON.stringify({query,variables}),signal);
      current();
      if(response.status===401&&!config.token){
        if(tokens.get(env)?.token===token)tokens.delete(env);
        if(!attempt)continue;
      }
      if(response.status===401||response.status===403)fail(config.token?
        'A Shopify recusou o acesso. Confira o domínio e o token Admin da loja.':
        'A Shopify recusou o acesso. Confira as credenciais e as permissões do aplicativo.');
      if(!response.ok||!result?.data||typeof result.data!=='object'||Array.isArray(result.data)||result.error||
         result.errors!=null&&(!Array.isArray(result.errors)||result.errors.length)||
         result.extensions?.search!=null&&(!Array.isArray(result.extensions.search)||result.extensions.search.some(s=>s?.warnings?.length)))
        fail('A Shopify não confirmou o resultado completo. Verifique permissões e limites da loja.');
      return result.data;
    }
  };
}

async function verify(env,fetch) {
  const config=settings(env);
  const graphql=reader(env,fetch,AbortSignal.timeout(15000));
  const data=await graphql('query VerifyShop {shop{myshopifyDomain} products(first:1){nodes{id}} currentAppInstallation{accessScopes{handle}}}');
  if(typeof data.shop?.myshopifyDomain!=='string'||data.shop.myshopifyDomain.toLowerCase()!==config.domain||!Array.isArray(data.products?.nodes))
    fail('Não foi possível confirmar a loja e o acesso aos produtos.');
  const scopes=data.currentAppInstallation?.accessScopes;
  const message='Leitura de produtos confirmada em '+config.domain+'.';
  if(!Array.isArray(scopes)||scopes.some(s=>typeof s?.handle!=='string')){
    if(config.id)fail('A Shopify não confirmou as permissões do aplicativo.');
    return {message:message+' A Shopify não informou as permissões para pedidos e clientes.',warning:true};
  }
  const has=resource=>scopes.some(s=>s.handle==='read_'+resource||s.handle==='write_'+resource);
  if(config.id&&!has('products'))fail('Ative read_products no aplicativo para consultar os produtos.');
  if(config.syncCoupons&&!has('discounts'))fail('Ative read_discounts no aplicativo ou desmarque a sincronização de cupons.');
  const missing=[];
  if(!has('orders'))missing.push('pedidos');
  if(!has('customers'))missing.push('clientes');
  return {message:message+(missing.length?' Falta acesso a '+missing.join(' e ')+'.':''),warning:!!missing.length};
}

module.exports={apiVersion,domain,settings,install,reader,verify};
