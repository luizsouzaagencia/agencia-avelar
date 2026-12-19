'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'mesa.js'),'utf8');
function desk(responses,initial={}){
  const queue=[],calls=[],notices=[],errors=[];
  const run={id:'a',chat:'meeting',state:'running',events:[],tasks:[],rev:1,...initial};
  const ctx=vm.createContext({alive:true,web:true,settings:{ready:true,metaLibrary:true,agents:['Pesquisa de produto','Design','Copy','Quiz']},model:{value:'test'},effort:{value:'low'},libraryToggle:{checked:true},window:{OrbitaOffers:{skipLibrary:()=>false},OrbitaMiningQuery:require('./mining-query.js')},upload:{},uid:()=>run.id,quickEffort:()=>'',context:()=>({}),chat:'other',runs:[],watches:new Map(),spokenRuns:new Set(),dialogue:null,activity(){},update(){},error:e=>errors.push(e),tell(){},offers:{refresh(){}},checkReviews:async()=>{},refresh:async()=>{},setTimeout:fn=>queue.push(fn),
    async api(op,b){calls.push({op,b});if(op==='send')return run;if(op==='cancel')return {};
      const next=responses.shift();if(!next)throw Error('poll extra');
      if(next.status)throw Object.assign(Error('indisponível'),next);return {...run,...next};
    }});
  const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
  vm.runInContext(part('  function libraryRequest','  function controls()')+part('  const meetingTasks=new Map();','  async function send(')+part('  function chatRequest(room','  return {deliver,round')+';this.tasks=meetingTasks;',ctx);
  async function drain(){for(let i=0;i<15;i++){await new Promise(resolve=>setImmediate(resolve));if(queue.length)await queue.shift()()}}
  return {ctx,notices,calls,drain,deliver:(text='Minere anúncios',previous)=>ctx.deliver('meeting',text,r=>notices.push(r),previous)};
}
for(const status of [401,403,404])test('perda de acesso '+status+' encerra monitoramento e avisa uma vez',async()=>{
 const d=desk([{status}]);await d.deliver();await d.drain();
 assert.equal(d.notices.length,1);assert.equal(d.notices[0].state,'unavailable');
 assert.equal(d.ctx.tasks.size+d.ctx.watches.size,0);assert.equal(d.calls.length,2);
});
test('conexão recuperada não repete entrega',async()=>{
 const d=desk([{status:503},{state:'done'}]);await d.deliver();await d.drain();
 assert.equal(d.notices[0].state,'done');assert.deepEqual(d.calls.map(x=>x.op),['send','run','run']);
});
test('fala retoma leitura após falha transitória',async()=>{
 const d=desk([{status:503},{state:'done',tasks:[{state:'done',agent:'Design',text:'Concluído'}]}]);
 const answer=d.ctx.round('meeting','Design','Teste',null,()=>{}).catch(e=>e.message);await d.drain();
 assert.equal(await answer,'Concluído');assert.deepEqual(d.calls.map(x=>x.op),['send','run','run']);
});
test('interromper antes de enviar não inicia agente',async()=>{
 const d=desk([]);await assert.rejects(d.ctx.round('meeting','Design','Teste',AbortSignal.abort()));assert.equal(d.calls.length,0);
});
test('pesquisa de outra conversa não abre a Meta na reunião',async()=>{
 const d=desk([]);d.ctx.runs.push({state:'done',tasks:[{miningSearch:{openLibrary:true}}]});
 await d.deliver('Mais três.');assert.equal(d.calls[0].b.openLibrary,false);
});
test('sem comunicação persistente há um aviso e nenhum segundo envio',async()=>{
 const d=desk(Array.from({length:20},()=>({status:503})));await d.deliver();await d.drain();
 assert.equal(d.notices.length,1);assert.equal(d.notices[0].state,'unavailable');
 assert.equal(d.ctx.tasks.size+d.ctx.watches.size,0);
 assert.equal(d.calls.filter(x=>x.op==='send').length,1);
});
test('interrupção durante uma fala cancela apenas o turno',async()=>{
 const d=desk([]),ctrl=new AbortController();
 const res=d.ctx.round('meeting','Design','Teste',ctrl.signal,()=>{}).catch(e=>e.name);
 await new Promise(resolve=>setImmediate(resolve));ctrl.abort();await d.drain();
 assert.equal(await res,'AbortError');assert.deepEqual(d.calls.map(x=>x.op),['send','cancel']);
});
test('o atalho para a busca seguinte respeita revogação e preferência',async()=>{
 for(const [allow,prefer] of [[false,true],[true,false],[true,true]]){
  const d=desk([]);d.ctx.settings.metaLibrary=allow;d.ctx.libraryToggle.checked=prefer;
  const prev={chat:'meeting',state:'done',tasks:[{miningSearch:{openLibrary:true}},{kind:'miningReview'}]};
  await d.deliver('Agora em Portugal.',prev);assert.equal(d.calls[0].b.openLibrary,allow&&prefer);
 }
});
test('conversa de voz não oculta o trabalho em segundo plano',async()=>{
 const d=desk([{state:'done',tasks:[{agent:'Design',state:'done',text:'Verde.'}]}]);
 const activity=[];
 d.ctx.activity=r=>activity.push(r.id);
 d.ctx.watches.set('delivery',{id:'delivery',chat:'meeting',state:'running',tasks:[{agent:'Pesquisa de produto',state:'running'}]});
 const answer=d.ctx.round('meeting','Design','Cor?',null,()=>{});await d.drain();
 assert.equal(await answer,'Verde.');assert.equal(activity.at(-1),'delivery');
});
test('andamento identifica o especialista atual da reunião, inclusive após o repasse do Minerador',()=>{
 const d=desk([]);
 const watch=(id,chat,tasks,extra={})=>d.ctx.watches.set(id,{id,chat,tasks,state:'running',...extra});
 watch('other','chat',['Design'].map(agent=>({agent,state:'running'})));
 watch('talk','meeting',[{agent:'Copy',state:'running',command:'Participar da reunião'}]);
 watch('queued','meeting',[{agent:'Mestre',state:'queued'}],{queued:true});
 watch('mine','meeting',[{agent:'Pesquisa de produto',state:'done'},{agent:'Revisão',state:'running'}]);
 assert.deepEqual({...d.ctx.deliveryStatus('meeting')},{worker:'Revisão',queued:false,mining:true});
 assert.deepEqual({...d.ctx.deliveryStatus('meeting',true)},{worker:'Revisão',queued:false,mining:true});
 d.ctx.watches.delete('mine');
 assert.equal(d.ctx.deliveryStatus('meeting').queued,true);
 assert.equal(d.ctx.deliveryStatus('meeting',true),null);
});
test('falha de exibição não bloqueia o aviso da entrega',async()=>{
 const d=desk([{state:'done'}]);
 d.ctx.update=()=>{throw new TypeError('erro de renderização')};
 await d.deliver();await d.drain();
 assert.deepEqual(d.notices.map(n=>n.state),['done']);
 assert.equal(d.ctx.watches.size,0);assert.equal(d.ctx.tasks.size,0);
});
for(const opened of [false,true])test('reunião só anuncia abertura confirmada uma vez · '+opened,async()=>{
 const progress=[],finished=[];
 const opening={agent:'Pesquisa de produto',label:'Abrindo a Biblioteca da Meta no Mac'};
 const confirmed={...opening,label:'Biblioteca da Meta aberta no Mac'};
 const events=opened?[opening,confirmed]:[opening,{...confirmed,agent:'Mestre'}];
 const d=desk([{rev:2,events:[opening]},{rev:3,events},{status:503},{rev:4,events},{rev:5,state:opened?'done':'failed',events}]);
 await d.ctx.deliver('meeting','Minerador, pesquise na Biblioteca de Anúncios da Meta. Pedido: Procure ofertas de pedagogia no Brasil.',r=>finished.push(r.state),null,e=>progress.push(e.label));
 await d.drain();
 assert.deepEqual(progress,opened?[confirmed.label]:[]);
 assert.deepEqual(finished,[opened?'done':'failed']);
 assert.equal(d.calls.filter(x=>x.op==='send').length,1);
 assert.equal(d.ctx.tasks.size+d.ctx.watches.size,0);
});

