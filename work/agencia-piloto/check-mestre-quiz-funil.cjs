'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {plan}=require('./mestre.cjs');
const quiz=require('./quiz.cjs');
const funil=require('./funil.cjs');
const tasks=(message,options)=>plan({message,agent:'Automático',...options}).tasks;

test('Mestre · funil de quiz começa pelo questionário e ativa os dois formatos interativos',()=>{
  for(const message of [
    'Crie um funil de quiz agressivo de relacionamento',
    'Quero um funil de quiz para diabetes',
    'quiz com funil de vendas',
    'Mestre, faça um quiz de relacionamento com um funil de vendas',
    'Por favor, monte um funil de vendas baseado em um questionário interativo',
    'Quero um funil com quiz interativo para o diário de rotina',
    'Teste também a criação de funil de quiz agressivo de relacionamento',
    'Crie um funil de quiz. Em cada perfil, desenvolva uma sugestão prática com uma chamada curta.',
    'Crie um funil de quiz. Em cada resultado, escreva uma chamada curta para o produto.',
    'Crie um funil de quiz para casais. Use uma oferta de teste. Monte uma proposta que explique o valor.',
    'Crie um funil de quiz completo. Entregue o quiz interativo e o funil conectado.',
    'Uma pergunta: crie um funil de quiz completo para Semana no Prato.',
    'Mestre, crie um funil de quiz com 3 perfis. Em cada resultado, dê um exemplo e faça uma ponte para o produto com uma chamada curta.',
  ]){
    const result=tasks(message);
    assert.deepEqual(result.map(t=>t.agent),['Quiz','Funil'],message);
    assert.ok(quiz.spec(result[0].segment),message);
    assert.ok(funil.spec(result[1].segment),message);
    assert.match(result[1].focus,/Oferta/);
    assert.ok(result.every(t=>t.command===message&&!t.search&&!t.generateImage));
  }
});

test('Mestre · mantém quantidades, preço, nomes e entregas solicitadas à parte',()=>{
  const message='Crie um funil de quiz com 5 perguntas, 3 perfis e a oferta “A primeira frase” por R$ 37,00 e escreva uma legenda para divulgar.';
  const result=tasks(message);
  assert.deepEqual(result.map(t=>t.agent),['Quiz','Funil','Copy']);
  assert.deepEqual(quiz.spec(result[0].segment),{mode:'perfil',count:5,profileCount:3});
  assert.ok(result.every(t=>t.command===message));
  assert.equal(result[2].segment,'escreva uma legenda para divulgar.');
});

test('Mestre · roteiros inclusos no guia ficam no Quiz e no Funil',()=>{
  const contents='O guia digital inclui exercícios de escuta, roteiros para conversar sobre conflitos e um plano de acordos de convivência.';
  const message='Crie um funil de quiz completo de relacionamento para a oferta fictícia Conversas que Aproximam, voltada a adultos que querem conversar melhor no casal. Use 5 perguntas e 3 perfis. '+contents+' A pessoa deve receber um resultado personalizado, com um passo prático que possa aplicar, antes de abrir a oferta. Mostre o que o guia entrega na oferta final. Entregue o quiz interativo e o mapa do funil no painel como prévia privada, sem publicar, sem checkout, sem VSL, sem captar contato e sem inventar preço.';
  const result=tasks(message);
  assert.deepEqual(result.map(t=>t.agent),['Quiz','Funil']);
  assert.ok(result.every(t=>t.segment.includes(contents)));
  assert.deepEqual(quiz.spec(result[0].segment),{mode:'perfil',count:5,profileCount:3});

  const separate='Crie um funil de quiz de relacionamento. '+contents+' Depois crie um roteiro UGC para divulgar o guia.';
  const separateResult=tasks(separate);
  assert.deepEqual(separateResult.map(t=>t.agent),['Quiz','Funil','Vídeo UGC']);
  assert.equal(separateResult.at(-1).segment,'crie um roteiro UGC para divulgar o guia.');
});

test('Mestre · uma dúvida, revisão ou referência a quiz existente não gera as duas entregas',()=>{
  for(const message of [
    'Como criar um funil de quiz de relacionamento?',
    'Quero saber quanto custa um funil de quiz.',
    'Me explique o que é um funil de quiz.',
    'Revise o funil de quiz.',
    'Ajuste o preço no funil de quiz.',
    'Crie um funil para esse quiz.',
    'Crie um funil de quiz usando meu quiz anterior.',
    'Crie um funil de quiz sem gerar um novo questionário.',
    'Faça só um funil de quiz.',
    'Crie um funil de quiz usando um quiz já criado.',
    'Quero um funil de quiz. Só o mapa, por favor.',
    'Quiz com funil de vendas. O que é?',
    'Faça apenas o mapa do funil de quiz.',
    'Monte um funil com quiz e página de vendas e checkout',
    'Crie uma legenda com o título “Crie um funil de quiz”.',
    'Funil, crie um funil de quiz agressivo.',
  ])assert.equal(tasks(message).length,1,message);
  for(const agent of ['Quiz','Funil'])assert.deepEqual(tasks('Crie um funil de quiz',{agent}).map(t=>t.agent),[agent]);
});
