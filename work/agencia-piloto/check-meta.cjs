'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createMeta}=require('./meta.cjs');
const settings={ORBITA_FB_PAGE_ID:'11',ORBITA_FB_PAGE_TOKEN:'fb-private',ORBITA_IG_USER_ID:'22',ORBITA_IG_TOKEN:'ig-private'};
const photo='https://images.example.com/linho.jpg';
const ig={channel:'instagram',mediaUrl:photo,text:'Coleção de linho.'};
const fb={channel:'facebook',text:'Veja a coleção na loja.'};

function mock(...steps) {
  let checkpoint;
  const log=[],sleeps=[],saves=[];
  const api=createMeta({env:{...settings},wait:async ms=>sleeps.push(ms),fetchImpl:async(url,params)=>{
    log.push({url,method:params.method,body:Object.fromEntries(params.body||[]),stage:checkpoint?.stage,auth:params.headers.Authorization});
    if(!steps.length)throw Error('Unexpected call');
    const response=steps.shift();
    if(response instanceof Error)throw response;
    return {ok:!response.error,status:response.error?400:200,json:async()=>response};
  }});
  const onCheckpoint=async state=>{checkpoint=state;saves.push(state);};
  return {log,saves,sleeps,api,send:request=>api.publish({checkpoint,onCheckpoint,...request})};
}
test('Meta · bloqueia mídias incompatíveis antes de qualquer envio e aceita fotos sem extensão',async()=>{
  const m=mock();
  for(const target of [fb,ig]){
    for(const mediaUrl of [false,0,photo+'.MoV',photo+'%2Emp4?quality=90',photo+'.WebM/',photo+'.mp3',photo+'.PDF']){
      await assert.rejects(m.send({...target,mediaUrl}),{code:'META_MEDIA'});
    }
    const dynamic='https://images.example.com/render?fmt=jpeg';
    assert.equal(m.api.validateMedia(target.channel,dynamic),dynamic);
  }
  assert.equal(m.api.validateMedia('facebook',photo+'.png'),photo+'.png');
  assert.equal(m.log.length,0);
});
test('Meta · configuração local sem expor dados das contas',()=>{
  assert.deepEqual(createMeta({env:{}}).status(),{instagram:false,facebook:false});
  assert.deepEqual(mock().api.status(),{instagram:true,facebook:true});
  assert.equal(createMeta({env:{...settings,ORBITA_META_VERSION:'../'}}).status().facebook,false);
});
test('Meta · página com texto, confirmação de ID, checkpoint antes do envio, sem duplicar',async()=>{
  const m=mock({id:'11_12'},{id:'11_12',permalink_url:'https://www.facebook.com/11/posts/12'});
  assert.deepEqual(await m.send(fb),{id:'11_12',url:'https://www.facebook.com/11/posts/12'});
  await m.send(fb);
  assert.equal(m.log.length,2);
  assert.equal(m.log[0].stage,'sending');
  assert.equal(m.log[0].auth,'Bearer fb-private');
  assert.equal(m.log[0].url,'https://graph.facebook.com/v27.0/11/feed');
  assert.deepEqual(m.log[0].body,{message:fb.text,published:'true'});
  assert.doesNotMatch(JSON.stringify(m.saves),/private/);
  await assert.rejects(m.send({...fb,text:'Alterado'}),{code:'META_MISMATCH'});
});
test('Meta · Facebook usa o ID de post, nunca o ID da foto',async()=>{
  const m=mock({id:'77',post_id:'11_77'},{id:'11_77',permalink_url:'https://facebook.com.example.org/falso'});
  assert.deepEqual(await m.send({...fb,mediaUrl:photo}),{id:'11_77'});
  assert.match(m.log[0].url,/\/11\/photos$/);
  assert.equal(m.log[0].body.url,photo);
  assert.equal(m.log[0].body.caption,fb.text);
});
test('Meta · Instagram espera o JPEG e confirma o link da publicação',async()=>{
  const m=mock({id:'33'},{status_code:'IN_PROGRESS'},{status_code:'FINISHED'},{id:'44'},{id:'44',permalink:'https://www.instagram.com/p/abc/'});
  assert.deepEqual(await m.send(ig),{id:'44',url:'https://www.instagram.com/p/abc/'});
  assert.deepEqual(m.log.map(x=>x.method),['POST','GET','GET','POST','GET']);
  assert.deepEqual(m.sleeps,[60000]);
  assert.equal(m.log[0].body.image_url,photo);
  assert.equal(m.log[3].body.creation_id,'33');
  assert.equal(m.log[3].stage,'sending');
  assert.ok(m.log.every(x=>x.url.startsWith('https://graph.facebook.com/')&&x.auth==='Bearer ig-private'));
});
test('Meta · resposta ambígua bloqueia envio duplicado, sem vazamento de erro',async()=>{
  const m=mock(Error('fb-private'));
  for(let i=0;i<2;i++) await assert.rejects(m.send(fb),e=>e.code==='META_UNCERTAIN'&&!e.message.includes('fb-private'));
  assert.equal(m.log.length,1);
  const igFail=mock({id:'1'},{status_code:'PUBLISHED'});
  await assert.rejects(igFail.send(ig),{code:'META_UNCERTAIN'});
  assert.equal(igFail.log.length,2);
});
test('Meta · retoma somente a conferência depois de um ID recebido',async()=>{
  const m=mock({id:'11_80'},{id:'11_81'},{id:'11_80'});
  await assert.rejects(m.send(fb),{code:'META_CONFIRM'});
  assert.equal((await m.send(fb)).id,'11_80');
  assert.deepEqual(m.log.map(x=>x.method),['POST','GET','GET']);
});
test('Meta · bloqueia entrada inválida e erro de persistência antes de publicar',async()=>{
  const m=mock();
  for(const mediaUrl of ['','http://example.com/p.jpg','https://example.com/p.png','https://localhost/p.jpeg','https://127.0.0.1/p.jpg']) {
    await assert.rejects(m.send({...ig,mediaUrl}),{code:'META_MEDIA'});
  }
  await assert.rejects(m.send({...fb,onCheckpoint:async()=>{throw Error('disk')}}),{code:'META_STORAGE'});
  assert.equal(m.log.length,0);
});
test('Meta · problemas de autorização são explicados sem devolver a credencial',async()=>{
  const m=mock({error:{code:190,message:'fb-private'}});
  await assert.rejects(m.send(fb),e=>e.code==='META_REJECTED'&&!e.message.includes('fb-private'));
  assert.equal(m.saves.at(-1).stage,'ready');
});

