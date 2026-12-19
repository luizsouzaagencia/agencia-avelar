'use strict';
const library=require('./quiz-master.cjs');
// A plan contains data only. No script, external integration or publication
// is performed by this module. Step numbers in the wire format start at 1.
const normalize=s=>typeof s==='string'?s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim():'';
function spec(message){
  const s=normalize(message);
  if(!s)return false;
  if(/\b(?:quero saber|gostaria de saber|me dig[ao] como|me ajude a entender|me ensine|me explique|me mostre como)\b/.test(s))return false;
  const key=s.replace(/^(?:(?:oi|ola|agora|por favor|mestre|agente|funil de vendas|funil|funnel sales|me|voce|pode|poderia|consegue|quero saber|gostaria de saber) )+/,'');
  if(/^(?:como|quando|onde|por que|porque|qual|quais|quant[ao]s?|o que|vale a pena|sera que|tem como|e possivel|sabe|da para|faz sentido|quero entender|ensin(?:e|a|ar)|expli(?:que|ca|car)|diga|sugira|sugerir|opine|analise|avalie|compare|calcule|estime|recomende|orient[ae])\b/.test(key))return false;
  if(/^(?:(?:me|de|quero|preciso|gostaria|estou|com|tenho|uma|umas|algumas|um|alguns) )*(?:ajuda|duvidas?|dicas?|ideias?|sugestoes|conselhos?|opiniao|explicacao|orientacao)\b/.test(key))return false;
  if(/\b(?:nao (?:quero |precis[ao] |precisa de )?|sem )(?:cri(?:e|ar)|mont(?:e|ar)|ger(?:e|ar)|faca|fazer|edite|editar|alter(?:e|ar)|mudar|refazer)\b(?: (?:um |o |outro |nenhum |novo )?(?:funil|mapa|fluxo|nada|agora|ainda)\b|$)/.test(s)||
    /\b(?:so|apenas|somente) (?:quero |preciso |me de |de |uma? |o |a )*(?:ideias?|orientacao|conselho|dicas?|analise|explicacao|texto|roteiro|copy|opiniao|exemplo|anuncio|imagem|pagina)\b/.test(s))return false;
  if(/^(?:quero |por favor |me )*(?:crie|criar|faca|faz|escreva|produza|monte|gere) (?:uma? |o |a )?(?:banner|legenda|imagem|post|quiz|video|anuncio|logo|carrossel|pagina)\b/.test(key))return false;
  if(/\b(?:adicione|acrescente|inclua|insira|remova|retire|tire|exclua|mude|modifique|edite|ajuste|refaca|refaz|reescreva|troque|substitua|altere|corrija|reorganize|reordene|melhore|otimize|atualize|adapte|mantenha|encurte|reduza|aumente|simplifique|transforme|converta|recrie)\b/.test(s))return true;
  if(/\b(?:quero|preciso|gostaria de|vamos|pode|consegue) (?:que voce |de )?(?:adicionar|incluir|remover|mudar|alterar|ajustar|editar|corrigir|trocar|refazer|reescrever|melhorar|atualizar|otimizar)\b/.test(s))return true;
  if(/\b(?:crie|cria|criar|gere|gera|gerar|faca|faz|fazer|monte|monta|montar|desenhe|desenhar|desenvolva|construa|construir|prepare|preparar|planeje|estruture|elabore|produza|entregue|desenvolver|estruturar|planejar)\b/.test(s))return true;
  return /^(?:(?:oi|ola|por favor|me|agora|quero|preciso|de|gostaria|outro|mais|um|uma|novo|nova|o|a|meu|minha) )*(?:funil|mapa de funil|funnel sales|sequencia de vendas)(?: (?:de vendas|com|para|pra|completo|interativo|do|da|novo|em)\b|$)/.test(s);
}
function prompt(message,linked){
  const s=normalize(message);
  const options=/\b(?:upsell|downsell|recorrencia|order bump|adicionais|adicional|oferta complementar|assinatura)\b/.test(s);
  if(linked?.telas===38)return [
    'Devolva somente JSON em português brasileiro. Não use Markdown, links nem código. O mapa é uma revisão privada do quiz informado em quizEmExecucao. Siga os 8 blocos de regras, preservando os nomes Perfil e Oferta nas duas últimas posições.',
    'Formato {"title":"Título","strategy":"Estratégia","steps":[{"name":"Nome","objective":"Objetivo","copy":"Texto para o participante","metric":"Indicador sugerido","yes":2,"no":null}],"economics":{"price":null,"currency":"BRL","cost":null,"extras":[]}}.',
    'Exatamente oito itens em steps. Em ordem, yes vale 2,3,4,5,6,7,8,null. Todos os no valem null. Preserve oferta.price e moeda em economics.price e economics.currency. Sem extras, pós-compra, checkout ou rastreamento. Não invente resultados ou sinais de urgência.',
    'Explique a estratégia em até 600 caracteres. Cada nome tem até 110 caracteres, cada texto de etapa no máximo 260. Inclua objetivo, copy e métrica em todas as etapas. As métricas são sugestões, nunca dados observados.'
  ].join('\\n');
  return [
    'Monte um funil de vendas que será usado como mapa interativo no Órbita. Entregue somente JSON válido, sem Markdown, HTML, links, comentários ou código executável. Escreva em português do Brasil.',
    'Estrutura de referência com três etapas. Substitua todo o conteúdo por uma solução específica para este pedido.',
    library.funnelGuide(message,linked?.nicho),
    '{"title":"Título","strategy":"Estratégia","steps":[{"name":"Descoberta","objective":"Objetivo","copy":"Texto pronto","metric":"Evento e indicador","yes":2,"no":null},{"name":"Oferta","objective":"Objetivo","copy":"Texto pronto","metric":"Evento e indicador","yes":3,"no":null},{"name":"Confirmação","objective":"Objetivo","copy":"Texto pronto","metric":"Evento e indicador","yes":null,"no":null}],"economics":{"price":null,"cost":null,"extras":[]}}',
    'Explique em strategy quem é o público, qual necessidade é atendida, por que a oferta e a sequência fazem sentido e qual hipótese deve ser testada primeiro. Diferencie sugestões de fatos do briefing. Não invente resultados, compras, descontos, depoimentos, prazo, escassez, garantia ou características do produto.',
    'Use 3 a 12 etapas distintas e respeite a quantidade solicitada dentro desse intervalo. Cada etapa requer nome curto, objetivo verificável, texto final pronto para o cliente e métrica específica. Em copy, escreva a mensagem completa com uma ação clara, sem orientações ao redator ou marcadores para completar. Em metric, indique o evento a registrar e o cálculo do indicador, com denominador quando for uma taxa. Não afirme ter ativado rastreamento nem publicado nada.',
    'A primeira etapa é 1. Cada yes ou no deve ser o número de uma próxima etapa da lista ou null para finalizar. yes representa avanço ou aceite. no representa recusa ou abandono. Use apenas destinos posteriores, conecte todas as etapas a partir da primeira e termine todos os caminhos. A última etapa tem yes e no iguais a null. Se não houver necessidade de ramificar, use sequência linear com yes igual ao próximo número e no igual a null. Nunca indique retorno, nem à própria etapa. Confira todos os destinos antes de responder.',
    options?'Inclua os complementos solicitados apenas nos momentos adequados. Se o cliente recusar o adicional, preserve a compra inicial. Permita seguir sem aceitar a oferta adicional.':'Mantenha o caminho direto. Só proponha complementos quando fizerem sentido para o produto e a jornada.',
    'Em economics, price é o preço da entrada e cost é o custo variável por venda de entrada. Use valores na unidade monetária, nunca centavos. Com quizEmExecucao, preserve exatamente oferta.price e moeda do quiz em economics.price e economics.currency e nos textos das etapas. Não converta valores, misture moedas ou estime preços. Se a oferta ou o preço faltar, use null para o preço e omita qualquer valor de entrada no texto. Para um funil avulso, preserve a moeda informada (BRL, EUR ou USD). O padrão é BRL.',
    'Use números não negativos com até duas casas decimais. extras é uma lista de até 12 ofertas adicionais, cada uma no formato {"name":"Nome do adicional","price":null,"cost":null,"rate":null}. rate é a porcentagem de TODAS as vendas de entrada que compram este adicional (0 a 100), nunca a taxa condicional de quem viu a oferta. Se o denominador for incerto, use null. Deixe qualquer número sem base informada como null. Zero só quando explícito. Não projete lucro, receita ou conversão como se fossem medidos.',
    'Limites em caracteres por campo: título 140, estratégia 3000, nome 110, objetivo e métrica 500 cada, copy 2600. Em revisões devolva o funil inteiro, preserve as partes não alteradas e recalcule os destinos após toda mudança de ordem.'
  ].join('\n');
}
function check(ok,message){
  if(!ok)throw Object.assign(new Error(message),{code:'QUIZ_INVALID'});
}
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function plain(v,limit,field){
  const message='Preencha '+field+' em texto simples com até '+limit+' caracteres.';
  check(typeof v==='string'&&v.length<=limit*3,message);
  const s=v.replace(/\r\n?/g,'\n').trim();
  check(/[\p{L}\p{N}]/u.test(s)&&[...s].length<=limit&&
    !/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]|<\s*[/!?a-z][^>]*>|(?:https?:\/\/|www\.|javascript:|data:text\/html)/iu.test(s),message);
  return s;
}
const locales={BRL:'pt-BR',EUR:'pt-PT',USD:'en-US'};
const symbol=String.raw`(?:US\$|R\$|\p{Sc}|(?:BRL|EUR|USD)(?!\p{L}))`;
const suffix='(?:'+symbol+'|(?:real|reais|euros?|d[óo]lar(?:es)?)\\b)';
const tagged=new RegExp('^'+symbol+'|'+suffix+'$','iu');
const amount='[+-]?\\d+(?:[., \\u00a0\\u202f]\\d+)*';
const mentions=new RegExp(symbol+'\\s*'+amount+'|'+amount+'\\s*'+suffix,'giu');
// A bare number after a price label is also an amount. "Por 7 dias" is not.
const unmarked=/(?:\b(?:pre[çc]o|valor|pague|custa|price|precio|pay)\s*(?:(?:total|de|é|apenas|is|es)\s+)*[:=]?\s*|\b(?:por|apenas|only)\s+(?=\d+[.,]\d))(\d+(?:[.,]\d+)?)(?!\d|[.,]\d|\s*[%x×])/giu;
function quantity(v,label,currency){
  if(v==null||v==='')return null;
  const percent=currency===undefined;
  const message='Confira '+label+(percent?'. Use uma porcentagem de 0 a 100 ou null.':'. Use um valor em '+currency+' com até duas casas decimais ou null.');
  if(typeof v==='string'){
    let s=v.trim();
    if(percent)s=s.replace(/\s*%$/,'');
    else{
      const unit=tagged.exec(s)?.[0];
      if(unit){
        const actual=/^(R\$|BRL|real|reais)$/i.test(unit)?'BRL':/^(€|EUR|euros?)$/i.test(unit)?'EUR':
          /^(US\$|\$|USD|d[óo]lar(?:es)?)$/i.test(unit)?'USD':null;
        check(actual===currency,message);
        s=s.replace(tagged,'').trim();
      }
      // A decimal part makes grouping unambiguous. Reject ambiguous 12.345.
      if(/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(s))s=s.replace(/\./g,'');
      else if(/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(s))s=s.replace(/,/g,'');
      else if(/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?$/.test(s))s=s.replace(/\s/g,'');
    }
    check((percent?/^\d+(?:[.,]\d+)?$/:/^\d+(?:[.,]\d{1,2})?$/).test(s),message);
    v=Number(s.replace(',','.'));
  }
  check(typeof v==='number'&&Number.isFinite(v)&&v>=0,message);
  if(percent){check(v<=100,message);return v}
  check(v<=1e9&&Math.round(v*100)/100===v,message);
  return v;
}
function validate(data,_spec,linked){
  check(isRecord(data),'Entregue o funil como um objeto JSON.');
  const title=plain(data.title,140,'o título'),strategy=plain(data.strategy,3000,'a estratégia');
  const list=data.steps;
  check(Array.isArray(list)&&list.length>=3&&list.length<=12,'Use entre 3 e 12 etapas no funil.');
  function edge(value,index,field){
    if(value==null)return null;
    const v=typeof value==='string'&&/^\d{1,2}$/.test(value.trim())?Number(value):value;
    check(Number.isInteger(v)&&v>=1&&v<=list.length&&v!==index,
      'Revise o destino de '+field+' na etapa '+index+'. Use o número de outra etapa, de 1 a '+list.length+', ou null.');
    return v;
  }
  const steps=Array.from(list,(step,i)=>{
    const label=' da etapa '+(i+1);
    check(isRecord(step),'Confira os campos'+label+'.');
    return {name:plain(step.name,110,'o nome'+label),objective:plain(step.objective,500,'o objetivo'+label),
      copy:plain(step.copy,2600,'a mensagem'+label),metric:plain(step.metric,500,'a métrica'+label),
      yes:edge(step.yes,i+1,'yes'),no:edge(step.no,i+1,'no')};
  });
  // Converging branches are legal. Only revisiting an ancestor creates a loop.
  const path=new Set(),complete=new Set();
  function visit(i){
    if(i===null||complete.has(i))return;
    check(!path.has(i),'O caminho volta à etapa '+i+'. Encerre o ramo com null ou avance para outra etapa sem formar um ciclo.');
    path.add(i);
    visit(steps[i-1].yes);visit(steps[i-1].no);
    path.delete(i);complete.add(i);
  }
  visit(1);
  for(let i=1;i<=steps.length;i++)check(complete.has(i),'A etapa '+i+' está isolada. Conecte-a a uma etapa acessível a partir da primeira.');
  const e=data.economics??{};
  check(isRecord(e),'Confira os valores de entrada e adicionais em economics.');
  const currency=linked?.moeda??e.currency??'BRL';
  check(typeof currency==='string'&&Object.hasOwn(locales,currency)&&
    (e.currency==null||e.currency===currency),'Informe a mesma moeda do quiz ou da oferta em BRL, EUR ou USD.');
  const locale=linked?.idioma??e.locale??locales[currency];
  check(['pt-BR','pt-PT','es-ES','en-US'].includes(locale),'Confira o idioma de apresentação da moeda.');
  const money=(v,label)=>quantity(v,label,currency);
  const items=e.extras??[];
  check(Array.isArray(items)&&items.length<=12,'Use uma lista de até 12 ofertas adicionais.');
  const extras=Array.from(items,(item,i)=>{
    const label=' do adicional '+(i+1);
    check(isRecord(item),'Confira os valores'+label+'.');
    return {name:plain(item.name,110,'o nome'+label),price:money(item.price,'o preço'+label),
      cost:money(item.cost,'o custo'+label),rate:quantity(item.rate,'a taxa'+label)};
  });
  const economics={price:money(e.price,'o preço de entrada'),cost:money(e.cost,'o custo de entrada'),extras};
  if(linked||e.currency!=null)Object.assign(economics,{currency,locale});
  if(linked){
    if(linked.telas===38){
      check(steps.length===8&&steps.every((x,i)=>x.no===null&&x.yes===(i===7?null:i+2))&&
        ['perfil','seu perfil'].includes(normalize(steps[6].name))&&normalize(steps[7].name)==='oferta'&&!extras.length,
        'Use 8 blocos lineares sem extras e sem desvios. Termine em Perfil e Oferta, nessa ordem.');
    }
    const offer=/^oferta(?: principal)?$/iu;
    if(linked.oferta)check(steps.filter(x=>offer.test(x.name)).length===1,'Use uma única etapa chamada Oferta, com o produto do quiz.');
    const price=linked.oferta?.price??null;
    check(economics.price===price,'O preço de entrada deve ser idêntico ao informado no quiz. Se ausente, use null.');
    for(const stage of steps){
      const extra=extras.find(item=>normalize(item.name)===normalize(stage.name));
      const expected=extra&&!offer.test(stage.name)&&!/^checkout/i.test(stage.name)?extra.price:price;
      const compare=value=>check(money(value,'o preço exibido')===expected,'O valor exibido ao cliente difere da oferta do quiz.');
      const rest=stage.copy.replace(mentions,value=>{compare(value);return '…'});
      for(const [,value] of rest.matchAll(unmarked))compare(value);
    }
  }
  return {title,strategy,steps,economics};
}
const percent=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:8});
function outline(q){
  const destination=index=>index===null?'Fim':index+'. '+q.steps[index-1].name;
  const {price,cost,extras,currency='BRL',locale=locales[currency]}=q.economics;
  const formatter=new Intl.NumberFormat(locale,{style:'currency',currency});
  const money=v=>v==null?'a informar':formatter.format(v);
  const sections=[q.title,q.strategy,...q.steps.map((s,i)=>[
    (i+1)+'. '+s.name,s.objective,s.copy,'Acompanhar · '+s.metric,
    'Avanço → '+destination(s.yes),'Recusa → '+destination(s.no)
  ].join('\n'))];
  if(price!=null||cost!=null||extras.length){
    sections.push(['Valores por venda de entrada','Entrada · Preço '+money(price)+' · Custo '+money(cost),
      ...extras.map(item=>item.name+' · Preço '+money(item.price)+' · Custo '+money(item.cost)+
        ' · Participação nas vendas de entrada '+(item.rate==null?'a informar':percent.format(item.rate)+'%'))].join('\n'));
  }
  return sections.join('\n\n');
}
module.exports={spec,prompt,validate,outline};
