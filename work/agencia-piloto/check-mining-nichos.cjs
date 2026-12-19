'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('./mining-query.js');
const {plan}=require('./mestre.cjs');
const original='Minerador, procure no Brasil pelo menos 5 infoprodutos escalados de pedagogia, receitas para emagrecimento e relacionamento com pelo menos 50 anúncios ativos por oferta. Salve no painel com os criativos originais e as páginas de vendas.';
const spoken='Procura para mim anúncios escalados de pedagogia, receitas, nesse nicho sabe? Procura para mim pelo menos cinco escalados, como pelo menos 50 anúncios na Bebiliateca de Anúncios.';

test('Minerador · pedido falado de escalados exige volume pela oferta no Brasil',()=>{
  const expected={country:'BR',keyword:'pedagogia',keywords:['pedagogia','receitas'],minAds:50,limit:5,product:true};
  assert.deepEqual(parse(spoken),expected);
  assert.deepEqual(plan({agent:'Automático',message:spoken}).tasks.map(t=>[t.agent,t.search]),[['Pesquisa de produto',true]]);
  assert.deepEqual(parse('Cinco escalados de pedagogia e receitas com pelo menos 50 anúncios.'),expected);
  assert.deepEqual(parse(spoken+' Em Portugal.'),{...expected,country:'PT'});
  assert.deepEqual(parse(spoken+' Em todos os países.'),{...expected,country:'ALL'});
  assert.equal(parse(original.replace('no Brasil ','')).country,'BR');
});

test('Minerador · pedidos por lojas, outros nichos ou sem piso não viram provas por oferta',()=>{
  const stores={country:'ALL',keyword:'pedagogia',keywords:['pedagogia','receitas'],minAds:50,limit:5};
  for(const noun of ['lojas','marcas','anunciantes']){
    assert.deepEqual(parse('Cinco '+noun+' escaladas de pedagogia e receitas com pelo menos 50 anúncios.'),stores);
  }
  assert.deepEqual(parse('Cinco escalados de pedagogia e receitas com 50 anúncios por loja.'),stores);
  assert.deepEqual(parse('Cinco escalados de pedagogia e receitas.'),{...stores,minAds:null});
  assert.deepEqual(parse('Cinco escalados de roupas com pelo menos 50 anúncios.'),
    {country:'ALL',keyword:'moda',minAds:50,limit:5});
});

test('Minerador · “para emagrecimento” faz parte do nicho e preserva os temas seguintes',()=>{
  for(const phrase of ['receitas para emagrecimento','receitas emagrecimento','receitas para emagrecer','receitas pra emagrecer']){
    assert.deepEqual(parse(original.replace('receitas para emagrecimento',phrase)),{
      country:'BR',keyword:'pedagogia',keywords:['pedagogia','receitas para emagrecer','relacionamento'],
      minAds:50,limit:5,product:true
    },phrase);
  }
});

test('Minerador · plurais e pedido com digitação livre mantêm a quantidade e o mínimo por oferta',()=>{
  const expected=parse(original);
  for(const terms of ['pedagogias, receitas emagrecimento e relacionamentos','pedagogia, receita para emagrecer e relacionamento']){
    assert.deepEqual(parse('Ache pelo menos 5 infoprodutos escalados de '+terms+', com 50 anúncios ou mais cada.'),expected);
    assert.deepEqual(parse('Cinco escalados de '+terms+' com pelo menos 50 anúncios.'),expected);
  }
  for(const [plural,keyword] of [['pedagogias','pedagogia'],['relacionamentos','relacionamento'],['receitas','receitas']])
    assert.deepEqual(parse('5 infoprodutos de '+plural+' com 50 anúncios por oferta.'),{country:'BR',keyword,minAds:50,limit:5,product:true});
});

test('Minerador · mantém o termo específico também sozinho e não restringe receitas comuns',()=>{
  assert.equal(parse('Infoprodutos de receitas para emagrecimento com 50 anúncios no Brasil').keyword,'receitas para emagrecer');
  assert.deepEqual(parse(original.replace(' para emagrecimento','')).keywords,['pedagogia','receitas','relacionamento']);
});
