'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const master=require('./mestre.cjs');
const motion=require('./hyperframes.cjs');

// Local, deterministic planning only. Never invoke a model or render a video.
function route(message,want,extra={}){
  const input={agent:'Automático',message,...extra};
  assert.equal(master.needsRouting(input),false,message);
  const {tasks}=master.plan(input);
  assert.deepEqual(tasks.map(t=>t.agent),want,message);
  for(const task of tasks)assert.equal(task.generateImage,task.agent==='Design',message);
  return tasks;
}

test('A análise do checkout inclui as mudanças de layout e a validação, sem encomendar arte',()=>{
  for(const message of [
    'Redesenhe o checkout da Shopify com foco em celulares. Dê um ajuste de layout e como validar.',
    'Melhore o contraste e a legibilidade do checkout da Shopify no celular.',
    'Meu cliente se perde no carrinho pelo celular. Dá uma melhorada no checkout pra mim?',
    'Avalie a acessibilidade e o contraste da tela de pagamento.',
    'Analise o fluxo de checkout do app e proponha três melhorias.'
  ])route(message,['UI/UX Pro Max']);
  route('Corrija o bug no checkout da Shopify',['Desenvolvimento']);
  route('Crie uma página de vendas com checkout legível e uma seção de bônus.',['Página de vendas']);
});

test('Planejamento técnico, implementação e relatório têm responsáveis distintos',()=>{
  route('Defina os requisitos técnicos e critérios de aceite da sincronização dos pedidos da Shopify.',['AIOX']);
  route('Planeje como integrar a Shopify ao Firebase sem duplicar pedidos, inclua cenários de teste.',['AIOX']);
  route('Crie um plano de testes de acessibilidade do checkout.',['AIOX']);
  route('Implemente a integração dos pedidos com a Shopify.',['Desenvolvimento']);
  route('Mostre os pedidos de ontem na Shopify.',['Desempenho']);
});

test('Pausas da gravação pertencem ao editor, mesmo em uma solicitação informal',()=>{
  route('Quero que você deixe esse vídeo mais dinâmico tirando as pausas longas.',['Vórtex']);
  route('Transforme este vídeo em um Reel, removendo os silêncios mais longos.',['Vórtex']);
  route('Escreva um roteiro para vídeo de apresentação do kit de ervas.',['Vídeo UGC']);
});

test('Um pedido conjunto é dividido de acordo com as entregas, inclusive na segunda revisão',()=>{
  route('Planeje a arquitetura do estoque e depois revise a usabilidade do checkout.',['AIOX','UI/UX Pro Max']);
  route('Revise a usabilidade do checkout e monte um plano de testes.',['UI/UX Pro Max','AIOX']);
  route('Edite a gravação e prepare uma vinheta.',['Vórtex','HyperFrames']);
  const [film,copy]=route('Crie uma animação em MP4 e escreva uma legenda para o Instagram.',['HyperFrames','Copy']);
  assert(motion.wantsVideo(film.segment));
  assert(!motion.wantsVideo(copy.segment));
});

test('Um MP4 continua sendo pedido quando a restrição é de áudio, fotos ou publicação',()=>{
  for(const message of [
    'Crie um reel de 7 segundos em MP4 para o Instagram. Não gere áudio.',
    'Crie uma animação em MP4 com o título “Sua horta em casa” e o botão “Saiba mais”.',
    'Não gere áudio. Faça uma vinheta em MP4 de 6 segundos.',
    'Gere uma animação para o vídeo de 5 segundos. Não faça narração.',
    'Gere um vídeo animado sem criar fotos novas. Não faça nenhuma publicação.',
    'Faça uma animação em MP4 com o texto “Não gere vídeo”. Não gere fotos.'
  ]){
    route(message,['HyperFrames']);
    assert(motion.wantsVideo(message),message);
  }
});

test('Dúvidas, ideias, vetos ou menções em texto não disparam o renderizador',()=>{
  for(const message of [
    'Me dê 3 sugestões de vinheta para minha loja, não quero renderizar ainda.',
    'Quanto tempo demora uma animação tipográfica de 15 segundos?',
    'Me diga se consegue fazer uma vinheta.',
    'Antes de renderizar, me mostre como ficaria a vinheta.',
    'Crie uma vinheta, mas por enquanto não faça o vídeo.',
    'Quero apenas o storyboard de uma vinheta.',
    'Agora troque as cores, mas não renderize ainda.',
    'Explique o MP4.', 'Use a frase “crie uma animação” na capa.'
  ])assert.equal(motion.wantsVideo(message,true),false,message);
  route('Me dá uma legenda pro reels animado da loja.',['Copy']);
  route('Escreva o texto da vinheta de abertura.',['Copy']);
  route('Crie um banner para divulgar o vídeo animado da marca.',['Design']);
  route('Não crie uma vinheta. Faça um banner simples.',['Design']);
  route('Agende o vídeo animado no Instagram.',['Social Media']);
  route('Crie uma animação CSS para o botão.',['Desenvolvimento']);
});

test('Edição de uma cena do vídeo anterior preserva a autoria e respeita novas instruções',()=>{
  const prior={lastAgent:'HyperFrames'};
  for(const message of ['Troque o texto da segunda cena.','Encurte o vídeo para 7 segundos.','Ajuste o título da cena de encerramento.']){
    route(message,['HyperFrames'],prior);
    assert(motion.wantsVideo(message,true),message);
  }
  route('Encurte o vídeo para 5 segundos removendo os silêncios.',['Vórtex'],prior);
  route('Faça uma legenda para o vídeo.',['Copy'],prior);
  route('Troque o título da segunda cena.',['Copy'],{...prior,agent:'Copy'});
  route('Crie uma animação vertical de 5 segundos.',['Vórtex'],{agent:'Vórtex'});
  route('Design, crie um banner para minha loja.',['Design'],prior);
});
