'use strict';
// Opt-in Codex turns. No publishing network requests, even with credentials in the environment.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const {createDesk}=require('./mesa.cjs'),{createBridge}=require('./codex-bridge.cjs');
const {createMeta}=require('./meta.cjs'),{createScheduler}=require('./agenda.cjs');
const {regenerate}=require('./renovacao.cjs');

async function testRoutine(){
  if(process.env.ORBITA_REAL!=='routine')return;
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-rotina-live-'));
  const owner=randomUUID(),chat=randomUUID(),id=randomUUID();
  const first=Date.parse('2030-01-01T09:00:00-03:00');
  let clock=first-3600000,sequence=0;
  const ig=[],fb=[];
  const api=createMeta({env:{ORBITA_IG_USER_ID:'11',ORBITA_IG_TOKEN:'mock',ORBITA_FB_PAGE_ID:'22',ORBITA_FB_PAGE_TOKEN:'mock'},wait:async()=>{},fetchImpl:async(url,req)=>{
    const endpoint=new URL(url).pathname.split('/').pop();
    const result=data=>({ok:true,json:async()=>data});
    if(endpoint==='media'){ig.push(req.body.get('caption'));return result({id:String(++sequence)})}
    if(endpoint==='photos'){fb.push(req.body.get('caption')||req.body.get('message'));return result({post_id:'22_'+(++sequence)})}
    if(endpoint==='media_publish')return result({id:String(++sequence)});
    if(url.includes('status_code'))return result({status_code:'FINISHED'});
    if(req.method==='GET')return result({id:endpoint});
    throw Error('URL inesperada');
  }});
  const options={meta:api,now:()=>clock,intervalMs:0};
  let desk=createDesk({directory,createBridge,schedulerOptions:options}),db,scheduler,bridge;
  const op=(type,data)=>desk.handle(owner,type,data);
  try{
    let r=await op('send',{id,chat,agent:'Automático',message:'Você vai fazer três postagens, todos os dias da semana. Faça isso no Instagram e no Facebook. Moda em linho da coleção Nascente. Use legendas curtas, de até 18 palavras, em português do Brasil.',model:'gpt-6.3-astra',effort:'ultra'});
    while(r.state==='running'){await new Promise(resolve=>setTimeout(resolve,500));r=await op('run',{id})}
    const t=r.tasks.at(-1);console.log(r.state,t.agent,t.model,t.effort,r.error||t.text);
    assert.equal(r.state,'done');assert.deepEqual(r.tasks.map(t=>t.agent),['Mestre','Social Media']);
    assert.equal(t.model,'gpt-6.3-astra');assert.equal(t.effort,'ultra');assert.ok(t.calendar.recurring);
    assert.equal(t.calendar.posts.length,21);assert.equal((await op('planned')).items.length,0);
    const schedule={id,version:1,start:'2030-01-01',channels:['instagram','facebook'],mediaUrls:t.calendar.posts.map((_,i)=>'https://media.example.com/'+i+'.jpg'),repeat:'weekly',fresh:true};
    const firstWeek=await op('schedule',schedule);
    assert.equal(firstWeek.items.length,42);
    assert.equal((await op('schedule',schedule)).items.length,42);
    await desk.close();desk=null;
    db=new DatabaseSync(path.join(directory,'conversas','mesa.sqlite3'));
    const cwd=path.join(directory,'conversas','codex',owner);
    bridge=createBridge({cwd});
    const renew=regenerate({getRun:()=>r,bridgeFor:()=>bridge});
    scheduler=createScheduler(db,{...options,renew:async args=>{
      console.log('Preparando semana',args.cycle+1);
      const result=await renew(args);console.log('Novas legendas',result.length);
      return result;
    }});
    for(let day=0;day<14;day++){
      for(const offset of [0,5,10]){
        clock=first+day*86400000+offset*3600000;
        await Promise.all([scheduler.tick(),scheduler.tick()]);
        const summary=scheduler.handle(owner,'planned');
        assert.equal(summary.routines[0].error,null,summary.routines[0].error||'rotina');
      }
      console.log('Dia',day+1,'IG / FB',ig.length,fb.length);
      assert.equal(ig.length,(day+1)*3);assert.equal(fb.length,(day+1)*3);
      if(day===12)break; // cycle 3 would start generating on day 14
    }
    db.prepare("UPDATE weekly_routines SET due=due+86400000 WHERE owner=?").run(owner);
    for(const offset of [0,5,10]){
      clock=first+13*86400000+offset*3600000;await scheduler.tick();
    }
    for(const series of [ig,fb]){
      assert.equal(series.length,42);assert.equal(new Set(series).size,42);
    }
    const result=scheduler.handle(owner,'planned');
    assert.equal(result.items.filter(p=>p.state==='published').length,84);
    console.log('14 dias, 84 envios simulados com duas semanas escritas pelo Codex. OK');
  }finally{
    await desk?.close();await scheduler?.close();bridge?.close();db?.close();
    fs.rmSync(directory,{recursive:true,force:true});
  }
}
testRoutine().catch(e=>{console.error(e);process.exitCode=1});
