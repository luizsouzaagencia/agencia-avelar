'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const mestre=require('./mestre.cjs');
const plan=(message,opts)=>mestre.plan({message,agent:'Automático',...opts});
const prompt='Crie um criativo em vídeo para Pequenos Semeadores com cenas reais do TikTok disponíveis no acervo, mockups do produto, narração do ElevenLabs, uma legenda por vez e CTA. Sem publicar.';

test('Campanha · criativo simples usa o padrão inclusive sem ficha e respeita o especialista escolhido',()=>{
  for(const message of [
    'Crie um criativo do Pequenos Semeadores.',
    'Crie um criativo para a loja de móveis.',
    'Faz um criativo.',
    'Monte o criativo.',
    'Crie um criativo com copy agressiva.',
    'Mestre, quero um novo criativo para meu produto.',
    'Preciso de um criativo para o lançamento.',
    'Monte um criativo sem narração, sem música e sem legendas.'
  ]){
    const p=plan(message);
    assert.equal(p.campaign,true,message);
    assert.deepEqual(p.tasks.map(t=>t.agent),['CapCut'],message);
    for(const agent of ['Design','Copy','Vórtex']){
      const direct=plan(message,{agent});
      assert.ok(!direct.campaign,message);
      assert.deepEqual(direct.tasks.map(t=>t.agent),[agent],message);
    }
  }
});

