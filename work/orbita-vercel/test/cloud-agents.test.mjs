import test from 'node:test';
import assert from 'node:assert/strict';
import {createCloudAgents} from '../lib/cloud-agents.mjs';

const identity = () => ({token:'fixture'});
const brand = {name:'Casa Lua',tagline:'Peças para a mesa'};
const products = [{id:'duna',name:'Prato Duna',price:99},{id:'brisa',name:'Caneca Brisa',price:65}];
const briefing = {request:'Carrossel da coleção de mesa, sem preços.',brand,
  drafts:[{kind:'instagram',title:'Carrossel',priceVisible:false,products,
    slides:[{title:'Nossa coleção'},{title:'Prato Duna',productId:'duna'}]}],
  attachments:[{name:'voz.md',text:'Use português brasileiro.'}]};
const edits = {edits:[{index:0,headline:'Mesa posta',body:'Cerâmica para sua casa.',cta:'Ver coleção',
  slides:[{title:'Mesa posta',body:'Conheça a seleção.',productId:''},{title:'Prato Duna',body:'Do catálogo.',productId:'duna'}]}]};
const designs = {designs:[{index:0,layout:'editorial',position:'direita',reason:'O briefing pede uma capa com respiro.'}]};

test('banner de tipografia devolve decisões que podem ser aplicadas à peça', async () => {
  const art = {
    index:0,layout:'editorial',position:'centro',reason:'O título ocupa o centro em escala editorial.',
    bannerTreatment:'type-led',bannerPalette:'ivory-graphite',bannerCta:'outline',bannerEmphasis:'do dia'
  };
  const draft = {kind:'store',format:'banner',title:'Banner da loja',heading:'Linho à luz do dia',copy:'',cta:'Ver coleção',products:[]};
  const data = {request:'Crie um banner tipográfico, com fundo marfim e letras grafite.',drafts:[draft],agent:'Design'};
  const agents = createCloudAgents({credential:()=>({token:'fixture'}),structured:({schema})=>{
    assert.ok(schema.properties.designs.items.properties.bannerTreatment.enum.includes('type-led'));
    return {designs:[art]};
  }});
  assert.deepEqual((await agents.runAgent('design',data)).designs,[art]);
  const invalid = createCloudAgents({credential:()=>({token:'fixture'}),structured:()=>({
    designs:[{...art,bannerPalette:'cor inválida'}]
  })});
  await assert.rejects(invalid.runAgent('design',data),{status:502});
});

test('Design exige direção para criar uma ilustração e aceita reutilizar a arte numa revisão', async () => {
  const plan={index:0,layout:'editorial',position:'esquerda',reason:'A ilustração ocupa o lado direito.',
    bannerTreatment:'art-led',bannerPalette:'ivory-graphite',bannerCta:'outline',
    bannerArtworkBrief:'Desenho dos fios em monotipia azul sobre o fundo marfim.'};
  const draft={kind:'store',format:'banner',title:'Banner da loja',heading:'Linho à luz do dia',copy:'',cta:'Ver coleção',products:[]};
  const data={request:'Ilustre a trama dos fios, sem fotografia.',drafts:[draft],agent:'Design'};
  const agents=createCloudAgents({credential:identity,structured:({schema})=>{
    const item=schema.properties.designs.items;
    assert.ok(item.properties.bannerTreatment.enum.includes('art-led'));
    assert.ok(item.required.includes('bannerArtworkBrief'));
    return {designs:[plan]};
  }});
  assert.deepEqual((await agents.runAgent('design',data)).designs,[plan]);
  plan.bannerArtworkBrief=null;
  await assert.rejects(agents.runAgent('design',data),{status:502});
  const revision=await agents.runAgent('design',{...data,drafts:[{...draft,hasBannerArtwork:true}]});
  assert.equal(revision.designs[0].bannerTreatment,'art-led');
  assert.equal(revision.designs[0].bannerArtworkBrief,undefined);
});
const question='Quais orientações as plataformas têm para imagens de produto?';
const evidence = {url:'https://support.google.com/merchants/answer/6324350',title:'Imagem do produto',excerpts:['O atributo image_link indica a imagem principal de um produto.']};
const synthesis = {answer:'O atributo image_link informa a imagem principal [1].',sources:[{url:evidence.url,title:'Título do modelo'}]};
const status = value => e => e.status === value;

