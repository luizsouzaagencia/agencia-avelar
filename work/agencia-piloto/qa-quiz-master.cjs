'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto'),{setTimeout:pause}=require('node:timers/promises');
if(process.env.ORBITA_REAL==='quiz-master')main().catch(e=>{console.error(e.message);process.exitCode=1});
async function main(){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-quiz-master-'));
  const desk=require('./mesa.cjs').createDesk({directory,createBridge:require('./codex-bridge.cjs').createBridge,schedulerOptions:{intervalMs:0},store:null,library:null});
  try{
    const owner=randomUUID(),call=(op,data)=>desk.handle(owner,op,data);
    const message='Crie um funil de quiz de venda direta sem VSL para a marca fictícia “Ritmo”. Público de mulheres acima de 40 anos interessadas em emagrecimento. Ofereça o guia digital “Minha semana no papel” por R$ 39,90. É um caderno de organização de refeições, pausas e compras com uma folha de planejamento e uma lista de compras. Use 7 perguntas, 3 perfis e uma dica intermediária, com uma pergunta condicional. Visual editorial, cor #16594D e fonte com serifa. Não colete dados pessoais ou de saúde, não prometa resultados. Sem checkout real nem publicação.';
    let r=await call('send',{id:randomUUID(),model:'gpt-6.3-astra',effort:'ultra',agent:'Automático',chat:randomUUID(),message});
    let last;
    const deadline=Date.now()+580000;
    while(r.state==='running'&&Date.now()<deadline){
      await pause(700);r=await call('run',{id:r.id});
      const events=r.events?.at(-1)?.label;
      if(events&&events!==last){last=events;console.log(last)}
    }
    console.log(r.state,r.tasks.map(t=>[t.agent,t.state,t.model,t.effort]));
    assert.equal(r.state,'done',r.error);
    assert.deepEqual(r.tasks.map(t=>t.agent),['Mestre','Quiz','Funil']);
    const q=r.tasks[1].quiz,f=r.tasks[2].funnel;
    assert.equal(q.offer.price,39.9);
    assert.equal(q.branches.length,2);
    assert.equal(q.questions.length,7);
    assert.equal(f.economics.price,39.9);
    assert.equal(q.master.checkout,null);
    fs.writeFileSync(path.join(__dirname,'../quiz-master-real.json'),JSON.stringify({quiz:q,quizPlan:r.tasks[1].quizPlan,funnel:f,message},null,2));
  }finally{await desk.close();fs.rmSync(directory,{recursive:true,force:true})}
}
