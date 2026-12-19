'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {randomUUID}=require('node:crypto');
const {createMeta}=require('./meta.cjs');
const {createScheduler}=require('./agenda.cjs');

const first=Date.parse('2030-01-01T09:00:00-03:00');
function setup(t,renew) {
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE chats(id TEXT PRIMARY KEY,owner TEXT);CREATE TABLE runs(id TEXT PRIMARY KEY,chat TEXT, record TEXT)');
  const owner=randomUUID(),chat=randomUUID(),id=randomUUID();
  const channels=['instagram','facebook'];
  const calendar={days:7,perDay:3,channels,version:1,posts:Array.from({length:21},(_,i)=>({
    day:1+Math.floor(i/3),time:['09:00','14:00','19:00'][i%3],title:'Pauta '+i,
    channels:{instagram:'IG '+i,facebook:'FB '+i}
  }))};
  const record={state:'done',tasks:[{calendar}]};
  db.prepare('INSERT INTO chats VALUES(?,?)').run(chat,owner);
  db.prepare('INSERT INTO runs VALUES(?,?,?)').run(id,chat,JSON.stringify(record));
  const sync=()=>db.prepare('UPDATE runs SET record=? WHERE id=?').run(JSON.stringify(record),id);
  const submitted={id,channels,version:1,start:'2030-01-01',mediaUrls:calendar.posts.map((_,i)=>'https://media.example.com/'+i+'.jpg')};
  const env={ORBITA_FB_PAGE_ID:'123',ORBITA_FB_PAGE_TOKEN:'secret',ORBITA_IG_USER_ID:'456',ORBITA_IG_TOKEN:'secret'};
  const calls=[];
  const meta={
    ...createMeta({env,fetchImpl:async()=>{throw Error('No network in this test')}}),
    async publish(job){
      calls.push(job);
      await job.onCheckpoint({stage:'sending'});
      const id=String(calls.length);
      await job.onCheckpoint({stage:'confirmed',id});
      return {id};
    }
  };
  const clock={at:first-3600000};
  const options={meta,now:()=>clock.at,intervalMs:0,renew};
  const scheduler=createScheduler(db,options);
  t.after(async()=>{await scheduler.close();db.close();});
  const schedule=opts=>scheduler.handle(owner,'schedule',{...submitted,...opts}).items;
  const list=()=>scheduler.handle(owner,'planned').items;
  return {db,owner,submitted,sync,record,env,calls,meta,clock,scheduler,options,schedule,list};
}

test('aprovação explícita da semana, 21 pautas em duas redes, datas no fuso de Recife',async t=>{
  const {scheduler,schedule,list,calls,clock,db}=setup(t);
  assert.deepEqual(list(),[]);
  const rows=schedule();
  assert.equal(rows.length,42);
  assert.deepEqual(schedule(),rows);
  assert.equal(rows[0].at,first);
  assert.equal(rows.at(-1).at,Date.parse('2030-01-07T22:00:00Z'));
  assert.equal(rows[0].state,'scheduled');
  await scheduler.tick();assert.equal(calls.length,0);
  clock.at=first;
  await Promise.all([scheduler.tick(),scheduler.tick()]);
  assert.deepEqual(calls.map(x=>x.text).sort(),['FB 0','IG 0']);
  assert.equal(list().filter(x=>x.state==='published').length,2);
  assert.ok(db.prepare("SELECT checkpoint,confirmed FROM planned_posts WHERE state='published'").all().every(x=>JSON.parse(x.checkpoint).id===x.confirmed));
  assert.doesNotMatch(JSON.stringify(list()),/secret|checkpoint|media\.example/);
  assert.equal(schedule().length,42);
});

