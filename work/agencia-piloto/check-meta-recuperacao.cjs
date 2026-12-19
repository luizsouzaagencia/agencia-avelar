'use strict';
// Exercise the real publication adapter with only synthetic accounts and local fixtures.
const test=require('node:test');
const assert=require('node:assert/strict');
const {createMeta}=require('./meta.cjs');
const {createScheduler}=require('./agenda.cjs');
const {DatabaseSync}=require('node:sqlite');
const {randomUUID}=require('node:crypto');
const accounts=()=>({ORBITA_IG_USER_ID:'22',ORBITA_IG_TOKEN:'mock-before',ORBITA_FB_PAGE_ID:'11',ORBITA_FB_PAGE_TOKEN:'mock-fb'});
const photo='https://cdn.example.com/linho.jpg';
const rejection=(code)=>Response.json({error:{code,message:'internal mock-before'}},{status:400});
const ig={channel:'instagram',text:'Linho',mediaUrl:photo,onCheckpoint:async()=>{}};

test('Meta · renovação da mesma conta durante o processamento do JPEG vale no próximo acesso',async()=>{
  const env=accounts(),auth=[];
  let reads=0,writes=0;
  const api=createMeta({env,wait:async()=>{env.ORBITA_IG_TOKEN='mock-after'},fetchImpl:async(url,options)=>{
    auth.push(options.headers.Authorization);
    if(options.headers.Authorization!=='Bearer '+env.ORBITA_IG_TOKEN)return rejection(190);
    if(url.endsWith('/22/media'))return Response.json({id:'55'});
    if(url.endsWith('/55?fields=status_code'))return Response.json({status_code:reads++?'FINISHED':'IN_PROGRESS'});
    if(url.endsWith('/22/media_publish')){writes++;return Response.json({id:'66'});}
    return Response.json({id:'66',permalink:'https://instagram.com/p/a/'});
  }});
  assert.equal((await api.publish(ig)).id,'66');
  assert.deepEqual(auth,['Bearer mock-before','Bearer mock-before',...Array(3).fill('Bearer mock-after')]);
  assert.equal(writes,1);
});

test('Meta · se trocar o perfil durante a espera, nenhuma requisição usa o token do outro perfil',async()=>{
  const env=accounts(),paths=[];
  const api=createMeta({env,wait:async()=>{env.ORBITA_IG_USER_ID='23';env.ORBITA_IG_TOKEN='mock-after'},
    fetchImpl:async url=>{
      paths.push(new URL(url).pathname);
      return Response.json(paths.length===1?{id:'55'}:{status_code:'IN_PROGRESS'});
    }});
  await assert.rejects(api.publish(ig),{code:'META_ACCOUNT'});
  assert.equal(paths.length,2);
});

test('Meta · troca de Página durante a gravação da intenção impede POST antes de enviá-lo',async()=>{
  const env=accounts(),steps=[];
  let calls=0;
  const api=createMeta({env,fetchImpl:async()=>{calls++;return Response.json({})}});
  await assert.rejects(api.publish({channel:'facebook',text:'Coleção',onCheckpoint:async step=>{
    steps.push(step.stage);env.ORBITA_FB_PAGE_ID='99';
  }}),{code:'META_ACCOUNT'});
  assert.equal(calls,0);
  assert.deepEqual(steps,['sending','ready']);
});

test('Meta · token vencido, permissão negada, queda após POST e reinício não duplicam nem bloqueiam os próximos horários',async t=>{
  const env=accounts(),db=new DatabaseSync(':memory:');
  const owner=randomUUID(),chat=randomUUID(),id=randomUUID(),channels=['facebook','instagram'];
  const posts=['09:00','14:00','19:00'].map((time,i)=>({time,day:1,title:'Coleção '+i,channels:{instagram:'Foto '+i,facebook:'Linho '+i}}));
  db.exec('CREATE TABLE chats(id TEXT PRIMARY KEY,owner TEXT); CREATE TABLE runs(id TEXT PRIMARY KEY,chat TEXT,record TEXT);');
  db.prepare('INSERT INTO chats VALUES(?,?)').run(chat,owner);
  db.prepare('INSERT INTO runs VALUES(?,?,?)').run(id,chat,JSON.stringify({state:'done',tasks:[{calendar:{days:1,perDay:3,channels,posts,version:1}}]}));
  const first=Date.parse('2030-01-01T09:00:00-03:00');
  let at=first-60000,fb=0,igWrites=0;
  const meta=createMeta({env,wait:async()=>{},fetchImpl:async(url,options)=>{
    if(url.endsWith('/11/photos')){
      fb++;
      if(fb===1)return rejection(200);
      if(fb===2)throw Error('offline mock-fb');
      return Response.json({post_id:'11_67'});
    }
    if(url.endsWith('/22/media'))return options.headers.Authorization==='Bearer mock-before'?rejection(190):Response.json({id:'55'});
    if(url.endsWith('/55?fields=status_code'))return Response.json({status_code:'FINISHED'});
    if(url.endsWith('/22/media_publish'))return Response.json({id:String(++igWrites)});
    return Response.json({id:new URL(url).pathname.split('/').pop()});
  }});
  const open=()=>createScheduler(db,{now:()=>at,intervalMs:0,meta});
  let service=open();
  t.after(async()=>{await service.close();db.close()});
  const list=()=>service.handle(owner,'planned').items;
  service.handle(owner,'schedule',{id,version:1,start:'2030-01-01',mediaUrls:posts.map(()=>photo),channels});
  at=first;await service.tick();
  assert.match(list()[0].error,/permissão/);assert.match(list()[1].error,/Renove/);
  env.ORBITA_IG_TOKEN='mock-after';
  at+=5*3600000;await service.tick();
  await service.close();service=open();await service.tick();
  assert.equal(fb,2);assert.equal(igWrites,1);
  at+=5*3600000;await Promise.all([service.tick(),service.tick()]);
  assert.deepEqual(list().map(x=>x.state),['failed','failed','review','published','published','published']);
  assert.equal(fb,3);assert.equal(igWrites,2);
  assert.doesNotMatch(JSON.stringify(list()),/internal|mock-|offline/);
});
