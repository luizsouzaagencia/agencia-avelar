'use strict';
// Contrato de conteúdo e integração com a Mesa local. A interface e o HTML
// exportado são exercitados separadamente em check-quiz-app.cjs.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {setTimeout:pause}=require('node:timers/promises');
const quiz=require('./quiz.cjs');
const {createDesk}=require('./mesa.cjs');

function profile(){
  return {
    mode:'perfil',title:'Seu jeito de usar linho',intro:'Escolha como se veste no dia a dia.',
    profiles:[
      {name:'Clássico',description:'Experimente uma camisa de corte reto.'},
      {name:'Despojado',description:'Experimente uma calça ampla.'}
    ],
    questions:[
      {text:'Que caimento prefere?',options:['Estruturado','Solto'],keys:[1,2]},
      {text:'Qual peça usaria hoje?',options:['Bermuda','Blazer'],keys:[2,1]}
    ]
  };
}
function knowledge(){
  return {
    mode:'conhecimento',title:'Matérias-primas',intro:'Teste seus conhecimentos sobre tecidos.',
    profiles:[],
    questions:[
      {text:'Qual fibra vem de uma planta?',options:['Lã','Linho'],answer:2,explanation:'O linho vem do caule da planta.'},
      {text:'Qual dessas fibras vem de uma ovelha?',options:['Lã','Algodão'],answer:1,explanation:'A lã vem da tosquia.'}
    ]
  };
}
const invalid={code:'QUIZ_INVALID'};
test('Quiz · reconhece quantidade, intenção e limite antes de pedir conteúdo',()=>{
  for(const [message,count,mode] of [
    ['Crie um quiz de conhecimento com duas questões',2,'conhecimento'],
    ['Monte um questionário de estilo com três perguntas',3,'perfil'],
    ['Quero um quiz de personalidade com 1 pergunta',1,'perfil'],
    ['Gere um quiz de vinte perguntas com gabarito',20,'conhecimento']
  ]){
    const spec=quiz.spec(message);
    assert.equal(spec.count,count,message);
    assert.equal(spec.mode,mode,message);
    assert.match(quiz.prompt(spec),new RegExp('\\b'+count+'\\b'));
  }
  for(const m of ['Como criar um quiz?','Quiz, me explique como montar um questionário.','Não crie um quiz agora.','Quero só o roteiro do quiz.'])assert.equal(quiz.spec(m),null,m);
  for(const n of [0,36,150])assert.throws(()=>quiz.spec('Crie um quiz com '+n+' perguntas'),{status:400});
});
test('Quiz · proibir imagens preserva o pedido de questionário',()=>{
  const spec=quiz.spec('Crie um quiz de perfil com três perguntas sem gerar imagens');
  assert.equal(spec?.count,3);
  assert.equal(spec.mode,'perfil');
});
test('Quiz · um teste de personalidade sem respostas corretas usa perfis',()=>{
  assert.equal(quiz.spec('Faça um quiz de personalidade sem respostas corretas')?.mode,'perfil');
});
test('Quiz · instruções sobre uma pergunta não substituem o total solicitado',()=>{
  for(const text of [
    'Quero 5 perguntas rápidas de perfil. Comece com uma cena e uma pergunta direta.',
    'Monte um quiz de cinco perguntas. Termine com uma questão sobre organização.',
    'Comece com uma pergunta curta num quiz de 5 perguntas.'
  ])assert.equal(quiz.spec(text).count,5);
  assert.equal(quiz.spec('Crie um quiz com 5 perguntas. Na verdade, reduza para uma pergunta.').count,1);
  assert.equal(quiz.spec('Crie um quiz com uma pergunta').count,1);
  assert.equal(quiz.spec('Crie um quiz de perfil').count,null);
});

test('Quiz · “uma pergunta” antes do pedido não vira quantidade',async t=>{
  const message='Uma pergunta, a gente conseguiria criar um quiz, acionar nossa gente de quiz e fazer um quiz extremamente muito bom?';
  assert.equal(quiz.spec(message).count,null);
  assert.equal(quiz.spec('Uma pergunta rápida: como criar um quiz?'),null);
  assert.equal(quiz.spec('Uma pergunta, dá pra criar um quiz com uma pergunta só?').count,1);
  assert.equal(quiz.spec('Uma pergunta — pode criar um quiz de cinco perguntas, uma por tela?').count,5);

  const {ask,calls}=fixture(t);
  const result=await ask(message,[profile()]);
  assert.equal(result.state,'done',result.error);
  assert.deepEqual(result.tasks.map(task=>task.agent),['Mestre','Quiz']);
  assert.equal(result.tasks.at(-1).quiz.questions.length,2);
  assert.match(calls[0].prompt,/Se não houver quantidade definida, use 5/);
  assert.doesNotMatch(calls[0].prompt,/Entregue exatamente 1 perguntas/);
});