test('separa contas, bloqueia versões vencidas e reverte toda a aprovação inválida',t=>{
  const {scheduler,schedule,list,submitted,env}=setup(t);
  const other=randomUUID();
  assert.throws(()=>scheduler.handle(other,'schedule',submitted),{status:404});
  assert.throws(()=>schedule({version:2}),{status:409});
  assert.throws(()=>schedule({start:'2030-02-30'}),{status:400});
  assert.throws(()=>schedule({start:'2029-12-31'}),{status:400});
  assert.throws(()=>schedule({channels:['facebook','instagram'],mediaUrls:submitted.mediaUrls.slice(1)}),{status:400});
  assert.deepEqual(list(),[]);
  delete env.ORBITA_IG_TOKEN;
  assert.throws(()=>schedule(),{status:409});
  const rows=schedule({channels:['facebook'],mediaUrls:[]});
  assert.equal(rows.length,21);
  assert.deepEqual(scheduler.handle(other,'planned').items,[]);
  assert.throws(()=>scheduler.handle(other,'unschedule',{id:rows[0].id}),{status:404});
  assert.throws(()=>schedule({channels:['facebook'],start:'2030-01-02'}),{status:409});
});

test('o Facebook não agenda um vídeo como foto nem converte mídia inválida em texto',t=>{
  const {schedule,list}=setup(t);
  for(const media of ['https://media.example.com/video.mp4?size=big',false,0]){
    assert.throws(()=>schedule({channels:['facebook'],mediaUrls:['',media]}),{status:400,message:/Pauta 2/});
    assert.deepEqual(list(),[]);
  }
});

test('uma pauta já publicada não é omitida em uma aprovação alterada',async t=>{
  const {schedule,list,owner,submitted,clock,scheduler,record,sync}=setup(t);
  schedule({channels:['instagram']});
  clock.at=first;
  await scheduler.tick();
  scheduler.invalidate(owner,submitted.id,true);
  record.tasks[0].calendar.version++;
  record.tasks[0].calendar.posts[1].channels.instagram='Novo texto';
  sync();
  assert.throws(()=>schedule({version:2,start:'2030-01-02'}),{status:409,message:/Pauta 1|pauta 1/});
  assert.equal(list().filter(x=>x.state==='published').length,1);
  assert.equal(list().filter(x=>x.state==='scheduled').length,0);
  schedule({version:2,channels:['instagram']});
  assert.equal(list().filter(x=>x.state==='scheduled').length,20);
});

test('cancelar e revisar a agenda impedem o envio da versão anterior',async t=>{
  const {owner,scheduler,clock,schedule,list,calls,submitted}=setup(t);
  const rows=schedule();
  const cancel=()=>scheduler.handle(owner,'unschedule',{id:rows[0].id});
  assert.equal(cancel().items[0].state,'cancelled');
  assert.equal(cancel().items[0].state,'cancelled');
  clock.at=first;
  await scheduler.tick();
  assert.equal(calls.length,1);
  assert.equal(calls[0].channel,rows[1].channel);
  assert.throws(()=>scheduler.handle(owner,'unschedule',{id:rows[1].id}),{status:409});
  assert.throws(()=>scheduler.invalidate(owner,submitted.id),{status:409});
  assert.equal(list().filter(x=>x.state==='scheduled').length,40);
  scheduler.invalidate(owner,submitted.id,true);
  assert.equal(list().filter(x=>x.state==='cancelled').length,41);
});

test('retomar servidor evita publicar atrasados e impede troca de destino',async t=>{
  const {db,options,scheduler,clock,schedule,calls,owner,env}=setup(t);
  schedule();await scheduler.close();
  const next=createScheduler(db,options);
  clock.at=first+91000;
  await next.tick();
  assert.equal(calls.length,0);
  env.ORBITA_FB_PAGE_ID='789';clock.at=first+5*3600000;
  await next.tick();
  assert.equal(calls.length,1);
  const rows=next.handle(owner,'planned').items;
  assert.deepEqual(rows.slice(0,4).map(x=>x.state),['missed','missed','failed','published']);
  await next.close();
});

test('tarefa incerta fica em revisão, inclusive após falha do processo',async t=>{
  const {db,scheduler,clock,schedule,list,meta}=setup(t);
  const rows=schedule();
  db.prepare("UPDATE planned_posts SET state='sending',lease=? WHERE id=?").run(first-1,rows[0].id);
  let posts=0;
  meta.publish=async({onCheckpoint})=>{
    posts++;
    await onCheckpoint({stage:'sending'});
    throw Error('internal');
  };
  clock.at=first;
  await scheduler.tick();await scheduler.tick();
  assert.equal(posts,1);
  assert.deepEqual(list().slice(0,2).map(x=>x.state),['review','review']);
  assert.doesNotMatch(JSON.stringify(list()),/internal/);
  assert.equal(schedule().length,42);
});