test('Campanha · pedidos do acervo, instruções diretas e equivalente da última edição',()=>{
  for(const message of [
    prompt,'Crie um criativo em vídeo com os materiais deste projeto.',
    'CapCut, crie um criativo para a loja com cenas reais do ateliê.',
    'Mestre, por favor, faça um criativo como o anterior.',
    'Faça um anúncio para o meu kit igual ao anterior.',
    'Quero que você crie um criativo pra mim usando cenas reais.',
    'Agora eu quero que você faça um criativo para Pequenos Semeadores com cenas reais do TikTok.',
    'Eu quero que o agente faça um criativo em vídeo para Pequenos Semeadores com cenas reais do TikTok.',
    'Faz um criativo pra mim com cenas reais e mockups.',
    'Mestre, faz aí um criativo em vídeo sem publicar.',
    'Faça um criativo em vídeo sem música e sem narração.',
    'Crie um criativo em vídeo de 15 segundos para Pequenos Semeadores. Baixe a cena do arco-íris deste link do TikTok e abra com ela. Depois mostre o kit e os dois bônus. Use música suave e só uma legenda por vez. Sem narração. Sem publicar. https://www.tiktok.com/@teste/video/1234567890123456789',
    'Crie um criativo em vídeo com apenas uma legenda de cada vez.',
    'Não publique, faça um criativo pronto para o TikTok.',
    'Criativo automático para o kit de cultivo.',
    'Monte um anúncio em vídeo para a coleção de inverno.'
  ]){
    const p=plan(message);
    assert.equal(p.campaign,true,message);
    assert.deepEqual(p.tasks.map(t=>t.agent),['CapCut']);
    assert.equal(mestre.needsRouting({message,agent:'Automático'}),false);
  }
  assert.equal(plan('Faça outro como o anterior.',{lastAgent:'CapCut'}).campaign,true);
  assert.ok(!plan('Faça outro como o anterior.',{lastAgent:'Copy'}).campaign);
});
test('Campanha · refazer uma peça reconhece a conversa anterior e respeita o seletor',()=>{
  for(const message of [
    'Refaz esse criativo, troca as cenas por outras do TikTok e usa a mesma narração.',
    'Refaça o criativo com outras cenas do TikTok. Mantenha a narração anterior.',
    'Refaz esse criativo.', 'Refaça o criativo.', 'Faz de novo esse vídeo.',
    'Agora eu quero que você refaça o criativo e mantenha a mesma voz.',
    'Faz outro como o anterior, sem buscar cenas novas do TikTok, use só o acervo.'
  ]){
    const p=plan(message,{lastAgent:'CapCut'});
    assert.equal(p.campaign,true,message);
    assert.deepEqual(p.tasks.map(t=>t.agent),['CapCut'],message);
    assert.ok(!plan(message,{lastAgent:'CapCut',agent:'Copy'}).campaign,message);
  }
  for(const message of ['Refaz esse criativo.', 'Refaça o criativo.', 'Faz de novo esse vídeo.'])
    assert.ok(!plan(message,{lastAgent:'Design'}).campaign,message);
  for(const message of ['Você refaz esse criativo?', 'Refaça o criativo em vídeo?', 'Refaça o criativo, mas não execute ainda.'])
    assert.deepEqual(plan(message,{lastAgent:'CapCut'}).tasks.map(t=>t.agent),['Mestre'],message);
  for(const message of ['Refaça o criativo, só o texto.', 'Refaça o criativo estático.', 'Refaz esse criativo, apenas o roteiro.', 'Refaz esse criativo, só uma legenda.'])
    assert.ok(!plan(message,{lastAgent:'CapCut'}).tasks.some(t=>t.agent==='CapCut'),message);
});
test('Campanha · perguntas, negativas, citações e pedidos de texto ou arte preservam o controle',()=>{
  for(const message of [
    'Como faço para criar um criativo em vídeo?', 'Dá pra criar um criativo com cenas reais?',
    'Você consegue criar um criativo em vídeo?', 'Quero saber se você consegue criar um criativo em vídeo.',
    'Se eu pedir para você fazer um criativo em vídeo, quanto custa?',
    'Qual seria o custo de criar um criativo automático?', 'Explique como criar um anúncio em vídeo.',
    'Não quero que você faça um criativo em vídeo.', 'Por favor, não produza um criativo em vídeo.',
    'Agora eu quero que você faça um roteiro para um criativo em vídeo.',
    'Faz um criativo estático para o TikTok.', 'Refaz esse criativo com cenas do TikTok, só o texto.',
    'Não refaz esse criativo em vídeo.', 'Eu quero que você não refaça o criativo com cenas reais.',
    'Agora eu quero saber se o agente faz um criativo em vídeo.',
    'Não crie um anúncio em vídeo.', 'Faça um criativo em vídeo, mas não execute ainda.',
    'Crie um criativo em vídeo sem renderizar.', 'Crie um roteiro para um criativo em vídeo.',
    'Escreva um roteiro e faça um criativo em vídeo.', 'Faça um criativo em vídeo, somente o roteiro.',
    'Crie um criativo estático com mockups do produto.', 'Crie um banner e um criativo em vídeo.',
    'Crie um criativo em vídeo para o banner.', 'Crie um criativo para um carrossel com cenas reais.',
    'Mande a frase “Crie um criativo em vídeo com cenas reais”.',
    'Crie uma imagem para um anúncio em vídeo.', 'Crie um criativo em imagem.',
    'Crie um criativo em formato de imagem.', 'Faça um criativo em PNG.',
    'Crie um criativo, apenas a copy.', 'Crie um criativo, só escreva o texto.',
    'Crie um criativo como rascunho textual.', 'Crie um criativo sem vídeo.',
    'Crie um criativo para o kit, mas não execute.', 'Pode criar um criativo para o kit?',
    'Crie um criativo com o Vórtex.', 'Crie um criativo com o agente Design.',
    'Faça um criativo em vídeo sem CapCut.', 'Faça só a legenda para o criativo em vídeo.'
  ])assert.ok(!plan(message).campaign,message);
  assert.deepEqual(plan(prompt,{agent:'Copy'}).tasks.map(t=>t.agent),['Copy']);
});
test('Campanha · comandos de projeto e edição manual não lançam criação automática',()=>{
  for(const message of ['/status','/pausar','/continuar','/cancelar','/listar-projetos',
    '/capcut crie um criativo em vídeo', 'CapCut, pause a edição.', 'Crie cinco versões desse criativo alterando apenas o gancho.']){
    const p=plan(message,{lastAgent:'CapCut'});
    assert.ok(!p.campaign,message);
    assert.deepEqual(p.tasks.map(t=>t.agent),['CapCut'],message);
  }
});

