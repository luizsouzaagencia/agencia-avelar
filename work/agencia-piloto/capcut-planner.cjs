'use strict';

// Planejamento local. O roteiro não autoriza gastos, publicação ou uso de mídia externa.
const {randomUUID}=require('node:crypto');
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
function clean(value,max=100){
  if(value==null)return '';
  if(typeof value!=='string'||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value))
    fail(Number.isFinite(max)?'Texto inválido ou acima de '+max+' caracteres.':'Texto inválido no pedido.');
  return value.trim().replace(/\s+/g,' ');
}
const locales={
  BR:['pt-BR','brasil|brasileir[oa]'],PT:['pt-PT','portugal|portugues europeu'],
  MX:['es-MX','mexico|mexican[oa]'],ES:['es-ES','espanha|espanol de espana|espanhol europeu'],
  CO:['es-CO','colombia|colombian[oa]'],US:['en-US','estados unidos|eua|usa|ingles americano'],
  GB:['en-GB','reino unido|uk|inglaterra|ingles britanico'],FR:['fr-FR','franca|frances'],
  IT:['it-IT','italia|italiano'],DE:['de-DE','alemanha|alemao']
};
function countryCode(name){
  const n=norm(clean(name,64));
  const found=Object.keys(locales).find(k=>new RegExp('^(?:'+k+'|'+locales[k].join('|')+')$','i').test(n));
  return found||n.toUpperCase();
}
const sizes=['9:16','4:5','1:1','16:9'];
const schema={
  pace:['soft','normal','fast'],captionStyle:['clean','dynamic','classic','bold'],
  animation:['fade','lift','pop','none'],transition:['cut','dissolve','fade','match'],
  position:['bottom','center','top'],format:sizes,language:Object.values(locales).map(x=>x[0]),
  cutSeconds:[0.2,120],motion:[0,100],weight:[100,900],musicVolume:[0,1],
  color:/^#[\da-f]{6}$/i,accent:/^#[\da-f]{6}$/i,font:/^[\p{L}\p{N} ._-]{1,60}$/u,
  framing:120,opening:140,ending:140,music:90,sfx:90,preset:90,cta:140,
  captions:'boolean',removePauses:'boolean'
};
function settings(obj={},onlyPreset=false){
  if(!obj||typeof obj!=='object'||Array.isArray(obj))fail('Configuração inválida.');
  const out={};
  for(let [k,v] of Object.entries(obj)){
    if(!Object.hasOwn(schema,k)||(onlyPreset&&['preset','format','cta','captions','language','removePauses'].includes(k)))fail('Configuração não reconhecida.');
    const rule=schema[k];
    if(typeof v==='string')v=clean(v,typeof rule==='number'?rule:100);
    if(Array.isArray(rule)&&typeof rule[0]==='number'&&typeof v==='string'&&/^\d+(\.\d+)?$/.test(v))v=Number(v);
    const ok=rule==='boolean'?typeof v==='boolean':rule instanceof RegExp?typeof v==='string'&&rule.test(v):
      typeof rule==='number'?typeof v==='string'&&v.length>0:
      typeof rule[0]==='string'?rule.includes(v):Number.isFinite(v)&&v>=rule[0]&&v<=rule[1]&&(['cutSeconds','musicVolume'].includes(k)||Number.isInteger(v));
    if(!ok)fail('Confira a configuração de '+k+'.');
    out[k]=v;
  }
  return out;
}