test('processar imagem em uma rede não atrasa a outra, encerrar interrompe o trabalho',async t=>{
  const {record,sync,scheduler,clock,schedule,list,meta,owner,submitted}=setup(t);
  record.tasks[0].calendar.posts[1].time='09:01';sync();
  schedule();
  const send=meta.publish;
  meta.publish=async job=>{
    if(job.text!=='IG 0')return send(job);
    return new Promise((_,reject)=>job.signal.addEventListener('abort',()=>reject(Error('interrompida')),{once:true}));
  };
  clock.at=first;
  const original=scheduler.tick();
  assert.throws(()=>scheduler.invalidate(owner,submitted.id),{status:409});
  clock.at+=60000;
  await scheduler.tick();
  assert.deepEqual(list().slice(2,4).map(x=>x.state),['published','published']);
  await scheduler.close();
  await original;
  assert.throws(()=>list(),{status:503});
});

const day=86400000,week=7*day;
const repeat={repeat:'weekly'};
const fresh={...repeat,fresh:true};
function rewrite({cycle,previousPosts}){
  return previousPosts.map((post,i)=>({...post,title:'Semana '+(cycle+1)+' · '+i,
    channels:{facebook:'Texto da Página '+cycle+' / '+i,instagram:'Foto da semana '+cycle+' / '+i}}));
}
function startRoutine(set,opts=repeat){
  const {scheduler,owner,submitted}=set;
  return scheduler.handle(owner,'schedule',{...submitted,...opts}).routines[0];
}

test('rotina semanal publica três pautas em cada rede, todos os dias, inclusive após reinício, sem duplicação',async t=>{
  const set=setup(t),{db,owner,scheduler,submitted,options,calls,clock}=set;
  const r=startRoutine(set);
  assert.deepEqual(r,{id:r.id,run:submitted.id,version:1,start:submitted.start,title:'Pauta 0',channels:['facebook','instagram'],perWeek:21,
    state:'active',fresh:false,renewing:false,nextAt:first,error:null});
  assert.equal(startRoutine(set,{...repeat,channels:['facebook','instagram']}).id,r.id);
  assert.equal(set.list().length,42);
  let service=scheduler;
  t.after(()=>service.close());
  for(let d=0;d<14;d++){
    if(d===4||d===7){await service.close();service=createScheduler(db,options);}
    for(const offset of [0,5,10]){
      clock.at=first+d*day+offset*3600000;
      await Promise.all([service.tick(),service.tick()]);
    }
    assert.equal(calls.length,(d+1)*6);
    for(const channel of submitted.channels)assert.equal(calls.filter(x=>x.channel===channel).length,(d+1)*3);
  }
  const {items,routines}=service.handle(owner,'planned');
  assert.equal(items.filter(x=>x.state==='published').length,84);
  assert.equal(items.filter(x=>x.cycle===2).length,42);
  assert.equal(routines[0].nextAt,first+week*2);
  assert.ok(items.every(x=>x.routine===r.id));
  assert.equal(calls[43].text,calls[1].text);
  assert.doesNotMatch(JSON.stringify({items,routines}),/secret|checkpoint|media\.example/);
});