test('Meta · falha transitória na conferência faz somente outra leitura por ID',async()=>{
  const m=mock({id:'11_51'},Error('offline'),{id:'11_51',permalink_url:'https://www.facebook.com/11/posts/51'});
  assert.deepEqual(await m.send(fb),{id:'11_51',url:'https://www.facebook.com/11/posts/51'});
  assert.deepEqual(m.log.map(x=>x.method),['POST','GET','GET']);
  assert.equal(m.log[1].url,m.log[2].url);
  assert.deepEqual(m.sleeps,[1500]);
  const rejected=mock({id:'11_51'},{error:{code:190}});
  await assert.rejects(rejected.send(fb),{code:'META_CONFIRM'});
  assert.equal(rejected.log.length,2);
});
test('Meta · verifica o destino após processamento da foto e não envia se a sessão foi interrompida',async()=>{
  const env={...settings};
  const calls=[];
  const api=createMeta({env,fetchImpl:async(url)=>{
    calls.push(url);
    if(calls.length===2)env.ORBITA_IG_USER_ID='99';
    return {ok:true,status:200,json:async()=>calls.length===1?{id:'33'}:{status_code:'FINISHED'}};
  }});
  await assert.rejects(api.publish({...ig,onCheckpoint:async()=>{}}),{code:'META_ACCOUNT'});
  assert.equal(calls.length,2);
  const m=mock();
  await assert.rejects(m.send({...ig,signal:AbortSignal.abort()}),{code:'META_CANCELLED'});
  assert.equal(m.log.length,0);
  for(const mediaUrl of [photo+'.pdf',photo+'.JPS',photo+'.mpo',photo+'\nmais',photo+'a'.repeat(8300)])
    assert.throws(()=>api.validateMedia('instagram',mediaUrl),{code:'META_MEDIA'});
});

test('Meta · conferência exclusiva por ID recusa qualquer estado que possa disparar outra publicação',async()=>{
  const m=mock({id:'11_80'},{error:{code:190}},{id:'11_80'});
  await assert.rejects(m.send(fb),{code:'META_CONFIRM'});
  const checkpoint=m.saves.at(-1);
  for(const invalid of [null,{...checkpoint,stage:'ready'},{...checkpoint,stage:'sending'},{...checkpoint,id:'88_80'}]){
    await assert.rejects(m.api.confirm({...fb,checkpoint:invalid}),{code:'META_MISMATCH'});
  }
  await assert.rejects(m.api.confirm({...fb,checkpoint,text:'Outra'}),{code:'META_MISMATCH'});
  assert.equal(m.log.length,2);
  assert.deepEqual(await m.api.confirm({...fb,checkpoint}),{id:'11_80'});
  assert.deepEqual(m.log.map(x=>x.method),['POST','GET','GET']);
});

test('Meta · mantém os identificadores úteis dos links da Página e remove credenciais e rastreadores',async()=>{
  const m=mock({id:'11_80'},{id:'11_80',permalink_url:'https://www.facebook.com/story.php?id=11&story_fbid=pfbidZ10&access_token=fb-private&utm_source=fb#private'});
  const proof=await m.send(fb);
  const url=new URL(proof.url);
  assert.deepEqual(Object.fromEntries(url.searchParams),{id:'11',story_fbid:'pfbidZ10'});
  assert.doesNotMatch(JSON.stringify(m.saves),/private|utm_/);
});
