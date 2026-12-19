'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {parse,discovery}=require('./mining-query.js');
const original='quero que procure anuncios escalados de loja de casa, pelo menos 3 lojas com pelo menos 100 anuncios . nos estados unidos.';
const expected={country:'US',keyword:'home decor',minAds:100,limit:3};

test('Mesma seleção na Mesa e no atalho da Biblioteca do navegador',()=>{
  assert.deepEqual(parse(original),expected);
  const env={window:{}};
  vm.runInNewContext(fs.readFileSync(require.resolve('./mining-query.js'),'utf8'),env);
  assert.deepEqual({...env.window.OrbitaMiningQuery.parse(original)},expected);
});
test('quantidade de resultados simples é independente do volume de anúncios por loja',()=>{
  const fromVoice='Minerador, pesquise na Biblioteca de Anúncios da Meta. Pedido: Manda o minerador procurar um produto apenas um na biblioteca e passar para vocês. Anúncios de oferta.';
  assert.deepEqual(parse(fromVoice),{country:'ALL',keyword:'oferta',minAds:null,limit:null,resultLimit:1});
  assert.equal(parse('Procure um infoproduto de jardinagem no Brasil.').resultLimit,1);
  assert.equal(parse('Traga apenas três anúncios de moda no Brasil.').resultLimit,3);
  assert.equal(parse('Encontre 3 lojas com 100 anúncios no Brasil.').resultLimit,undefined);
  assert.equal(parse('Busque 5 infoprodutos de pedagogia com 50 anúncios cada.').limit,5);
});
test('reconhece descoberta genérica e palavra-chave explícita preservando o termo exato',()=>{
  for(const request of ['Procure um produto para vender.','Manda o Minerador procurar ferramentas na Biblioteca de Anúncios.', 'Busque infoprodutos de pedagogia.']){
    assert.equal(discovery(request),true);
    assert.deepEqual(require('./mestre.cjs').plan({message:request}).tasks.map(t=>[t.agent,t.search]),[['Pesquisa de produto',true]]);
  }
  for(const request of ['Como funciona o Minerador?','Procure meus produtos no catálogo.','Compare as ofertas já mineradas.', 'Veja o mesmo anúncio, ID 827.'])
    assert.equal(discovery(request),false);
  assert.equal(parse('Procure um produto novo. Use a palavra-chave “Nível a laser” na Biblioteca da Meta.').keyword,'Nível a laser');
  assert.equal(parse('Procure um produto novo, palavra-chave: nível a laser.').keyword,'nível a laser');
});

test('País, loja, área e quantidade de anúncios são independentes',()=>{
  for(const place of ['EUA','e.u.a.','US','U.S.A.','USA','estados-unidos','Estados Unidos da América','United States','🇺🇸']){
    assert.deepEqual(parse('Encontre três lojas de decoração com 100+ anúncios nos '+place+'.'),expected,place);
  }
  assert.deepEqual(parse('100 anúncios por loja, no nicho de casa. Top 3 nos EUA.'),expected);
  assert.deepEqual(parse('Campanha de uma loja de casa nos EUA, traga 3 lojas com 100 ou mais anúncios.'),expected);
  assert.deepEqual(parse('No BR, 4 marcas de moda, com cem anúncios.'),{country:'BR',keyword:'moda',minAds:100,limit:4});
  assert.deepEqual(parse('Duas lojas de suplementos, Portugal.'),{country:'PT',keyword:'suplementos',minAds:null,limit:2});
  assert.deepEqual(parse('Casa e decoração nos EUA.'),{country:'US',keyword:'home decor',minAds:null,limit:null});
  assert.equal(parse('Nicho de casa e decoração no Brasil').country,'BR');
  assert.equal(parse('Lojas portuguesas').country,'PT');
  assert.equal(parse('Loja que usa anúncios no Brasil').country,'BR');
  for(const [name,iso] of [['França','FR'],['Alemanha','DE'],['México','MX'],['Reino Unido','GB'],
    ['Austrália','AU'],['Canadá','CA'],['Chile','CL'],['Espanha','ES'],['Itália','IT'],['Japão','JP']]){
    assert.equal(parse('Produtos de casa em '+name).country,iso,name);
  }
});

