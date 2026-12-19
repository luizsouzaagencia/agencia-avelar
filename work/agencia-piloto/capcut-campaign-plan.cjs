'use strict';
const {bad}=require('./capcut-timeline.cjs');
const normalize=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const tiktok=x=>x.kind==='video'&&/^https:\/\/(?:www\.)?tiktok\.com\/@[\w.]+\/video\/\d{15,20}\/?$/i.test(x.source||'');
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
function choose(items,message,previous){
  const q=' '+normalize(message)+' ';
  const named=items.filter(k=>[k.title,...k.aliases].some(t=>normalize(t)&&q.includes(' '+normalize(t)+' ')));
  if(named.length>1)throw bad('Escolha um produto por criativo.');
  if(named.length)return named[0];
  // Uma referência ao corte anterior nunca substitui um novo produto, mesmo
  // que esse produto ainda não esteja cadastrado no acervo.
  const changed=/\b(?:nov[oa]|outr[oa]) (?:produto|kit|marca|loja)\b|\b(?:produto|kit) (?:novo|diferente|chamado|de|da|do)\b/.test(q);
  const subject=q.match(/\b(?:(?:criativo|video|anuncio|reel|projeto)(?: em video| vertical| completo| anterior)? (?:para|pra|sobre|d[oa]|de)|(?:agora|mas|desta vez|dessa vez) (?:para|pra|sobre)) (?:o |a )?(.+)/)?.[1];
  const target=/\b(?:para|pra|sobre|com) (?:o |a |uma? )?(?:produto|kit|marca|loja) (?!(?:anterior|de antes|do acervo|com|sem|e|no|na|para)\b)\w/.test(q);
  if(changed||target||subject&&!/^(?:tik ?tok|instagram|facebook|reels?|mesm[oa]|ultim[oa]|anterior|esse|este|essa|esta|novo|\d+ ?(?:s|segundos?))\b/.test(subject))return;
  if(require('./capcut-route.cjs').revisesCopy(message)||/\b(?:deste|desse|esse|este|mesmo|ultimo|anterior) (?:produto|kit|criativo|projeto|video)\b|\b(?:como|igual) (?:o |ao |a )?(?:ultimo|anterior|ultima)\b/.test(q)||
     /\b(?:refaca|refaz|refazer|reedite|remonte|recrie|ajuste) (?:o |esse |este |meu |ultimo )*(?:criativo|anuncio|video|reel)\b|\b(?:criativo|video|anuncio) (?:anterior|de novo)\b/.test(q))
    return items.find(k=>normalize(k.title)===normalize(previous?.title));
}
const unquoted=message=>message.replace(/https?:\/\/\S+|“[^”]*”|"[^"]*"|‘[^’]*’|'[^'\n]*'|\x60[^\x60]*\x60/gi,' trecho ');
// O preço no catálogo, no histórico ou em um trecho citado não é uma ordem de exibição.
function wantsPrice(message){
  const s=normalize(unquoted(String(message||'')));
  if(/\b(?:sem|nem|nunca|nao|evite|remova|retire|oculte|esconda|tire|corte|dispenso|omita|exclua) (?:\w+ ){0,7}(?:precos?|valores?|custos?|r \d+|reais)\b/.test(s))return false;
  return /\b(?:com|mostr[ae]r?|exib[ai]r?|inclu[ai]r?|coloqu[ei]|colocar|bot[ae]r?|adicione|informe|mencione|diga|fale|anuncie|mantenha|quero) (?:tambem |ate |um |o |seu |no final |na tela |no video )*(?:preco|valor|r \d+)\b/.test(s);
}
function hasPrice(text){
  const s=normalize(text);
  return /[$€£¥₹]|\b\d+[.,]\d{2}\b|\b\d{1,2}\s*x\s*de\s*\d+\b/i.test(text)||
    /\b(?:brl|usd|eur|gbp|centavos?|dolares?|dolar|euros?|precos?|parcelas? de|custa(?:m)? (?:apenas |so )?\d+|por apenas \d+(?! (?:minutos|segundos|dias|horas)))\b/.test(s)||
    /\b(?:\d+|um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|\w+centos|mil) (?:reais|real|e (?:noventa|cinquenta))\b/.test(s);
}
// Use apenas o produto atual e o pedido, nunca o histórico de outra campanha.
function familyFaith({title,brief}={},message=''){
  const request=normalize(message);
  if(/\b(?:sem|nao|nem|evite|tire|retire|remova|omita|exclua) (?:\w+ ){0,5}(?:deus|religiao|religios[oa]s?|fe|espiritual|espiritualidade|beneficio emocional)\b/.test(request)||
     /\b(?:(?:so|somente|apenas) (?:\w+ ){0,3}(?:pedagogic[oa]|pratic[oa]|atividade|brincadeira)|literalmente|texto literal|sem alterar (?:a fala|o texto|o roteiro))\b/.test(request))return false;
  const product=normalize(title?[title,brief].join(' '):message);
  return /\bpequenos semeadores\b/.test(product)||
    (/\b(?:biblia|biblic[oa]s?)\b/.test(product)&&/\b(?:infantil|infantis|criancas?|pequeninos?|pequenos|filh[oa]s?)\b/.test(product));
}
const faithDirection='Depois de mostrar a atividade, conecte uma conversa real entre adulto e criança à possibilidade de o filho se aproximar de Deus. Faça essa ligação em família logo antes da chamada final. Use palavras simples, adequadas ao tempo e ao formato. Evite culpa, medo e promessas de resultado espiritual. ';
function scriptIssue(script,{price,verbal,faith=false}){
  if(!price&&hasPrice(script))return 'O roteiro contém preço. Retire valores, parcelas e preços por extenso.';
  if(verbal&&!price){
    const s=normalize(script);
    if(!/(?:^| )saiba mais$/.test(s)||(s.match(/\bsaiba mais\b/g)||[]).length!==1)
      return 'Use uma única chamada no fim. Termine com “Toque em Saiba mais.” e nada depois.';
  }
  if(verbal&&faith){
    const ending=normalize(script).replace(/(?:toque em )?saiba mais$/,'').trim().split(' ').slice(-26).join(' ');
    if(!/\b(?:filh[oa]s?|junt[oa]s?|familia|criancas?|voces|pais|mae|pai)\b/.test(ending)||
       !/\b(?:aproxim\w*|perto|pertinho|proxim[oa]s?|chegar mais perto)\b(?: \w+){0,6} de deus\b/.test(ending))
      return 'Faltou a ligação entre o momento em família e a possibilidade de o filho se aproximar de Deus antes da chamada.';
  }
  return '';
}
function options(message){
  const mestre=require('./mestre.cjs');
  const request=unquoted(message),s=normalize(request);
  const denied=n=>new RegExp('\\b(?:sem|nem|evite|retire|remova|desative|tire|nao (?:quero|use|utilize|coloque|adicione|inclua|usar|utilizar|mostrar|mostre)) (?:usar |utilizar |o |a |as |os |uma? |nenhuma? |de )*(?:'+n+')\\b').test(s);
  const mute=denied('audios?|som')||/\b(?:mud[oa]|silencios[oa]|em silencio)\b/.test(s);
  const music=!mute&&!denied('musica|trilha');
  const openTimeline=!/\b(?:(?:apenas|so|somente|exclusivamente) (?:quero |preciso |do |da |o |a |um |uma |em )*(?:previa|mp4|arquivo|video final)|(?:sem|nao|nunca|evite) (?:quero |precisa |que |voce |de |deve |o )*(?:abrir|abra|iniciar|inicie|mexer|mex[ae])\b|sem (?:a |o )?(?:timeline|cap ?cut|linha do tempo))\b/.test(s);
  const requested=message.match(/\b(\d{1,3})\s*(?:s|seg|segundos?)\b/i);
  const length=requested?Number(requested[1]):null;
  if(length!==null&&(length<10||length>60))throw bad('Para o criativo automático, escolha uma duração entre 10 e 60 segundos.');
  if(/\b(?:16 9|4 5|1 1|quadrado|horizontal|paisagem|sem cta|sem chamada|preserve o audio|voz original)\b/.test(s))
    throw bad('O criativo automático usa vídeo vertical com chamada final. Para este outro formato, use “Projetos CapCut” e escolha a edição manual.');
  const keep=/\b(?:reutiliz[ae]r?|reaproveit[ae]r?|manter|preserv[ae]r?|mantenha|conserve|mesm[oa]) (?:a |o |uma? |mesm[ao] |ultim[oa] ){0,3}(?:narracao|locucao|voz|gravacao|audio)\b/.test(s)||
    /\b(?:narracao|locucao|voz|gravacao|audio) (?:anterior|d[ao] (?:ultim[oa]|acervo))\b/.test(s);
  const noVoice=mute||denied('voz|vozes|narracao|locucao|gravacao|dublagem|narrar|dublar');
  const reuse=keep&&!noVoice&&!/\b(?:sem|nem|nao) (?:quero |que |voce )*(?:reutiliz\w*|reaproveit\w*|mantenha|manter|preserv\w*|us[ae]r?) (?:a |o |mesm[oa] |ultim[oa] ){0,3}(?:narracao|locucao|voz|gravacao|audio)\b/.test(s);
  const shelfVoice=/\b(?:narracao|locucao|voz|gravacao|audio) (?:gravada |disponivel )?(?:do|no) acervo\b/.test(s);
  const previousVoice=reuse&&!shelfVoice;
  // Uma negativa de marca d’água regula a imagem. Só a retire antes
  // de um pedido afirmativo de voz. “Sem marca e narração” é ambíguo
  // e continua bloqueado, assim como uma recusa de gasto ou de áudio.
  const explicitVoice=/^(?:e |mas )?(?:(?:com|use|inclua|adicione|gere|grave) (?:uma? |a |o )?(?:nova )?(?:voz|narracao|locucao|eleven ?labs)\b|narre\b)/;
  const providerVoice=/^(?:a |uma? )?(?:narracao|locucao|voz) (?:d[oa]|pelo|com) (?:o )?eleven ?labs\b/;
  const voiceRequest=normalize(request.replace(/\bsem\s+marcas?\s+(?:d['’\s]?|de\s+)[áa]gua(?:\s+(?:do|no)\s+acervo)?\b/giu,
    (phrase,at,text)=>{
      const tail=text.slice(at+phrase.length,at+phrase.length+96),words=normalize(tail);
      return explicitVoice.test(words)||/^\s*[,;.]/.test(tail)&&providerVoice.test(words)?' ':phrase;
    }));
  const speech=mestre.videoVoice(voiceRequest.replace(/\b(?:sem (?:musica|trilha(?: sonora)?|legendas?) (?:e |mas )?){1,3}(?=(?:com |use |inclua |adicione )(?:uma? |a |o )?(?:voz|narracao|locucao|eleven ?labs)\b|narre\b)/g,''));
  if(noVoice||keep)speech.allowed=speech.dub=false;
  const photosOnly=/(?<!\bnao )\b(?:so|apenas|somente|exclusivamente) (?:com |usando |use |as |os |minhas? |meus? )*(?:fotos?|fotografias?|imagens|imagem|mockups?)\b/.test(s);
  const noThirdParty=denied('(?:videos?|cenas?|clipes?|filmagens|materiais|conteudos?|midias?) (?:de terceiros?|extern[oa]s?)|material de terceiros?|terceiros?');
  const noTiktok=photosOnly||noThirdParty||denied('tik ?tok|(?:cenas?|videos?|clipes?|filmagens) (?:do|de) tik ?tok');
  const shelf=/(?<!\bnao )\b(?:so|apenas|somente|exclusivamente) (?:\w+ ){0,8}acervo\b|\b(?:cenas?|videos?|clipes?|filmagens)(?: do tik ?tok)? (?:ja |disponiveis |salv[oa]s? )*(?:do|no) acervo\b/.test(s);
  const blocked=/\b(?:sem|nao) (?:quero |precisa |que |voce )*(?:baixe|baixar|busque|buscar|pesquise|pesquisar|procure|procurar)\b/;
  const web=!noTiktok&&!shelf&&!/\b(?:cenas?|videos?|filmagens) (?:reais|real) do tik ?tok (?:do|no) acervo\b/.test(s)&&!mestre.noWeb(s)&&!blocked.test(s)&&!denied('web|internet|pesquisa|download|buscar|pesquisar|procurar|baixar');
  const links=message.match(/https:\/\/(?:www\.|m\.)?tiktok\.com\/[^\s<>"]+/ig)?.map(x=>x.replace(/[).,;]+$/,''))||[];
  const urls=web?links:[];
  const onlyNew=/\b(?:so|somente|apenas|exclusivamente) (?:cenas?|filmagens|videos?|clipes?|materiais?) (?:nov[oa]s?|inedit[oa]s?)\b/.test(s)||
    /\b(?:so|somente|apenas|exclusivamente) (?:nov[oa]s?|inedit[oa]s?) (?:cenas?|filmagens|videos?|clipes?|materiais?)\b/.test(s)||
    /\bsem (?:recorrer|voltar) ao acervo\b|\bnao (?:pode |deve )?(?:recorrer|recorra|usar|use) (?:ao |o )?acervo\b/.test(s)||
    denied('acervo|(?:cenas?|filmagens|videos?|clipes?|materiais?) (?:do acervo|antig[oa]s?)');
  const allowArchive=!onlyNew&&/\b(?:pode usar o acervo|ou do acervo|se (?:nao|falhar)\b.{0,68}\b(?:us[ae]r?|aproveit[ae]r?|recorr[ae])\b.{0,64}\bacervo)\b/.test(s);
  // “Sem buscar novas cenas do TikTok” restringe a busca, não exige o uso
  // dessa fonte. “Para o TikTok” define destino, não origem da filmagem.
  const source=s.replace(new RegExp(blocked.source+' (?:nov[oa]s? |videos? |cenas? |clipes? |filmagens |do |de |no |o ){0,5}tik ?tok\\b','g'),' ')
    .replace(/\b(?:para|pra|(?:no )?formato do) (?:o )?tik ?tok\b/g,' ');
  const required=!noTiktok&&(urls.length>0||/\btik ?tok\b/.test(source));
  const wantNew=onlyNew||/\b(?:busque|buscar|pesquise|pesquisar|procure|baixe|(?:nov[oa]s?|inedit[oa]s?) (?:cenas?|videos?|filmagens|clipes?)|(?:cenas?|videos?|filmagens|clipes?) (?:nov[oa]s?|inedit[oa]s?))\b/.test(s);
  if(onlyNew&&required&&!web)throw bad('Para usar somente vídeos inéditos do TikTok, permita a busca ou envie as novas cenas.');
  const fresh=web&&(urls.length>0||wantNew&&/\btik ?tok\b/.test(s));
  return {length,music,openTimeline,reuse,previousVoice,speech,urls,links,allowArchive,required,noTiktok,noThirdParty,photosOnly,fresh,web,
    price:!wantsPrice(message)?'':(request.match(/R\$\s*\d{1,6}(?:[.,]\d{2})?\b/i)?.[0]??null),
    captions:!denied('legendas?|texto'),real:!photosOnly&&!denied('cenas reais|filmagens reais|videos reais')&&/\b(?:cenas reais|filmagens reais|videos reais)\b/.test(s)};
}
function json(text){
  try{return JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''))}catch{return null}
}
function capacity(x){
  return x.kind==='image'?155:Math.min(Math.floor(x.duration*30+.0001),100);
}
// Quando a abertura contrapõe cores, só escolher entre as tomadas
// aprovadas pelo UGC. Uma filmagem neutra pode cobrir o início da pergunta.
function alignOpening(picked,cues,footage){
  const palette=/\b(?:azul|amarel[oa]|verde|vermelh[oa]|laranja|roxo|rosa|preto|branco|marrom)\b/g;
  const colors=text=>(normalize(text).match(palette)||[]).map(c=>c.replace(/(amarel|vermelh)a$/,'$1o'));
  const first=cues[0],second=cues[1];
  if(!first||!second||second.startUs>3500000||!footage(picked[0]))return;
  const a=colors(first.text),b=colors(second.text);
  if(a.length!==1||b.length!==1||a[0]===b[0])return;
  const head=picked.slice(0,5).filter(x=>footage(x)&&x.target!=null&&x.target<=105);
  const matching=c=>head.find(x=>colors(x.label).length===1&&colors(x.label)[0]===c);
  const x=matching(a[0]),y=matching(b[0]);
  if(!x||!y||x===y)return;
  const neutral=head.find(z=>!colors(z.label).length);
  const lead=neutral&&capacity(x)+12<Math.round(first.endUs*30/1e6)?[neutral,x,y]:[x,y];
  for(const z of lead)picked.splice(picked.indexOf(z),1);
  if(neutral&&lead.includes(neutral))neutral.target=0;
  x.target=lead.length===3?Math.max(0,Math.round(first.endUs*30/1e6)-capacity(x)):0;
  y.target=Math.round(second.startUs*30/1e6);
  picked.unshift(...lead);
}
// Um marcador do editor é aproximado. Uma palavra exclusiva da descrição
// da cena dá um segundo ponto de referência, já no relógio da locução.
function alignSubjects(picked,cues,words,cover,frames,locked){
  const common=new Set('para pelo pela pelos pelas esse essa esta este isso aqui hoje voce voces pode como quando mais menos muito ainda depois antes dois duas tres cinco cada todo toda todos tudo mesmo mesma fazer usar sobre onde sera tambem cena video foto imagem produto oficial bonus junto juntos'.split(' '));
  const labels=picked.map(x=>new Set(normalize(x.label).split(' ')));
  const index=new Map();
  for(const [i,label] of labels.entries())for(const token of label){
    if(token.length>=4&&!common.has(token))index.set(token,index.has(token)?-1:i);
  }
  const frame=us=>Math.round(us*30/1e6);
  for(const [cueIndex,cue] of cues.entries()){
    const spoken=words.filter(w=>w.startUs>=cue.startUs&&w.startUs<cue.endUs);
    const hits=new Map();
    for(const w of spoken.length?spoken:[cue])for(const token of normalize(w.text).split(' ')){
      const i=index.get(token);
      if(!(i>=0)||picked[i].id===cover.id)continue;
      const hit=hits.get(i)||{first:frame(w.startUs),count:0};
      hit.last=frame(w.endUs);hit.count++;hits.set(i,hit);
    }
    for(const [i,h] of hits){
      const x=picked[i],distance=Math.abs((x.target??frame(cue.startUs))-frame(cue.startUs));
      if(h.count===1&&distance>120)continue;
      const score=h.count*180-distance;
      // Uma enumeração pode atravessar a troca de legenda. Preserve as
      // palavras das duas metades, mesmo quando a tomada só cobre os nomes.
      if(x.match?.cueIndex===cueIndex-1&&h.first-x.match.wordEnd<=32){
        // Sem locução, duas frases podem durar mais que a própria cena.
        // Priorize o início da demonstração e evite centralizar o plano
        // entre as legendas, deixando a primeira sobre o assunto anterior.
        const end=!spoken.length?Math.min(h.last,x.match.wordStart+capacity(x)):h.last;
        x.match={score:x.match.score+score,first:x.match.wordStart,last:end,
          wordStart:x.match.wordStart,wordEnd:end,cueIndex,precise:!!spoken.length};
        continue;
      }
      if(x.match&&score<=x.match.score)continue;
      const fits=frame(cue.endUs)-frame(cue.startUs)<=capacity(x);
      x.match={score,first:fits?frame(cue.startUs):h.first,last:fits?frame(cue.endUs):h.last,
        wordStart:h.first,wordEnd:h.last,cueIndex,precise:!!spoken.length};
    }
  }
  // Uma ficha pode ser citada pelo nome antes do passo decisivo. Até a
  // última palavra da demonstração, prefira a ficha ao plano seguinte. Se
  // o trecho inteiro não couber, priorize a ação, sem congelar uma tomada.
  if(!locked&&words.length)for(const [i,x] of picked.entries()){
    if(!x.demonstration||x.kind!=='image'||!x.match||x.id===cover.id)continue;
    const m=x.match;
    const target=x.target??m.first;
    for(const c of cues){
      const end=frame(c.endUs),start=frame(c.startUs);
      if(end<=m.last||end>target+capacity(x)+46||start>m.last+65)continue;
      const distinct=normalize(c.text).split(' ').some(t=>index.get(t)===i);
      if(!distinct)continue;
      m.last=m.wordEnd=end;
      m.first=Math.max(m.first,end-capacity(x));
      m.wordStart=Math.max(m.first,m.wordStart);
      m.precise=true;
    }
  }
  // Se o material anterior não chega até a fala, use uma apresentação
  // intermediária do kit em vez de congelar ou duplicar uma filmagem.
  if(locked||picked.length>=19||picked.slice(0,-1).some(x=>x.id===cover.id))return;
  let room=0,at=0;
  for(const [i,x] of picked.entries()){
    room+=capacity(x);
    if(i>0&&x.match&&x.match.last-room>(x.match.score>220?8:24)){at=i;break}
  }
  if(at&&picked.reduce((sum,x)=>sum+minFrames(x),32)<=frames)
    picked.splice(at,0,{...cover,target:null,insert:true});
}
const minFrames=x=>x.kind==='image'?32:Math.min(27,Math.round(capacity(x)*.8));
// A duração é resolvida em quadros inteiros. Cortes próximos à troca de frase
// têm preferência. Fotos recebem movimento, uma câmera nunca é esticada.
function sequence({media,decision,cues,words=[],frames,required,real,locked=false}){
  const map=new Map(media.map(m=>[m.id,m])),used=new Set(),picked=[];
  // Após uma revisão da fala, reaproveite inclusive as repetições intencionais.
  // Os tempos anteriores orientam os cortes quando a nova fala muda de duração.
  if(locked){
    const before=media.reduce((sum,m)=>sum+m.frames,0);
    let at=0;
    for(const m of media){
      picked.push({...m,target:Math.round(at*frames/before)});
      at+=m.frames;
    }
  }
  const cover=locked?picked.at(-1):map.get(decision?.cover);
  if(cover?.kind!=='image'||!locked&&!Array.isArray(decision?.order))throw bad('Não consegui identificar o mockup do produto. Anexe uma imagem nítida do kit completo.');
  const marks=cues.map(c=>Math.round(c.startUs*30/1e6));
  if(!locked)for(const item of decision.order){
    const m=map.get(item?.id||item);
    if(!m||used.has(m.id)||capacity(m)<19)continue;
    used.add(m.id);
    picked.push({...m,target:Number.isInteger(item?.cue)?marks[item.cue]??null:null});
    if(picked.length===18)break;
  }
  const footage=m=>required?tiktok(m):m.kind==='video';
  if(!picked.length||(required||real)&&!picked.some(footage))
    throw bad('Não encontrei uma tomada real adequada, sem textos sobrepostos. Escolha outra fonte ou acrescente filmagens ao projeto.');
  if(!locked&&(required||real)&&!footage(picked[0]))picked.unshift(...picked.splice(picked.findIndex(footage),1));
  if(picked.at(-1)?.id!==cover.id)picked.push({...cover,target:null});
  if(!locked)alignOpening(picked,cues,footage);
  alignSubjects(picked,cues,words,cover,frames,locked);
  while(!locked&&picked.length>2&&picked.reduce((a,x)=>a+minFrames(x),0)>frames){
    const remove=picked.findLastIndex((x,i)=>i>0&&i<picked.length-1&&!x.match&&x.kind==='video');
    picked.splice(remove>0?remove:-2,1);
  }
  if(picked.length<2||picked.reduce((sum,x)=>sum+capacity(x),0)<frames)throw bad('As cenas adequadas são curtas para a fala. Adicione mais filmagens ou escolha uma duração menor.');
  // A 30 fps, ~2,47 s ajudam a ler o nome do primeiro plano no CapCut.
  // Reserve todos os demais cortes e não atrase uma demonstração já
  // sincronizada à fala para alcançar esse tempo. Nunca congele uma fonte.
  let openingRoom=frames;
  for(let i=picked.length-1;i>0;i--){
    const shot=picked[i];
    openingRoom=Math.min(openingRoom-minFrames(shot),shot.match?.wordStart??Infinity);
  }
  const readable=capacity(picked[0])>=74&&openingRoom>=74;
  const edges=new Map([[0,{cost:0}]]),tables=[edges];
  const near=Array.from({length:frames+1},(_,end)=>marks.length?Math.min(22,...marks.map(t=>Math.abs(t-end))):0);
  for(const [i,x] of picked.entries()){
    const next=new Map(),max=capacity(x),still=x.kind==='image',last=i===picked.length-1;
    const opening=i===0&&readable;
    const ideal=opening?74:still?(last?105:62):Math.min(49,max);
    const min=minFrames(x);
    const weight=x.match?.precise?1.2:.17;
    for(const [start,row] of tables[i]){
      const fit=x.match?.first!=null ? (x.match.wordStart!==x.match.first ? .17 : weight)*Math.max(0,start-x.match.first)**2+.002*(start-x.match.first)**2 :
        x.target!=null?Math.min(48,((start-x.target)/(still?10:17))**2):0;
      for(let n=min;n<=max;n++){
        const end=start+n;
        if(end>frames||last&&end!==frames)continue;
        const early=x.match ? (x.match.wordEnd!==x.match.last ? .17 : weight)*Math.max(0,x.match.last-end)**2 : 0;
        const cost=row.cost+fit+early+(opening&&n<74?9:0)+((n-ideal)/(still?24:14))**2+(last?0:near[end]*.085);
        if(cost<(next.get(end)?.cost??Infinity))next.set(end,{cost,start});
      }
    }
    tables.push(next);
  }
  if(!tables.at(-1).has(frames))throw bad('A duração não comporta estes cortes. Peça um vídeo sem duração fixa ou use mais material.');
  let end=frames;
  for(let i=picked.length-1;i>=0;i--){
    const {start}=tables[i+1].get(end);
    picked[i].frames=end-start;end=start;
  }
  return {picked,cover};
}
// Só reposicione texto sem voz. A faixa narrada segue o relógio do áudio.
function alignSilentCues(cues,picked){
  let frame=0;
  for(const shot of picked){
    const startUs=Math.ceil(frame*1000/30)*1000;
    frame+=shot.frames;
    const endUs=Math.floor(frame*1000/30)*1000;
    const m=shot.match;
    if(!m||m.precise||shot.kind!=='video')continue;
    const block=cues.filter((c,i)=>Math.round(c.startUs*30/1e6)>=m.first&&i<=m.cueIndex);
    if(!block.length)continue;
    const a=Math.max(startUs,block[0].startUs);
    const lengths=block.map(c=>Math.max(900000,Math.ceil(c.text.length*1e6/20)));
    const total=lengths.reduce((s,n)=>s+n,0),gaps=(block.length-1)*60000;
    // Preserve a leitura se o texto precisar de alguns quadros após o corte.
    // Nunca avance a próxima frase nem antecipe uma demonstração.
    const b=Math.min(Math.max(endUs,a+total+gaps),block.at(-1).endUs);
    const available=b-a-gaps;
    if(available<total||a===block[0].startUs&&b===block.at(-1).endUs)continue;
    let at=a;
    for(const [i,c] of block.entries()){
      c.startUs=at;
      c.endUs=i===block.length-1?b:at+Math.floor(available*lengths[i]/total);
      at=c.endUs+60000;
    }
  }
}
// Refaça os cortes usando só os arquivos atuais do acervo. Nenhum caminho
// ou URL da execução anterior pode ser usado para abrir um arquivo.
const unavailableCuts=()=>{throw bad('Os mesmos cortes não cabem nos materiais atuais. Confira as fontes e a duração da prévia anterior.')};
function previousShots({media,shots,endFrames,required,real}){
  if(!Array.isArray(shots)||shots.length<2||shots.length>20)unavailableCuts();
  const map=new Map(media.map(m=>[m.id,m]));
  const match=s=>{
    const m=map.get(s.id);
    if(!m||m.source!==s.source||(m.start||0)!==s.start||!Number.isInteger(s.frameCount)||
       s.frameCount<1||s.frameCount>capacity(m))unavailableCuts();
    return m;
  };
  const last=shots.at(-1),cover=match(last);
  if(cover.kind!=='image'||endFrames&&(!last.card||last.frameCount!==endFrames))unavailableCuts();
  const picked=(last.card?shots.slice(0,-1):shots).map(s=>{
    if(s.card)unavailableCuts();
    return {...match(s),frames:s.frameCount};
  });
  if(picked.length<2||picked.length>19||picked.at(-1).id!==cover.id)unavailableCuts();
  if(required&&!picked.some(tiktok)||real&&!picked.some(m=>m.kind==='video'))unavailableCuts();
  return {picked,cover};
}
function replayShots({media,shots,frames,endFrames,required,real}){
  const {picked,cover}=previousShots({media,shots,endFrames,required,real}),last=shots.at(-1);
  // Nas prévias antigas havia até um segundo de sobra entre a fala e o cartão.
  // Só ajuste a duração do último mockup, preservando todos os cortes anteriores.
  if(last.card&&!endFrames){
    const delta=frames-picked.reduce((sum,s)=>sum+s.frames,0);
    const tail=picked.at(-1);
    if(Math.abs(delta)>30||tail.frames+delta<minFrames(tail)||tail.frames+delta>capacity(tail))unavailableCuts();
    tail.frames+=delta;
  }
  if(picked.reduce((total,s)=>total+s.frames,0)!==frames)unavailableCuts();
  return {picked,cover};
}
function review({row,timeline:t,frames,shots,voice,captions,music}){
  const ok=row.quality?.checks;
  if(!ok?.decoded||!ok.geometry||!ok.timing||!ok.codecs||t.frames!==frames||t.width!==1080||t.height!==1920||
     t.fps.num!==30||t.fps.den!==1||t.clips.length!==shots.length||t.clips.some((c,i)=>c.frames!==shots[i].frames))
    throw bad('A prévia não passou na verificação de resolução, duração e cortes.');
  const end=1e6*(frames-(shots.at(-1).card?shots.at(-1).frames:0))/30;
  if(!!t.cues.length!==captions||t.titleCues.length||t.cues.some((c,i)=>c.endUs<=c.startUs||
    c.startUs<(t.cues[i-1]?.endUs||0)||c.endUs>end+1e3)||captions&&!row.files.srt)
    throw bad('A revisão identificou texto sobre a oferta ou uma falha de sincronização.');
  if(voice&&!row.files.voice||music&&!row.files.music||voice&&
     (!row.quality.verification?.audible||!(row.quality.verification.correlation>=.60)))
    throw bad('A revisão não confirmou a voz e as faixas de áudio na prévia.');
  return (row.quality.warnings||[]).filter(w=>voice||music||w!=='Sem som audível na exportação.');
}
// Perfil do acervo: comprovação da oferta por exemplos de uso, amostra interna,
// apresentação do conjunto e retorno ao produto no CTA. Os IDs nunca são paths.
// Perfil de guia. Cada ficha entra na primeira menção da sua seção.
// Os vídeos ocupam as pausas, sem empurrar a próxima ilustração.
function guidePlan(k,decision,words,frames){
  const s=k.showcase, byId=new Map(k.media.map(x=>[x.id,x]));
  const cover=byId.get(s.cover);
  const keys=[s.cover,s.detail,...s.examples,...s.extras];
  const points=keys.map(id=>{
    const w=words.find(w=>s.anchors[id].includes(normalize(w.text)));
    if(!w)throw bad('A locução não identificou a amostra do guia.');
    return {id,at:Math.round(w.startUs*30/1e6)-4};
  });
  points.push({id:s.cover,at:Math.min(frames-50,Math.max(frames-99,(matchesCTA(words)??frames-53)-26))});
  let top=frames;
  for(const pt of points.slice().reverse()){pt.at=Math.min(pt.at,top-52);top=pt.at}
  if(top<30)throw bad('A fala não deixa espaço para a abertura do guia.');
  const order=Array.isArray(decision?.order)?decision.order:[];
  const pool=[...new Set([byId.get(s.opening),...order.map(x=>byId.get(x?.id)),...k.media])].filter(x=>x?.kind==='video'&&x.id!==s.result);
  const picked=[];
  let pos=0;
  function add(m,n){
    if(!m||n<12||n>capacity(m))throw bad('O tempo do guia não cabe nas cenas. Confira a duração e o acervo.');
    picked.push({...m,frames:n});pos+=n;
  }
  function videoTo(end){
    while(pos<end){
      const m=pool.shift(),gap=end-pos;
      if(!m)throw bad('Faltam filmagens para preencher a demonstração do guia.');
      const n=Math.min(gap,capacity(m));
      add(m,gap>n&&gap-n<28?gap-28:n);
    }
  }
  videoTo(top);
  for(const [i,pt] of points.entries()){
    const end=points[i+1]?.at??frames,gap=end-pos;
    const preferred=i===0?84:i===points.length-2?87:126;
    add(byId.get(pt.id),gap>preferred+28?preferred:gap);
    videoTo(end);
  }
  if(picked.length>19)throw bad('Excesso de cortes para o guia.');
  return {picked,cover};
}
function showcasePlan(k,decision,words,frames){
  if(k.showcase.format==='guia')return guidePlan(k,decision,words,frames);
  const s=k.showcase,all=new Map(k.media.map(m=>[m.id,m]));
  const cover=all.get(s.cover),result=all.get(s.result);
  const recs=Array.isArray(decision?.order)?decision.order:[];
  const matches=(id,from=0)=>{
    const keys=s.anchors[id]||[];
    const hit=words.find(w=>w.startUs>=from&&keys.includes(normalize(w.text)));
    return hit&&Math.round(hit.startUs*30/1e6);
  };
  const videos=k.media.filter(m=>m.kind==='video');
  const listed=recs.map(r=>all.get(r?.id)).filter(m=>m?.kind==='video'&&m.id!==s.result);
  const ordered=[...new Set([all.get(s.opening),...listed,...videos.filter(m=>m!==result)])];
  const inserts=[];
  const proof=matches(s.cover)??Math.round(frames*.48);
  function insert(id,pos,preferred){
    if(pos==null||!all.has(id))return;
    inserts.push({...all.get(id),pos,preferred});
  }
  for(const id of s.examples){
    const pos=matches(id);
    if(pos!=null&&pos<proof)insert(id,Math.max(55,pos-5),52);
  }
  insert(s.cover,Math.max(80,proof-6),85);
  insert(s.detail,Math.max(proof+55,matches(s.detail,proof*1e6/30)??proof+87),88);
  for(const id of s.extras)insert(id,matches(id,proof*1e6/30),66);
  // Se a explicação volta a um exemplo, mostrar a ficha e depois a
  // peça correspondente até o primeiro bônus. Não preencher com outro projeto.
  const detail=inserts.find(x=>x.id===s.detail);
  const endDetail=Math.min(...inserts.filter(x=>s.extras.includes(x.id)&&x.pos>detail.pos).map(x=>x.pos));
  const subject=s.examples.map(id=>({id,pos:matches(id,detail.pos*1e6/30)}))
    .filter(x=>x.pos>=detail.pos&&x.pos<Math.min(endDetail,detail.pos+90)).sort((a,b)=>a.pos-b.pos)[0];
  if(subject&&Number.isFinite(endDetail)){
    for(const extra of inserts.filter(x=>s.extras.includes(x.id))){
      const next=inserts.filter(x=>x.pos>extra.pos).sort((a,b)=>a.pos-b.pos)[0];
      extra.preferred=next?Math.min(next.pos-extra.pos,capacity(extra)):96;
    }
    const span=endDetail-detail.pos;
    if(span>=74&&span<=capacity(detail)*2){
      const split=Math.max(span-capacity(detail),Math.min(capacity(detail),span-36,Math.round(span*.56)));
      detail.preferred=split;
      insert(subject.id,detail.pos+split,span-split);
    }
  }
  inserts.sort((a,b)=>a.pos-b.pos);
  const tail=Math.min(frames-30,Math.max(frames-117,(matchesCTA(words)??frames-55)-29));
  insert(s.cover,tail,frames-tail);
  // Preserve o ponto de entrada da fala. Reserve leitura mínima mesmo se o
  // locutor enumera dois exemplos seguidos, e espaço para a ação de abertura.
  let ceiling=frames;
  for(const x of inserts.slice().reverse()){
    x.pos=Math.min(x.pos,ceiling-(x.id===s.cover?50:34));ceiling=x.pos;
  }
  if(ceiling<24)throw bad('A fala não deixa tempo para demonstrar as peças.');
  // Tente primeiro o ritmo editorial do UGC. Para falas mais longas,
  // recalcule a distribuição antes de renderizar, sem repetir nem congelar cenas.
  for(const mode of [0,1,2,3]){
    const picked=[],remaining=ordered.slice();
    let at=0,ok=true;
    for(const [i,m] of inserts.entries()){
      while(m.pos>at){
        const gap=m.pos-at;
        const last=picked.at(-1);
        if(last&&gap<22&&last.frames+gap<=capacity(last)){last.frames+=gap;at+=gap;break}
        if(!remaining.length||picked.length+inserts.length-i>=19){ok=false;break}
        let j=0;
        if(at>0){
          const options=remaining.map((v,index)=>({index,n:capacity(v)}));
          const score=({index,n})=>Math.min(n,gap)-index*(mode===0?5:mode===1?2:0)-
            (gap>n&&gap-n<23?35:0)-Math.max(0,n-gap)*.22;
          j=options.sort((a,b)=>score(b)-score(a))[0].index;
        }
        const v=remaining.splice(j,1)[0];
        let n=Math.min(gap,capacity(v));
        if(gap-n>0&&gap-n<22&&n>42)n=gap-22;
        picked.push({...v,frames:n});at+=n;
      }
      if(!ok)break;
      const span=(inserts[i+1]?.pos??frames)-at;
      const preferred=Math.min(capacity(m),m.preferred+[0,17,38,103][mode]);
      const n=span<=preferred+29?Math.min(span,capacity(m)):preferred;
      picked.push({...m,frames:n});at+=n;
    }
    if(ok&&at===frames&&picked.length<=19&&picked.every(x=>x.frames>=14&&x.frames<=capacity(x))&&
       picked[0].kind==='video'&&picked.at(-1).id===cover.id)return {picked,cover};
  }
  throw bad('A demonstração não cabe nos planos disponíveis. Reduza a locução ou acrescente cenas.');
}
function matchesCTA(words){
  const w=words.findLast(w=>normalize(w.text)==='toque')||words.findLast(w=>normalize(w.text)==='saiba');
  return w&&Math.round(w.startUs*30/1e6);
}
function backdrops(picked,media,s){
  const videos=media.filter(m=>m.kind==='video');
  const candidates=videos.filter(m=>!picked.some(x=>x.id===m.id)&&m.id!==s.result);
  const assembly=picked.filter(x=>x.kind==='video'&&x.id!==s.opening);
  const proof=picked.findIndex(x=>x.id===s.detail);
  const result=videos.find(m=>m.id===s.result);
  let cursor=0;
  for(const [i,x] of picked.entries()){
    if(x.kind!=='image')continue;
    x.arrow=i===picked.length-1;
    x.backdrop=x.arrow?result:i>=proof&&proof>=0&&assembly.length?assembly[(i-proof)%assembly.length]:candidates[cursor++]||videos[(i+2)%videos.length];
    if(s.format==='guia'){
      x.guide=true;
      const backgrounds=videos.filter(m=>m.id!==s.opening&&m.id!==s.result);
      x.backdrop=x.arrow?result:backgrounds[(i+2)%backgrounds.length]||result;
    }
    if(!x.backdrop)throw bad('Falta uma filmagem aprovada para o fundo da demonstração.');
  }
}

module.exports={showcasePlan,backdrops,familyFaith,faithDirection,choose,options,hasPrice,wantsPrice,scriptIssue,normalize,clean,tiktok,json,sequence,alignSilentCues,review,capacity,replayShots,previousShots};