test('Quiz · paginação e abertura não limitam o número de perguntas',()=>{
  for(const message of [
    'Crie um funil de quiz de relacionamento. Mostre uma pergunta por vez.',
    'Crie um funil de quiz sobre diabetes, comece com uma pergunta direta.',
    'Crie um questionário com 1 pergunta por tela.',
    'Faça um quiz. Exiba uma questão de cada vez.'
  ])assert.equal(quiz.spec(message).count,null,message);
  assert.equal(quiz.spec('Monte um quiz de cinco perguntas com 1 pergunta por página.').count,5);
  assert.equal(quiz.spec('Monte um quiz com uma pergunta.').count,1);
});

test('Quiz · edição, adição, redução e retirada de perguntas têm efeitos distintos',()=>{
  const previous=profile();
  previous.questions=Array.from({length:5},(_,i)=>({...previous.questions[i%2],text:'Pergunta '+(i+1)}));
  for(const [message,n] of [
    ['Acrescente mais uma pergunta',6],
    ['Adicione duas perguntas',7],
    ['Reduza para 4 perguntas',4],
    ['Remova uma pergunta do quiz anterior',4],
    ['Mude uma pergunta do quiz',5],
    ['Reescreva as perguntas do quiz e reduza para 4 perguntas',4]
  ]){
    const request=quiz.spec(message,previous);
    assert.ok(request,message);
    assert.equal(request.count,n,message);
  }
  assert.equal(quiz.spec('Acrescente mais dezesseis perguntas',previous).count,21);
});

test('Quiz · mapeia cada escolha ao perfil certo e retém apenas campos de apresentação',()=>{
  const raw=profile();
  raw.intro='  '+raw.intro+'   ';
  raw.internal='campo interno';
  raw.profiles[1].internal='campo interno';
  raw.questions[0].internal='campo interno';
  const parsed=quiz.validate(raw,{count:2,mode:'perfil'});
  assert.deepEqual(parsed,profile());
  raw.questions[1].keys.reverse();
  assert.deepEqual(parsed.questions[1].keys,[2,1]);
  const outline=quiz.outline(parsed);
  assert.match(outline,/Bermuda → Despojado/);
  assert.match(outline,/Blazer → Clássico/);
  assert.doesNotMatch(outline,/campo interno|Resposta correta|undefined/);
});
test('Quiz · gabarito numerado a partir de 1 e explicação correspondem às opções certas',()=>{
  const parsed=quiz.validate(knowledge(),{mode:'conhecimento',count:2});
  assert.deepEqual(parsed,knowledge());
  const outline=quiz.outline(parsed);
  assert.match(outline,/Resposta correta .*Linho\nO linho vem do caule/);
  assert.match(outline,/Resposta correta .*Lã\nA lã vem da tosquia/);
  for (const value of [0,-1,0.5,3,'2',null]){
    const q=knowledge();q.questions[0].answer=value;
    assert.throws(()=>quiz.validate(q),invalid);
  }
  for(const explanation of [null,' ','a'.repeat(601)]){
    const q=knowledge();q.questions[1].explanation=explanation;
    assert.throws(()=>quiz.validate(q),invalid);
  }
});
test('Quiz · recusa modo, tamanho, perguntas, opções e resultados incompatíveis',()=>{
  for(const obj of [undefined,null,'',{},[],{mode:'inexistente'}])assert.throws(()=>quiz.validate(obj),invalid);
  assert.throws(()=>quiz.validate(profile(),{mode:'conhecimento'}),invalid);
  assert.throws(()=>quiz.validate(knowledge(),{count:3}),invalid);
  for (const edit of [
    q=>q.questions=[],
    q=>q.questions=Array.from({length:36},(_,i)=>({...q.questions[0],text:'Exemplo '+i})),
    q=>q.questions[0]=null,
    q=>q.questions[1].text='que CAIMENTO prefere!!!',
    q=>q.questions[0].options=['Verão','VERAO!'],
    q=>q.questions[0].options=['Linho'],
    q=>q.questions[0].options[1]='A'.repeat(131),
    q=>q.profiles.pop(),
    q=>q.profiles[1].name='classico!',
    q=>q.profiles[0].description=q.profiles[1].description,
    q=>q.title=' '.repeat(20),
    q=>q.title='a'.repeat(111),
    q=>q.intro='a'.repeat(321),
    q=>q.intro='Abra https://exemplo.invalid',
    q=>q.questions[0].text='Uma <b>pergunta</b>?',
    q=>q.questions[0].text='Qual sua\npreferência?',
    q=>q.questions[1].options[1]='www.exemplo.invalid',
    q=>q.profiles[0].name='Nome\u202einvertido'
  ]){
    const q=profile();edit(q);
    assert.throws(()=>quiz.validate(q),invalid,String(edit));
  }
  for(const keys of [[1],[1,1],[1,2,2],[0,1],[2,3],[1,'2'],null]){
    const q=profile();q.questions[0].keys=keys;
    assert.throws(()=>quiz.validate(q),invalid);
  }
});