test('a aprovação se limita à semana escolhida, canais válidos, horários sem conflito e usuário atual',async t=>{
  const set=setup(t),{db,schedule,submitted,scheduler,owner,sync,record}=set;
  assert.throws(()=>schedule({repeat:'daily'}),{status:400});
  assert.throws(()=>schedule({fresh:true}),{status:400});
  assert.throws(()=>schedule(fresh),{status:409});
  record.tasks[0].calendar.days=5;sync();
  assert.throws(()=>schedule(repeat),{status:400});
  record.tasks[0].calendar.days=7;sync();
  const {id}=startRoutine(set);
  const other=randomUUID();
  assert.deepEqual(scheduler.handle(other,'planned'),{items:[],routines:[]});
  for(const op of ['pauseRoutine','resumeRoutine','cancelRoutine'])
    assert.throws(()=>scheduler.handle(other,op,{id}),{status:404});
  assert.throws(()=>schedule(),{status:409});
  assert.throws(()=>schedule({...repeat,channels:['facebook']}),{status:409});
  const another=randomUUID();
  db.prepare('INSERT INTO runs SELECT ?,chat,record FROM runs WHERE id=?').run(another,submitted.id);
  for(const args of [{},{...repeat},{...repeat,start:'2030-02-01'},{start:'2030-02-01'}]){
    assert.throws(()=>schedule({...args,id:another}),{status:409});
  }
  scheduler.handle(owner,'cancelRoutine',{id});
  assert.throws(()=>schedule(repeat),{status:409});
  schedule({id:another,start:'2030-03-01'});
  assert.throws(()=>schedule({...repeat,start:'2030-01-08'}),{status:409});
  assert.equal(scheduler.handle(owner,'planned').routines.length,1);
});

test('pausar, retomar na conta aprovada, cancelar uma única ocorrência e encerrar de vez',async t=>{
  const set=setup(t),{scheduler,owner,clock,env,submitted,calls,list}=set;
  const {id}=startRoutine(set);
  const control=op=>scheduler.handle(owner,op,{id});
  assert.ok(control('pauseRoutine').items.every(x=>x.state==='paused'));
  assert.throws(()=>scheduler.invalidate(owner,submitted.id),{status:409});
  clock.at=first;
  await scheduler.tick();
  assert.equal(calls.length,0);
  env.ORBITA_IG_USER_ID='777';
  assert.throws(()=>control('resumeRoutine'),{status:409});
  env.ORBITA_IG_USER_ID='456';
  const resumed=control('resumeRoutine');
  assert.equal(resumed.items.filter(x=>x.state==='missed').length,2);
  const target=resumed.items.filter(x=>x.channel==='facebook')[1];
  scheduler.handle(owner,'unschedule',{id:target.id});
  clock.at+=5*3600000;
  await scheduler.tick();
  assert.deepEqual(calls.map(x=>x.channel),['instagram']);
  clock.at=first+week+5*3600000;
  await scheduler.tick();
  assert.equal(calls.length,3);
  assert.equal(list().filter(x=>x.state==='published').length,3);
  assert.equal(control('cancelRoutine').routines[0].state,'cancelled');
  assert.throws(()=>control('resumeRoutine'),{status:409});
  assert.equal(control('cancelRoutine').items.filter(x=>x.state==='scheduled').length,0);
  clock.at+=week;
  await scheduler.tick();
  assert.equal(calls.length,3);
});

test('rotina não recupera atrasados em lote ao acordar após várias semanas',async t=>{
  const set=setup(t),{clock,scheduler,list,calls}=set;
  startRoutine(set);
  clock.at=first+50*week+5*3600000;
  await scheduler.tick();
  assert.deepEqual(calls.map(x=>x.text).sort(),['FB 1','IG 1']);
  assert.equal(list().length,84);
  assert.equal(list().filter(x=>x.state==='missed').length,44);
  assert.ok(list().filter(x=>x.state==='scheduled').every(x=>x.cycle===50&&x.at>clock.at));
});

