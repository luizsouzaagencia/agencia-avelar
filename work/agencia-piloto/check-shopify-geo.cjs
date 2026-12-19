'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {createStore}=require('./loja.cjs');

const instant='2026-12-14T12:00:00Z';
const request={message:'Vendas de hoje na Shopify',agent:'Desempenho',geography:true};
const tx=(id,kind='SALE',options={})=>({id,kind,test:false,status:'SUCCESS',processedAt:instant,
  amountSet:{shopMoney:{amount:'10.00',currencyCode:'BRL'}},...options});
const order=(id,code,transactions=[tx(id)],options={})=>({
  id,createdAt:instant,test:false,transactions,transactionsCount:{count:transactions.length,precision:'EXACT'},
  displayAddress:code==null?null:{countryCodeV2:code,city:'PRIVATE_CITY'},...options
});
const page=(nodes,endCursor=null)=>Response.json({data:{orders:{nodes,pageInfo:{hasNextPage:!!endCursor,endCursor}}}});
const access=(createdAt,handles=['read_orders'])=>Response.json({data:{shop:{createdAt},
  currentAppInstallation:{accessScopes:handles.map(handle=>({handle}))}}});
function fixture(read){
  const calls=[],env={SHOPIFY_STORE_DOMAIN:'teste.myshopify.com',SHOPIFY_ADMIN_TOKEN:'PRIVATE_TOKEN'};
  const store=createStore({env,now:()=>Date.parse(instant),fetch:async(_,options)=>{
    const body=JSON.parse(options.body);
    calls.push(body);
    return read(body,env);
  }});
  return {store,calls};
}

test('Globo · uma venda por pedido com pagamento no período do Recife, inclusive em páginas repetidas',async()=>{
  const split=order('a','BR',[tx('p1','SALE',{processedAt:'2026-12-14T03:00:00Z'}),tx('p2','CAPTURE'),tx('r','REFUND')],
    {createdAt:'2026-12-13T23:59:00Z',name:'#1234'});
  const {store,calls}=fixture(({variables})=>variables.after?page([
    split,order('b','US'),order('c','BR'),order('d',null),
    order('test','US',undefined,{test:true}),order('refund','PT',[tx('refund','REFUND')])
  ]):page([
    split,order('ignored','FR',[
      tx('before','SALE',{processedAt:'2026-12-14T02:59:59Z'}),
      tx('after','SALE',{processedAt:'2026-12-15T03:00:00Z'}),
      tx('test','SALE',{test:true}),tx('pending','SALE',{status:'PENDING'}),tx('auth','AUTHORIZATION')
    ])
  ],'next'));
  const result=await store.consult(request);
  assert.equal(result.source,'Shopify');
  const {paidOrders,...aggregates}=result.sales;
  assert.deepEqual(aggregates,{ordersWithPayment:4,ordersCreated:5,grossCents:5000,refundedCents:2000,netCents:3000,currency:'BRL',
    countries:[{code:'BR',orders:2,grossCents:3000},{code:'US',orders:1,grossCents:1000}],unlocated:1,unlocatedGrossCents:1000});
  assert.equal(paidOrders.length,4);
  assert.deepEqual(paidOrders[0],{name:'#1234',code:'BR',grossCents:2000,paidAt:'2026-12-14T12:00:00.000Z'});
  assert.equal(paidOrders[3].code,'');
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|countryCodeV2|displayAddress/);
  assert.deepEqual(calls.map(c=>c.variables.after),[null,'next']);
  for(const {query} of calls){
    assert.match(query,/displayAddress\{countryCodeV2\}/);
    assert.match(query,/createdAt name /);
    assert.doesNotMatch(query,/shippingAddress|billingAddress|customer|email|phone|city|latitude|longitude|zip/i);
  }
});

