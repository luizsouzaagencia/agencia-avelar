import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCloudAgents} from '../lib/cloud-agents.mjs';

const credential = () => ({token:'visual-review-fixture'});
const image = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==';
const original = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZgAAAABJRU5ErkJggg==';
const input = {prompt:'Fotografia de um sofá com uma planta ao lado.',direction:'Luz lateral e foco no tecido.',image};
const issue = {status:'needs_changes',observations:'O pé dianteiro esquerdo do sofá flutua sobre o tapete.',adjustments:['Reconstruir o apoio do pé e sua sombra de contato.']};

test('o Revisor recebe os pixels produzidos, o pedido e a direção real para emitir um parecer separado da geração',async t => {
  const provider = t.mock.method(globalThis,'fetch',async (url,options) => {
    assert.equal(url,'https://api.openai.com/v1/responses');
    const body = JSON.parse(options.body);
    assert.equal(body.store,false);
    assert.equal(body.model,'gpt-6.2-astra');
    assert.deepEqual(body.reasoning,{effort:'max'});
    assert.equal(body.max_output_tokens,25000);
    assert.equal(body.text.format.type,'json_schema');
    assert.equal(body.text.format.strict,true);
    assert.deepEqual(body.input,[{role:'user',content:[
      {type:'input_text',text:JSON.stringify({pedido:input.prompt,direcaoDeArte:input.direction})},
      {type:'input_image',image_url:image,detail:'high'}
    ]}]);
    return Response.json({status:'completed',model:'gpt-6.2-astra',output:[
      {type:'message',content:[{type:'output_text',text:JSON.stringify(issue)}]}
    ]});
  });
  const result = await createCloudAgents({credential}).runAgent('image-review',input);
  assert.deepEqual(result,{...issue,model:'gpt-6.2-astra',reasoningEffort:'max'});
  assert.equal(provider.mock.callCount(),1);
});

test('não avalia um endereço externo, imagem ausente ou um briefing inválido', async t => {
  const provider = t.mock.method(globalThis,'fetch');
  const agents = createCloudAgents({credential});
  for (const overrides of [{image:'https://example.org/photo.webp'},{image:''},{direction:' '},{prompt:' '},{image:'data:image/webp;base64,iVBORw0KGgo='},
      {originalImage:'https://example.org/original.png'},{originalImage:''},{originalImage:'data:image/webp;base64,iVBORw0KGgo='}]) {
    await assert.rejects(agents.runAgent('image-review',{...input,...overrides}),{status:400});
  }
  await assert.rejects(agents.runAgent('image-review',input,AbortSignal.abort()),{status:499});
  assert.equal(provider.mock.callCount(),0);
});

test('em edições, envia a imagem original e a versão gerada com papéis e ordem explícitos', async t => {
  const edit = {...input,prompt:'Troque o estofado para verde mantendo a planta e o ângulo.',originalImage:original};
  const provider = t.mock.method(globalThis,'fetch',async (url,options) => {
    assert.equal(url,'https://api.openai.com/v1/responses');
    const body = JSON.parse(options.body);
    assert.deepEqual(body.input,[{role:'user',content:[
      {type:'input_text',text:JSON.stringify({pedido:edit.prompt,direcaoDeArte:edit.direction})},
      {type:'input_text',text:'Imagem 1 — original, antes da edição.'},
      {type:'input_image',image_url:original,detail:'high'},
      {type:'input_text',text:'Imagem 2 — resultado da edição, a ser avaliado.'},
      {type:'input_image',image_url:image,detail:'high'}
    ]}]);
    assert.match(body.instructions,/preservar/);
    return Response.json({status:'completed',model:'gpt-6.2-astra',output:[{type:'message',
      content:[{type:'output_text',text:JSON.stringify(issue)}]}]});
  });
  const agents = createCloudAgents({credential});
  assert.deepEqual(await agents.runAgent('image-review',edit),{...issue,model:'gpt-6.2-astra',reasoningEffort:'max'});
  assert.equal(provider.mock.callCount(),1);
});

test('o parecer não pode sugerir entrega pronta com falhas pendentes, nem pedir ajustes sem registrá-los', async () => {
  let output;
  const agents = createCloudAgents({credential,structured:async () => output});
  for (output of [{...issue,status:'ready'},{...issue,adjustments:[]},{...issue,observations:''},null]) {
    await assert.rejects(agents.runAgent('image-review',input),{status:502});
  }
  output = {status:'ready',observations:'A luz lateral modela o braço e o vaso.',adjustments:[]};
  assert.deepEqual(await agents.runAgent('image-review',input),{...output,model:'gpt-6.2-astra',reasoningEffort:'max'});
});

test('a revisão usa a rota de produção autenticada',async () => {
  const config = JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  assert(config.rewrites.some(route => route.source === '/api/image-review' && route.destination === '/api/orbita?route=image-review'));
  const original = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://fixture:test@127.0.0.1:1/test';
  try {
    const {default:handler} = await import('../api/orbita.mjs?visual-review-test');
    const res = {setHeader(){},end(){}};
    await handler({method:'POST',url:'/api/image-review',headers:{origin:'https://studio.test',host:'studio.test'},body:input},res);
    assert.equal(res.statusCode,401);
  } finally {
    if (original === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = original;
  }
});

test('uma nova tomada compara a referência de campanha e a entrega sem tratá-las como antes/depois',async t=>{
  const emitted=[];
  t.mock.method(globalThis,'fetch',async (_url,options)=>{
    emitted.push(JSON.parse(options.body));
    return Response.json({status:'completed',model:'gpt-6.2-astra',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(issue)}]}]});
  });
  const agents=createCloudAgents({credential});
  for (const editing of [false,true]) {
    const req={...input,campaignReferenceImage:original};
    const previous='data:image/jpeg;base64,/9j/2Q==';
    if (editing) req.originalImage=previous;
    await agents.runAgent('image-review',req);
    const {instructions,input:parts}=emitted.at(-1);
    const entries=parts[0].content;
    assert.deepEqual(entries.filter(i=>i.type==='input_image').map(i=>[i.image_url,i.detail]),
      (editing?[previous,original,image]:[original,image]).map(pic=>[pic,'high']));
    const labels=entries.filter(i=>i.type==='input_text').slice(1).map(i=>i.text);
    if(editing) assert.match(labels.shift(),/original, antes da edição/);
    assert.match(labels[0],/referência de continuidade da campanha/);
    assert.match(labels[1],editing?/resultado da edição/:/nova fotografia da campanha/);
    assert.match(instructions,/costuras/);
    assert.match(instructions,/recorte pedidos/);
    assert.match(instructions,/evidências visuais concretas/);
  }
  for(const value of ['',image.replace('webp','png'),'https://example.test/campanha.webp']){
    await assert.rejects(agents.runAgent('image-review',{...input,campaignReferenceImage:value}),{status:400});
  }
  assert.equal(emitted.length,2);
});