function structuredResponse(payload) {
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(payload)}]}]});
}

test('disponibilidade, ações autorizadas e cancelamento antes de acionar o provedor',async () => {
  let calls=0;
  const disabled=createCloudAgents({credential:()=>null,structured:()=>calls++});
  assert.equal((await disabled.agentStatus()).ready,false);
  await assert.rejects(disabled.runAgent('compose',briefing),status(503));
  await assert.rejects(disabled.runAgent('destroy',briefing),status(400));
  const active=createCloudAgents({credential:identity,structured:()=>calls++});
  assert.deepEqual(await active.agentStatus(),{ready:true,provider:'openai',model:'gpt-6.2-astra',
    reasoningEffort:'max',specialists:true,singleAgent:true,message:'Orquestrador conectado.'});
  await assert.rejects(active.runAgent('compose',briefing,AbortSignal.abort()),status(499));
  await assert.rejects(active.runAgent('compose',{request:'x',drafts:[]}),status(400));
  assert.equal(calls,0);
});

test('Copy e Design usam REST Responses, JSON estrito e a identidade escolhida, e preservam o contrato local',async t => {
  const seen=[];
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');
    const headers=new Headers(opts.headers);
    assert.equal(headers.get('Authorization'),'Bearer fixture');
    assert.equal(headers.get('ai-gateway-auth-method'),null);
    const body=JSON.parse(opts.body);
    assert.equal(body.model,'gpt-6.2-astra');
    assert.deepEqual(body.reasoning,{effort:'max'});
    assert.equal(body.max_output_tokens,25000);
    assert.equal(body.store,false);
    assert.equal(body.text.format.strict,true);
    assert.equal(body.tools,undefined);
    const input=JSON.parse(body.input);
    assert.deepEqual(input.attachments,briefing.attachments);
    assert.equal(input.drafts[0].products[0].price,undefined);
    seen.push(body.text.format.name);
    return structuredResponse(body.text.format.name==='compose' ? edits : designs);
  });
  const {runAgent}=createCloudAgents({credential:identity});
  const copy=await runAgent('compose',briefing);
  assert.deepEqual(copy.edits,edits.edits);
  assert.equal(copy.reasoningEffort,'max');
  assert.deepEqual((await runAgent('design',briefing)).designs,designs.designs);
  assert.deepEqual(seen,['compose','design']);
});

test('falhas do modelo não são aprovadas como peças',async () => {
  const wrong=structuredClone(edits);
  wrong.edits[0].slides[1].productId='brisa';
  await assert.rejects(createCloudAgents({credential:identity,structured:()=>wrong}).runAgent('compose',briefing),status(502));
  await assert.rejects(createCloudAgents({credential:identity,structured:()=>({designs:[{...designs.designs[0],layout:'indefinido'}]})}).runAgent('design',briefing),status(502));
});

test('texto e layout de uma peça permanecem sob o mesmo agente quando o cliente informa o responsável', async () => {
  const seen = [];
  const {runAgent} = createCloudAgents({credential:identity,structured:({name,data,policies})=>{
    assert.equal(data.agent,'Social Media');
    assert.match(policies,/agente responsável Social Media/);
    seen.push(name);
    return name === 'compose' ? edits : designs;
  }});
  for (const action of ['compose','design']) {
    assert.equal((await runAgent(action,{...briefing,agent:'Social Media'})).agent,'Social Media');
  }
  assert.deepEqual(seen,['compose','design']);
  await assert.rejects(runAgent('compose',{...briefing,agent:'Oráculo'}),status(400));
});

test('erros externos permanecem distinguíveis de erros de login da loja',async t => {
  let remote=401;
  t.mock.method(globalThis,'fetch',async ()=>new Response(null,{status:remote}));
  const {runAgent}=createCloudAgents({credential:identity});
  for (const [provider,exposed] of [[401,503],[403,503],[404,503],[402,402],[429,429],[504,504],[500,502]]) {
    remote=provider;
    await assert.rejects(runAgent('compose',briefing),status(exposed));
  }
});

