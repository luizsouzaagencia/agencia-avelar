import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCloudAgents} from '../lib/cloud-agents.mjs';

const webp = 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==';
const original = 'data:image/webp;base64,' + webp;
const reference = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZgAAAABJRU5ErkJggg==';
const credential = () => ({token:'fixture'});
const plan = {title:'Luz de janela no linho',direction:'A luz vem da janela à esquerda. Mostre a trama do linho e a sombra curta da planta no piso.',size:'1536x864'};

test('Design observa a peça anterior e as referências, entrega o briefing e só gera a edição quando solicitada', async t => {
  const requests = [];
  t.mock.method(globalThis,'fetch',async (url,options) => {
    requests.push({url,body:JSON.parse(options.body)});
    if (url.endsWith('/responses')) return Response.json({
      status:'completed',model:'gpt-6.2-astra',
      output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(plan)}]}]
    });
    return Response.json({data:[{b64_json:webp}]});
  });
  const prompt = 'Ficou artificial. Deixe realista e preserve o letreiro “CASA” em 16:9.';
  const previousPrompt = 'Um sofá de linho azul e uma planta ao lado.';
  const brand = {name:'Casa',color:'#006644',tone:'Editorial'};
  const agents = createCloudAgents({credential});
  const result = await agents.runAgent('art-direction',{prompt,brand,previousPrompt,editing:true,referenceImages:[original,reference]});
  assert.deepEqual(result,{...plan,model:'gpt-6.2-astra',reasoningEffort:'max'});
  assert.equal(requests.length,1);
  const {url,body} = requests[0];
  assert.equal(url,'https://api.openai.com/v1/responses');
  assert.equal(body.model,'gpt-6.2-astra');
  assert.deepEqual(body.reasoning,{effort:'max'});
  assert.equal(body.max_output_tokens,25000);
  assert.equal(body.store,false);
  assert.equal(body.text.format.strict,true);
  assert.deepEqual(body.text.format.schema.required,['title','direction','size']);
  const content = body.input[0].content;
  assert.deepEqual(JSON.parse(content[0].text),{prompt,brand,previousPrompt,editing:true});
  assert.deepEqual(content.slice(1),[original,reference].map(image_url=>({type:'input_image',image_url,detail:'high'})));
  assert.equal((await agents.runAgent('image',{prompt,referenceImages:[original,reference],direction:result.direction,size:result.size})).src,original);
  assert.equal(requests.length,2);
  const edit = requests[1];
  assert.equal(edit.url,'https://api.openai.com/v1/images/edits');
  assert.equal(edit.body.model,'gpt-image-2.6-sunburst');
  assert.equal(edit.body.n,1);
  assert.equal(edit.body.quality,'xhigh');
  assert.equal(edit.body.complexity,'high');
  assert.equal(edit.body.size,plan.size);
  assert(edit.body.prompt.startsWith(prompt));
  assert(edit.body.prompt.endsWith(plan.direction));
  assert.deepEqual(edit.body.images,[{image_url:original},{image_url:reference}]);
});

test('briefing sem catálogo, sem referência ou marca opera normalmente; erros de saída não geram uma imagem',async () => {
  let payload = {...plan,size:'auto'};
  const agents = createCloudAgents({credential,structured:({content})=>{
    assert.deepEqual(content[0].content.map(p=>p.type),['input_text']);
    assert.deepEqual(JSON.parse(content[0].content[0].text).brand,{});
    return payload;
  }});
  assert.equal((await agents.runAgent('art-direction',{prompt:'Uma ilustração só em tinta preta.'})).size,'auto');
  payload={...plan,size:'1080 × 1920'};
  assert.equal((await agents.runAgent('art-direction',{prompt:'Uma arte em 9:16.'})).size,'1152x2048');
  for (const change of [{direction:' '},{direction:'a'.repeat(5001)},{title:' '},{size:'50000x50000'}]) {
    payload={...plan,...change};
    await assert.rejects(agents.runAgent('art-direction',{prompt:'Uma peça editorial.'}),{status:502});
  }
});

