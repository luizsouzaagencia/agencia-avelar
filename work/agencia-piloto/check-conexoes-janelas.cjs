'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID}=require('node:crypto');
const {createDesk}=require('./mesa.cjs');
const connections=require('./conexoes.cjs');

function panel(t,corrupted=false) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-tabs-'));
  const file=path.join(directory,'conexoes.json');
  if(corrupted)fs.writeFileSync(file,'{', {mode:0o600});
  const env={},owner=randomUUID(),create=connections.createConnections;
  t.mock.method(connections,'createConnections',dir=>create(dir,env,()=>{throw Error('Rede fora do teste')}));
  const desk=createDesk({directory,createBridge:()=>({status:async()=>({ready:true,models:[]}),close(){}})});
  t.after(async()=>{await desk.close();fs.rmSync(directory,{recursive:true,force:true})});
  const api=(op,b={})=>desk.handle(owner,op,b,'browser-session');
  const save=(info,name)=>api('configure',{service:'shopify',revision:info.revision,values:{
    SHOPIFY_STORE_DOMAIN:name+'.myshopify.com',SHOPIFY_ADMIN_TOKEN:'fixture'
  }});
  return {file,env,api,save};
}
test('Conexões · um formulário antigo não desconecta ou sobrescreve a loja definida em outra aba',async t=>{
  const {env,api,save}=panel(t);
  const start=await api('connections');
  const one=await save(start.shopify,'loja-a');
  const other=await api('connections');
  const updated=await save(other.shopify,'loja-b');
  assert.equal(env.SHOPIFY_STORE_DOMAIN,'loja-b.myshopify.com');
  await assert.rejects(api('configure',{service:'shopify',revision:one.shopify.revision,remove:true}),{status:409});
  await assert.rejects(save(start.shopify,'loja-c'),{status:409});
  assert.equal(env.SHOPIFY_STORE_DOMAIN,'loja-b.myshopify.com');
  assert.equal(one.instagram.revision,updated.instagram.revision);
  assert.doesNotMatch(JSON.stringify(updated),/fixture/);
  await api('configure',{service:'shopify',revision:updated.shopify.revision,remove:true});
  assert.equal(env.SHOPIFY_STORE_DOMAIN,undefined);
});
test('Conexões · erro no arquivo local não derruba a entrada do chat nem apaga conexões',async t=>{
  const {file,api}=panel(t,true);
  const status=await api('status');
  assert.equal(status.ready,true);
  assert.equal(status.shopifyCatalog,false);
  await assert.rejects(api('connections'),{status:500});
  assert.equal(fs.readFileSync(file,'utf8'),'{');
});
