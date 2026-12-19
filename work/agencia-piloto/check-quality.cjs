'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {inspect}=require('./quality.cjs');
const check=(message,text,extra={})=>inspect({agent:'Copy',message,text,...extra});
const valid=(...args)=>assert.deepEqual(check(...args),[]);
const found=(re,...args)=>assert.match(check(...args).join(' '),re);
const brief='Escreva 2 legendas de até 8 palavras cada, sem emojis nem hashtags.';
const pair='1. Nas tardes de sol, vista linho.\n2. O detalhe que acompanha seus passos.';

test('Conta legendas, títulos e slogans separados por parágrafos, linhas, rótulos e listas',()=>{
  for(const text of [pair,'O sol à janela.\n\nA brisa na varanda.','Vista o dia.\nEntre no verão.',
    '**Legenda 1**\nBrisa de verão.\n\n**Legenda 2**\nDo mar ao sol.',
    'Claro! Aqui vão duas opções:\n- Um dia inteiro de linho.\n- Natural até no toque.',
    '## Legendas\n\n1) **Um dia de sol.**\n2) Outro de chuva.',
    'Legenda 1 — Da rua ao mar.\nLegenda 2 — Vista Brisa.',
    '“A vida lá fora.” e “Dias de linho.”'])valid(brief,text);
  found(/2 legendas/,brief,'Só existe uma.');
  found(/2 legendas/,brief,'1. Aqui\n2. Ali\n3. Lá');
  found(/3 títulos/,'Quero três títulos diferentes.','Título 1: Mar\nTítulo 2: Sol');
  found(/2 slogans/,'Sugira duas opções de slogan para Brisa.','- Vento do mar.',{agent:'Marca'});
  found(/3 legendas/,'Escreva 3 legendas.','1.\n2.\n3.');
  valid('Crie uma legenda em dois parágrafos.','Respira.\n\nO verão chegou.');
  valid('Crie pelo menos duas legendas.','Uma.\n\nDuas.\n\nTrês.');
  valid('Crie até 4 slogans.','1. Luz no mar\n2. Perto do sol');
});

test('Limites valem em cada peça, desconsideram marcadores e respeitam Unicode e total explícito',()=>{
  found(/peça 2.*9 palavras.*8 palavras/,brief,'1. Linho aqui.\n2. Um dia de sol na casa da minha avó.');
  valid('Escreva uma legenda de até 3 palavras.','**Legenda**: “Sol guarda-chuva d’água.”');
  found(/5 palavras/,'Reescreva com no máximo cinco palavras.','O dia começou com um café.');
  valid('Dois títulos de até 4 caracteres.','1. Açaí\n2. Sol🌅');
  valid('2 títulos de exatamente 4 caracteres.','1. 👩🏽‍💻abc\n2. Açaí');
  found(/peça 2.*5 caracteres/,'Dois títulos com até quatro caracteres.','Açaí\n\nVerde');
  found(/até 5 palavras/,'Escreva 2 legendas de até 5 palavras no total.',pair);
  found(/ao menos 4/,'Um slogan com pelo menos quatro palavras.','Linho para sempre',{agent:'Marca'});
  found(/entre 3 e 6 palavras/,'Crie dois slogans entre 3 e 6 palavras.','• Vista Brisa.\n• Sol no tecido.');
  valid('Crie uma legenda com até 4 caracteres sem contar espaços.','Ar e o');
});

test('Repetição independe de numeração, destaque, caixa, pontuação e hashtags',()=>{
  found(/repetidas/,'Crie duas legendas sem repetir.','1. Brisa de linho. #verao\n2. **BRISA DE LINHO!** #moda');
  const extra={previousText:pair,followup:true};
  found(/3 opções/,'Faz mais três.',pair,extra);
  found(/anterior/,'Faz mais três.','Nas tardes de sol, vista linho!\n\nBrisa natural.\n\nUm novo dia.',extra);
  valid('Faz mais três.','Aqui vão outras três legendas:\n\nBrisa no cais.\n\nUma nova manhã.\n\nBanhada de sol.',extra);
  valid('Mantenha a primeira legenda e ajuste a segunda.',pair,extra);
  valid('Melhora o anterior, mantendo as três legendas com até 6 palavras cada.','1. Nas tardes de sol, vista linho.\n2. Sol em movimento.\n3. Tardes de verão.',extra);
});

