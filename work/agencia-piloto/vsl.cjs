'use strict';
const quiz=require('./quiz.cjs');
const {webURL}=require('./mac-apps.cjs');
const bad=msg=>Object.assign(Error(msg),{status:400});
function spec(message,previous){
  const s=message.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const base=quiz.spec(message,previous);
  if(!base)return null;
  const convert=/\b(?:(?:esse|este|desse|deste|aquele|meu|mesmo|ultimo) quiz|quiz (?:anterior|acima|que)|(?:transforme|converta|use|aproveite) (?:o )?quiz)\b/.test(s);
  if(convert&&previous?.mode!=='perfil')throw bad('Para manter as perguntas, crie primeiro um quiz de perfil nesta conversa.');
  const editing=previous?.vsl&&/\b(?:altere|mude|edite|reescreva|ajuste|remova|adicione|troque|encurte|inclua|anterior|mantenha)\b/.test(s);
  const retain=convert||editing&&!/\b(?:perguntas?|alternativas?|opcoes|perfis|resultados?)\b/.test(s);
  let checkout=editing?previous.vsl.checkout:null;
  const link=message.match(/\b(?:checkout|botão|destino|cta|pagamento|link)(?:\s+(?:para|de|do|da|o|a|é|em|compra|venda|produto|pagamento|checkout|final))*\s*[:=–-]?\s*(https?:\/\/[^\s<>"']+)/i);
  if(/\b(?:sem|remova|retire|nao inclua|nao use) (?:o )?(?:link|checkout|botao|cta)\b/.test(s))checkout=null;
  else if(link){
    try{checkout=webURL(link[1].replace(/[.,)!]+$/,''))}
    catch{throw bad('Informe um endereço HTTPS público para o checkout, sem credenciais ou códigos privados.')}
  }
  // Conversion and scene edits keep the quiz intact. A freshly generated
  // quiz must satisfy the requested number of profiles as well as questions.
  const profileCount=retain?previous.profiles.length:base.profileCount;
  if(retain&&previous?.story&&checkout)throw bad('Esta prévia de 38 etapas está com o pagamento desativado.');
  return {vsl:true,mode:'perfil',count:retain?previous.questions.length:base.count??1,
    ...(profileCount?{profileCount}:{}),keep:retain?previous:null,checkout,editing:!!editing};
}
function prompt(request){
  if(request.keep?.story)return [
    'Entregue somente JSON no formato {"vsl":{"opening":"Seu resultado","paths":[["Fala 1","Fala 2","Fala 3"]],"cta":"Conhecer o programa"}}. Mantenha os dados do quiz anterior. O aplicativo reaproveita as 38 telas, fotos, perfis e preço. Escreva só a chave vsl.',
    'Crie exatamente '+request.keep.profiles.length+' caminhos em paths, na ordem de profiles. Cada caminho tem 3 falas exclusivas, prontas para ser narradas. Use linguagem brasileira natural, com frases curtas e diretas. Abertura é um título curto para o player. A narração começa diretamente na primeira fala. A chamada final leva à oferta. Não peça nome, dados ou respostas.',
    'Cena 1: reconheça uma situação concreta que combine com o perfil. Cena 2: mostre um exemplo prático e memorável usando o recurso do programa indicado em applications. Cena 3: conecte esse exemplo à proposta do programa e convide a ver a oferta. Varie os argumentos e o fechamento. Não copie a descrição do perfil.',
    'Escreva para quem ouve. Abra com a frase que a pessoa diria no meio do problema. Troque explicações genéricas por uma ação que ela consiga visualizar agora. Dê a cada caminho um motivo específico para continuar. No fechamento, diga o nome real do programa por extenso, quando disponível, e use o mesmo convite do botão. Evite bordões, rimas, diminutivos e fórmulas repetidas.',
    'Use entre 15 e 24 palavras em cada fala e no máximo 155 caracteres. Sem números em algarismos, títulos de cena, links, marcadores, preço, promessas de resultados, recomendações clínicas ou prescrição de treino. Sem alegar que houve compra ou publicação.'
  ].join('\n');
  return [
    request.keep?'Preserve o quiz de perfil do contexto. Devolva apenas um objeto JSON com a chave "vsl". O aplicativo manterá as perguntas e os '+request.keep.profiles.length+' perfis originais.':quiz.prompt(request)+' Acrescente a chave "vsl" na raiz do mesmo JSON.',
    'O valor de "vsl" tem a forma {"opening":"Uma abertura","paths":[["Primeira cena do perfil 1","Segunda cena do perfil 1"],["Primeira cena do perfil 2","Segunda cena do perfil 2"]],"cta":"Ver a coleção"}.',
    'A abertura da apresentação é exibida DEPOIS das perguntas. As instruções para responder vão somente na introdução do quiz. Não solicite novas escolhas em opening.',
    'Use exatamente um caminho por perfil, na ordem de profiles. Use duas ou três cenas curtas por caminho, cada uma uma fala pronta. As recomendações e os argumentos devem mudar com as respostas. Não repita o mesmo roteiro. Não peça o nome, o player já oferece personalização opcional. Escreva para leitura em voz alta sem instruções de cena. Abertura até 240 caracteres, fala até 320 e chamada até 60. Sem links, HTML, notas ou URLs. A aplicação decide o destino.'
  ].join('\n');
}
function validate(data,request){
  const original=request.keep,journey=original?.master?.journey===38&&!!original.story;
  const q=journey?quiz.validate({...original,...original.story,pitch:original.offer},
    {...request,master:{...original.master,checkout:null,events:false,sensitive:true}}):quiz.validate(original||data,request);
  const fail=msg=>{throw Object.assign(Error(msg),{code:'QUIZ_INVALID'})};
  function line(value,max){
    if(typeof value!=='string'||!value.trim()||[...value.trim()].length>max||/[\x00-\x1f<>]|https?:|www\.|[\u202a-\u202e\u2066-\u2069]/iu.test(value))fail('A abertura, as cenas e a chamada precisam de texto curto sem links.');
    return value.trim();
  }
  const v=data?.vsl;
  if(!Array.isArray(v?.paths)||v.paths.length!==q.profiles.length)fail('Faça uma sequência por perfil, na mesma ordem.');
  const paths=v.paths.map(p=>{
    if(!Array.isArray(p)||p.length<2||p.length>3)fail('Crie duas ou três cenas para cada perfil.');
    return p.map(t=>line(t,320));
  });
  const key=t=>t.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  if(new Set(paths.map(p=>key(p.join(' ')))).size!==paths.length||paths.some(p=>new Set(p.map(key)).size!==p.length))fail('Cada caminho precisa de cenas e argumentos próprios.');
  if(journey){
    if(paths.some(p=>p.length!==3)||new Set(paths.flat().map(key)).size!==paths.length*3)
      fail('Crie três falas diferentes e exclusivas para cada perfil.');
    if(/[$€£%]|\b(?:resultado[s]? garantido[s]?|cura garantida|reais|desconto|ultimas vagas)\b/i.test(paths.flat().join(' ').normalize('NFD').replace(/\p{M}/gu,'')))
      fail('Remova preços, descontos, promessas ou urgência da narração.');
  }
  return {...q,vsl:{opening:line(v.opening,240),paths,cta:line(v.cta,60),checkout:journey?null:request.checkout||null}};
}
function outline(q){
  return [quiz.outline(q),q.vsl.opening,...q.vsl.paths.map((p,i)=>[q.profiles[i].name,...p].join('\n')),q.vsl.cta,q.vsl.checkout].filter(Boolean).join('\n\n');
}
module.exports={spec,prompt,validate,outline};
