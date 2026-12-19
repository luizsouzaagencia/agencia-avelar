'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {agents,plan,instructions,needsRouting,routingPrompt,schedule,schedulePrompt,calendar,improvementTarget} = require('./mestre.cjs');

const routes = [
  ['Olá, tudo bem?', 'Mestre'],
  ['Escreva uma legenda para esse banner do Instagram','Copy'],
  ['Crie uma legenda de Instagram de até 12 palavras para o blazer de linho da coleção Nascente. Inclua o nome da coleção.','Copy'],
  ['Reescreva com no máximo 5 palavras, mantendo o nome da coleção.','Copy',{lastAgent:'Copy'}],
  ['Agora troque só o título do slide 2','Copy'],
  ['Legenda para a foto que enviei','Copy',{hasImages:true}],
  ['Quero um banner para uma loja de roupa extremamente profissional','Design'],
  ['Crie uma imagem de um sofá com uma planta ao lado','Design'],
  ['Crie a imagme que pedi','Design'],
  ['Deixe mais realista','Design',{lastAgent:'Design'}],
  ['Gere um carrossel com fotos realistas diferentes','Design'],
  ['Troque o fundo da foto','Design',{hasImages:true}],
  ['Escreva uma bio curta para o Instagram','Copy'],
  ['Faça um roteiro UGC de 15 segundos para o blazer','Vídeo UGC'],
  ['Planeje uma semana de conteúdo no Instagram e Facebook','Social Media'],
  ['Programe três posts por dia durante uma semana para Instagram e Facebook','Social Media'],
  ['Agende esse carrossel','Social Media'],
  ['Social Media, publique três postagens por dia pela semana inteira','Social Media'],
  ['Mostre o estoque do SKU 37','Pesquisa de produto'],
  ['Busque na biblioteca de anúncios produtos novos','Pesquisa de produto'],
  ['Quais produtos você sugere para vender?','Pesquisa de produto'],
  ['Calcule a margem de contribuição dessa oferta','Produto e oferta'],
  ['Pesquise tendências de moda na web','Oráculo'],
  ['Monte o posicionamento da marca','Marca'],
  ['Crie uma página de vendas para a blusa','Página de vendas'],
  ['Gere uma seção Liquid para a Shopify','Temas Shopify'],
  ['Como integrar Shopify com Firebase?','Desenvolvimento'],
  ['Implemente uma API de pedidos no Firebase','Desenvolvimento'],
  ['Me mostre os pedidos de ontem no Firebase','Desempenho'],
  ['Consulte o ticket médio da Shopify','Desempenho'],
  ['Corrija esse bug no checkout','Desenvolvimento'],
  ['Analise a foto do produto','Revisão',{hasImages:true}],
  ['Avalie a legenda','Revisão'],
  ['Quanto entrou hoje em pedidos pagos?','Desempenho'],
  ['Mostre vendas, estornos e clientes de hoje','Desempenho'],
  ['Crie uma imagem','Copy',{agent:'Copy'}],
  ['@Design, monte uma foto de capa','Design'],
  ['Pode continuar','Temas Shopify',{lastAgent:'Temas Shopify'}],
  ['Oráculo, encontre informações sobre a marca','Oráculo'],
  ['Revise isto','Revisão',{agent:'Revisor'}],
  ['Escreva só uma legenda para esse banner sem alterar a arte','Copy'],
  ['','Revisão',{hasImages:true}],
];
for (const [message,agent,options] of routes) test('Roteamento · '+(message||'anexo'),()=>{
  const {tasks}=plan({message,...options});
  assert.deepEqual(tasks.map(t=>t.agent),[agent]);
  assert.equal(typeof tasks[0].search,'boolean');
  assert.equal(typeof tasks[0].generateImage,'boolean');
});
test('cada especialista tem instruções próprias e recebe o pedido original',()=>{
  assert.equal(agents.length,25);
  for (const agent of agents) {
    const task=plan({message:'Pedido especial 123',agent}).tasks[0];
    const p=instructions({task,context:{token:'segredo',brand:'Marca X'},history:[{content:'igual à anterior'}],previousResults:[{image:'data:image/png;base64,T0tLCg=='}]});
    assert(p.includes(agent)); assert(p.includes('Pedido especial 123'));
    assert(p.includes('Marca X')); assert(p.includes('igual à anterior'));
    assert(!p.includes('segredo')); assert(!p.includes('T0tLCg=='));
  }
});
test('pedido composto e seleção explícita',()=>{
  const message='Crie um banner e uma legenda';
  const tasks=plan({message}).tasks;
  assert.deepEqual(tasks.map(t=>t.agent),['Design','Copy']);
  assert.deepEqual(tasks.map(t=>t.generateImage),[true,false]);
  assert.deepEqual(plan({message,agent:'Design'}).tasks.map(t=>t.agent),['Design']);
});
test('controle de operações visuais e pesquisa',()=>{
  for(const message of ['Crie uma imagem','Crie a imagme que pedi','Gere a capa']) assert(plan({message}).tasks[0].generateImage);
  for(const message of ['Como criar um banner?','Escreva um prompt para a foto','Analise o banner','Apenas uma legenda','Traga 3 ideias de banner']) assert(!plan({message}).tasks[0].generateImage);
  for(const message of ['Esses banners ainda estão muito feios. Deixa assim mesmo, depois terminamos.', 'Não quero que você gere outra foto.', 'Não gere outra imagem.']) {
    assert(!plan({message,agent:'Design'}).tasks[0].generateImage);
  }
  assert(plan({message:'Pesquise na biblioteca de anúncios produtos novos'}).tasks[0].search);
  assert(!plan({message:'Pesquise no catálogo sem usar a web'}).tasks[0].search);
});
test('alternativas de “sem web” valem para Minerador, Oráculo e Otimizador',()=>{
  for(const limit of [
    'sem usar a web','sem internet','não pesquise','não buscar','sem consultar a internet',
    'NÃO USE A INTERNET','não use a web','sem buscar na web','não pesquisar na web',
    'sem acesso à internet','sem fontes externas','sem pesquisa externa','sem acessar o Google',
    'apenas no arquivo','somente os arquivos','só o catálogo','exclusivamente nas minhas planilhas'
  ]){
    const message='Liste 3 lojas de moda com sinais de escala, '+limit+'.';
    const {tasks}=plan({message});
    assert.deepEqual(tasks.map(t=>t.agent),['Pesquisa de produto'],limit);
    assert.equal(tasks[0].search,false,limit);
    assert.equal(plan({message,agent:'Oráculo'}).tasks[0].search,false,limit);
    assert.equal(improvementTarget('Otimizador, busque boas práticas de Design, '+limit),undefined,limit);
  }
});
test('restrições a outros elementos preservam a busca solicitada',()=>{
  for(const limit of ['não use o catálogo','sem consultar o estoque','só lojas de moda',
    'apenas na internet','não apenas no arquivo','sem divulgar os documentos']){
    const message='Pesquise na web 3 lojas de moda com sinais de escala, '+limit+'.';
    assert.equal(plan({message}).tasks[0].search,true,limit);
    assert.equal(improvementTarget('Otimizador, pesquise boas práticas de Design, '+limit),'Design',limit);
  }
});
test('roteamento semântico é opcional, validado e não amplia o pedido explícito',()=>{
  const input={message:'Preciso de ajuda com isto.',routes:[{agent:'Copy',command:'Escreva o texto'},'Copy','Inexistente']};
  assert(needsRouting(input)); assert(routingPrompt(input).includes(input.message));
  const result=plan(input);
  assert.deepEqual(result.tasks.map(t=>t.agent),['Copy']);
  assert.deepEqual(plan({...input,message:'Crie um banner'}).tasks.map(t=>t.agent),['Design']);
  assert.equal(plan({...input,routes:['Não existe']}).tasks[0].agent,'Mestre');
});
test('Mestre · consultores chamados em conjunto recebem as opções e respeitam o seletor manual',()=>{
  const message='Copy e Marca, comparem para Semana no Prato as chamadas “O que tem para jantar?” e “Cinco jantares decididos antes do mercado”. Cheguem a uma conclusão em conjunto e recomendem uma só.';
  const p=plan({agent:'Automático',message});
  assert(p.discussion);
  assert.deepEqual(p.tasks.map(t=>t.agent),['Copy','Marca']);
  assert(p.tasks.every(t=>t.command.includes(message)&&!t.generateImage&&!t.search));
  assert.deepEqual(plan({agent:'Marca',message}).tasks.map(t=>t.agent),['Marca']);
  assert.deepEqual(plan({message:'Copy, Marca e Design, comparem os banners anexados.'}).tasks.map(t=>[t.agent,t.generateImage]),[['Copy',false],['Marca',false],['Design',false]]);
  assert.deepEqual(plan({message:'Peça ao Copy e ao Design que avaliem o banner em conjunto.'}).tasks.map(t=>t.agent),['Copy','Design']);
  assert.deepEqual(plan({message:'Escreva uma legenda com os dizeres “Copy e Marca, comparem os banners”.'}).tasks.map(t=>t.agent),['Copy']);
  assert.deepEqual(plan({message:'Obrigado!',lastAgent:'Design'}).tasks.map(t=>t.agent),['Mestre']);
  assert(!needsRouting({message:'Oi, tudo bem?'}));
  assert(needsRouting({message:'Explique o que é um lookbook e depois produza um para minha coleção.'}));
});
test('semana de 3 postagens diárias em dois canais, em JSON editável',()=>{
  const message='Social Media, publique três postagens por dia, pela semana inteira no Instagram e no Facebook';
  const {tasks}=plan({message});
  assert.equal(tasks.length,1);
  const t=tasks[0],agenda=schedule(t.command);
  assert.deepEqual(agenda,{days:7,perDay:3,channels:['instagram','facebook']});
  assert.equal(agenda.days*agenda.perDay*agenda.channels.length,42);
  const prompt=instructions({task:t});
  assert.match(prompt,/21 objetos/); assert.match(prompt,/"instagram"/); assert.match(prompt,/"facebook"/);
  assert.match(prompt,/sem horários/);
  assert.deepEqual(schedule('2 posts por dia por 5 dias no Facebook'),{days:5,perDay:2,channels:['facebook']});
  assert.deepEqual(schedule('duas publicações diárias por duas semanas no Instagram'),{days:14,perDay:2,channels:['instagram']});
  assert.deepEqual(schedule('3 posts por dia de segunda a sexta'),{days:5,perDay:3,channels:['instagram']});
  assert.equal(schedule('Faça um post no Instagram'),null);
  assert.equal(schedule('Pause os 3 posts por dia nesta semana'),null);
  assert.equal(schedule('Programe 3 posts por dia nesta semana, sem Instagram'),null);
});

