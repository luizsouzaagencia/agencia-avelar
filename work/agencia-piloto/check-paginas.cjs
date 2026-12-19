'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {plan,needsRouting,instructions,normalize}=require('./mestre.cjs');
const {agent,guide,needsDocument}=require('./paginas.cjs');
const automatic=(message,extra={})=>({agent:'Automático',message,...extra});

for(const message of [
  'Quero uma página de infoproduto.',
  'Mestre, cria a página do meu e-book com prévia e preço.',
  'Faça uma página pra vender minha planilha de gastos.',
  'Monte uma página de vendas. Sem quiz, VSL ou cadastro.',
  'Página de vendas sem VSL, quiz ou formulário.',
  'Uma página de infoproduto para o kit de planilhas. Diga qual idioma usaria. Não escreva a página nem publique.',
  'Crie uma página para o curso online. Escreva três títulos e escolha o melhor para a abertura.',
  'Meu infoproduto é um e-book, quero uma página de vendas, mostre a imagem e o preço.',
  'Implemente uma página responsiva para o kit de modelos editáveis em HTML.',
  'Cria em espanhol uma página de infoproduto para os Estados Unidos.',
  'Escreva a copy completa da página de vendas do meu curso online.',
  'Quero um site para vender meu curso online.',
  'Crie uma página pra planilha. Não quero vídeo, VSL ou quiz.',
  'Quero o HTML responsivo da página do meu infoproduto.',
  'Uma página de vendas para vender a planilha de despesas. Quero ver a primeira dobra, faça o preço bem visível e a chamada cedo.',
  'Faça uma LP para meus materiais digitais para imprimir.',
  'Faça uma página para o guia em PDF, com uma prévia, fotos e CTA.',
  'Faça uma página para o meu curso online de vendas pelo Instagram sem quiz nem VSL.'
]){
  test('Mestre · '+message,()=>{
    const input=automatic(message);
    assert.equal(needsRouting(input),false);
    const tasks=plan(input).tasks;
    assert.deepEqual(tasks.map(t=>t.agent),[agent]);
    assert.equal(tasks[0].command,message);
    assert.equal(tasks[0].search,false);
    assert.equal(tasks[0].generateImage,false);
    assert.ok(instructions({task:tasks[0]}).includes(guide));
  });
}

test('Página de vendas · guia fixo, contexto separado, escopo e referências',()=>{
  const task=plan(automatic('Monte a página do produto em anexo.',{agent})).tasks[0];
  const prompt=instructions({task,context:{files:[{name:'material.txt',text:'Meu kit de modelos editáveis.'}]}});
  assert.ok(prompt.indexOf(guide)<prompt.indexOf('Dados de referência em JSON'));
  for(const fragment of ['três opções curtas de título','duas referências','sem quiz, sem VSL e sem cadastro',
    'coluna central','uma coluna','até três materiais','variante regional','versões reais',
    'Nunca converta preços','checkout confirmado','sem concluir pagamentos','Não publique','mercadorias físicas',
    'depoimentos autênticos e autorizados','Minha Lúdica','Pack Obra Sem Sobra','Kit Engenharia e Construção',
    'Alex Wetler','Obra sem Sustos','Smart Obra','Ello','Rafa Planilhas'])assert.ok(guide.includes(fragment),fragment);
  assert.doesNotMatch(guide,/R\$\s*47|aguarde o produto|apenas que você estude|não altere nenhum projeto/i);
});