function fixture(t,{supportsImageGeneration=false}={}){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-quiz-mesa-'));
  const owner=randomUUID(),other=randomUUID(),chat=randomUUID(),calls=[],queue=[];
  const model='modelo-simulado';
  const createBridge=()=>({
    supportsImageGeneration,
    status:async()=>({ready:true,models:[{id:model,efforts:['ultra']}]}),
    async run(input){
      const threadId=input.threadId||randomUUID();
      calls.push({...input,usedThread:threadId});
      input.onEvent({type:'thread',threadId});
      const reply=queue.shift();
      if(reply===undefined)throw Error('Chamada inesperada ao modelo de teste.');
      if(reply?.images)return {threadId,text:'Foto pronta.',model,effort:'ultra',images:reply.images};
      const text=typeof reply==='string'?reply:JSON.stringify(reply);
      input.onEvent({type:'delta',text});
      return {threadId,text,model,effort:'ultra'};
    },
    close(){}
  });
  const open=()=>createDesk({directory,createBridge,schedulerOptions:{intervalMs:0}});
  let desk=open();
  const restart=async()=>{await desk.close();desk=open()};
  const api=(op,data={},who=owner)=>desk.handle(who,op,data);
  async function ask(message,replies,b={}){
    assert.equal(queue.length,0);
    queue.push(...replies);
    let r=await api('send',{id:randomUUID(),model,effort:'ultra',agent:'Automático',chat,message,...b});
    const end=Date.now()+4000;
    while(r.state==='running'){
      assert.ok(Date.now()<end,'O pedido não terminou.');
      await pause(1);
      r=await api('run',{id:r.id});
    }
    assert.equal(queue.length,0,r.error||'Resposta simulada não utilizada.');
    return structuredClone(r);
  }
  t.after(async()=>{try{await desk.close()}finally{fs.rmSync(directory,{recursive:true,force:true})}});
  return {api,ask,restart,calls,owner,other,chat};
}

