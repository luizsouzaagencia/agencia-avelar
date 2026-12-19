'use strict';

// Server-only settings. Persist a reference to the Google key file, never its contents.
const fs = require('node:fs');
const path = require('node:path');
const {createPrivateKey,randomUUID} = require('node:crypto');
const {createStore} = require('./loja.cjs');
const shopAuth = require('./shopify-auth.cjs');
const {createMeta} = require('./meta.cjs');
const {discoverMeta} = require('./meta-discovery.cjs');
const shopOptions=['SHOPIFY_SKIP_CART','SHOPIFY_SYNC_COUPONS'];
const shopCredentials=['SHOPIFY_CLIENT_ID','SHOPIFY_CLIENT_SECRET'];
const keys={
  shopify:['SHOPIFY_STORE_DOMAIN','SHOPIFY_ADMIN_TOKEN',...shopCredentials,...shopOptions],
  firebase:['FIREBASE_SERVICE_ACCOUNT_PATH','FIREBASE_CUSTOMERS_COLLECTION','FIREBASE_ORDERS_COLLECTION','FIREBASE_ORDER_FIELDS'],
  instagram:['ORBITA_IG_USER_ID','ORBITA_IG_TOKEN'],
  facebook:['ORBITA_FB_PAGE_ID','ORBITA_FB_PAGE_TOKEN']
};
const services=Object.keys(keys);
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const own=(v,k)=>Object.hasOwn(v,k);
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const storageError=()=>fail('Não consegui abrir ou atualizar as conexões privadas neste Mac. Confira o arquivo e as permissões da pasta do Órbita.',500);
const tokenOK=s=>typeof s==='string'&&/^[!-~]{1,8192}$/.test(s);

function readFile(file,privateFile=false) {
  if(process.platform==='win32'&&fs.lstatSync(file).isSymbolicLink())throw Error();
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try{
    const info=fs.fstatSync(fd);
    if(!info.isFile() || info.size>131072 ||
        (privateFile && ((process.platform!=='win32'&&(info.mode&0o777)!==0o600) || info.nlink!==1 ||
          (process.getuid && info.uid!==process.getuid())))) throw Error('Arquivo indisponível.');
    const raw=fs.readFileSync(fd,'utf8');
    return JSON.parse(privateFile&&process.platform==='win32'?require('./windows-local.cjs').protect(raw,true,file):raw);
  }finally{fs.closeSync(fd)}
}

function validAccount(file) {
  if (!file || !path.isAbsolute(file) || !/\.json$/i.test(file) || /[\x00-\x1f]/.test(file)) return false;
  try {
    const account=readFile(file);
    if (account.type!=='service_account' || typeof account.project_id!=='string' ||
        !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(account.project_id) ||
        typeof account.client_email!=='string' || !/^[\w.+-]+@[\w.-]+\.gserviceaccount\.com$/i.test(account.client_email) ||
        typeof account.private_key!=='string') return false;
    const key=createPrivateKey({key:account.private_key,format:'pem'});
    return key.asymmetricKeyType==='rsa'&&key.asymmetricKeyDetails.modulusLength>=2048;
  } catch {return false}
}

function validate(service,raw,version) {
  if (!record(raw) || Object.keys(raw).some(k=>!keys[service].includes(k))) fail('Use apenas os campos desta conexão.');
  const v={};
  for (const [key,value] of Object.entries(raw)) {
    if (typeof value!=='string' || value.length>16384 || value.includes('\0')) fail('Confira os campos da conexão.');
    if (value.trim()) v[key]=value.trim();
  }
  if (service==='shopify') {
    if (v.SHOPIFY_ADMIN_TOKEN) {
      if (shopCredentials.concat(shopOptions).some(k=>own(raw,k))) fail('Escolha um único método de conexão com a Shopify.');
      if (!tokenOK(v.SHOPIFY_ADMIN_TOKEN)) fail('Informe o token da API Admin da Shopify.');
    } else {
      v.SHOPIFY_STORE_DOMAIN=shopAuth.domain(v.SHOPIFY_STORE_DOMAIN);
      if (!shopCredentials.every(k=>tokenOK(v[k]))) fail('Informe o Client ID e o Client Secret do aplicativo.');
      for (const k of shopOptions) {
        if (own(raw,k)&&!['0','1'].includes(v[k])) fail('Confira as opções da Shopify.');
        v[k]??='0';
      }
    }
    if (!shopAuth.settings(v)) fail('Use o domínio da loja no formato sua-loja.myshopify.com.');
  } else if (service==='firebase') {
    if (!validAccount(v.FIREBASE_SERVICE_ACCOUNT_PATH)) fail('Informe o caminho completo de um arquivo .json de conta de serviço do Firebase válido neste Mac.');
    const customers=!!v.FIREBASE_CUSTOMERS_COLLECTION;
    const orders=!!(v.FIREBASE_ORDERS_COLLECTION||v.FIREBASE_ORDER_FIELDS);
    if (!customers&&!orders) fail('Informe a coleção de clientes ou configure os pedidos.');
    // Validate both collections separately, even when the other one is already usable.
    if (customers&&!createStore({env:{...v,FIREBASE_ORDERS_COLLECTION:''}}).status().firebase)
      fail('Confira o caminho da coleção de clientes.');
    if (orders&&!createStore({env:{...v,FIREBASE_CUSTOMERS_COLLECTION:''}}).status().firebase)
      fail('Informe a coleção de pedidos e o mapeamento completo dos campos em JSON.');
  } else if (!tokenOK(v[keys[service][1]]) ||
      !createMeta({env:{...v,ORBITA_META_VERSION:version}}).status()[service]) {
    fail('Confira o ID numérico e o token de acesso desta conta.');
  }
  return v;
}

