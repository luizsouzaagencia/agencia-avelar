import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCloudAgents} from '../lib/cloud-agents.mjs';

const roles = ['Pesquisa','Marca','Social Media','Revisor'];
const credential = () => ({token:'fixture'});
const input = {role:'Pesquisa',request:'Que produto usar na vitrine?',evidence:'CAM-14 | Camisa de linho | 12 em estoque'};
const answer = 'A camisa de linho (CAM-14) tem 12 unidades no catálogo fornecido.';
const response = value => Response.json({status:'completed',model:'gpt-6.2-astra',
  output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}]});

test('os quatro papéis usam Astra no raciocínio máximo e resultado identificado no pedido', async t => {
  const contexts = [];
  t.mock.method(globalThis,'fetch',async (url,options) => {
    assert.equal(url,'https://api.openai.com/v1/responses');
    const body = JSON.parse(options.body);
    assert.equal(body.model,'gpt-6.2-astra');
    assert.equal(body.store,false);
    assert.equal(body.reasoning.effort,'max');
    assert.equal(body.tools,undefined);
    assert.equal(body.text.format.strict,true);
    assert.deepEqual(body.text.format.schema.required,['answer']);
    contexts.push(JSON.parse(body.input));
    return response({answer:' ' + answer + ' '});
  });
  const agents = createCloudAgents({credential});
  assert.equal((await agents.agentStatus()).specialists,true);
  for (const role of roles) {
    assert.deepEqual(await agents.runAgent('specialist',{...input,role}),{
      role,answer,model:'gpt-6.2-astra',reasoningEffort:'max'
    });
  }
  assert.deepEqual(contexts,roles.map(role => ({...input,role})));
});

test('valida papel, campos e limites antes de chamar o modelo', async t => {
  const request = t.mock.method(globalThis,'fetch',()=>assert.fail('o provedor não deve ser acionado'));
  const agents = createCloudAgents({credential});
  for (const invalid of [null,[],{...input,role:'Oráculo'},{...input,model:'gpt-5.2'},
    {...input,request:' '},{...input,request:'a'.repeat(12001)},
    {...input,evidence:[]},{...input,evidence:'a'.repeat(12001)}]) {
    await assert.rejects(agents.runAgent('specialist',invalid),{status:400});
  }
  await assert.rejects(agents.runAgent('specialist',input,AbortSignal.abort()),{status:499});
  assert.equal(request.mock.callCount(),0);
});

test('recusa análise vazia e mantém a identidade do papel mesmo se o conteúdo divergir', async t => {
  let output = {answer:' '};
  t.mock.method(globalThis,'fetch',async ()=>response(output));
  const agents = createCloudAgents({credential});
  await assert.rejects(agents.runAgent('specialist',input),{status:502});
  output = {answer:'a'.repeat(1401)};
  await assert.rejects(agents.runAgent('specialist',input),{status:502});
  output = {answer,role:'Oráculo'};
  assert.equal((await agents.runAgent('specialist',input)).role,'Pesquisa');
});

test('a rota de especialistas exige POST da própria aplicação e sessão', async () => {
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  assert(config.rewrites.some(r=>r.source==='/api/specialist' && r.destination==='/api/orbita?route=specialist'));
  const saved=process.env.DATABASE_URL;
  process.env.DATABASE_URL='postgresql://fixture:test@127.0.0.1:1/test';
  try {
    const {default:handler}=await import('../api/orbita.mjs?specialist-test');
    for (const url of ['/api/specialist','/api/orbita?route=specialist']) {
      const request = {url,method:'POST',headers:{host:'example.com',origin:'https://example.com'},body:input};
      for (const [changes,status] of [[{method:'GET'},405],[{headers:{host:'example.com',origin:'https://other.test'}},403],[{},401]]) {
        const res={setHeader(){},end(){}};
        await handler({...request,...changes},res);
        assert.equal(res.statusCode,status);
      }
    }
  } finally {
    if (saved===undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL=saved;
  }
});