const request='Crie um quiz de estilo com duas perguntas';
test('Quiz comercial · gera capa privada e troca só a foto quando o Mestre revisa a capa anterior',async t=>{
  const {ask,api,calls,other}=fixture(t,{supportsImageGeneration:true});
  const data={...profile(),pitch:{name:'Guia de Linho',copy:'Aprenda a escolher caimento.'},
    branches:[{text:'O que você valoriza na calça?',options:['Estrutura','Movimento'],keys:[1,2]}],
    applications:['Compare a medida dos ombros.','Confira a folga no quadril.']};
  const message='Crie um quiz de venda direta de estilo com duas perguntas e dois perfis, sem checkout.';
  const photo='data:image/png;base64,iVBORw0KGgo=';
  const first=await ask(message,[data,{images:[photo]}]);
  assert.equal(first.state,'done',first.error);
  const original=first.tasks.at(-1);
  const id=original.photoRefs[0].image;
  assert.equal((await api('image',{id})).src,photo);
  await assert.rejects(api('image',{id},other),{status:404});
  assert.equal(calls[0].generateImage,false);
  assert.equal(calls[1].generateImage,true);
  assert.match(calls[1].prompt,/Seu jeito de usar linho/);
  const second=await ask('Gere uma imagem para a capa do quiz anterior. Preserve a entrega.',[{images:[photo]}]);
  assert.equal(second.state,'done',second.error);
  assert.deepEqual(second.tasks.map(task=>task.agent),['Mestre','Quiz']);
  const revised=second.tasks.at(-1);
  assert.deepEqual(revised.quiz.questions,original.quiz.questions);
  assert.deepEqual(revised.quiz.profiles,original.quiz.profiles);
  assert.deepEqual(revised.quiz.offer,original.quiz.offer);
  assert.notEqual(revised.photoRefs[0].image,id);
  assert.equal(calls.length,3);
});
test('Quiz · persiste no chat e na biblioteca e permite buscar a resposta no Cérebro apenas pela conta dona',async t=>{
  const {ask,api,restart,chat,other,calls}=fixture(t);
  const r=await ask(request,[profile()]);
  assert.equal(r.state,'done',r.error);
  assert.deepEqual(r.tasks.map(x=>x.agent),['Mestre','Quiz']);
  assert.equal(calls.length,1);
  assert.equal(calls[0].search,false);
  assert.equal(calls[0].generateImage,false);
  assert.equal(r.tasks[1].kind,'quiz');
  assert.deepEqual(r.tasks[1].quiz,profile());
  assert.equal(r.tasks[1].text,quiz.outline(profile()));
  await restart();
  const history=await api('history',{chat});
  assert.deepEqual(history.runs[0].tasks.at(-1).quiz,profile());
  const query={q:'classico bermuda',kind:'resposta'};
  const found=await api('search',query);
  assert.equal(found.total,1);
  assert.equal(found.items[0].run,r.id);
  assert.equal(found.items[0].agent,'Quiz');
  const list=await api('library');
  assert.equal(list.items[0].id,r.id);
  assert.equal(list.items[0].title,profile().title);
  assert.equal((await api('search',query,other)).total,0);
  assert.deepEqual((await api('library',{},other)).items,[]);
  await assert.rejects(api('history',{chat},other),{status:404});
});
test('Quiz · revisão reutiliza a última versão desta conversa e preserva a entrega original',async t=>{
  const {ask,api,restart,chat,calls}=fixture(t);
  await ask(request,[profile()]);
  await restart();
  const next=profile();
  next.questions[1].options.push('Camisa');
  next.questions[1].keys.push(1);
  const changed=await ask('Acrescente uma opção na pergunta 2',[next]);
  assert.equal(changed.state,'done',changed.error);
  assert.deepEqual(changed.tasks.map(t=>t.agent),['Mestre','Quiz']);
  assert.deepEqual(changed.tasks.at(-1).quiz,next);
  assert.match(calls[1].prompt,/Bermuda/);
  const old=await api('history',{chat});
  assert.deepEqual(old.runs.map(r=>r.tasks.at(-1).quiz),[profile(),next]);
  const fresh=await ask('Crie um quiz de conhecimento com 2 perguntas e gabarito',[knowledge()],{chat:randomUUID()});
  assert.equal(fresh.state,'done',fresh.error);
  assert.deepEqual(fresh.tasks.at(-1).quiz,knowledge());
  assert.doesNotMatch(calls[2].prompt,/Bermuda/);
  assert.notEqual(calls[2].usedThread,calls[0].usedThread);
});
test('Quiz · corrige uma entrega inválida dentro da mesma tarefa sem exibir o rascunho',async t=>{
  const {ask,calls}=fixture(t);
  const malformed=profile();
  malformed.questions.pop();
  malformed.title='Rascunho parcial';
  const r=await ask(request,[malformed,profile()]);
  assert.equal(r.state,'done',r.error);
  assert.equal(calls.length,2);
  assert.equal(calls[1].threadId,calls[0].usedThread);
  assert.equal(calls[1].search,false);
  assert.equal(calls[1].generateImage,false);
  assert.match(calls[1].prompt,/2 perguntas/);
  assert.ok(r.events.some(e=>/Corrigindo o quiz/.test(e.label)));
  assert.deepEqual(r.tasks.map(t=>t.agent),['Mestre','Quiz']);
  assert.deepEqual(r.tasks[1].quiz,profile());
  assert.doesNotMatch(JSON.stringify(r),/Rascunho parcial/);
});
test('Quiz · uma segunda falha encerra a tentativa, sem gabarito incorreto no chat, na biblioteca ou na busca',async t=>{
  const {ask,calls,api,restart,chat}=fixture(t);
  const wrong=knowledge();
  wrong.title='Rascunho zoológico';
  wrong.questions[0].answer=7;
  const message='Crie um quiz de conhecimento com duas perguntas';
  const r=await ask(message,['{incompleto',wrong]);
  assert.equal(r.state,'failed');
  assert.match(r.error,/quiz/i);
  assert.equal(calls.length,2);
  assert.equal(r.tasks.at(-1).state,'failed');
  assert.equal(r.tasks.at(-1).text,'');
  assert.ok(!r.tasks.at(-1).quiz);
  await restart();
  assert.doesNotMatch(JSON.stringify(await api('history',{chat})),/incompleto|zoológico/);
  assert.equal((await api('library')).items.length,0);
  assert.equal((await api('search',{q:'zoológico'})).total,0);
  const retry=await ask(message,[knowledge()],{retry:r.id});
  assert.equal(retry.state,'done',retry.error);
  assert.deepEqual(retry.tasks.at(-1).quiz,knowledge());
});
test('Quiz · uma pergunta sobre como criar recebe orientação sem abrir um questionário',async t=>{
  const {ask,calls}=fixture(t);
  const reply='Escolha o objetivo e defina seus critérios de recomendação.';
  const r=await ask('Como faço para criar um quiz de perfil?',[reply],{agent:'Quiz'});
  assert.equal(r.state,'done',r.error);
  assert.equal(r.tasks.at(-1).text,reply);
  assert.equal(r.tasks.at(-1).quiz,undefined);
  assert.equal(calls.length,1);
});

