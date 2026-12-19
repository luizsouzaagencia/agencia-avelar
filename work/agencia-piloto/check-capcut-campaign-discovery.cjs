'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {discover,sceneQuery}=require('./capcut-campaign-discovery.cjs');
test('a busca usa o assunto da filmagem e não o briefing ou os contatos',()=>{
  const q=sceneQuery('Busque novas cenas reais do TikTok de crianças colorindo desenhos da arca de Noé. Use apenas cenas novas.','Kit');
  assert.equal(q,'crianças colorindo desenhos da arca de Noé');
  assert.equal(sceneQuery('Vídeos de crianças desenhando no TikTok','Kit'),'crianças desenhando');
  for(const s of ['token secreto','@contato','contato 999999999','senha privada'])
    assert.equal(sceneQuery('Cenas do TikTok de '+s,'Kit'),'demonstração em vídeo de Kit');
});
test('um vídeo já incluído não é inédito, mesmo com outra conta informada e mais de quatro fontes',async()=>{
  const exclude=Array.from({length:6},(_,i)=>source.slice(0,-1)+i);
  const log=[];
  assert.deepEqual(await discover({urls:[exclude[5].replace(handle,'outro')],exclude,progress:s=>log.push(s)}),[]);
  assert.equal(log.length,1);assert.match(log[0],/Sem links/);
});
const {run,probe}=require('./capcut-media-io.cjs');
const id='1234567890123456789',handle='teste_arte',source='https://www.tiktok.com/@'+handle+'/video/'+id;
const external='https://v1.tiktokcdn.com/arquivo.mp4';
test('o acervo só fornece a mesma fonte do TikTok para um link explícito',()=>{
  const {fromArchive}=require('./capcut-campaign-discovery.cjs');
  const right={kind:'video',source},all=[right,{kind:'image',source},{kind:'video',source:source+'0'}];
  assert.deepEqual(fromArchive(all,[source+'?ref=1']),[right]);
  assert.deepEqual(fromArchive(all,[source.replace(handle,'outro')]),[]);
});
async function folder(t){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'orbita-videos-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));return dir;
}
const service='https://www.tikwm.com/api/', clean='https://v16-notes.tiktokcdn-us.com/fonte-hd.mp4';
function resolved(overrides={}){
  return Response.json({code:0,data:{id,author:{unique_id:handle},duration:2,hdplay:clean,hd_size:256,wmplay:external,...overrides}});
}
function page(overrides={}){
  const itemStruct={id,author:{uniqueId:handle,privateAccount:false},privateItem:false,video:{downloadAddr:external,duration:2},...overrides};
  const payload={__DEFAULT_SCOPE__:{'webapp.video-detail':{statusCode:0,itemInfo:{itemStruct}}}};
  return new Response('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">'+JSON.stringify(payload)+'</script>',{headers:{'content-type':'text/html; charset=utf-8'}});
}
test('Descoberta • pesquisa, valida, deduplica e guarda somente a imagem do vídeo permitido',async t=>{
  const dir=await folder(t),urls=[],log=[];
  await run({dir},['-f','lavfi','-i','testsrc2=s=270x480:r=30:d=2','-f','lavfi','-i','sine=d=2','-c:v','libx264','-c:a','aac','fonte.mp4']);
  const mp4=await fs.readFile(path.join(dir,'fonte.mp4'));
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    urls.push(url);assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'manual');
    assert.deepEqual(Object.keys(opts.headers),['accept']);
    if(url===source)return page();
    if(url===service){
      assert.equal(opts.method,'POST');
      assert.deepEqual(Object.fromEntries(opts.body),{url:source,hd:'1'});
      return resolved({hd_size:mp4.length});
    }
    assert.equal(url,clean);
    return new Response(mp4,{headers:{'content-type':'video/mp4'}});
  });
  const list=await discover({dir,query:'papel e desenho',progress:s=>log.push(s),ask:async prompt=>{
    assert.match(prompt,/papel e desenho/);
    return JSON.stringify([source+'?irrelevante=1',source,'https://www.tiktok.com.outro.invalid/@a/video/'+id]);
  }});
  assert.deepEqual(urls,[source,service,clean]);assert.equal(list.length,1);
  const [{file,...clip}]=list;
  assert.deepEqual(clip,{kind:'video',id:'tiktok1',label:'TikTok · @teste_arte',source,style:'cover',duration:2,start:0});
  assert.equal(path.dirname(file),await fs.realpath(dir));
  if(process.platform==='win32')require('./windows-test-acl.cjs')(file);
  else assert.equal((await fs.stat(file)).mode&0o777,0o600);
  const result=await probe({dir},path.basename(file));
  assert(!result.audio);assert.equal(result.video.codec_name,'h264');
  assert.equal((await fs.readdir(dir)).length,2);
  assert.match(log.at(-1),/direitos/);
});
test('Descoberta • links não canônicos não viram uma pesquisa nova',async t=>{
  const dir=await folder(t);
  const net=t.mock.method(globalThis,'fetch',async()=>{throw Error('requisição inesperada')});
  const ask=t.mock.fn();
  const urls=['https://www.tiktok.com@localhost/@a/video/'+id,'https://vm.tiktok.com/a','https://www.tiktok.com/@a',
    'https://www.tiktok.com/../@a/video/'+id,'file:///arquivo.mp4','http://www.tiktok.com/@a/video/'+id];
  assert.deepEqual(await discover({dir,urls,query:'desenhos',ask}),[]);
  assert.deepEqual(await discover({dir,query:'/Users/privado',ask}),[]);
  assert.equal(net.mock.callCount(),0);assert.equal(ask.mock.callCount(),0);
});
test('Descoberta • conteúdo privado, bloqueio, player, hospedeiro externo e fonte inválida não deixam materiais',async t=>{
  const dir=await folder(t),responses=[
    ()=>page({privateItem:true}),()=>page({author:{uniqueId:'outra'}}),()=>page({video:{playAddr:external}}),
    ()=>page({item_control:{can_download:false}}),()=>page({video:{downloadAddr:'https://tiktokcdn.com.invalid/filme'}}),
    ()=>new Response('Verifique a sua conta',{headers:{'content-type':'text/html'}}),
    ()=>new Response(null,{status:302,headers:{location:'https://fora.invalid'}}),
    ()=>page(),()=>page(),()=>page()
  ];
  const videos=[()=>new Response('html',{headers:{'content-type':'text/html'}}),
    ()=>new Response('x',{headers:{'content-type':'video/mp4','content-length':'1000000000'}}),
    ()=>new Response('mp4 inválido',{headers:{'content-type':'video/mp4'}})];
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{calls.push(url);return url===source?responses.shift()():url===service?resolved():videos.shift()()});
  for(let i=0;i<10;i++)assert.deepEqual(await discover({dir,urls:[source]}),[]);
  assert.deepEqual(calls,[...Array(7).fill(source),source,service,clean,source,service,clean,source,service,clean]);
  assert.deepEqual(await fs.readdir(dir),[]);
});
test('Descoberta • interrompe a busca cancelada sem fazer solicitações de download',async t=>{
  const dir=await folder(t),ctrl=new AbortController();
  await assert.rejects(discover({dir,signal:ctrl.signal,query:'papel',ask:async()=>{ctrl.abort();return JSON.stringify([source])}}),{name:'AbortError'});
  assert.deepEqual(await fs.readdir(dir),[]);
});

test('Descoberta • recusa marca, vídeo trocado, host e duração divergentes, sem recorrer à versão com marca',async t=>{
  const dir=await folder(t),errors=[{hdplay:external},{id:'9999999999999999999'},{author:{unique_id:'outra'}},
    {hdplay:'https://srv.tiktokcdn.com.falso.invalid/teste'},{duration:32},{hdplay:null,play:null}];
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url);return url===source?page():resolved(errors.shift());
  });
  for(let n=errors.length;n>0;n--)assert.deepEqual(await discover({dir,urls:[source]}),[]);
  assert.deepEqual(calls,Array(6).fill([source,service]).flat());
  assert.deepEqual(await fs.readdir(dir),[]);
});
test('Descoberta • sem HD tenta o arquivo padrão sem marca e rejeita uma cópia truncada',async t=>{
  const dir=await folder(t),calls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url);
    if(url===source)return page();
    if(url===service)return resolved({hdplay:null,play:clean,size:500});
    return new Response(Buffer.alloc(49),{headers:{'content-type':'video/mp4'}});
  });
  assert.deepEqual(await discover({dir,urls:[source]}),[]);
  assert.deepEqual(calls,[source,service,clean]);
  assert.deepEqual(await fs.readdir(dir),[]);
});
