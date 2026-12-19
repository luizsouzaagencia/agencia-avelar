import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {EventEmitter} from 'node:events';
import pg from 'pg';
import {createCloudAgents} from '../lib/cloud-agents.mjs';

const webp = 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZgAAAABJRU5ErkJggg==';
const src = 'data:image/webp;base64,' + webp;
const other = 'data:image/png;base64,' + png;
const credential = () => ({token:'fixture'});
const prompt = 'Fotografia editorial de uma vitrine de cerâmicas.';
const status = code => error => error.status === code;

test('Design gera e edita com os bytes das referências e retorna uma imagem WebP', async t => {
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options) => {
    assert.equal(options.redirect,'error');
    assert.equal(new Headers(options.headers).get('Authorization'),'Bearer fixture');
    const body=JSON.parse(options.body);
    assert.deepEqual([body.model,body.n,body.output_format],['gpt-image-2.6-sunburst',1,'webp']);
    assert.equal(body.prompt,prompt);
    calls.push({url,images:body.images});
    return Response.json({data:[{b64_json:webp}]});
  });
  const agents=createCloudAgents({credential});
  for (const referenceImages of [[],[src,other]]) {
    assert.deepEqual(await agents.runAgent('image',{prompt,referenceImages}),{model:'gpt-image-2.6-sunburst',src});
  }
  assert.deepEqual(calls,[
    {url:'https://api.openai.com/v1/images/generations',images:undefined},
    {url:'https://api.openai.com/v1/images/edits',images:[{image_url:src},{image_url:other}]}
  ]);
});

test('recusa entradas incorretas, referências externas e pedidos cancelados antes da geração',async t => {
  const fetch=t.mock.method(globalThis,'fetch',()=>assert.fail('A geração não deveria ter iniciado.'));
  const agents=createCloudAgents({credential});
  const invalid=[{prompt:' '},{prompt:'x'.repeat(32001)},{prompt,referenceImages:'inválido'},
    ...[['https://example.org/foto.jpg'],['data:image/webp;base64,'+png],['data:image/png;base64,not_base64!'],Array(17).fill(src)].map(referenceImages=>({prompt,referenceImages}))];
  for (const input of invalid) await assert.rejects(agents.runAgent('image',input),status(400));
  await assert.rejects(agents.runAgent('image',{prompt},AbortSignal.abort()),status(499));
  await assert.rejects(createCloudAgents({credential:()=>null}).runAgent('image',{prompt}),status(503));
  assert.equal(fetch.mock.callCount(),0);
});

test('acesso ao modelo, saldo, moderação e imagem inválida produzem falhas distintas e nenhuma geração duplicada',async t => {
  t.mock.method(console,'warn',()=>{});
  let data,httpStatus;
  const provider=t.mock.method(globalThis,'fetch',()=>Response.json(data,{status:httpStatus}));
  const agents=createCloudAgents({credential});
  for (const [http,body,exposed] of [
    [403,{error:{code:'model_access_denied'}},503],
    [400,{error:{code:'billing_hard_limit_reached'}},402],
    [400,{error:{code:'moderation_blocked'}},422],
    [200,{data:[{b64_json:png}]},502],
    [200,{data:[]},502]
  ]) {
    data=body;
    httpStatus=http;
    const before=provider.mock.callCount();
    await assert.rejects(agents.runAgent('image',{prompt}),status(exposed));
    assert.equal(provider.mock.callCount(),before+1);
  }
});

test('roteador distingue nova imagem, revisão identificada e resposta exclusivamente textual',async () => {
  const draft={id:'foto-1',kind:'image',format:'image',title:'Foto do ateliê'};
  const store={id:'banner-1',kind:'store',format:'banner'};
  const message='Troque o acabamento da parede para madeira clara.';
  const fields={answer:'Vou aplicar o acabamento.',brief:message,draftId:draft.id};
  let payload={...fields,action:'image'},schema;
  const agents=createCloudAgents({credential,structured:params=>{schema=params.schema;return payload;}});
  const input={message,drafts:[draft,store],contextId:draft.id};
  assert.equal((await agents.runAgent('chat',input)).draftId,draft.id);
  assert(schema.properties.action.enum.includes('image'));
  payload.action='revise';
  assert.equal((await agents.runAgent('chat',input)).action,'image');
  payload.action='image';payload.draftId=store.id;
  await assert.rejects(agents.runAgent('chat',input),status(502));
  payload.draftId='';
  assert.equal((await agents.runAgent('chat',input)).draftId,'');
  await assert.rejects(agents.runAgent('chat',{...input,mode:'text'}),status(502));
  payload={answer:'Use painéis de freijó em tom natural.',action:'reply',brief:'',draftId:''};
  assert.equal((await agents.runAgent('chat',{...input,mode:'text'})).answer,payload.answer);
  assert.deepEqual(schema.properties.action.enum,['reply']);
});

test('Vercel encaminha /api/image ao mesmo handler autenticado e recusa POST sem sessão',async () => {
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  assert(config.rewrites.some(r=>r.source==='/api/image' && r.destination==='/api/orbita?route=image'));
  const previous=process.env.DATABASE_URL;
  process.env.DATABASE_URL='postgresql://fixture:test@127.0.0.1:1/test';
  try {
    const {default:handler}=await import('../api/orbita.mjs?image-test');
    const response={setHeader(){},end(){}};
    await handler({method:'POST',url:'/api/image',headers:{origin:'https://example.com',host:'example.com'},body:{prompt}},response);
    assert.equal(response.statusCode,401);
  } finally {
    if (previous===undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL=previous;
  }
});

test('abas antigas não usam a API paga nem com uma sessão válida e chave configurada',async t => {
  const saved = {DATABASE_URL:process.env.DATABASE_URL,OPENAI_API_KEY:process.env.OPENAI_API_KEY};
  process.env.DATABASE_URL = 'postgresql://fixture:test@127.0.0.1:1/test';
  process.env.OPENAI_API_KEY = 'fixture';
  t.after(() => {
    for (const [key,value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const account = {id:'f65617fe-66cc-4e80-8fe4-a0427289b87e'};
  t.mock.method(pg.Pool.prototype,'query',async sql => {
    if (sql.includes('FROM orbita.sessions')) return {rows:[account]};
    assert(sql.includes('INSERT INTO orbita.auth_limits'));
    return {rows:[{hits:1}]};
  });
  const external = t.mock.method(globalThis,'fetch',async () => { throw Error('Acesso externo inesperado'); });
  const {default:handler} = await import('../api/orbita.mjs?legacy-chat-test');
  async function post(route,body) {
    const res = new EventEmitter();
    res.setHeader = () => {};
    res.end = text => { res.body = JSON.parse(text); };
    await handler({url:'/api/'+route,method:'POST',body,headers:{
      host:'studio.test',origin:'https://studio.test','content-type':'application/json',
      cookie:'__Host-orbita_session='+'t'.repeat(43),'x-orbita-account':account.id
    }},res);
    return res;
  }
  for (const route of ['chat','image','image-review','research','specialist','compose','design','art-direction']) {
    const res = await post(route,{prompt});
    assert.equal(res.statusCode,410);
    assert.match(res.body.error,/Codex no Mac/);
  }
  assert.equal(external.mock.callCount(),0);
});