test('diagnóstico registra somente operação, HTTP e código público do erro OpenAI',async t => {
  const cases = [
    [404,'model_not_found',503,'model_access'],
    [403,'model_access_denied',503,'model_access'],
    [401,'invalid_api_key',503,'authentication_error'],
    [429,'insufficient_quota',402,'insufficient_quota'],
    [429,'rate_limit_exceeded',429,'rate_limit_exceeded'],
    [404,'private-vendor-code',503,'not_found'],
    [403,'unsupported_country_region_territory',503,'forbidden'],
    [504,'server_timeout',504,'provider_timeout'],
    [500,'private-vendor-code',502,'provider_error'],
  ];
  const seen=[];
  t.mock.method(console,'warn',(name,fields)=>seen.push([name,fields]));
  let current;
  t.mock.method(globalThis,'fetch',async ()=>Response.json({error:{
    code:current[1],message:'PRIVATE-BRIEF-OR-TOKEN'
  }},{status:current[0]}));
  for (current of cases) {
    const agents=createCloudAgents({credential:identity});
    await assert.rejects(agents.runAgent('compose',briefing),status(current[2]));
    assert.deepEqual(seen.at(-1),['orbita.openai.failed',{operation:'compose',status:current[0],code:current[3]}]);
  }
  assert(!JSON.stringify(seen).includes('PRIVATE-BRIEF-OR-TOKEN'));
});

function publicSearchResponse({sources=[], actions, annotations, text=evidence.excerpts[0], callStatus='completed', omitCall=false}) {
  const searchActions = actions ?? [{type:'search',query:question,sources:sources.map(url=>({type:'url',url}))}];
  const calls = searchActions.map((action,index)=>({type:'web_search_call',id:'ws_public_'+index,status:callStatus,action}));
  const cited = annotations ?? [{type:'url_citation',url:evidence.url,title:evidence.title,start_index:0,end_index:text.length}];
  const message = {type:'message',status:'completed',role:'assistant',content:[{type:'output_text',text,annotations:cited}]};
  return Response.json({status:'completed',output:omitCall ? [message] : [...calls,message]});
}

test('Oráculo exige web_search concluída e sintetiza o parágrafo anotado de uma fonte consultada',async t => {
  const urls=[];
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');
    const headers=new Headers(opts.headers);
    assert.equal(headers.get('Authorization'),'Bearer fixture');
    assert.equal(headers.get('ai-gateway-auth-method'),null);
    const body=JSON.parse(opts.body);
    urls.push(url);
    assert.equal(body.model,'gpt-6.2-astra');
    assert.deepEqual(body.reasoning,{effort:'max'});
    assert.equal(body.max_output_tokens,25000);
    if (urls.length===1) {
      assert.deepEqual(body.tools,[{type:'web_search'}]);
      assert.equal(body.tool_choice,'required');
      assert.equal(body.max_tool_calls,3);
      assert.deepEqual(body.include,['web_search_call.action.sources']);
      const note='Texto introdutório sem fonte.';
      const excerpt=evidence.excerpts[0];
      const text=note+'\n\n'+excerpt;
      const start=text.indexOf(excerpt);
      return publicSearchResponse({
        text,sources:[evidence.url,'https://example.org/result-only'],
        annotations:[{type:'url_citation',url:evidence.url,title:evidence.title,start_index:start,end_index:text.length}]
      });
    }
    assert.equal(body.text.format.name,'research');
    assert.deepEqual(JSON.parse(body.input),{question,pages:[{url:evidence.url,title:evidence.title,excerpt:evidence.excerpts[0]}]});
    return structuredResponse(synthesis);
  });
  const {runAgent}=createCloudAgents({credential:identity});
  const result=await runAgent('research',{question});
  assert.deepEqual(result.sources,[{url:evidence.url,title:evidence.title}]);
  assert.equal(result.answer,synthesis.answer);
  assert.equal(result.reasoningEffort,'max');
  assert.equal(urls.length,2);
});

