'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spec,prompt,validate,outline}=require('./funil.cjs');

const step=(i,yes,no=null)=>({
  name:'Etapa '+i,objective:'Apresentar a coleção '+i,
  copy:'Conheça os tons da coleção '+i+'.\nVeja as opções.',metric:'view_'+i+' · cliques / visualizações',yes,no
});
const plan=()=>({
  title:'Da descoberta ao pedido',strategy:'Apresente os tecidos para quem procura roupa fresca e leve.',
  steps:[step(1,2),step(2,3),step(3,null)],
  economics:{price:99.9,cost:40,extras:[{name:'Embalagem',price:12,cost:5.4,rate:15.5}]}
});
const invalid=e=>e.code==='QUIZ_INVALID'&&!!e.message;

test('Funil · distingue pedidos de construção, ajustes e orientação',()=>{
  for(const message of [
    'Crie um funil de vendas para roupas de verão.', 'Pode montar o funil completo?',
    'Quero um funil para divulgar um curso', 'Preciso de um mapa de funil com uma oferta de entrada',
    'Funil de vendas para óculos', 'Monta o funil do meu produto', 'Crie meu funil sem criar uma imagem',
    'Quero que você crie um funil de vendas com um quiz', 'Agora melhore o checkout',
    'Mude o custo para R$ 29,90', 'Inclua um upsell e um downsell', 'Retire o adicional',
    'Pode refazer com quatro etapas?', 'Troque a ordem das etapas', 'Adicione uma oferta opcional',
    'Funil, faça uma versão mais curta', 'Ajuste o preço da segunda oferta e mantenha a primeira'
  ])assert.equal(spec(message),true,message);
  for(const message of [
    '',null,'O que é funil de vendas?', 'Funil, me explique como montar um funil',
    'Quero saber se vale a pena criar um funil', 'Como melhorar o meu funil?', 'Preciso de dicas para criar um funil',
    'Você pode me explicar como criar um funil?', 'Me dê ideias para montar um funil', 'Qual funil devo fazer?',
    'Não faça nada', 'Não monte um funil agora.', 'Quero só o roteiro do funil', 'Só me diga como construir isso',
    'Analise meu funil sem criar outro funil.', 'Quero apenas o texto do checkout', 'Crie um banner para o meu funil',
    'Crie uma página de vendas para meu funil', 'Faça só o anúncio do funil', 'Quanto custa montar uma loja?'
  ])assert.equal(spec(message),false,String(message));
});

test('Funil · instruções pedem dados estruturados, indicadores, cópia final e taxas comparáveis',()=>{
  const text=prompt('Crie um funil de roupas com upsell');
  assert.match(text,/3 a 12/);assert.match(text,/sem Markdown/);assert.match(text,/não invente/i);
  assert.match(text,/TODAS as vendas de entrada/);assert.match(text,/0 a 100/);
  assert.match(text,/indicador/);assert.match(text,/recalcule os destinos/);
  assert.match(text,/preserve a compra inicial/);
  const skeleton=JSON.parse(text.split('\n').find(s=>s.startsWith('{')));
  assert.equal(validate(skeleton).steps.length,3);
  assert.doesNotMatch(prompt('Crie um funil sem mais detalhes'),/preserve a compra inicial/);
});

test('Funil · conserva textos, ramificações convergentes e etapas fora de ordem sem ciclos',()=>{
  const q=plan();
  q.steps=[step(1,2,3),step(2,4,3),step(3,4,null),step(4,null)];
  const clean=validate({...q,html:'não copiar',script:'não copiar'});
  assert.deepEqual(clean,q);
  assert.notEqual(clean.steps[1],q.steps[1]);
  q.steps=[step(1,3),step(2,null),step(3,2)];
  assert.deepEqual(validate(q),q);
  q.steps=Array.from({length:12},(_,i)=>step(i+1,i<11?i+2:null));
  assert.equal(validate(q).steps.length,12);
});