const routine={days:7,perDay:3,channels:['instagram','facebook'],recurring:true};
const rows=(prefix='Linho')=>Array.from({length:21},(_,i)=>({
  title:prefix+' '+i,instagram:prefix+' · Legenda '+i,facebook:prefix+' · Texto '+i
}));
test('Rotina · as duas frases do lojista, antes e depois da quantidade',()=>{
  for(const message of [
    'Todo dia você vai fazer três postagens.',
    'Você vai fazer três postagens, todos os dias da semana.',
    'Todo dia você vai fazer três postagens no Instagram e no Facebook.',
    'Você vai fazer três postagens, todos os dias da semana. Faça isso no Instagram e no Facebook.',
    'Social Media, faça três posts todos os dias para os clientes da loja, com foto e legenda.',
    'Todos os dias, faça três publicações para os clientes da loja com foto e legenda.',
    'Programe as 3 postagens diariamente no Facebook e no Insta.',
    'Publique 3 posts por dia',
    'Poste 3x ao dia no FB e no IG',
    'Poste três vezes por dia no Facebook e Instagram',
    'Faça três posts no Instagram e Facebook por dia, todas as semanas.'
  ]) {
    const {tasks}=plan({message});
    assert.deepEqual(tasks.map(t=>t.agent),['Social Media'],message);
    assert.deepEqual(schedule(tasks[0].command),routine,message);
  }
});
test('Rotina · canais explícitos e limite de duração',()=>{
  for(const message of [
    'Publique 3 posts por dia no Instagram.',
    'Publique 3 posts por dia no Instagram, sem postar no Facebook.',
    'Faça três publicações diárias no Insta, exceto no FB.'
  ])assert.deepEqual(schedule(message),{...routine,channels:['instagram']},message);
  assert.deepEqual(schedule('Publique três vezes ao dia no Facebook'),{...routine,channels:['facebook']});
  for(const duration of ['por uma semana','pela semana inteira','por 7 dias','durante os próximos sete dias','nesta semana','na próxima semana','de segunda a domingo']){
    assert.deepEqual(schedule('Programe 3 posts por dia no Instagram e Facebook '+duration),{days:7,perDay:3,channels:routine.channels},duration);
  }
});
test('Rotina · horários explícitos em formatos correntes e em ordem cronológica',()=>{
  for(const hours of ['às 9h, às 14h30 e às 19:15', 'às 19:15, 09:00 e 14:30', '09h00 / 14h30 / 19h15']){
    const spec=schedule('Poste três vezes por dia '+hours+' no Instagram e Facebook');
    assert.deepEqual(spec,{...routine,times:['09:00','14:30','19:15']},hours);
    assert.deepEqual(calendar({posts:rows()},spec).posts.slice(-3).map(p=>p.time),spec.times);
  }
  for(const hours of ['às 9, 14 e 19 horas','às 9 da manhã, 2 da tarde e 7 da noite']){
    assert.deepEqual(schedule('Poste todos os dias '+hours+' no Instagram e Facebook'),{...routine,times:['09:00','14:00','19:00']});
  }
});
test('Rotina · perguntas, negativas, legendas e quantidades ambíguas não viram agenda',()=>{
  for(const message of [
    'Escreva uma legenda sobre três postagens por dia.',
    'Social Media, qual o melhor horário para postar três vezes por dia?',
    'Você consegue publicar três postagens por dia no Instagram e Facebook?',
    'Gostaria de saber se posso fazer 3 posts por dia no Instagram.',
    'Como programar três posts por dia?',
    'Pause os três posts diários no Facebook.',
    'Não quero que você faça três postagens por dia.',
    'Se eu pedir três posts por dia no Instagram, funciona?',
    'Faça 3 posts por dia no total, distribuídos entre Instagram e Facebook.',
    'Programe 3 posts no Instagram e 2 posts no Facebook por dia.',
    'Programe 3 posts por dia às 9h e às 14h.',
    'Programe 3 posts por dia às 9h, 9h e 19h.',
    'Programe 3 posts por dia às 9h, 14h e 29h.',
    'Faça 3 séries de exercícios por dia.',
    'Tome o remédio três vezes ao dia.'
  ])assert.equal(schedule(message),null,message);
  assert.deepEqual(plan({message:'Escreva uma legenda sobre três postagens por dia.'}).tasks.map(t=>t.agent),['Copy']);
});
test('Rotina · solicitação inicial e renovação pedem 21 pautas e não confirmam envio',()=>{
  const expected=schedulePrompt(routine);
  assert.match(expected,/21 objetos/);
  assert.match(expected,/Nunca afirme que publicou ou agendou/);
  assert(instructions({task:plan({message:'Todo dia você vai fazer três postagens.'}).tasks[0]}).includes(expected));
  assert(instructions({task:{agent:'Social Media',command:'Renove o calendário',schedule:routine}}).includes(expected));
  assert(!instructions({task:{agent:'Social Media',command:'Você consegue fazer 3 posts por dia?'}}).includes(expected));
});
test('Rotina · 21 pautas distintas em 42 destinos, horários e canais sob controle do painel',()=>{
  const posts=rows();
  Object.assign(posts[0],{time:'00:00',day:27,state:'published',media:'https://example.org/test.jpg'});
  const result=calendar({posts,scheduled:true,version:99},routine);
  assert.equal(result.posts.length,21);
  assert.equal(result.version,1);
  assert.equal(result.scheduled,undefined);
  assert.equal(result.recurring,true);
  assert.deepEqual(result.posts[0],{title:'Linho 0',day:1,time:'09:00',channels:{instagram:posts[0].instagram,facebook:posts[0].facebook}});
  for(let day=1;day<=7;day++){
    const entries=result.posts.filter(p=>p.day===day);
    assert.deepEqual(entries.map(p=>p.time),['09:00','14:00','19:00']);
    assert(entries.every(p=>Object.keys(p.channels).length===2));
  }
});
test('Rotina · rejeita mídia textual incompleta, legenda repetida ou inválida, inclusive na renovação',()=>{
  for(const change of [
    {title:'   '},{title:'Linho 0'},{instagram:null},{facebook:123},{facebook:' '},
    {instagram:' Línho LEGENDA 0!! '},{instagram:'a'.repeat(2201)},{facebook:'b'.repeat(5001)}
  ]){
    const posts=rows();
    Object.assign(posts[1],change);
    assert.equal(calendar({posts},routine),null);
  }
  const previous=calendar({posts:rows()},routine).posts;
  const next=rows('Seda');
  assert(calendar({posts:next},routine,previous));
  next[12].facebook=previous[0].channels.facebook;
  assert.equal(calendar({posts:next},routine,previous),null);
  for(const times of [['09:00'],['09:00','09:00','19:00'],['09:00','14:00','20:60']])
    assert.equal(calendar({posts:rows()},{...routine,times}),null);
});
test('O título e o subtítulo fazem parte da direção do banner',()=>{
  for(const message of ['Crie um banner horizontal de 2048 × 768 para a página inicial. Fotografia editorial realista. À esquerda apenas o título “Nascente” em serifada e o subtítulo “Linho de verão”.','Por favor, quero uma foto realista com o título da coleção.', 'Crie uma arte de divulgação para clientes da marca.']){
    const tasks=plan({message}).tasks;
    assert.deepEqual(tasks.map(t=>t.agent),['Design']);assert.equal(tasks[0].generateImage,true);
  }
});

