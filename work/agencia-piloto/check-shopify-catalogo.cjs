'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createDesk}=require('./mesa.cjs');

function fixture(t) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-sync-'));
  const info={configured:true,domain:'teste.myshopify.com',skipCart:true,syncCoupons:false,mode:'client_credentials'};
  const connections={handle(op,body){
    if(op==='configure')info.configured=!body.remove;
    return {shopify:{...info}};
  }};
  t.mock.method(require('./conexoes.cjs'),'createConnections',()=>connections);
  const rows={shop:{currencyCode:'BRL'},productVariants:{nodes:[],pageInfo:{hasNextPage:false}}};
  const query=t.mock.fn(async()=>rows);
  const owner=randomUUID(),desk=createDesk({directory,store:{shopifyQuery:query},createBridge:()=>{throw Error('Não abrir o Codex')}});
  t.after(async()=>{await desk.close();fs.rmSync(directory,{recursive:true,force:true})});
  return {query,rows,handle:(op,b)=>desk.handle(owner,op,b)};
}
test('Shopify · a sincronização usa só a configuração verificada, compartilha consultas e renova após 15 minutos',async t=>{
  const {query,handle}=fixture(t);
  let time=Date.now();
  t.mock.method(Date,'now',()=>time);
  const request=()=>handle('shopifySync',{domain:'outra.myshopify.com',syncCoupons:true,skipCart:false});
  const results=await Promise.all([request(),request(),request()]);
  assert.equal(query.mock.callCount(),1);
  assert.equal(results[0].domain,'teste.myshopify.com');
  assert.equal(results[0].syncCoupons,false);
  assert.equal(results[0].skipCart,true);
  time+=899999;
  await request();assert.equal(query.mock.callCount(),1);
  time+=1;
  await request();assert.equal(query.mock.callCount(),2);
  await handle('shopifySync',{refresh:true});
  assert.equal(query.mock.callCount(),3);
  await handle('configure',{service:'shopify',remove:false});
  await request();assert.equal(query.mock.callCount(),4);
});
test('Shopify · desconectar cancela a página em trânsito e descarta os dados anteriores',async t=>{
  const {query,handle,rows}=fixture(t);
  const pending=Promise.withResolvers(),started=Promise.withResolvers();
  query.mock.mockImplementationOnce(async(q,v,signal)=>{started.resolve(signal);return pending.promise});
  const work=handle('shopifySync');
  const signal=await started.promise;
  await handle('configure',{service:'shopify',remove:true});
  assert.ok(signal.aborted);
  pending.resolve(rows);
  await assert.rejects(work,{status:409});
  await assert.rejects(handle('shopifySync'),{status:409});
  await handle('configure',{service:'shopify'});
  await handle('shopifySync');
  assert.equal(query.mock.callCount(),2);
});
test('Shopify · falha não traz mensagens brutas da rede nem impede a próxima leitura',async t=>{
  const {query,handle}=fixture(t);
  query.mock.mockImplementationOnce(async()=>{throw Error('private-fixture')});
  await assert.rejects(handle('shopifySync'),e=>e.status===502&&!e.message.includes('private-fixture'));
  assert.deepEqual((await handle('shopifySync')).products,[]);
});
