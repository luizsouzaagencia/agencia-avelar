'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {createDesk}=require('./mesa.cjs');
const connections=require('./conexoes.cjs');
const token='SECRET_PAGE_TOKEN';
const ids={facebook:'101',instagram:'202'};
const channels=Object.keys(ids);
const noToken=result=>assert.doesNotMatch(JSON.stringify(result),/SECRET|ORBITA_/);
function payload(status,selected=channels) {
  const revisions=Object.fromEntries(selected.map(k=>[k,status[k].revision]));
  return {action:'connect',token,channels:selected,revisions,ids};
}
function fixture(t,env={}){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-networks-')),owner=randomUUID();
  const state={...ids,pending:false};
  const fetch=async(url,options)=>{
    assert.equal(options.method,'GET');
    assert.equal(options.redirect,'error');
    assert.ok(url.startsWith('https://graph.facebook.com/v27.0/'));
    if(state.wait)await state.wait;
    if(options.headers.Authorization==='Bearer SECRET_INVALID')return Response.json({error:{code:190,message:token}},{status:400});
    if(url.includes('instagram_business_account'))return Response.json({id:state.facebook,instagram_business_account:
      state.instagram?{id:state.instagram,username:'loja'}:null});
    if(url.includes('content_publishing_limit'))return Response.json({data:[{quota_usage:0}]});
    return Response.json({id:state.facebook,name:'Loja teste',category:'Loja'});
  };
  const create=connections.createConnections;
  t.mock.method(connections,'createConnections',dir=>create(dir,env,fetch));
  t.mock.method(require('./agenda.cjs'),'createScheduler',()=>({
    handle:()=>({items:[],routines:state.pending?[{channels:['instagram'],state:'paused'}]:[]}),close(){}
  }));
  const desk=createDesk({directory,createBridge:()=>assert.fail('Não usar o chat')});
  t.after(async()=>{await desk.close();fs.rmSync(directory,{recursive:true,force:true})});
  const api=(data,verifySession)=>desk.handle(owner,'integrations',data,'local',undefined,verifySession);
  const old=()=>desk.handle(owner,'connections',{},'local');
  const file=path.join(directory,'conexoes.json');
  return {state,env,desk,owner,api,old,file};
}

test('Integrações locais · valida, conecta, testa e desconecta sem modificar o contrato de connections',async t=>{
  const {desk,owner,api,old,file,env}=fixture(t);
  await assert.rejects(desk.handle(owner,'integrations',{action:'status'}),{status:403});
  const start=await api({action:'status'});
  assert.deepEqual(start,await old());
  const found=await api({action:'discover',token});
  assert.equal(found.instagram.id,ids.instagram);
  noToken(found);
  assert.ok(!fs.existsSync(file));
  const saved=await api(payload(start));
  noToken(saved);
  assert.equal(fs.statSync(file).mode&0o777,0o600);
  assert.equal(env.ORBITA_FB_PAGE_TOKEN,token);
  assert.equal(env.ORBITA_IG_TOKEN,token);
  const legacy=await old();
  for(const service of channels){
    assert.equal(saved[service].id,ids[service]);
    assert.equal(saved[service].configured,true);
    assert.equal(legacy[service].id,undefined);
    assert.equal(legacy[service].revision,saved[service].revision);
    assert.notEqual(saved[service].revision,start[service].revision);
    assert.deepEqual(await api({action:'test',service,revision:saved[service].revision}),saved);
  }
  await assert.rejects(api(payload(start)),{status:409});
  await assert.rejects(api({action:'disconnect',service:'facebook'}),{status:409});
  await assert.rejects(api({action:'disconnect',service:'shopify',revision:saved.shopify.revision}),{status:400});
  const end=await api({action:'disconnect',service:'instagram',revision:saved.instagram.revision});
  assert.deepEqual(end.facebook,saved.facebook);
  assert.equal(end.instagram.configured,false);
  assert.equal(env.ORBITA_IG_TOKEN,undefined);
  assert.equal(end.instagram.id,undefined);
});

