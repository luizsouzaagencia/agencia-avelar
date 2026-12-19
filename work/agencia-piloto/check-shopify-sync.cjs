'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {syncShopify,shopifyLink}=require('./shopify-sync.cjs');

const domain='loja-teste.myshopify.com';
const page=(nodes,endCursor=null)=>({nodes,pageInfo:{hasNextPage:endCursor!==null,endCursor}});
const variant=(id,fields={},product={})=>({
  id:'gid://shopify/ProductVariant/'+id, title:'Verde', sku:'VER', price:'149.90',
  availableForSale:true, media:{nodes:[{image:{url:'https://cdn.shopify.com/s/files/1/verde.webp?v=42'}}]},
  ...fields, product:{
    id:'gid://shopify/Product/123',title:'Calça',status:'ACTIVE',requiresSellingPlan:false,
    onlineStoreUrl:'https://loja.example/products/calca',
    featuredMedia:{image:{url:'https://cdn.shopify.com/s/files/1/calca.jpg?private=123'}},
    ...product
  }
});
const catalog=(nodes=[],cursor=null,currencyCode='BRL')=>({
  shop:{currencyCode}, productVariants:page(nodes,cursor)
});
const discount=(id,code,status='ACTIVE',type='DiscountCodeBasic',cursor=null)=>({
  id:'gid://shopify/DiscountCodeNode/'+id,
  discount:{__typename:type,title:'Desconto '+id,status,codes:page([{code}],cursor)}
});

test('Sincroniza variantes e códigos em todas as páginas, sem mutações nem dados pessoais',async()=>{
  const {signal}=new AbortController();
  const id='9007199254740999';
  const calls=[];
  const query=async (document,variables,passedSignal)=>{
    assert.equal(passedSignal,signal);
    assert.doesNotMatch(document,/mutation|email|customer|phone|token/i);
    const operation=/^query (\w+)/.exec(document)?.[1];
    calls.push([operation,variables]);
    switch(operation) {
      case 'SyncProducts':
        assert.match(document,/product_status:active/);
        return variables.after?catalog([variant(id),variant(2,{title:'Default Title',sku:null,media:null})]):
          catalog([variant(id)],'product2');
      case 'SyncCoupons':
        assert.match(document,/method:code/);
        return variables.after?{discountNodes:page([
          discount(2,'FRETE','EXPIRED','DiscountCodeFreeShipping'),
          discount(3,'DOIS','SCHEDULED','DiscountCodeBxgy'),
          discount(4,'APP','ACTIVE','DiscountCodeApp'),
          discount(5,'app','ACTIVE','DiscountCodeApp'),
          discount(6,'A,B'),discount(7,'AUTO','ACTIVE','DiscountAutomaticBasic')
        ])}:{discountNodes:page([discount(1,'PRIMEIRO','ACTIVE','DiscountCodeBasic','code2')],'discount2')};
      case 'SyncCodes':
        return {discountNode:discount(1,'VERÃO & CIA')};
      default:assert.fail('Consulta inesperada');
    }
  };
  const data=await syncShopify({domain,query,signal,syncCoupons:true});
  assert.deepEqual(calls,[
    ['SyncProducts',{after:null}],['SyncProducts',{after:'product2'}],
    ['SyncCoupons',{after:null}],['SyncCodes',{id:'gid://shopify/DiscountCodeNode/1',after:'code2'}],
    ['SyncCoupons',{after:'discount2'}]
  ]);
  assert.equal(data.products.length,2);
  assert.deepEqual(data.products[0],{
    id:'123',variantId:id,sku:'VER',title:'Calça · Verde',price:149.9,currency:'BRL',available:true,
    url:`https://${domain}/cart/${id}:1?storefront=true`,image:'https://cdn.shopify.com/s/files/1/verde.webp?v=42'
  });
  assert.equal(data.products[1].title,'Calça');
  assert.equal(data.products[1].sku,'');
  assert.equal(data.products[1].image,'https://cdn.shopify.com/s/files/1/calca.jpg');
  assert.deepEqual(data.coupons.map(c=>[c.code,c.status,c.active]),[
    ['PRIMEIRO','ACTIVE',true],['VERÃO & CIA','ACTIVE',true],['FRETE','EXPIRED',false],
    ['DOIS','SCHEDULED',false],['app','ACTIVE',true],['A,B','ACTIVE',false]
  ]);
  assert.doesNotMatch(JSON.stringify(data),/private|loja\.example/);
});

