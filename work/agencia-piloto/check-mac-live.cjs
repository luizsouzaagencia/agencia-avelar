'use strict';
// Isolated dry run with a real Codex proposal. Strictly recognize this fixture
// before approving it. App launches and arbitrary actions are not permitted.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const assert=require('node:assert/strict');
const {createDesk}=require('./mesa.cjs');
const {createBridge}=require('./codex-bridge.cjs');
async function test(){
  if(process.env.ORBITA_REAL!=='mac')return;
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-mac-live-')),home=path.join(root,'home');
  fs.mkdirSync(path.join(home,'Documents'),{recursive:true});
  const id=randomUUID(),owner=randomUUID(),chat=randomUUID(),session=randomUUID();
  const desk=createDesk({directory:path.join(root,'local'),createBridge,macOptions:{home}});
  const call=(type,data)=>desk.handle(owner,type,data,session);
  const wait=async r=>{while(r.state==='running'){await delay(250);r=await call('run',{id})}return r};
  try{
    const r=await wait(await call('send',{id,chat,message:'No meu Mac, crie uma pasta chamada Campanha na pasta Órbita. Dentro dela crie briefing.txt com o texto exato “Coleção Nascente”. Liste os arquivos de Campanha e consulte a versão do macOS.',agent:'Automático',model:'gpt-6.3-astra',effort:'ultra'}));
    console.log(r.state,r.error,r.tasks.map(t=>[t.agent,t.model,t.effort,t.text.slice(0,90)]),r.mac?.steps);
    assert.equal(r.state,'review');assert(!fs.existsSync(path.join(home,'Documents','Órbita')));
    assert.deepEqual(r.mac.steps.map(s=>s.title.split(' ')[0]),['Criar','Criar','Listar','Consultar']);
    assert.match(r.mac.steps[3].title,/versão do macOS/);
    const done=await wait(await call('macApprove',{id,ticket:r.mac.ticket}));
    console.log(done.state,done.mac.steps.map(s=>s.result),done.mac.notice);
    assert.equal(done.state,'done');assert.match(done.mac.steps.at(-1).result,/macOS \d/);
    assert.equal(fs.readFileSync(path.join(home,'Documents','Órbita','Campanha','briefing.txt'),'utf8').trim(),'Coleção Nascente');
    assert.match(done.mac.steps[2].result,/briefing.txt/);
    console.log('Ações reais verificadas em pasta temporária');
  }finally{await desk.close();fs.rmSync(root,{recursive:true,force:true});}
}
test().catch(e=>{console.error(e);process.exitCode=1});
