'use strict';
const commands=/^\/(?:capcut|editar|analisar-video|analisar-referencia|criar-criativo|criar-variacoes|criar-ganchos|adicionar-legendas|adicionar-narracao|melhorar-audio|aplicar-efeitos|revisar|exportar|aprender|listar-projetos|abrir-projeto|status|pausar|continuar|cancelar)(?:\s|$)/;
const requestBody=s=>s.replace(/^(?:(?:mestre|cap ?cut|por favor|agora|eu|me|voce|pode|poderia|consegue|quero que|o agente|sem publicar|nao publique|sem postar|nao poste) )+/,'');
const noEdit=/\b(?:nao (?:quero|crie|gere|monte|faca|faz|refaca|refaz|refazer|execute|edite|inicie|produza|renderize|exporte|precis[oa]|e para)|sem (?:editar|executar|montar|refazer|renderizar|cap ?cut|gerar|produzir|exportar))\b/;
const otherOutput=/\b(?:estatic[oa]s?|carrosse[il]s?|banners?|imagem para|hyper ?frames|vsl|roteiro para|(?:so|apenas|somente|exclusivamente) (?:quero |preciso de |envie |mande |escreva |crie |gere |entregue |faca |uma? |o |a |as )*(?:plano|roteiro|texto|copy|ideia|sugestao|legendas?|srt|prompt|briefing|imagem|foto|arte))\b/;
const notVideo=/\b(?:textual|rascunho|png|jpe?g|webp|sem video|nao (?:um |o )?video|em (?:formato de )?(?:uma )?(?:imagem|foto|arte|texto)|(?:com|pelo|usando) (?:o )?(?:agente )?(?:vortex|aiox)|(?:com o|pelo|usando o) (?:agente )?(?:design|copy))\b/;
// Uma revisão narrada é uma nova montagem. Aspas e links são conteúdo,
// nunca instruções para iniciar uma edição ou gastar com a voz.
function revisesCopy(message){
  if(/^\s*\/|\?[\s!?]*$/u.test(message))return false;
  const s=String(message).replace(/https?:\/\/\S+|“[^”]*”|"[^"]*"|‘[^’]*’|'[^'\n]*'|\x60[^\x60]*\x60/gi,' trecho ')
    .normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const body=requestBody(s);
  if(noEdit.test(s)||otherOutput.test(s)||/\b(?:pagina de vendas|quiz|funil|email|versoes|variacoes|outras cenas|novas cenas|cenas novas|troque as cenas|mude as cenas|sem repetir as cenas)\b/.test(s))return false;
  if(!/^(?:refaca|refaz|troque|ajuste|altere|mude|adicione|inclua|insira|acrescente|coloque|melhore|encurte|remova|retire|substitua|corrija|reedite)\b/.test(body))return false;
  const video=/^(?:refaca|refaz|reedite) (?:pra mim |para mim |ai |o |esse |este |mesmo |ultimo )*(?:video|criativo|reel)\b/.test(body);
  const record=/\b(?:nova (?:narracao|locucao)|(?:gere|grave|refaca) (?:uma |a )?(?:narracao|locucao)|narre de novo)\b/.test(body);
  if(/\b(?:mesm[ao]|preserve|mantenha|sem alterar|sem mudar) (?:a |o )?(?:copy|roteiro|fala|texto|frase|gancho)\b/.test(body))return false;
  const editing=/\b(?:copy|roteiro|fala|antes (?:do|de) (?:toque em )?saiba mais)\b/.test(body);
  return video&&editing||record&&(/\b(?:texto|frase|gancho|beneficio|trecho)\b/.test(body)||editing);
}
// Só o pedido explícito de uma peça pronta pode iniciar uma montagem.
function automatic(s,message=s,lastAgent){
  // O texto normalizado perde a pontuação. Uma pergunta ou comando de
  // controle não deve iniciar uma renderização ou uma síntese paga.
  if(/^\s*\/|\?[\s!?]*$/u.test(message))return false;
  const action=s.replace(/\bnao (?:precis[oa]|quero) (?:que voce )?(?:abrir|abra) (?:a |o )?(?:timeline|linha do tempo|cap ?cut)\b/g,' ');
  // A dúvida do público no gancho é conteúdo, não uma pergunta ao Mestre.
  const intent=s.replace(/\b(?:com|pela|a partir de) (?:a |uma )?duvida (?:real )?do (?:comprador|publico|cliente)\b/g,' com uma objecao ');
  if(noEdit.test(action)||/\b(?:tutorial|ensine|duvida|explique|exemplo de pedido|seria possivel|e possivel|quero saber|como (?:fazer|refazer|criar|montar|funciona))\b/.test(intent))return false;
  // “Só uma legenda por vez” regula a exibição do vídeo. “Só uma
  // legenda” continua solicitando uma entrega de texto.
  const output=s.replace(/\b(?:so|apenas|somente|exclusivamente) (?:uma |1 )?legenda (?:por vez|de cada vez|por cena|por tela|por corte)\b/g,' legenda ');
  if(otherOutput.test(output)||notVideo.test(output)||/\b(?:variacoes|versoes)\b/.test(output))return false;
  // Exigir o verbo e o objeto no início. "Escreva um roteiro para criar um
  // criativo" e "se eu pedir que faça um vídeo" descrevem outra tarefa.
  const request=requestBody(s);
  if(/^criativo (?:auto|automatico)\b/.test(request))return true;
  const previous=/\b(?:como (?:o |a )?|igual (?:ao |a |o )?)(?:anterior|ultimo|ultima)\b/.test(request);
  if(lastAgent==='CapCut'){
    if(revisesCopy(message))return true;
    if(previous&&/^(?:refaca|refaz|faca|faz|monte|crie) (?:outro |mais um |de novo )?(?:igual|como)\b/.test(request))return true;
    // “Esse criativo” pode ser uma arte. Só reutilizar a peça após CapCut.
    if(/^(?:refaca|refaz|faca de novo|faz de novo) (?:pra mim |para mim |ai )?(?:o|esse|este|o mesmo|o ultimo) (?:criativo|video)\b/.test(request))return true;
  }
  const direct=request.match(/^(cri[ae]|criar|produza|produzir|mont[ae]|montar|refaca|refaz|faca|faz|fazer|quero|preciso de|desenvolv[ae]|ger[ae]|gerar|entregue|prepar[ae]) (?:pra mim |para mim |agora |ai |um |outro |novo |o |meu |mais um |esse |este )*(criativo|anuncio|video|reels?)\b/);
  if(!direct)return false;
  // Um criativo novo é vídeo por padrão. A campanha valida os materiais
  // disponíveis. Uma revisão de arte continua dependendo do contexto.
  if(direct[2]==='criativo'&&!/^refa/.test(direct[1]))return true;
  return previous||/\b(?:tik ?tok|cenas reais|filmagens|mockups?|acervo|materiais deste projeto|video completo|criativo pronto|criativo automatico)\b/.test(request)||
    /\bcriativo (?:em video|vertical|completo|pronto|automatico)\b|\b(?:anuncio em video|video publicitario)\b/.test(request);
}
const normalizeTitle=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
// Só um comando explícito de montagem oferece a prévia local. Não interpretar
// links, negativas, pedidos de criação, publicação nem exemplos citados.
function timelineRequest(message){
  if(/[?'"“”\x60/:\n]/u.test(message)||message.length>260)return;
  let s=requestBody(normalizeTitle(message));
  if(noEdit.test(s)||otherOutput.test(s)||notVideo.test(s)||/\b(?:nao|sem|nunca|tutorial|exemplo|publique|envie|troque|editar|refaca|crie|gere|outra|exceto)\b/.test(s))return;
  // Diferencie um pedido explícito de voz do padrão de montagem do criativo.
  // Tire os qualificadores da montagem antes de comparar o título completo.
  const voice=/ com (?:a |uma )?(?:narracao|locucao|voz)(?: (?:do |da |pelo |via )?eleven ?labs)?(?: tambem)?(?: (?:e |com )?(?:musica|trilha(?: sonora)?))?(?: (?:e )?legendas)?(?: em faixas separadas)?(?= (?:na timeline do|no|para o|pro) cap ?cut\b| (?:e |com |e deixe )?tudo editavel\b| por favor$|$)/;
  const narrate=voice.test(s);
  if(narrate){
    if(!/^mont(?:e|a|ar) /.test(s)||/\b(?:evite|nem|apenas|so|gastos?|creditos?|custos?|remova|ignore|teste se|se puder)\b/.test(s))return;
    s=s.replace(voice,'').replace(/ e tudo editavel\b/,' com tudo editavel');
  }
  if(/^mont/.test(s))s=s.replace(/ (?:com )?tudo editavel (?=(?:na timeline do|no|para o|pro) cap ?cut\b)/,' ');
  s=s.replace(/\b(criativo|video|projeto) (?:completo|inteiro) (d[aeo] )/,'$1 $2');
  const match=s.match(/^(monte|monta|montar|abra|abre|importe|coloque|leve) (?:(?:o|esse|este|a|essa|esta|meu|ultimo) )*(video|criativo|projeto|edicao)(?: aprovad[oa])?(?: (?:da |do |de )?([a-z0-9 ]{1,100}?))?(?: inteiro| completo)? (?:na timeline do|no|para o|pro) cap ?cut(?: desktop)?(?: e deixe| com)?( tudo editavel| (?:as )?(?:faixas|legendas) editaveis)?(?: por favor)?$/);
  if(!match||(!match[4]&&!/^mont/.test(match[1])))return;
  const title=(match[3]||'').replace(/^(?:inteiro|completo)$/,'');
  if(narrate)return {title,narrate:true};
  return /^mont/.test(match[1])&&match[2]==='criativo'?{title,defaultCreative:true}:{title};
}
function videoAction(message){
  if(timelineRequest(message))return 'open';
  const s=requestBody(String(message).replace(/https?:\/\/\S+|“[^”]*”|"[^"]*"|‘[^’]*’|'[^'\n]*'/gi,' trecho ')
    .normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim())
    .replace(/^neste projeto /,'');
  if(/\b(?:nao|nunca|exemplo|tutorial|como fazer|e depois|edite|corte|remova|troque|adicione|refaca|crie|gere|grave|publique|outro)\b/.test(s))return;
  if(/^(?:quando terminar )?(?:envie|envia|enviar|mande|manda|mandar|compartilhe|compartilha|compartilhar) (?:me |pra mim |para mim )?(?:(?:o|a|esse|essa|este|esta|ultimo|ultima|mesmo|mesma) )*(?:video|criativo|mp4|edicao|versao|reel)\b/.test(s)&&
      !/\b(?:instagram|facebook|email|drive|youtube|telegram|tiktok|story|stories)\b/.test(s))return 'share';
  if(/^(?:abra|abre|monte|monta|leve|leva|importe|importa|coloque|coloca|passe) (?:(?:o|a|as|esse|essa|este|esta|ultimo|ultima|meu|minha|pra mim|para mim) )*(?:video|criativo|mp4|edicao|versao|projeto|ele|ela|timeline|faixas)(?: (?:aprovad[oa]|anterior|final|pront[oa]))? (?:na timeline(?: do cap ?cut)?|no cap ?cut|para o cap ?cut|pro cap ?cut)(?: desktop)?(?: (?:com (?:as )?(?:faixas|legendas) editaveis|com tudo editavel|por favor|pra mim|para mim))?$/.test(s))return 'open';
  if(/^monte (?:pra mim |para mim )?(?:o )?criativo\b/.test(s))return;
  if(/^(?:abra|abrir|abre|mostre|mostra|ver|assistir|baixe|baixar|reabra|reabrir|monte) (?:pra mim |para mim )?(?:(?:o|a|esse|essa|este|esta|ultimo|ultima|mesmo|mesma) )*(?:video|criativo|mp4|edicao|versao|projeto|ele|ela|timeline)(?: (?:no cap ?cut|na timeline|no cap ?cut desktop|pra mim|para mim|anterior|final|pronto|pronta|pra eu ver|para eu ver|por favor))*$/.test(s))return 'open';
}
function route({message='',s,selected,lastAgent,speech}){
  if(selected&&selected!=='Mestre'&&selected!=='CapCut')return;
  const timeline=timelineRequest(message);
  if(timeline)return timeline.narrate
    ? {names:['Voz','CapCut'],reason:'Narrar a edição aprovada e montar faixas editáveis no CapCut.'}
    : {names:['CapCut'],reason:'Preparar uma nova timeline editável com a edição aprovada.'};
  const action=videoAction(message);
  if(action&&(action==='share'||selected==='CapCut'||lastAgent==='CapCut'||/\bcap ?cut\b/.test(s)))
    return {names:['CapCut'],reason:'Localizar a edição sem iniciar outra montagem.'};
  const cmd=commands.test(message.trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase());
  const explicit=/\bcap ?cut\b/.test(s);
  const noApp=/\b(?:sem|exceto|nao (?:use|quero|preciso|utilize|usar|utilizar)) (?:usar |utilizar |do |o |no ){0,2}cap ?cut\b/.test(s);
  if(/^(?:nao (?:abra|abrir)|sem abrir) (?:o )?cap ?cut\b/.test(requestBody(s)))return {names:['Mestre'],reason:'O CapCut não será aberto.'};
  const ask=/^(?:(?:mestre|agente|cap ?cut|por favor|agora|me|voce|pode|poderia|consegue) )*(?:como|o que|onde|qual|quais|porque|por que|quanto|explique|explicar|duvida|ensine|quero saber|diga|e possivel|tem como|pergunto se)\b/.test(s);
  const result=(...names)=>({names,reason:names.includes('CapCut')?'Montagem local com revisão antes da exportação.':'Atender somente à entrega solicitada.'});
  // Uma pergunta sobre refazer o vídeo não é um comando manual de edição.
  if(lastAgent==='CapCut'&&/^(?:refaca|refaz|faca de novo|faz de novo)\b/.test(requestBody(s))&&
    (/\?[\s!?]*$/u.test(message)||noEdit.test(s)))return result('Mestre');
  if(lastAgent==='CapCut'&&/\b(?:copy|fala|roteiro)\b/.test(s)&&!cmd){
    if(/\?[\s!?]*$/u.test(message))return result('Mestre');
    if(/\b(?:video|criativo|reel)\b/.test(s)&&!revisesCopy(message)&&
      /^(?:ajuste|troque|melhore|encurte|reescreva|altere|mude|corrija) (?:somente |so |apenas )?(?:o |a )?(?:copy|fala|roteiro)\b/.test(requestBody(s)))return result('Copy');
  }
  const blockedIntro=/\b(?:sem|nao|evite|remova|retire) (?:\w+ ){0,3}(?:vinheta|intro|abertura)\b/.test(s);
  const intro=!blockedIntro&&/\b(?:vinheta|abertura|intro) (?:animada|animado)\b/.test(s)&&/\b(?:inicio|adicione|insira|coloque|cap ?cut)\b/.test(s);
  const subtitle=/\b(?:somente|apenas|so) (?:quero |adicione |gere |entregue |o |as |um |arquivo |de )*(?:srt|legendas)\b/.test(s)&&!/\b(?:post|instagram|social|instagram|copy|foto|facebook|feed)\b/.test(s);
  if((explicit||selected==='CapCut'||intro)&&(ask||/\bnao (?:edite|faca nada|execute|inicie)\b/.test(s)))return result('Mestre');
  if(!noApp&&!ask&&automatic(s,message,lastAgent))return {names:['CapCut'],campaign:true,reason:'Criativo automático privado com montagem e revisão no Mac.'};
  if(noApp&&!/\b(?:pausas?|mp4|srt|legendas?|video|edite|corte|edicao|narracao|audio|dublagem)\b/.test(s))return result('Mestre');
  if(noApp||!explicit&&!cmd&&selected!=='CapCut'&&(subtitle||/\b(?:corte|retire|remova) (?:as )?pausas\b.*\bmp4\b/.test(s)))return result('Vórtex');
  const follow=lastAgent==='CapCut'&&!otherOutput.test(s)&&/^(?:agora |por favor )?(?:troque|ajuste|remova|exporte|mantenha|use|refaca|pause|continue|cancele|mude|encurte|reduza|aumente|deixe|reabra|abra|refine)\b/.test(s)&&
    !/\b(?:pagina de vendas|loja|quiz|funil|pedidos|shopify|aplicativo|notas|email|banner)\b/.test(s);
  const creative=/\b(?:versoes|variacoes)\b.*\b(?:ganchos?|criativo|primeiros segundos|edicao|video)\b|\b(?:anuncio|anuncios|criativos)\b.*\b(?:segundos|\d+s|9 16|4 5|editaveis|videos?)\b|\bmateriais\b.*\banuncios?\b|\b(?:edicao|projeto|legendas) editave(?:l|is)\b.*\b(?:videos?|criativos?)\b|\b(?:ultima edicao|edicao (?:semelhante|premium)|apenas edite|sincronize as imagens)\b|\bvideo\b.*\b(?:legenda dinamica|criativo de alta retencao)\b/.test(s);
  if(ask&&(follow||creative))return result('Mestre');
  if(!explicit&&!cmd&&!intro&&!follow&&!creative&&selected!=='CapCut')return;
  const names=[];
  if(intro)names.push('HyperFrames');
  if(speech.dub&&speech.allowed)names.push('Vórtex','Voz');
  names.push('CapCut');
  return result(...names);
}
module.exports={route,automatic,revisesCopy,videoAction,timelineRequest,normalizeTitle};
