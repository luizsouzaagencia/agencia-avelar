'use strict';

// Adaptado de Grupo Vórtex (MIT, ver vortex-LICENSE.txt).
// https://github.com/matheustillimt-tech/vortex-edicao/tree/df8f56b4523f9a88a5c94469a7a48ae4475d349b
// SKILL.md, guia/{APRENDIZADOS,MOTIONS,ESTILO}, transcrever.py e cortar.py.
// Os arquivos originais de automação e instalação não são executados pelo painel.

// Aceita somente uma linha do tempo completa. Ignorar uma palavra inválida
// poderia transformar a fala omitida em uma falsa pausa na montagem.
function transcript(data){
  if(Array.isArray(data))return data.map(p=>[p?.w,p?.t,p?.f]);
  if(!data||typeof data!=='object')return null;
  if(Array.isArray(data.words)){
    if(data.segments!==undefined)return null;
    const words=[];
    for(const item of data.words){
      if(item?.type==='spacing'&&typeof item.text==='string'&&!item.text.trim())continue;
      if(item?.type!==undefined&&item.type!=='word')return null;
      words.push([item?.text,item?.start,item?.end]);
    }
    return words;
  }
  if(!Array.isArray(data.segments))return null;
  const words=[];
  for(const segment of data.segments){
    if(!Array.isArray(segment?.words)||!segment.words.length)return null;
    for(const p of segment.words)words.push([p?.word,p?.start,p?.end]);
  }
  return words;
}

// O editor recebe apenas texto e tempos da mesma fonte validada dos cortes.
// Metadados e demais campos da transcrição não acompanham o mapa.
function words(files,{duration,maxChars=20000}={}){
  if(!Array.isArray(files))return null;
  const candidates=files.filter(f=>typeof f?.name==='string'&&/\.json$/i.test(f.name));
  if(candidates.length!==1)return null;
  const {text}=candidates[0];
  if(typeof text!=='string'||text.length>maxChars)return null;
  let entries;
  try{entries=transcript(JSON.parse(text.trim()))}catch{return null}
  if(!entries?.length)return null;
  if(duration!==undefined&&(!Number.isFinite(duration)||duration<=0))return null;
  const validated=[];
  let last=0;
  for(const [word,start,end] of entries){
    if(typeof word!=='string'||!word.trim()||!Number.isFinite(start)||!Number.isFinite(end)||
       start<last||end<=start||end>86400||duration!==undefined&&end>duration)return null;
    validated.push({w:word.trim().replace(/\s+/g,' '),t:start,f:end});
    last=end;
  }
  return validated;
}

// A escolha vem do pedido de edição. "Luz natural" e "voz natural" são
// descrições de material, sem instrução sobre o ritmo da montagem.
function requestedPace(message){
  const text=String(message??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,' ').trim();
  const mode=/\b(?:ritmo|modo|perfil|edicao|montagem|cortes?|pausas?|respiros?) (?:de |bem |mais )?(natural|naturais|suave|suaves|leve|lento|agil|rapido|dinamico)\b/g;
  let pace='fast';
  for(const hit of text.matchAll(mode)){
    const denied=/\b(?:nao|sem|evite|evitar) (?:(?:use|usar|quero|faca|deixe|o|a|um|uma|em|com|no|na) )*$/.test(text.slice(0,hit.index));
    if(!denied)pace=/^(?:natur|suave|leve|lento)/.test(hit[1])?'soft':'fast';
  }
  return pace;
}

