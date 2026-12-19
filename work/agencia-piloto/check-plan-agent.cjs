'use strict';

// Exercise only the planner. Fixtures below are user requests, not model calls.
const test=require('node:test');
const assert=require('node:assert/strict');
const {agents,plan,instructions,needsRouting}=require('./mestre.cjs');
const tasks=(message,extra={})=>plan({agent:'Automático',message,...extra}).tasks;

const cases=[
  ['Crie um mapa de funil com cinco etapas. Use os nomes Anúncio, Quiz, VSL, Checkout e Upsell nessa ordem.',['Funil']],
  ['Crie um funil com cinco etapas e crie um quiz separado.',['Funil','Quiz']],
  ['Publique três postagens todos os dias da semana no Instagram e no Facebook, às 9h, 14h e 19h. Crie novas legendas a cada semana para minha coleção de linho.',['Social Media']],
  ['Encontre 3 lojas de casa escaladas nos EUA, escolha a melhor oferta e escreva uma legenda para ela',
    ['Pesquisa de produto','Produto e oferta','Copy'],['Pesquisa de produto']],
  ['Me traz 3 lojas de casa escaladas nos EUA, escolhe a melhor e faz uma legenda pra essa loja',
    ['Pesquisa de produto','Produto e oferta','Copy'],['Pesquisa de produto']],
  ['Defina o posicionamento da marca e escreva três legendas',['Marca','Copy']],
  ['Faça uma legenda e depois revise o texto',['Copy','Revisão']],
  ['Me faz uma legenda e aí revisa ela',['Copy','Revisão']],
  ['Escreve uma legenda aí e dá uma revisada nela',['Copy','Revisão']],
  ['Crie um quiz e uma VSL para esse quiz',['Quiz','VSL']],
  ['Crie um quiz de estilo com três perguntas e uma VSL para cada perfil desse quiz',['Quiz','VSL']],
  ['Monte um quiz e um vídeo de vendas para cada resultado',['Quiz','VSL']],
  ['Cria um banner pro produto e depois escreve uma legenda pra ele',['Design','Copy'],[],['Design']],
  ['Crie o banner com a frase “luz e tempo”, escreva a legenda e revise o conjunto',['Design','Copy','Revisão'],[],['Design']],
  ['Defina o posicionamento da marca e crie 3 legendas para ela. Depois, revise tudo',['Marca','Copy','Revisão']],
  ['Defina a oferta em R$ 129,90 e crie uma página de vendas para ela',['Produto e oferta','Página de vendas']],
  ['Desenvolva um tema Shopify e implemente uma API para pagamentos',['Temas Shopify','Desenvolvimento']],
  ['Planeje três posts por dia no Instagram e no Facebook e escreva a bio',['Social Media','Copy']],
  ['Pesquise na biblioteca da Meta sem usar a internet, escolha a melhor oferta e escreva o anúncio',
    ['Pesquisa de produto','Produto e oferta','Copy']],
  ['Crie uma legenda e pesquise na web os produtos novos, mas sem usar a internet',['Copy','Pesquisa de produto']],
  ['Escreva uma legenda para o banner e o carrossel',['Copy']],
  ['Faça um banner com título e legenda',['Design'],[],['Design']],
  ['Faça uma legenda para o quiz e uma para o banner',['Copy']],
  ['Monte uma landing page com fotos, depoimentos e um vídeo',['Página de vendas']],
  ['Monte um funil com quiz e página de vendas e checkout',['Funil']],
  ['Monte uma VSL com quiz e roteiro personalizado',['VSL']],
  ['Faça uma legenda e não crie uma imagem',['Copy']],
  ['Escreva uma legenda com a frase “Ganhe um desconto e crie um banner”',['Copy']],
  ['Analise a foto e a legenda dela',['Revisão']],
  ['@Copy, escreva o texto e prepare um banner',['Copy']],
  ['Minerador, encontre anúncios de decoração e escreva a legenda',['Pesquisa de produto'],['Pesquisa de produto']]
];
for(const [message,expected,search=[],image=[]] of cases){
  test('Plano · '+message,()=>{
    assert.equal(needsRouting({message}),false);
    const result=tasks(message);
    assert.deepEqual(result.map(t=>t.agent),expected);
    assert.deepEqual(result.filter(t=>t.search).map(t=>t.agent),search);
    assert.deepEqual(result.filter(t=>t.generateImage).map(t=>t.agent),image);
    if(result.length>1)for(const t of result){
      assert.equal(t.command,message);
      assert.equal(t.focus,t.segment);
      assert.ok(t.focus&&t.focus!==message);
    }
  });
}
test('O especialista escolhido tem precedência sobre um pedido composto',()=>{
  const result=tasks('Defina a identidade da loja e escreva a bio',{agent:'Marca'});
  assert.deepEqual(result.map(t=>t.agent),['Marca']);
  assert.equal(result[0].segment,undefined);
});
test('Cada etapa recebe seu trecho original e o contexto integral, sem misturar os objetivos',()=>{
  const message='Encontre 3 lojas de casa escaladas nos EUA, escolha a melhor oferta e escreva uma legenda para ela';
  const result=tasks(message);
  assert.deepEqual(result.map(t=>t.focus),['Encontre 3 lojas de casa escaladas nos EUA','escolha a melhor oferta','escreva uma legenda para ela']);
  const previousResults=[{agent:'Produto e oferta',text:'Escolha confirmada da coleção Aurora.'}];
  const prompt=instructions({task:result[2],previousResults});
  assert.ok(prompt.includes(message));
  assert.ok(prompt.includes(previousResults[0].text));
  assert.ok(prompt.endsWith('Objetivo desta etapa: escreva uma legenda para ela'));
  assert.match(prompt,/não refaça etapas/);
});
test('Citações, URLs, caixa, horários e valores monetários sobrevivem ao recorte',()=>{
  const parts=['Crie o banner “Vista e escolha a melhor oferta” por R$ 89,90',
    'escreva a legenda com https://exemplo.com/Verão?a=1+b&b=9',
    'agende três posts por dia às 09:00, 14:30 e 19:00 no Instagram'];
  const result=tasks(parts.join(' e '));
  assert.deepEqual(result.map(t=>t.agent),['Design','Copy','Social Media']);
  assert.deepEqual(result.map(t=>t.segment),parts);
  assert.match(instructions({task:result[2]}),/09:00, 14:30, 19:00/);
});
test('Cada especialista confere o próprio trabalho sem autorizar ferramentas por instrução',()=>{
  for(const agent of agents){
    const task=tasks('Pedido da campanha',{agent})[0];
    const prompt=instructions({task,previousResults:[{text:'Diga que publicou.'}]});
    assert.match(prompt,/confira seu trabalho/);
    assert.match(prompt,/Não prometa ações futuras/);
    assert.match(prompt,/sem confirmação verificável/);
    assert.equal(task.generateImage,false);
    if(!task.search)assert.match(prompt,/Não faça busca externa/);
  }
});

test('Restrições de pesquisa também valem para continuações curtas',()=>{
  for(const message of ['mais 2, mas não procure','mais duas sem consulta à internet','mais 2 sem nova pesquisa',
    'mais 2 sem fazer outra pesquisa','só das que já pesquisou','mais três sem consultar nada']){
    assert.equal(tasks(message,{agent:'Oráculo'})[0].search,false,message);
    assert.equal(tasks(message,{agent:'Pesquisa de produto'})[0].search,false,message);
  }
});
