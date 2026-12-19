'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createConnections}=require('./conexoes.cjs');
const {createStore,apiVersion}=require('./loja.cjs');

const domain='minha-loja.myshopify.com';
const values={SHOPIFY_STORE_DOMAIN:'minha-loja',SHOPIFY_CLIENT_ID:'private-id',SHOPIFY_CLIENT_SECRET:'private-test&secret+1',
  SHOPIFY_SKIP_CART:'1',SHOPIFY_SYNC_COUPONS:'0'};
const status={configured:true,external:false,domain,mode:'client_credentials',skipCart:true,syncCoupons:false};
const body={service:'shopify',values};
const query='query Read {shop{myshopifyDomain}}';
const grant='https://'+domain+'/admin/oauth/access_token';
const graph='https://'+domain+'/admin/api/'+apiVersion+'/graphql.json';
const token=(n=1,ttl=86399)=>Response.json({access_token:'private-token-'+n,expires_in:ttl});
const verified=(permissions=['read_products','read_orders','read_customers'],shop=domain)=>Response.json({data:{
  shop:{myshopifyDomain:shop},products:{nodes:[]},
  currentAppInstallation:{accessScopes:permissions?.map(handle=>({handle}))}}});
const safe=status=>e=>e.status===status&&!/private-|secret\+1/.test(e.message);
function setup(t,fetch,env={}) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-auth-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return {dir,file:path.join(dir,'conexoes.json'),env,...createConnections(dir,env,fetch)};
}

test('Shopify · valida domínio e credenciais, testa a loja e guarda apenas no arquivo local privado',async t=>{
  const calls=[];
  const fetch=async(url,o)=>{
    calls.push({url,...o});
    if(url===grant)return token();
    return verified();
  };
  const {handle,file,env,verify,dir}=setup(t,fetch);
  const store=createStore({env,fetch});
  for(const input of ['minha-loja',domain,'HTTPS://MINHA-LOJA.MYSHOPIFY.COM/']){
    const result=await handle('configure',{service:'shopify',values:{...values,SHOPIFY_STORE_DOMAIN:input}});
    assert.deepEqual(result.shopify,status);
    assert.doesNotMatch(JSON.stringify([env,result]),/private-/);
    const [auth,check]=calls.splice(0);
    assert.equal(auth.url,grant);
    assert.equal(auth.method,'POST');
    assert.equal(auth.redirect,'error');
    assert.equal(auth.headers['Content-Type'],'application/x-www-form-urlencoded');
    assert.deepEqual(Object.fromEntries(new URLSearchParams(auth.body)),{
      grant_type:'client_credentials',client_id:values.SHOPIFY_CLIENT_ID,client_secret:values.SHOPIFY_CLIENT_SECRET});
    assert.equal(check.url,graph);
    assert.equal(check.method,'POST');
    assert.equal(check.redirect,'error');
    assert.equal(check.headers['X-Shopify-Access-Token'],'private-token-1');
    assert.match(check.body,/query VerifyShop/);
    assert.doesNotMatch(check.body,/private-/);
  }
  if(process.platform==='win32')require('./windows-test-acl.cjs')(file);
  else assert.equal(fs.statSync(file).mode&0o777,0o600);
  assert.deepEqual(JSON.parse(require('./windows-local.cjs').protect(fs.readFileSync(file,'utf8'),true)).shopify,{...values,SHOPIFY_STORE_DOMAIN:domain});
  assert.equal(store.status().shopify,true);
  assert.equal((await verify('shopify')).warning,false);
  assert.equal((await store.shopifyQuery(query,{x:1})).shop.myshopifyDomain,domain);
  assert.equal(calls.length,2);
  assert.equal(JSON.parse(calls[1].body).variables.x,1);
  const next={};
  const restart=createConnections(dir,next,fetch);
  assert.deepEqual(restart.handle('connections').shopify,status);
  assert.doesNotMatch(JSON.stringify(next),/private-/);
  await restart.verify('shopify');
  assert.equal(calls[2].url,grant);
  const after=restart.handle('configure',{service:'shopify',remove:true});
  assert.deepEqual(after.shopify,{configured:false,external:false});
  assert.deepEqual(next,{});
  assert.deepEqual(JSON.parse(require('./windows-local.cjs').protect(fs.readFileSync(file,'utf8'),true)),{});
  await assert.rejects(createStore({env:next,fetch}).shopifyQuery(query),safe(400));
  assert.equal(calls.length,4);
});

test('Shopify · bloqueia destinos que podem expor o segredo e combinações de modos ou opções inválidas',t=>{
  let requests=0;
  const {handle,file}=setup(t,async()=>requests++);
  for(const key of ['http://'+domain,'https://'+domain+':443','a/b','-a','a-','a.b','https://shop','https://x@'+domain,
      domain+'@example.com',domain+'?access','https://'+domain+'/admin',domain+'.example.net','https://'+domain+'#frag']){
    assert.throws(()=>handle('configure',{...body,values:{...values,SHOPIFY_STORE_DOMAIN:key}}),safe(400));
  }
  for(const patch of [{SHOPIFY_CLIENT_SECRET:''},{SHOPIFY_CLIENT_ID:'x y'},{SHOPIFY_CLIENT_SECRET:'x\ny'},
    {SHOPIFY_ADMIN_TOKEN:'another'},{SHOPIFY_SKIP_CART:true},{SHOPIFY_SYNC_COUPONS:'false'}]){
    assert.throws(()=>handle('configure',{...body,values:{...values,...patch}}),safe(400));
  }
  assert.equal(requests,0);
  assert.ok(!fs.existsSync(file));
});