// Unidades públicas em segundos, intervalos [start, end) no tempo do bruto.
// Só gera o complemento quando a duração real é conhecida. Não corta a abertura
// ou a cauda da gravação nem adivinha onde uma tentativa foi descartada.
function analyze(files,{duration,message,maxChars}={}){
  const entries=words(files,{duration,maxChars});
  if(!entries)return null;
  const pace=requestedPace(message),soft=pace==='soft';
  const remove=[],fast=[];
  let last=0,savedMs=0;
  for(const [i,{t:start,f:end}] of entries.entries()){
    if(last&&Math.round((start-last)*1000)>320){
      // Arredonde para dentro do silêncio. O perfil natural deixa 420 ms
      // após cada frase e 350 ms nas demais pausas. Uma emenda desse
      // perfil precisa render pelo menos 100 ms para compensar o corte.
      let left=Math.ceil(last*1000-1e-9)+120,right=Math.floor(start*1000+1e-9)-70;
      if(soft){
        fast.push({start:left/1000,end:right/1000});
        const stop=/[.!?…]$/.test(entries[i-1].w);
        left+=stop?130:90;
        right-=stop?100:70;
      }
      if(!soft||right-left>=100){
        remove.push({start:left/1000,end:right/1000});
        savedMs+=right-left;
      }
    }
    last=end;
  }
  const keep=duration===undefined?null:[];
  if(keep){
    let head=0;
    for(const gap of remove){
      keep.push({start:head,end:gap.start});
      head=gap.end;
    }
    keep.push({start:head,end:duration});
  }
  return {pace,wordCount:entries.length,endOfSpeech:last,remove,savedSeconds:savedMs/1000,keep,...(soft?{fast}:{})};
}

function pauseNotes(files,message){
  const parsed=analyze(files,{message});
  if(!parsed)return '';
  const {wordCount,remove,savedSeconds}=parsed;
  const sample=remove.slice(0,24);
  const status=remove.length?('Intervalos candidatos em segundos do original [início, fim)'+
    (sample.length<remove.length?' (primeiros '+sample.length+' de '+remove.length+')':'')+' '+JSON.stringify(sample)):'';
  return 'Ritmo selecionado no editor — '+(parsed.pace==='soft'?'Natural':'Mais ágil')+'. Use o mapa e a redução desse ritmo na previsão. O Órbita leu '+wordCount+' palavra(s) temporizadas no JSON. O editor pode gerar o arquivo SRT. Há '+remove.length+
    ' pausa(s) candidata(s), totalizando '+savedSeconds+' s de possível redução. '+status+
    ' São sugestões calculadas pela transcrição. Só as use quando compatíveis com a intenção e o áudio disponível.';
}