test('Oráculo conserva as três citações nativas quando abrir uma página fornece só a URL daquela ação',async t => {
  const pages=[
    {url:'https://www.w3.org/WAI/tutorials/images/informative/',title:'Informative Images',excerpt:'Descreva a informação visual.'},
    {url:'https://www.w3.org/WAI/tutorials/images/decorative/',title:'Decorative Images',excerpt:'Deixe o texto alternativo vazio no ornamento.'},
    {url:'https://www.w3.org/WAI/tutorials/images/functional/',title:'Functional Images',excerpt:'Descreva a função do controle.'}
  ];
  const lines=pages.map(({url,excerpt})=>excerpt+' [W3C]('+url+')');
  const text=lines.join('\n')+'\nURL presente apenas no texto: https://example.org/sem-citacao';
  const annotations=pages.map(({url,title},index)=>({
    type:'url_citation',url,title,start_index:text.indexOf('[W3C]('+url+')'),end_index:text.indexOf(lines[index])+lines[index].length
  }));
  const open={type:'open_page',url:pages[0].url};
  const search={type:'search',sources:[{type:'url',url:pages[0].url}]};
  const sources=pages.map(({url,title})=>({url,title}));
  const researchQuestion='Como escrever o texto alternativo para imagens informativas, decorativas e funcionais?';
  for (const [name,actions] of [['somente open_page',[open]],['search e open_page',[search,open]]]) {
    await t.test(name,async sub=>{
      const inputs=[];
      sub.mock.method(globalThis,'fetch',async (_url,opts)=>{
        const request=JSON.parse(opts.body);
        if (request.tools) return publicSearchResponse({actions,annotations,text});
        inputs.push(JSON.parse(request.input));
        return structuredResponse({answer:'Informativa [1]. Decorativa [2]. Funcional [3].',sources});
      });
      const result=await createCloudAgents({credential:identity}).runAgent('research',{question:researchQuestion});
      assert.deepEqual(inputs,[{question:researchQuestion,pages}]);
      assert.deepEqual(result.sources,sources);
    });
  }
});

test('Oráculo não sintetiza sem busca concluída, anotação e correspondência com as fontes da ferramenta',async t => {
  const scenarios=[
    {sources:[evidence.url],omitCall:true},
    {sources:[evidence.url],callStatus:'in_progress'},
    {sources:['https://example.org/outra-fonte']},
    {sources:[evidence.url],annotations:[]},
  ];
  let calls=0;
  let current;
  t.mock.method(globalThis,'fetch',async ()=>{calls++;return publicSearchResponse(current);});
  for(current of scenarios) {
    const before=calls;
    const {runAgent}=createCloudAgents({credential:identity});
    await assert.rejects(runAgent('research',{question}),status(502));
    assert.equal(calls-before,1,'Não fazer segunda chamada sem evidência válida');
  }
});

test('Oráculo rejeita mistura de catálogo, fontes fictícias, citações fora da lista, sem citações e ausência de evidência',async () => {
  let searched=0,synthesized=0,response=synthesis;
  const {runAgent}=createCloudAgents({credential:identity,search:()=>{searched++;return [evidence];},structured:()=>{synthesized++;return response;}});
  await assert.rejects(runAgent('research',{question,drafts:briefing.drafts}),status(400));
  assert.equal(searched,0);
  for (const bad of [
    {...synthesis,sources:[{url:'https://example.com/',title:'Não consultado'}]},
    {...synthesis,answer:'Segundo a fonte [2].'}, {...synthesis,answer:'A busca diz que sim.'},
    {...synthesis,answer:'Veja https://example.com [1].'}
  ]) {
    response=bad;
    await assert.rejects(runAgent('research',{question}),status(502));
  }
  assert.equal(synthesized,4);
  await assert.rejects(createCloudAgents({credential:identity,search:()=>[{}, {...evidence,excerpts:[]}],structured:()=>assert.fail('Sem evidência não pode haver síntese.')}).runAgent('research',{question}),status(502));
});