test('Campanha · um aviso de rascunho não antecipa o calendário e o texto literal fica no banner',()=>{
  const message='Mestre, crie uma campanha completa para uma loja de roupas, sem publicar nem agendar. Defina o posicionamento. Escreva um e-mail de lançamento. Crie um banner. À esquerda, escreva exatamente “Vento” e “Azul”, sem outros textos. Crie um quiz de perfil. Crie uma VSL para esse quiz. Monte um funil. Prepare um calendário de três posts por dia por uma semana para Instagram e Facebook. Não publique nada. Analise como melhorar o agente que fez o banner. Revise a campanha.';
  const {tasks}=plan({agent:'Automático',message});
  assert.deepEqual(tasks.map(t=>t.agent),['Marca','Copy','Design','Quiz','VSL','Funil','Social Media','Otimizador','Revisão']);
  assert.ok(tasks[2].generateImage);
  assert.match(tasks[2].segment,/“Vento” e “Azul”/);
  assert.doesNotMatch(tasks[1].segment,/Vento/);
  assert.deepEqual(schedule(tasks[6].segment),{days:7,perDay:3,channels:['instagram','facebook']});
  assert.equal(schedule('Não publique 3 posts por dia no Instagram.'),null);
});

test('Estudo de criativos orienta apenas publicidade e respeita o papel do especialista',()=>{
  const guide=(agent,command)=>instructions({task:{agent,command},context:{},history:[],previousResults:[]});
  for(const role of ['Copy','Vídeo UGC','CapCut','Vórtex','Revisão','HyperFrames']){
    const ad=guide(role,'Avalie este anúncio em vídeo de um infoproduto');
    assert.match(ad,/fala, tela, botão e destino/);
    assert.doesNotMatch(guide(role,'Explique o que é um corte seco'),/fala, tela, botão e destino/);
  }
  assert.match(guide('Pesquisa de produto','Confira a amostra'),/IDs únicos ativos por país/);
});
