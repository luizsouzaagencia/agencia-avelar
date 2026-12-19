import test from 'node:test';
import assert from 'node:assert/strict';
import {createCloudAgents} from '../lib/cloud-agents.mjs';

const credential=()=>({token:'fixture'});
const request='Crie um banner para uma loja de roupas.\nTítulo: Linhas leves\nCTA: Descubra';
const input={request,brand:{},drafts:[{kind:'store',format:'banner',title:'Banner da loja',heading:'Linhas leves',copy:'Seu estilo.',cta:'Descubra',products:[],slides:[]}],attachments:[]};
const edit={index:0,headline:'Linhas leves',body:'Um convite para vestir do seu jeito.',cta:'Descubra',slides:[]};
function providerResponse(text) {
  return Response.json({status:'completed',model:'gpt-6.2-astra',output:[{type:'message',content:[{type:'output_text',text}]}]});
}

test('Copy reparada mantém o briefing, o modelo selecionado e o limite de uma chamada adicional',async t=>{
  const batches=[];
  const logs=[];
  t.mock.method(console,'warn',(...row)=>logs.push(row));
  t.mock.method(globalThis,'fetch',async(_url,options)=>{
    const body=JSON.parse(options.body);batches.push(body);
    return providerResponse(JSON.stringify({edits:[batches.length===1 ? {...edit,body:' '} : edit]}));
  });
  const result=await createCloudAgents({credential}).runAgent('compose',input);
  assert.deepEqual(result,{edits:[edit],model:'gpt-6.2-astra',reasoningEffort:'max'});
  assert.equal(batches.length,2);
  assert.equal(batches[0].input,batches[1].input);assert.equal(JSON.parse(batches[1].input).request,request);
  assert.equal(batches[1].model,batches[0].model);assert.equal(batches[1].tools,undefined);
  assert.match(batches[1].instructions,/campo body/);
  assert.deepEqual(logs,[['orbita.copy.invalid',{field:'body'}]]);
  const list=batches[0].text.format.schema.properties.edits;
  assert.equal(list.minItems,1);assert.equal(list.maxItems,1);assert.deepEqual(list.items.properties.index.enum,[0]);
  for(const key of ['headline','body','cta']) assert(!new RegExp(list.items.properties[key].pattern).test(' '));
  assert.equal(list.items.properties.slides.maxItems,0);
});

test('JSON malformado é reparável, recusa de conteúdo, 429 e interrupção não duplicam a chamada',async t=>{
  t.mock.method(console,'warn',()=>{});
  let calls=0,mode='json';
  const controller=new AbortController();
  t.mock.method(globalThis,'fetch',async()=>{
    calls++;
    if(mode==='json') return providerResponse(calls===1 ? '{' : JSON.stringify({edits:[edit]}));
    if(mode==='rate') return new Response(null,{status:429});
    if(mode==='abort') {controller.abort();return providerResponse('{');}
    return Response.json({status:'completed',output:[{type:'message',content:[{type:'refusal',refusal:'...'}]}]});
  });
  const {runAgent}=createCloudAgents({credential});
  assert.equal((await runAgent('compose',input)).edits.length,1);assert.equal(calls,2);
  for(const [setting,status] of [['refusal',502],['rate',429],['abort',499]]) {
    mode=setting;calls=0;
    await assert.rejects(runAgent('compose',input,controller.signal),e=>e.status===status);
    assert.equal(calls,1);
  }
});

test('reparo de carrossel jamais aprova SKU inventado nem faz mais que duas redações',async t=>{
  t.mock.method(console,'warn',()=>{});
  let calls=0;
  const badCopy={edits:[{...edit,slides:[{title:'Copo de vidro',body:'Uma ideia para a mesa.',productId:'terceiro'}]}]};
  const carousel={...input,drafts:[{kind:'instagram',title:'Carrossel',products:[{id:'caneca',name:'Caneca azul'}],slides:[{title:'Caneca azul'}]}]};
  const {runAgent}=createCloudAgents({credential,structured:()=>{calls++;return badCopy;}});
  await assert.rejects(runAgent('compose',carousel),e=>e.status===502 && e.copyField==='slides.productId');
  assert.equal(calls,2);
});

