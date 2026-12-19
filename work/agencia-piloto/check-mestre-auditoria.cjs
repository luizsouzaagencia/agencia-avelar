'use strict';
// Planejamento e instruções locais. Não usa a conta, o navegador ou as chaves da agência.
const test=require('node:test');
const assert=require('node:assert/strict');
const {agents,plan,needsRouting,instructions,schedule,improvementTarget}=require('./mestre.cjs');
const cases={
  Mestre:'Monte um plano para nossa marca.',
  Funil:'Monte o funil de vendas de um produto digital.',
  VSL:'Agora coloca uma VSL personalizada pra cada um dos 3 resultados desse quiz de calistenia, antes da oferta.',
  Voz:'Narre o texto aprovado com ElevenLabs.',
  Quiz:'Crie um quiz de calistenia para homens acima de 40 anos com 38 etapas e uma página de vendas no final.',
  Oráculo:'Pesquise na web as últimas tendências do varejo.',
  'Pesquisa de produto':'Ache três infoprodutos escalados do nicho de casa.',
  'Produto e oferta':'Calcule a margem da oferta do kit.',
  'Remodelador de Ofertas':'Remodele a oferta minerada (ID 123456) para a nossa marca.',
  Marca:'Defina o posicionamento para a loja de roupas.',
  Copy:'Escreva uma legenda para o banner de lançamento do Instagram.',
  Design:'Crie um banner para uma loja da Vivara.',
  'Vídeo UGC':'Escreva um roteiro UGC de 15 segundos para o kit.',
  'Social Media':'Faça três postagens todos os dias da semana no Instagram e no Facebook.',
  'Página de vendas':'Crie uma página de vendas para um infoproduto, com mockups, oferta e bônus.',
  'Temas Shopify':'Crie uma seção Liquid para a loja Shopify.',
  Desenvolvimento:'Corrija o bug na integração do checkout.',
  Revisão:'Analise os anúncios minerados e estude os melhores hooks.',
  Desempenho:'O que vendeu hoje na Shopify?',
  Otimizador:'Aprimore todos os agentes, deixe eles inteligentes e independentes.',
  CapCut:'Crie um criativo de Pequenos Semeadores com cenas reais do TikTok sem marca d’água, pronto no CapCut.',
  'UI/UX Pro Max':'Revise a usabilidade do checkout.',
  AIOX:'Defina a arquitetura da integração e os critérios de aceite.',
  'Vórtex':'Edite a gravação e tire as pausas longas.',
  HyperFrames:'Crie uma animação em MP4 para o lançamento.'
};
const auto=message=>plan({agent:'Automático',message}).tasks;
test('Matriz de auditoria acompanha todo o cadastro do Mestre',()=>{
  assert.deepEqual(Object.keys(cases).sort(),[...agents].sort());
});
for(const [agent,message] of Object.entries(cases))test('Automático e seleção direta · '+agent,()=>{
  assert.equal(needsRouting({agent:'Automático',message}),false);
  const tasks=auto(message);
  assert.deepEqual(tasks.map(t=>t.agent),[agent]);
  const task=tasks[0];
  assert.equal(task.generateImage,['Design','Página de vendas'].includes(agent));
  assert.equal(task.search,['Pesquisa de produto','Oráculo'].includes(agent));
  const context=instructions({task,context:{products:[]},history:[],previousResults:[]});
  assert(context.includes(message)&&context.includes(agent));
  if(agent==='Mestre')return;
  for(const prefix of ['@'+agent+', ','@'+agent+' ',agent+': ']){
    assert.deepEqual(auto(prefix+'gere um banner.').map(t=>t.agent),[agent],prefix);
  }
  assert.deepEqual(plan({agent,message:'Escreva uma legenda.'}).tasks.map(t=>t.agent),[agent]);
});
test('Automático · orçamento, referências, restrições e pedidos de orientação',()=>{
  for(const message of [
    'O que significa “minere anúncios de ofertas escaladas”?','Explique a frase “crie um banner”.',
    '@Design, oi!','Design, como você pode me ajudar?', 'Crie uma campanha completa para uma loja de roupas sem banner.',
    'Crie uma arte e uma legenda. Não gere imagem.', 'O que é o Minerador?',
    'Pesquise anúncios escalados sem consultar a Biblioteca da Meta.','Como funciona o Minerador?',
    'Escreva uma legenda com o texto “Pesquise novos anúncios”.'
  ])assert(auto(message).every(t=>!t.search&&!t.generateImage),message);
  assert.equal(auto('Crie um banner com o título “Sem gerar imagens”.')[0].generateImage,true);
  assert.equal(improvementTarget('Otimize o agente de Copy com a frase “Pesquise na internet”.'),undefined);
  assert.equal(schedule('Social Media, explique “poste três vezes por dia”.'),null);
  assert.deepEqual(auto('Aprimore o agente de Copy e pesquise boas práticas.').map(t=>t.agent),['Otimizador']);
  for(const question of ['Quais países compraram na Shopify?','Quanto vendemos hoje?', 'Quanto já vendemos?'])
    assert.deepEqual(auto(question).map(t=>t.agent),['Desempenho']);
  assert.deepEqual(auto('Mestre, revise todos os agentes e procure bugs.').map(t=>t.agent),['Otimizador','Desenvolvimento']);
});
test('Um só pedido de campanha completa distribui etapas, sem envio nem agenda',()=>{
  const tasks=auto('Mestre, crie uma campanha completa para uma loja de roupas, sem publicar nem agendar.');
  assert.deepEqual(tasks.map(t=>t.agent),['Marca','Copy','Design','Social Media','Revisão']);
  assert.deepEqual(tasks.filter(t=>t.generateImage).map(t=>t.agent),['Design']);
  assert.equal(schedule(tasks[3].segment),null);
  assert.equal(auto('Crie uma campanha completa para uma loja de roupas, sem gerar imagens.').some(t=>t.generateImage),false);
  assert.deepEqual(auto('Crie só uma legenda para uma campanha completa para uma loja de roupas.').map(t=>t.agent),['Copy']);
});
