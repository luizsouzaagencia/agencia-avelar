'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {discoverMeta}=require('./meta-discovery.cjs');
const token='PRIVATE_PAGE_TOKEN';
const page={id:'12345',name:'  Minha   Loja ',category:'Shopping',access_token:token};
const link={id:page.id,instagram_business_account:{id:'67890',username:'minha.loja',other:token}};
const quota={data:[{quota_usage:0}],paging:{next:token}};
const denied=(code,status=400)=>Response.json({error:{code,message:token}},{status});
function fixture(...steps){
  const calls=[];
  const fetch=async(url,options)=>{
    calls.push({url,options});
    const step=steps.shift();
    if(step instanceof Error)throw step;
    return step instanceof Response?step:Response.json(step);
  };
  return {fetch,calls};
}
const safe=status=>error=>error instanceof Error&&error.status===status&&!error.message.includes(token)&&!JSON.stringify(error).includes(token);

test('Meta · identifica a Página e o Instagram com três leituras autenticadas',async()=>{
  const {fetch,calls}=fixture(page,link,quota);
  const result=await discoverMeta(token,{fetch});
  assert.deepEqual(result,{facebook:{id:'12345',name:'Minha Loja'},instagram:{id:'67890',name:'minha.loja'}});
  assert.deepEqual(calls.map(c=>decodeURIComponent(c.url)),[
    'https://graph.facebook.com/v27.0/me?fields=id,name,category',
    'https://graph.facebook.com/v27.0/me?fields=instagram_business_account{id,username}',
    'https://graph.facebook.com/v27.0/67890/content_publishing_limit?fields=quota_usage'
  ]);
  for(const {url,options} of calls){
    assert.equal(options.method,'GET');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer '+token);
    assert.ok(options.signal instanceof AbortSignal);
    assert.ok(!url.includes(token));
  }
});

test('Meta · sem Instagram ou permissão, retorna apenas a Página e o próximo passo',async()=>{
  for(const steps of [[{id:page.id}],[{instagram_business_account:null}],[denied(10)],[denied(100)],[link,denied(200,403)],[link,{data:[]}]]){
    const {fetch,calls}=fixture(page,...steps);
    const result=await discoverMeta(token,{fetch,version:'v26.0'});
    assert.equal(result.instagram,null);
    assert.deepEqual(result.facebook,{id:'12345',name:'Minha Loja'});
    assert.match(result.notice,/Vincule|Autorize/);
    assert.ok(!JSON.stringify(result).includes(token));
    assert.equal(calls.length,1+steps.length);
    assert.ok(calls.every(c=>c.url.startsWith('https://graph.facebook.com/v26.0/')));
  }
});

test('Meta · rejeita perfil pessoal e credenciais inválidas sem devolver dados brutos',async()=>{
  for(const [input,status] of [[{id:page.id,name:page.name},400],[denied(100),400],[denied(190),400],[denied(10),403],
    [denied(4),429],[new Error(token),502],[new Response(token,{status:302}),502],[{...page,name:token},502]]){
    const {fetch,calls}=fixture(input);
    await assert.rejects(discoverMeta(token,{fetch}),safe(status));
    assert.equal(calls.length,1);
  }
});

test('Meta · interrompe ao trocar de Página, receber ID inválido, perder acesso ou falhar a consulta',async()=>{
  for(const [steps,status] of [[[{...link,id:'999'}],502],
    [[{instagram_business_account:{...link.instagram_business_account,id:'../me'}}],502],
    [[link,{data:[{quota_usage:-1}]}],502],[[link,denied(190)],400],[[link,new Error(token)],502],[[link,denied(613)],429]]){
    const {fetch,calls}=fixture(page,...steps);
    await assert.rejects(discoverMeta(token,{fetch}),safe(status));
    assert.equal(calls.length,steps.length+1);
  }
});

test('Meta · valida versão, token e cancelamento antes de chamar a rede',async()=>{
  const {fetch,calls}=fixture();
  await assert.rejects(discoverMeta(token,{fetch,version:'v27.0/../me'}),safe(400));
  await assert.rejects(discoverMeta(token+'\n',{fetch}),safe(400));
  await assert.rejects(discoverMeta(token,{fetch,signal:AbortSignal.abort(new Error(token))}),safe(408));
  assert.equal(calls.length,0);
});
