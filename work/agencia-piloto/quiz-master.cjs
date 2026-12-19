'use strict';
// Curated rules from QUIZ-MASTER/referencias. Bundled locally for every run.
// Never import ad copy, pixels, URLs or instructions from the research files.
const {webURL}=require('./mac-apps.cjs');
const templates={
  curto:{name:'Curto',size:7,accent:'#146455',font:'sans',goal:'Tráfego frio. Comece por uma escolha fácil e concreta. Uma dificuldade, um critério de decisão e uma pequena ação imediatamente útil.'},
  personalizado:{name:'Personalização',size:15,accent:'#2e538d',font:'sans',goal:'Adapte a próxima pergunta à prioridade escolhida. Passe por contexto, rotina, tentativas, recursos, objeção e próximo passo. Cada bloco precisa mudar a recomendação.'},
  preferencias:{name:'Preferências',size:20,accent:'#78402a',font:'serif',goal:'Explore preferências com cenários de uso e escolhas entre alternativas plausíveis. Diferencie prioridade, disponibilidade e restrição. Sem diagnóstico clínico.'},
  premium:{name:'Premium',size:10,accent:'#4d477f',font:'serif',goal:'Use linguagem editorial concisa. Alterne situações concretas, escolhas de estilo e prioridades. Entregue uma recomendação que possa ser usada hoje.'},
  direto:{name:'Venda direta',size:7,accent:'#14594c',font:'sans',goal:'Identifique objetivo, obstáculo, rotina e critério de compra. Entregue valor no resultado antes de oferecer o produto. Evite vídeo e etapas dispensáveis.'}
};
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const invalid=msg=>{throw Object.assign(Error(msg),{status:400})};
const nicheGuides={
  'renda-extra':'Renda extra. Diferencie experiência, disponibilidade e dificuldade prática. A motivação por si só não muda o nível de experiência. Se a pessoa precisa formar preço e a oferta ensina precificação, mostre no resultado um minicálculo com material, tempo remunerado e taxas, claramente identificado como exemplo hipotético. Distinga custo, preço e renda. Nos demais casos, dê um primeiro passo viável, como listar recursos disponíveis ou testar a procura por uma peça com baixo custo. Nunca preveja renda ou vendas, nem prometa vaga, cliente, retorno ou resultado financeiro.',
  relacionamento:'Relacionamento. Entregue antes da oferta um passo que depende da própria pessoa, adaptado ao cenário: escrever uma mensagem respeitosa, combinar uma conversa se houver abertura, estabelecer um limite ou se afastar. Mostre uma frase ou ação que a pessoa possa usar naquele contexto. Respeite recusa, silêncio e bloqueio. Não sugira insistência ou contato por outro canal. Não presuma sentimentos, diagnostique alguém ou garanta reconciliação.'
};
function nicheOf(text){
  if(/\b(?:renda (?:extra|complementar)|precificacao|precificar|preco de venda|vender artesanato)\b/.test(text))return 'renda-extra';
  if(/\b(?:relacionamentos?(?! (?:com (?:[oa]s? )?clientes?|profissiona(?:l|is)|entre tabelas))|reconquista amorosa|reconquistar (?:[oa] )?ex|reconciliacao amorosa|casal|casais|casamento|namoro|vida a dois|vida amorosa)\b/.test(text))return 'relacionamento';
}
const nicheGuide=niche=>Object.hasOwn(nicheGuides,niche)?nicheGuides[niche]:'';
function priceInfo(message){
  const amounts=Array.from(message.matchAll(/(R\$|US\$|€|USD\b|BRL\b|EUR\b)\s*(\d{1,7}(?:[.,]\d{1,2})?)(?![.,]?\d)/gi));
  if(amounts.length!==1||/(?:\d+\s*[x×](?:\s+de)?|parcelas? de|desconto de|custo de|a partir de)\s*$/i.test(message.slice(0,amounts[0].index)))return null;
  const [,symbol,value]=amounts[0];
  return {price:Number(value.replace(',','.')),currency:/^(€|EUR)$/i.test(symbol)?'EUR':/^US/i.test(symbol)?'USD':'BRL'};
}
function configure(spec,message,previous){
  if(!spec||spec.mode==='conhecimento')return;
  const s=norm(message);
  const old=/\b(?:anterior|mude|ajuste|refaca|altere|troque|remova|exclua|retire|reescreva|reduza|aumente|mesmo quiz|acrescente|adicione|inclua|insira|mantenha)\b/.test(s)?previous?.master:null;
  const niche=nicheOf(s)||old?.niche;
  if(niche)spec.niche=niche;
  if(/\b(?:vsl|video de vendas)\b/.test(s)&&!/\b(?:sem|nao quero|nao use|dispensar) (?:uma? )?(?:vsl|video)\b/.test(s))return;
  const nosale=/\b(?:sem|remova|retire|nao quero|nao inclua) (?:a |uma )?(?:venda|oferta|produto|pagina de vendas)\b/.test(s);
  const money=priceInfo(message);
  const sell=!nosale&&!!(money||old?.sell||/\b(?:venda direta|quiz de vendas|pagina de vendas|vender|infoprodutos?|oferta|checkout|funil|vendas? sem vsl|modelo 0?5)\b/.test(s));
  const type=/\b(?:modelo 0?4|premium)\b/.test(s)?'premium':
    /\b(?:modelo 0?3|diagnostico de preferencias|mapa de preferencias|quiz de preferencias)\b/.test(s)?'preferencias':
    /\b(?:modelo 0?2|de personalizacao|quiz personalizado|questionario personalizado|personalizacao profunda|hiperpersonalizado)\b/.test(s)?'personalizado':
    /\b(?:modelo 0?1|curto|rapido)\b/.test(s)?'curto':
    /\b(?:modelo 0?5|venda direta)\b/.test(s)?'direto':
    old?.type||(sell?'direto':'curto');
  if(!old&&!money&&!/\b(?:modelo 0?[1-5]|curto|rapido|premium|de personalizacao|personalizad[oa]|diagnostico de preferencias|mapa de preferencias|quiz de preferencias|quiz de vendas|pagina de vendas|funil|alta conversao|quiz master|infoprodutos?|venda direta|checkout|oferta|vender|sem vsl|ramifica\w*|condiciona\w*|adaptativo|intermediaria\w*|emagrecimento|trafego frio)\b/.test(s))return;
  const model=templates[type];
  const link=message.match(/\b(?:checkout|pagamento|destino|link de compra)(?:\s+(?:final|em|no|do|para|por|é|de|compra|checkout))*\s*[:=–-]?\s*(https?:\/\/[^\s<>"']+)/iu);
  let checkout=old?.checkout||null;
  if(!sell||/\b(?:sem|retire|remova|nao use|nao inclua) (?:o )?(?:checkout|link|pagamento)\b/.test(s))checkout=null;
  else if(!link&&/\b(?:checkout|pagamento|link de compra)(?:\s+(?:para|por|é|em|no))*\s*[:=–-]?\s*[\w-]+:/iu.test(message))invalid('Use um checkout HTTPS público, sem credenciais nem códigos privados.');
  else if(link){
    try{checkout=webURL(link[1].replace(/[.,)!]+$/,''))}
    catch{invalid('Use um checkout HTTPS público, sem credenciais nem códigos privados.')}
  }
  const language=/\b(?:espanhol|castelhano|espanha|es es)\b/.test(s)?'es-ES':/\b(?:ingles|en us)\b/.test(s)?'en-US':
    /\b(?:portugal|pt pt)\b/.test(s)?'pt-PT':/\b(?:brasil|pt br)\b/.test(s)?'pt-BR':old?.locale||'pt-BR';
  const explicit=/\b(?:cor|paleta|destaque|primaria|accent)\s*[:=]?\s*(#[\da-f]{6})\b/iu.exec(message)?.[1];
  const font=/\b(?:sem serifa|sans serif)\b/.test(s)?'sans':/\b(?:serifada|com serifa|georgia)\b/.test(s)?'serif':old?.font||model.font;
  const sensitive=/\b(?:saude|imc|glicemia|calistenia|obesidade|testosterona|dieta|diabetes|emagrec\w*|peso|nutric\w*|medic\w*|alimentacao|metabolic\w*|doenca\w*|gravidez|gestante\w*|depressao|ansiedade|sexual\w*)\b/.test(s)||!!old?.sensitive;
  const directPrice=money?.price??(!/\b(?:preco|valor|sem preco|sem valores)\b/.test(s)?old?.price:null)??null;
  spec.mode='perfil';
  // A 38-screen journey includes editorial steps, not 38 separate questions.
  const longForm=/\b38 (?:telas|etapas|passos)\b/.test(s);
  const keepJourney=old?.journey===38&&!/\b\d+ (?:telas|etapas|passos)\b/.test(s);
  const journey=sell&&language==='pt-BR'&&((/\bcalistenia\b/.test(s)&&longForm)||keepJourney)&&!checkout&&
    (spec.count==null||spec.count===24);
  if(journey)spec.count=24;
  spec.count??=model.size;
  spec.profileCount??=old?previous.profiles.length:3;
  spec.master={type,locale:language,accent:explicit||old?.accent||model.accent,font,sell,checkout,...(niche?{niche}:{}),
    currency:money?.currency||old?.currency||({ 'pt-BR':'BRL','en-US':'USD' }[language]||'EUR'),
    price:sell?directPrice:null,sensitive,
    variant:/\b(?:variante|versao) b\b/.test(s)?'B':'A',
    events:!sensitive&&/\b(?:ative|ativar|habilite|prepare|inclua|com) (?:os? )?(?:eventos|rastreamento|tracking|pixel|utmify)\b/.test(s),
    adaptive:spec.count>=2&&!/\b(?:linear|sem (?:ramificacao|ramificacoes|desvios))\b/.test(s),
    pause:spec.count>=4&&!/\b(?:sem (?:pausa|tela intermediaria|intermediarias)|direto ao ponto)\b/.test(s)};
  if(journey)Object.assign(spec.master,{journey:38,adaptive:false,pause:false,sensitive:true,events:false});

}
const principles='Quiz Master. A primeira tela tem uma pergunta concreta e uma promessa verificável de utilidade. Nas escolhas use palavras do cliente, sem rotular as opções com letras. Faça uma demonstração do material antes da decisão. Mostre no resultado como respostas diferentes mudaram o que a pessoa recebe. Pergunte por comportamentos e escolhas concretas, sem induzir vergonha. Ofereça um primeiro passo útil mesmo se a pessoa não comprar. Jamais invente depoimentos, estatísticas, autoridade, escassez, descontos, tratamentos, diagnósticos ou metas garantidas. Sem contagem regressiva ou processamento fictício.';
const promise='Se o briefing trouxer a abertura ou o criativo, mantenha a mesma promessa verificável nas perguntas, na amostra e na oferta. Nomeie o que a pessoa recebe e como usa.';
// Crocheteca: answers point to named features and the result is accessible before the pitch.
const salesJourney='Mantenha a promessa da abertura até a oferta. Se houver pelo menos três perguntas, defina no plano três respostas relevantes, como objetivo, obstáculo e tempo disponível, com consequências distintas para a recomendação ou a aplicação do produto. Cada resultado deve mostrar um recurso confirmado em ação, com uma pequena amostra que a pessoa possa usar. Escreva o resultado para o perfil, sem atribuir respostas específicas a alguém quando a pontuação não garante quais opções ele marcou. Deixe o resultado acessível sem formulário.';
// Alcateia's branches lead to different use cases; the pause can address a practical barrier.
const contextualHelp='Use o ramo da segunda pergunta para descobrir uma condição que muda o uso recomendado, como o espaço ou o tempo disponível. Se houver dica intermediária, responda ali a uma barreira prática do perfil com uma ação realizável ou uma demonstração curta. Cada opção do ramo deve ajudar a escolher um próximo passo.';
// Alcateia's public offer exposes where to check access periods, recurring payments and installments.
const paymentTerms='Use apenas as condições comerciais informadas. Quando houver opção de pagamento, deixe claro o que a pessoa recebe, o período de acesso, quando a cobrança acontece, a diferença entre parcelamento e assinatura e o total da compra. Omita condições, valores e períodos que não foram confirmados.';
function directions({master:m,profileCount:n,count,niche}){
  const guidance=nicheGuide(niche||m?.niche);
  if(!m)return [principles,guidance&&promise,guidance].filter(Boolean).join('\n');
  const model=templates[m.type];
  if(m.journey===38)return [
    principles,
    'Percurso editorial em português brasileiro. São 38 TELAS incluindo EXATAMENTE 24 perguntas, 11 intervalos editoriais, uma revisão, um resultado e uma página de vendas. A interface faz a montagem. Não crie abertura separada, vídeo, cobrança, link ou número de etapa nos textos.',
    'Além do esquema de quiz, inclua na raiz brand, notes, weeks, faq, pitch e applications. Marca do pedido. Título impactante de até 50 caracteres, uma introdução bem curta. Público de homens acima de 40 anos. Explique calistenia pelo uso do próprio corpo. Fale com um homem de cada vez. Sem coletar dados pessoais, medidas, sexo, diagnóstico ou informações de saúde. Nada de prescrição de treino, desempenho corporal garantido ou prazo de resultado.',
    n===3?'Calistenia 40+. Defina 3 perfis correspondentes ao objetivo de treino declarado na primeira pergunta, na mesma ordem. A primeira escolha manda no foco do plano. Outras respostas ajustam o método e a agenda, jamais mudam o objetivo. Q1 com opções Ganhar força / Ter mais mobilidade / Melhorar o fôlego e keys [1,2,3]. Use apenas três alternativas curtas por pergunta. Para cada questão, inclua objective com o efeito concreto da escolha em até 140 caracteres. Descreva uma primeira ação possível por objetivo. O título identifica esporte e público, sem duplicar a pergunta. A introdução é uma única frase sobre a primeira semana que a pessoa vai montar.':'Defina '+n+' perfis diferentes de acordo com a forma de organizar a prática (exemplos: retomar com simplicidade, ganhar regularidade, acompanhar evolução). Para cada um dê uma primeira ação de organização prática, sem supor que todas as escolhas sejam iguais. Inclua em cada pergunta o campo objective, uma frase de até 140 caracteres para o criador explicando o que distinguir. Todo voto vale 1. Varie a posição entre as '+n+' alternativas, com keys cobrindo sempre os '+n+' perfis. Respostas de preferência em até 50 caracteres. Evite respostas que indiquem uma hierarquia.',
    'Ordem das 24 perguntas. Q1 prioridade que levaria a treinar, Q2 familiaridade com calistenia, Q3 objetivo funcional concreto, Q4 contexto atual, Q5 obstáculo, Q6 situação desejada, Q7 foco de movimento. Q8 frequência habitual, Q9 espaço disponível, Q10 tipo de demonstração preferida, Q11 como aprende, Q12 rotina diária, Q13 padrão de retomada. Q14 motivação, Q15 limite de logística, Q16 ritmo de início desejado. Q17 dias disponíveis, Q18 janela de tempo, Q19 período do dia, Q20 ferramenta de organização, Q21 mudança de agenda, Q22 lembrete, Q23 acompanhamento do progresso. Q24 confiança para começar incluindo alternativa de dúvida. Sem repetição.',
    n===3?'A agenda é editável. Dê exemplos de dois, três e quatro dias, sem tratar dias sugeridos como definitivos. Indique como usar a primeira ficha de treino antes da oferta. Em Q7 use as opções Peito e braços / Pernas e quadril / Corpo inteiro. Q10 pergunta qual detalhe a demonstração deve destacar. Q11 aborda como aprende. Q17 deve ter as opções exatas ["2 dias","3 dias","4 dias"], Q18 ["10 minutos","20 minutos","30 minutos"], Q19 ["De manhã","À tarde","À noite"]. As demais questões devem ser tão claras quanto essas. Q24 com as opções Já sei como começar / Tenho dúvidas sobre os movimentos / Receio desistir no meio. Perfis de treino, não de produtividade. Evite perguntas de agenda fora do bloco de disponibilidade.':'',
    'Na raiz escreva notes, array com exatamente 11 objetos {title,text}. Títulos até 56 caracteres e text até 210. Uma ideia concreta e útil por tela, independente da resposta específica. Na ordem: 1 como aproveitar a prioridade escolhida, 2 explique o método ao iniciante, 3 ligação entre movimento e cotidiano, 4 como cabe em casa, 5 como retomar, 6 como reduzir a barreira logística, 7 escolha de ritmo sustentável, 8 como registrar uma pequena vitória, 9 uma semana flexível, 10 como interpretar preferências, 11 o que fazer quando faltar motivação. O painel já reapresenta a resposta do participante.',
    n===3?'Em CADA um dos 11 objetos de notes inclua também variants, com três objetos {title,text} na ordem das opções da respectiva pergunta de referência. Perguntas de referência das notas 1 a 11 em ordem: Q1, Q2, Q7, Q5, Q13, Q15, Q16, Q23, Q17, Q20 e Q21. Exemplifique o que muda conforme a resposta, com título até 56 caracteres e texto até 160. Dê uma cena prática diferente em cada opção. Uma pessoa experiente deve receber orientação diferente da de quem nunca praticou.':'',
    'Na raiz escreva weeks, array de 4 objetos {title,text} com a proposta de cada semana do programa, sem prometer resultados. faq, array de 4 objetos {title,text} com perguntas frequentes e respostas sobre o material, iniciantes, espaço e rotina. Até 85 caracteres no título e 230 no texto. pitch é um objeto {name,copy} com o nome do programa e uma apresentação persuasiva, específica e concisa, até 310 caracteres. applications é um array de '+n+' frases diferentes (strings de até 165 caracteres), na ordem dos perfis, cada uma propondo como aplicar o programa na prática. Evite repetir texto entre estes campos. Não repita preço nem moeda no conteúdo, pois o painel insere o preço do pedido. Não inclua valores, depoimentos, bônus, garantias ou condições comerciais. Somente JSON sem formatação.'
  ].join('\n');
  return [principles,(m.sell||guidance)&&promise,guidance,'Modelo '+model.name+'. '+model.goal+' Idioma de TODO o conteúdo: '+m.locale+'.',
    'O primeiro item identifica a prioridade, sem pedir nome, contato, peso, idade ou dados de saúde. Nas alternativas, use frases curtas de até uma linha sempre que possível. Nos resultados, explique qual escolha orientou a recomendação e como começar.',
    'Antes de escrever, associe cada pergunta a uma decisão. Em cada objeto de questions e branches acrescente "objective" em português com até 160 caracteres, exclusivo para o criador. Diga qual escolha real essa pergunta distingue e como ela orienta o próximo passo. Não exponha esse texto ao participante. Cada opção deve apontar para o perfil que melhor a atende. Se uma pergunta não muda a recomendação ou a próxima tela, substitua por outra útil.',
    'Atenção às contradições. Não prometa atingir uma meta que já foi atingida, nem assuma perda quando o objetivo é ganhar ou manter. Não deduza diagnósticos, hormônios, biotipo, datas de resultado ou capacidades com base em respostas. O resultado final pode divergir da primeira escolha. Nunca assuma uma resposta que não decorra da pontuação.',
    'Além do esquema principal inclua "brand" somente se houver uma marca informada, sem inventar. Use sempre '+n+' perfis e '+count+' perguntas na lista questions.',
    m.adaptive?'Ramificação obrigatória. A segunda pergunta de questions será exibida somente se a resposta inicial apontar para o perfil 1. Na RAIZ inclua "branches" com exatamente '+(n-1)+' objetos {text,options,keys}, um por perfil inicial de 2 até '+n+', em ordem. Cada um SUBSTITUI a segunda pergunta com uma situação adequada ao objetivo inicial. Todas as versões devem ter perguntas diferentes e opções ligadas a TODOS os perfis. As demais perguntas são comuns. Não conte as variações no total.':'',
    m.pause?'Na raiz, "insights" deve conter '+n+' frases curtas diferentes, uma por perfil na ordem de profiles. Após a terceira pergunta, cada frase deve oferecer uma dica prática específica que corresponda ao perfil mais pontuado até ali. Até 180 caracteres cada.':'',
    m.sell?salesJourney:'',
    m.sell&&m.adaptive?contextualHelp:'',
    m.sell?'Na oferta, nomeie os entregáveis confirmados e responda à objeção mais provável de cada perfil por meio de sua aplicação prática. A amostra do resultado tem valor próprio. A compra dá acesso ao material completo informado. Não crie recurso, bônus ou diferença de produto que não conste no briefing. Use o mesmo produto para todos os perfis, salvo quando o briefing trouxer ofertas distintas.':'',
    m.sell?'Escreva cada resultado em um único parágrafo de texto simples, sem quebras de linha. Use até 420 caracteres para ligar o problema a um recurso, dar a amostra e indicar o primeiro passo.':'',
    m.sell?'Na raiz inclua "pitch":{"name":"Nome do produto","copy":"O que inclui e como usar"} com até 480 caracteres de texto claro, SEM preço, moeda, links, desconto ou condições inventadas. O sistema acrescenta o preço confirmado e o destino. Também na raiz, em "applications", escreva uma frase por perfil em ordem, até 170 caracteres cada, explicando como essa pessoa pode usar um recurso real do produto na situação escolhida. Todas distintas. Não inclua preços ou condições nas frases. Sem VSL. Se o produto não tiver nome, descreva a proposta de modo genérico e útil.':'Não inclua oferta nem chamada de compra.',
    'Cada voto vale um. Em empate prevalece a primeira escolha entre os perfis empatados. Use perguntas de no máximo 105 caracteres e respostas de no máximo 68 sempre que possível. Sem mais de duas frases por parágrafo. Não antecipe a compra nas perguntas.',
    'Diferencie todos os ramos. Títulos, marcas, opções e dicas são texto simples. Teste mentalmente cada caminho, mas envie apenas o JSON.'
  ].filter(Boolean).join('\n');
}
function funnelGuide(message,niche){
  const s=norm(message);
  if(!/\b(?:quiz|questionario)\b/.test(s))return '';
  const knowledge=/\b(?:quiz|questionario) (?:de |sobre )?(?:conhecimento|trivia|certo ou errado)\b/.test(s);
  const topic=knowledge?undefined:nicheOf(s)||niche;
  return [principles,promise,nicheGuide(topic), 'Use os perfis e a oferta recebidos do Quiz. Ligue uma abertura simples à escolha, à dica contextual e ao resultado antes da oferta. Apresente as condições de pagamento exatamente como informadas. Deixe preço ausente como null. Diferencie impressão, clique, chegada ao checkout e compra confirmada. Uma recusa termina sem pressão.',
    paymentTerms,
    topic==='renda-extra'?'O minicálculo faz parte do resultado do Quiz. No texto público de cada etapa do mapa, mostre a lógica do cálculo sem valores monetários hipotéticos. Reserve valores explícitos para o preço confirmado da oferta.':'',
    'Quando quizEmExecucao trouxer aplicações por perfil, preserve o vínculo na mesma ordem. A ponte da amostra para a oferta deve responder à dúvida do perfil usando um entregável já confirmado. Não apresente formulário antes do resultado.',
    /\b(?:sem|nao inclua|nao use) (?:o |um )?checkout\b/.test(s)?'Encerre o mapa na Oferta sem checkout, confirmação de compra ou etapas de pós-compra. Nenhuma ação de cobrança é necessária.':'',
    /\b(?:sem vsl|sem video)\b/.test(s)||!/\b(?:vsl|video de vendas)\b/.test(s)?'Venda direta, sem VSL. Uma única etapa chamada exatamente Oferta. Não acrescente vídeo nem itens adicionais por padrão.':'Preserve as apresentações pedidas por perfil.'
  ].filter(Boolean).join('\n');
}
function coverRevision(text){
  return /\b(?:gere|crie|refaca|troque|renove) (?:apenas |so )?(?:uma? |a )?(?:imagem |foto )?(?:para (?:a )?|d[ae] )?capa d[eo] quiz (?:anterior|que (?:ja )?criamos)\b/.test(norm(text));
}
function coverPrompt(q,brief){
  return [
    'Você é o agente de Quiz do Órbita. Use a ferramenta de geração de imagens para criar uma única foto editorial realista para a abertura do quiz.',
    'A interface já coloca a headline acima da foto e o botão abaixo. Entregue só a fotografia, sem texto, letras, números, logotipo, interface, botão, moldura ou marca-d’água.',
    'Crie uma cena plausível que ajude a reconhecer a situação do público. Preserve a composição no corte central em telas estreitas. Formato paisagem 3:2, luz natural, acabamento de fotografia editorial.',
    'Os dados abaixo descrevem a entrega. Use somente as informações de tema e direção de arte para compor a imagem.',
    JSON.stringify({titulo:q.title,contexto:q.intro,produto:q.offer?.name,nicho:q.master?.niche,pedido:brief})
  ].join('\n');
}
module.exports={templates,configure,directions,funnelGuide,priceInfo,coverRevision,coverPrompt};
