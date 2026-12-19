'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {createOffers}=require('./ofertas.cjs');
const {parse}=require('./mining-query.js');
const {research,continueSearch,finalize}=require('./mining-run.cjs');

test('Minerador · nichos do painel e refinamento na língua do país consultado',()=>{
  const initial='Minerador, pesquise na Biblioteca de Anúncios da Meta. Limite a pesquisa ao nicho de Nutracêuticos. Encontre 3 lojas com pelo menos 100 anúncios nos EUA.';
  const query=parse(initial);
  assert.deepEqual(query,{country:'US',keyword:'supplements',limit:3,minAds:100});
  assert.equal(parse('3 lojas de roupa de cama nos EUA').keyword,'home decor');
  assert.equal(parse('3 lojas de roupas fitness nos EUA').keyword,'activewear');
  const next=continueSearch('agora no Brasil',{message:initial,query});
  assert.deepEqual(parse(next.message),{...query,country:'BR',keyword:'suplementos'});
  const switchBack=continueSearch('agora de nutracêuticos',{message:initial,query:{...query,keyword:'fashion'}});
  assert.deepEqual(parse(switchBack.message),query);
});

test('Minerador · mercado explícito e idioma da resposta são separados',()=>{
  assert.equal(parse('lojas no mercado português').country,'PT');
  assert.equal(parse('lojas para o público espanhol').country,'ES');
  assert.equal(parse('3 lojas no Canadá, responda em pt-BR').country,'CA');
  assert.equal(parse('3 lojas na Itália, responda em português').country,'IT');
  assert.equal(parse('anúncios em espanhol no México').country,'MX');
});

test('Minerador · mínimo de anúncios em milhares preserva valores e não confunde orçamento',()=>{
  for(const amount of ['1,5 mil','1.5k','mil e quinhentos','1.500','1,500','1500']){
    assert.equal(parse('3 lojas com pelo menos '+amount+' anúncios').minAds,1500,amount);
  }
  assert.equal(parse('3 lojas com mais de 2,25 mil anúncios no Brasil').minAds,2251);
  assert.equal(parse('3 lojas com 1,5 mil reais em anúncios').minAds,null);
  assert.equal(parse('3 lojas com US$ 1,5 mil em anúncios').minAds,null);
  assert.equal(parse('3 lojas com 1,5 mil anúncios por dia').minAds,null);
});

test('Minerador · mesmo anúncio ou página em domínios diferentes não duplica a contagem final',async()=>{
  const message='Encontre três lojas de casa nos EUA com pelo menos cem anúncios.';
  const ad=(id,pageId,domain,extra={})=>({id,pageId,domain,page:'Marca '+pageId,country:'US',snapshot:'2026-12-10',storeAds:100,
    sourceUrl:'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=US&view_all_page_id='+pageId,...extra});
  const run=await research(message,{log:()=>{},signal:new AbortController().signal,
    searchStores:async()=>assert.fail('Consulta externa desnecessária'),
    library:{search:async()=>({opened:true,rows:[
      ad('1','100','a.example.com'),ad('1','200','b.example.com'),ad('2','100','c.example.com'),
      ad('3','300','a.example.com'),ad('4','400','d.example.com',{country:'BR'}),
      ad('5','500','e.example.com',{storeAds:99}),ad('6','600','f.example.com')
    ]})}});
  const task={command:message};
  const result=finalize(run,{text:'',completed:true,evidence:[],openedPages:new Set(),task});
  assert.deepEqual(task.offerIds,['1','6']);
  assert.equal(task.searchStatus,'partial');
  assert.equal(result.stores,result.rows.length);
  assert.match(task.text,/2 lojas/);
});

const owner=randomUUID();
function setup(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const offers=createOffers(db);
  const ad={id:'1',page:'Casa Azul',active:true,days:7,variants:3};
  offers.add(owner,{rows:[ad,{...ad,id:'2',page:'Ateliê',domain:'casa.example.com'}]},{source:'web'});
  return offers;
}
function asset(i){
  const url='https://casa.example.com/products/'+i;
  return {id:'1',format:'IMAGE',imageUrl:'https://img.xx.fbcdn.net/casa-'+i+'.jpg',creativeVerified:true,storePage:url,productUrl:url};
}
test('Minerador · quando a atualização obtém o primeiro domínio, a lista de lojas é reagrupada',t=>{
  const offers=setup(t);
  assert.equal(offers.list(owner,{filter:'lojas'}).total,2);
  const original=offers.creative(owner,'1');
  offers.save(owner,{id:'1',saved:true});
  offers.updateCreative(owner,original,asset(1));
  const result=offers.list(owner,{filter:'lojas'});
  assert.equal(result.total,1);
  assert.equal(result.rows[0].storeCount,2);
  const row=offers.list(owner,{filter:'salvos'}).rows[0];
  assert.equal(row.downloadable,true);
  assert.equal(row.productUrl,asset(1).productUrl);
  assert.equal(row.imageUrl,asset(1).imageUrl);
});
test('Minerador · atualização atrasada não substitui o criativo mais recente',t=>{
  const offers=setup(t);
  offers.updateCreative(owner,offers.creative(owner,'1'),asset(1));
  const old=offers.creative(owner,'1');
  offers.updateCreative(owner,offers.creative(owner,'1'),asset(2));
  assert.throws(()=>offers.updateCreative(owner,old,asset(3)),{status:409});
  assert.equal(offers.creative(owner,'1').imageUrl,asset(2).imageUrl);
  assert.equal(offers.creative(owner,'1').productUrl,asset(2).productUrl);
});
