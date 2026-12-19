'use strict';

// Exercise the assembled app and its account cookies without a Mac identity.
// Preload the same file in the server to isolate Shopify and the Codex CLI.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {once}=require('node:events'),{spawn}=require('node:child_process');
const bundle=path.resolve(__dirname,'../../outputs/Orbita-Mac');
const domain='perfil-teste.myshopify.com';
const client='fixture-client-private',secret='fixture-secret-private',token='fixture-token-private';
const noSecrets=body=>assert.doesNotMatch(JSON.stringify(body),/fixture-\w+-private/);

function installFixtures(){
  const cp=require('node:child_process');
  cp.spawnSync=()=>({status:1,stdout:'',stderr:'Codex offline'});
  cp.spawn=()=>{throw Error('Nenhum processo externo deveria ser iniciado pelo painel')};
  globalThis.fetch=async(url,options)=>{
    assert.equal(new URL(url).origin,'https://'+domain);
    assert.equal(options.method,'POST');
    if(url.endsWith('/admin/oauth/access_token')){
      const body=new URLSearchParams(options.body);
      assert.equal(body.get('client_id'),client);
      assert.equal(body.get('client_secret'),secret);
      return Response.json({access_token:token,expires_in:86400});
    }
    assert.ok(url.endsWith('/graphql.json'));
    assert.equal(options.headers['X-Shopify-Access-Token'],token);
    const {query}=JSON.parse(options.body);
    if(query.startsWith('query Customers'))return Response.json({data:{customersCount:{count:7,precision:'EXACT'}}});
    if(query.startsWith('query HistoryAccess'))return Response.json({data:{
      shop:{createdAt:new Date(Date.now()-120*86400000).toISOString()},
      currentAppInstallation:{accessScopes:[{handle:'read_orders'}]}
    }});
    assert.match(query,/^query Sales/);
    assert.match(query,/displayAddress\s*\{\s*countryCodeV2/);
    const now=new Date().toISOString();
    const order={
      id:'fixture-order-private',name:'#1234',createdAt:now,test:false,
      displayAddress:{countryCodeV2:'GB'},transactionsCount:{count:1,precision:'EXACT'},
      transactions:[{id:'fixture-transaction-private',test:false,kind:'SALE',status:'SUCCESS',
        processedAt:now,amountSet:{shopMoney:{amount:'129.61',currencyCode:'GBP'}}}]
    };
    const nodes=[order];
    if(fs.existsSync(path.join(process.env.ORBITA_DATA_DIR,'second-order'))){
      nodes.push({...order,id:'fixture-next-private',name:'#1235',displayAddress:{countryCodeV2:'PT'},
        transactions:[{...order.transactions[0],id:'fixture-capture-private'}]});
    }
    return Response.json({data:{shop:{name:'Loja de teste',currencyCode:'GBP'},
      orders:{nodes,pageInfo:{hasNextPage:false,endCursor:null}}}});
  };
}

async function run(t){
  const home=os.homedir();
  const {chromium}=require(require.resolve('playwright',{paths:[
    __dirname,path.join(home,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
  ]}));
  const executablePath=fs.globSync(path.join(home,'Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-mac-*/chrome-headless-shell')).sort().at(-1);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-perfil-vendas-'));
  const port=String(47000+Math.floor(Math.random()*500)),base='http://127.0.0.1:'+port;
  const env={HOME:tmp,TMPDIR:tmp,PATH:process.env.PATH,ORBITA_PORT:port,ORBITA_DATA_DIR:path.join(tmp,'data'),
    ORBITA_META_BROWSER:'0',ORBITA_SALES_FIXTURE:'1',
    SHOPIFY_STORE_DOMAIN:domain,SHOPIFY_CLIENT_ID:client,SHOPIFY_CLIENT_SECRET:secret};
  const accounts=require('./account-store.cjs').openAccountStore(env.ORBITA_DATA_DIR);
  const server=spawn(process.execPath,['-r',__filename,'local-server.cjs'],{cwd:bundle,env,stdio:['ignore','pipe','inherit']});
  let browser;
  t.after(async()=>{
    await browser?.close();
    if(server.exitCode===null&&server.signalCode===null){
      const done=once(server,'exit');
      server.kill();
      await done;
    }
    accounts.close();
    fs.rmSync(tmp,{recursive:true,force:true});
  });
  const [started]=await Promise.race([once(server.stdout,'data'),once(server,'exit')]);
  assert.ok(String(started).includes(base),'O servidor de teste precisa de uma porta própria');

  browser=await chromium.launch({headless:true,executablePath});
  async function profile(name){
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    const headers={Origin:base,'Sec-Fetch-Site':'same-origin'};
    const email=name+'@example.test';
    const registration=await context.request.post(base+'/api/account/register',{
      headers,data:{name,email,password:'senha-ficticia-teste-'+name}
    });
    assert.equal(registration.status(),201);
    const {account}=await registration.json();
    assert.ok(account.id&&!account.device&&!account.salesAccess);
    const current=async()=>{
      const res=await context.request.get(base+'/api/account');
      assert.equal(res.status(),200);
      const {account:user}=await res.json();
      assert.equal(user.id,account.id);
      assert.ok(!user.device);
      noSecrets(user);
      return user;
    };
    const desk=async(op,status,data={},id=account.id)=>{
      const res=await context.request.post(base+'/api/desk/'+op,{
        data,headers:{...headers,'X-Orbita-Account':id}
      });
      assert.equal(res.status(),status,name+' · '+op);
      const result=await res.json();
      noSecrets(result);
      if(status!==200)assert.ok(!result.sales&&!result.customers);
      return result;
    };
    return {email,id:account.id,context,current,desk};
  }
  const a=await profile('vendas'),b=await profile('visitante');
  await a.desk('metrics',403);
  await accounts.setSalesAccess(a.email,'outra-loja.myshopify.com');
  await a.desk('metrics',403);
  await accounts.setSalesAccess(a.email,domain);
  assert.equal((await a.current()).salesAccess,true);
  assert.ok(!(await b.current()).salesAccess);
  await b.desk('metrics',403);
  await b.desk('metrics',401,{},a.id);
  for(const op of ['connections','configure','shopifySync','list','send','macFolder'])await a.desk(op,403);
  const result=await a.desk('metrics',200,{range:'30d'});
  assert.equal(result.source,'Shopify');
  assert.equal(result.range,'30d');
  assert.equal(result.customers,7);
  assert.equal(result.sales.grossCents,12961);
  assert.equal(result.sales.ordersCreated,1);
  assert.equal(result.sales.ordersWithPayment,1);
  assert.deepEqual(result.sales.countries,[{code:'GB',orders:1,grossCents:12961}]);

  const page=await a.context.newPage();
  const errors=[];
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>errors.push(e.message));
  const globe=page.frameLocator('#sales-globe');
  const gross=globe.locator('[data-metric=grossCents]').filter({hasText:/£\s*129,61/});
  const navigate=async view=>{
    await page.locator('#mobile-nav-toggle').click();
    await page.locator('#main-nav [data-view="'+view+'"]').click();
  };
  await page.goto(base+'/#vendas');
  await gross.waitFor();
  assert.equal(await globe.locator('[data-metric=ordersCreated]').innerText(),'1');
  assert.equal(await globe.locator('[data-destination=GB]').count(),1);
  assert.equal(await page.locator('#mesa-codex').count(),0);
  assert.ok(await globe.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await navigate('catalog');
  await page.locator('#view-catalog').waitFor();
  await navigate('sales');
  await gross.waitFor();
  const range=globe.locator('[data-sales-range]');
  const metrics=(key,timeout=6500)=>page.waitForResponse(r=>
    r.url()===base+'/api/desk/metrics'&&r.request().postDataJSON()?.range===key,{timeout});
  assert.equal(await globe.locator('[data-connect-store]').isVisible(),false);
  assert.equal(await range.locator('option[value=history]').evaluate(o=>o.hidden),false);
  for(const key of ['7d','history']){
    const [response]=await Promise.all([metrics(key),range.selectOption(key)]);
    assert.equal(response.status(),200);
    const data=await response.json();
    assert.equal(data.range,key);
    if(key==='history')assert.equal(data.period.limited,true);
    await globe.locator('[data-sales-range]:enabled').waitFor();
    await gross.waitFor();
    assert.equal(await range.inputValue(),key);
  }
  await globe.locator('.pv-store-notice').filter({hasText:'60 dias'}).waitFor();
  let reloads=0;
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())reloads++});
  fs.writeFileSync(path.join(env.ORBITA_DATA_DIR,'second-order'),'');
  const refreshed=await metrics('history',17500);
  assert.equal(refreshed.status(),200);
  assert.equal((await refreshed.json()).sales.ordersWithPayment,2);
  const updatedGross=globe.locator('[data-metric=grossCents]').filter({hasText:/£\s*259,22/});
  await updatedGross.waitFor();
  assert.equal(await globe.locator('[data-metric=ordersCreated]').innerText(),'2');
  assert.equal(await globe.locator('[data-destination=PT]').count(),1);
  assert.equal(await range.inputValue(),'history');
  assert.equal(reloads,0);
  await accounts.setSalesAccess(a.email,null);
  assert.ok(!(await a.current()).salesAccess);
  await a.desk('metrics',403);
  await page.reload();
  await page.locator('#orbita-shell').waitFor();
  await globe.locator('body').waitFor({state:'attached'});
  assert.equal(await updatedGross.count(),0);
  assert.deepEqual(errors,[]);
}

if(process.env.ORBITA_SALES_FIXTURE==='1')installFixtures();
else require('node:test')('Perfil Vendas · duas contas, permissão limitada, globo no celular e revogação',{timeout:45000},run);