// Fichas editoriais independentes da disponibilidade de fontes e faixas no Mac.
const presets=Object.freeze([
  ['UGC Natural','soft',3.8,'Helvetica Neue',600,'FFF9EE','clean','fade','Acústica leve','Ambiente','cut','Olhos no terço superior',12,'bottom','Conversa em plano próximo','Gesto de convite'],
  ['UGC Dinâmico','fast',1.6,'Arial',800,'FFF172','dynamic','pop','Pop sincopado','Cliques suaves','match','Rosto alternado com mãos',55,'bottom','Movimento já em curso','Produto em uso'],
  ['E-commerce Premium','normal',2.8,'Avenir Next',600,'E1C79A','clean','lift','Eletrônica ambiente','Toque seco','match','Produto central e margem ampla',24,'bottom','Macro da textura','Packshot limpo'],
  ['Demonstração de Produto','normal',2.5,'Arial',700,'A6FBE4','clean','lift','Instrumental rítmica','Som de uso','cut','Mãos e objeto inteiros',32,'top','Ação no primeiro quadro','Último passo em plano aberto'],
  ['Resposta Direta','fast',1.8,'Helvetica Neue',800,'FFDC65','bold','pop','Pulso curto','Acento na ação','cut','Alternar rosto e prova',45,'bottom','Pergunta com situação real','CTA sustentado'],
  ['Minimalista','soft',4.6,'Helvetica Neue',500,'EBF3F0','clean','none','Ambiente discreto','Sem efeitos','cut','Espaço negativo',7,'bottom','Objeto em silêncio','Assinatura estática'],
  ['Luxo','soft',5.2,'Georgia',500,'E7C486','classic','fade','Cordas','Ambiência de sala','dissolve','Detalhes em perspectiva',9,'center','Luz lateral na textura','Assinatura de marca'],
  ['Educacional','normal',4,'Trebuchet MS',700,'A2EBFD','clean','lift','Piano leve','Toque por etapa','cut','Material e apresentador',17,'bottom','Questão concreta','Síntese do aprendizado'],
  ['VSL','normal',5.5,'Arial',700,'F4E581','classic','fade','Cama instrumental','Ponto de virada','fade','Apresentador central',15,'bottom','Problema contextualizado','Próximo passo explícito'],
  ['Alta Retenção','fast',1.25,'Arial',900,'BEFA70','dynamic','pop','Batida marcada','Impacto pontual','match','Pormenor e plano geral',65,'center','Ação surpreendente','Volta ao primeiro quadro'],
  ['Unboxing','normal',2.9,'Avenir Next',700,'FFC6A6','clean','lift','Lo-fi','Papel e embalagem','cut','Visão de cima',22,'top','Abrir a caixa','Componentes agrupados'],
  ['Storytelling','soft',4.2,'Georgia',500,'FEEAD0','classic','fade','Piano narrativo','Som direto','dissolve','Planos de contexto',18,'bottom','Instante decisivo','Retomar o gesto inicial'],
  ['Tutorial','normal',3.5,'Trebuchet MS',700,'88DFFF','clean','lift','Pulso discreto','Marcação de passo','cut','Detalhes sem ocultar as mãos',20,'top','Mostrar o objetivo','Revisão em contexto'],
  ['Oferta Direta','fast',2,'Arial',900,'FFB16C','bold','pop','Pop instrumental','Toque no CTA','cut','Oferta em área segura',40,'center','Produto e condição confirmada','CTA sem distrações'],
  ['Cinematográfico','soft',5,'Georgia',500,'F2E4CC','classic','fade','Atmosfera crescente','Texturas de cena','fade','Planos abertos em camadas',21,'bottom','Plano de localização','Plano final longo'],
  ['Infoproduto','normal',3.1,'Avenir Next',700,'BCE7FF','dynamic','lift','Leve e otimista','Folha virando','match','Material em uso',28,'bottom','Amostra real do conteúdo','Mostrar o conjunto'],
  ['Produto Digital','normal',2.6,'Helvetica Neue',600,'8DF2DF','clean','lift','Sintetizador leve','Clique de interface','match','Interface com foco na ação',29,'top','Tela em funcionamento','Tela final legível'],
  ['Produto de Beleza','soft',3.2,'Avenir Next',500,'FFD6DC','classic','fade','R&B suave','Som da aplicação','dissolve','Pele sem filtros e textura',16,'bottom','Close do produto','Rotina em plano médio'],
  ['Produto para Casa','normal',3.4,'Avenir Next',600,'FAE6B7','clean','fade','Violão acústico','Som do ambiente','match','Objeto em escala no ambiente',23,'bottom','Cômodo habitado','Plano do ambiente completo'],
  ['Criativo Institucional','soft',4.5,'Helvetica Neue',600,'A6D5FF','classic','fade','Instrumental sóbria','Som do espaço','dissolve','Equipe e local de trabalho',14,'bottom','Atividade da equipe','Assinatura e contato'],
  ['Filme de marca','soft',4.8,'Avenir Next',500,'EFE3CE','clean','fade','Instrumental ambiente','Sem efeitos','cut','Matéria e luz, sem recortar o objeto',12,'bottom','Detalhe e luz lateral','Assinatura em plano aberto']
].map(([name,pace,cutSeconds,font,weight,accent,captionStyle,animation,music,sfx,transition,framing,motion,position,opening,ending],i)=>
  Object.freeze({name,id:'preset-'+(i+1),custom:false,pace,cutSeconds,font,weight,color:'#FFFFFF',accent:'#'+accent,captionStyle,animation,music,sfx,transition,framing,motion,position,opening,ending})));