test('legendas renovadas com antecedência, grade e mídias preservadas, sem bloqueio dos envios ou duplicação',async t=>{
  const requests=[];
  let done;
  const set=setup(t,async job=>{
    requests.push(job);
    if(job.cycle===1)await new Promise(resolve=>{done=resolve});
    return rewrite(job);
  });
  const {submitted,owner,clock,db,scheduler,options,list,calls}=set;
  const r=startRoutine(set,fresh);
  assert.equal(r.fresh,true);
  const second=createScheduler(db,options);
  t.after(()=>second.close());
  clock.at=first+6*day-9*3600000-1;
  await scheduler.tick();
  assert.equal(requests.length,0);
  clock.at=first+6*day-60000;
  const generating=scheduler.tick();
  await second.tick();
  assert.equal(requests.length,1);
  assert.equal(requests[0].cycle,1);
  assert.equal(requests[0].run,submitted.id);
  assert.ok(!JSON.stringify(requests[0]).includes('media.example'));
  assert.equal(second.handle(owner,'planned').routines[0].renewing,true);
  clock.at=first+6*day;
  await second.tick();
  assert.equal(calls.length,2);
  done();await generating;
  assert.equal(list().filter(x=>x.cycle===1).length,42);
  clock.at+=day;
  await scheduler.tick();
  assert.deepEqual(calls.slice(-2).map(x=>x.text).sort(),['Foto da semana 1 / 0','Texto da Página 1 / 0']);
  assert.ok(calls.slice(-2).every(x=>x.mediaUrl===submitted.mediaUrls[0]));
  clock.at+=6*day;
  await scheduler.tick();
  assert.equal(requests.length,2);
  assert.equal(requests[1].previousPosts[0].channels.instagram,'Foto da semana 1 / 0');
  assert.equal(list().filter(x=>x.cycle===2).length,42);
});

test('falhas e respostas inválidas não repetem os textos antigos, têm limite e se recuperam no ciclo seguinte',async t=>{
  let count=0;
  const set=setup(t,async job=>{
    count++;
    if(count===1)throw Error('não deve aparecer: secret');
    if(count===2)return job.previousPosts;
    const posts=rewrite(job);
    if(count===3)posts[0].time='23:00';
    return posts;
  });
  const {scheduler,owner,clock,list,calls}=set;
  startRoutine(set,fresh);
  clock.at=first+6*day-9*3600000;
  for(let i=0;i<5;i++){
    await scheduler.tick();
    await scheduler.tick();
    clock.at+=1800000;
  }
  assert.equal(count,3);
  clock.at=first+week;
  await scheduler.tick();
  assert.equal(calls.length,0);
  assert.equal(list().length,42);
  const r=scheduler.handle(owner,'planned').routines[0];
  assert.match(r.error,/nova semana/);
  assert.doesNotMatch(r.error,/secret/);
  clock.at+=6*day;
  await scheduler.tick();
  assert.equal(count,4);
  assert.equal(scheduler.handle(owner,'planned').routines[0].error,null);
  assert.equal(list().filter(x=>x.cycle===2).length,42);
  assert.equal(list().filter(x=>x.cycle===1).length,0);
});

test('pausar, cancelar ou revisar ignora nova legenda que chegue tarde',async t=>{
  const signals=[];
  const set=setup(t,({signal})=>{signals.push(signal);return new Promise(()=>{})});
  const {scheduler,owner,submitted,list,clock}=set;
  const {id}=startRoutine(set,fresh);
  clock.at=first+6*day-9*3600000;
  const running=scheduler.tick();
  scheduler.handle(owner,'pauseRoutine',{id});
  await running;
  assert.equal(signals[0].aborted,true);
  assert.equal(list().length,42);
  scheduler.handle(owner,'resumeRoutine',{id});
  const running2=scheduler.tick();
  scheduler.invalidate(owner,submitted.id,true);
  await running2;
  assert.equal(signals[1].aborted,true);
  assert.equal(list().length,42);
  assert.equal(scheduler.handle(owner,'planned').routines[0].state,'cancelled');
});

test('renovação em andamento sobrevive à reinicialização sem perder o prazo',async t=>{
  const set=setup(t,()=>new Promise(()=>{}));
  const {scheduler,clock,db,options,owner}=set;
  startRoutine(set,fresh);
  clock.at=first+6*day-9*3600000;
  const work=scheduler.tick();
  await scheduler.close();await work;
  const next=createScheduler(db,{...options,renew:rewrite});
  t.after(()=>next.close());
  await next.tick();
  assert.equal(next.handle(owner,'planned').items.filter(x=>x.cycle===1).length,42);
});

