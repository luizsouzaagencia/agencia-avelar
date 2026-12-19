'use strict';
// Use live routing, validation, SQLite, and the original copy-squad files.
// The model and the voice service are both in-process fakes.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {setTimeout:pause}=require('node:timers/promises');
const {createDesk}=require('./mesa.cjs');
const {MODEL}=require('./voz.cjs');
const model={id:'teste-editorial',efforts:['ultra']};
const authors=['jon-benson','robert-collier','stefan-georgi','copy-chief'];
const message='Crie uma VSL para esse quiz com narração pelo ElevenLabs.';
const quiz={
  mode:'perfil',title:'Base Quarenta',intro:'Como você organiza a prática em casa?',
  questions:[{text:'Qual é a maior dificuldade?',options:['Começar','Reservar tempo','Lembrar a prática anterior'],keys:[1,2,3]}],
  profiles:[
    {name:'Começo simples',description:'Escolha um movimento no guia.'},
    {name:'Rotina planejada',description:'Reserve um horário no calendário.'},
    {name:'Prática com registro',description:'Revise as fichas da semana.'}
  ]
};
const reasons=[
  'A página marcada resolve a indecisão inicial e mostra para que serve o guia.',
  'A troca de dia deixa claro como o calendário acomoda uma reunião inesperada.',
  'A anotação concreta ajuda a lembrar o que a pessoa queria conferir na próxima prática.'
];
const approval={approved:true,profiles:reasons.map(reason=>({reason}))};
const rejection={approved:false,issues:['Troque a primeira abertura por uma cena no tapete da sala.']};
const script=start=>({vsl:{
  opening:'Antes da próxima prática',cta:'Conhecer o programa',
  paths:[
    [start,'Abra o guia de movimentos, escolha uma opção que caiba na sala e deixe a página marcada para a próxima vez.',
      'Sua primeira escolha está feita. Conheça as quatro semanas do Base Quarenta. Toque em Conhecer o programa.'],
    ['O relógio marca seis e meia e a reunião continua. Você deixa o treino para a próxima semana?',
      'No calendário, marque uma segunda opção para a mesma prática. Se a terça escapar, a quinta já está reservada.',
      'Veja como o Base Quarenta organiza quatro semanas em torno da sua agenda. Toque em Conhecer o programa.'],
    ['Quando voltou ao treino, você lembrou do exercício, mas esqueceu a dúvida que teve no último encontro?',
      'Na ficha, escreva a pergunta assim que terminar. Quando voltar ao guia, você já sabe o que conferir.',
      'Use as fichas do Base Quarenta nas quatro semanas para acompanhar suas escolhas. Toque em Conhecer o programa.']
  ]
}});
const hook='Você abre o guia e vê tantas opções que os minutos passam antes de escolher um exercício?';
const empathy='Eu só queria saber por onde começar. Você também já se pegou pensando nisso olhando a sala?';
const initial='A pausa chegou. Quanto tempo você costuma gastar decidindo qual movimento escolher para começar a treinar em casa?';
const revised='O tapete está aberto na sala. Mas você ainda está rolando a tela em busca do primeiro movimento.';
const copy='Com o Base Quarenta, escolha o primeiro movimento no guia e marque a próxima prática no calendário.';

