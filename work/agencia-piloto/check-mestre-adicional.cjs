'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {plan}=require('./mestre.cjs');

const tasks=message=>plan({message,agent:'Automático',lastAgent:'Design',previousRequest:'Crie um banner para minha loja.'}).tasks;
test('Mestre · pedir orientação sobre o banner anterior não gera outra imagem',()=>{
  for(const message of [
    'Por favor, me diga como criar um banner para loja de roupa.',
    'Design, como faço um banner?',
    'Mestre, quanto custa criar um banner?',
    'Para que serve o banner na loja?',
    'Que tamanho de imagem devo usar?',
    'Agora explique como melhorar o banner.',
    'Pode me explicar o que é um banner?',
    'Dá pra explicar como usar um banner na loja?',
    'Design, descreva este banner sem gerar imagens.',
    'Quero saber como você criaria um banner para minha campanha.',
    'Me diga se o banner ficou profissional.',
    'Como colocar um banner no meu site?',
    'Design, analise esse banner.',
    'Não mude o banner. Essa imagem está no tamanho certo?'
  ]){
    assert.ok(!tasks(message).some(t=>t.generateImage),message);
  }
});

test('Mestre · um pedido educado de criação ou um ajuste continua produzindo imagem',()=>{
  for(const message of [
    'Você consegue criar um banner para a loja de roupas?',
    'Pode fazer esse banner para mim?',
    'Como combinado, faça um banner.',
    'Crie um banner tipográfico sem fotos.',
    'Mestre, por favor, crie a imagme que pedi.',
    'Design, gere uma imagem realista de um sofá.',
    'Agora troque o fundo por azul.',
    'Faça outra versão.',
  ]){
    const result=tasks(message);
    assert.deepEqual(result.map(t=>t.agent),['Design'],message);
    assert.equal(result[0].generateImage,true,message);
  }
});

test('Mestre · um destino próprio distingue o segundo pedido da referência ao primeiro',()=>{
  for(const [first,second,agents] of [
    ['Crie um banner com a frase “Viva a moda”','uma legenda para o Instagram',['Design','Copy']],
    ['Crie um banner com foto realista','uma legenda curta para o Instagram',['Design','Copy']],
    ['Crie uma legenda para o post','um banner para a loja',['Copy','Design']],
    ['Crie uma legenda para esse carrossel','uma imagem para o site',['Copy','Design']],
    ['Crie um banner com o texto “Verão e praia”','duas legendas para acompanhar',['Design','Copy']]
  ]){
    const result=tasks(first+' e '+second);
    assert.deepEqual(result.map(t=>t.agent),agents,first+' e '+second);
    assert.deepEqual(result.map(t=>t.segment),[first,second]);
    assert.deepEqual(result.filter(t=>t.generateImage).map(t=>t.agent),['Design']);
  }
});
test('Mestre · menções ao canal ou à foto do mesmo material não criam tarefas extras',()=>{
  for(const [message,agent] of [
    ['Crie uma legenda para a foto e o banner.','Copy'],
    ['Crie uma legenda para a foto e o banner da loja para o Instagram.','Copy'],
    ['Crie um banner com o título e a legenda do post anterior.','Design'],
    ['Crie uma legenda com a frase “Viva a moda e crie um banner para a loja”.','Copy'],
    ['Crie um banner com a frase “Faça um banner e uma legenda para Instagram”.','Design']
  ])assert.deepEqual(tasks(message).map(t=>t.agent),[agent],message);
});