test('Quiz · confere o número explícito de perfis, além da quantidade de perguntas',()=>{
  const exact=quiz.spec('Crie um quiz de estilo com 2 perguntas e três perfis.');
  assert.equal(exact.count,2);
  assert.equal(exact.profileCount,3);
  assert.match(quiz.prompt(exact),/exatamente 3 perfis/);
  assert.throws(()=>quiz.validate(profile(),exact),{code:'QUIZ_INVALID',message:/exatamente 3 perfis/});
  const pair=quiz.spec('Monte um quiz de estilo com dois perfis e duas perguntas.');
  assert.deepEqual(quiz.validate(profile(),pair),profile());
  for(const part of ['2 a 5 perfis','entre 2 e 4 perfis','pelo menos três perfis','até 4 perfis','3 ou 4 perfis']){
    assert.equal(quiz.spec('Crie um quiz com '+part).profileCount,undefined,part);
  }
  assert.equal(quiz.spec('Adicione 2 perfis.',profile()).profileCount,undefined);
  assert.equal(quiz.spec('Mude para 4 perfis.',profile()).profileCount,4);
  assert.throws(()=>quiz.spec('Faça um quiz com 7 perfis.'),{status:400});
});

test('Calistenia · Automático corrige uma resposta genérica e não deixa a agenda votar no objetivo',async t=>{
  const {ask,calls}=fixture(t);
  const raw=structuredClone(require('../quiz-v2/conteudo.json'));
  const msg='Crie um quiz de calistenia para homens 40+ de 38 etapas com página de vendas por R$ 57,90 em pagamento único. Sem publicar.';
  const incomplete=structuredClone(raw);
  for(const card of incomplete.notes)delete card.variants;
  const r=await ask(msg,[incomplete,raw]);
  assert.equal(r.state,'done',r.error);
  assert.equal(calls.length,2);
  assert.match(calls[0].prompt,/variants/);
  assert.ok(calls.every(c=>c.longQuiz&&!c.generateImage&&!c.search));
  const task=r.tasks.find(x=>x.agent==='Quiz'),q=task.quiz;
  assert.equal(q.story.edition,2);
  assert.equal(q.story.notes.flatMap(x=>x.variants).length,33);
  assert.equal(q.offer.price,57.9);
  assert.ok(!q.master.checkout&&!q.master.events&&!q.vsl);
  assert.doesNotMatch(task.text,/3 dias →/);
  assert.ok(task.quizPlan.questions.every(Boolean));
  const spec=quiz.spec(msg);quiz.configure(spec,msg);
  for(const breakInput of [
    d=>d.questions[0].keys.reverse(),
    d=>d.questions[16].options.reverse(),
    d=>d.notes[1].variants.pop(),
    d=>d.notes[0].variants[1].text=d.notes[0].variants[0].text,
    d=>d.notes[3].variants[1].text='https://example.org',
    d=>d.notes[4].variants[0].text='R$ 50'
  ]){
    const data=structuredClone(raw);breakInput(data);
    assert.throws(()=>quiz.validate(data,spec),{code:'QUIZ_INVALID'});
  }
});