test('falha em uma rede fica isolada, confirmação persistida antes de reinício é recuperada',async t=>{
  const set=setup(t),{meta,scheduler,clock,list,calls,db}=set;
  startRoutine(set);
  const original=meta.publish;
  meta.publish=job=>job.channel==='instagram'?Promise.reject(Error('secret')):original(job);
  clock.at=first;
  await scheduler.tick();
  assert.deepEqual(list().slice(0,2).map(x=>x.state),['published','failed']);
  const lost=list()[2];
  db.prepare("UPDATE planned_posts SET state='sending',checkpoint=?,lease=? WHERE id=?")
    .run(JSON.stringify({stage:'confirmed',id:'123_4'}),clock.at-1,lost.id);
  await scheduler.tick();
  assert.equal(list()[2].state,'published');
  assert.equal(calls.length,1);
});

test('duas semanas com o adaptador Meta completo, Graph simulado, fotos originais, legendas novas e 84 confirmações',async t=>{
  const set=setup(t,rewrite);
  const {scheduler,clock,meta,env,list}=set;
  const writes=[],containers=new Map();
  const response=data=>({ok:true,status:200,json:async()=>data});
  Object.assign(meta,createMeta({env,wait:async()=>{},fetchImpl:async(url,params)=>{
    const u=new URL(url);
    assert.equal(u.origin,'https://graph.facebook.com');
    const path=u.pathname.slice('/v27.0/'.length);
    if(params.method==='GET'){
      if(u.searchParams.get('fields')==='status_code'){
        assert.ok(containers.has(path));
        return response({status_code:'FINISHED'});
      }
      if(path.startsWith('123_'))return response({id:path,permalink_url:'https://www.facebook.com/'+path});
      return response({id:path,permalink:'https://www.instagram.com/p/'+path});
    }
    const data=Object.fromEntries(params.body);
    if(path==='456/media'){
      const id=String(containers.size+100);
      containers.set(id,data);
      return response({id});
    }
    if(path==='456/media_publish'){
      const dataIG=containers.get(data.creation_id);
      writes.push({channel:'instagram',text:dataIG.caption,image:dataIG.image_url});
      return response({id:String(writes.length)});
    }
    assert.equal(path,'123/photos');
    writes.push({channel:'facebook',text:data.caption,image:data.url});
    return response({id:'1',post_id:'123_'+writes.length});
  }}));
  startRoutine(set,fresh);
  for(let d=0;d<14;d++){
    for(const hour of [0,5,10]){
      clock.at=first+d*day+hour*3600000;
      await Promise.all([scheduler.tick(),scheduler.tick()]);
    }
  }
  assert.equal(writes.length,84);
  const published=list().filter(x=>x.state==='published');
  assert.equal(published.length,84);
  assert.equal(new Set(published.map(x=>x.url)).size,84);
  for(const channel of ['facebook','instagram']){
    const sent=writes.filter(x=>x.channel===channel);
    assert.equal(sent.length,42);
    assert.equal(new Set(sent.map(x=>x.text)).size,42);
    assert.deepEqual(sent.slice(0,21).map(x=>x.image),sent.slice(21).map(x=>x.image));
    assert.deepEqual(published.filter(x=>x.channel===channel).map(x=>x.body),sent.map(x=>x.text));
  }
});

test('pausar durante o processamento da foto impede envio tardio mesmo se retomar logo em seguida',async t=>{
  const set=setup(t),{meta,scheduler,clock,owner,list}=set;
  const ready=Promise.withResolvers();
  meta.publish=async job=>{
    await job.onCheckpoint({stage:'pending',containerId:'101'});
    ready.resolve();
    await new Promise((_,reject)=>job.signal.addEventListener('abort',()=>reject(Error('abort')),{once:true}));
    assert.fail('Não se deve publicar a foto.');
  };
  const {id}=startRoutine(set,{...repeat,channels:['instagram']});
  clock.at=first;
  const sending=scheduler.tick();
  await ready.promise;
  scheduler.handle(owner,'pauseRoutine',{id});
  scheduler.handle(owner,'resumeRoutine',{id});
  await sending;
  assert.equal(list()[0].state,'cancelled');
  assert.equal(list().filter(x=>x.state==='scheduled').length,20);
});