test('direção de arte de uma publicação pode ser executada pelo seu único responsável', async () => {
  const agents = createCloudAgents({credential,structured:({policies,content})=>{
    assert.match(policies,/agente responsável Social Media/);
    assert.doesNotMatch(policies,/Você é o agente Design/);
    assert.equal(JSON.parse(content[0].content[0].text).agent,'Social Media');
    return plan;
  }});
  const result = await agents.runAgent('art-direction',{prompt:'Crie a fotografia da capa editorial.',agent:'Social Media'});
  assert.equal(result.agent,'Social Media');
  assert.equal(result.reasoningEffort,'max');
});

test('refuta entradas inválidas e cancelamentos antes de qualquer chamada à OpenAI',async t => {
  const http = t.mock.method(globalThis,'fetch',()=>assert.fail('não deve haver chamada externa'));
  const agents = createCloudAgents({credential});
  for (const extra of [{editing:true},{editing:'sim'},{referenceImages:['https://store.test/image']},{brand:[]},{previousPrompt:'x'.repeat(32001)}]) {
    await assert.rejects(agents.runAgent('art-direction',{prompt:'Edite.',...extra}),{status:400});
  }
  for (const extra of [{direction:'x'.repeat(5001)},{size:'1537x1024'},{size:'1024x256'},{size:'3840x3840'}]) {
    await assert.rejects(agents.runAgent('image',{prompt:'Edite.',...extra}),{status:400});
  }
  await assert.rejects(agents.runAgent('art-direction',{prompt:'teste'},AbortSignal.abort()),{status:499});
  assert.equal(http.mock.callCount(),0);
});

test('um briefing no limite continua íntegro no pedido ao modelo de imagem',async t => {
  const prompt = 'x'.repeat(32000);
  let forwarded;
  t.mock.method(globalThis,'fetch',async (url,options) => {
    assert.equal(url,'https://api.openai.com/v1/images/generations');
    forwarded=JSON.parse(options.body);
    return Response.json({data:[{b64_json:webp}]});
  });
  const agents=createCloudAgents({credential});
  await agents.runAgent('image',{prompt,direction:plan.direction,size:'1920x720'});
  assert.equal(forwarded.prompt,prompt);
  assert.equal(forwarded.quality,'xhigh');
  assert.equal(forwarded.size,'1920x720');
  assert.equal(forwarded.images,undefined);
});

test('Design prioritiza o nível máximo e explica indisponibilidade sem trocar para outro modelo', async t => {
  const http = t.mock.method(globalThis,'fetch',async (url, options) => {
    assert.equal(url,'https://api.openai.com/v1/responses');
    const {model,reasoning} = JSON.parse(options.body);
    assert.equal(model,'gpt-6.2-astra');
    assert.deepEqual(reasoning,{effort:'max'});
    return Response.json({error:{code:'model_access_denied'}},{status:403});
  });
  await assert.rejects(createCloudAgents({credential}).runAgent('art-direction',{prompt:'Fotografe o linho.'}),{status:503});
  assert.equal(http.mock.callCount(),1);
});

test('a rota de direção exige sessão do Órbita tanto na rota pública como na reescrita',async () => {
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  assert(config.rewrites.some(r=>r.source==='/api/art-direction' && r.destination==='/api/orbita?route=art-direction'));
  const saved=process.env.DATABASE_URL;
  process.env.DATABASE_URL='postgresql://fixture:test@127.0.0.1:1/test';
  try {
    const {default:handler}=await import('../api/orbita.mjs?art-direction-test');
    for (const url of ['/api/art-direction','/api/orbita?route=art-direction']) {
      const res={setHeader(){},end(){}};
      await handler({url,method:'POST',headers:{host:'example.com',origin:'https://example.com'},body:{prompt:'Teste.'}},res);
      assert.equal(res.statusCode,401);
    }
  } finally {
    if (saved===undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL=saved;
  }
});