test('Sem permissão de descontos solicitada, busca apenas produtos e protege os links indisponíveis',async()=>{
  let calls=0;
  const query=async document=>{
    calls++;
    assert.match(document,/^query SyncProducts/);
    return catalog([
      variant(1,{availableForSale:false}), variant(2,{}, {requiresSellingPlan:true}),
      variant(3,{}, {onlineStoreUrl:null}),variant(4,{}, {status:'DRAFT'}),
      variant(5,{media:{nodes:[{image:{url:'https://cdn.shopify.com.evil.example/s/files/logo.png'}}]}},
        {featuredMedia:{image:{url:'https://user@cdn.shopify.com/s/files/image.png'}}})
    ]);
  };
  const result=await syncShopify({domain,query,skipCart:true});
  assert.equal(calls,1);
  assert.deepEqual(result.coupons,[]);
  assert.deepEqual(result.products.map(p=>[p.variantId,p.available,p.url]),[
    ['1',false,''],['2',false,''],['3',false,''],['5',true,`https://${domain}/cart/5:1`]
  ]);
  assert.equal(result.products.at(-1).image,'');
});

test('Link de carrinho ou checkout inclui somente o cupom ativo escolhido e codifica caracteres especiais',()=>{
  const base={domain,variantId:'42'};
  const coupon={code:'VERÃO & CIA+10',active:true,status:'ACTIVE'};
  const url=new URL(shopifyLink({...base,coupon}));
  assert.deepEqual([...url.searchParams],[['storefront','true'],['discount',coupon.code]]);
  assert.equal(shopifyLink({...base,skipCart:true}),`https://${domain}/cart/42:1`);
  for (const invalid of [{active:false},{status:'EXPIRED'},{code:'A,B'},{code:''},{code:'A\nB'}]) {
    assert.throws(()=>shopifyLink({...base,coupon:{...coupon,...invalid}}),{status:400});
  }
  assert.throws(()=>shopifyLink({...base,variantId:'12?discount=X'}),{status:400});
});

test('Rejeita domínio adulterado e interrompe a paginação quando cancelado',async()=>{
  const controller=new AbortController();
  let calls=0;
  const query=async()=>{calls++;controller.abort();return catalog([],'next');};
  for (const bad of ['x.myshopify.com@evil.com','x.myshopify.com/path','https://'+domain,'x.myshopify.com.evil']) {
    await assert.rejects(syncShopify({domain:bad,query}),{code:'ORBITA_STORE',status:400});
  }
  assert.equal(calls,0);
  await assert.rejects(syncShopify({domain,query,signal:controller.signal}),{name:'AbortError'});
  await assert.rejects(syncShopify({domain,query,signal:controller.signal}),{name:'AbortError'});
  assert.equal(calls,1);
});

test('Não devolve catálogo parcial se houver cursor repetido, moeda alterada ou campos inválidos',async()=>{
  for (const query of [
    async()=>catalog([],'loop'),
    async(_,v)=>v.after?catalog([],null,'USD'):catalog([],'next'),
    async()=>catalog([variant('xxx')]),async()=>catalog([variant(3,{price:'R$ 5'})]),
    async()=>({shop:{currencyCode:'BRL'},productVariants:{nodes:[]}}),
    async doc=>doc.includes('SyncProducts')?catalog([variant(9)]):
      doc.includes('SyncCoupons')?{discountNodes:page([discount(1,'A','ACTIVE','DiscountCodeBasic','c')])}:
      {discountNode:discount(2,'B')}
  ]) {
    await assert.rejects(syncShopify({domain,query,syncCoupons:true}),{code:'ORBITA_STORE',status:502});
  }
});
