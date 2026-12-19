'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {plan}=require('./mestre.cjs');
const quiz=require('./quiz.cjs');
const vsl=require('./vsl.cjs');
const funil=require('./funil.cjs');
const tasks=(message,extra={})=>plan({agent:'Automático',message,...extra}).tasks;
const original={mode:'perfil',profiles:[{name:'A'},{name:'B'},{name:'C'}],questions:Array(5).fill({})};

test('Mestre · VSL com um roteiro por resultado reaproveita o quiz salvo e atualiza o mapa',()=>{
  for(const message of [
    'Agora testa o de relacionamento com uma VSL personalizada pra cada resultado do quiz, tudo com um pedido só no Automático. Quero ver o funil completo funcionando lá no painel.',
    'Crie uma VSL personalizada para esse quiz e monte o funil de vendas completo.',
    'Crie um funil de quiz com uma VSL usando meu quiz anterior.',
    'Crie um novo funil de vendas com o quiz anterior e uma VSL por resultado.',
    'Crie uma VSL personalizada para esse quiz de relacionamento e monte o funil de vendas completo com a VSL entre o quiz e a oferta. Preserve os três perfis do quiz anterior. Para cada perfil, crie três cenas inéditas. O mapa precisa de cinco etapas em sequência, chamadas Descoberta, Quiz, VSL por perfil, Oferta e Confirmação simulada. Na confirmação simulada, entregue um exemplo de uso concreto. É um teste sem checkout, link, publicação, cobrança ou coleta de respostas.'
  ]){
    const result=tasks(message,{lastAgent:'Funil'});
    assert.deepEqual(result.map(t=>t.agent),['VSL','Funil'],message);
    const request=vsl.spec(result[0].segment,original);
    assert.equal(request.keep,original);
    assert.equal(request.profileCount,3);
    assert.equal(request.count,5);
    assert.ok(funil.spec(result[1].segment));
    assert.match(result[1].focus,/VSL.*Oferta/);
    assert.ok(result.every(t=>t.command===message&&!t.generateImage&&!t.search));
  }
});

test('Mestre · uma VSL solicitada dentro de um funil de quiz novo entra antes da oferta',()=>{
  for(const message of [
    'Crie um funil de quiz de relacionamento com uma VSL personalizada para cada resultado',
    'Monte um funil de quiz e uma VSL para cada perfil.',
    'Crie um funil de quiz e uma VSL para esse quiz.',
    'Crie um quiz com VSL para cada resultado e monte o funil.',
    'Crie um funil de quiz com um vídeo de vendas personalizado por resultado.'
  ]){
    const result=tasks(message);
    assert.deepEqual(result.map(t=>t.agent),['Quiz','VSL','Funil'],message);
    assert.equal(quiz.spec(result[0].segment).mode,'perfil');
    assert.equal(vsl.spec(result[1].segment,original).keep,original);
    assert.ok(funil.spec(result[2].segment));
  }
  const message='Crie um funil de quiz de relacionamento com 5 perguntas, 3 perfis e uma VSL personalizada para cada resultado e escreva uma legenda para divulgá-lo.';
  const result=tasks(message);
  assert.deepEqual(result.map(t=>t.agent),['Quiz','VSL','Funil','Copy']);
  assert.deepEqual(quiz.spec(result[0].segment),{mode:'perfil',count:5,profileCount:3});
  assert.equal(result[3].segment,'escreva uma legenda para divulgá-lo.');
});

test('Mestre · referência ao mapa, etapas ou recusa não cria trabalhos indevidos',()=>{
  for(const [message,agents] of [
    ['Crie um funil de quiz. Use as etapas Quiz, VSL por perfil, Oferta e Confirmação.',['Quiz','Funil']],
    ['Crie o mapa do funil em 5 etapas. Descoberta, Quiz, VSL por perfil, Oferta e Confirmação.',['Funil']],
    ['Crie um funil de quiz, sem VSL.',['Quiz','Funil']],
    ['Crie uma VSL para esse quiz do funil de vendas.',['VSL']],
    ['Crie uma legenda para o funil de quiz com uma VSL por perfil.',['Copy']],
    ['Crie um funil de quiz para o livro “Com uma VSL para cada perfil”.',['Quiz','Funil']],
    ['Como criar um funil de quiz com VSL para cada resultado?',['Funil']]
  ])assert.deepEqual(tasks(message,{lastAgent:'Funil'}).map(t=>t.agent),agents,message);
  for(const agent of ['VSL','Quiz','Funil']){
    assert.deepEqual(tasks('Crie um funil de quiz com VSL personalizada.',{agent}).map(t=>t.agent),[agent]);
  }
});

test('Mestre · uma abertura nova na VSL com as fotos salvas não pede outra imagem',()=>{
  for(const message of [
    'Crie uma VSL personalizada para cada resultado desse quiz. Crie aberturas novas. Mantenha as 38 etapas, as fotos e o botão.',
    'Crie uma VSL para esse quiz. Preserve as falas, as imagens e o título.',
  ])assert.deepEqual(tasks(message).map(t=>t.agent),['VSL']);
  assert.deepEqual(tasks('Crie uma VSL para esse quiz. Crie aberturas novas. E crie um banner para a loja.').map(t=>t.agent),['VSL','Design']);
});