test('Copy e Design mantêm Astra e deixam claro quando o modelo está indisponível',async t => {
  t.mock.method(console,'warn',()=>{});
  const reached=[];
  let allowPrimary=false;
  const agents=createCloudAgents({
    credential:identity,
    structured:({model,name})=>{
      reached.push(model);
      if (!allowPrimary) throw Object.assign(new Error(),{
        statusCode:403,providerDetail:{code:'model_access_denied',type:'permission_error',message:'Acesso ao modelo negado.'}
      });
      return name==='compose' ? edits : designs;
    }
  });
  assert.equal((await agents.agentStatus()).model,'gpt-6.2-astra');
  await assert.rejects(agents.runAgent('compose',briefing),status(503));
  await assert.rejects(agents.runAgent('design',briefing),status(503));
  allowPrimary=true;
  assert.equal((await agents.runAgent('compose',briefing)).model,'gpt-6.2-astra');
  assert.deepEqual(reached,['gpt-6.2-astra','gpt-6.2-astra','gpt-6.2-astra']);
  for (const [http,code] of [[402,'insufficient_credits'],[429,'insufficient_quota'],[429,'rate_limit_exceeded'],
    [403,'unsupported_country_region_territory'],[403,'permission_denied'],[401,'invalid_api_key'],
    [404,'not_found'],[429,'model_not_found'],[500,'model_access_denied']]) {
    const calls=[];
    const agents=createCloudAgents({credential:identity,structured:({model})=>{
      calls.push(model);
      throw Object.assign(new Error(),{statusCode:http,providerDetail:{code,type:'api_error',message:'Example error'}});
    }});
    await assert.rejects(agents.runAgent('compose',briefing));
    assert.deepEqual(calls,['gpt-6.2-astra'],http+' '+code);
  }
});

test('Oráculo sinaliza indisponibilidade de Astra na busca ou na síntese',async t => {
  t.mock.method(console,'warn',()=>{});
  for (const denied of ['search','structured']) {
    const calls=[];
    const invoke=(stage,model,result)=>{
      calls.push([stage,model]);
      if (stage===denied && model==='gpt-6.2-astra') throw Object.assign(new Error(),{
        statusCode:404,providerDetail:{code:'model_not_found',type:'invalid_request_error',message:'Modelo não encontrado.'}
      });
      return result;
    };
    const agents=createCloudAgents({
      credential:identity, search:({model})=>invoke('search',model,[evidence]),
      structured:({model})=>invoke('structured',model,synthesis)
    });
    await assert.rejects(agents.runAgent('research',{question}),status(503));
    assert.deepEqual(calls,denied==='search' ? [
      ['search','gpt-6.2-astra']
    ] : [
      ['search','gpt-6.2-astra'],['structured','gpt-6.2-astra']
    ]);
  }
});

test('Copy e Design recebem banner institucional sem catálogo e preservam a identificação de formato',async () => {
  const raw={request:'quero criar uma banner para uma loja de roupa extremamente profissional.',
    brand:{},drafts:[{kind:'store',format:'banner',title:'Banner da loja',target:'Página inicial',
      products:[],productIds:[],slides:[]}]};
  const visited=[];
  const agents=createCloudAgents({credential:identity,structured:({name,data})=>{
    assert.equal(data.drafts[0].format,'banner');
    assert.deepEqual(data.drafts[0].products,[]);
    visited.push(name);
    return name==='compose' ? {edits:[{index:0,headline:'Vista seu momento',body:'Um novo olhar para o seu estilo.',cta:'Explore',slides:[]}]} :
      {designs:[{index:0,layout:'editorial',position:'centro',reason:'A composição tipográfica valoriza o briefing de moda.'}]};
  }});
  assert.equal((await agents.runAgent('compose',raw)).edits.length,1);
  assert.equal((await agents.runAgent('design',raw)).designs.length,1);
  assert.deepEqual(visited,['compose','design']);
});

test('Carrossel editorial usa slides sem SKU e rejeita um produto inventado',async () => {
  const raw={request:'Crie 3 slides sobre estilo pessoal para o Instagram.',
    brand:{},drafts:[{kind:'instagram',title:'Carrossel editorial',products:[],slides:[{},{},{}]}]};
  const payload={edits:[{index:0,headline:'Seu estilo',body:'Ideias para compor o visual.',cta:'Salve para consultar',
    slides:Array.from({length:3},(_,i)=>({title:'Ideia '+(i+1),body:'Experimente novas combinações.',productId:''}))}]};
  const agents=createCloudAgents({credential:identity,structured:()=>payload});
  assert.equal((await agents.runAgent('compose',raw)).edits[0].slides.length,3);
  payload.edits[0].slides[1].productId='produto-inventado';
  await assert.rejects(agents.runAgent('compose',raw),status(502));
});
