'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {generateKeyPairSync}=require('node:crypto');
const {createStore}=require('./loja.cjs');

const now=()=>Date.parse('2026-12-13T20:00:00Z');
const date='2026-12-13T04:00:00Z';
const old='2026-12-13T01:00:00Z';
const shop={SHOPIFY_STORE_DOMAIN:'exemplo.myshopify.com',SHOPIFY_ADMIN_TOKEN:'segredo'};
const json=value=>({ok:true,json:async()=>value});
const getSales=store=>store.consult({message:'Quanto entrou hoje?',agent:'Desempenho'});
const mockShop=fn=>createStore({env:shop,now,fetch:async (url,req)=>{
  assert.equal(url,'https://exemplo.myshopify.com/admin/api/2026-10/graphql.json');
  assert.equal(req.redirect,'error');
  const {query,variables}=JSON.parse(req.body);
  assert.match(query,/^query /);
  assert.doesNotMatch(query,/email|address|phone|mutation/i);
  return json({data:fn(query,variables)});
}});
const tx=(id,amount,kind='SALE',processedAt=date,status='SUCCESS',currencyCode='BRL')=>
  ({id,kind,status,processedAt,amountSet:{shopMoney:{amount,currencyCode}}});
const order=(id,transactions,createdAt=date,test=false)=>({id,transactions,createdAt,test});
const page=(nodes,hasNextPage=false)=>({orders:{nodes,pageInfo:{hasNextPage,endCursor:'page2'}}});
test('sem configuração ou sem intenção de dados não há chamadas externas',async()=>{
  const calls=[];
  for(const env of [{},{...shop,SHOPIFY_STORE_DOMAIN:'host.myshopify.com.exemplo.net'},shop]){
    const store=createStore({env,fetch:async()=>calls.push(true)});
    if (env!==shop) assert.equal(await getSales(store),null);
    for(const message of ['Olá','Como integrar Shopify e Firebase?','Quero um banner sem catálogo','Faça uma página de vendas']){
      assert.equal(await store.consult({message,agent:'Design'}),null);
    }
    assert(!JSON.stringify(store.status()).includes('segredo'));
  }
  assert.equal(calls.length,0);
});
test('Shopify concilia entradas, reembolsos e repetição de eventos em páginas diferentes',async()=>{
  const sales=await getSales(mockShop((query,{after})=>after?
    page([order(1,[tx('a','199.00')]),order(3,[tx('c','100.00','CAPTURE',old),tx('d','50.00','REFUND')],old)]):
    page([order(1,[tx('a','199.00'),tx('auth','199','AUTHORIZATION')]),order(2,[tx('b','249','CAPTURE')]),
      order(4,[tx('e','149','SALE',date,'PENDING')]),order(5,[tx('f','79')],date,true)],true)));
  assert.deepEqual(sales.sales,{ordersCreated:3,ordersWithPayment:2,grossCents:44800,refundedCents:5000,netCents:39800,currency:'BRL'});
  assert.equal(sales.period.first,'2026-12-13');
});
test('Shopify recusa valores e moedas incompatíveis', async()=>{
  for(const transactions of [[tx(1,'-10')],[tx(1,'12.001')],[tx(1,'x')],[tx('same','1'),tx('same','2')],[tx(1,10),tx(2,11,'SALE',date,'SUCCESS','USD')]]){
    await assert.rejects(getSales(mockShop(()=>page([order(1,transactions)]))));
  }
});
test('A loja confirma limites de períodos e recusa datas ambíguas',async()=>{
  const store=mockShop(()=>page([]));
  for(const [message,first,last] of [
    ['Qual foi o ticket médio da Shopify de 6/12/2026 até 10/12/2026?', '2026-12-06','2026-12-10'],
    ['Quanto faturamos na semana passada?', '2026-11-30','2026-12-06'],
    ['Vendas do mês passado', '2026-11-01','2026-11-30'],
    ['Pedidos em 2026-12-12','2026-12-12','2026-12-12']
  ]) {
    const {period}=await store.consult({message,agent:'Desempenho'});
    assert.equal(period.first,first);assert.equal(period.last,last);
  }
  for(const message of ['Vendas em 0 dias','Pedidos em 9/12','Pedidos de 13/12/2026 até 10/12/2026','Pedidos em 2026-11-31']) {
    await assert.rejects(store.consult({message,agent:'Desempenho'}),e=>e.code==='ORBITA_STORE');
  }
});
test('Shopify busca SKU com variáveis e retorna somente títulos e dados públicos',async()=>{
  const store=mockShop((query,variables)=>{
    assert.equal(variables.q,'sku:"ABC-37"');
    return {shop:{currencyCode:'BRL'},productVariants:{nodes:[{title:'Areia',sku:'ABC-37',price:'123.45',inventoryQuantity:0,product:{title:'Camisa',status:'ACTIVE'},internal:'privado'}],pageInfo:{hasNextPage:false}}};
  });
  const r=await store.consult({message:'Confira o estoque do SKU ABC-37',agent:'Pesquisa de produto'});
  assert.equal(r.catalog.products[0].priceCents,12345);assert.equal(r.catalog.products[0].stock,0);assert(!JSON.stringify(r).includes('privado'));
});
test('Shopify não inclui credenciais, respostas brutas nem clientes no erro ou resultado',async()=>{
  const customers=await mockShop(()=>({customersCount:{precision:'EXACT',count:7}})).consult({message:'Quantos clientes?'});
  assert.equal(customers.customers,7);
  await assert.rejects(getSales(mockShop(()=>{throw new Error('segredo');})),e=>!e.message.includes('segredo'));
});

