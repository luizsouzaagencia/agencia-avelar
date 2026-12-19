import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudSales } from '../lib/cloud-sales.mjs';

const owner='10000000-0000-4000-8000-000000000001';
const other='20000000-0000-4000-8000-000000000002';
const current=async()=>({id:owner,email:'private-owner@example.invalid'});
const today={range:'today'};
const stamp='2026-12-14T14:00:00.000Z';
const installation={owner,domain:'fixture.myshopify.com',clientId:'private-client',clientSecret:'private-secret'};
const prices=amount=>({shopMoney:{amount,currencyCode:'GBP'}});
function order(number,code,amount,paid){
  const when=paid?stamp:'2026-12-14T15:00:00.000Z';
  return {
    id:'private-order-'+number,name:'#'+number,createdAt:when,test:false,
    displayAddress:{countryCodeV2:code,city:'private-town',address1:'private-street'},
    customer:{email:'private-buyer@example.invalid'},cancelledAt:null,
    displayFinancialStatus:paid?'PAID':'PENDING',currentTotalPriceSet:prices(amount),
    transactionsCount:{count:1,precision:'EXACT'},
    transactions:[{id:'private-payment-'+number,test:false,kind:'SALE',status:paid?'SUCCESS':'PENDING',
      processedAt:when,amountSet:prices(amount)}]
  };
}

// Inject the transport throughout. Nothing here requires Vercel, a database or a real shop.
function fixture(config=JSON.stringify(installation)){
  const calls=[];
  const controls={unavailable:false,failed:false};
  const fetch=async(url,{body,headers,method,redirect})=>{
    const {origin,pathname}=new URL(url);
    assert.equal(origin,'https://fixture.myshopify.com');
    assert.equal(method,'POST');
    assert.equal(redirect,'error');
    if(pathname==='/admin/oauth/access_token'){
      calls.push('OAuth');
      assert.equal(body.get('client_secret'),installation.clientSecret);
      assert.equal(body.get('client_id'),installation.clientId);
      return Response.json({access_token:'private-token',expires_in:86400});
    }
    assert.ok(pathname.endsWith('/graphql.json'));
    assert.equal(headers['X-Shopify-Access-Token'],'private-token');
    const {query}=JSON.parse(body);
    const kind=query.match(/^query (\w+)/)?.[1];
    calls.push(kind);
    if(kind==='Customers')return Response.json({data:{customersCount:{count:5,precision:'EXACT'}}});
    if(kind==='HistoryAccess')return Response.json({data:{shop:{createdAt:'2026-12-13T16:00:00Z'},
      currentAppInstallation:{accessScopes:[{handle:'read_orders'}]}}});
    assert.equal(kind,'Sales');
    assert.doesNotMatch(query,/\b(?:email|customer|phone|city|address1|zip|latitude|longitude)\b/i);
    if(controls.failed)return Response.json({errors:[{message:'private-upstream-error'}]},{status:503});
    const withCountry=query.includes('displayAddress{countryCodeV2}');
    if(controls.unavailable&&withCountry)return Response.json({errors:[
      {message:'private-denied',path:['orders','nodes',0,'displayAddress'],extensions:{code:'ACCESS_DENIED'}}
    ]});
    const nodes=[order(1001,'GB','129.61',true),order(1002,'PT','450.00',false),
      {...order(1003,'US','250.00',true),test:true}];
    if(!withCountry)for(const node of nodes)delete node.displayAddress;
    return Response.json({data:{shop:{name:'Loja exemplo',currencyCode:'GBP',email:'private-mail'},
      orders:{nodes,pageInfo:{hasNextPage:false,endCursor:null}}}});
  };
  return {sales:createCloudSales(config,{fetch,now:()=>Date.parse('2026-12-14T17:00:00Z')}),calls,controls};
}

test('Vendas web · só o titular autenticado pode consultar a Shopify',async()=>{
  const {sales,calls}=fixture();
  await assert.rejects(sales(async()=>null,owner,today),{status:401});
  await assert.rejects(sales(current,other,today),{status:401});
  await assert.rejects(sales(async()=>({id:other}),other,today),{status:403});
  assert.deepEqual(calls,[]);
});

