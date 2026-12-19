'use strict';
const library=require('./quiz-master.cjs');
// A quiz is data only. Both the in-chat player and the exported file use
// the same renderer and scoring rules. No model-generated code is run.
const clean=x=>String(x??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const quantities='zero um dois tres quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove vinte'.split(' ');
function stripQuestionLeadIn(message){
  // Preserve punctuation long enough to recognize a spoken lead-in like “Uma pergunta,”.
  return String(message??'').replace(/^\s*uma\s+pergunta(?:\s+r[aá]pida)?\s*[,:–—]\s*/iu,'');
}
function spec(message,previous){
  const s=clean(stripQuestionLeadIn(message));
  if(/^(?:(?:oi|agora|quiz|vsl|dinamica|por favor|me|voce|pode|quero saber|poderia) )*(?:o que|qual|quais|explique|me explique|como|por que|analise|avalie|revise|de dicas|ideias|sugira temas)\b/.test(s)||
     /\b(?:(?:sem (?:criar|gerar|montar)|nao (?:gere|crie|monte))(?: (?:um |uma |o |a )?(?:quiz|questionario|vsl)|$)|so (?:o |a )?(?:roteiro|texto|ideia|titulo))\b/.test(s))return null;
  const editing=previous&&/\b(?:anterior|mude|ajuste|refaca|altere|troque|remova|exclua|retire|reescreva|adicione|acrescente|inclua|insira|reduza|aumente|mantenha|mesmo quiz)\b/.test(s);
  const mode=/\bsem (?:gabarito|respostas? corretas?)\b/.test(s)?'perfil':
    /\b(?:conhecimento\w*|gabarito|acertos|trivia|certo ou errado|respostas? corretas?)\b/.test(s)?'conhecimento':
    /\b(?:perfis|perfil|recomend\w*|personalidade|estilo|preferencias)\b/.test(s)?'perfil':editing?previous.mode:undefined;
  const number=count=>count==='uma'?1:count==='duas'?2:/^\d+$/.test(count)?Number(count):quantities.indexOf(count);
  // A prompt can specify the length, then describe a single question
  // ("5 perguntas ... comece com uma pergunta direta"). Keep the total.
  const counts=Array.from(s.matchAll(/\b(\w+) (?:perguntas?|questoes|questao)\b/g)).filter(m=>{
    const value=number(m[1]);
    if(value<0)return false;
    // Layout and sequencing are independent of the length of the quiz.
    if(/^ (?:por (?:vez|pagina|tela|etapa)|de cada vez|a cada (?:pagina|tela|etapa))\b/.test(s.slice(m.index+m[0].length)))return false;
    return value!==1||!/\b(?:comece|inicie|abra|termine|finalize|encerre) com $/.test(s.slice(0,m.index));
  });
  const length=counts.filter(m=>m[1]!=='uma'||/\b(?:exatamente|apenas|somente|so|total de|reduza para|mude para|em vez disso|na verdade|melhor)$/.test(s.slice(0,m.index).trim()));
  const n=counts.length?number((length.at(-1)||counts.at(-1))[1]):undefined;
  const total=/\b(?:com|para|total de) \w+ (?:perguntas?|questoes|questao)\b/.test(s);
  const size=previous?.questions?.length;
  let target=n??(editing?size:null);
  if(size&&!total&&n!==undefined){
    if(/\b(?:adicione|acrescente|inclua|insira|a mais|mais|outras)\b/.test(s))target=size+n;
    else if(/\b(?:retire|remova|exclua|elimine|reduza em)\b/.test(s))target=size-n;
    else if(editing&&/\b(?:mude|reescreva|ajuste|altere|troque)\b/.test(s))target=size;
  }
  if(target!==null&&(target<1||target>35))throw Object.assign(Error('Escolha entre 1 e 35 perguntas por quiz.'),{status:400});
  const result={mode,count:target};
  // An exact result count is independent of the number of questions.
  // Do not interpret a range, an example or an edit delta as a new total.
  if(mode==='perfil'){
    const exact=Array.from(s.matchAll(/\b(\w+) perfis\b/g)).filter(m=>number(m[1])>=0);
    if(exact.length===1){
      const m=exact[0],before=s.slice(0,m.index).trim();
      const flexible=/\b(?:ate|ao menos|pelo menos|no minimo|no maximo|cerca de|minimo de|maximo de|mais de|menos de|entre \w+ e|\w+ (?:a|ou)|mais|por exemplo)$/.test(before);
      const change=editing&&!/\b(?:para|com|total de|exatamente)$/.test(before);
      if(!flexible&&!change){
        result.profileCount=number(m[1]);
        if(result.profileCount<2||result.profileCount>6)throw Object.assign(Error('Escolha entre 2 e 6 perfis por quiz.'),{status:400});
      }
    }
  }
  return result;
}
function prompt(spec){
  return [
    'O chat apresenta um quiz interativo. Devolva somente um objeto JSON válido, sem bloco de código, comentários ou HTML.',
    'Esquema: {"mode":"perfil","title":"Título","intro":"Convite curto","profiles":[{"name":"Perfil","description":"Resultado prático com recomendação específica"}],"questions":[{"text":"Pergunta?","options":["Opção A","Opção B"],"keys":[1,2]}]}. Os rótulos aqui são apenas exemplos.',
    'No modo perfil, crie '+(spec.profileCount?'exatamente '+spec.profileCount:'2 a 6')+' perfis distintos. Para cada pergunta, keys indica o número do perfil de cada opção na mesma ordem, começando em 1. Todo perfil deve ter pelo menos uma opção por pergunta. Varie a ordem das respostas sem alterar seu sentido. Nunca mostre números de perfil ao participante.',
    'No modo conhecimento use profiles:[] e, em cada pergunta, substitua keys por "answer":2 e "explanation":"Explicação curta da resposta". answer é o número de UMA opção correta começando em 1. Varie a posição das corretas. Confira os fatos e explique o motivo.',
    spec.mode?'Modo obrigatório: '+spec.mode+'.':'Use perfil para recomendações e conhecimento para perguntas com acerto e erro. Ao revisar, mantenha o modo anterior se não houver pedido de mudança.',
    spec.count?'Entregue exatamente '+spec.count+' perguntas.':'Use até 35 perguntas. Se não houver quantidade definida, use 5 num quiz novo. Em revisão preserve as perguntas que não foram alteradas.',
    library.directions(spec),
    'Cada pergunta deve ter foco único e 2 a 6 alternativas bem distintas, comparáveis e sem letras de enumeração. Título até 110 caracteres, introdução até 320, pergunta até 240, opção até 130, nome de perfil até 80, descrição e explicação até 600. Não repita perguntas. Use texto simples sem links, sem coleta de contato e sem solicitar dados sensíveis. Não invente estoque nem produtos da marca. Teste a lógica das recomendações. Entregue o quiz completo inclusive nas revisões.'
  ].join('\n');
}
function validate(data,spec={}){
  function check(ok,msg){if(!ok)throw Object.assign(Error(msg),{code:'QUIZ_INVALID'})}
  function line(v,n,field){
    check(typeof v==='string'&&!!clean(v)&&[...v.trim()].length<=n&&!/[\x00-\x1f\u202a-\u202e\u2066-\u2069]|<[^>]*>|(?:https?:\/\/|www\.)/iu.test(v),'Confira o campo '+field+' e o limite de '+n+' caracteres em texto simples.');
    return v.trim();
  }
  function distinct(names,field){check(new Set(names.map(clean)).size===names.length,'Há repetição em '+field+'.')}
  function list(items,min,max,field){
    check(Array.isArray(items)&&items.length>=min&&items.length<=max,'Use de '+min+' a '+max+' itens em '+field+'.');
    return items;
  }
  const mode=data?.mode;
  check(['perfil','conhecimento'].includes(mode)&&(!spec.mode||spec.mode===mode),'Confira o modo solicitado e o formato JSON.');
  const title=line(data.title,110,'título'),intro=line(data.intro,320,'introdução');
  const profiles=mode==='perfil'?list(data.profiles,2,6,'perfis').map(p=>({name:line(p?.name,80,'nome do perfil'),description:line(p?.description,600,'resultado')})):[];
  check(!spec.profileCount||profiles.length===spec.profileCount,'O pedido exige exatamente '+spec.profileCount+' perfis. Confira os vínculos de todas as opções.');
  distinct(profiles.map(p=>p.name),'nomes dos perfis');
  distinct(profiles.map(p=>p.description),'resultados');
  const rows=list(data.questions,1,35,'perguntas');
  check(!spec.count||rows.length===spec.count,'O pedido exige exatamente '+spec.count+' perguntas.');
  function question(q,i){
    const label='pergunta '+(i+1);
    const text=line(q?.text,240,label);
    const options=list(q.options,2,6,label).map(v=>line(v,130,'opção da '+label));
    distinct(options,'opções da '+label);
    if(mode==='conhecimento'){
      check(Number.isInteger(q.answer)&&q.answer>=1&&q.answer<=options.length,'Gabarito inválido na '+label+'.');
      return {text,options,answer:q.answer,explanation:line(q.explanation,600,'explicação')};
    }
    check(Array.isArray(q.keys)&&q.keys.length===options.length&&q.keys.every(k=>Number.isInteger(k)&&k>0&&k<=profiles.length)&&new Set(q.keys).size===profiles.length,'Vincule cada opção a um perfil e cubra todos os perfis na '+label+'.');
    return {text,options,keys:[...q.keys]};
  }
  const questions=rows.map(question);
  distinct(questions.map(q=>q.text),'perguntas');
  const quiz={mode,title,intro,profiles,questions};
  if(spec.master){
    const m=spec.master;
    quiz.master={...m};
    if(data.brand)quiz.brand=line(data.brand,60,'marca');
    if(m.adaptive){
      const size=profiles.length-1;
      quiz.branches=list(data.branches,size,size,'branches, versões da segunda pergunta para os perfis 2 em diante').map((item,i)=>question(item,i+1));
      distinct([...questions,...quiz.branches].map(item=>item.text),'perguntas e ramificações');
    }
    if(m.pause){
      quiz.insights=list(data.insights,profiles.length,profiles.length,'insights').map(t=>line(t,180,'dica'));
      distinct(quiz.insights,'dicas');
    }
    if(m.sell){
      const name=line(data.pitch?.name,110,'pitch.name'),copy=line(data.pitch?.copy,480,'pitch.copy');
      check(!/(?:[$€£]|\b(?:brl|usd|eur)\b|\d+\s*(?:real|reais|euros?|dólar(?:es)?|%))/iu.test(name+' '+copy),'Remova preços, descontos e percentuais de pitch. Eles são tratados pelo aplicativo.');
      quiz.offer={name,copy,price:m.price};
      if(data.applications!=null){
        quiz.applications=list(data.applications,profiles.length,profiles.length,'applications').map(t=>line(t,170,'aplicação'));
        distinct(quiz.applications,'aplicações da oferta por perfil');
        check(!quiz.applications.some(t=>/[$€£%]|\b(?:brl|usd|eur|reais|euros?|dólares)\b/i.test(t)),'Remova valores comerciais de applications.');
      }
    }
    if(m.journey===38){
      check(questions.length===24&&!!quiz.offer&&!!quiz.applications,'Entregue 24 perguntas, pitch e uma aplicação por perfil.');
      const panels=(key,size)=>list(data[key],size,size,key).map((v,i)=>({
        title:line(v?.title,110,key+' '+(i+1)),text:line(v?.text,320,key+' '+(i+1))
      }));
      quiz.story={notes:panels('notes',11),weeks:panels('weeks',4),faq:panels('faq',4)};
      // Earlier saved journeys use a voting model. Never reinterpret them as a declared goal.
      if (spec.requireTraining || data.notes.some(note=>note.variants!=null)) {
        check(profiles.length===3&&questions.every(q=>q.options.length===3)&&questions[0].keys.join()==='1,2,3',
          'Use três perfis e três alternativas em cada pergunta. Q1 liga a meta ao perfil correspondente na ordem 1, 2, 3.');
        const fixed={0:['Ganhar força','Ter mais mobilidade','Melhorar o fôlego'],6:['Peito e braços','Pernas e quadril','Corpo inteiro'],23:['Já sei como começar','Tenho dúvidas sobre os movimentos','Receio desistir no meio'],16:['2 dias','3 dias','4 dias'],17:['10 minutos','20 minutos','30 minutos'],18:['De manhã','À tarde','À noite']};
        for(const [i,options] of Object.entries(fixed)) {
          check(questions[i].options.every((value,j)=>clean(value)===clean(options[j])),'Confira as opções na pergunta '+(+i+1)+'. Use '+options.join(', ')+'.');
        }
        const anchors=[0,1,6,4,12,14,15,22,16,19,20];
        quiz.story.notes.forEach((note,i)=>{
          note.anchor=anchors[i];
          note.variants=list(data.notes[i].variants,3,3,'notes['+i+'].variants').map(v=>({
            title:line(v?.title,90,'título da variante'),text:line(v?.text,240,'texto da variante')
          }));
          distinct(note.variants.map(v=>v.text),'orientações da nota '+(i+1));
        });
        quiz.story.edition=2;
      }
      check(!/[$€£%]|\b(?:brl|usd|eur|reais|euros?|dólares)\b/i.test(JSON.stringify([quiz.story,quiz.profiles,quiz.questions,quiz.intro])),'Deixe o preço somente para a oferta do sistema.');
    }
    const content=clean(JSON.stringify([questions,profiles,quiz.branches,quiz.insights,title,intro,quiz.offer,quiz.applications,quiz.story]));
    check(!/\b(?:testosterona baixa|producao hormonal reprimida|seu biotipo e|seu tipo fisico e|diagnostico de obesidade|alcanc\w* (?:a |sua )?meta (?:de \d+ ?kg )?em (?:ate )?\d+ dias|(?:perca|ganhe|elimine|emagreca) (?:ate )?\d+(?: \d+)? ?(?:kg|quilos))\b/.test(content),'Use metas de rotina e recomendações práticas. Retire previsões de peso e afirmações clínicas.');
    check(!/\b(?:resultado[s]? garantido[s]?|cura garantida|emagreca \d+|perca \d+\s*(?:kg|quilos)|ultimas (?:\d+ )?vagas|voce tem (?:diabetes|obesidade)|idade metabolica e)\b/.test(content),'Remova promessas de resultado, diagnóstico e escassez sem comprovação.');
  }
  return quiz;
}
// Creator notes belong to the task. The portable quiz must never serialize them.
function objectives(data){
  const note=item=>{
    const text=item?.objective;
    return typeof text==='string'&&text.length<=160&&!/[<>\x00-\x1f\u202a-\u202e\u2066-\u2069]|https?:|www\./iu.test(text)?text.trim():'';
  };
  return {questions:data.questions.map(note),branches:Array.isArray(data.branches)?data.branches.slice(0,5).map(note):[]};
}
function outline(q){
  return [q.title,q.intro,...q.questions.map((p,i)=>[(i+1)+'. '+p.text,...p.options.map((o,j)=>'- '+o+(p.keys&&(q.story?.edition!==2||i===0)?' → '+q.profiles[p.keys[j]-1].name:'')),p.answer?'Resposta correta • '+p.options[p.answer-1]+'\n'+p.explanation:''].filter(Boolean).join('\n')),
    ...(q.branches||[]).map((b,i)=>'2 · Se a primeira escolha apontar para '+q.profiles[i+1].name+'\n'+b.text+'\n'+b.options.join(' · ')),
    ...(q.insights||[]).map((tip,i)=>'Dica · '+q.profiles[i].name+'\n'+tip),
    ...q.profiles.map(p=>p.name+'\n'+p.description),...(q.offer?[q.offer.name+'\n'+q.offer.copy+(q.offer.price!=null?'\n'+new Intl.NumberFormat(q.master.locale,{style:'currency',currency:q.master.currency}).format(q.offer.price):'')]:[])].join('\n\n');
}
module.exports={spec,prompt,validate,outline,objectives,stripQuestionLeadIn,configure:library.configure,templates:library.templates};