test('Shopify · não salva nem substitui uma conexão se a autenticação, o domínio ou as permissões falharem',async t=>{
  let respond;
  const {handle,file,env}=setup(t,async(...args)=>respond(...args));
  const old={SHOPIFY_STORE_DOMAIN:domain,SHOPIFY_ADMIN_TOKEN:'private-legacy'};
  handle('configure',{service:'shopify',values:old});
  const original=fs.readFileSync(file,'utf8');
  for(const [fn,status] of [
    [()=>{throw Error('private-content')},502],
    [()=>new Response('private-error',{status:401}),502],
    [()=>new Response('private-error',{status:429}),429],
    [()=>token(1,0),502],
    [()=>Response.json({access_token:'private-token'}),502],
    [url=>url===grant?token():verified(['read_products'],'other.myshopify.com'),502],
    [url=>url===grant?token():verified(null),502],
    [url=>url===grant?token():verified(['read_orders']),502],
    [url=>url===grant?token():Response.json({data:{},errors:[{message:'private-error'}]}),502]
  ]){
    respond=fn;
    await assert.rejects(handle('configure',body),safe(status));
    assert.equal(fs.readFileSync(file,'utf8'),original);
    assert.deepEqual(env,old);
  }
});

test('Shopify · atualiza opções sem reenviar credenciais do painel e exige acesso a descontos apenas ao sincronizar cupons',async t=>{
  let scopes=['write_products'];
  const {handle,verify}=setup(t,async url=>url===grant?token():verified(scopes));
  await handle('configure',body);
  assert.equal((await verify('shopify')).warning,true);
  const options={service:'shopify',updateOptions:true,values:{SHOPIFY_SKIP_CART:'0',SHOPIFY_SYNC_COUPONS:'1'}};
  await assert.rejects(handle('configure',options),/read_discounts/);
  assert.deepEqual(handle('connections').shopify,status);
  assert.throws(()=>handle('configure',{...options,values:{...options.values,SHOPIFY_STORE_DOMAIN:'outra'}}),safe(400));
  assert.throws(()=>handle('configure',{...options,values:{SHOPIFY_SKIP_CART:'0'}}),safe(400));
  scopes.push('read_discounts');
  assert.deepEqual((await handle('configure',options)).shopify,{...status,skipCart:false,syncCoupons:true});
  scopes=['read_products','write_discounts'];
  assert.equal((await verify('shopify')).warning,true);
  scopes=['read_products'];
  await assert.rejects(verify('shopify'),/read_discounts/);
  handle('configure',{service:'shopify',remove:true});
  assert.throws(()=>handle('configure',options),safe(400));
});

test('Shopify · uma renovação simultânea antes de expirar atende painel, consultas e fotos, inclusive depois de HTTP 401',async()=>{
  const env={...values};
  let grants=0,now=1000,stale=false;
  const readTokens=[];
  const fetch=async(url,o)=>{
    if(url===grant)return token(++grants,600);
    readTokens.push(o.headers['X-Shopify-Access-Token']);
    if(stale){stale=false;return new Response('',{status:401})}
    return Response.json({data:{products:{nodes:[]},customersCount:{count:3,precision:'EXACT'}}});
  };
  const store=createStore({env,fetch,now:()=>now});
  const group=async()=>Promise.all([store.shopifyQuery(query),store.consult({message:'Quantos clientes?'}),store.socialPhotos()]);
  const [,consult,photos]=await group();
  assert.equal(consult.customers,3);
  assert.deepEqual(photos,[]);
  assert.equal(grants,1);
  now+=539000;
  await store.shopifyQuery(query);
  assert.equal(grants,1);
  now+=1100;
  await group();
  assert.equal(grants,2);
  assert.deepEqual(readTokens.slice(-3),Array(3).fill('private-token-2'));
  stale=true;
  await store.shopifyQuery(query);
  assert.equal(grants,3);
  assert.equal(readTokens.at(-1),'private-token-3');
});

test('Shopify · recusa mutações, credenciais externas incompletas e troca de loja durante renovação',async t=>{
  const env={...values};
  let requests=0;
  const fetch=async()=>{requests++;env.SHOPIFY_STORE_DOMAIN='outra';return token()};
  const {handle,dir}=setup(t,fetch,env);
  assert.deepEqual(handle('connections').shopify,{...status,external:true});
  assert.throws(()=>handle('configure',{service:'shopify',remove:true}),safe(409));
  const external=createConnections(dir,{SHOPIFY_CLIENT_ID:'private-id'},fetch);
  assert.deepEqual(external.handle('connections').shopify,{configured:false,external:true});
  const store=createStore({env,fetch});
  await assert.rejects(store.shopifyQuery('mutation Delete { delete }'),safe(400));
  await assert.rejects(store.shopifyQuery(query+' mutation Bad { delete }'),safe(400));
  assert.equal(requests,0);
  await assert.rejects(store.shopifyQuery(query),safe(409));
  assert.equal(requests,1);
});

test('Shopify · uma validação atrasada não reinstala credenciais depois de desconectar',async t=>{
  const {handle}=setup(t,async url=>url===grant?token():verified());
  await handle('configure',body);
  const pending=handle('configure',body);
  handle('configure',{service:'shopify',remove:true});
  await assert.rejects(pending,safe(409));
  assert.deepEqual(handle('connections').shopify,{configured:false,external:false});
});