test('Mínimos inclusivos, desigualdade estrita e separadores',()=>{
  for(const [query,minAds] of [
    ['100+ anúncios',100],['com 100+',100],['com 100 anúncios ativos',100],['com pelo menos 100 anúncios',100],
    ['com mais de 100 anúncios',101],['com no mínimo 100 ads',100],['acima de 100 anúncios',101],
    ['com ≥ 100 ads',100],['com >100 anúncios',101],['com 1.000 anúncios',1000],['com 1,000 ads',1000],
    ['com duzentos anúncios',200],['com três mil anúncios',3000],['com 5k ads',5000],
    ['com cento e vinte e cinco anúncios por loja',125],
    ['com 100 anúncios cada',100],['anúncios por loja, mínimo de 100',100],['com 100 anúncios há 14 dias',100]
  ]){
    const r=parse('Liste 3 lojas '+query);
    assert.equal(r.minAds,minAds,query);
    assert.equal(r.limit,3,query);
  }
});

test('Duração, verba, quantidade de resultados e teto não viram piso por loja',()=>{
  for(const query of [
    'Traga 3 lojas com sinais de escala','Busque lojas com pelo menos 100 dias de anúncios',
    'Lojas com anúncios há 100 dias', '100 lojas de casa nos EUA',
    'Quero 100 anúncios de lojas de moda brasileiras', 'Traga 3 anúncios escalados',
    'Analise anúncios há 30 dias com 100 variações', 'Anúncios por pelo menos 15 dias',
    'Lojas com R$ 10.000 em anúncios', 'Loja com 100 dólares em anúncios',
    'Lojas com 2 mil reais por dia em anúncios', 'Lojas com US$ 100,00 em anúncios',
    'Lojas com até 100 anúncios', 'Lojas com menos de 100 anúncios', 'Lojas com no máximo 100 anúncios',
    'Lojas com 100 anúncios ou menos', 'Lojas com 100+ dias de atividade', 'Lojas com 3 anúncios por dia'
  ])assert.equal(parse(query).minAds,null,query);
  assert.equal(parse('Lojas que gastam US$ 100 em anúncios no Brasil').country,'BR');
  assert.equal(parse('Lojas com 100+ anúncios').limit,null);
  for(const query of ['','Sem filtros',null,42,{}])assert.deepEqual(parse(query),{country:'ALL',keyword:'',minAds:null,limit:null});
});

test('Reunião usa as palavras do usuário, sem o cabeçalho de encaminhamento',()=>{
 const prefix='Minerador, pesquise na Biblioteca de Anúncios da Meta. Pedido: ';
 for(const pedido of ['Minerador, procure anúncios de jardinagem no Brasil.',original,'Procure infoprodutos de pedagogia com 50 anúncios no Brasil','Procure anúncios de móveis em Portugal']){
   assert.deepEqual(parse(prefix+pedido),parse(pedido));
 }
});

test('busca falada por infoprodutos com volume exige mercado consultável e preserva mercados explícitos',()=>{
 const msg='Manda o minerador procurar infoprodutos escalados com pelo -50 anúncios ativos por mais de três dias.';
 const expected={country:'BR',keyword:'curso online',minAds:50,limit:null,minDays:4,product:true};
 assert.deepEqual(parse(msg),expected);
 assert.deepEqual(parse(msg.replace('pelo -50','pelo menos cinquenta')),expected);
 assert.deepEqual(parse(msg+' Em Portugal.'),{...expected,country:'PT'});
 assert.deepEqual(parse(msg+' Em todos os países.'),{...expected,country:'ALL'});
 assert.deepEqual(parse(msg.replace('pelo -50','menos de 50')).minAds,null);
});