function fixture(t,{reviews=[approval],invalidDraft=false,sameDrafts=false}={}){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-copy-squad-'));
  const owner=randomUUID(),chat=randomUUID(),key='mock-'+randomUUID();
  const requests=[],audio=[],events=[];
  const external=t.mock.method(globalThis,'fetch',async()=>assert.fail('Não deveria acessar a rede.'));
  function createBridge(){
    return {
      status:async()=>({ready:true,models:[model]}),close(){},
      async run({prompt,model:id,effort,threadId,signal}){
        signal.throwIfAborted();
        const writer=prompt.match(/COPY_SQUAD=([a-z-]+)/)?.[1];
        requests.push({writer,prompt,id,effort,threadId});
        events.push(writer);
        const count=events.filter(w=>w===writer).length;
        let output;
        switch(writer){
          case 'jon-benson':output=invalidDraft?{vsl:{paths:[]}}:script(hook);break;
          case 'robert-collier':output=script(sameDrafts?hook:empathy);break;
          case 'stefan-georgi':output=script(count===1?initial:revised);break;
          case 'copy-chief':output=reviews[count-1]||reviews.at(-1);break;
          case 'david-ogilvy':output=copy;break;
          default:output=quiz;
        }
        return {model:id,effort,threadId:randomUUID(),text:typeof output==='string'?output:JSON.stringify(output)};
      }
    };
  }
  function voiceClient(credentials){
    assert.deepEqual(credentials,{key});
    return {
      async voices(){return [{id:'pt-br-teste',name:'Voz local de teste',language:'pt-BR'}]},
      async synthesize({lines,signal,voiceId}){
        signal.throwIfAborted();
        events.push('voice');audio.push([...lines]);
        const words=lines.join(' ').split(' ').map((text,i)=>({text,start:i/3,end:(i+.9)/3}));
        const times=lines.map((_,i)=>i?lines.slice(0,i).join(' ').split(' ').length/3:0);
        return {model:MODEL,voiceId,audio:Buffer.from('ID3-teste-'+audio.length),words,times};
      }
    };
  }
  const desk=createDesk({directory,createBridge,voiceClient,limitMs:4000});
  t.after(async()=>{
    await desk.close();
    fs.rmSync(directory,{recursive:true,force:true});
    assert.equal(external.mock.callCount(),0);
    assert(!requests.some(r=>r.prompt.includes(key)),'A chave entrou no contexto do modelo.');
  });
  const api=(op,data)=>desk.handle(owner,op,data,'sessao-local');
  const send=(text,extra={})=>api('send',{id:randomUUID(),chat,agent:'Automático',message:text,model:model.id,effort:'ultra',...extra});
  async function request(...args){
    const {id}=await send(...args);
    const until=Date.now()+(process.platform==='win32'?60000:5000);
    while(Date.now()<until){
      const r=await api('run',{id});
      if(r.state!=='running')return r;
      await pause(3);
    }
    assert.fail('O pedido de teste não terminou.');
  }
  async function prepare(){
    const {revision}=await api('voice',{mode:'status'});
    await api('voice',{mode:'save',key,revision,auto:true,voiceId:'pt-br-teste'});
    const base=await request('Crie um quiz de perfil com uma pergunta e três perfis para homens acima de quarenta anos.');
    assert.equal(base.state,'done',base.error);
    assert.deepEqual(base.tasks.map(x=>x.agent),['Mestre','Quiz']);
    requests.length=events.length=0;
  }
  return {api,send,request,prepare,requests,events,audio,chat};
}

test('Copy Squad · os 23 perfis locais mantêm o conteúdo original registrado no GitHub',()=>{
  const source=require('./squad-source.json');
  assert.equal(source.repo,'mandarrari-del/funnel-sales');
  const agents=Object.entries(source.files).filter(([file])=>/^squad-copy\/agents\/[a-z0-9-]+\.md$/.test(file));
  assert.equal(agents.length,23);
  for(const [file,sha] of agents){
    const raw=fs.readFileSync(path.join(__dirname,file));
    const digest=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
    assert.equal(digest,sha,file);
  }
});

test('Copy Squad · o catálogo corresponde aos 23 arquivos reais e a escolha manual carrega o método de Ogilvy',async t=>{
  const {api,request,requests,audio}=fixture(t);
  const {copySquad}=await api('status');
  const dir=path.join(__dirname,'squad-copy','agents');
  const ids=fs.readdirSync(dir).filter(s=>s.endsWith('.md')).map(s=>s.slice(0,-3)).sort();
  assert.equal(ids.length,23);
  assert.deepEqual(copySquad.map(a=>a.id).sort(),ids);
  assert.ok(copySquad.every(a=>a.name?.trim()&&a.specialty?.trim()));
  assert.ok(!JSON.stringify(copySquad).includes('core_frameworks'));
  const run=await request('Escreva uma legenda para o programa Base Quarenta.',{agent:'Copy',writer:'david-ogilvy'});
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(t=>t.agent),['Mestre','Copy']);
  assert.equal(run.tasks[1].writer.id,'david-ogilvy');
  assert.equal(run.tasks[1].text,copy);
  const marker=fs.readFileSync(path.join(dir,'david-ogilvy.md'),'utf8').match(/core_frameworks:[\s\S]*?principle: "([^"]+)"/)[1];
  assert.equal(requests.length,1);
  assert.ok(requests[0].prompt.includes(marker),'O prompt não contém o princípio do arquivo original.');
  assert.equal(audio.length,0);
});

test('Copy Squad · id desconhecido, caminho e propriedades herdadas não podem selecionar arquivos',async t=>{
  const {send,requests,audio}=fixture(t);
  for(const writer of ['desconhecido','../squad-copy/LICENSE','__proto__','constructor'])
    await assert.rejects(send('Escreva uma legenda.',{agent:'Copy',writer}),{status:400});
  assert.equal(requests.length,0);
  assert.equal(audio.length,0);
});