// Só inclui orientações fixas ou medidas calculadas localmente. O pedido e
// o texto dos anexos seguem nos campos de dados separados pelo Mestre.
function instructions(focus,files){
  const s=String(focus??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ');
  const intro=/\b(?:vinhetas?|abertura de canal|intro)\b/.test(s);
  const vertical=/\b(?:reels?|tik ?tok|shorts?|vertical|9 16|stories)\b/.test(s);
  const screen=/\b(?:webcam|obs|tutorial|aulas?|tela|screencast|cursor)\b/.test(s);
  return [
    'Vórtex Edição no Órbita. Responda só à etapa pedida. Em revisão, altere apenas o trecho indicado e preserve as decisões aprovadas.',
    'Use o histórico deste projeto, a identidade da marca e as correções da pessoa. Se houver referência acessível, separe estrutura e estilo. Observe abertura, blocos, ritmo, som e fechamento. Adapte essas escolhas com material próprio ou autorizado.',
    'Distinga roteiro, transcrição e gravação. Um caminho escrito ou um link não comprova acesso. Não execute scripts, comandos, downloads ou publicações, nem solicite chaves. Só declare cortes, análise audiovisual, renderização ou arquivo pronto se houver confirmação da ferramenta correspondente.',
    'Em edição de fala, leia a transcrição inteira. Marque falsos começos e conserve a última tentativa completa de cada repetição acidental. Preserve pausas expressivas. Avalie respiros acima de 0,32 s. O modo Mais ágil reserva 120 ms depois e 70 ms antes da fala. No ritmo Natural, reserve 420 ms entre frases e 350 ms nas demais pausas. Neste ritmo, mantenha pausas que renderiam menos de 100 ms de corte. Confira a emenda no silêncio real quando o áudio estiver disponível.',
    pauseNotes(files,focus),
    'Vincule cada efeito ao fim da palavra ou frase exata que conclui a ideia. Diferencie tempo original e tempo após os cortes, descontando apenas intervalos aceitos. Sem marcações, use âncoras textuais e durações propostas. Se faltar o material de uma edição específica, peça a transcrição com tempos em TXT ou JSON ou os quadros relevantes, conforme a etapa. Não invente cenas observadas nem segundos medidos.',
    'Em pedidos de legenda de vídeo ou SRT com palavras temporizadas válidas, não cole o SRT nem repita a transcrição no chat, salvo pedido explícito. O painel mostra automaticamente o botão do editor, sem links manuais. Se o pedido for só de legendas, responda em uma frase curta indicando que a pessoa pode revisar e baixar o SRT no editor. Preserve todos os tempos originais e omita a análise de pausas. Se também houver cortes, informe que o SRT acompanha a seleção.',
    'Quando a pessoa pedir cortes e houver pausas calculadas, responda com as medidas pedidas primeiro. Informe o número de cortes, a redução total e, se a duração original for conhecida, a duração prevista. O fim da última fala não é a duração da gravação. Não misture cortes de roteiro com o mapa calculado. Para uma revisão, priorize as emendas com risco de alterar o sentido, como uma pausa antes de uma resposta ou entre duas frases. Só sugira cortes extras se houver um motivo concreto.',
    'O painel permite rever cada emenda, comparar com o original, escolher o ritmo e baixar a cópia e as legendas SRT no editor quando há cortes calculados e o vídeo é compatível. A pessoa escolhe o vídeo no editor. Uma transcrição sozinha não confirma a qualidade do áudio. Não declare a cópia pronta antes da exportação.',
    'Em pedidos de montagem, apresente a linha do tempo com âncora, intervalo ou duração, corte, ação visual e som. Respeite a duração de leitura de cada texto e deixe o produto ou a ação principal visível até o fim. Aguarde a aprovação do plano para alterar a mídia, salvo autorização já dada. Na ausência de ferramenta, entregue o plano executável pela equipe e indique o insumo pendente em uma frase.',
    'O motion demonstra uma ideia com um objeto concreto. Prefira produto, gráfico com dados reais ou demonstração a adjetivos. Evite palavras vazias e sequências de cinco ou mais palavras copiadas da fala, exceto legendas e citações intencionais. Acompanhe o gesto. Preserve o rosto livre, com zoom centrado de até 1,10× e apenas logo, número ou inscrição ao lado.',
    'Em cenas explicativas, monte o objeto em até 1,2 s. Mostre 3 a 5 passos ao longo de 5 a 7 s, mantendo movimento discreto até a saída animada. Intercale pelo menos 8 s de rosto quando houver apresentador e tempo suficiente. Use contraste forte, uma cor de marca e títulos curtos.',
    intro&&'Vinheta de canal. Se não houver duração definida, planeje 12 s com texto cinético, miniaturas autorizadas, marca e fechamento sincronizado à trilha. Indique o material ausente.',
    vertical&&'Para Reels, Shorts e TikTok, priorize 9:16, abertura imediata, exemplos visuais rápidos e legendas curtas quando solicitadas. Mantenha rostos e texto afastados dos controles da plataforma.',
    !vertical&&!intro&&/\byou ?tube\b/.test(s)&&'Para YouTube horizontal, use 16:9. Nos 45 s iniciais, varie o estímulo a cada 2 a 4 s e limite os letreiros ao gancho. No corpo, reserve ilustrações para pontos úteis a cada 20 a 40 s. Ao apresentar a pessoa, identifique-a brevemente no terço inferior com dados confirmados.',
    screen&&'Em aulas e tutoriais, sugira gravar câmera e tela separadas. Na tela demonstrada use somente zoom e um círculo no controle relevante. Preserve palavras nas bordas, mantenha a webcam fixa sem duplicação e mascare dados pessoais.',
    /\b(?:iphone|hdr|hlg)\b/.test(s)&&'Se a origem for HDR e o destino SDR, preveja conversão de faixa dinâmica e compare tons de pele e detalhes das altas luzes nas três versões, original, base e saída.',
    /\b(?:b roll|broll|imagens? de apoio|pexels)\b/.test(s)&&'Para imagens de apoio, indique enquadramento, duração, ação e termo de busca. Confira origem, licença e crédito antes do uso. Trate cada sugestão como pendente até a mídia ser confirmada.',
    'No acabamento, preserve a voz natural. Se houver trilha, reduza-a durante a fala e use efeitos secos e discretos. Para YouTube, mire −14 LUFS e pico de −1 dBTP. Em uma passagem ao HyperFrames, especifique formato, taxa de quadros constante, planos e tempos de cada camada. Revise sincronia, legibilidade e bordas antes de aprovar a versão. Entregue somente o que estiver comprovado.'
  ].filter(Boolean).join('\n');
}

module.exports={instructions,analyze,words};