test('Integrações locais · falha em um canal não salva o outro e bloqueia troca durante rotina',async t=>{
  const {api,state,file,env}=fixture(t);
  const start=await api({action:'status'});
  await assert.rejects(api({...payload(start),token:'SECRET_INVALID'}),e=>e.status===400&&!e.message.includes(token));
  await assert.rejects(api({...payload(start),channels:['facebook','facebook']}),{status:400});
  state.instagram=null;
  await assert.rejects(api(payload(start)),{status:409});
  assert.ok(!fs.existsSync(file));
  const one=await api(payload(start,['facebook']));
  assert.equal(one.instagram.configured,false);
  state.instagram=ids.instagram;
  const both=await api(payload(one,['instagram']));
  state.pending=true;
  state.instagram='303';
  await assert.rejects(api(payload(both)),{status:409});
  await assert.rejects(api({...payload(both),ids:{...ids,instagram:'303'},token:'SECRET_NEW'}),{status:409});
  await assert.rejects(api({action:'disconnect',service:'instagram',revision:both.instagram.revision}),{status:409});
  assert.equal(env.ORBITA_FB_PAGE_TOKEN,token);
  assert.deepEqual(await api({action:'status'}),both);
  state.instagram=ids.instagram;
  await api({...payload(both),token:'SECRET_RENEW'});
  assert.equal(env.ORBITA_IG_TOKEN,'SECRET_RENEW');
});

test('Integrações locais · não sobrescreve variáveis externas nem grava após expiração da sessão',async t=>{
  const {api,file,env}=fixture(t,{ORBITA_IG_TOKEN:'SECRET_EXTERNAL',ORBITA_IG_USER_ID:'404'});
  const start=await api({action:'status'});
  assert.equal(start.instagram.external,true);
  await assert.rejects(api(payload(start)),{status:409});
  await assert.rejects(api(payload(start,['facebook']),()=>{throw Object.assign(Error('Sessão expirou'),{status:401})}),{status:401});
  assert.equal(env.ORBITA_FB_PAGE_ID,undefined);
  assert.ok(!fs.existsSync(file));
});

test('Integrações locais · uma gravação em outra aba durante a descoberta invalida o pedido',async t=>{
  const {state,api,env}=fixture(t);
  const start=await api({action:'status'});
  let resume;
  state.wait=new Promise(resolve=>{resume=resolve});
  const pending=api(payload(start));
  state.wait=null;
  await api({...payload(start,['facebook']),token:'SECRET_NEW'});
  resume();
  await assert.rejects(pending,{status:409});
  assert.equal(env.ORBITA_FB_PAGE_TOKEN,'SECRET_NEW');
  assert.equal(env.ORBITA_IG_TOKEN,undefined);
});

test('Integrações locais · POST exige origem, sessão e titular local',async t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-networks-http-'));
  const data=path.join(directory,'data');
  const accounts=require('./account-store.cjs').openAccountStore(data);
  const port=String(48000+Math.floor(Math.random()*1000)),origin='http://127.0.0.1:'+port;
  const child=spawn(process.execPath,['local-server.cjs'],{cwd:__dirname,env:{
    ORBITA_DATA_DIR:data,ORBITA_META_BROWSER:'0',HOME:directory,ORBITA_PORT:port,PATH:process.env.PATH
  }});
  t.after(async()=>{
    if(child.exitCode===null&&child.signalCode===null){
      const done=once(child,'exit');child.kill();await done;
    }
    accounts.close();fs.rmSync(directory,{recursive:true,force:true});
  });
  const [msg]=await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)});
  assert.ok(String(msg).includes(origin));
  const owner=accounts.onDevice();
  const guest=await accounts.authenticate('register',{name:'Visitante',email:'test@example.test',password:randomUUID()});
  const post=(session,site=origin)=>fetch(origin+'/api/desk/integrations',{method:'POST',headers:{
    Origin:site,'Content-Type':'application/json',Cookie:session.cookie.split(';')[0],'X-Orbita-Account':session.account.id
  },body:JSON.stringify({action:'status'})});
  assert.equal((await post(guest)).status,403);
  assert.equal((await post(owner,'https://example.test')).status,403);
  const response=await post(owner);
  assert.equal(response.status,200);
  assert.equal((await response.json()).facebook.configured,false);
  accounts.logout(owner.cookie.split(';')[0]);
  assert.equal((await post(owner)).status,401);
});