test('Mestre • os especialistas recebem a regra de vídeo sem alterar páginas ou banners',()=>{
  const direction=(agent,command)=>mestre.instructions({task:{agent,command},context:{products:[]},history:[],previousResults:[]});
  for(const agent of ['Mestre','Copy','Vídeo UGC','Vórtex','CapCut','Design','HyperFrames','Revisão','Social Media']){
    const prompt=direction(agent,'Prepare um criativo em vídeo para o kit.');
    assert.match(prompt,/dor concreta.*produto em uso/);
    assert.match(prompt,/Toque em Saiba mais.*Sem preço/);
  }
  for(const [agent,command] of [['Copy','Revise o preço da página de vendas'],['Design','Crie um banner de anúncio'],['Voz','Narre literalmente o roteiro enviado'],['Página de vendas','Crie a página do infoproduto']])
    assert.doesNotMatch(direction(agent,command),/Padrão dos criativos de venda em vídeo/);
});

test('Copy • a orientação para materiais bíblicos infantis fica restrita ao criativo em vídeo',()=>{
  const prompt=command=>mestre.instructions({task:{agent:'Copy',command},context:{products:[]},history:[],previousResults:[]});
  assert.match(prompt('Um criativo em vídeo para Pequenos Semeadores'),/possibilidade de o filho se aproximar de Deus/);
  for(const msg of ['Crie um banner para Pequenos Semeadores','Faça um criativo para o manual de elétrica','Crie um anúncio de Pequenos Semeadores sem apelo religioso'])
    assert.doesNotMatch(prompt(msg),/possibilidade de o filho se aproximar de Deus/);
});
test('Campanha · revisão falada explícita mantém o vínculo com a última edição e respeita o seletor',()=>{
  for(const message of [
    'Refaça esse vídeo com uma nova narração. Adicione na fala, antes do Saiba mais, a frase “Juntos, vocês podem ajudar seu filho a se aproximar de Deus.” Mantenha as mesmas cenas.',
    'Ajuste a copy do vídeo e gere uma nova narração.',
    'Adicione na fala que o filho pode se aproximar de Deus e gere uma nova locução.'
  ]){
    const p=plan(message,{lastAgent:'CapCut'});
    assert.equal(p.campaign,true,message);
    assert.deepEqual(p.tasks.map(t=>t.agent),['CapCut']);
    assert.ok(!plan(message,{lastAgent:'CapCut',agent:'Copy'}).campaign);
    assert.ok(!plan(message,{lastAgent:'Copy'}).campaign);
  }
  for(const message of [
    'Ajuste a copy do vídeo?','Ajuste a copy do vídeo, sem gerar áudio.',
    'Ajuste a copy do vídeo. Só o roteiro.','Adicione na fala “gere uma nova narração para o vídeo”.',
    'Ajuste a copy da página de vendas e gere nova narração.'
  ])assert.ok(!plan(message,{lastAgent:'CapCut'}).campaign,message);
  assert.deepEqual(plan('Ajuste a copy do vídeo.',{lastAgent:'CapCut'}).tasks.map(t=>t.agent),['Copy']);
});

test('O aprendizado do Minerador acompanha os especialistas e se aplica a outro nicho',()=>{
  const command='Crie um criativo de vendas para o kit de cultivo de ervas.';
  for(const agent of ['Copy','Remodelador de Ofertas','Vídeo UGC','Revisão']){
    const prompt=mestre.instructions({task:{agent,command},context:{products:[]},history:[],previousResults:[]});
    assert.match(prompt,/Aprendizado da amostra do Minerador/);
    assert.doesNotMatch(prompt,/pão de ontem|banana madura|café da manhã/i);
  }
});

test('Campanha · dúvida usada como gancho não elimina as proteções de pergunta ou negativa',()=>{
  assert.equal(plan('Crie um criativo do kit. Comece com uma dúvida do comprador.').campaign,true);
  for(const message of ['Crie um criativo com uma dúvida do comprador?', 'Tenho uma dúvida do comprador. Como criar um criativo?', 'Crie um criativo com uma dúvida do cliente, mas não execute ainda.', 'Crie um criativo com uma dúvida do cliente. Tenho uma dúvida.'])
    assert.ok(!plan(message).campaign,message);
});