test('mostra até 300 envios passados e todos os próximos, sem apagar publicações antigas',async t=>{
  const set=setup(t),{scheduler,clock,list,db}=set;
  startRoutine(set);
  for(let i=1;i<=9;i++){
    clock.at=first+week*i;
    await scheduler.tick();
  }
  assert.equal(list().filter(x=>x.state!=='scheduled').length,300);
  assert.equal(list().filter(x=>x.state==='scheduled').length,40);
  assert.equal(db.prepare('SELECT count(*) AS n FROM planned_posts').get().n,420);
});

test('migra o índice antigo sem perder agendamentos avulsos ou confirmações',async t=>{
  const set=setup(t),{scheduler,db,options,schedule,clock,owner,list}=set;
  schedule();
  clock.at=first;
  await scheduler.tick();
  const previous=list();
  await scheduler.close();
  db.exec(`DROP INDEX weekly_delivery; DROP INDEX unique_delivery;
    ALTER TABLE planned_posts DROP COLUMN routine;
    ALTER TABLE planned_posts DROP COLUMN cycle;
    DROP TABLE weekly_routines;
    CREATE UNIQUE INDEX unique_delivery ON planned_posts(run,entry,channel)
      WHERE state IN ('scheduled','sending','published','review')`);
  const next=createScheduler(db,options);
  t.after(()=>next.close());
  assert.deepEqual(next.handle(owner,'planned').items,previous);
  assert.equal(db.prepare("SELECT count(*) AS n FROM planned_posts WHERE confirmed IS NOT NULL").get().n,2);
});

test('Meta · recupera as duas redes só por GET após queda e reinício sem duplicar a publicação',async t=>{
  const {db,scheduler,clock,schedule,options,meta,env,owner}=setup(t);
  const writes=[],reads=[];
  let visible=false;
  Object.assign(meta,createMeta({env,wait:async()=>{},fetchImpl:async(url,params)=>{
    const id=new URL(url).pathname.split('/').pop();
    if(params.method==='POST'){
      writes.push(id);
      if(id==='photos')return Response.json({post_id:'123_15'});
      if(id==='media')return Response.json({id:'7'});
      if(id==='media_publish')return Response.json({id:'14'});
    }
    if(id==='7')return Response.json({status_code:'FINISHED'});
    reads.push(id);
    if(!visible)throw Error('network');
    return Response.json({id,permalink_url:'https://www.facebook.com/123/posts/15',permalink:'https://www.instagram.com/p/a'});
  }}));
  schedule();
  clock.at=first;
  await scheduler.tick();
  assert.deepEqual(writes.sort(),['media','media_publish','photos']);
  assert.equal(reads.length,4);
  assert.equal(scheduler.handle(owner,'planned').items.filter(x=>x.state==='review').length,2);
  await scheduler.close();
  const one=createScheduler(db,options),two=createScheduler(db,options);
  t.after(async()=>{await one.close();await two.close()});
  visible=true;
  clock.at+=59999;
  await one.tick();assert.equal(reads.length,4);
  clock.at++;
  await Promise.all([one.tick(),two.tick(),one.tick()]);
  const done=one.handle(owner,'planned').items.filter(x=>x.state==='published');
  assert.equal(done.length,2);
  assert.ok(done.every(item=>item.url&&!item.error));
  assert.equal(writes.length,3);assert.equal(reads.length,6);
  for(const row of db.prepare("SELECT * FROM planned_posts WHERE state='published'").all()){
    assert.equal(JSON.parse(row.checkpoint).stage,'confirmed');
    assert.equal(row.verifications,1);assert.equal(row.verify_at,null);
  }
});