const mapping={id:'number',amount:'gross',refunded:'returned',currency:'currency',status:'state',createdAt:'createdAt',paidAt:'paidAt',refundedAt:'refundedAt',unit:'cents',statuses:{pago:'paid',pendente:'pending',parcial:'partially_refunded',cancelado:'cancelled',devolvido:'refunded'}};
const firebase={FIREBASE_SERVICE_ACCOUNT_PATH:'/fixture-only.json',FIREBASE_CUSTOMERS_COLLECTION:'customers',FIREBASE_ORDERS_COLLECTION:'stores/example/orders',FIREBASE_ORDER_FIELDS:JSON.stringify(mapping)};
const mockAccount={type:'service_account',client_email:'test@example.invalid',project_id:'sample-project',private_key:generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'}),token_uri:'https://example.invalid'};
function doc(number,gross,state,returned=0,paidAt=date,refundedAt=date){
  const fields={number:{stringValue:number},gross:{integerValue:String(gross)},state:{stringValue:state},returned:{integerValue:String(returned)},currency:{stringValue:'BRL'},createdAt:{timestampValue:date},name:{stringValue:'privado'}};
  if(paidAt) fields.paidAt={timestampValue:paidAt};
  if(returned) fields.refundedAt={timestampValue:refundedAt};
  return {document:{fields}};
}
function mockFirebase(rows,env=firebase){
  return createStore({env,now,read:async path=>{assert.equal(path,firebase.FIREBASE_SERVICE_ACCOUNT_PATH);return JSON.stringify(mockAccount);},
    fetch:async(url,req)=>{
      assert.equal(req.redirect,'error');
      if(url==='https://oauth2.googleapis.com/token')return json({access_token:'segredo'});
      assert.match(url,/^https:\/\/firestore.googleapis.com\/v1\/projects\/sample-project\/databases\/\(default\)\/documents/);
      assert.equal(req.headers.Authorization,'Bearer segredo');
      if(url.endsWith(':runAggregationQuery'))return json([{result:{aggregateFields:{total:{integerValue:'13'}}}}]);
      assert(url.endsWith('/stores/example:runQuery'));
      const query=JSON.parse(req.body).structuredQuery;
      assert.deepEqual(query.from,[{collectionId:'orders'}]);assert(!query.select.fields.some(f=>f.fieldPath==='name'));
      return json(rows);
    }});
}
test('Firebase usa contador de clientes sem identificadores, datas de Recife e deduplicação por pedido',async()=>{
  const store=mockFirebase([doc('101',19900,'pago'),doc('102',24900,'parcial',5000),doc('103',14900,'pendente',0,null),doc('104',18000,'cancelado',0,null)]);
  const result=await store.consult({message:'Vendas e clientes de hoje',agent:'Desempenho'});
  assert.deepEqual(store.status(),{shopify:false,firebase:true});
  assert.equal(result.customers,13);
  assert.deepEqual(result.sales,{ordersCreated:4,ordersWithPayment:2,grossCents:44800,refundedCents:5000,netCents:39800,currency:'BRL'});
  assert(!/privado|segredo|101|102|example/.test(JSON.stringify(result)));
});
test('Firebase não confunde data do pagamento com a do reembolso',async()=>{
  const result=await getSales(mockFirebase([doc('x',2000,'devolvido',2000,old)]));
  assert.equal(result.sales.grossCents,0);assert.equal(result.sales.netCents,-2000);
});
test('Firebase recusa registros conflitantes, status desconhecido, valor inválido e devolução impossível',async()=>{
  for(const rows of [[doc('a',50,'pago'),doc('a',70,'pago')],[doc('x',100,'erro')],[doc('x',-100,'pago')],[doc('x',100,'parcial',101)],[doc('x',100,'pago',0,null)]]){
    await assert.rejects(getSales(mockFirebase(rows)));
  }
});
test('Firebase exige campos configurados para somar dinheiro',async()=>{
  await assert.rejects(getSales(mockFirebase([],{...firebase,FIREBASE_ORDER_FIELDS:''})),/Configure os campos/);
});

test('Fotos sociais da Shopify vêm de produtos públicos, sem duplicar, misturar arquivos privados ou expor tokens',async()=>{
  const url='https://cdn.shopify.com/s/files/1/23/linho.jpg';
  const media=(address,fields={})=>({status:'READY',mimeType:'image/jpeg',image:{url:address,width:1080,height:1350},...fields});
  const product=(list,extra={})=>({title:'Camisa',status:'ACTIVE',onlineStoreUrl:'https://example.com/loja',media:{nodes:list},...extra});
  const used=[];
  const store=mockShop((query,{after})=>{
    assert.match(query,/SocialPhotos/);assert.doesNotMatch(query,/originalSource/);
    used.push(after);
    const nodes=after?[product([media(url+'?v=2'),media(url.replace('linho','outra'))])]:[
      product([media(url.replace('linho','rascunho'))],{status:'DRAFT'}),
      product([media(url.replace('linho','privado'))],{onlineStoreUrl:null}),
      product([media(url),media(url.replace('linho','errada'),{status:'PROCESSING'}),media(url.replace('.jpg','.webp')),media(url.replace('cdn.shopify.com','outro.example.com'))]),
      product([media(url.replace('linho','larga'),{image:{url:url.replace('linho','larga'),width:3000,height:100}})])
    ];
    return {products:{nodes,pageInfo:{hasNextPage:!after,endCursor:'2'}}};
  });
  assert.deepEqual(await store.socialPhotos(),[{title:'Camisa',url},{title:'Camisa',url:url.replace('linho','outra')}]);
  assert.deepEqual(used,[null,'2']);
  await assert.rejects(createStore({env:{}}).socialPhotos(),/Shopify/);
});

test('Firebase · preserva o instante da primeira leitura nos filtros de pagamento e estorno',async()=>{
  const readTime='2026-12-13T19:59:59.123456Z';
  const calls=[];
  const store=createStore({env:firebase,now,read:async()=>JSON.stringify(mockAccount),fetch:async(url,o)=>{
    if(url.includes('oauth2'))return json({access_token:'mock'});
    const req=JSON.parse(o.body);
    calls.push([req.structuredQuery.where.compositeFilter.filters[0].fieldFilter.field.fieldPath,req.readTime]);
    return json(calls.length===2?[{...doc('a',1400,'pago'),readTime}]:[{readTime}]);
  }});
  assert.equal((await getSales(store)).sales.netCents,1400);
  assert.deepEqual(calls,[['createdAt',undefined],['paidAt',readTime],['refundedAt',readTime]]);
});

test('Firebase · uma resposta incompleta não vira zero no faturamento ou nos clientes',async()=>{
  for(const row of [{},{readTime:'invalido'},{readTime:'2026-02-31T00:00:00Z'},{readTime:'2026-12-13T00:00:00Z',error:'erro'}]){
    await assert.rejects(getSales(mockFirebase([row])),e=>e.code==='ORBITA_STORE');
  }
  assert.equal((await getSales(mockFirebase([{readTime:date}]))).sales.ordersCreated,0);
  const count=integerValue=>({result:{aggregateFields:{total:{integerValue}}}});
  for(const rows of [[count('')],[count(null)],[count('2'),count('3')],[count('  ')],[count('3.0')]]){
    const store=createStore({env:firebase,now,read:async()=>JSON.stringify(mockAccount),
      fetch:async url=>json(url.includes('oauth2')?{access_token:'mock'}:rows)});
    await assert.rejects(store.consult({message:'Quantos clientes?'}),/contagem de clientes/);
  }
});

test('Firebase · exige estados válidos e datas do tipo Timestamp para evitar pagamentos invisíveis',async()=>{
  for(const statuses of [['paid'],{'':'paid'},{'  ':'paid'}]){
    const env={...firebase,FIREBASE_CUSTOMERS_COLLECTION:'',FIREBASE_ORDER_FIELDS:JSON.stringify({...mapping,statuses})};
    assert.equal(createStore({env}).status().firebase,false);
  }
  for(const patch of [{paidAt:{stringValue:date}},{createdAt:{stringValue:date}},{refundedAt:{timestampValue:date}},
    {paidAt:{timestampValue:'2026-02-31T01:00:00Z'}},{number:{stringValue:'  '}}]){
    const bad=doc('x',4900,'pago');
    Object.assign(bad.document.fields,patch);
    await assert.rejects(getSales(mockFirebase([bad])),e=>e.code==='ORBITA_STORE');
  }
});

test('Loja · pedidos fictícios e quizzes sem catálogo não consultam os dados reais',async()=>{
  let calls=0;
  const store=mockShop(()=>{
    calls++;
    return {shop:{currencyCode:'BRL'},productVariants:{nodes:[],pageInfo:{hasNextPage:false}}};
  });
  for(const message of ['Uma loja fictícia tem 3 pedidos pagos. Qual é a receita?', 'Estime o faturamento com pedidos simulados.',
      'Não use a Shopify. Quanto entrou hoje?', 'Faça um quiz sem precisar de catálogo.',
      'Faça um quiz para meus produtos da loja, mas não consulte a loja.']){
    assert.equal(await store.consult({message,agent:'Desempenho'}),null);
  }
  assert.equal(calls,0);
  for(const message of ['Crie um quiz com os produtos da minha loja.', 'Use meu catálogo sem usar a web.']){
    assert.equal((await store.consult({message,agent:'Quiz'})).source,'Shopify');
  }
  assert.equal(calls,2);
});

test('Loja · intervalos relativos em Recife e datas ambíguas não são confundidos com hoje',async()=>{
  const store=mockShop(()=>page([]));
  for(const [message,first,last] of [
    ['Vendas de anteontem','2026-12-11','2026-12-11'],
    ['Vendas de ontem até hoje','2026-12-12','2026-12-13'],
    ['Vendas de anteontem a ontem','2026-12-11','2026-12-12'],
    ['Vendas do dia 11/12/2026','2026-12-11','2026-12-11'],
    ['Quanto a loja vendeu nos últimos quinze dias?','2026-11-29','2026-12-13'],
    ['Quanto vendemos ontem?','2026-12-12','2026-12-12'],
    ['Pedidos pagos nas últimas duas semanas','2026-11-30','2026-12-13'],
    ['Receita dos últimos vinte e três dias','2026-11-21','2026-12-13'],
    ['Pagamentos dos últimos  10 dias','2026-12-04','2026-12-13'],
    ['Vendas dos últimos 7 dias até hoje','2026-12-07','2026-12-13']
  ]){
    const {period}=await store.consult({message});
    assert.equal(period.first,first);assert.equal(period.last,last);
  }
  for(const message of ['Vendas em novembro','Vendas do dia 3','Compare vendas de hoje e ontem','Vendas em 11/12/2026 e hoje',
    'Compare as vendas de hoje e da semana passada','Vendas de 7 e 30 dias','Vendas de 7 dias e 30 dias',
    'Vendas dos últimos dias','Faturamento dos últimos três meses','Vendas nos próximos 5 dias',
    'Vendas dos últimos cento e vinte e dois dias']){
    await assert.rejects(store.consult({message}),e=>e.code==='ORBITA_STORE');
  }
});