test('título próprio em cada lâmina editorial repara a capa duplicada sem interferir em títulos compartilhados ou catálogo',async t=>{
  t.mock.method(console,'warn',()=>{});
  const order='Escreva uma legenda geral e um título curto próprio para cada lâmina. Entregue um único carrossel de 1080 × 1350 por slide.';
  const distinct=[
    {title:'A manga em movimento',body:'O braço estendido desenha uma curva.',productId:''},
    {title:'A linha da costura',body:'Uma linha segue o recorte junto ao ombro.',productId:''},
    {title:'O detalhe do punho',body:'O punho encerra a manga em uma dobra.',productId:''}
  ];
  const dupe=distinct.map((s,i)=>i===2 ? {...s,title:'A MANGA EM MOVIMENTO!'} : s);
  const draft={kind:'instagram',title:'Carrossel editorial',products:[],slides:distinct};
  const data={...input,request:'Pedido original:\n'+order+'\n\nBriefing da equipe:\nCrie um carrossel de três slides.',drafts:[draft]};
  const policies=[];
  let output=dupe,repair=true;
  const agents=createCloudAgents({credential,structured:params=>{
    policies.push(params.policies);
    return {edits:[{...edit,headline:distinct[0].title,slides:policies.length===2 && repair ? distinct : output}]};
  }});
  assert.deepEqual((await agents.runAgent('compose',data)).edits[0].slides,distinct);
  assert.equal(policies.length,2);
  assert.match(policies[1],/campo slides\.duplicateTitle/);
  repair=false;policies.length=0;
  await assert.rejects(agents.runAgent('compose',data),e=>e.status===502 && e.copyField==='slides.duplicateTitle');
  assert.equal(policies.length,2);
  for(const request of [order+' Use o mesmo título na capa e na última lâmina.',
    'Pedido original:\nUse uma foto diferente em cada slide.\n\nBriefing da equipe:\n'+order]) {
    policies.length=0;
    assert.deepEqual((await agents.runAgent('compose',{...data,request})).edits[0].slides,dupe);
    assert.equal(policies.length,1);
  }
  policies.length=0;
  output=dupe.map(s=>({...s,productId:'camisa'}));
  const product={...draft,products:[{id:'camisa',name:'Camisa Siena'}]};
  assert.deepEqual((await agents.runAgent('compose',{...data,drafts:[product]})).edits[0].slides,output);
  assert.equal(policies.length,1);
});

const campaign={...input,request:'Crie um banner e dois posts, um sobre o corte e outro sobre o tecido.',
  drafts:[input.drafts[0],...[1,2].map(i=>({kind:'instagram',format:'post',title:'Post para o Instagram '+i,slides:[]}))]};
const collection=[edit,{...edit,index:1,headline:'O corte',body:'A linha da manga acompanha os ombros.'},
  {...edit,index:2,headline:'A textura',body:'A trama muda de relevo com a luz.'}];

test('Copy repara título ou legenda repetida uma vez, preservando ordem e CTA comum',async t=>{
  t.mock.method(console,'warn',()=>{});
  for (const field of ['headline','body']) {
    const dupe=collection.map(item=>item.index === 2 ? {...item,[field]:collection[1][field].toUpperCase()+'!'} : item);
    const calls=[];
    const agents=createCloudAgents({credential,structured:({policies})=>{
      calls.push(policies);
      return {edits:calls.length===1 ? dupe : collection};
    }});
    const result=await agents.runAgent('compose',campaign);
    assert.deepEqual(result.edits,collection);
    assert.equal(calls.length,2);
    assert.match(calls[1],new RegExp('campo posts\\.'+field));
    assert.match(calls[1],/texto duplicado/);
  }
});

test('título compartilhado explicitamente, mas legendas independentes; briefing do roteador não autoriza duplicação',async t=>{
  t.mock.method(console,'warn',()=>{});
  let count=0;
  let edits=collection.map(item=>item.index===2?{...item,headline:collection[1].headline}:item);
  const agents=createCloudAgents({credential,structured:()=>{count++;return {edits};}});
  const input={...campaign,request:'Crie 2 posts. Use o mesmo título nos dois posts, mas escreva legendas diferentes.'};
  assert.deepEqual((await agents.runAgent('compose',input)).edits,edits);
  assert.equal(count,1);
  edits[2]={...edits[2],body:edits[1].body};
  for (const request of [input.request,
    'Pedido original:\n'+input.request+'\n\nBriefing da equipe:\nUse a mesma legenda nos dois posts.']) {
    count=0;
    await assert.rejects(agents.runAgent('compose',{...input,request}),e=>e.status===502 && e.copyField==='posts.body');
    assert.equal(count,2);
  }
  count=0;
  const shared={...input,request:'Crie dois posts idênticos para os testes do feed.'};
  assert.deepEqual((await agents.runAgent('compose',shared)).edits,edits);
  assert.equal(count,1);
  assert.deepEqual((await agents.runAgent('compose',{...input,request:'Use o mesmo título e a legenda em ambos os posts.'})).edits,edits);
  await assert.rejects(agents.runAgent('compose',{...input,request:'Não quero títulos iguais em dois posts.'}),e=>e.copyField==='posts.headline');
});