test('Meta · nunca repete POST em revisão, respeita a troca de conta e limita novas conferências',async t=>{
  const {db,clock,schedule,scheduler,meta,env,list}=setup(t);
  const writes=[],reads=[];
  Object.assign(meta,createMeta({env,wait:async()=>{},fetchImpl:async(url,params)=>{
    if(params.method==='POST'){writes.push(url);return Response.json({post_id:'123_15'})}
    reads.push(url);return Response.json({error:{code:190}},{status:400});
  }}));
  schedule({channels:['facebook']});
  clock.at=first;await scheduler.tick();
  const item=list()[0];
  assert.equal(item.state,'review');
  assert.equal(writes.length,1);assert.equal(reads.length,1);
  // Simulate a process exiting after the publishing ID had been durably stored.
  db.prepare("UPDATE planned_posts SET state='sending',lease=?,verify_at=NULL WHERE id=?").run(clock.at-1,item.id);
  env.ORBITA_FB_PAGE_ID='999';
  await scheduler.tick();
  assert.equal(reads.length,1);
  env.ORBITA_FB_PAGE_ID='123';
  for(const minutes of [5,30,40,40]){clock.at+=minutes*60000;await scheduler.tick()}
  assert.equal(writes.length,1);assert.equal(reads.length,3);
  assert.equal(list()[0].state,'review');assert.match(list()[0].error,/Confira o perfil/);
  const row=db.prepare("SELECT * FROM planned_posts WHERE id=?").get(item.id);
  assert.equal(row.verifications,3);assert.equal(row.verify_at,null);
});

test('Instagram · conta por janela móvel de 24 h, incluindo a virada da rotina semanal e o limite exato',t=>{
  const {record,sync,schedule,list}=setup(t);
  const calendar=record.tasks[0].calendar;
  const time=minutes=>String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
  const post=(day,minute)=>({title:'Pauta '+day+' / '+minute,time:time(minute),day,channels:{instagram:'Pauta '+minute}});
  calendar.perDay=51;
  calendar.posts=Array.from({length:7*51},(_,i)=>post(1+Math.floor(i/51),i%51+(i>=6*51?1320:600)));
  sync();
  const data={channels:['instagram'],mediaUrls:calendar.posts.map(()=> 'https://media.example.com/foto.jpeg')};
  assert.throws(()=>schedule({...repeat,...data}),/100 publicações em 24 horas/);
  assert.equal(list().length,0);
  // A single week does not overflow. Here only the next week's Monday would.
  assert.equal(schedule(data).length,357);
});

test('Instagram · recusa a 101ª pauta da mesma conta sem cancelar as 100 anteriores',t=>{
  const {record,sync,db,schedule,list,submitted}=setup(t);
  const calendar=record.tasks[0].calendar;
  const post=i=>({time:(9+Math.floor(i/60)).toString().padStart(2,'0')+':'+String(i%60).padStart(2,'0'),
    day:1,title:'Foto '+i,channels:{instagram:'Legenda '+i}});
  calendar.days=1;calendar.perDay=100;
  calendar.posts=Array.from({length:100},(_,i)=>post(i));sync();
  const data={channels:['instagram'],mediaUrls:calendar.posts.map(()=> 'https://media.example.com/foto.jpeg')};
  assert.equal(schedule(data).length,100);
  const another=randomUUID();
  calendar.perDay=1;calendar.posts=[post(100)];
  db.prepare('INSERT INTO runs SELECT ?,chat,? FROM runs WHERE id=?').run(another,JSON.stringify(record),submitted.id);
  const request={...data,id:another,mediaUrls:data.mediaUrls.slice(0,1)};
  assert.throws(()=>schedule(request),/100 publicações em 24 horas/);
  assert.equal(list().length,100);
  assert.equal(schedule({...request,start:'2030-01-02'}).length,101);
});

test('Renovação · impede repetição de uma semana antiga mesmo com emojis e pontuação diferentes',async t=>{
  const set=setup(t,job=>{
    const posts=rewrite(job);
    if(job.cycle===3)posts[0].channels.instagram='Fóto da SEMANA 1  —  0! 🌴';
    return posts;
  });
  const {clock,list,scheduler}=set;
  startRoutine(set,fresh);
  for(let cycle=1;cycle<=3;cycle++){
    clock.at=first+cycle*week-day;
    await scheduler.tick();
  }
  assert.equal(list().filter(row=>row.cycle===2).length,42);
  assert.equal(list().filter(row=>row.cycle===3).length,0);
});