test('voz envia pelo agente escolhido com o mesmo modelo, esforço e catálogo que o chat',async()=>{
 const d=desk([{state:'done'}]),c=d.ctx;
 c.effort.value='ultra';
 c.context=()=>({brand:{name:'Exemplo'},products:[{name:'Kit',price:19.9,photo:'privada',thumbnail:'privada',assets:[]}]});
 const msg='Crie um banner de campanha para o kit';
 const id=await c.deliver('meeting',msg,r=>d.notices.push(r),null,null,'Design');
 await d.drain();
 const b=d.calls[0].b;
 assert.equal(b.agent,'Design');assert.equal(b.id,id);assert.equal(b.chat,'meeting');
 assert.equal(b.liveVoice,false);assert.equal(b.officeRound,undefined);
 assert.equal(b.model,'test');assert.equal(b.effort,'ultra');assert.equal(b.openLibrary,false);
 assert.deepEqual(JSON.parse(JSON.stringify(b.context)),{brand:{name:'Exemplo'},products:[{name:'Kit',price:19.9}]});
 assert.deepEqual(JSON.parse(JSON.stringify(b)),JSON.parse(JSON.stringify(c.chatRequest('meeting','Design',msg,[]))));
 assert.deepEqual(d.notices.map(r=>r.state),['done']);
});
test('apenas o agente confirmado recebe aviso. O detalhe do comando permanece privado',async()=>{
 const tasks=[{agent:'Design',state:'running'},{agent:'Copy',state:'queued'}];
 const events=[
   {agent:'Design',label:'Enviou para Copy'},
   {agent:'Mestre',label:'Enviou para Inexistente'},
   {agent:'Mestre',label:'Enviou para Design',detail:'mensagem privada'}
 ];
 const complete=tasks.map(t=>({...t,state:'done'}));
 const d=desk([{rev:2,tasks,events},{rev:3,tasks,events},{rev:4,state:'done',tasks:complete,events:[...events,{agent:'Mestre',label:'Enviou para Copy'}]}]);
 const progress=[];
 await d.ctx.deliver('meeting','Crie um banner e uma legenda.',r=>d.notices.push(r),null,event=>progress.push(event));
 await d.drain();
 assert.deepEqual(JSON.parse(JSON.stringify(progress)),['Design','Copy'].map(assigned=>({agent:'Mestre',label:'Enviou para '+assigned,assigned})));
 assert.equal(d.notices.length,1);assert.equal(d.ctx.tasks.size,0);
});
test('pesquisa por voz respeita permissão concedida e preferência de abrir ou não o Chrome',async()=>{
 const msg='Minerador, pesquise na Biblioteca de Anúncios da Meta. Pedido: Busque os anúncios de casa no Brasil.';
 for(const [allow,prefer] of [[false,true],[false,false],[true,false],[true,true]]){
   const d=desk([{state:'done'}]);
   d.ctx.settings.metaLibrary=allow;d.ctx.libraryToggle.checked=prefer;
   if(allow&&prefer){await d.deliver(msg);await d.drain();assert.equal(d.calls[0].b.openLibrary,true)}
   else{
     await assert.rejects(d.deliver(msg),e=>e.delivery===true&&(allow?/desmarcada/:/Permitir/).test(e.message));
     assert.equal(d.calls.length,0);
   }
 }
});
test('erro de permissão na entrega é local ao pedido e nunca abre outra busca',async()=>{
 const d=desk([]),c=d.ctx;
 for(const role of ['Meu Mac','Inexistente'])await assert.rejects(c.deliver('meeting','Abra o editor',()=>{},null,null,role),e=>e.delivery===true);
 assert.equal(d.calls.length,0);
 for(const [status,msg,recoverable] of [[403,'Ative Meu Mac em Conexões',true],[403,'Origem não autorizada',false],[401,'Sessão inválida',false]]){
   const seen=[];
   c.api=async(op)=>{seen.push(op);throw Object.assign(Error(msg),{status})};
   await assert.rejects(d.deliver('Abra o editor.'),e=>e.status===status&&!!e.delivery===recoverable);
   assert.deepEqual(seen,['send']);
 }
});
test('se a resposta ao envio cair, retoma o pedido original sem enviar outra vez',async()=>{
 for(const room of ['meeting','outro']){
   const d=desk([{state:'done',chat:room}]),c=d.ctx,original=c.api;
   const calls=[];
   c.api=async(op,b)=>{
     calls.push([op,b.id]);
     if(op==='send')throw Object.assign(Error('Perda de resposta'),{status:503});
     return original(op,b);
   };
   const send=d.deliver('Crie uma arte.');
   if(room==='meeting')assert.equal(await send,'a');else await assert.rejects(send,/Perda de resposta/);
   await d.drain();
   assert.deepEqual(calls,[['send','a'],['run','a']]);
   assert.equal(d.notices.length,room==='meeting'?1:0);
   assert.equal(d.ctx.tasks.size+d.ctx.watches.size,0);
 }
});
test('anexo do escritório segue na sala da reunião pelo mesmo envio do chat',async()=>{
 const d=desk([{state:'done'}]),files=[{name:'teste.png',type:'image/png',data:'YWJj'}];
 let checked;
 d.ctx.upload.checkPayload=b=>checked=b;
 await d.ctx.deliver('meeting','Confira a imagem',r=>d.notices.push(r),null,null,'Automático',files);
 await d.drain();
 const sends=d.calls.filter(x=>x.op==='send');
 assert.equal(sends.length,1);
 assert.equal(sends[0].b,checked);
 assert.equal(checked.files,files);
 assert.equal(checked.chat,'meeting');
 assert.equal(checked.agent,'Automático');
 assert.equal(checked.openLibrary,false);
 assert.equal(d.notices.length,1);
});

test('reunião informa fila e início uma vez cada, mesmo com eventos repetidos',async()=>{
 const event={agent:'Mestre',label:'Iniciou o pedido da fila'};
 const d=desk([{queued:true},{queued:false,events:[event]},{queued:false,state:'done',events:[event]}],{queued:true});
 const progress=[];
 await d.ctx.deliver('meeting','Teste de fila',r=>d.notices.push(r),null,e=>progress.push(e));
 await d.drain();
 assert.equal(JSON.stringify(progress),JSON.stringify([{queued:true},{started:true}]));
 assert.equal(d.notices.at(-1).state,'done');
});
