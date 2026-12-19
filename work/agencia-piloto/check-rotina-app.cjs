'use strict';
// Full local device, including routes and SQLite. All remote destinations
// are fake and Node fetch cannot leave this test. No real browser profile.
const {chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-agenda-app-'));
const port=String(45800+Math.floor(Math.random()*200));
const out=path.resolve(__dirname,'../../outputs');
process.env.ORBITA_DATA_DIR=tmp;
const device=require('./device.cjs');
const base='http://127.0.0.1:'+port;
const env={...process.env,ORBITA_PORT:port};
for(const key of Object.keys(env))if(/^(?:ORBITA_(?:IG|FB|META)_|SHOPIFY_|FIREBASE_)/.test(key))delete env[key];
const shim=path.join(tmp,'mock.cjs');
const account=path.join(tmp,'teste.json'),incident=path.join(tmp,'falha');
fs.writeFileSync(account,JSON.stringify({type:'service_account',project_id:'sample-project',
  client_email:'fixture@sample-project.iam.gserviceaccount.com',
  private_key:require('node:crypto').generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'})}),{mode:0o600});
fs.writeFileSync(shim,`
const path=require('node:path');
const when={timestampValue:new Date().toISOString()};
globalThis.fetch=async(url,options)=>{
  const outage=require('node:fs').existsSync(path.join(__dirname,'falha'));
  if(outage&&url.includes('/content_publishing_limit?'))return Response.json({error:{code:190,message:'token-privado'}},{status:400});
  if(outage&&url.endsWith('me?fields=id,name'))throw new Error('Rede indisponível token-privado');
  if(url==='https://oauth2.googleapis.com/token')return Response.json({access_token:'token-privado'});
  if(url.startsWith('https://firestore.googleapis.com/')){
    if(outage)return Response.json({error:'privado'},{status:403});
    const q=JSON.parse(options.body);
    if(q.structuredAggregationQuery)return Response.json([{result:{aggregateFields:{total:{integerValue:'17'}}}}]);
    if(q.structuredQuery.from[0].collectionId==='customers')return Response.json([{document:{name:'cliente-privado'}}]);
    return Response.json([{document:{fields:{id:{stringValue:'pedido-privado'},createdAt:when,paidAt:when,status:{stringValue:'paid'},amount:{integerValue:'16255'},currency:{stringValue:'BRL'},refunded:{integerValue:'0'}}}}]);
  }
  if(url.includes('/content_publishing_limit?')&&options.method==='GET')return Response.json({data:[{quota_usage:0}]});
  if(url.endsWith('me?fields=id,name')&&options.method==='GET')return Response.json({id:'2102',name:'Página de teste'});
  if(url.includes('example.myshopify.com/admin/')&&options.method==='POST'){
    const {query}=JSON.parse(options.body);
    if(query.includes('VerifyShop'))return Response.json({data:{shop:{myshopifyDomain:'example.myshopify.com'},products:{nodes:[]},currentAppInstallation:{accessScopes:outage?[]:[{handle:'read_orders'},{handle:'read_customers'}]}}});
    if(outage&&(query.startsWith('query Sales')||query.startsWith('query Customers')))return Response.json({errors:[{message:'token-privado'}]},{status:403});
    if(query.startsWith('query Customers'))return Response.json({data:{customersCount:{count:17,precision:'EXACT'}}});
    if(query.startsWith('query Sales'))return Response.json({data:{shop:{name:'Loja teste',currencyCode:'BRL'},
      orders:{pageInfo:{hasNextPage:false,endCursor:null},nodes:[{id:'pedido-privado',name:'#1001',test:false,
        displayAddress:{countryCodeV2:'BR'},createdAt:when.timestampValue,transactionsCount:{count:1,precision:'EXACT'},
        transactions:[{id:'tx-privado',kind:'SALE',test:false,status:'SUCCESS',processedAt:when.timestampValue,
          amountSet:{shopMoney:{amount:'162.55',currencyCode:'BRL'}}}]}]}}});
    if(query.includes('SocialPhotos'))return Response.json({data:{products:{nodes:Array.from({length:21},(_,i)=>({
      title:'Coleção de linho · '+(i+1),status:'ACTIVE',onlineStoreUrl:'https://example.myshopify.com/',
      media:{nodes:[{status:'READY',mimeType:'image/jpeg',image:{url:'https://cdn.shopify.com/s/files/1/test/foto'+(i+1)+'.jpg',width:1080,height:1350}}]}
    })),pageInfo:{hasNextPage:false}}}});
  }
  console.error('Operação não permitida no teste.');process.exit(2);
};
if(process.env.ORBITA_REAL!=='routine-app'){
  const mod=require(path.resolve('codex-bridge.cjs'));
  const model='gpt-6.3-astra';
  mod.createBridge=()=>({status:async()=>({ready:true,models:[{id:model,efforts:['ultra']}]}),
    async run({prompt,effort}){
      if(!prompt.includes('exatamente 21 objetos'))throw Error('Quantidade incorreta');
      const posts=Array.from({length:21},(_,i)=>({title:['A textura do linho','Luz de verão','Do trabalho ao jantar'][i%3]+' · '+(1+Math.floor(i/3)),instagram:'Coleção Nascente. '+i,facebook:'Conheça a coleção de linho. '+i}));
      return {model,effort,text:JSON.stringify({posts})};
    },close(){}});
}
`);
const start=()=>spawn(process.execPath,['-r',shim,'local-server.cjs'],{cwd:path.join(out,'Orbita-Mac'),env,stdio:['ignore','pipe','inherit']});
let server=start();
let browser,page;
const errors=[];
const pic=async file=>page.screenshot({path:path.resolve(__dirname,'../'+file+'.png')});
const el=q=>page.locator(q).first();
const btn=key=>el('#mesa-codex [data-act="'+key+'"]');
const visible=q=>el(q).waitFor({state:'visible'});
async function run(){
  await once(server.stdout,'data');
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  page=await browser.newPage({viewport:{width:1440,height:940}});
  page.setDefaultTimeout(8500);
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(base+'/#local='+device.ticket());
  await visible('.m-link .ready');
  await btn('agenda').click();await btn('ag-connect').click();
  for(const [service,id] of [['instagram','2101'],['facebook','2102'],['shopify','example.myshopify.com']]){
    await el('[data-service="'+service+'"]').click();
    if(service==='shopify')await el('[data-legacy]').click();
    await el('.m-config input[type=text]').fill(id);
    await el('.m-config input[type=password]').fill('mock');
    await el('.m-config button[type=submit]').click();
    await el('[data-verify="'+service+'"]').click();
    await page.waitForFunction(name=>document.querySelector('[data-tested="'+name+'"]')?.textContent.includes('confirmada'),service);
  }
  await el('[data-service=firebase]').click();
  for(const [key,value] of [['SERVICE_ACCOUNT_PATH',account],['CUSTOMERS_COLLECTION','customers'],['ORDERS_COLLECTION','orders']]){
    await el('[name="FIREBASE_'+key+'"]').fill(value);
  }
  await el('.m-config button[type=submit]').click();await visible('[data-verify=firebase]');
  const verifyAll=async fails=>{
    const network=page.waitForResponse(r=>r.url().endsWith('/api/desk/checkConnection'));
    await btn('verify-all').click();
    await network;
    await page.waitForFunction(()=>document.querySelectorAll('[data-tested]').length===4&&
      Array.from(document.querySelectorAll('[data-tested]')).every(e=>e.textContent&&!e.textContent.startsWith('Verificando'))&&
      !document.querySelector('[data-act=verify-all]').disabled);
    const body=await el('.m-settings').innerText();
    assert.doesNotMatch(body,/privado|PRIVATE KEY|teste.json/);
    assert.equal(await page.locator('.m-verification.m-warn').count(),fails?4:0);
    if(fails){
      assert.match(body,/expirou/);assert.match(body,/não respondeu/);assert.match(body,/Falta acesso a pedidos e clientes/);assert.match(body,/coleção de clientes/);
    }else assert.equal((body.match(/confirmada/g)||[]).length,4);
  };
  fs.writeFileSync(incident,'simulada');await verifyAll(true);await pic('conexoes-falhas');
  fs.unlinkSync(incident);
  const exit=once(server,'exit');server.kill();await exit;server=start();await once(server.stdout,'data');
  await page.reload();await visible('.m-link .ready');await btn('connection').click();await visible('[data-verify=firebase]');
  await verifyAll(false);await pic('conexoes-ok');
  await page.setViewportSize({width:320,height:780});
  assert.ok(await el('.m-panel').evaluate(p=>p.scrollWidth<=p.clientWidth+1));
  await page.setViewportSize({width:1440,height:940});
  await btn('close').click();
  console.log('4 conexões simuladas no painel, 4 falhas simultâneas e recuperação após reiniciar o serviço OK');
  const nav=v=>el('#main-nav [data-view="'+v+'"]').click();
  const metrics=async action=>{
    const res=page.waitForResponse(r=>r.url().endsWith('/api/desk/metrics'));
    await action();
    const data=await (await res).json();
    assert.doesNotMatch(JSON.stringify(data),/privado|PRIVATE KEY|teste.json/);
    return data;
  };
  const store=page.frameLocator('#view-sales iframe');
  const readySales=()=>store.getByText(/162,55/).first().waitFor({state:'visible'});
  const values=await metrics(()=>nav('sales'));
  assert.equal(values.sales?.netCents,16255);assert.equal(values.sales?.ordersWithPayment,1);
  assert.equal(values.customers,17);assert.equal(values.source,'Shopify');
  assert.deepEqual(values.sales.countries,[{code:'BR',orders:1,grossCents:16255}]);
  assert.equal(values.sales.paidOrders[0].name,'#1001');
  assert.equal(values.sales.shopName,'Loja teste');
  await readySales();
  assert.equal(await el('[data-shop-name]').textContent(),'Loja teste');
  for(const [key,length] of [['yesterday',1],['7d',7],['30d',30],['today',1]]){
    const next=await metrics(()=>store.locator('[data-sales-range]').selectOption(key));
    assert.equal(next.range,key);
    assert.equal((Date.parse(next.period.end)-Date.parse(next.period.start))/86400000,length);
    assert.equal(next.sales.ordersWithPayment,key==='yesterday'?0:1);
    await store.locator('[data-sales-range]:enabled').waitFor();
  }
  const update=()=>store.locator('[data-refresh-store]').click();
  fs.writeFileSync(incident,'simulada');
  assert.ok((await metrics(update)).error);
  await store.getByText('Falha na consulta').waitFor({state:'visible'});
  assert.equal(await store.locator('[data-metric=netCents]').innerText(),'—');
  fs.unlinkSync(incident);
  assert.equal((await metrics(update)).sales?.netCents,16255);
  await readySales();await nav('chat');
  console.log('Vendas · 1 pedido pago, 17 clientes, R$ 162,55 sem contar em dobro. Falha e recuperação pelo botão Atualizar OK');
  await btn('agenda').click();await btn('ag-create').click();
  const input=el('.m-box textarea');
  assert.match(await input.inputValue(),/três postagens todos os dias/);
  await input.fill((await input.inputValue())+' Coleção de linho Nascente. Até 16 palavras por legenda.');
  const completed=page.waitForResponse(r=>r.url().endsWith('/api/desk/send'));
  await btn('send').click();const sent=await (await completed).json();
  assert.equal(sent.model,'gpt-6.3-astra');assert.equal(sent.effort,'ultra');
  await page.waitForSelector('.m-answer [data-act=calendar],.m-failure',{timeout:320000});
  assert.match(await el('.m-log').innerText(),/42 envios por semana/);
  await btn('calendar').click();await visible('.ag-post');
  assert.equal(await page.locator('.ag-post').count(),21);
  assert.equal(await page.locator('.ag-post:visible').count(),3);
  await btn('ag-next').click();await btn('ag-prev').click();
  await el('.ag-post summary').click();await pic('rotina-pautas');
  await btn('ag-schedule').click();
  assert.equal(await el('[name=frequency]').inputValue(),'fresh');
  assert.equal(await page.locator('[name=channel]:checked').count(),2);
  await btn('ag-shop').click();
  await page.waitForFunction(()=>document.querySelector('.ag-progress')?.textContent.startsWith('21 fotos'));
  assert.equal(await page.locator('.ag-photo a').count(),21);
  await pic('rotina-aprovar');
  assert(await btn('ag-confirm').isDisabled());
  await el('[name=approved]').check();
  await el('[name=frequency]').selectOption('once');assert(await btn('ag-confirm').isDisabled());
  await el('[name=frequency]').selectOption('fresh');
  await el('[name=approved]').check();
  assert.match(await el('.ag-review').innerText(),/42 envios por semana/);
  await btn('ag-confirm').click();await visible('.ag-routine');
  assert.equal(await page.locator('.ag-row [data-state=scheduled]').count(),42);
  await pic('rotina-ativa');
  console.log('Ativação das duas redes OK');
  await btn('ag-toggle').click();await visible('.ag-routine [data-status=paused]');
  await page.reload();await visible('.m-link .ready');await btn('agenda').click();await visible('.ag-routine [data-status=paused]');
  await btn('ag-toggle').click();await visible('.ag-routine [data-status=active]');
  assert.equal(await page.locator('.ag-row [data-state=scheduled]').count(),42);
  await btn('ag-cancel').click();await btn('ag-cancel-confirm').click();
  await visible('.ag-state[data-state=cancelled]');
  assert.equal(await page.locator('.ag-row [data-state=scheduled]').count(),41);
  for(const width of [390,320]){
    await page.setViewportSize({width,height:844});
    await pic('rotina-mobile-'+width);
    assert.ok(await el('.m-panel').evaluate(p=>p.scrollWidth<=p.clientWidth+1));
  }
  await btn('ag-end').click();await btn('ag-end-confirm').click();
  await page.waitForFunction(()=>!document.querySelector('.ag-routine'));
  assert.equal(await page.locator('.ag-row [data-state=cancelled]').count(),42);
  assert.deepEqual(errors,[]);
  console.log('Retomada, persistência, cancelamento e telas móveis OK');
}
run().catch(async e=>{
  console.error(e.message.slice(0,450),e.stack?.split('\n').filter(l=>l.includes('rotina-app')).join(' '));
  if(page){await pic('rotina-erro');console.log((await el('#mesa-codex').innerText()).slice(-550),errors)}
  process.exitCode=1;
}).finally(async()=>{
  await browser?.close();
  if(server.exitCode===null){const exit=once(server,'exit');server.kill();await exit}
  fs.rmSync(tmp,{recursive:true,force:true});
});