test('Globo · só solicita o país para o painel ou quando pedido explicitamente',async()=>{
  const {store,calls}=fixture(()=>page([order('a','BR',undefined,{name:'#5577'})]));
  const ordinary=await store.consult({message:'Vendas de hoje'});
  assert.doesNotMatch(calls[0].query,/Address|country|name/);
  assert.equal(Object.hasOwn(ordinary.sales,'countries'),false);
  const detail=await store.consult({message:'Quantos pedidos por país hoje?'});
  assert.match(calls[1].query,/displayAddress\{countryCodeV2\}/);
  assert.doesNotMatch(calls[1].query,/name/);
  assert.doesNotMatch(JSON.stringify(detail),/paidOrders|paidAt|#5577/);
  assert.match(detail.summary,/Brasil \(1\)/);
  await store.consult({message:'Vendas de hoje, sem separar por país.'});
  assert.doesNotMatch(calls[2].query,/Address|country/);
  const origin=await store.consult({message:'De onde estão saindo as vendas da Shopify?'});
  assert.match(origin.summary,/Brasil \(1\)/);
  assert.doesNotMatch(JSON.stringify(origin),/paidOrders|paidAt|#5577/);
  const byCountry=await store.consult({message:'Quais países compraram na Shopify?',agent:'Desempenho'});
  assert.match(byCountry.summary,/Brasil \(1\)/);
  assert.doesNotMatch(JSON.stringify(byCountry),/paidOrders|paidAt|#5577/);
});

test('Globo · país ausente, inválido ou conflitante não vira ponto no mapa',async()=>{
  const {store}=fixture(({variables})=>variables.after?page([order('a','US')]):
    page([order('a','PT'),order('b',null),order('c','ZZ'),order('d','PRIVATE_VALUE'),order('e','XX')],'next'));
  const {sales}=await store.consult(request);
  assert.deepEqual(sales.countries,[]);
  assert.equal(sales.unlocated,5);
  assert.equal(sales.unlocatedGrossCents,5000);
  assert.ok(sales.paidOrders.every(p=>p.code===''));
  assert.equal(sales.ordersWithPayment,5);
});

test('Globo · sem acesso ao país, mantém os totais e evita um mapa parcial',async()=>{
  const {store,calls}=fixture(({query,variables})=>{
    if(!variables.after)return page([order('a','BR')],'next');
    if(query.includes('displayAddress'))return Response.json({errors:[{message:'PRIVATE_ERROR',extensions:{code:'ACCESS_DENIED'}}]});
    return variables.after==='next'?page([order('b',null)],'last'):page([order('c',null)]);
  });
  const result=await store.consult(request);
  assert.equal(result.sales.geographyUnavailable,true);
  assert.equal(result.sales.grossCents,3000);
  assert.equal(result.sales.unlocated,3);
  assert.equal(result.sales.unlocatedGrossCents,3000);
  assert.ok(result.sales.paidOrders.every(p=>p.code===''));
  assert.deepEqual(result.sales.countries,[]);
  assert.deepEqual(calls.map(c=>[c.variables.after,c.query.includes('displayAddress')]),
    [[null,true],['next',true],['next',false],['last',false]]);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|Brasil/);
});

test('Painel · pedidos pagos limitados aos 20 mais recentes, sem truncar o faturamento',async()=>{
  const rows=Array.from({length:31},(_,i)=>order('PRIVATE_'+i,'BR',[
    tx('t'+i,'SALE',{processedAt:'2026-12-14T10:'+String(i).padStart(2,'0')+':00-03:00'})
  ],{name:i===30?'PRIVATE_1@x.invalid':i===29?'1001-A':'EN'+i}));
  const {store,calls}=fixture(({variables})=>variables.after?page(rows.slice(20)):page(rows.slice(0,20),'step2'));
  const {sales}=await store.consult(request);
  assert.equal(calls.length,2);
  assert.equal(sales.paidOrders.length,20);
  assert.equal(sales.paidOrders[0].name,'');
  assert.equal(sales.paidOrders[0].paidAt,'2026-12-14T13:30:00.000Z');
  assert.equal(sales.paidOrders[1].name,'1001-A');
  assert.equal(sales.paidOrders.at(-1).name,'EN11');
  assert.equal(sales.ordersWithPayment,31);
  assert.equal(sales.grossCents,31000);
  assert.deepEqual(sales.countries,[{code:'BR',orders:31,grossCents:31000}]);
  assert.doesNotMatch(JSON.stringify(sales),/PRIVATE_/);
});

test('Painel · identifica loja e moeda mesmo quando não há pagamentos',async()=>{
  const {store,calls}=fixture(()=>Response.json({data:{shop:{name:'  Loja \n Teste  ',currencyCode:'USD',email:'PRIVATE_MAIL'},
    orders:{nodes:[],pageInfo:{hasNextPage:false,endCursor:null}}}}));
  const {sales}=await store.consult(request);
  assert.match(calls[0].query,/shop\{name currencyCode\}/);
  assert.equal(sales.shopName,'Loja Teste');
  assert.equal(sales.currency,'USD');
  assert.deepEqual(sales.paidOrders,[]);
  assert.equal(sales.unlocatedGrossCents,0);
  assert.doesNotMatch(JSON.stringify(sales),/PRIVATE_/);
});

test('Globo · períodos de 7 e 30 dias incluem o primeiro dia inteiro e hoje no horário do Recife',async()=>{
  for(const [days,first] of [[7,'2026-12-08'],[30,'2026-11-15']]){
    const start=first+'T03:00:00Z';
    const {store,calls}=fixture(({variables})=>variables.after?page([
      order('late','BR',[tx('late','CAPTURE',{processedAt:instant})],{createdAt:'2026-11-01T10:00:00Z'}),
      order('tomorrow','BR',[tx('tomorrow','SALE',{processedAt:'2026-12-15T03:00:00Z'})],{createdAt:'2026-12-15T03:00:00Z'})
    ]):page([
      order('early','US',[tx('early','SALE',{processedAt:new Date(Date.parse(start)-1).toISOString()})],{createdAt:'2026-11-01T10:00:00Z'}),
      order('start','US',[tx('start','SALE',{processedAt:start})],{createdAt:start})
    ],'second'));
    const {sales,period}=await store.consult({...request,message:'Pagamentos e vendas dos últimos '+days+' dias da Shopify'});
    assert.equal(period.first,first);
    assert.equal(period.last,'2026-12-14');
    assert.equal(period.start,start);
    assert.equal(calls.length,2);
    for(const {variables} of calls)assert.equal(variables.q,"updated_at:>='"+start+"'");
    assert.equal(sales.ordersCreated,1);
    assert.equal(sales.ordersWithPayment,2);
    assert.equal(sales.grossCents,2000);
    assert.equal(sales.paidOrders[0].code,'BR');
    assert.equal(sales.paidOrders[1].paidAt,new Date(start).toISOString());
  }
});

test('Histórico · começa na criação da loja ou no instante exato do limite de 60 dias',async()=>{
  const old='2024-01-01T01:30:00Z',cutoff='2026-10-15T12:00:00Z';
  for(const [created,scopes,start,first,limited] of [
    ['2026-12-14T01:00:00Z',['read_orders'],'2026-12-14T01:00:00Z','2026-12-13',false],
    [old,['read_orders','read_all_orders'],old,'2023-12-31',false],
    [old,['read_orders'],cutoff,'2026-10-15',true],
    [cutoff,['read_orders'],cutoff,'2026-10-15',false]
  ]){
    const record=(id,at)=>order(id,'BR',[tx(id,'SALE',{processedAt:at})],{createdAt:at});
    const {store,calls}=fixture(({query})=>query.startsWith('query HistoryAccess')?access(created,scopes):
      page([record('before',new Date(Date.parse(start)-1).toISOString()),record('start',start),record('now',instant)]));
    const result=await store.consult({...request,history:true});
    assert.equal(calls.length,2);
    assert.match(calls[0].query,/shop\{createdAt\} currentAppInstallation\{accessScopes\{handle\}\}/);
    assert.equal(calls[1].variables.q,"updated_at:>='"+new Date(start).toISOString()+"'");
    assert.equal(result.period.first,first);
    assert.equal(result.period.last,'2026-12-14');
    assert.equal(result.period.limited,limited);
    assert.equal(result.sales.ordersCreated,2);
    assert.equal(result.sales.grossCents,2000);
    assert.doesNotMatch(JSON.stringify(result),/accessScopes|read_orders|read_all_orders/);
  }
});

test('Histórico · não expõe permissões ao chat nem inventa uma data para a loja',async()=>{
  const {store,calls}=fixture(({query})=>query.startsWith('query HistoryAccess')?access('2026-12-15T12:00:00Z'):page([]));
  const result=await store.consult({message:'Vendas de hoje',history:true});
  assert.equal(result.period.limited,undefined);
  assert.doesNotMatch(calls[0].query,/currentAppInstallation|accessScopes/);
  await assert.rejects(store.consult({...request,history:true}),/período de acesso/);
  assert.equal(calls.length,2);
});

test('Globo · respeita limites, troca de loja e falhas da consulta financeira',async()=>{
  for(const [read,status,attempts] of [
    [()=>new Response('',{status:429}),429,1],
    [(_,env)=>{env.SHOPIFY_STORE_DOMAIN='outra.myshopify.com';return page([]);},409,1],
    [()=>Response.json({errors:[{message:'PRIVATE_ERROR'}]}),502,2]
  ]){
    const {store,calls}=fixture(read);
    await assert.rejects(store.consult(request),e=>e.status===status&&!e.message.includes('PRIVATE_'));
    assert.equal(calls.length,attempts);
  }
});

test('Painel · consulta a mesma Shopify para clientes, pagamentos e globo quando há duas fontes',async t=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const {createDesk}=require('./mesa.cjs');
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-geo-'));
  const env={SHOPIFY_STORE_DOMAIN:'teste.myshopify.com',SHOPIFY_CLIENT_ID:'PRIVATE_ID',SHOPIFY_CLIENT_SECRET:'PRIVATE_SECRET',
    FIREBASE_SERVICE_ACCOUNT_PATH:'/fixture-only.json',FIREBASE_CUSTOMERS_COLLECTION:'customers',FIREBASE_ORDERS_COLLECTION:'orders'};
  t.mock.method(require('./conexoes.cjs'),'createConnections',()=>({
    handle:()=>({shopify:{configured:true,domain:env.SHOPIFY_STORE_DOMAIN,mode:'client_credentials'}})
  }));
  const store=createStore({env,now:()=>Date.parse(instant),read:async()=>assert.fail('Firebase não solicitado'),
    fetch:async(url,{body})=>{
      if(url.endsWith('/oauth/access_token'))return Response.json({access_token:'PRIVATE_TOKEN',expires_in:86400});
      const {query}=JSON.parse(body);
      if(query.startsWith('query HistoryAccess'))return access('2024-01-01T12:00:00Z');
      if(query.startsWith('query Customers'))return Response.json({data:{customersCount:{count:10,precision:'EXACT'}}});
      assert.match(query,/displayAddress\{countryCodeV2\}/);
      return page([order('PRIVATE_ORDER','BR',undefined,{name:'#1001'})]);
    }});
  assert.deepEqual(store.status(),{shopify:true,firebase:true});
  const desk=createDesk({directory,store,createBridge:()=>assert.fail('O painel não precisa consultar o modelo')});
  t.after(async()=>{await desk.close();fs.rmSync(directory,{recursive:true,force:true})});
  const result=await desk.handle(require('node:crypto').randomUUID(),'metrics',{});
  assert.equal(result.error,undefined);
  assert.equal(result.source,'Shopify');
  assert.equal(result.customers,10);
  assert.equal(result.shopifyHandle,'teste');
  assert.equal(result.sales.ordersWithPayment,1);
  assert.deepEqual(result.sales.countries,[{code:'BR',orders:1,grossCents:1000}]);
  assert.equal(result.sales.paidOrders[0].name,'#1001');
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|countryCodeV2|displayAddress/);
  for(const [range,first] of [['today','2026-12-14'],['yesterday','2026-12-13'],['7d','2026-12-08'],['30d','2026-11-15'],['history','2026-10-15']]){
    const report=await desk.handle(require('node:crypto').randomUUID(),'metrics',{range});
    assert.equal(report.range,range);
    assert.equal(report.period.first,first);
    assert.equal(report.period.limited,range==='history'?true:undefined);
    assert.equal(report.period.last,range==='yesterday'?first:'2026-12-14');
    assert.equal(report.sales.paidOrders.length,range==='yesterday'?0:1);
  }
});