test('Funil · rejeita ciclos, ramificações isoladas, destinos inválidos e listas incompletas',()=>{
  for(const steps of [
    [step(1,2),step(2,null)],[step(1,2),step(2,null),step(3,null)],
    [step(1,2),step(2,3),step(3,null,1)],
    [step(1,2),step(2,3,4),step(3,null),step(4,2)],
    [step(1,2),step(2,3),step(3,3)],[step(1,2),null,step(3,null)],
    Array.from({length:13},(_,i)=>step(i+1,i<12?i+2:null)),Array(3)
  ])assert.throws(()=>validate({...plan(),steps}),invalid);
  for(const target of [0,'0','3.14',4,-1,true,{},['2'],1.5,NaN,Infinity,'fim']){
    const q=plan();q.steps[0].no=target;
    assert.throws(()=>validate(q),invalid,String(target));
  }
});

test('Funil · não estima custos ausentes, distingue custo zero e entende moeda brasileira',()=>{
  for(const economics of [undefined,null,{}])assert.deepEqual(validate({...plan(),economics}).economics,{price:null,cost:null,extras:[]});
  const q=plan();
  q.steps[0].yes='2';delete q.steps[0].no;
  q.economics={price:'R$ 1.249,90',cost:0,extras:[{name:'Embalagem',price:'R$ 10',rate:'5,5%'},{name:'Ajuste',rate:0},{name:'Entrega',rate:100}]};
  const clean=validate(q);
  assert.equal(clean.steps[0].yes,2);assert.equal(clean.steps[0].no,null);
  assert.deepEqual(clean.economics,{price:1249.9,cost:0,extras:[
    {name:'Embalagem',price:10,cost:null,rate:5.5},{name:'Ajuste',price:null,cost:null,rate:0},{name:'Entrega',price:null,cost:null,rate:100}
  ]});
});

test('Funil · rejeita dinheiro e taxas inconsistentes sem retornar dados do usuário no erro',()=>{
  for(const v of [-1,Infinity,NaN,'12.345','12,345',true,'R$ falso',[],{},'100%']){
    const q=plan();q.economics.price=v;
    assert.throws(()=>validate(q),invalid,String(v));
  }
  for(const v of [-1,101,'101%',false,'10 por cento',NaN,{},'R$ 50,00']){
    const q=plan();q.economics.extras[0].rate=v;
    assert.throws(()=>validate(q),invalid,String(v));
  }
  for(const economics of [[],{cost:-0.01},{extras:'dados'},{extras:[null]},{extras:[{name:'Frete',cost:-1}]}]){
    assert.throws(()=>validate({...plan(),economics}),invalid);
  }
});

test('Funil · exige texto legível, limita campos e não propaga HTML, links nem instruções extras',()=>{
  for(const value of [undefined,{},null,'mapa',[]])assert.throws(()=>validate(value),invalid);
  for(const change of [
    q=>q.title=' ',q=>q.strategy='x'.repeat(3001),q=>q.steps[0].copy='<script>segredo</script>',
    q=>q.steps[0].name='Teste\u202e',q=>q.steps[0].objective='x'.repeat(501),
    q=>q.steps[0].copy='www.example.org',q=>q.steps[0].copy='x'.repeat(2601),
    q=>q.steps[0].metric=null,q=>q.economics.extras[0].name='javascript:segredo'
  ]){
    const q=plan();change(q);
    assert.throws(()=>validate(q),e=>invalid(e)&&!e.message.includes('segredo'));
  }
});

test('Funil · resumo completo inclui destinos, textos, custos e participação relativa à entrada',()=>{
  const q=plan(),text=outline(validate(q));
  assert.ok(text.includes(q.strategy)&&text.includes(q.title));
  for(const s of q.steps)for(const field of ['name','objective','copy','metric'])assert.ok(text.includes(s[field]));
  assert.match(text,/Avanço → 2\. Etapa 2/);assert.match(text,/Recusa → Fim/);
  assert.match(text,/R\$\s*99,90/);assert.match(text,/Embalagem/);assert.match(text,/vendas de entrada 15,5%/);
  const unknown=outline(validate({...q,economics:{extras:[{name:'Extra'}]}}));
  assert.match(unknown,/a informar/);assert.doesNotMatch(unknown,/R\$|0%|NaN|null|undefined/);
});