const fieldNames=['brand','product','country','campaign'];
function context(input={}){
  const message=clean(input.message,Infinity),n=norm(message);
  const previous=input.previous?.plan||input.previous||{};
  const ctx={message};
  for(const [i,k] of fieldNames.entries()){
    const label=['marca','produto','pais','campanha'][i];
    const quoted=message.match(new RegExp('\\b'+label+'\\s*(?:[:=]\\s*([^.,;|]{1,80})|[“"]([^"”]+)[”"])','i'));
    let fromText=quoted?.[1]||quoted?.[2];
    if(k==='country')fromText=Object.keys(locales).find(c=>new RegExp('\\b(?:'+locales[c][1]+')\\b').test(n))||
      Object.keys(locales).find(c=>new RegExp('(?:para|no|na|em|pais:) (?:o |a )?'+c+'\\b','i').test(n))||fromText;
    if(!fromText&&k==='product')fromText=message.match(/\b(?:para|sobre)\s+(?:uma? |[oa] )?(?:produto |kit |curso )?[“"]([^"”]+)[”"]/i)?.[1];
    ctx[k]=clean(input[k])||clean(fromText)||clean(previous[k]);
  }
  ctx.country=countryCode(ctx.country);
  return ctx;
}
const counts={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,vinte:20,trinta:30};
const amount='(\\d+(?:[.,]\\d+)?|'+Object.keys(counts).join('|')+')';
function number(n,min,max,integer,label){
  if(typeof n==='string'&&/^\d+(?:[.,]\d+)?$/.test(n))n=Number(n.replace(',','.'));
  if(typeof n==='string'&&Object.hasOwn(counts,n))n=counts[n];
  if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))fail(label+' deve estar entre '+min+' e '+max+'.');
  return n;
}
function getFormats(value,n,previous){
  let list=value?Array.isArray(value)?value:[value]:[...n.matchAll(/\b(9|4|1|16)\s*[x:]\s*(16|5|1|9)\b/g)].map(m=>m[1]+':'+m[2]);
  if(!list.length){
    if(/\b(quadrad[oa]|feed quadrado)\b/.test(n))list.push('1:1');
    if(/\b(horizontal|youtube(?! shorts)|paisagem|vsl)\b/.test(n))list.push('16:9');
    if(/\b(vertical|stories|reels|tiktok|shorts)\b/.test(n))list.push('9:16');
    if(!list.length&&/\bfeed\b/.test(n))list.push('4:5');
  }
  if(!list.length)list=previous?.length?previous:['9:16'];
  if(!Array.isArray(list)||!list.length||list.some(f=>!sizes.includes(f)))fail('Use 9:16, 4:5, 1:1 ou 16:9.');
  return [...new Set(list)];
}
function choosePreset(input,preferred,prior,n){
  const items=[...(input.preferences?.presets||[]),...presets];
  const explicit=clean(input.preset,90);
  if(explicit){
    const selected=items.find(p=>p.id===explicit||norm(p.name)===norm(explicit));
    if(!selected)fail('Escolha um preset disponível.');
    return selected;
  }
  if(/\b(?:filme de marca|cinematografic[oa].*\bde marca|brand film)\b/.test(n))return presets.find(p=>p.name==='Filme de marca');
  const exact=items.slice().sort((a,b)=>b.name.length-a.name.length).find(p=>n.includes(norm(p.name)));
  const hint=[[/cinematografic[oa]/,'Filme de marca'],[/\bpremium\b/,'E-commerce Premium'],[/\bugc\b/,'UGC Natural'],[/decoracao|moveis|\bpara (?:a )?casa\b/,'Produto para Casa'],[/demonstracao/,'Demonstração de Produto'],[/beleza|cosmetico/,'Produto de Beleza']].find(([re])=>re.test(n));
  const base=exact||items.find(p=>p.id===preferred||norm(p.name)===norm(preferred))||items.find(p=>p.name===hint?.[1]);
  return base||prior||presets[0];
}