function load(file) {
  try {
    const data=readFile(file,true);
    if (!record(data)||Object.entries(data).some(([service,values])=>
      !own(keys,service)||!record(values)||Object.entries(values).some(([key,value])=>
        !keys[service].includes(key)||typeof value!=='string'))) storageError();
    return data;
  }catch(e){
    if(e.code==='ENOENT') return {};
    storageError();
  }
}

function save(file,data) {
  const tmp=file+'.'+randomUUID()+'.tmp';
  let created=false;
  try{
    fs.mkdirSync(path.dirname(file),{mode:0o700,recursive:true});
    const fd=fs.openSync(tmp,'wx',0o600);
    created=true;
    try {
      fs.fchmodSync(fd,0o600);
      const raw=JSON.stringify(data);
      fs.writeFileSync(fd,process.platform==='win32'?require('./windows-local.cjs').protect(raw):raw,'utf8');
      fs.fsyncSync(fd);
    }finally{fs.closeSync(fd)}
    fs.renameSync(tmp,file);
  } catch {
    if(created)try{fs.unlinkSync(tmp)}catch{}
    storageError();
  }
}

function createConnections(directory,env=process.env,fetchImpl=globalThis.fetch) {
  const file=path.join(directory,'conexoes.json');
  let local={},badFile=false;
  try {local=load(file)}catch{badFile=true}
  // Never mix one target's shell-supplied ID with another target's stored token.
  const external=new Set(services.filter(s=>keys[s].some(k=>env[k])));
  const applied={};
  function apply(service,values) {
    if (service==='shopify') shopAuth.install(env,values);
    for (const k of keys[service]) {
      if (shopCredentials.includes(k)) continue;
      if (own(values,k)) env[k]=values[k];
      else if (own(applied,k)) delete env[k];
      applied[k]=env[k];
    }
  }
  for (const service of services) {
    if (external.has(service)||!own(local,service)) continue;
    try {apply(service,validate(service,local[service],env.ORBITA_META_VERSION))}
    catch {} // A removed key file must not prevent using other connections.
  }
  function locked(service) {
    return external.has(service)||keys[service].some(k=>env[k]&&env[k]!==applied[k]);
  }
  function configured(service){
    if (service==='shopify') return !!shopAuth.settings(env);
    const raw=Object.fromEntries(keys[service].filter(k=>env[k]).map(k=>[k,env[k]]));
    try {validate(service,raw,env.ORBITA_META_VERSION);return true}catch{return false}
  }
  function status() {
    const result=Object.fromEntries(services.map(service=>[service,{configured:configured(service),external:locked(service)}]));
    const shop=shopAuth.settings(env);
    if(shop?.id) Object.assign(result.shopify,{domain:shop.domain,mode:'client_credentials',skipCart:shop.skipCart,syncCoupons:shop.syncCoupons});
    return result;
  }
  // Check every target before the single atomic rename, including paired channels.
  function commit(previous,next,changed) {
    if (changed.some(locked)||previous!==local||JSON.stringify(load(file))!==JSON.stringify(local))
      fail('As conexões foram alteradas em outra janela. Confira e tente novamente.',409);
    save(file,next);
    local=next;
    for(const service of changed)apply(service,next[service]||{});
    return status();
  }
  function discover(token,signal){
    if(badFile)storageError();
    return discoverMeta(token,{fetch:fetchImpl,version:env.ORBITA_META_VERSION||'v27.0',signal});
  }
  function saveMeta(token,channels,accounts){
    if(badFile)storageError();
    const next={...local};
    for(const service of channels){
      if(!['facebook','instagram'].includes(service))fail('Escolha Facebook ou Instagram.');
      if(locked(service))fail('Esta conexão é definida no ambiente do servidor. Altere a configuração por lá.',409);
      const [key,secret]=keys[service];
      next[service]=validate(service,{[key]:accounts[service]?.id,[secret]:token},env.ORBITA_META_VERSION);
    }
    return commit(local,next,channels);
  }
  function handle(op,b={}) {
    if (badFile) storageError();
    if (op==='connections') return status();
    if (op!=='configure'||!record(b)||typeof b.service!=='string'||!own(keys,b.service)||
        (own(b,'remove')&&typeof b.remove!=='boolean')) fail('Escolha uma conexão disponível.');
    const service=b.service;
    if (locked(service)) fail('Esta conexão é definida no ambiente do servidor. Altere a configuração por lá.',409);
    const previous=local;
    const next={...local};
    if (own(b,'updateOptions')&&typeof b.updateOptions!=='boolean') fail('Confira as opções da Shopify.');
    if (b.updateOptions) {
      if (service!=='shopify'||b.remove||!local.shopify?.SHOPIFY_CLIENT_ID||!configured(service)||
          !record(b.values)||Object.keys(b.values).length!==shopOptions.length||!shopOptions.every(k=>own(b.values,k)))
        fail('Confira a conexão e as opções da Shopify.');
      next.shopify=validate(service,{...local.shopify,...b.values});
    } else if (b.remove) delete next[service];
    else next[service]=validate(service,b.values,env.ORBITA_META_VERSION);
    const persist=()=>commit(previous,next,[service]);
    // Check the candidate in isolation so a failed change keeps the last known good store.
    if (service==='shopify'&&next.shopify?.SHOPIFY_CLIENT_ID) return shopAuth.verify(next.shopify,fetchImpl).then(persist);
    return persist();
  }
  function sameDestination(service,values){
    if(!['instagram','facebook'].includes(service)||!record(values))return false;
    const key=keys[service][0];
    return !!env[key]&&typeof values[key]==='string'&&values[key].trim()===env[key];
  }
  function destinations(){
    return Object.fromEntries(['instagram','facebook'].filter(configured).map(c=>[c,env[keys[c][0]]]));
  }
  async function verify(service){
    if(!services.includes(service)||!configured(service))
      fail('Configure a conexão antes de testar.');
    if(service==='firebase'){
      try{return await createStore({env,fetch:fetchImpl}).verifyFirebase()}
      catch(e){fail(e.code==='ORBITA_STORE'?e.message:'Não consegui verificar o Firebase.',502)}
    }
    if(service==='shopify')return shopAuth.verify(env,fetchImpl);
    const [key,secret]=keys[service], id=env[key],token=env[secret],version=env.ORBITA_META_VERSION||'v27.0';
    const graph='https://graph.facebook.com/'+version+'/';
    const ig=service==='instagram';
    const url=graph+(ig?id+'/content_publishing_limit?fields=quota_usage':'me?fields=id,name');
    const options={method:'GET',headers:{Authorization:'Bearer '+token}};
    let r,data;
    try{
      r=await fetchImpl(url,{...options,signal:AbortSignal.timeout(15000),redirect:'error'});
      try{data=await r.json()}catch{data=null}
    }catch{fail('O serviço não respondeu. Confira a conexão com a internet.',502)}
    if(env[key]!==id||env[secret]!==token)fail('A conta mudou durante o teste. Verifique novamente.',409);
    if(r.status===429||(Array.isArray(data?.errors)&&data.errors.some(e=>e?.extensions?.code==='THROTTLED'))||[4,17,32,613].includes(data?.error?.code))
      fail('O serviço limitou as consultas. Aguarde alguns minutos e teste novamente.',429);
    if(!r.ok||!record(data)||data.error||(data.errors!=null&&(!Array.isArray(data.errors)||data.errors.length)))
      fail(data?.error?.code===190?'O token expirou ou é inválido. Renove o acesso à conta.':'O acesso não foi confirmado. Confira o token, o ID e as permissões.',502);
    if(ig){
      const usage=data?.data?.[0]?.quota_usage;
      if(!Number.isSafeInteger(usage)||usage<0)fail('A Meta não confirmou o acesso à cota de publicação.',502);
      return {message:'Consulta da cota de publicação confirmada para o Instagram '+id+'.'};
    }
    if(data?.id!==id)fail('O token não corresponde à Página informada. Confira o ID da Página.',409);
    return {message:'Leitura confirmada para a Página '+id+'. A permissão de publicar será verificada no envio.'};
  }
  // A malformed connections file should affect only the connections screen.
  function hasShopifyCatalog(){return !badFile&&!!shopAuth.settings(env)?.id}
  return {handle,verify,sameDestination,destinations,hasShopifyCatalog,discover,saveMeta};
}

// The paired sales reader must not attach the local desk or inherit any other integration.
function shopifyReader(directory){
  let cached,store;
  return function read(domain){
    const raw=load(path.join(directory,'conexoes.json')).shopify;
    if(!raw){cached=store=null;return null}
    const values=validate('shopify',raw);
    if(values.SHOPIFY_STORE_DOMAIN!==domain){cached=store=null;return null}
    if(!cached||!keys.shopify.every(k=>cached[k]===values[k])){
      cached=values;
      store=createStore({env:values});
    }
    return store;
  };
}

module.exports={createConnections,shopifyReader};
