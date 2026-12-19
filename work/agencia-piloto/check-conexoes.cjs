'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {tmpdir}=require('node:os');
const {generateKeyPairSync}=require('node:crypto');
const {createConnections}=require('./conexoes.cjs');
const {createStore}=require('./loja.cjs');
const {createMeta}=require('./meta.cjs');

const shopify={SHOPIFY_STORE_DOMAIN:'fixture.myshopify.com',SHOPIFY_ADMIN_TOKEN:'fixture-secret-store'};
const instagram={ORBITA_IG_USER_ID:'123',ORBITA_IG_TOKEN:'fixture-secret-instagram'};
const facebook={ORBITA_FB_PAGE_ID:'456',ORBITA_FB_PAGE_TOKEN:'fixture-secret-facebook'};
const orderFields=JSON.stringify({id:'orderId',amount:'total',refunded:'returned',currency:'currency',
  status:'state',createdAt:'created',paidAt:'paid',refundedAt:'whenReturned',unit:'cents',statuses:{pago:'paid'}});
const fakeAccount={type:'service_account',client_email:'fixture@sample-project.iam.gserviceaccount.com',
  project_id:'sample-project',private_key:generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'})};
const disconnected={configured:false,external:false},connected={configured:true,external:false};
const empty={shopify:disconnected,facebook:disconnected,instagram:disconnected,firebase:disconnected};
function setup(t,env={}) {
  const root=fs.mkdtempSync(path.join(tmpdir(),'orbita-fixture-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const directory=path.join(root,'app');
  const file=path.join(directory,'conexoes.json');
  const account=path.join(root,'fake.json');
  fs.writeFileSync(account,JSON.stringify(fakeAccount),{mode:0o600});
  const firebase={FIREBASE_SERVICE_ACCOUNT_PATH:account,FIREBASE_CUSTOMERS_COLLECTION:'people',
    FIREBASE_ORDERS_COLLECTION:'stores/demo/orders',FIREBASE_ORDER_FIELDS:orderFields};
  const {handle}=createConnections(directory,env);
  return {directory,file,account,firebase,env,handle,save:(service,values)=>handle('configure',{service,values}),
    remove:service=>handle('configure',{service,remove:true}),list:()=>handle('connections')};
}
const safeError=status=>e=>e.status===status&&!(/fixture-secret|PRIVATE KEY|sample-project|orbita-fixture/.test(e.message));

test('Sem configuração, nenhum arquivo ou segredo no estado',t=>{
  const {directory,env,list}=setup(t);
  assert.deepEqual(list(),empty);
  assert.deepEqual(env,{});
  assert(!fs.existsSync(directory));
});
test('Salvar e reiniciar mantém os quatro serviços em um único arquivo privado',t=>{
  const {directory,file,env,save,list,firebase}=setup(t);
  assert.deepEqual(save('shopify',shopify),{...empty,shopify:connected});
  for(const [service,values] of Object.entries({firebase,instagram,facebook})) {
    assert(!JSON.stringify(save(service,values)).includes('fixture'));
  }
  assert.deepEqual(list(),{shopify:connected,firebase:connected,instagram:connected,facebook:connected});
  assert.deepEqual(fs.readdirSync(directory),['conexoes.json']);
  if(process.platform==='win32'){
    require('./windows-test-acl.cjs')(file);
    assert.match(fs.readFileSync(file,'utf8'),/^DPAPI:/)
  }else assert.equal(fs.statSync(file).mode&0o777,0o600);
  assert(!fs.readFileSync(file,'utf8').includes('PRIVATE KEY'));
  assert.deepEqual(createStore({env}).status(),{shopify:true,firebase:true});
  assert.deepEqual(createMeta({env}).status(),{instagram:true,facebook:true});
  const reloaded={};
  assert.deepEqual(createConnections(directory,reloaded).handle('connections'),list());
  assert.deepEqual(reloaded,env);
});
test('Substituir e remover é independente por serviço',t=>{
  const {directory,save,remove,env,firebase}=setup(t);
  save('instagram',instagram);save('facebook',facebook);save('firebase',firebase);
  save('firebase',{FIREBASE_SERVICE_ACCOUNT_PATH:firebase.FIREBASE_SERVICE_ACCOUNT_PATH,FIREBASE_CUSTOMERS_COLLECTION:'newpeople'});
  assert.equal(env.FIREBASE_ORDERS_COLLECTION,undefined);
  assert.equal(env.FIREBASE_ORDER_FIELDS,undefined);
  save('instagram',{...instagram,ORBITA_IG_TOKEN:'updated'});
  assert.equal(env.ORBITA_IG_TOKEN,'updated');
  assert.deepEqual(remove('instagram'),{...empty,firebase:connected,facebook:connected});
  assert.equal(env.ORBITA_IG_TOKEN,undefined);assert.equal(env.ORBITA_IG_USER_ID,undefined);
  remove('firebase');
  const restart={};
  createConnections(directory,restart);
  assert.deepEqual(restart,facebook);
});
test('Credenciais do ambiente têm prioridade e não se misturam com registros locais',t=>{
  const {file,directory,save}=setup(t);
  save('instagram',instagram);save('shopify',shopify);
  const shell={ORBITA_IG_USER_ID:'999',...shopify,SHOPIFY_ADMIN_TOKEN:'fixture-secret-env'};
  const {handle}=createConnections(directory,shell);
  assert.deepEqual(handle('connections'),{...empty,instagram:{configured:false,external:true},shopify:{configured:true,external:true}});
  assert.equal(shell.ORBITA_IG_TOKEN,undefined);
  assert.equal(shell.SHOPIFY_ADMIN_TOKEN,'fixture-secret-env');
  assert.throws(()=>handle('configure',{service:'shopify',remove:true}),safeError(409));
  assert.throws(()=>handle('configure',{service:'instagram',values:instagram}),safeError(409));
  handle('configure',{service:'facebook',values:facebook});
  assert(!fs.readFileSync(file,'utf8').includes('fixture-secret-env'));
  assert.deepEqual(createConnections(directory,{}).handle('connections'),{...empty,instagram:connected,shopify:connected,facebook:connected});
});
test('Somente os campos autorizados e valores válidos podem ser gravados',t=>{
  const {env,save,list,handle,directory}=setup(t);
  for (const [service,values] of [
    ['shopify',{...shopify,SHOPIFY_STORE_DOMAIN:'fixture.myshopify.com.invalid'}],
    ['shopify',{...shopify,SHOPIFY_ADMIN_TOKEN:'a b'}],
    ['instagram',{...instagram,ORBITA_IG_USER_ID:'x'}],
    ['facebook',{...facebook,ORBITA_FB_PAGE_TOKEN:'fixture-secret \nvalue'}],
    ['facebook',{...facebook,ORBITA_META_VERSION:'v90.0'}],
    ['instagram',{...instagram,PATH:'fixture-secret'}],
    ['instagram',JSON.parse('{"__proto__":{}}')],['shopify',null],['constructor',{}],['__proto__',{}]
  ]) assert.throws(()=>save(service,values),safeError(400));
  assert.throws(()=>handle('configure',{service:'shopify',remove:'no'}),safeError(400));
  assert.throws(()=>handle('bogus'),safeError(400));
  assert.deepEqual(env,{});assert.deepEqual(list(),empty);assert(!fs.existsSync(directory));
});
test('A conta Firebase requer JSON local de serviço, chave RSA e mapeamento consistente',t=>{
  const {save,account,firebase}=setup(t);
  for(const patch of [{FIREBASE_ORDER_FIELDS:'{}'},{FIREBASE_ORDER_FIELDS:''},{FIREBASE_ORDERS_COLLECTION:''},
    {FIREBASE_CUSTOMERS_COLLECTION:'missing/document'},{FIREBASE_SERVICE_ACCOUNT_PATH:'relative.json'},
    {FIREBASE_SERVICE_ACCOUNT_PATH:account+'.txt'},{FIREBASE_SERVICE_ACCOUNT_PATH:account+'.json'}]){
    assert.throws(()=>save('firebase',{...firebase,...patch}),safeError(400));
  }
  const alias=account+'.alias.json';fs.symlinkSync(account,alias);
  assert.throws(()=>save('firebase',{...firebase,FIREBASE_SERVICE_ACCOUNT_PATH:alias}),safeError(400));
  for(const data of ['fixture-secret',JSON.stringify({...fakeAccount,type:'user'}),
    JSON.stringify({...fakeAccount,private_key:'fixture-secret'}),JSON.stringify({...fakeAccount,client_email:'bad'})]){
    fs.writeFileSync(account,data);
    assert.throws(()=>save('firebase',firebase),safeError(400));
  }
});
test('Retirar a chave Firebase não interrompe a inicialização da Shopify',t=>{
  const {save,directory,account,firebase}=setup(t);
  save('firebase',firebase);save('shopify',shopify);fs.unlinkSync(account);
  const env={};
  const {handle}=createConnections(directory,env);
  assert.deepEqual(handle('connections'),{...empty,shopify:connected});assert.deepEqual(env,shopify);
  handle('configure',{service:'firebase',remove:true});
});
test('Arquivos alterados externamente e falhas na gravação preservam o estado anterior',t=>{
  const {env,save,directory,file}=setup(t);
  save('shopify',shopify);
  const previous=fs.readFileSync(file,'utf8');
  const second=createConnections(directory,{});
  second.handle('configure',{service:'facebook',values:facebook});
  assert.throws(()=>save('instagram',instagram),safeError(409));
  fs.writeFileSync(file,previous);
  const rename=t.mock.method(fs,'renameSync',()=>{throw Error('fixture-secret')});
  assert.throws(()=>save('facebook',facebook),safeError(500));
  rename.mock.restore();
  assert.deepEqual(env,shopify);
  assert.deepEqual(fs.readdirSync(directory),['conexoes.json']);
  assert.equal(fs.readFileSync(file,'utf8'),previous);
});
test('Arquivo privado malformado, com acesso amplo ou link simbólico não é carregado ou sobrescrito',t=>{
  const {directory,file,save,account}=setup(t);
  save('shopify',shopify);
  const run=()=>{
    const env={};
    const {handle}=createConnections(directory,env);
    assert.throws(()=>handle('configure',{service:'shopify',values:shopify}),safeError(500));
    assert.deepEqual(env,{});
  };
  if(process.platform==='win32'){
    // Somente a credencial sintética, protegida por DPAPI, na pasta temporária da suíte.
    const acl=require('node:child_process').execFileSync;
    const tool=path.join(process.env.SystemRoot,'System32/icacls.exe');
    acl(tool,[file,'/grant','*S-1-5-32-545:R'],{windowsHide:true});
    try{run()}finally{acl(tool,[file,'/remove:g','*S-1-5-32-545'],{windowsHide:true})}
  }else{fs.chmodSync(file,0o644);run()}
  fs.chmodSync(file,0o600);fs.writeFileSync(file,'fixture-secret');run();
  fs.unlinkSync(file);fs.symlinkSync(account,file);run();
});

test('Testar conexões lê somente os dados da conta e nunca devolve tokens ao painel',async t=>{
  const {directory,env}=setup(t);
  Object.assign(env,shopify,instagram,facebook);
  const calls=[];
  const c=createConnections(directory,env,async (url,o)=>{
    calls.push(url);assert.equal(o.redirect,'error');assert(!url.includes('fixture-secret'));
    if(url.includes('shopify')){
      assert.equal(o.method,'POST');
      assert.match(o.body,/query VerifyShop/);assert.doesNotMatch(o.body,/mutation/i);
      assert.equal(o.headers['X-Shopify-Access-Token'],env.SHOPIFY_ADMIN_TOKEN);
      return Response.json({data:{shop:{myshopifyDomain:env.SHOPIFY_STORE_DOMAIN},products:{nodes:[]}}});
    }
    assert.equal(o.method,'GET');
    if(url.includes('content_publishing_limit')){
      assert.equal(o.headers.Authorization,'Bearer '+env.ORBITA_IG_TOKEN);
      return Response.json({data:[{quota_usage:0}]});
    }
    assert.match(url,/\/me\?fields=id,name$/);
    assert.equal(o.headers.Authorization,'Bearer '+env.ORBITA_FB_PAGE_TOKEN);
    return Response.json({id:env.ORBITA_FB_PAGE_ID});
  });
  for(const service of ['instagram','facebook','shopify']){
    const result=await c.verify(service);
    assert.match(result.message,/confirmada/);
    assert.doesNotMatch(JSON.stringify(result),/fixture-secret/);
  }
  assert.deepEqual(c.destinations(),{instagram:'123',facebook:'456'});
  assert.equal(c.sameDestination('instagram',{...instagram,ORBITA_IG_TOKEN:'outro'}),true);
  assert.equal(c.sameDestination('instagram',{...instagram,ORBITA_IG_USER_ID:'234'}),false);
  await assert.rejects(c.verify('firebase'),safeError(400));assert.equal(calls.length,3);
});

test('Testar conexões rejeita Página diferente, conta sem token, falha da rede e divergência da loja',async t=>{
  const {directory}=setup(t);
  for(const [service,env,body,code] of [
    ['facebook',facebook,{id:'321'},409],
    ['facebook',{},null,400],
    ['shopify',shopify,{data:{shop:{myshopifyDomain:18},products:{nodes:[]}}},502],
    ['shopify',shopify,{data:{shop:{myshopifyDomain:'outra.myshopify.com'},products:{nodes:[]}}},502],
    ['instagram',instagram,{error:{code:190,message:'fixture-secret'}},502],
    ['instagram',instagram,{data:[]},502],
    ['instagram',instagram,null,502]
  ]){
    const c=createConnections(directory,{...env},async()=>{if(body)return Response.json(body);throw Error('fixture-secret')});
    await assert.rejects(c.verify(service),safeError(code));
  }
});

test('Firebase · valida credencial, clientes e pedido no reinício, sem devolver dados privados',async t=>{
  const {directory,save,firebase}=setup(t);
  save('firebase',firebase);
  const calls=[];
  const c=createConnections(directory,{},async (url,o)=>{
    calls.push(url);
    assert.equal(o.method,'POST');assert.equal(o.redirect,'error');
    if(url==='https://oauth2.googleapis.com/token'){
      const [h,p,sig]=o.body.get('assertion').split('.');
      assert.ok(require('node:crypto').verify('RSA-SHA256',Buffer.from(h+'.'+p),require('node:crypto').createPublicKey(fakeAccount.private_key),Buffer.from(sig,'base64url')));
      assert.equal(JSON.parse(Buffer.from(p,'base64url')).aud,url);
      return Response.json({access_token:'fixture-secret'});
    }
    assert.equal(o.headers.Authorization,'Bearer fixture-secret');
    const {structuredQuery:q}=JSON.parse(o.body);
    assert.equal(q.limit,1);
    if(q.from[0].collectionId==='people'){
      assert.deepEqual(q.select.fields,[{fieldPath:'__name__'}]);
      return Response.json([{document:{name:'cliente-privado'}}]);
    }
    assert.match(url,/documents\/stores\/demo:runQuery$/);
    assert.equal(q.from[0].collectionId,'orders');
    assert.deepEqual(q.select.fields.map(f=>f.fieldPath),['orderId','total','returned','currency','state','created','paid','whenReturned']);
    const when={timestampValue:'2026-12-10T09:00:00Z'};
    return Response.json([{document:{fields:{orderId:{stringValue:'pedido-privado'},state:{stringValue:'pago'},created:when,paid:when,
      total:{integerValue:'11524'},returned:{integerValue:'0'},currency:{stringValue:'BRL'}}}}]);
  });
  const result=await c.verify('firebase');
  assert.equal(calls.length,3);
  assert.match(result.message,/confirmada.*pedido/);
  assert.doesNotMatch(JSON.stringify(result),/privado|fixture|11524|sample-project|token|PRIVATE KEY/);
});

test('Firebase · respostas inválidas, acesso negado, coleção vazia e mapeamento incorreto',async t=>{
  const {directory,firebase}=setup(t);
  for(const [mode,expected] of [['login',/autenticar/],['forbidden',/clientes/],['malformed',/confirmou/],['mapping',/mapeamento/],['empty',/Sem registros/]]){
    const c=createConnections(directory,{...firebase},async (url,o)=>{
      if(url.includes('oauth2'))return mode==='login'?Response.json({error:'fixture-secret'},{status:401}):Response.json({access_token:'fixture-secret'});
      if(mode==='forbidden')return Response.json({error:'fixture-secret'},{status:403});
      if(mode==='malformed')return Response.json([{}]);
      if(mode==='mapping')return Response.json([{document:{fields:{client:{stringValue:'fixture-secret'}}}}]);
      return Response.json([{readTime:'2026-12-14T00:00:00Z'}]);
    });
    if(mode==='empty'){
      const result=await c.verify('firebase');
      assert.equal(result.warning,true);assert.match(result.message,expected);
    }
    else await assert.rejects(c.verify('firebase'),e=>safeError(502)(e)&&expected.test(e.message));
  }
});
test('Testar · uma conta alterada nunca fica marcada como verificada e o teste seguinte pode recuperar',async t=>{
  const {directory,env}=setup(t,{...facebook});
  let n=0;
  const c=createConnections(directory,env,async()=>{
    if(!n++)env.ORBITA_FB_PAGE_TOKEN='fixture-secret-novo';
    return Response.json({id:facebook.ORBITA_FB_PAGE_ID});
  });
  await assert.rejects(c.verify('facebook'),safeError(409));
  assert.match((await c.verify('facebook')).message,/confirmada/);
});
test('Shopify · o teste avisa quando falta acesso a clientes ou o serviço limita as consultas',async t=>{
  const {directory}=setup(t);
  let n=0;
  const c=createConnections(directory,{...shopify},async()=>{
    if(!n++)return Response.json({errors:[{extensions:{code:'THROTTLED'}}]});
    return Response.json({data:{shop:{myshopifyDomain:shopify.SHOPIFY_STORE_DOMAIN},products:{nodes:[]},currentAppInstallation:{accessScopes:[{handle:'write_orders'}]}}});
  });
  await assert.rejects(c.verify('shopify'),safeError(429));
  const result=await c.verify('shopify');
  assert.equal(result.warning,true);
  assert.match(result.message,/Falta acesso a clientes/);
});

test('Firebase · o teste de conexão aplica as mesmas regras de pagamento e estorno do painel',async t=>{
  const {directory,firebase}=setup(t);
  const when={timestampValue:'2026-12-10T09:00:00Z'};
  const order={orderId:{stringValue:'teste'},state:{stringValue:'pago'},created:when,paid:when,
    total:{integerValue:'500'},returned:{integerValue:'0'},currency:{stringValue:'BRL'}};
  for(const patch of [
    {returned:{integerValue:'600'},whenReturned:when},
    {returned:{integerValue:'100'},whenReturned:when},
    {paid:{stringValue:when.timestampValue}},
    {orderId:{stringValue:' '}}
  ]){
    const env={...firebase,FIREBASE_CUSTOMERS_COLLECTION:''};
    const client=createConnections(directory,env,async url=>Response.json(url.includes('oauth2')?{access_token:'mock'}:
      [{document:{fields:{...order,...patch}}}]));
    await assert.rejects(client.verify('firebase'),e=>safeError(502)(e)&&/estornos/.test(e.message));
  }
});

test('Shopify · identifica resposta sem permissões e distingue HTTP 401 e 429 mesmo sem JSON',async t=>{
  const {directory}=setup(t);
  const run=response=>createConnections(directory,{...shopify},async()=>response).verify('shopify');
  const missing=await run(Response.json({data:{shop:{myshopifyDomain:shopify.SHOPIFY_STORE_DOMAIN},products:{nodes:[]}}}));
  assert.equal(missing.warning,true);
  assert.match(missing.message,/permissões/);
  await assert.rejects(run(new Response('',{status:401})),e=>safeError(502)(e)&&/token Admin/.test(e.message));
  await assert.rejects(run(new Response('fixture-secret',{status:429})),e=>safeError(429)(e)&&/limitou/.test(e.message));
});

test('Conexões · bloqueia atualização de uma configuração local corrompida sem descartar a anterior',t=>{
  const {directory,save,file}=setup(t);
  save('shopify',shopify);
  for(const bad of [null,[],{SHOPIFY_STORE_DOMAIN:123},{...shopify,extra:'invalido'}]){
    const content=JSON.stringify({shopify:bad});
    fs.writeFileSync(file,content);
    const c=createConnections(directory,{});
    assert.throws(()=>c.handle('configure',{service:'instagram',values:instagram}),safeError(500));
    assert.equal(fs.readFileSync(file,'utf8'),content);
  }
});
