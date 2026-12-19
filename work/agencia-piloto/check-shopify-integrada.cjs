'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {createStore}=require('./loja.cjs');

const instant='2026-12-13T15:23:00Z';
const initial=()=>({SHOPIFY_STORE_DOMAIN:'loja-a.myshopify.com',SHOPIFY_ADMIN_TOKEN:'mock-first'});
const query=store=>store.consult({message:'Confira vendas, clientes e estoque do SKU LINHO-4 hoje',agent:'Desempenho'});
const fetchSales=store=>store.consult({message:'Vendas de hoje',agent:'Desempenho'});
const simulate=(env,fetch)=>createStore({env,fetch,now:()=>Date.parse(instant)});
const pageInfo={hasNextPage:false,endCursor:null};
const tx=(id,kind,amount,extra={})=>({
  id,kind,status:'SUCCESS',test:false,processedAt:instant,
  amountSet:{shopMoney:{amount,currencyCode:'BRL'}},...extra
});
const orders=(transactions,info=pageInfo)=>({
  nodes:[{id:'gid://shopify/Order/99',test:false,createdAt:instant,transactions}],pageInfo:info
});

test('Shopify integrada · confere catálogo, pagamentos, estornos, clientes e fotos sem dados de teste',async()=>{
  const calls=[];
  const env=initial();
  const store=simulate(env,async(url,o)=>{
    const {query,variables}=JSON.parse(o.body);
    assert.equal(url,'https://loja-a.myshopify.com/admin/api/2026-10/graphql.json');
    assert.equal(o.headers['X-Shopify-Access-Token'],env.SHOPIFY_ADMIN_TOKEN);
    assert.equal(o.method,'POST');
    assert.equal(o.redirect,'error');
    assert.doesNotMatch(query,/mutation|phone|email|originalSource/);
    const kind=query.match(/^query (\w+)/)[1];
    calls.push(kind);
    switch(kind){
      case 'Sales':
        assert.match(query,/transactions\s*\{[^{}]*\btest\b/);
        assert.equal(variables.after,null);
        return Response.json({data:{orders:orders([
          tx('1','SALE','100.00'),tx('2','CAPTURE','40.35'),tx('3','REFUND','30.00'),
          tx('4','SALE','200.00',{test:true}),tx('5','REFUND','40.35',{test:true}),
          tx('6','AUTHORIZATION','100.00'),tx('7','SALE','99.00',{status:'PENDING'})
        ])}});
      case 'Customers':
        assert.match(query,/customersCount\(limit:\s*null\)/);
        return Response.json({data:{customersCount:{count:107,precision:'EXACT'}}});
      case 'Products':
        assert.equal(variables.q,'sku:"LINHO-4"');
        return Response.json({data:{shop:{currencyCode:'BRL'},productVariants:{pageInfo,nodes:[
          {title:'G',price:'140.35',sku:'LINHO-4',inventoryQuantity:7,product:{title:'Camisa',status:'ACTIVE'}}
        ]}}});
      case 'SocialPhotos':
        assert.match(query,/on MediaImage/);
        return Response.json({data:{products:{pageInfo,nodes:[{title:'Camisa',status:'ACTIVE',
          onlineStoreUrl:'https://loja-a.myshopify.com/products/camisa',
          media:{nodes:[{}, {status:'READY',mimeType:'image/jpeg',image:{
            width:1080,height:1350,url:'https://cdn.shopify.com/s/files/1/2/camisa.jpg?v=4'
          }}]}}]}}});
      default: assert.fail('Consulta inesperada');
    }
  });
  const result=await query(store);
  assert.deepEqual(result.sales,{grossCents:14035,refundedCents:3000,netCents:11035,ordersCreated:1,ordersWithPayment:1,currency:'BRL'});
  assert.equal(result.customers,107);
  assert.equal(result.catalog.products[0].stock,7);
  assert.equal(result.catalog.products[0].priceCents,14035);
  assert.deepEqual(await store.socialPhotos(),[{title:'Camisa',url:'https://cdn.shopify.com/s/files/1/2/camisa.jpg?v=4'}]);
  assert.deepEqual(calls,['Sales','Customers','Products','SocialPhotos']);
});

test('Shopify integrada · mudança de loja ou token durante a consulta bloqueia páginas seguintes e resultados antigos',async()=>{
  for(const request of [s=>s.socialPhotos(),fetchSales,s=>s.consult({message:'Quantos clientes?'})]){
    for(const changeDomain of [true,false]){
      const env=initial(),attempts=[];
      const store=simulate(env,async(url,o)=>{
        attempts.push([new URL(url).hostname,o.headers['X-Shopify-Access-Token']]);
        if(changeDomain)env.SHOPIFY_STORE_DOMAIN='loja-b.myshopify.com';
        env.SHOPIFY_ADMIN_TOKEN='mock-second';
        const info={hasNextPage:attempts.length===1,endCursor:'next'};
        return Response.json({data:{products:{nodes:[],pageInfo:info},orders:orders([],info),customersCount:{count:10,precision:'EXACT'}}});
      });
      await assert.rejects(request(store),/conexão da Shopify mudou/);
      assert.deepEqual(attempts,[['loja-a.myshopify.com','mock-first']]);
    }
  }
});

test('Shopify integrada · recusa resultados parciais, transações sem data e contagens aproximadas',async()=>{
  for(const response of [
    {data:{orders:orders([tx('1','SALE','12.15',{processedAt:null})])}},
    {data:{orders:orders([],{})}},
    {data:{orders:orders([])},errors:[{message:'mock-first'}]}
  ]){
    await assert.rejects(fetchSales(simulate(initial(),async()=>Response.json(response))),e=>e.code==='ORBITA_STORE'&&!e.message.includes('mock-first'));
  }
  for(const customersCount of [{precision:'AT_LEAST',count:10000},{precision:'EXACT',count:-1}]){
    const store=simulate(initial(),async()=>Response.json({data:{customersCount}}));
    await assert.rejects(store.consult({message:'Quantos clientes?'}),/contagem exata/);
  }
});

test('Shopify integrada · uma lista truncada ou repetida de transações não pode produzir faturamento',async()=>{
  const withCount=(transactions,count,precision='EXACT')=>{
    const result=orders(transactions);
    result.nodes[0].transactionsCount={count,precision};
    return result;
  };
  const t=tx('venda','SALE','100.00');
  const example=data=>fetchSales(simulate(initial(),async(_,req)=>{
    assert.match(JSON.parse(req.body).query,/transactionsCount\{count precision\}/);
    return Response.json({data:{orders:data}});
  }));
  for(const item of [withCount([t],2),withCount([t,t],2),withCount([t],1,'AT_LEAST')])
    await assert.rejects(example(item),/todas as transações/);
  assert.equal((await example(withCount([t],1))).sales.netCents,10000);
});

test('Shopify integrada · SKU entre aspas, com espaço ou seguido por pontuação mantém o código exato',async()=>{
  const expected=[['SKU LINHO-4.','LINHO-4'],['SKU “LINHO azul 2”','LINHO azul 2'],['SKU: VESTIDO/4?','VESTIDO/4'],['SKU "A.b-4"','A.b-4']];
  for(const [fragment,sku] of expected){
    const store=simulate(initial(),async(_,o)=>{
      assert.equal(JSON.parse(o.body).variables.q,'sku:"'+sku+'"');
      return Response.json({data:{shop:{currencyCode:'BRL'},productVariants:{pageInfo,nodes:[
        {title:'G',price:'100',sku,inventoryQuantity:3,product:{title:'Camisa',status:'ACTIVE'}},
        {title:'M',price:'100',sku:sku+'-teste',inventoryQuantity:2,product:{title:'Camisa',status:'ACTIVE'}}
      ]}}});
    });
    const result=await store.consult({message:'Estoque do '+fragment});
    assert.deepEqual(result.catalog.products.map(p=>p.sku),[sku]);
  }
});

test('Shopify integrada · não calcula vendas se a Shopify limitar a consulta ou ignorar filtros',async()=>{
  const data={orders:orders([])};
  for(const partial of [{data,errors:{}},{data,extensions:{search:[{warnings:[{message:'mock-first'}]}]}}]){
    await assert.rejects(fetchSales(simulate(initial(),async()=>Response.json(partial))),e=>e.code==='ORBITA_STORE'&&!e.message.includes('mock-first'));
  }
  for(const response of [new Response('',{status:429}),Response.json({data,errors:[{extensions:{code:'THROTTLED'}}]})]){
    await assert.rejects(fetchSales(simulate(initial(),async()=>response)),/limitou/);
  }
});
