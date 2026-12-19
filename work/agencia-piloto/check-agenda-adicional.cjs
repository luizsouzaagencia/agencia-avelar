'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {randomUUID}=require('node:crypto');
const {createScheduler}=require('./agenda.cjs');

const first=Date.parse('2030-01-01T09:00:00-03:00'),day=86400000,week=7*day;
function setup(t,renew){
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE chats(id TEXT PRIMARY KEY,owner TEXT);CREATE TABLE runs(id TEXT PRIMARY KEY,chat TEXT,record TEXT)');
  const owner=randomUUID(),chat=randomUUID();
  db.prepare('INSERT INTO chats VALUES(?,?)').run(chat,owner);
  const clock={at:first-3600000},calls=[];
  const options={intervalMs:0,now:()=>clock.at,renew,meta:{
    status:()=>({instagram:true,facebook:true}),
    targetKey:channel=>channel+'-fixture',validateMedia:(channel,url)=>url,
    async publish(job){
      await job.onCheckpoint({stage:'sending'});
      calls.push(job.channel);
      const id=String(calls.length);
      await job.onCheckpoint({stage:'confirmed',id});
      return {id};
    }
  }};
  const schedulers=[createScheduler(db,options)];
  const service=()=>schedulers.at(-1);
  const restart=async()=>{await service().close();schedulers.push(createScheduler(db,options))};
  t.after(async()=>{await service().close();db.close()});
  function calendar({days=7,perDay=1,minute=0}={}){
    const channels=['instagram','facebook'],id=randomUUID();
    const posts=Array.from({length:days*perDay},(_,i)=>{
      const offset=minute+i%perDay;
      const time=String(9+Math.floor(offset/60)).padStart(2,'0')+':'+String(offset%60).padStart(2,'0');
      return {day:1+Math.floor(i/perDay),time,title:'Pauta '+i,channels:{instagram:'I '+i,facebook:'F '+i}};
    });
    const record={state:'done',tasks:[{calendar:{days,perDay,channels,version:1,posts}}]};
    db.prepare('INSERT INTO runs VALUES(?,?,?)').run(id,chat,JSON.stringify(record));
    return {id,start:'2030-01-01',channels,version:1,repeat:days===7?'weekly':'once',mediaUrls:posts.map(()=>'https://media.example.com/file.jpg')};
  }
  const handle=(op,data)=>service().handle(owner,op,data);
  return {db,clock,calls,calendar,handle,restart,tick:()=>service().tick()};
}

test('Agenda · retomar após semanas de pausa não libera o horário perdido, nem após reinício',async t=>{
  const {clock,calls,calendar,handle,restart,tick}=setup(t);
  const {id}=handle('schedule',calendar()).routines[0];
  handle('pauseRoutine',{id});
  clock.at=first+2*week+15000;
  handle('resumeRoutine',{id});
  await restart();
  await tick();
  assert.deepEqual(calls,[]);
  const rows=handle('planned').items.filter(p=>p.at===first+2*week);
  assert.deepEqual(rows.map(p=>p.state),['missed','missed']);
  clock.at=first+2*week+day;
  await Promise.all([tick(),tick()]);
  assert.deepEqual(calls.sort(),['facebook','instagram']);
});

test('Agenda · pausar uma renovação em curso não consome as tentativas por falha',async t=>{
  let count=0;
  const {clock,calendar,handle,tick}=setup(t,({previousPosts})=>{
    if(++count<=3)return new Promise(()=>{});
    return previousPosts.map((p,i)=>({...p,channels:{instagram:'Novo I '+i,facebook:'Novo F '+i}}));
  });
  const {id}=handle('schedule',{...calendar(),fresh:true}).routines[0];
  clock.at=first+6*day-3600000;
  for(let i=0;i<3;i++){
    const busy=tick();
    assert.ok(handle('planned').routines[0].renewing);
    handle('pauseRoutine',{id});
    await busy;
    handle('resumeRoutine',{id});
  }
  await tick();
  assert.equal(handle('planned').items.filter(p=>p.cycle===1).length,14);
});

test('Agenda · reserva a cota das próximas semanas na aprovação de uma pauta avulsa no Instagram',t=>{
  const {calendar,handle}=setup(t);
  const channels=['instagram'];
  handle('schedule',{...calendar(),channels});
  const oneDay={...calendar({days:1,perDay:100,minute:1}),start:'2030-01-22',channels};
  assert.throws(()=>handle('schedule',oneDay),/100 publicações em 24 horas/);
  assert.equal(handle('planned').items.length,7);
});

test('Agenda · verifica semanas futuras com avulsos aprovados antes da rotina',t=>{
  const {calendar,handle}=setup(t);
  const channels=['instagram'];
  const oneDay={...calendar({days:1,perDay:100,minute:1}),start:'2030-01-22',channels};
  handle('schedule',oneDay);
  assert.throws(()=>handle('schedule',{...calendar(),channels}),/100 publicações em 24 horas/);
  assert.equal(handle('planned').items.length,100);
});

test('Agenda · 99 avulsos e uma rotina cabem na mesma janela, mas não um segundo ciclo diário',t=>{
  const {calendar,handle}=setup(t);
  const channels=['instagram'];
  const {id}=handle('schedule',{...calendar(),channels}).routines[0];
  handle('pauseRoutine',{id});
  const start='2030-01-22';
  handle('schedule',{...calendar({days:1,perDay:99,minute:1}),channels,start});
  assert.throws(()=>handle('schedule',{...calendar({minute:100}),channels,start}),/100 publicações/);
  handle('cancelRoutine',{id});
  const approved=handle('schedule',{...calendar({minute:100}),channels,start});
  assert.equal(approved.items.filter(row=>row.state==='scheduled').length,106);
});

test('Agenda · migra uma rotina antiga e preserva a retomada feita antes do horário aprovado',async t=>{
  const {db,calendar,handle,clock,tick,calls,restart}=setup(t);
  const {id}=handle('schedule',calendar()).routines[0];
  handle('pauseRoutine',{id});
  db.exec('ALTER TABLE weekly_routines DROP COLUMN resumed_at');
  await restart();
  clock.at=first+3*week-1000;
  handle('resumeRoutine',{id});
  clock.at+=15000;
  await tick();
  await restart();
  await tick();
  assert.deepEqual(calls.sort(),['facebook','instagram']);
});