// Frases de abertura curtas. Textos de oferta só entram quando fornecidos pelo titular.
const phrases={
  'pt-BR':['Qual detalhe chama sua atenção?','Veja como funciona.','Por onde começar?','O que muda no dia a dia?','Faz parte da sua rotina?','Repare na diferença.','Agora olhe de perto.','Tudo começou assim.','Veja o que vem junto.','Em cena, cada detalhe.','Conheça o produto','Veja os detalhes','Saiba mais'],
  'pt-PT':['Que pormenor lhe chama a atenção?','Veja como funciona.','Por onde começar?','O que muda no dia a dia?','Faz parte do seu dia?','Compare os pormenores.','Olhe mais de perto.','Tudo começou assim.','Veja o que está incluído.','De todos os ângulos.','Conheça o produto','Veja os pormenores','Saiba mais'],
  'es-MX':['¿Qué detalle te llama la atención?','Mira cómo funciona.','¿Por dónde empezar?','¿Qué cambia en tu día?','¿Te pasa también?','Compara los detalles.','Acércate un poco.','Así empezó todo.','Mira qué incluye.','Desde todos los ángulos.','Conoce el producto','Ver detalles','Descubre más'],
  'es-ES':['¿En qué detalle te has fijado?','Así funciona.','¿Por dónde empezamos?','¿Qué cambia en tu día a día?','¿Te resulta familiar?','Fíjate en la diferencia.','Míralo de cerca.','Así empezó todo.','Esto es lo que incluye.','Desde todos los ángulos.','Descubre el producto','Ver detalles','Más información'],
  'es-CO':['¿Qué detalle le llama la atención?','Vea cómo funciona.','¿Por dónde empezar?','¿Qué cambia en su día?','¿También le pasa?','Compare los detalles.','Mire más de cerca.','Todo empezó así.','Vea qué incluye.','Desde cada ángulo.','Conozca el producto','Ver detalles','Más información'],
  'en-US':['What caught your eye?','See it in action.','Where do you start?','What changes day to day?','Look familiar?','Spot the difference.','Take a closer look.','Here’s how it started.','See what’s included.','Every angle, up close.','Explore the product','View details','Learn more'],
  'en-GB':['What stands out?','Here’s how it works.','Where to begin?','How does it fit your day?','Does this look familiar?','Compare the details.','Look a little closer.','It all started here.','What’s included?','From every angle.','Explore the range','See details','Find out more'],
  'fr-FR':['Quel détail attire votre regard ?','Voyez comment ça marche.','Par où commencer ?','Qu’est-ce qui change au quotidien ?','Ça vous parle ?','Comparez les détails.','Regardez de plus près.','Tout a commencé ici.','Voici ce qui est inclus.','Sous tous les angles.','Découvrir le produit','Voir les détails','En savoir plus'],
  'it-IT':['Quale dettaglio ti colpisce?','Ecco come funziona.','Da dove iniziare?','Cosa cambia ogni giorno?','Ti sembra familiare?','Confronta i dettagli.','Guardalo da vicino.','Tutto è iniziato qui.','Ecco cosa include.','Da ogni angolazione.','Scopri il prodotto','Vedi i dettagli','Scopri di più'],
  'de-DE':['Was fällt Ihnen auf?','So funktioniert es.','Wo anfangen?','Was ändert sich im Alltag?','Kommt Ihnen das bekannt vor?','Vergleichen Sie die Details.','Schauen Sie genauer hin.','Hier fing alles an.','Das ist dabei.','Aus jedem Blickwinkel.','Produkt entdecken','Details ansehen','Mehr erfahren']
};
const angles=[
  ['Curiosidade','Detalhe em macro, revelar o objeto na ação.'],
  ['Demonstração','Começar pelo momento de uso, sem vinheta.'],
  ['Problema e solução','Enquadrar o obstáculo real antes do gesto que o resolve.'],
  ['Benefício','Mostrar no contexto de uso a função que o material comprova.'],
  ['Identificação','Começar pela rotina de quem usa, em ponto de vista pessoal.'],
  ['Comparação','Usar dois ângulos equivalentes da mesma peça.'],
  ['Quebra de expectativa','Abrir com um gesto em movimento, revelar o contexto no corte.'],
  ['História','Abrir com o detalhe que desencadeia a sequência.'],
  ['Oferta','Organizar em quadro só os itens confirmados da oferta.'],
  ['Apresentação','Exibir a silhueta inteira e depois o acabamento.']
];
// Alternativas locais por ângulo. A direção pode concretizar a dor com o briefing.
const openings=[
  ['Onde está o erro?', 'Detalhe do que impede a tarefa, antes de revelar o contexto.'],
  ['Em que etapa você trava?', 'Mostrar a tentativa que falha, com a ação inteira em quadro.'],
  ['Travou na hora de fazer?', 'Enquadrar o obstáculo real antes do gesto que o resolve.'],
  ['O que atrasa a sua rotina?', 'Mostrar o passo que consome tempo na rotina do público.'],
  ['Isso também acontece com você?', 'Filmar a dificuldade do ponto de vista de quem a enfrenta.'],
  ['Qual das duas opções funciona?', 'Enquadrar a dúvida entre duas opções antes da escolha.'],
  ['Parecia simples até aqui?', 'Abrir no momento em que surge o imprevisto.'],
  ['De novo o mesmo problema?', 'Retomar o instante em que a dificuldade se repete.'],
  ['Falta alguma coisa para começar?', 'Mostrar o que falta para concluir a tarefa.'],
  ['Por onde começar?', 'Situar a primeira decisão difícil no ambiente de uso.']
];
function timeline(duration,firstScene,cta,angleIndex,showHook=true,salesAd=false){
  const roles=[
    [showHook?'Gancho':'Abertura',firstScene],['Contexto','Situar o produto no ambiente real do público.'],
    ['Demonstração',salesAd?'Mostrar o produto em uso e como ele resolve a dificuldade da abertura.':'Manter o gesto completo e o produto visível.'],
    ['Uso','Mostrar o detalhe que explica a função em cena.'],
    ['Evidência','Retomar o resultado visível sem promessas adicionais.'],[cta?'CTA':'Fecho',cta||'Preservar o fim da última ação.']
  ];
  const order=duration<6?[0,2,5]:duration<13?[0,1,2,5]:[0,1,2,3,4,5];
  if(!salesAd&&order.length>3&&(angleIndex===1||angleIndex===6))[order[1],order[2]]=[2,1];
  const parts=order.length===6?[0,3,7,15,22,27,30]:order.length===4?[0,6,12,23,30]:[0,8,21,30];
  const stamp=i=>Math.round(parts[i]*duration/30*1000)/1000;
  return order.map((idx,i)=>({role:roles[idx][0],action:roles[idx][1],start:stamp(i),end:stamp(i+1)}));
}
function languageFor(n,ctx,preferences,previous){
  const explicit=Object.keys(phrases).find(l=>n.includes(norm(l)));
  if(explicit)return explicit;
  for(const [word,prefix,standard] of [['portugues','pt','pt-BR'],['espanhol','es','es-MX'],['ingles','en','en-US'],['frances','fr','fr-FR'],['italiano','it','it-IT'],['alemao','de','de-DE']]){
    if(new RegExp('\\b'+word+'\\b').test(n)){
      const local=locales[ctx.country]?.[0];
      return local?.startsWith(prefix)?local:standard;
    }
  }
  return preferences.language||locales[ctx.country]?.[0]||previous.language||'pt-BR';
}
function boolHint(n,positive,negative,otherwise){
  return negative.test(n)?false:positive.test(n)?true:Boolean(otherwise);
}
function slug(s,fallback){
  return norm(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,15).toUpperCase()||fallback;
}
function plan(input={}){
  const {message,...ctx}=context(input),n=norm(message);
  const previous=input.previous?.plan||input.previous||{};
  const preferences=input.preferences||{};
  const reference=input.reference||preferences.reference;
  const prefs={...settings(preferences.settings),...settings(reference?.settings)};
  const language=languageFor(n,ctx,prefs,previous);
  if(!Object.hasOwn(phrases,language))fail('Idioma indisponível.');
  const formats=getFormats(input.format,n,previous.formats||[prefs.format||'9:16']);
  const qty=n.match(new RegExp('\\b'+amount+'\\s+(?:nov[oa]s?\\s+|diferentes?\\s+)?(?:anuncios?|criativos?|versoes|versao|ganchos?|videos?|variac(?:oes|ao)|pecas?)\\b'))?.[1]
    ||n.match(/^\/criar-(?:variacoes|ganchos|criativo)\s+(\d+)\b/)?.[1];
  const count=number(input.variants??qty??(previous.variants?.length||1),1,10,true,'Quantidade de versões');
  const len=n.replace(/(?:apenas|somente|so)\s+(?:os\s+)?(?:primeiros\s+)?\d+\s*segundos?\b/g,'').match(new RegExp('\\b'+amount+'\\s*(s|seg|segundos?|min|minutos?)\\b'));
  const seconds=input.duration??(len?number(len[1],.01,300,false,'Duração')*(len[2].startsWith('m')?60:1):previous.duration);
  const duration=seconds==null?null:number(seconds,1,300,false,'Duração');
  const controlled=/\b(?:somente|apenas|so|unicamente)\s+(?:(?:os?|as?)\s+)?(?:ganchos?|hooks?|abertura|inicio|primeir[oa]s?)\b|\b(?:teste controlado|teste a\/b|mesma edicao|variar so o gancho)\b|^\/criar-ganchos\b/.test(n);
  const mode=controlled||(!qty&&previous.mode==='hook'&&!/criativ[oa]s? diferentes|variacoes criativas/.test(n))?'hook':'creative';
  const existing=previous.variants?.[0];
  const base=choosePreset(input,prefs.preset,mode==='hook'?existing?.preset||previous.preset:previous.preset,n);
  const style=Object.fromEntries(Object.entries(prefs).filter(([k])=>Object.hasOwn(presets[0],k)||k==='musicVolume'));
  const preset={...base,...style};
  // Medições da referência são sugestões. Uma escolha explícita do titular
  // continua valendo quando ele anexa mídia depois de criar a revisão.
  const selectedPreset=Boolean(input.preset||n.includes(norm(base.name)));
  const paceChoice=/ritmo (?:mais )?(?:natural|suave|lento)/.test(n)?'soft':
    /ritmo (?:mais )?(?:rapido|acelerado|dinamico)/.test(n)?'fast':
    /ritmo (?:mais )?(?:normal|moderado)/.test(n)?'normal':null;
  const resetPace=/ritmo (?:do video de referencia|da referencia|automatico)/.test(n);
  const fixedPace=paceChoice||(resetPace?null:selectedPreset?base.pace:previous.fixedPace||null);
  const fixedStyle=selectedPreset||(!resetPace&&previous.fixedStyle===true);
  const cuts=reference?.cutSeconds??reference?.averageCutSeconds??reference?.meanSceneDuration;
  if(!fixedStyle&&!fixedPace&&!prefs.pace&&!prefs.cutSeconds&&Number.isFinite(cuts)&&cuts>=.2&&cuts<=120){
    preset.cutSeconds=Math.round(cuts*100)/100;
    preset.pace=cuts<2?'fast':cuts>3.5?'soft':'normal';
  }
  const accent=Array.isArray(reference?.palette)&&reference.palette.find(s=>typeof s==='string'&&/^#[\da-f]{6}$/i.test(s)&&
    .2126*parseInt(s.slice(1,3),16)+.7152*parseInt(s.slice(3,5),16)+.0722*parseInt(s.slice(5),16)>160);
  if(accent&&!prefs.accent&&!fixedStyle)preset.accent=accent;
  if(fixedPace)preset.pace=fixedPace;
  if(/legendas? dinamicas?/.test(n))preset.captionStyle='dynamic';
  if(/musica discreta/.test(n)){preset.music='Instrumental discreta';preset.musicVolume=.13;}
  const noMusic=/\b(?:sem|retire|remova|nao (?:use|utilize|coloque|quero|inclua|adicione|ponha))\s+(?:(?:a|uma|nenhuma) )?(?:musica|trilha)\b/;
  if(noMusic.test(n)){preset.music='Sem música';preset.musicVolume=0;}
  const captions=boolHint(n,/\b(?:legendas?|legendar|srt|subtitulos?)\b/,/\b(?:sem|remov\w*|retir\w*|nao (?:coloque|quero|adicione))\s+(?:as? )?legendas?\b/,prefs.captions??previous.captions);
  const removePauses=boolHint(n,/\b(?:cort\w*|retir\w*|elimin\w*|remov\w*|tir\w*|reduz\w*)\s+(?:as? |os? )?(?:pausas?|silencios?|respiros?)\b|sem pausas/,/(?:preserv\w*|mantenh\w*|manter|sem (?:cortar|retirar|remover)|nao (?:corte|remova)) (?:as? |os? )?(?:pausas?|silencios?|respiros?)|(?:apenas|somente) (?:adicione )?legendas?/,prefs.removePauses??previous.removePauses);
  const explicitCTA=input.cta||message.match(/\b(?:cta|chamada)\s*(?:[:=]|para|por)?\s*["“]([^”"]+)["”]/i)?.[1];
  const customCTA=clean(explicitCTA||prefs.cta,140);
  const customHook=clean(message.match(/\b(?:gancho|hook)\s*(?:[:=]|para|por)?\s*["“]([^”"]+)["”]/i)?.[1],160);
  const text=phrases[language];
  const ad=boolHint(n,/\b(?:anuncios?|ads|criativos?|vsl|oferta|publicidade|campanha|propaganda|comercial)\b/,
    /(?:apenas|somente|so) (?:adicione )?legendas?|sem (?:anuncio|publicidade|texto)/,previous.ad);
  const discreet=['Filme de marca','Cinematográfico'].includes(preset.name)&&
    !/\b(?:anuncios?|ads|criativos?|video de vendas?)\b/.test(n);
  const showHook=boolHint(n,/\b(?:ganchos?|hooks?)\b/,/sem (?:gancho|texto)|nao (?:quero |inclua )?gancho/,customHook||controlled||(previous.showHook??(ad&&!discreet)));
  const showCTA=boolHint(n,/\bcta\b/,/\b(?:sem|remova|retire|nao(?: (?:quero|inclua|coloque|use))?) (?:[ao] )?(?:cta|texto|chamada)\b/,customCTA||(previous.showCTA??(ad&&!discreet)));
  const salesAd=ad&&!discreet&&(showHook||showCTA);
  const basedOn=preferences.best&&/\b(?:melhor(?:es)? (?:desempenho|performance|cpa|roas|gancho|criativo)|vencedor\w*)\b/.test(n)?preferences.best:null;
  let lead=angles.findIndex(([a])=>a===basedOn?.angle);
  if(lead<0)lead=/demonstracao|tutorial/.test(norm(preset.name))?1:/oferta direta/.test(n)?8:/storytelling/.test(n)?7:salesAd?2:0;
  const group=[slug(ctx.brand,'MARCA'),slug(ctx.product,'PRODUTO'),slug(ctx.country,'GLOBAL')].join('_');
  const uid=randomUUID().replace(/-/g,'').slice(0,12).toUpperCase();
  const subject=ctx.product&&ctx.product.length<=26&&!(salesAd&&require('./capcut-campaign-plan.cjs').hasPrice(ctx.product))?ctx.product:'';
  const preserve=previous.language===language&&!qty&&!controlled&&!basedOn&&previous.product===ctx.product;
  const changeHook=/(?:mud|troc|alter|ajust)\w* (?:o )?gancho/.test(n);
  const changeCTA=/(?:mud|troc|alter|ajust)\w* (?:o )?cta/.test(n);
  const variants=Array.from({length:count},(_,i)=>{
    const hookIndex=(lead+i)%angles.length;
    const idx=mode==='hook'?lead:hookIndex;
    const saved=mode==='hook'?existing:null;
    const angle=saved?.angle||(ad||showHook?angles[idx][0]:'Edição');
    const firstScene=saved?.firstScene||(salesAd?openings[idx][1]:ad||showHook?angles[idx][1]:'Manter o início da fala e o enquadramento original.');
    const old=preserve&&previous.variants?.[i];
    const phraseIndex=(hookIndex+(changeHook?1:0))%angles.length;
    const phrase=salesAd&&language.startsWith('pt-')?openings[phraseIndex][0]:text[phraseIndex];
    const wording=subject&&phrase.length+subject.length<=44?subject+' · '+phrase:phrase;
    const hook=showHook?(i===0&&customHook?customHook:(!changeHook&&old?.hook)||wording):'';
    const defaultCTA=salesAd&&!changeCTA?text[12]:text[10+((mode==='hook'?0:i)+(changeCTA?1:0))%3];
    const inherited=(!changeCTA&&(saved?.cta||old?.cta))||'';
    const preferred=salesAd&&!explicitCTA?'':customCTA;
    const cta=showCTA?(preferred||inherited||defaultCTA):'';
    const order=saved?.order??(mode==='hook'?0:i);
    const vStyle={...preset};
    if(mode==='creative'&&i&&!input.preset&&!prefs.preset){
      vStyle.cutSeconds=Math.min(120,Math.max(.2,Math.round(preset.cutSeconds*[.87,1.08,.94][i%3]*100)/100));
      vStyle.motion=Math.min(100,Math.max(0,preset.motion+(i%2?6:-4)));
    }
    const id=[group,slug(angle,'AD'),'H'+String(hookIndex+1).padStart(2,'0'),'V'+String(i+1).padStart(2,'0'),uid,formats[0].replace(':','X')].join('_');
    const seconds=duration||30;
    const scenes=saved?.scenes&&duration===previous.duration&&saved.cta===cta?saved.scenes:
      !ad&&!showCTA&&!showHook?[{role:'Edição',action:firstScene,start:0,end:seconds}]:timeline(seconds,firstScene,cta,idx,showHook,salesAd);
    return {id,angle,hook,cta,firstScene,order,preset:vStyle,scenes,approval:'pending'};
  });
  return {...ctx,language,preset,mode,duration,formats,variants,captions,removePauses,ad,salesAd,showHook,showCTA,fixedPace,fixedStyle,
    platform:/facebook/.test(n)?'Facebook Ads':/instagram|reels|stories/.test(n)?'Instagram':/tiktok/.test(n)?'TikTok':/youtube/.test(n)?'YouTube':previous.platform||'',
    referenceId:reference?.id||null,basedOn:basedOn?.id||null,
    notes:[...(preferences.notes||[]),...(reference?.note?[reference.note]:[])],
    timelineSeconds:duration||30,estimated:duration==null,
    noMusic:noMusic.test(n)||!!previous.noMusic&&!/\b(?:musica|trilha)\b/.test(n),
    goals:{music:boolHint(n,/\b(?:musica|trilha)\b/,noMusic,previous.goals?.music),
      sfx:boolHint(n,/efeitos? sonoros?|sfx/,/sem (?:efeitos|sfx)/,previous.goals?.sfx),
      originalAudio:boolHint(n,/minha (?:voz|narracao)|voz original|audio original/,/substitu\w* (?:todo )?(?:o )?audio/,previous.goals?.originalAudio)},
    context:{audience:clean(input.audience||message.match(/p[uú]blico\s*[:=]\s*([^.,;|]+)/i)?.[1]||previous.context?.audience,120),
      offer:clean(input.offer||message.match(/oferta\s*[:=]\s*([^;|]+)/i)?.[1]||previous.context?.offer,160)}};
}
module.exports={presets,plan,context,settings,clean,norm,countryCode};