test('Restrições negativas pedidas, sem impor padrões de estilo à equipe',()=>{
  for(const agent of ['Copy','Marca','Social Media','Vídeo UGC']){
    const issues=check(brief,pair+' ✨ #Verão',{agent}).join(' ');
    assert.match(issues,/emojis/);assert.match(issues,/hashtags/);
    valid('Crie uma legenda.','O mar chama. 🐚 #Brisa',{agent});
    valid('Sem hashtags.','## Roteiro\nAcesse https://loja.example.com/#acessorios',{agent});
  }
  found(/hashtags/,'Não use hashtags ou emojis.','Venha #paraíso');
  valid('Sem emojis, mas inclua uma hashtag.','Viva o verão. #Brisa');
  valid('Faça um título para o item “Sem emojis”.','⭐ Um brilho só seu');
});

test('Campos provisórios, promessa sem entrega e resposta em branco são revisados com feedback fixo',()=>{
  for(const placeholder of ['[NOME DA MARCA]','{{produto}}','<link>','Lorem ipsum','[insira o preço]']){
    const data=check('Escreva a legenda.','Use '+placeholder+' palavra-secreta.');
    assert.match(data.join(' '),/provisórios/);assert.doesNotMatch(data.join(' '),/palavra-secreta/);
  }
  found(/anuncia/,'Escreva uma legenda.','Claro! Vou preparar a sua legenda.');
  found(/anuncia/,'Busque redes de moda.','Vou pesquisar isso agora.',{agent:'Oráculo'});
  found(/vazia/,'Defina uma estratégia.',' \u200B\n  ',{agent:'Mestre'});
  valid('Crie uma legenda.','Vou criar seu texto agora:\n\nVista o verão.');
  valid('Quero um template editável com placeholders.','Experimente [produto] da [marca].');
  valid('Crie uma legenda com link.','Compre pelo [link](https://example.com).');
  valid('Faça um roteiro.','[Cena 1] A modelo entra.\n[CTA] Vista a coleção.',{agent:'Vídeo UGC'});
});

test('Não exige entregas de dúvidas, revisões pontuais, agendas, respostas mistas nem de outros especialistas',()=>{
  valid('Como escrevo três legendas de até 4 palavras?','Um bom caminho é partir do contexto.');
  valid('Compare estas duas legendas.','Eu escolheria a primeira.');
  valid('Escreva 3 legendas a partir da foto.','Qual é a marca?');
  valid('Agende 3 legendas por dia, sem emojis.','Preciso de uma conta conectada.',{agent:'Social Media'});
  valid('Faça 3 títulos e 2 legendas.','Material em análise.');
  valid('Escreva três legendas sem emojis.','Tudo certo. 😊',{agent:'Desempenho'});
  valid('Crie uma página com 4 títulos.','<h1>Nome</h1>',{agent:'Desenvolvimento'});
  valid('Mande mais 3 palavras.','Fim de tarde.',{previousText:pair,followup:true});
  valid('Traduza literalmente “vou criar o texto agora”.','Vou criar o texto agora.');
});

test('Rascunhos · detecta alegação incorreta sobre o histórico e respeita transcrição literal',()=>{
  const aviso='Rascunho em texto, sem salvamento no painel.';
  found(/salvamento local/,'Defina o posicionamento da marca.',aviso,{agent:'Marca'});
  valid('Transcreva literalmente o aviso.',aviso);
});

test('Aberturas comerciais específicas, sem interferir em transcrição ou análise',()=>{
  const message='Escreva uma copy de vendas para o kit de cultivo de ervas.';
  const empty='Você já imaginou transformar sua vida? Conheça o kit de cultivo.';
  found(/abertura/i,message,empty);
  found(/abertura/i,message,'Gancho — Pare de rolar a tela! Conheça o kit.',{agent:'Vídeo UGC'});
  valid(message,'A salsinha que você comprou no domingo murchou na terça? Veja como colher só os ramos que vai usar.');
  valid('Transcreva literalmente o gancho do anúncio.',empty);
  valid('Analise o gancho do anúncio.',empty);
});