test('Vendas web · instalação ausente, inválida ou fora da Shopify não abre uma conexão',async()=>{
  for(const config of ['',JSON.stringify({...installation,owner:'inválido'}),
      JSON.stringify({...installation,domain:'fixture.myshopify.com.example.invalid'})]){
    const {sales,calls}=fixture(config);
    await assert.rejects(sales(current,owner,today),{status:503});
    assert.deepEqual(calls,[]);
  }
});

test('Vendas web · o cliente só escolhe um período válido',async()=>{
  const {sales,calls}=fixture();
  for(const data of [null,{},[],{range:'all'},{range:1},{range:['7d']},
    {...today,domain:'outra.myshopify.com'},{...today,owner:other},{...today,query:'query { shop { name } }'}]){
    await assert.rejects(sales(current,owner,data),{status:400});
  }
  assert.deepEqual(calls,[]);
});

test('Vendas web · pedidos pendentes entram na lista, só os pagos entram no globo e faturamento',async()=>{
  const {sales}=fixture();
  const report=await sales(current,owner,{range:'history'});
  assert.equal(report.shopifyHandle,'fixture');
  assert.equal(report.source,'Shopify');
  assert.equal(report.period.first,'2026-12-13');
  assert.equal(report.customers,5);
  const s=report.sales;
  assert.equal(s.currency,'GBP');
  assert.equal(s.grossCents,12961);
  assert.equal(s.netCents,12961);
  assert.equal(s.ordersCreated,2);
  assert.equal(s.ordersWithPayment,1);
  assert.deepEqual(s.countries,[{code:'GB',orders:1,grossCents:12961}]);
  assert.deepEqual(s.paidOrders,[{name:'#1001',paidAt:stamp,code:'GB',grossCents:12961}]);
  assert.deepEqual(s.recentOrders.map(o=>[o.name,o.status,o.totalCents,o.code]),[
    ['#1002','PENDING',45000,'PT'],['#1001','PAID',12961,'GB']
  ]);
  assert.doesNotMatch(JSON.stringify(report),/private-|customer\b|displayAddress|address1|@|token|secret|accessScopes|#1003/i);
});

test('Vendas web · sessão revogada durante uma leitura compartilhada não recebe o resultado',async()=>{
  const {sales,calls}=fixture();
  let checks=0;
  const expire=async()=>++checks===1?{id:owner}:null;
  const [authorized,revoked,different]=await Promise.all([
    sales(current,owner,today),
    assert.rejects(sales(expire,owner,today),{status:401}),
    sales(current,owner,{range:'7d'})
  ]);
  assert.equal(authorized.range,'today');
  assert.equal(revoked,undefined);
  assert.equal(different.range,'7d');
  assert.equal(checks,2);
  assert.equal(calls.filter(k=>k==='Sales').length,2);
  await sales(current,owner,today);
  assert.equal(calls.filter(k=>k==='Sales').length,3);
  assert.equal(calls.filter(k=>k==='OAuth').length,1);
});

test('Vendas web · acesso negado ao país mantém os totais sem inventar destinos',async()=>{
  const {sales,controls}=fixture();
  controls.unavailable=true;
  const report=await sales(current,owner,today);
  assert.equal(report.sales.geographyUnavailable,true);
  assert.equal(report.sales.grossCents,12961);
  assert.deepEqual(report.sales.countries,[]);
  assert.ok(report.sales.recentOrders.every(o=>!o.code));
  assert.doesNotMatch(JSON.stringify(report),/private-/);
});

test('Vendas web · falha da Shopify não vira faturamento zero e a consulta seguinte se recupera',async()=>{
  const {sales,controls}=fixture();
  controls.failed=true;
  await assert.rejects(sales(current,owner,today),error=>{
    assert.equal(error.status,502);
    assert.doesNotMatch(error.message,/private-/);
    return true;
  });
  controls.failed=false;
  assert.equal((await sales(current,owner,today)).sales.grossCents,12961);
});