test('Moeda Forte · o modelo complementa o padrão e funciona sem navegar nem ligar a ferramenta de imagens',()=>{
  for(const message of [
    'Crie uma página no modelo Método Moeda Forte.',
    'Crie uma página no modelo de Moeda Forte.',
    'Monte uma página no estilo PVC en la Práctica.',
    'Crie uma oferta no modelo Moeda Forte.',
    'Crie uma página de vendas para a coleção de guias de culinária.'
  ]){
    const input=automatic(message);
    assert.equal(needsRouting(input),false,message);
    const tasks=plan(input).tasks;
    assert.deepEqual(tasks.map(t=>[t.agent,t.generateImage,t.search]),[[agent,false,false]],message);
    assert.equal(needsDocument(normalize(message),false),true,message);
    const prompt=instructions({task:tasks[0]});
    for(const text of ['Pequenos Semeadores','https://metodomoedaforte.site/pvc/','galeria de amostras distintas',
      'resultado em uso','Reutilize a imagem do conjunto na oferta','Não invente módulos'])assert.ok(prompt.includes(text),text);
    assert.doesNotMatch(prompt,/fbclid|500 proyectos|US\$9,99/);
  }
});

test('Coleções · cada especialista contribui para a mesma oferta sem importar fatos do exemplo',()=>{
  const {pattern,collectionBrief}=require('./paginas.cjs');
  for(const [name,expected] of [
    ['Copy',/problema.*ação.*resultado observável/],
    ['Design',/camadas.*amostra aberta.*Cada bônus precisa de uma composição própria/],
    ['UI/UX Pro Max',/#por-dentro.*ampliação.*teclado.*movimento reduzido/],
    ['Revisão',/mesma arte.*cada bônus.*sem comprovação.*compra desativada/],
    [agent,/mesma arte.*#oferta.*#experimente.*detalhe funcional/]
  ]){
    const brief=collectionBrief(name);
    assert.match(brief,expected);
    assert.doesNotMatch(brief,/Horta na Janela|Pequenos Semeadores|500 proyectos|US\$|R\$|https?:/);
  }
  assert.equal(collectionBrief('Social Media'),'');
  assert.match(pattern,/botão abaixo da imagem leva a #por-dentro/);
  assert.match(pattern,/três fichas e dois bônus.*cinco peças/);
  assert.match(pattern,/mesma arte do conjunto.*benefício.*bônus separadamente/);
  assert.match(guide,/Sem preço confirmado, omita o valor.*simulação.*compra desativada/);
  assert.match(guide,/Nas coleções, posicione antes dos bônus/);
});

test('Coleções · grafia aprovada, legibilidade e fidelidade das fichas até a revisão final',()=>{
  const {collectionBrief}=require('./paginas.cjs');
  for(const name of ['Copy','Design','UI/UX Pro Max',agent,'Revisão']){
    const brief=collectionBrief(name);
    assert.match(brief,/grafia exata do nome aprovado.*acentos.*capas.*oferta/,name);
    assert.doesNotMatch(brief,/19[,.]90/,name);
    if(['UI/UX Pro Max',agent,'Revisão'].includes(name)){
      assert.match(brief,/Impact.*condensadas.*peso regular.*sem peso sintético 900.*letter-spacing negativo.*-webkit-text-stroke/,name);
      assert.match(brief,/celular.*computador.*vírgula.*centavos.*nítidos.*fonte alternativa/,name);
    }
    if(['Design',agent,'Revisão'].includes(name)){
      assert.match(brief,/tabelas e listas.*marcações.*textos completos.*originais autorizadas/,name);
      assert.match(brief,/livre de exemplos gerados.*ficha original.*img posicionado por CSS.*sem recortar conteúdo/,name);
    }
  }
});

test('Moeda Forte · vários mockups integram a página, com ou sem geração de arquivos',()=>{
  for(const [message,art,html] of [
    ['Crie uma página com vários mockups.',true,true],
    ['Crie a página da minha oferta com vários mockups.',true,true],
    ['Crie uma página com diversos mockups e não use gerador de imagens.',false,true],
    ['Crie uma página de vendas e gere vários mockups para os módulos.',true,true],
    ['Crie uma página com diversos mockups em HTML e CSS.',false,true],
    ['Crie uma página de vendas com vários mockups anexados.',false,true],
    ['Crie uma página no modelo Moeda Forte sem imagens.',false,true],
    ['Crie uma página no modelo Moeda Forte. Sem HTML.',false,false],
    ['Faça uma página com vários mockups. Entregue somente o texto.',false,false],
    ['Agora use o modelo Moeda Forte.',false,false],
    ['Agora coloca vários mockups.',true,false]
  ]){
    const tasks=plan(automatic(message,{lastAgent:message.startsWith('Agora')?agent:undefined})).tasks;
    assert.deepEqual(tasks.map(t=>[t.agent,t.generateImage]),[[agent,art]],message);
    assert.equal(needsDocument(normalize(message),false),html,message);
    if(art)assert.match(instructions({task:tasks[0]}),/amostras internas, dos resultados em uso e dos bônus/);
  }
  const separate=plan(automatic('Faça uma página de vendas de um kit e gere vários mockups separados para anúncios.'));
  assert.deepEqual(separate.tasks.map(t=>[t.agent,t.generateImage]),[[agent,false],['Design',true]]);
  assert.doesNotMatch(instructions({task:separate.tasks[1]}),/Método Moeda Forte/);
});

test('Moeda Forte · kits mostram o carrossel na página, com leitura manual e movimento reduzido',()=>{
  const [task]=plan(automatic('Crie a página de vendas do kit digital Horta na Janela.')).tasks;
  const prompt=instructions({task});
  assert.equal(task.agent,agent);
  assert.equal(task.generateImage,false);
  for(const text of ['Pequenos Semeadores','#por-dentro','antes de #experimente','legenda curta sob cada peça',
    'duas sequências iguais','aria-hidden="true"','translateX(-50%)','linear infinite',
    'animation-play-state:paused',':hover',':focus-within',':active','sem controles visíveis de movimento',
    'Não reserve espaço para esses controles abaixo da faixa','enquanto uma amostra estiver ampliada',
    'prefers-reduced-motion: reduce','rolagem manual horizontal','links internos','sem botões de compra'])
    assert.ok(prompt.includes(text),text);
  assert.doesNotMatch(prompt,/details\[open\]|pausar movimento|retomar movimento/i);
  for(const name of ['Copy','Design','Revisão','Desenvolvimento']){
    const prompt=instructions({task:{agent:name,command:'Ajuste o carrossel de mockups da página de vendas.'}});
    assert.match(prompt,/#por-dentro.*carrossel horizontal contínuo/);
  }
});

test('Automático · editar a faixa de mockups é tarefa da página sem encomendar imagens novas',()=>{
  for(const message of [
    'quro uma secao de mockups passando assim, sabe? igual ao da referencia que te mandei',
    'Adicione um carrossel de mockups.',
    'Coloque o carrossel com os mockups do produto.',
    'Quero que os mockups passem sozinhos.',
    'Adicione os mockups num carrossel.',
    'Reaproveite as fichas em uma galeria.',
    'Coloque um carrossel dos entregáveis com legenda abaixo das fichas.'
  ]){
    const input=automatic(message,{lastAgent:agent,hasImages:true});
    assert.equal(needsRouting(input),false,message);
    const tasks=plan(input).tasks;
    assert.deepEqual(tasks.map(t=>[t.agent,t.generateImage,t.search]),[[agent,false,false]],message);
    assert.equal(needsDocument(normalize(message),false),true,message);
  }
  for(const message of ['Quero só a seção de mockups passando.','Adicione um carrossel de mockups sem HTML.',
    'Explique como criar uma galeria de mockups.'])assert.equal(needsDocument(normalize(message),false),false,message);
});

test('Automático · a faixa faz parte da página e o carrossel social continua independente',()=>{
  for(const message of [
    'Crie uma página com carrossel de mockups.',
    'Crie uma página de vendas e um carrossel de mockups.',
    'Crie uma página de vendas e faça um carrossel com os mockups do produto.',
    'Crie uma página com uma seção de mockups passando.'
  ]){
    assert.deepEqual(plan(automatic(message)).tasks.map(t=>[t.agent,t.generateImage]),[[agent,false]],message);
    assert.equal(needsDocument(normalize(message),false),true,message);
  }
  const split=plan(automatic('Crie uma página de vendas e faça um carrossel para o Instagram.'));
  assert.deepEqual(split.tasks.map(t=>t.agent),[agent,'Social Media']);
  const [review]=plan(automatic('Analise a seção de mockups da página.',{lastAgent:agent})).tasks;
  assert.equal(review.agent,'Revisão');
  assert.match(instructions({task:review}),/#por-dentro/);
  for(const message of ['Faça um carrossel de mockups para o Instagram.','Crie um mockup separado para o carrossel da página.',
    'Quero a copy dos mockups do carrossel.']){
    const tasks=plan(automatic(message,{lastAgent:agent})).tasks;
    assert.ok(!tasks.some(t=>t.agent===agent),message);
    for(const task of tasks)assert.doesNotMatch(instructions({task}),/#por-dentro/);
  }
});

test('Página de vendas · revisão preserva autoria mesmo com título ou CTA',()=>{
  for(const message of ['Mude só o título e o botão.', 'Agora em espanhol para o México.', 'Adapte para Portugal.', 'Agora encurte o título.', 'Coloque o botão acima da prévia.',
    'O preço é R$ 27,00.', 'O checkout é https://example.com/kit','Use a segunda opção de título.']){
    assert.deepEqual(plan(automatic(message,{lastAgent:agent})).tasks.map(t=>t.agent),[agent],message);
  }
});

test('Mestre · preserva pedidos separados e a escolha explícita de especialista',()=>{
  for(const [message,names,extra] of [
    ['Monte uma página para minha planilha e uma legenda separada para o Instagram.',[agent,'Copy']],
    ['Faça uma página de vendas do meu curso e crie uma VSL separada.',[agent,'VSL']],
    ['Faça uma legenda para a página de vendas do meu e-book.',['Copy']],
    ['Crie um banner para a página da minha planilha.', ['Design']],
    ['Crie um quiz para vender um curso online.', ['Quiz']],
    ['Implemente uma API para o meu curso online.', ['Desenvolvimento']],
    ['Crie uma página de vendas de um e-book.', ['Copy'],{agent:'Copy'}],
    ['Mude o título do banner.', ['Copy'],{lastAgent:agent}],
    ['Crie uma página de vendas para a camisa de linho.', [agent]]
  ]){
    const tasks=plan(automatic(message,extra)).tasks;
    assert.deepEqual(tasks.map(t=>t.agent),names,message);
    for(const task of tasks)if(task.agent!==agent)assert.ok(!instructions({task}).includes(guide));
  }
});

test('Página completa · compõe o produto e cada bônus no próprio HTML por padrão',()=>{
  const [task]=plan(automatic('Crie a página de vendas do meu kit digital para imprimir.')).tasks;
  const prompt=instructions({task});
  assert.equal(task.generateImage,false);
  for(const fragment of ['mockup próprio para cada bônus','Sem bônus confirmados','HTML, CSS e SVG embutido',
    'Só represente um livro quando o produto for um livro','composição distinta por bônus','nomes e quantidades',
    'só texto, análise','Preserve o mesmo produto'])assert.ok(prompt.includes(fragment),fragment);
});

test('Página com mockups · sinaliza um arquivo ausente sem repetir a foto do produto',()=>{
  const {bindMockups}=require('./paginas.cjs');
  const html=bindMockups('<img src="orbita-mockup-1"><img src="orbita-mockup-2">',['foto.png']);
  assert.equal(html.split('foto.png').length,2);
  assert.match(html,/Prévia incompleta.*mockup 2/);
});

test('A prévia estática preserva o kit da abertura na oferta e os desenhos de cada ficha',()=>{
  const {pageDocument}=require('./remodelador.cjs');
  const source='<html><body><svg><g id="kit"><rect id="ficha" width="80"/><g><use href="#ficha" x="90"/></g></g></svg>'+
    '<section id="oferta"><svg><use xlink:href="#kit" transform="scale(2)"></use></svg></section></body></html>';
  const html=pageDocument(source,[]);
  assert.doesNotMatch(html,/<use\b/);
  assert.equal(html.match(/<rect\b/g).length,4);
  assert.equal(html.match(/id="ficha"/g).length,1);
  assert.match(html,/#?oferta.*scale\(2\).*translate\(90 0\)/);
  assert.equal(pageDocument(html,[]),html);
  for(const ref of ['https://example.org/img.svg','data:image/png;base64,AA==','#ausente','#kit'])
    assert.equal(pageDocument(source.replace('href="#ficha"','href="'+ref+'"'),[]),'',ref);
});

test('Página com mockups · mantém a arte na mesma entrega e reconhece a transcrição de voz',()=>{
  for(const message of [
    'Crie uma página de vendas do kit digital e faça um mockup do produto e outro para cada bônus.',
    'Crie uma página do infoproduto e gere as imagens dos bônus.',
    'Quero a página de vendas com mockups do kit e de cada bônus, sem quiz nem VSL. Não publique.',
    'Crie uma página de vendas para o kit. Gere arquivos de imagem para os mockups do produto e dos bônus.',
    'Agora adicione os mockups de cada bônus.',
    'Pronto, agora coloca os smoke caps do produto e dos bônus na página.'
  ]){
    const tasks=plan(automatic(message,{lastAgent:agent})).tasks;
    assert.deepEqual(tasks.map(t=>t.agent),[agent],message);
    assert.equal(tasks[0].generateImage,true,message);
    const prompt=instructions({task:tasks[0]});
    assert.match(prompt,/src="orbita-mockup-1"/);
    assert.doesNotMatch(prompt,/banner de loja|Não acione ferramentas de imagem/);
  }
});

test('Página com mockups · consulta, citações, limitações e reutilização não geram imagens',()=>{
  for(const message of [
    'Faça a página de vendas do kit com mockups. Entregue apenas o texto.',
    'Me diga como criar uma página de vendas do kit de planilhas com mockups do produto e dos bônus.',
    'Quero a página de vendas com mockups em HTML e CSS puro.',
    'Faça uma página de vendas para o kit com os mockups anexados.',
    'Crie uma página de vendas com mockups, sem gerar imagens.',
    'Quero a página do curso online com mockups. Não gere os arquivos.',
    'Crie a página de vendas do kit com o título “Crie mockups do produto”.',
    'Quero uma página do curso online. Explique como faria os mockups de cada bônus.'
  ]){
    const tasks=plan(automatic(message)).tasks;
    assert.deepEqual(tasks.map(t=>t.agent),[agent],message);
    assert.equal(tasks[0].generateImage,false,message);
  }
  assert.deepEqual(plan(automatic('Crie uma página de vendas para um curso online e crie um quiz com mockups de cada bônus.')).tasks.map(t=>t.agent),[agent,'Quiz']);
  assert.deepEqual(plan(automatic('Faça a página do infoproduto e crie um mockup separado para um anúncio.')).tasks.map(t=>t.agent),[agent,'Design']);
});

test('Design · distingue uma encomenda de mockup com direção de arte de uma consulta',()=>{
  for(const message of [
    'Crie a imagem principal do kit Pequenos Semeadores. Mockup fotográfico impecável em paisagem 3:2. Uma direção de arte de editora infantil.',
    'Gere o mockup do kit com direção de arte editorial.'
  ]){
    const [task]=plan(automatic(message,{lastAgent:agent})).tasks;
    assert.equal(task.agent,'Design',message);
    assert.equal(task.generateImage,true,message);
  }
  for(const message of [
    'Não crie mockups da página de vendas do meu infoproduto.',
    'Crie uma direção de arte para o mockup do meu kit.',
    'Crie o mockup do meu kit. Apenas a direção de arte.',
    'Quero só uma ideia para o mockup de bônus.',
    'Monte um briefing do mockup fotográfico da planilha.'
  ])assert.equal(plan(automatic(message,{agent:'Design'})).tasks[0].generateImage,false,message);
});

test('Modelo aprovado · preço na oferta, bônus antes de avaliações e sem valores herdados',()=>{
  const {pattern}=require('./paginas.cjs');
  for(const message of ['Crie uma página de vendas para a camisa de linho.','Monte a página de vendas de um curso.','Agora crie uma oferta no modelo Pequenos Semeadores.']){
    const tasks=plan(automatic(message)).tasks;
    assert.deepEqual(tasks.map(t=>t.agent),[agent],message);
    const prompt=instructions({task:tasks[0]});
    assert.ok(prompt.includes(pattern));
    assert.match(pattern,/abaixo da imagem para #oferta.*#experimente.*conteúdo.*#bonus.*#avaliacoes.*#oferta.*preço total.*dúvidas/);
    assert.match(pattern,/sem preço, nota sob o botão/);
    assert.match(pattern,/preço, moeda e checkout confirmados/);
    assert.doesNotMatch(prompt,/19,90|Jogo da memória da arca|Cartões de conversa em família|imagem horizontal do conjunto, preço total/);
  }
});

test('Mestre · corrige somente a seção esquecida com o especialista anterior',()=>{
  for(const message of ['faltou a secao de bonus.', 'e voce também esqueceu de colocar os reviews, avaliacoes sabe','faltou a seção da oferta','Esqueceu a oferta da página','Só ficou faltando a parte da oferta, coloca por 19,90.','Remova as avaliações.']){
    const tasks=plan(automatic(message,{lastAgent:agent})).tasks;
    assert.deepEqual(tasks.map(t=>[t.agent,t.generateImage]),[[agent,false]],message);
  }
  for(const message of ['Faltou um banner na seção de bônus.','Faltou a legenda do anúncio.', 'Crie os bônus de um quiz.'])
    assert.ok(!plan(automatic(message,{lastAgent:agent})).tasks.some(t=>t.agent===agent),message);
});

test('Modelo aprovado · colaboradores recebem a estrutura apenas ao trabalhar na página',()=>{
  const {pattern}=require('./paginas.cjs');
  for(const name of ['Copy','Design','Revisão','Desenvolvimento','Produto e oferta','Temas Shopify','Marca']){
    const task={agent:name,command:'Ajuste a abertura da página de vendas.'};
    assert.ok(instructions({task}).includes(pattern),name);
    assert.ok(!instructions({task:{...task,focus:'Prepare um banner separado.'}}).includes(pattern));
  }
  for(const message of ['Faça uma legenda para a página de vendas do meu e-book.','Crie um banner para a página de vendas da minha planilha.','Crie um quiz para vender um curso online.']){
    for(const task of plan(automatic(message)).tasks)assert.ok(!instructions({task}).includes(pattern),message);
  }
});

test('Página de vendas · dobras móveis e detalhes de entrega nas dúvidas',()=>{
  const {pattern}=require('./paginas.cjs');
  for(const segment of ['Monte a página de vendas de um kit digital.', 'Crie uma página de vendas para tênis de corrida.']){
    const task=plan(automatic(segment)).tasks[0];
    const prompt=instructions({task});
    assert.ok(prompt.includes(pattern));
    assert.match(pattern,/uma ideia por dobra/);
    assert.match(pattern,/blocos curtos na altura do conteúdo/);
    assert.match(pattern,/sob nenhum botão, inclusive o de compra/);
    assert.match(prompt,/Encerre o painel no botão de compra/);
    assert.match(prompt,/rolagem livre/);
    assert.match(prompt,/perguntas frequentes/);
  }
});

test('Infoprodutos · autoria no fim e sem material herdado da demonstração',()=>{
  for(const message of ['Crie uma página de info produto para o meu kit de cultivo.', 'Monte uma página para o meu curso de cerâmica.']){
    const [task]=plan(automatic(message)).tasks;
    assert.equal(task.agent,agent);
    const prompt=instructions({task});
    assert.match(prompt,/#bonus.*#avaliacoes.*#oferta.*dúvidas.*#autora/);
    assert.match(prompt,/omita a seção até confirmar/);
    assert.match(prompt,/Sem foto, use apenas texto/);
    assert.match(prompt,/sem botões extras de reinício e impressão/);
    assert.doesNotMatch(prompt,/Lia Figueira|19,90|1694400259465|RETRATO_LOCAL|permita recomeçar/);
  }
  assert.match(instructions({task:{agent:'Copy',command:'Ajuste a página de info produto.'}}),/#autora/);
});

test('Mestre · a foto da autoria é uma revisão da página, uma encomenda de arte continua com Design',()=>{
  const opts={lastAgent:agent,hasImages:true};
  for(const message of ['Pronto, lá no final coloca a autora.', 'Essa é a autora', 'Troque a foto da autora', 'O nome da autora é Clara.', 'Coloque a parte da autora.', 'Inclua o autor no final.', 'A foto do autor é esta.', 'Faltou a seção do expert.']){
    const input=automatic(message,opts);
    assert.equal(needsRouting(input),false,message);
    assert.deepEqual(plan(input).tasks.map(t=>[t.agent,t.generateImage]),[[agent,false]],message);
  }
  for(const message of ['Crie uma foto da autora.', 'Crie um banner com a foto da autora.','Coloque a foto da autora no banner.'])
    assert.deepEqual(plan(automatic(message,opts)).tasks.map(t=>t.agent),['Design'],message);
  assert.equal(plan(automatic('Troque a foto da autora.',{...opts,agent:'Design'})).tasks[0].agent,'Design');
});

test('Vínculo de anexo · mantém imagens de referência fora da entrega',()=>{
  const {bindAttachments}=require('./paginas.cjs');
  const used=[];
  const text=bindAttachments('<img alt="Foto" src="orbita-anexo-2"><img data-src="orbita-anexo-1"><img src="orbita-anexo-3">',['ref','retrato'],v=>{used.push(v);return 'foto.jpeg'});
  assert.deepEqual(used,['retrato']);
  assert.match(text,/src="foto.jpeg"/);
  assert.match(text,/Prévia incompleta.*anexadas 3/);
});

test('Mestre · calendário de uso do produto continua na página, agenda de posts vai ao Social Media',()=>{
  for (const message of [
    'Crie a página de vendas completa do kit digital, de Júlia Prado. São 4 fichas de cuidados e um calendário de regas de bônus.',
    'Crie uma página de vendas do kit, de Júlia Prado. Acompanha calendário de regas.',
    'Crie uma página de vendas para o kit digital. São quatro fichas e um calendário de estudos de bônus.'
  ]) assert.deepEqual(plan(automatic(message)).tasks.map(t=>t.agent),[agent],message);
  for(const message of [
    'Crie uma página de vendas para o kit de fichas e um calendário de posts para o Instagram.',
    'Crie uma página de vendas do kit, de Júlia Prado. O bônus é um calendário de regas. Prepare um calendário de posts para o Instagram.'
  ])assert.deepEqual(plan(automatic(message)).tasks.map(t=>t.agent),[agent,'Social Media'],message);
  assert.deepEqual(plan(automatic('Crie a página de vendas do kit e dê uma legenda de divulgação.')).tasks.map(t=>t.agent),[agent,'Copy']);
});