test('Copy Squad · no Automático, duas propostas independentes, síntese, revisão e três áudios no mesmo pedido',async t=>{
  const {prepare,requests,events,request,audio,api,chat}=fixture(t);
  await prepare();
  const run=await request(message);
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(run.tasks.map(x=>x.agent),['Mestre','VSL','Voz']);
  assert.deepEqual(events.slice(0,2).sort(),authors.slice(0,2).sort());
  assert.deepEqual(events.slice(2),['stefan-georgi','copy-chief','voice','voice','voice']);
  const forWriter=id=>requests.find(r=>r.writer===id);
  assert.ok(forWriter('jon-benson').prompt.includes('The 3X VSL Formula'));
  assert.ok(forWriter('robert-collier').prompt.includes('Always enter the conversation'));
  assert.ok(forWriter('stefan-georgi').prompt.includes('The RMBC Method'));
  assert.ok(forWriter('copy-chief').prompt.includes('Are there specific, concrete details?'));
  assert(!forWriter('jon-benson').prompt.includes(empathy));
  assert(!forWriter('robert-collier').prompt.includes(hook));
  for(const draft of [hook,empathy])assert.ok(forWriter('stefan-georgi').prompt.includes(draft));
  assert.ok(forWriter('copy-chief').prompt.includes(initial));
  assert.ok(requests.every(r=>r.id===model.id&&r.effort==='ultra'));
  const {squad,quiz:result}=run.tasks[1];
  assert.deepEqual(result.questions,quiz.questions);
  assert.deepEqual(result.profiles,quiz.profiles);
  assert.deepEqual(result.vsl.paths,script(initial).vsl.paths);
  assert.deepEqual(audio,result.vsl.paths);
  assert.deepEqual(run.tasks[2].voice.clips.map(c=>c.label),quiz.profiles.map(p=>p.name));
  assert.deepEqual(squad.contributors.map(a=>a.id).sort(),[...authors].sort());
  assert.ok(squad.contributors.every(a=>a.name&&a.role&&a.model===model.id&&a.effort==='ultra'));
  assert.equal(squad.drafts.length,2);
  for(const opening of [hook,empathy])assert.ok(squad.drafts.some(d=>d.name&&d.paths[0][0]===opening));
  assert.equal(squad.decision.length,3);
  for(const [i,d] of squad.decision.entries()){
    assert.equal(d.profile,quiz.profiles[i].name);
    assert.equal(d.reason,reasons[i]);
    assert.equal(d.words,audio[i].join(' ').trim().split(/\s+/).length);
  }
  const history=await api('history',{chat});
  assert.equal(history.runs.length,2);
  assert.deepEqual(history.runs[1].tasks[1].squad,squad);
});

test('Copy Squad · pedido de correção retorna ao Georgi e exige nova revisão antes da síntese de voz',async t=>{
  const {prepare,requests,events,request,audio}=fixture(t,{reviews:[rejection,approval]});
  await prepare();
  const run=await request(message);
  assert.equal(run.state,'done',run.error);
  assert.deepEqual(events.slice(2),['stefan-georgi','copy-chief','stefan-georgi','copy-chief','voice','voice','voice']);
  assert.ok(requests.filter(x=>x.writer==='stefan-georgi')[1].prompt.includes(rejection.issues[0]));
  assert.ok(requests.filter(x=>x.writer==='copy-chief')[1].prompt.includes(revised));
  assert.deepEqual(audio,script(revised).vsl.paths);
  assert.deepEqual(run.tasks[1].quiz.vsl.paths,audio);
});

for(const [label,config] of [
  ['duas reprovações',{reviews:[rejection,rejection]}],
  ['parecer incompleto',{reviews:[{approved:true,profiles:approval.profiles.slice(0,2)}]}],
  ['propostas idênticas',{sameDrafts:true}],
  ['rascunho inválido',{invalidDraft:true}]
])test('Copy Squad · voz bloqueada em caso de '+label,async t=>{
  const {prepare,request,audio,events}=fixture(t,config);
  await prepare();
  const run=await request(message);
  assert.equal(run.state,'failed');
  assert.ok(run.error);
  assert.ok(events.includes(config.invalidDraft||config.sameDrafts?'jon-benson':'copy-chief'));
  if(config.sameDrafts)assert.deepEqual(events.sort(),authors.slice(0,2).sort());
  assert.equal(audio.length,0);
  if(config.reviews?.[0]===rejection)assert.equal(events.filter(id=>id==='copy-chief').length,2);
});
