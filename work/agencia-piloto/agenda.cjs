'use strict';

// Only authenticated "schedule" approves an agenda. The approved first week
// fixes the destinations, dates, times and media even when captions are renewed.
const {randomUUID,createHash}=require('node:crypto');
const adapter=require('./meta.cjs');
const {signature}=require('./renovacao.cjs');
const dayMs=86400000,weekMs=7*dayMs,lateMs=90000;
const renewalTimeout=12*60000,retryDelay=30*60000;
const checkDelays=[1,5,30].map(n=>n*60000);
const confirming='A Meta devolveu um ID. O Órbita vai conferir a publicação sem reenviar.';
const notConfirmed='Não foi possível confirmar o ID. Confira o perfil antes de publicar de novo.';
const idLike=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
const missed='Horário vencido. O envio não será repetido.';
function fail(status,message){throw Object.assign(new Error(message),{status});}
function dateStart(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail(400,'Escolha o primeiro dia da agenda.');
  const parsed=Date.parse(value+'T00:00:00-03:00'); // America/Recife
  if(!Number.isFinite(parsed)||new Date(parsed).toISOString().slice(0,10)!==value)
    fail(400,'Revise a data inicial.');
  return parsed;
}
function createScheduler(db,{meta=adapter,now=Date.now,intervalMs=15000,renew}={}) {
  const sql=s=>db.prepare(s);
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const result=fn();db.exec('COMMIT');return result;}
    catch(e){db.exec('ROLLBACK');throw e;}
  }
  transaction(()=>{
    db.exec(`CREATE TABLE IF NOT EXISTS weekly_routines(
      id TEXT PRIMARY KEY,owner TEXT NOT NULL,run TEXT NOT NULL REFERENCES runs(id),version INTEGER NOT NULL,
      start TEXT NOT NULL,base INTEGER NOT NULL,title TEXT NOT NULL,channels TEXT NOT NULL,perWeek INTEGER NOT NULL,
      approval TEXT NOT NULL,fresh INTEGER NOT NULL,state TEXT NOT NULL,
      cycle INTEGER NOT NULL DEFAULT 1,due INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,
      job TEXT,lease INTEGER,error TEXT,resumed_at INTEGER);
      CREATE UNIQUE INDEX IF NOT EXISTS active_calendar ON weekly_routines(run) WHERE state IN ('active','paused');
      CREATE INDEX IF NOT EXISTS renew_calendar ON weekly_routines(state,due);
      CREATE TABLE IF NOT EXISTS planned_posts(
      id TEXT PRIMARY KEY,owner TEXT NOT NULL,run TEXT NOT NULL REFERENCES runs(id),
      version INTEGER NOT NULL,entry INTEGER NOT NULL,channel TEXT NOT NULL,target TEXT NOT NULL,
      at INTEGER NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,media TEXT NOT NULL,
      state TEXT NOT NULL,checkpoint TEXT,confirmed TEXT,url TEXT,error TEXT,worker TEXT,lease INTEGER);
      CREATE INDEX IF NOT EXISTS due_posts ON planned_posts(state,at);`);
    // Preserve all v1 approvals and checkpoints. Each following week gets a
    // distinct identity, including cancelled, failed or ambiguous occurrences.
    if(!sql('PRAGMA table_info(weekly_routines)').all().some(c=>c.name==='resumed_at'))
      db.exec('ALTER TABLE weekly_routines ADD COLUMN resumed_at INTEGER');
    const columns=sql("PRAGMA table_info(planned_posts)").all().map(c=>c.name);
    if(!columns.includes('routine')){
      db.exec(`ALTER TABLE planned_posts ADD COLUMN routine TEXT REFERENCES weekly_routines(id);
        ALTER TABLE planned_posts ADD COLUMN cycle INTEGER;
        DROP INDEX IF EXISTS unique_delivery;`);
    }
    if(!columns.includes('verify_at')){
      db.exec(`ALTER TABLE planned_posts ADD COLUMN verify_at INTEGER;
        ALTER TABLE planned_posts ADD COLUMN verifications INTEGER NOT NULL DEFAULT 0;`);
    }
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS unique_delivery ON planned_posts(run,entry,channel)
      WHERE routine IS NULL AND state IN ('scheduled','sending','published','review');
      CREATE UNIQUE INDEX IF NOT EXISTS weekly_delivery ON planned_posts(routine,cycle,entry,channel);
      CREATE INDEX IF NOT EXISTS target_time ON planned_posts(target,at);
      CREATE INDEX IF NOT EXISTS verify_delivery ON planned_posts(verify_at) WHERE state='review' AND verify_at IS NOT NULL;
      CREATE INDEX IF NOT EXISTS owner_time ON planned_posts(owner,at);`);
  });
  const inflight=new Map(),renewals=new Map(),batches=new Set();
  const worker=randomUUID();
  let stopped=false;
  function planned(owner){
    // Retain all pending work. Bound only the history payload, never its storage.
    const items=sql(`SELECT id,at,run,channel,state,title,body,error,url,routine,cycle FROM planned_posts
      WHERE owner=? AND (state IN ('scheduled','sending','paused') OR id IN
        (SELECT id FROM planned_posts WHERE owner=? AND state NOT IN ('scheduled','sending','paused')
         ORDER BY at DESC,rowid DESC LIMIT 300))
      ORDER BY at,channel`).all(owner,owner)
      .map(({error,url,routine,cycle,...row})=>({...row,...(error?{error}:{}),...(url?{url}:{}),...(routine?{routine,cycle}:{})}));
    const routines=sql(`SELECT id,run,version,start,title,channels,perWeek,fresh,state,error,job,
      (SELECT min(at) FROM planned_posts WHERE routine=r.id AND state='scheduled') AS nextAt
      FROM weekly_routines r WHERE owner=? ORDER BY rowid DESC`).all(owner)
      .map(({job,channels,fresh,...row})=>({...row,channels:JSON.parse(channels),fresh:!!fresh,renewing:!!job}));
    return {items,routines};
  }
  function getCalendar(owner,id) {
    const row=idLike(id)&&sql('SELECT r.record FROM runs r JOIN chats c ON c.id=r.chat WHERE c.owner=? AND r.id=?').get(owner,id);
    if(!row)fail(404,'Não encontrei esse calendário.');
    const record=JSON.parse(row.record);
    const calendar=record.tasks?.find(t=>t.calendar)?.calendar;
    if(record.state!=='done'||!calendar?.posts?.length)fail(409,'A agenda ainda não está pronta para revisão.');
    return calendar;
  }
  const current=run=>sql("SELECT * FROM weekly_routines WHERE run=? AND state IN ('active','paused')").get(run);
  const routineById=id=>sql('SELECT * FROM weekly_routines WHERE id=?').get(id);
  function invalidate(owner,id,cancelScheduled) {
    if(sql("SELECT 1 FROM planned_posts WHERE owner=? AND run=? AND state='sending'").get(owner,id))
      fail(409,'Há uma publicação em andamento. Aguarde a confirmação antes de editar.');
    if(cancelScheduled!==true){
      if(current(id)||sql("SELECT 1 FROM planned_posts WHERE owner=? AND run=? AND state='scheduled'").get(owner,id))
        fail(409,'Existem publicações ou rotinas agendadas. Reabra o calendário para confirmar a alteração.');
      return;
    }
    sql("UPDATE weekly_routines SET state='cancelled',job=NULL,lease=NULL WHERE owner=? AND run=? AND state!='cancelled'").run(owner,id);
    sql("UPDATE planned_posts SET state='cancelled',error='Agenda alterada. Aprove a nova versão.' WHERE owner=? AND run=? AND state IN ('scheduled','paused')").run(owner,id);
    // invalidate is called inside the calendar editor's own transaction.
    queueMicrotask(()=>{if(!stopped)abortObsolete()});
  }
  function verifySlot(target,at,weekly) {
    // Check both known rows and future slots not yet materialized (including
    // paused routines). Recife is UTC−03 all year.
    const occupied=sql(`SELECT 1 FROM planned_posts WHERE target=? AND at>=?
      AND ${weekly?'(at-?)%'+weekMs+'=0':'at=?'} AND state IN ('scheduled','paused','sending','published','review') LIMIT 1`)
      .get(target,at,at);
    const recurring=sql(`SELECT 1 FROM planned_posts p JOIN weekly_routines r ON p.routine=r.id
      WHERE p.target=? AND p.cycle=0 AND r.state!='cancelled' AND (p.at-?)%?=0
      ${weekly?'':'AND p.at<=?'} LIMIT 1`).get(target,at,weekMs,...(weekly?[]:[at]));
    if(occupied||recurring)fail(409,'Já existe uma publicação para esta conta nesse horário. Revise a agenda antes de continuar.');
  }
  // https://developers.facebook.com/documentation/instagram-platform/content-publishing/
  // Catch conflicts visible to this scheduler. Posts made by other apps and
  // the account's actual remote quota remain subject to Meta's checks.
  function checkInstagramWindow(target,added,routine){
    if(!added.length)return;
    const times=new Set(added);
    const submitted=[...times].sort((a,b)=>a-b);
    const rows=sql(`SELECT at FROM planned_posts WHERE target=? AND at>? ${routine?'':'AND at<?'}
      AND state IN ('scheduled','sending','published','review','paused')`)
      .all(target,submitted[0]-dayMs,...(routine?[]:[submitted.at(-1)+dayMs]));
    const occupied=new Set(rows.map(r=>r.at));
    // A routine's next weeks don't have rows yet. Project only near dated
    // posts and, for a new routine, across one fully recurring week boundary.
    const future=sql(`SELECT p.routine,p.at+r.cycle*? AS next FROM planned_posts p
      JOIN weekly_routines r ON r.id=p.routine
      WHERE p.target=? AND p.cycle=0 AND r.state IN ('active','paused')`).all(weekMs,target);
    const weeks=new Set();
    for(const at of occupied){
      weeks.add(Math.floor((at-dayMs)/weekMs));
      weeks.add(Math.floor((at+dayMs)/weekMs));
    }
    if(routine){
      const latest=future.reduce((end,row)=>Math.max(end,row.next),submitted.at(-1));
      const full=Math.floor(latest/weekMs)+1;
      weeks.add(full);weeks.add(full+1);
    }
    for(const row of future)for(const week of weeks){
      const at=week*weekMs+row.next%weekMs;
      if(at<row.next)continue;
      occupied.add(at);
      if(row.routine===routine)times.add(at);
    }
    const all=[...occupied].sort((a,b)=>a-b);
    let left=0,lastAdded=-1;
    for(const [right,time] of all.entries()){
      if(times.has(time))lastAdded=right;
      while(time-all[left]>=dayMs)left++;
      if(lastAdded>=left&&right-left>=100)fail(400,'Esta conta do Instagram ultrapassaria 100 publicações em 24 horas. Distribua as pautas em outros horários.');
    }
  }
  const insert=sql(`INSERT INTO planned_posts(id,owner,run,version,entry,channel,target,at,title,body,media,state,routine,cycle,error)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  function addPost(row,routine=null,cycle=null,expired=false){
    insert.run(randomUUID(),row.owner,row.run,row.version,row.entry,row.channel,row.target,row.at,
      row.title,row.body,row.media,expired?'missed':'scheduled',routine,cycle,expired?missed:null);
  }
  function schedule(owner,{id,version,start,mediaUrls=[],channels,repeat,fresh=false}) {
    const calendar=getCalendar(owner,id);
    if(calendar.version!==version)fail(409,'A agenda mudou. Revise a versão atual antes de aprovar.');
    if(!Array.isArray(channels)||!channels.length||channels.some(c=>!['instagram','facebook'].includes(c)||!calendar.channels.includes(c)))
      fail(400,'Escolha os canais desta agenda.');
    if(!Array.isArray(mediaUrls)||mediaUrls.length>calendar.posts.length)
      fail(400,'Revise as fotos associadas às publicações.');
    const weekly=repeat==='weekly';
    if((repeat!=null&&!weekly&&repeat!=='once')||typeof fresh!=='boolean'||(fresh&&!weekly))
      fail(400,'Escolha se deseja repetir a semana.');
    if(weekly&&(calendar.days!==7||calendar.posts.length!==7*calendar.perDay))
      fail(400,'Para repetir a agenda, prepare um calendário de sete dias.');
    if(fresh&&typeof renew!=='function')fail(409,'A criação de novas legendas não está disponível neste serviço.');
    const base=dateStart(start),cutoff=now();
    const configured=meta.status();
    const selected=[...new Set(channels)].sort();
    const slots=[];
    for(const channel of selected){
      const target=meta.targetKey(channel);
      if(!configured[channel]||!target)fail(409,'Conecte '+(channel==='instagram'?'o Instagram profissional':'a Página do Facebook')+' antes de agendar.');
      const times=new Set();
      for(const [entry,post] of calendar.posts.entries()){
        const body=post.channels[channel];
        if(!Number.isInteger(post.day)||post.day<1||post.day>calendar.days||!/^([01]\d|2[0-3]):[0-5]\d$/.test(post.time)||typeof body!=='string'||!body.trim())
          fail(400,'Revise o texto e o horário da pauta '+(entry+1)+'.');
        if(channel==='instagram'&&Array.from(body).length>2200)
          fail(400,'Reduza a legenda da pauta '+(entry+1)+' para até 2.200 caracteres.');
        const [hour,minute]=post.time.split(':').map(Number);
        const at=base+(post.day-1)*dayMs+(hour*60+minute)*60000;
        if(times.has(at))fail(400,'Escolha horários diferentes para cada pauta no mesmo dia.');
        times.add(at);
        let media;
        try {media=meta.validateMedia(channel,mediaUrls[entry]??'');}
        catch(e){fail(400,'Pauta '+(entry+1)+'. '+e.message);}
        slots.push({owner,run:id,version,entry,channel,target,at,title:post.title,body,media});
      }
    }
    const oldRoutine=current(id);
    const approval=createHash('sha256').update(JSON.stringify([slots,fresh])).digest('hex');
    if(oldRoutine){
      if(weekly&&oldRoutine.approval===approval)return;
      fail(409,'Este calendário já tem uma rotina. Cancele a rotina antes de mudar a programação.');
    }
    let routine=null;
    if(weekly){
      if(sql("SELECT 1 FROM planned_posts WHERE run=? AND state IN ('scheduled','sending')").get(id))
        fail(409,'Cancele os envios anteriores deste calendário antes de repetir a semana.');
      if(sql('SELECT 1 FROM weekly_routines WHERE run=? AND approval=?').get(id,approval))
        fail(409,'Esta rotina foi cancelada. Escolha outra data inicial ou edite o calendário.');
      routine=randomUUID();
      sql(`INSERT INTO weekly_routines(id,owner,run,version,start,base,title,channels,perWeek,approval,fresh,state,due)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,'active',?)`)
        .run(routine,owner,id,version,start,base,calendar.posts[0].title,JSON.stringify(selected),
          calendar.posts.length,approval,Number(fresh),base+weekMs-dayMs);
    }
    const existing=sql("SELECT * FROM planned_posts WHERE run=? AND entry=? AND channel=? AND routine IS NULL AND state IN ('scheduled','sending','published','review')");
    const instagram=[];
    for(const slot of slots){
      const old=!weekly&&existing.get(id,slot.entry,slot.channel);
      if(old){
        const sent=old.state==='published'||old.state==='review';
        if((sent||old.version===version)&&old.target===slot.target&&old.at===slot.at&&old.media===slot.media&&old.body===slot.body)continue;
        if(sent)
          fail(409,'A pauta '+(slot.entry+1)+' já foi publicada ou está em conferência no '+(slot.channel==='instagram'?'Instagram':'Facebook')+'. Confira o envio anterior e crie um novo calendário para as próximas publicações.');
        fail(409,'Essa pauta já está agendada. Cancele o envio anterior antes de mudar o destino ou o horário.');
      }
      if(!Number.isSafeInteger(slot.at)||slot.at<=cutoff)fail(400,'Escolha uma data com todos os horários no futuro, pelo horário de Recife.');
      verifySlot(slot.target,slot.at,weekly);
      addPost(slot,routine,weekly?0:null);
      if(slot.channel==='instagram')instagram.push(slot.at);
    }
    checkInstagramWindow(meta.targetKey('instagram'),instagram,routine);
  }
  function control(owner,op,id){
    const r=idLike(id)&&routineById(id);
    if(!r||r.owner!==owner)fail(404,'Rotina não encontrada.');
    const state={pauseRoutine:'paused',resumeRoutine:'active',cancelRoutine:'cancelled'}[op];
    if(state===r.state)return;
    if(r.state==='cancelled')fail(409,'Esta rotina já foi cancelada.');
    if(state==='active'){
      if(getCalendar(owner,r.run).version!==r.version)fail(409,'Revise a nova versão da agenda.');
      for(const {target,channel} of sql('SELECT DISTINCT target,channel FROM planned_posts WHERE routine=? AND cycle=0').all(id)){
        if(target!==meta.targetKey(channel))fail(409,'A conta mudou ou foi desconectada. Restaure a conexão original para retomar.');
      }
      const resumed=now();
      sql("UPDATE weekly_routines SET resumed_at=? WHERE id=?").run(resumed,id);
      sql("UPDATE planned_posts SET state='missed',error=? WHERE routine=? AND state='paused' AND at<=?").run(missed,id,resumed);
      sql("UPDATE planned_posts SET state='scheduled' WHERE routine=? AND state='paused'").run(id);
    }else{
      sql("UPDATE planned_posts SET state=? WHERE routine=? AND state IN ('scheduled','paused')").run(state,id);
      // Stop photos still being processed. Once a publishing request may have
      // reached the network, preserve its confirmation or review trail.
      sql(`UPDATE planned_posts SET state='cancelled',worker=NULL,lease=NULL,error='Rotina interrompida antes da publicação.'
        WHERE routine=? AND state='sending' AND (checkpoint IS NULL OR
        (json_valid(checkpoint) AND json_extract(checkpoint,'$.stage') IN ('pending','ready')))`).run(id);
    }
    // An explicit pause interrupts the current renewal without a failed attempt.
    sql(`UPDATE weekly_routines SET state=?,job=NULL,lease=NULL,
      attempts=CASE WHEN job IS NOT NULL AND attempts>0 THEN attempts-1 ELSE attempts END WHERE id=?`).run(state,id);
  }
  function abortObsolete(){
    for(const [job,{id,controller}] of renewals){
      if(routineById(id)?.job!==job)controller.abort();
    }
    for(const [id,controller] of inflight){
      if(sql('SELECT state FROM planned_posts WHERE id=?').get(id)?.state==='cancelled')controller.abort();
    }
  }
  function handle(owner,op,b={}) {
    if(!idLike(owner))fail(401,'Entre no Órbita para acessar a agenda.');
    if(stopped)fail(503,'O agendador está encerrado.');
    if(op==='planned')return planned(owner);
    transaction(()=>{
      if(op==='schedule')schedule(owner,b);
      else if(['pauseRoutine','resumeRoutine','cancelRoutine'].includes(op))control(owner,op,b.id);
      else if(op==='unschedule'){
        const row=idLike(b.id)&&sql('SELECT state FROM planned_posts WHERE owner=? AND id=?').get(owner,b.id);
        if(!row)fail(404,'Envio não encontrado.');
        if(row.state==='scheduled')sql("UPDATE planned_posts SET state='cancelled' WHERE id=? AND owner=?").run(b.id,owner);
        else if(row.state!=='cancelled')fail(409,'Esse envio não está mais na fila.');
      }else fail(404,'Opção indisponível.');
    });
    abortObsolete();
    return planned(owner);
  }

  // cycle is the next week to materialize (zero is the approved week).
  // A durable claim protects against overlapping timers and multiple servers.
  function advance(r,cycle,error=null){
    sql(`UPDATE weekly_routines SET cycle=?,due=?,error=?,attempts=0,job=NULL,lease=NULL WHERE id=?`)
      .run(cycle+1,r.base+(cycle+1)*weekMs-dayMs,error,r.id);
  }
  function claimRenewal(id,at){
    const r=routineById(id);
    if(r?.state!=='active'||r.due>at||r.lease>at)return;
    const cycle=Math.max(r.cycle,Math.floor((at-r.base)/weekMs));
    const attempts=cycle===r.cycle?r.attempts:0;
    if(attempts>=3){
      advance(r,cycle,'Não consegui preparar esta semana. Os textos anteriores não serão publicados.');
      return;
    }
    const job=randomUUID();
    sql(`UPDATE weekly_routines SET job=?,lease=?,cycle=?,attempts=? WHERE id=?`)
      .run(job,at+renewalTimeout+60000,cycle,attempts+1,id);
    return {...r,job,cycle,attempts:attempts+1,channels:JSON.parse(r.channels)};
  }
  function priorPosts(r,calendar){
    const posts=calendar.posts.map(({day,time})=>({day,time,channels:{}}));
    for(const p of sql(`SELECT title,body,channel,entry FROM planned_posts WHERE routine=?
       AND cycle=(SELECT MAX(cycle) FROM planned_posts WHERE routine=?)`).all(r.id,r.id)){
      posts[p.entry].title=p.title;
      posts[p.entry].channels[p.channel]=p.body;
    }
    return posts;
  }
  function validateRenewal(r,calendar,posts){
    if(!Array.isArray(posts)||posts.length!==r.perWeek)throw Error('pautas');
    const seen=new Set();
    const key=(channel,text)=>channel+'|'+signature(text);
    for(const [i,post] of posts.entries()){
      const slot=calendar.posts[i];
      if(!post||post.day!==slot.day||post.time!==slot.time||typeof post.title!=='string'||!post.title.trim()||Array.from(post.title).length>170)throw Error('horários');
      for(const channel of r.channels){
        const text=post.channels?.[channel];
        if(typeof text!=='string'||!text.trim()||Array.from(text).length>(channel==='instagram'?2200:5000)||seen.has(key(channel,text)))
          throw Error('legenda');
        seen.add(key(channel,text));
      }
    }
    // The model only receives the reference and most recent weeks. Compare
    // locally against all earlier cycles without uploading the full archive.
    for(const {channel,body} of sql('SELECT channel,body FROM planned_posts WHERE routine=?').iterate(r.id)){
      if(seen.has(key(channel,body)))throw Error('legenda repetida');
    }
  }
  async function prepare(id,at){
    const r=transaction(()=>claimRenewal(id,at));
    if(!r)return;
    const controller=new AbortController(),{signal}=controller;
    const timeout=setTimeout(()=>controller.abort(),renewalTimeout);
    renewals.set(r.job,{id,controller});
    try{
      const calendar=getCalendar(r.owner,r.run);
      if(calendar.version!==r.version)throw Error('versão');
      let posts=calendar.posts;
      if(r.fresh){
        const previous=priorPosts(r,calendar);
        const interrupted=new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('interrompida')),{once:true}));
        posts=await Promise.race([renew({owner:r.owner,run:r.run,cycle:r.cycle,calendar:structuredClone(calendar),
          channels:r.channels.slice(),signal,previousPosts:structuredClone(previous)}),interrupted]);
        validateRenewal(r,calendar,posts);
      }
      transaction(()=>{
        if(routineById(id)?.job!==r.job||signal.aborted||stopped)return;
        const original=sql('SELECT * FROM planned_posts WHERE routine=? AND cycle=0').all(id);
        if(original.length!==r.channels.length*r.perWeek)throw Error('semana incompleta');
        // Never let generated content change the mask of approved slots, URLs,
        // destinations or account IDs. Schedule all channels atomically.
        const cutoff=now()-lateMs;
        for(const row of original){
          const post=posts[row.entry];
          row.at+=r.cycle*weekMs;
          row.title=post.title;
          row.body=post.channels[row.channel];
          // The normal 90s processing grace never covers time spent paused,
          // including weeks not yet generated when the routine was resumed.
          addPost(row,id,r.cycle,row.at<cutoff||row.at<=r.resumed_at);
        }
        advance(r,r.cycle);
      });
    }catch{
      transaction(()=>{
        if(routineById(id)?.job!==r.job)return;
        if(r.attempts>=3&&!stopped)advance(r,r.cycle,'A nova semana não ficou pronta. Nenhum texto anterior será reaproveitado.');
        else sql(`UPDATE weekly_routines SET job=NULL,lease=NULL,due=?,attempts=?,error=? WHERE id=?`)
          .run(stopped?now():now()+retryDelay,stopped?r.attempts-1:r.attempts,
            stopped?null:'Não consegui preparar a próxima semana. Nova tentativa em 30 minutos.',id);
      });
    }finally{
      clearTimeout(timeout);
      renewals.delete(r.job);
    }
  }
  async function deliver(row) {
    const claim=sql("UPDATE planned_posts SET state='sending',worker=?,lease=? WHERE id=? AND state='scheduled'");
    if(!claim.run(worker,now()+9*60000,row.id).changes)return;
    let checkpoint;
    const finish=(state,error=null,proof={})=>{
      const check=state==='review'&&checkpoint?.stage==='sent'&&checkpoint.id&&typeof meta.confirm==='function';
      sql("UPDATE planned_posts SET state=?,error=?,confirmed=?,url=?,verify_at=?,worker=NULL,lease=NULL WHERE id=? AND worker=? AND state='sending'")
        .run(state,check?confirming:error,proof.id||null,proof.url||null,check?now()+checkDelays[0]:null,row.id,worker);
    };
    const controller=new AbortController();
    inflight.set(row.id,controller);
    try{
      const calendar=getCalendar(row.owner,row.run);
      if(calendar.version!==row.version)return finish('cancelled','A agenda mudou. Revise a nova versão.');
      if(meta.targetKey(row.channel)!==row.target)return finish('failed','A conta mudou ou foi desconectada. Revise o destino.');
      checkpoint=row.checkpoint?JSON.parse(row.checkpoint):null;
      const result=await meta.publish({
        channel:row.channel,text:row.body,mediaUrl:row.media,checkpoint,signal:controller.signal,
        onCheckpoint:async state=>{
          // Instagram may take minutes to process a photo. Recheck permission
          // to publish after that wait, immediately before the irreversible POST.
          if(state.stage==='sending'&&(meta.targetKey(row.channel)!==row.target||
             (row.routine&&routineById(row.routine)?.state!=='active')||stopped))
            throw Error('Envio interrompido.');
          const saved=sql("UPDATE planned_posts SET checkpoint=? WHERE id=? AND worker=? AND state='sending'")
            .run(JSON.stringify(state),row.id,worker);
          if(!saved.changes)throw Error('Envio indisponível.');
          checkpoint=state;
        }
      });
      if(!result?.id)return finish('review','Confira se a publicação apareceu no perfil.');
      finish('published',null,result);
    }catch(e){
      if(checkpoint?.stage==='confirmed'&&checkpoint.id)return finish('published',null,checkpoint);
      const uncertain=['sending','sent'].includes(checkpoint?.stage)||['META_UNCERTAIN','META_CONFIRM'].includes(e.code);
      if(!uncertain&&row.routine&&routineById(row.routine)?.state!=='active')
        return finish('cancelled','A rotina foi interrompida antes da publicação.');
      const message=e?.code?.startsWith('META_')?e.message:
        uncertain?'Confira a publicação na rede antes de tentar de novo.':'Não foi possível concluir o envio. Revise a agenda.';
      finish(uncertain?'review':'failed',message);
    }finally{inflight.delete(row.id);}
  }
  // An accepted post may not be readable immediately. Keep it in review and
  // claim a bounded number of GETs. Never put it back in the publishing queue.
  async function confirm(row,at){
    const attempt=row.verifications+1;
    const next=attempt<checkDelays.length?at+checkDelays[attempt]:null;
    const claim=sql(`UPDATE planned_posts SET verifications=?,verify_at=?,error=?
      WHERE id=? AND state='review' AND verifications=? AND verify_at<=?`);
    if(!claim.run(attempt,next,next?confirming:notConfirmed,row.id,row.verifications,at).changes)return;
    if(meta.targetKey(row.channel)!==row.target)return;
    const controller=new AbortController();
    inflight.set(row.id,controller);
    try{
      const checkpoint=JSON.parse(row.checkpoint);
      if(checkpoint?.stage!=='sent'||!checkpoint.id)return;
      const proof=await meta.confirm({channel:row.channel,text:row.body,mediaUrl:row.media,checkpoint,signal:controller.signal});
      if(proof?.id!==checkpoint.id)return;
      sql(`UPDATE planned_posts SET state='published',confirmed=?,url=?,checkpoint=?,verify_at=NULL,error=NULL
        WHERE id=? AND state='review' AND checkpoint=?`).run(proof.id,proof.url||null,
          JSON.stringify({...checkpoint,stage:'confirmed',url:proof.url}),row.id,row.checkpoint);
    }catch{
      // The next verification was reserved before the read, including across
      // a restart. A failed check never implies a failed publication.
    }finally{if(inflight.get(row.id)===controller)inflight.delete(row.id)}
  }
  async function processDue(){
    if(stopped)return;
    const at=now();
    // A machine waking after a missed slot must never send a backlog.
    sql("UPDATE planned_posts SET state='missed',error=? WHERE state='scheduled' AND at<?").run(missed,at-lateMs);
    const stale=sql("SELECT id,checkpoint FROM planned_posts WHERE state='sending' AND lease<?").all(at);
    for(const row of stale){
      let proof;
      try{proof=JSON.parse(row.checkpoint)}catch{}
      if(proof?.stage==='confirmed'&&proof.id){
        sql("UPDATE planned_posts SET state='published',confirmed=?,url=?,worker=NULL,lease=NULL WHERE id=? AND state='sending'").run(proof.id,proof.url||null,row.id);
      }else if(proof?.stage==='sent'&&proof.id&&typeof meta.confirm==='function'){
        sql("UPDATE planned_posts SET state='review',error=?,verify_at=?,worker=NULL,lease=NULL WHERE id=? AND state='sending'").run(confirming,at,row.id);
      }else sql("UPDATE planned_posts SET state='review',error='Envio interrompido. Confira a publicação no perfil.',worker=NULL,lease=NULL WHERE id=? AND state='sending'").run(row.id);
    }
    const upcoming=sql("SELECT id FROM weekly_routines WHERE state='active' AND due<=? AND (lease IS NULL OR lease<=?)").all(at,at);
    const work=upcoming.map(({id})=>prepare(id,at));
    const due=sql("SELECT * FROM planned_posts WHERE state='scheduled' AND at<=? ORDER BY at LIMIT 20").all(at);
    const checks=typeof meta.confirm==='function'?sql("SELECT * FROM planned_posts WHERE state='review' AND verify_at<=? ORDER BY verify_at LIMIT 20").all(at):[];
    await Promise.allSettled([...work,...due.map(deliver),...checks.map(row=>confirm(row,at))]);
  }
  function tick(){
    // Each row is claimed synchronously before its first network request.
    // A slow image upload cannot block a later posting slot.
    const work=processDue().finally(()=>batches.delete(work));
    batches.add(work);
    return work;
  }
  const timer=intervalMs>0?setInterval(()=>tick().catch(()=>{}),intervalMs):null;
  timer?.unref();
  return {handle,invalidate,tick,async close(){
    stopped=true;
    clearInterval(timer);
    for(const {controller} of renewals.values())controller.abort();
    for(const controller of inflight.values())controller.abort();
    await Promise.allSettled([...batches]);
  }};
}
module.exports={createScheduler};
