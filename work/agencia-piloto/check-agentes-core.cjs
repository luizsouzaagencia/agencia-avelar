'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
global.window = globalThis;
require('./engine.js');
require('./run-tasks.js');

function catalog() {
  return {
    name:'Casa Senda', tone:'Acolhedor e direto', tagline:'Feito para a sua mesa.',
    products:[
      {id:'CB-1',name:'Caneca Brisa',collection:'Mesa Natural',price:79.90,stock:22,description:'Caneca de cerâmica com esmalte verde sálvia.'},
      {id:'PD-2',name:'Prato Duna',collection:'Mesa Natural',price:98,stock:12,description:'Prato artesanal de tom areia.'},
      {id:'VT-3',name:'Vaso Terra',collection:'Mesa Natural',price:149,stock:0,description:'Vaso de cerâmica terracota.'},
      {id:'TL-4',name:'Toalha Linho',collection:'Tecidos',price:null,stock:null,description:'Toalha de linho cru.'},
    ],
  };
}
const run = (request, options = {}) => AgencyTasks.execute({request,catalog:catalog(),...options});
const doc = (name,text) => ({type:'text',name,text});
const rewrite = (fn) => ({drafts}) => drafts.map(d => ({...d,...fn(d)}));
const failedAt = (agent, pattern) => error => {
  assert.match(error.message,pattern);
  assert.equal(error.run.tasks.find(t => t.agent === agent)?.state,'failed');
  assert.deepEqual(error.run.drafts,[]);
  return true;
};

test('Orquestrador distribui duas peças e emite snapshots independentes', async () => {
  const events = [];
  const r = await run('Pode criar uma vitrine e um carrossel dos produtos em estoque de Mesa Natural?',{onStep:s => events.push(s)});
  assert.deepEqual(r.drafts.map(d => d.kind),['store','instagram']);
  assert.deepEqual(r.tasks.map(t => t.agent),['Orquestrador','Pesquisa','Marca','Copy','Design','Social Media','Revisor']);
  assert(r.tasks.every(t => t.state === 'done' && t.output && t.finishedAt >= t.startedAt));
  assert.equal(events.length,2*r.tasks.length);
  assert.equal(events[0].tasks[0].state,'running');
  assert.equal(events.at(-1).tasks.at(-1).state,'done');
  assert(r.drafts.every(d => d.productIds.join() === 'CB-1,PD-2'));
});
test('Orquestrador respeita exclusões de canal e preserva o escopo da loja', async () => {
  assert.deepEqual((await run('Crie uma vitrine sem alterar o Instagram')).drafts.map(d=>d.kind),['store']);
  assert.deepEqual((await run('Monte um carrossel sem mexer na loja')).drafts.map(d=>d.kind),['instagram']);
  for (const request of ['Olá, tudo bem?', 'Crie uma campanha de X1 para a loja', 'Qual a previsão do tempo?']) {
    const r = await run(request); assert.deepEqual(r.tasks,[]); assert.deepEqual(r.drafts,[]);
  }
});
test('Pesquisa consulta pelo nome e por SKU sem gerar peças', async () => {
  for (const q of ['Tem Caneca Brisa?', 'Qual o preço do SKU CB-1?']) {
    const result=await run(q);
    assert.match(result.summary,/Caneca Brisa.*79,90.*22 em estoque/);
    assert.doesNotMatch(result.summary,/Prato Duna/);
    assert.deepEqual(result.tasks.map(t => t.agent),['Pesquisa']);
    assert.equal(result.drafts.length,0);
  }
  assert.match((await run('O Vaso Terra ainda está disponível?')).summary,/Vaso Terra.*esgotado/);
});
test('Pesquisa distingue esgotados, disponíveis e estoque desconhecido por coleção', async () => {
  const empty=await run('Quantos produtos sem estoque há na coleção Mesa Natural?');
  assert.match(empty.summary,/^1 produto\.\nVaso Terra/);assert.doesNotMatch(empty.summary,/Caneca Brisa/);
  const both=await run('Quais são os produtos disponíveis e os esgotados de Mesa Natural?');
  assert.match(both.summary,/Caneca Brisa/);assert.match(both.summary,/Vaso Terra/);assert.doesNotMatch(both.summary,/Toalha/);
  const unknown=await run('Qual o preço e o estoque da Toalha Linho?');
  assert.match(unknown.summary,/preço indisponível.*estoque indisponível/);
});
test('Pesquisa não substitui SKUs inexistentes nem mistura a coleção com o SKU do briefing', async () => {
  const missing=await run('Qual o preço do SKU ZZ-9?');
  assert.match(missing.summary,/Não encontrei.*ZZ-9/);assert.doesNotMatch(missing.summary,/Caneca/);
  await assert.rejects(run('Crie uma vitrine da coleção Mesa Natural.\nProduto: Inexistente'), failedAt('Pesquisa',/Inexistente/));
  await assert.rejects(run('Crie uma página para o SKU ZZ-9'),failedAt('Pesquisa',/ZZ-9/));
  const specific=await run('Crie uma vitrine da coleção Mesa Natural',{attachments:[doc('seleção.csv','sku;título\nPD-2;Edição de mesa')]});
  assert.deepEqual(specific.drafts[0].productIds,['PD-2']);
  assert.match(specific.tasks.find(t=>t.agent==='Pesquisa').output,/seleção\.csv/);
});
test('Pesquisa pede as condições comerciais quando o catálogo não responde',async()=>{
  assert.match((await run('Qual o prazo de entrega da loja?')).summary,/informe as condições/);
});
test('Marca prioriza tom explicitamente definido e campos do pedido sobre os anexos',async()=>{
  const r=await run('Crie uma vitrine.\nTítulo: Edição da casa\nSlogan: Da casa para a mesa.',{attachments:[doc('guia.md','Título: Título do arquivo\nTom: Editorial\nSlogan: Anterior.')]});
  assert.equal(r.drafts[0].heading,'Edição da casa');assert.match(r.drafts[0].copy,/Da casa para a mesa\.\nSeleção da marca:/);
  assert.doesNotMatch(r.drafts[0].copy,/Anterior/);assert.match(r.tasks.find(t=>t.agent==='Marca').output,/Editorial/);
  const seed=await run('Crie uma vitrine');
  assert.match(seed.drafts[0].copy,/Para conhecer de perto/);
});
test('Marca revisa só o tom de uma versão, preserva título e botão e recusa recriar um texto livre no modo local',async()=>{
  const [context]=(await run('Crie uma vitrine')).drafts;
  const next=await run('Aplique o briefing.',{context,attachments:[doc('marca.txt','Tom: editorial')]});
  assert.match(next.drafts[0].copy,/Seleção da marca/);assert.match(context.copy,/Para conhecer de perto/);
  assert.equal(next.drafts[0].heading,context.heading);assert.equal(next.drafts[0].cta,context.cta);
  await assert.rejects(run('Adote um tom editorial',{context:{...context,copy:'Um texto escrito pelo lojista.'}}),failedAt('Marca',/texto livre/));
  const live=await run('Adote um tom editorial',{context,compose:rewrite(()=>({copy:'Seleção editorial da casa.',heading:'Desnecessário',cta:'Mudou'}))});
  assert.equal(live.drafts[0].copy,'Seleção editorial da casa.');assert.equal(live.drafts[0].heading,context.heading);assert.equal(live.drafts[0].cta,context.cta);
});
test('Revisor atribui preços antes e depois do nome e recusa valor de outro SKU',async()=>{
  for (const copy of ['Caneca Brisa por R$ 98,00', 'R$ 98,00 para a Caneca Brisa']) {
    await assert.rejects(run('Crie uma vitrine para Mesa Natural',{compose:rewrite(()=>({copy}))}),failedAt('Revisor',/não confere/));
  }
  const r=await run('Crie uma vitrine',{compose:rewrite(()=>({copy:'R$ 79,90 para a Caneca Brisa. Prato Duna por R$ 98,00.'}))});
  assert.match(r.drafts[0].copy,/79,90/);
});
test('Revisor retém a versão em caso de SKU fora do catálogo e ao cancelar',async()=>{
  const [base]=(await run('Crie uma vitrine')).drafts;
  await assert.rejects(run('Crie uma vitrine',{plan:async()=>({title:'Peça',summary:'Peça',tasks:[],drafts:[{...base,productIds:['ausente']}]})}),failedAt('Revisor',/ausente/));
  await assert.rejects(run('Crie uma vitrine',{signal:AbortSignal.abort()}),{name:'AbortError'});
});
test('Revisor garante bio em até 150 caracteres no modo local e com Copy, sem cortar literal',async()=>{
  const brand=catalog();brand.tagline='a'.repeat(142);
  const local=await run('Crie uma bio para o Instagram',{catalog:brand});assert.equal(local.drafts[0].copy,brand.tagline);
  const auto=await run('Monte um perfil para o Instagram',{compose:rewrite(()=>({copy:'Cerâmica para sua mesa.\n'+'Texto longo '.repeat(30)}))});
  assert(Array.from(auto.drafts[0].copy).length<=150);assert.equal(auto.drafts[0].copy,'Cerâmica para sua mesa.');
  const bio='🌿'.repeat(148)+' é';
  const literal=await run('Crie uma bio para Instagram\nBio: '+bio,{compose:rewrite(()=>({copy:'Uma alternativa.'}))});
  assert.equal(literal.drafts[0].copy,bio);assert.equal(Array.from(bio).length,150);
  await assert.rejects(run('Crie uma bio para Instagram\nBio: '+bio+'!'),failedAt('Revisor',/151 caracteres.*150/));
});
test('Ocultar preços mantém medidas e pontuação originais, inclusive para os cartões exportados',()=>{
  assert.equal(AgencyTasks.hideAmounts('125 cm. Por apenas R$ 217,75.'),'125 cm.');
  assert.equal(AgencyTasks.hideAmounts('Item por R$ 217,75. Próxima peça.'),'Item. Próxima peça.');
  assert.equal(AgencyTasks.hideAmounts('Uma peça... Em 125 cm.'),'Uma peça... Em 125 cm.');
  assert.equal(AgencyTasks.hideAmounts('Por apenas R$ 217,75.'),'');
  assert.equal(AgencyTasks.hideAmounts(null),'');
});
test('Pesquisa bloqueia item do arquivo fora da coleção pedida e mantém o catálogo consultado',async()=>{
  await assert.rejects(run('Monte a vitrine da coleção Mesa Natural',{attachments:[doc('produtos.json','{"produtos":["TL-4"]}')] }),failedAt('Pesquisa',/Toalha Linho.*fora da coleção/));
  const unavailable=await run('Crie uma página para o Vaso Terra se ele estiver disponível.');
  assert.equal(unavailable.drafts.length,0); assert.match(unavailable.summary,/estoque/);
});
test('Revisor cobra evidência para frete, prazo, desconto, garantia e parcelamento',async()=>{
  for (const copy of ['Frete grátis.', 'Entrega em 24 horas.', 'Ganhe 15% de desconto.', 'Em 10x sem juros.', 'Garantia de 2 anos.']) {
    await assert.rejects(run('Crie uma vitrine',{compose:rewrite(()=>({copy}))}),failedAt('Revisor',/condição.*confirmação/i));
  }
  await assert.rejects(run('Crie uma vitrine e não inclua frete grátis.',{compose:rewrite(()=>({copy:'Frete grátis.'}))}),failedAt('Revisor',/confirmação/));
});
test('Revisor distingue valor mínimo do pedido de preço de SKU e exige o limite no anúncio',async()=>{
  const offer='Frete grátis em pedidos acima de R$ 200,00';
  const ok=await run('Monte a vitrine\nOferta: '+offer);
  assert.match(ok.drafts[0].copy,/200,00/);
  await assert.rejects(run('Monte a vitrine',{attachments:[doc('regras.md','Frete: grátis em pedidos acima de R$ 200,00')],compose:rewrite(()=>({copy:'Frete grátis.'}))}),failedAt('Revisor',/confirmação/));
});
test('Um pedido de publicação não simula envio para Instagram',async()=>{
  const r=await run('Quero que publique o carrossel no Instagram');
  assert.equal(r.drafts.length,0);assert.equal(r.tasks.length,0);
});
test('Perfil separa destaques editoriais da bio gerada no caso real do Estúdio Salina e preserva uma bio literal',async()=>{
  const clean='Louças de cerâmica em oliva e areia para o café da manhã de todos os dias.';
  const annotated=clean+'\nDestaques: Mesa Natural | Caneca Brisa | Prato Duna';
  const prompt='Prepare a bio e os destaques do Instagram do Estúdio Salina. Use a foto que anexei como avatar. Sem preços, emojis ou promessas de entrega.';
  const attachments=[{type:'image',name:'perfil.webp',id:'perfil-salina'}];
  for(const generated of [annotated,clean+'\n**Destaques sugeridos:**\n- Mesa Natural\n- Caneca Brisa']){
    const result=await run(prompt,{attachments,compose:rewrite(()=>({copy:generated}))});
    assert.equal(result.drafts[0].copy,clean);
    assert.deepEqual(result.drafts[0].highlights.map(h=>h.title),['Coleções','Como comprar','Entrega e trocas']);
  }
  const literal=await run('Prepare uma bio para Instagram. Use exatamente esta bio: “'+annotated+'”',{compose:rewrite(()=>({copy:annotated}))});
  assert.equal(literal.drafts[0].copy,annotated);
  const genuine=await run(prompt,{attachments,compose:rewrite(()=>({copy:'Confira os destaques para saber como comprar.'}))});
  assert.equal(genuine.drafts[0].copy,'Confira os destaques para saber como comprar.');
});

test('Revalidação • um pedido limitado ao catálogo chega à Pesquisa mesmo quando menciona a web ou o Oráculo',async()=>{
  const research=()=>assert.fail('Nenhuma pergunta deste lote autoriza pesquisa pública');
  for(const request of [
    'Pesquise o preço da Caneca Brisa no catálogo, sem pesquisar na web.',
    'Compare no catálogo os preços de Caneca Brisa e Prato Duna nas publicações.',
    'Oráculo: consulte somente o catálogo. Qual o preço da Caneca Brisa?',
  ]){
    const r=await run(request,{research});
    assert.deepEqual(r.tasks.map(t=>t.agent),['Pesquisa']);
    assert.match(r.summary,/Caneca Brisa.*79,90/);
    assert.equal(r.drafts.length,0);
  }
});
test('Revalidação • o Oráculo recebe somente a pergunta, mantém fontes numeradas e permite repetir uma falha',async()=>{
  const request='Pesquise em fontes públicas como lojas de cerâmica descrevem as peças.';
  const attachments=[doc('margens.csv','produto;margem\nCB-1;32%')];
  const controller=new AbortController();
  const source={title:'Guia de produto',url:'https://museum.org/guide'};
  let calls=0;
  const research=async(args)=>{
    assert.deepEqual(Object.keys(args).sort(),['question','signal']);assert.equal(args.question,request);assert.equal(args.signal,controller.signal);
    if(++calls===1) throw new Error('Consulta indisponível');
    return {answer:'Descreva o acabamento que a foto mostra [1].',sources:[source],model:'modelo de teste'};
  };
  await assert.rejects(run(request,{research,attachments,signal:controller.signal}),failedAt('Oráculo',/indisponível/));
  const recovered=await run(request,{research,attachments,signal:controller.signal});
  assert.equal(calls,2);assert.deepEqual(recovered.tasks.map(t=>t.agent),['Orquestrador','Oráculo']);assert.deepEqual(recovered.sources,[source]);assert.equal(recovered.drafts.length,0);
  for(const response of [{answer:'Sem base.',sources:[]},{answer:'Veja [2].',sources:[source]},{answer:'Veja [1].',sources:[source,source]}]){
    await assert.rejects(run(request,{research:()=>response}),failedAt('Oráculo',/fontes|referência|fonte/));
  }
});
test('Revalidação • Marca substitui a orientação na versão aprovada sem acumular slogans nem modificar o original',async()=>{
  const [v1]=(await run('Crie uma vitrine\nSlogan: Do forno à mesa.\nTom: editorial')).drafts;
  const approved={...v1,version:1,approvedAt:123,brand:catalog()};
  const previous=structuredClone(approved);
  const r=await run('Troque a assinatura da vitrine.\nSlogan: Do nosso ateliê.',{context:approved});
  assert.deepEqual(approved,previous);assert.equal(r.drafts.length,1);
  const v2=r.drafts[0];assert(!v2.copy.includes('Do forno à mesa.'));assert.match(v2.copy,/Do nosso ateliê\./);
  assert.equal(v2.brandGuidance.tagline,'Do nosso ateliê.');assert.equal(v2.brandGuidance.tone,'editorial');
  const [v3]=(await run('Altere apenas o botão.\nCTA: Conhecer as peças',{context:v2})).drafts;
  assert.equal(v3.copy,v2.copy);assert.deepEqual(v3.brandGuidance,v2.brandGuidance);assert.equal(v3.cta,'Conhecer as peças');
});
test('Revalidação • aprovação de layout e foto permanece em revisão textual, inclusive com outro SKU mencionado',async()=>{
  const [v1]=(await run('Crie um carrossel da coleção Mesa Natural com três slides',{attachments:[{type:'image',name:'capa.webp',id:'foto-aprovada'}]})).drafts;
  const context={...v1,version:2,approvedAt:123};
  const r=await run('Encurte a legenda sobre Prato Duna sem mexer na capa.',{context,design:()=>assert.fail('Design da capa deveria ser preservado')});
  const d=r.drafts[0];assert.deepEqual(d.productIds,v1.productIds);assert.deepEqual(d.design,v1.design);assert.equal(d.referenceImageId,'foto-aprovada');assert(d.copy.length<v1.copy.length);
  const next=await run('Use Prato Duna como nova capa, mas preserve o layout.',{context,design:()=>assert.fail('O layout foi bloqueado')});
  assert.equal(next.drafts[0].productIds[0],'PD-2');assert.deepEqual(next.drafts[0].design,v1.design);
  assert.equal(next.drafts[0].referenceImageId,undefined);
});
test('Revalidação • os sete papéis de produção concluem o mesmo briefing e uma falha de Design não entrega peças pela metade',async()=>{
  const text='Crie uma seção de loja e um carrossel de 3 slides dos produtos em estoque da coleção Mesa Natural.';
  const attachments=[doc('briefing.txt','Título: Cerâmica de uso diário\nCTA: Conheça as peças\nTom: direto'),{type:'image',id:'foto-original',name:'editorial.webp'}];
  const compose=rewrite(d=>({heading:'Coleção da loja',copy:'Caneca Brisa e Prato Duna em cerâmica.',cta:'Navegar',slides:d.slides,model:'redação de teste'}));
  const incomplete=await run(text,{attachments,compose,design:()=>[]}).catch(e=>e);
  assert(incomplete instanceof Error);assert.deepEqual(incomplete.run.drafts,[]);
  assert.equal(incomplete.run.tasks.find(t=>t.agent==='Copy').state,'done');assert.equal(incomplete.run.tasks.find(t=>t.agent==='Design').state,'failed');assert.equal(incomplete.run.tasks.find(t=>t.agent==='Revisor').state,'queued');
  const result=await run(text,{attachments,compose,design:({drafts})=>drafts.map(()=>({layout:'editorial',position:'esquerda',reason:'Reserva espaço para o título.',model:'design de teste'}))});
  const social=result.drafts.find(d=>d.kind==='instagram');
  assert.deepEqual(result.tasks.map(t=>t.agent),['Orquestrador','Pesquisa','Marca','Copy','Design','Social Media','Revisor']);assert(result.tasks.every(t=>t.state==='done'));
  assert.equal(social.heading,'Cerâmica de uso diário');assert.equal(social.cta,'Conheça as peças');assert.equal(social.design.position,'esquerda');assert.equal(social.referenceImageId,'foto-original');
  assert.equal(social.slides.length,3);assert(social.slides.every(s=>social.productIds.includes(s.productId)));assert.match(result.tasks.find(t=>t.agent==='Social Media').output,/Conheça as peças/);
});

test('Equipe online usa os especialistas nos papéis ativos e mantém textos literais e verificações locais',async()=>{
  const request='Crie uma seção de loja e um carrossel dos produtos em estoque de Mesa Natural.\nCTA: Conheça as peças';
  const model={model:'gpt-6.2-astra',reasoningEffort:'max'};
  const controller=new AbortController();
  const calls=[];
  const r=await run(request,{
    signal:controller.signal,attachments:[doc('guia.txt','Material da coleção: cerâmica com esmalte fosco.')],
    specialist:({role,request:briefing,evidence,signal})=>{
      assert.equal(signal,controller.signal);
      assert.equal(briefing,request);
      assert(evidence.length<=12000);
      calls.push({role,evidence});
      return {role,answer:'Parecer de '+role,...model};
    },
    compose:rewrite(d=>({heading:d.heading,copy:'Peças da coleção Mesa Natural.',cta:'Outro texto',slides:d.slides,...model})),
    design:({drafts})=>drafts.map(()=>({layout:'editorial',position:'direita',reason:'Foco na fotografia.',...model}))
  });
  assert.deepEqual(calls.map(c=>c.role),['Pesquisa','Marca','Social Media','Revisor']);
  assert.match(calls[0].evidence,/Caneca Brisa.*CB-1.*22 em estoque/);
  assert.match(calls[0].evidence,/cerâmica com esmalte fosco/);
  assert.doesNotMatch(calls[0].evidence,/VT-3|TL-4/);
  assert.match(calls[2].evidence,/Peças da coleção Mesa Natural/);
  assert.match(calls[3].evidence,/Conheça as peças/);
  const completed=r.tasks.filter(t=>t.agent!=='Orquestrador');
  assert(completed.every(t=>t.model===model.model && t.reasoningEffort===model.reasoningEffort));
  for(const call of calls) assert(r.tasks.find(t=>t.agent===call.role).output.includes('Parecer de '+call.role));
  assert(r.drafts.every(d=>d.cta==='Conheça as peças'));
});

test('Pesquisa usa o preço confirmado e o Revisor local recusa uma alegação antes de consultar o modelo',async()=>{
  const model={model:'gpt-6.2-astra',reasoningEffort:'max'};
  const note='O estoque informado corresponde à consulta atual.';
  const question=await run('Qual o preço do SKU CB-1?',{specialist:({role,evidence})=>{
    assert.equal(role,'Pesquisa');
    assert.match(evidence,/Caneca Brisa.*79,90.*22 em estoque/);
    assert.doesNotMatch(evidence,/Prato Duna/);
    return {role,answer:note,...model};
  }});
  assert.match(question.summary,/Caneca Brisa.*79,90/);
  assert(question.summary.endsWith(note));
  assert.deepEqual(question.drafts,[]);
  await assert.rejects(run('Crie uma página para a Caneca Brisa.',{
    compose:rewrite(()=>({copy:'O produto custa R$ 999,00.'})),
    specialist:({role})=>{
      assert.notEqual(role,'Revisor');
      return {role,answer:note,...model};
    }
  }),failedAt('Revisor',/preço|valor/i));
});

test('Ausência de confirmação do raciocínio máximo não registra análise de especialista concluída',async()=>{
  await assert.rejects(run('Qual o preço do SKU CB-1?',{
    specialist:({role})=>({role,answer:'Parecer de consulta',model:'gpt-6.2-astra'})
  }),failedAt('Pesquisa',/raciocínio máximo/));
});

test('Social Media e Marca produzem cada pedido com seu próprio agente e sem outras chamadas',async()=>{
  for (const [assignedAgent,request] of [
    ['Social Media','Crie um carrossel de 3 slides para o Instagram sobre Mesa Natural.'],
    ['Marca','Prepare uma bio do Instagram com o tom de voz da marca.']
  ]) {
    const stages=[];
    let calls=0;
    const result=await run(request,{
      assignedAgent,onStep:snapshot=>stages.push(snapshot),
      attachments:[doc('marca.txt','Tom: editorial')],
      compose:({agent,drafts})=>{
        assert.equal(agent,assignedAgent);
        calls++;
        return drafts.map(draft=>({...draft,copy:'Novos rituais à mesa.',model:'gpt-6.2-astra',reasoningEffort:'max'}));
      },
      design:()=>assert.fail('Design recebeu um pedido de outro agente'),
      specialist:()=>assert.fail('Outro especialista recebeu o pedido')
    });
    assert.equal(calls,1);
    assert.equal(result.drafts.length,1);
    assert.match(result.drafts[0].copy,/Novos rituais à mesa/);
    assert.deepEqual(result.tasks.map(task=>[task.agent,task.reasoningEffort]),[[assignedAgent,'max']]);
    assert(stages.every(stage=>stage.tasks.length===1 && stage.tasks[0].agent===assignedAgent));
  }
});

test('Design mantém o pedido, a referência e a validação comercial no seu agente responsável',async()=>{
  const reference={type:'image',id:'capa-da-campanha',name:'capa.jpg'};
  const calls=[];
  const options={
    assignedAgent:'Design',attachments:[reference],
    compose:({agent,drafts})=>{
      calls.push(agent);
      return drafts.map(draft=>({...draft,copy:'Cerâmica para pôr à mesa.',model:'gpt-6.2-astra',reasoningEffort:'max'}));
    },
    design:({agent,drafts})=>{
      calls.push(agent);
      return drafts.map(()=>({layout:'editorial',position:'direita',reason:'Espaço para a fotografia.',model:'gpt-6.2-astra',reasoningEffort:'max'}));
    },
    specialist:()=>assert.fail('O Design não chamou outro especialista nesta versão')
  };
  const request='Crie um banner para a Caneca Brisa.\nTítulo: Feito para a mesa';
  const result=await run(request,options);
  assert.deepEqual(calls,['Design','Design']);
  assert.deepEqual(result.tasks.map(task=>task.agent),['Design']);
  assert.equal(result.drafts[0].referenceImageId,reference.id);
  assert.equal(result.drafts[0].design.position,'direita');
  assert.equal(result.drafts[0].heading,'Feito para a mesa');
  await assert.rejects(run(request,{
    ...options,compose:rewrite(()=>({copy:'Caneca Brisa por R$ 98,00'}))
  }),failedAt('Design',/não confere/));
});

test('Pesquisa, Revisor e Oráculo atuam separadamente e preservam sua revisão ou fonte',async()=>{
  const calls=[];
  const model={model:'gpt-6.2-astra',reasoningEffort:'max'};
  const specialist=({role,evidence})=>{
    assert.match(evidence,/Caneca Brisa/);
    calls.push(role);
    return {role,answer:'Parecer do agente escolhido',...model};
  };
  const noOther={compose:()=>assert.fail('Copy recebeu pedido local do especialista'),
    design:()=>assert.fail('Design recebeu pedido local do especialista'),specialist};
  const lookup=await run('Qual o preço do SKU CB-1?',{...noOther,assignedAgent:'Pesquisa'});
  assert.deepEqual(lookup.tasks.map(task=>task.agent),['Pesquisa']);
  assert.match(lookup.summary,/79,90/);
  const [context]=(await run('Crie um banner para a Caneca Brisa.')).drafts;
  const review=await run('Revise esta versão',{...noOther,context,assignedAgent:'Revisor'});
  assert.deepEqual(review.tasks.map(task=>task.agent),['Revisor']);
  assert.match(review.summary,/Parecer do agente escolhido/);
  assert.deepEqual(review.drafts,[]);
  const research=await run('Oráculo, pesquise referências públicas de cerâmica.',{
    ...noOther,assignedAgent:'Oráculo',research:({question})=>{
      assert.equal(question,'pesquise referências públicas de cerâmica.');
      calls.push('Oráculo');
      return {answer:'O museu mantém referências de cerâmica [1].',
        sources:[{title:'Museu',url:'https://museu.test/colecao'}],...model};
    }
  });
  assert.deepEqual(research.tasks.map(task=>task.agent),['Oráculo']);
  assert.deepEqual(calls,['Pesquisa','Revisor','Oráculo']);
  assert.equal(research.sources.length,1);
});

test('Revalidação • cancelamento na conclusão e falha do registro de progresso preservam histórico e retentativa',async()=>{
  const controller=new AbortController();
  await assert.rejects(run('Crie uma vitrine',{signal:controller.signal,onStep:event=>{
    if(event.tasks.at(-1)?.state==='done') controller.abort();
  }}),err=>{assert.equal(err.name,'AbortError');assert.equal(err.run.tasks.at(-1).state,'failed');assert.deepEqual(err.run.drafts,[]);return true;});
  await assert.rejects(run('Crie uma vitrine',{onStep:event=>{
    if(event.tasks.find(t=>t.agent==='Pesquisa')?.state!=='queued') throw new Error('Histórico sem espaço');
  }}),failedAt('Pesquisa',/Histórico sem espaço/));
  assert.equal((await run('Crie uma vitrine')).tasks.at(-1).state,'done');
});
test('Atalhos do painel • confirma entregas de Orquestrador, Pesquisa, Marca, Copy, Design e Social Media',async()=>{
  const commands=[
    ['Crie uma seção para a loja e um carrossel para o Instagram.',['store','instagram'],'Orquestrador'],
    ['Quais produtos estão disponíveis no catálogo?',[],'Pesquisa'],
    ['Prepare a bio do Instagram com o tom de voz da marca.',['instagram'],'Marca'],
    ['Escreva uma página de produto para a loja.',['store'],'Copy'],
    ['Crie uma seção para a vitrine da loja com a foto anexada como capa.',['store'],'Design'],
    ['Monte um carrossel para o Instagram com os produtos da coleção.',['instagram'],'Social Media'],
    ['Destaque a coleção Mesa Natural na página inicial e crie um carrossel para o Instagram.',['store','instagram'],'Orquestrador'],
    ['Crie uma seção de produto para Caneca Brisa na loja.',['store'],'Copy'],
  ];
  for(const [request,kinds,agent] of commands){
    const r=await run(request,{attachments:agent==='Design'?[{type:'image',id:'capa-qa',name:'capa.jpg'}]:[]});
    assert.deepEqual(r.drafts.map(d=>d.kind),kinds);assert(r.tasks.find(t=>t.agent===agent && t.state==='done'),request);
    if(agent==='Design')assert.equal(r.drafts[0].referenceImageId,'capa-qa');
  }
});
test('Atalhos do painel • falta de fotografia ou de assunto da pesquisa não executa chamada nem entrega um substituto',async()=>{
  const research=()=>assert.fail('Não chamar pesquisa pública sem assunto.');
  for(const request of ['Oráculo, pesquise na web ','Oráculo: pesquise em fontes públicas sobre','Oráculo,']){
    const r=await run(request,{research});assert.equal(r.tasks.length,0);assert.match(r.summary,/O que você quer pesquisar/);
  }
  const request='Crie uma seção para a vitrine da loja com a foto anexada como capa.';
  const noFile=await run(request,{attachments:[doc('brief.txt','Tom: direto')]});assert.deepEqual(noFile.drafts,[]);assert.match(noFile.summary,/Anexe a foto/);
  const optional=await run('Crie uma vitrine. Se houver uma foto anexada, use como capa.');assert.equal(optional.drafts.length,1);
});
test('Formatos naturais • post único, legenda, página do SKU e perfil da marca correspondem à intenção',async()=>{
  const post=await run('Me faz um post estático da Caneca Brisa pro Insta.');assert.equal(post.drafts[0].title,'Post de produto');assert(!post.drafts[0].slides);
  const caption=await run('Escreva só a legenda para o Instagram da Caneca Brisa');assert.equal(caption.drafts[0].title,'Legenda para o Instagram');assert(!caption.drafts[0].slides);
  const pdp=await run('Crie uma página para o produto Prato Duna e um carrossel para o Instagram');assert.deepEqual(pdp.drafts.map(d=>d.title),['Página de produto','Carrossel da coleção']);
  const profile=await run('Quero criar um Insta para a minha marca');assert.equal(profile.drafts[0].title,'Perfil do Instagram');
});
test('Revisão conversacional • botão sem aspas, título entre aspas e restauração da foto do catálogo',async()=>{
  const [context]=(await run('Crie uma vitrine com a foto anexada como capa.',{attachments:[{type:'image',id:'ref-1',name:'capa.jpg'}]})).drafts;
  const next=await run('Troque o texto do botão para Conhecer a coleção; mude o título para “Mesa de domingo”.',{context});
  assert.equal(next.drafts[0].cta,'Conhecer a coleção');assert.equal(next.drafts[0].heading,'Mesa de domingo');assert.equal(next.drafts[0].copy,context.copy);assert.equal(next.drafts[0].referenceImageId,'ref-1');
  const other=await run('Use a foto do catálogo na capa',{context,attachments:[{type:'image',id:'ref-2',name:'outra.jpg'}]});assert(!other.drafts[0].referenceImageId);
});
test('Revisor • conferir uma versão verifica preços sem aceitar, gerar ou modificar uma cópia',async()=>{
  const [context]=(await run('Monte um carrossel de Mesa Natural')).drafts;
  const version={...context,version:2,approvedAt:123};const saved=structuredClone(version);
  const missing=await run('Verifique se o carrossel está pronto para publicar');assert.deepEqual(missing.tasks,[]);assert.match(missing.summary,/Pedir ajuste/);
  const r=await run('Revisor, confira esta versão antes de publicar.',{context:version});assert.deepEqual(r.drafts,[]);assert.deepEqual(r.tasks.map(t=>t.agent),['Revisor']);assert.match(r.summary,/conferido/);assert.deepEqual(version,saved);
  await assert.rejects(run('Revise esta versão',{context:{...version,copy:'Caneca Brisa por R$ 1.200,00'}}),failedAt('Revisor',/não confere/));
});
test('Comandos externos • abertura de conta, publicação e aprovação por chat indicam o ponto de execução correto',async()=>{
  for(const [request,info] of [['Quero criar a conta de Instagram da minha marca',/conta é criada no Instagram/],['Pode publicar agora no Instagram?',/publicação é feita na sua plataforma/],['Quero aprovar esta versão',/Aprovar versão/],['Baixe a entrega',/download/]]){
    const r=await run(request);assert.deepEqual(r.drafts,[]);assert.equal(r.tasks.length,0);assert.match(r.summary,info);
  }
  const both=await run('Crie uma vitrine e depois publique na loja.');assert.equal(both.drafts.length,1);assert.match(both.summary,/publicação é feita na plataforma/);
});
test('Usar pesquisa em um pedido • explicita a leitura local de referência e utiliza o relatório na composição conectada',async()=>{
  const request='Crie uma seção para a loja usando a pesquisa em anexo.';
  const attachments=[doc('pesquisa-do-oraculo.txt','A orientação sugere descrever o esmalte. [1]\nFontes consultadas\nMuseu — https://museum.org/guide')];
  const local=await run(request,{attachments});assert.equal(local.drafts.length,1);assert.match(local.summary,/Para incorporar uma conclusão da pesquisa/);
  const withCopy=await run(request,{attachments,compose:async ({drafts,attachments:refs})=>{assert.deepEqual(refs,attachments);return drafts.map(d=>({...d,copy:'A Caneca Brisa tem esmalte verde sálvia.'}));}});
  assert.doesNotMatch(withCopy.summary,/Para incorporar/);assert.equal(withCopy.drafts[0].copy,'A Caneca Brisa tem esmalte verde sálvia.');
});

const fashionBanner = 'quero criar uma banner para uma loja de roupa extremamente profissional.';
const emptyShop = {name:'',tagline:'',tone:'',products:[]};

test('Banner de moda em conta vazia parte do pedido literal e entrega uma peça editorial', async () => {
  const result = await run(fashionBanner,{catalog:emptyShop});
  assert.equal(result.drafts.length,1);
  const [banner] = result.drafts;
  assert.equal(banner.format,'banner');
  assert.equal(banner.kind,'store');
  assert.deepEqual(banner.productIds,[]);
  assert.deepEqual(banner.slides || [],[]);
  assert.equal(banner.priceVisible,false);
  assert(banner.heading.trim() && banner.copy.trim() && banner.cta.trim());
  assert.match(banner.heading+' '+banner.copy,/estilo|vestir|roupa|moda/i);
  assert.doesNotMatch(banner.copy,/Caneca Brisa|SKU|R\$|\bem estoque\b/i);
  assert(result.tasks.some(step=>step.agent==='Revisor' && step.state==='done'));
});

test('Revisões de banner preservam formato, seleção de produtos, foto e campos literais',async()=>{
  const photo={type:'image',id:'foto-da-campanha',name:'campanha.jpg'};
  for (const scenario of [
    {source:fashionBanner,shop:emptyShop,ids:[]},
    {source:'Crie um banner para a Caneca Brisa.',shop:catalog(),ids:['CB-1']}
  ]) {
    const [first]=(await run(scenario.source,{catalog:scenario.shop,attachments:[photo]})).drafts;
    assert.equal(first.format,'banner');
    assert.deepEqual(first.productIds,scenario.ids);
    const context={...first,approvedAt:123,version:1};
    const original=structuredClone(context);
    const [second]=(await run('Ajuste esta versão.\nTítulo: Um novo olhar.\nTexto: As cores do dia.\nCTA: Ver agora',{
      context,catalog:scenario.shop
    })).drafts;
    assert.deepEqual(context,original);
    assert.equal(second.kind,'store');assert.equal(second.format,'banner');
    assert.deepEqual(second.productIds,scenario.ids);
    assert.equal(second.referenceImageId,photo.id);
    assert.deepEqual([second.heading,second.copy,second.cta],['Um novo olhar.','As cores do dia.','Ver agora']);
  }
});

test('Post e carrossel editoriais conservam texto e lâminas sem inventar IDs de produto',async()=>{
  const [post]=(await run('Crie um post estático para o Instagram sobre moda de verão.\nTítulo: Começo de verão.\nLegenda: A cor do dia.',{catalog:emptyShop})).drafts;
  assert.equal(post.kind,'instagram');assert.equal(post.heading,'Começo de verão.');
  assert.equal(post.copy,'A cor do dia.');assert.deepEqual(post.productIds,[]);
  const prompt='Monte um carrossel de 4 slides sobre tecidos para o verão.';
  const [carousel]=(await run(prompt,{catalog:emptyShop})).drafts;
  assert.equal(carousel.kind,'instagram');assert.equal(carousel.slides.length,4);
  assert.deepEqual(carousel.productIds,[]);
  assert(carousel.slides.every(slide=>slide.productId==='' && slide.title.trim() && slide.body.trim()));
  const [revision]=(await run('Ajuste o botão.\nCTA: Salvar este guia',{catalog:emptyShop,context:carousel})).drafts;
  assert.equal(revision.cta,'Salvar este guia');assert.deepEqual(revision.slides,carousel.slides);
  await assert.rejects(run(prompt,{catalog:emptyShop,compose:rewrite(d=>({slides:d.slides.map(s=>({...s,productId:'INVENTADO-1'}))}))}),
    failedAt('Copy',/sem referência no catálogo/));
});

test('Peças editoriais bloqueiam SKU textual ou estoque fictícios e não anunciam preços inferidos',async()=>{
  const propose=copy=>run(fashionBanner,{catalog:emptyShop,compose:rewrite(()=>({copy}))});
  const [draft]=(await propose('Coleção de verão por R$ 119,90.')).drafts;
  assert.doesNotMatch(draft.copy,/119,90|R\$/);
  await assert.rejects(propose('Últimas unidades em estoque.'),failedAt('Revisor',/estoque/));
  for(const text of ['Apresentamos o SKU ZZ-1122.','Peça de SKU aurora.']) {
    await assert.rejects(propose(text),failedAt('Revisor',/sku|referência|produto/i));
  }
  assert.equal((await propose('Confira o SKU do produto ao escolher.')).drafts.length,1);
  const productPrompt='Crie um banner para a Caneca Brisa.';
  await assert.rejects(run(productPrompt,{compose:rewrite(()=>({copy:'SKUs CB-1 e PD-2.'}))}),failedAt('Revisor',/PD-2/));
  assert.equal((await run(productPrompt,{compose:rewrite(()=>({copy:'Caneca Brisa, SKU CB-1.'}))})).drafts.length,1);
});

test('Pedidos de preço, disponibilidade e produtos específicos continuam exigindo catálogo em conta vazia',async()=>{
  for(const prompt of ['Crie um banner para o produto SKU X-123.','Crie uma vitrine mostrando preços e estoque.','Qual o estoque do SKU X-123?']) {
    const result=await run(prompt,{catalog:emptyShop});
    assert.deepEqual(result.drafts,[]);
    assert.match(result.summary,/importe|catálogo.*vazio/i);
    assert.doesNotMatch(result.summary,/R\$|\d+ unidades/i);
  }
});

test('Reescreve a legenda a partir da referência anterior e preserva campos, estoque e capa aprovados',async()=>{
  const [context]=(await run(fashionBanner,{catalog:emptyShop,attachments:[{type:'image',id:'capa-aprovada',name:'aprovada.png'}]})).drafts;
  const briefing={...doc('guia-original.txt','Título: Nome ultrapassado\nTexto: Texto anterior\nCTA: Botão antigo\nSKU: INATIVO-44\nConsidere somente produtos em estoque.\nMaterial: linho cru.'),reference:true};
  const pastPhoto={type:'image',reference:true,id:'capa-de-teste',name:'alternativa.png'};
  const attachments=[briefing,pastPhoto];
  const newBody='Linho cru para compor o seu dia.';
  let issued=0;
  for(const request of ['Reescreva a legenda com base no material do briefing original.','Pode reescrever o texto com o material informado antes?']) {
    const result=await run(request,{context,catalog:emptyShop,attachments,compose:async input=>{
      assert.deepEqual(input.attachments,attachments);
      assert.match(input.attachments[0].text,/Material: linho cru/);
      issued++;
      return input.drafts.map(d=>({...d,heading:'Outro título',copy:newBody,cta:'Outra chamada'}));
    },design:()=>assert.fail('A revisão textual conserva a composição')});
    assert.equal(result.drafts.length,1);
    const [v2]=result.drafts;
    assert.equal(v2.copy,newBody);
    assert.equal(v2.heading,context.heading);
    assert.equal(v2.cta,context.cta);
    assert.equal(v2.referenceImageId,'capa-aprovada');
    assert.deepEqual(v2.design,context.design);
    assert.deepEqual(v2.productIds,[]);
  }
  assert.equal(issued,2);
  const picks=[briefing,pastPhoto,doc('ajuste.md','Título: Novo título do briefing atual'),{type:'image',id:'capa-nova',name:'atual.jpg'}];
  const explicit=await run('Use a foto anexada como capa e ajuste o título.',{context,attachments:picks,catalog:emptyShop,design:async input=>{
    assert.deepEqual(input.attachments,picks);
    return [{layout:'editorial',position:'esquerda',reason:'Manter o foco na capa atual.'}];
  }});
  assert.equal(explicit.drafts[0].heading,'Novo título do briefing atual');
  assert.equal(explicit.drafts[0].referenceImageId,'capa-nova');
  assert.equal(explicit.drafts[0].design.position,'esquerda');
  const create=await run('Crie um banner institucional para uma loja de roupas com a foto anexada.',{catalog:emptyShop,attachments:[pastPhoto]});
  assert.equal(create.drafts[0].referenceImageId,pastPhoto.id);
});

const linenCarousel = {
  prompt:'Crie um carrossel de 3 slides para o Instagram sobre moda em linho, com uma foto diferente por slide.',
  slides:[
    {title:'O linho em movimento',body:'Um olhar sobre a silhueta.',productId:''},
    {title:'O gesto da lapela',body:'O desenho do corte acompanha o gesto.',productId:''},
    {title:'A trama de perto',body:'A luz revela a textura do tecido.',productId:''}
  ],
  copy:'Três olhares sobre a mesma peça.',
  cta:'Salve o editorial'
};
const linenCopy = rewrite(() => ({
  heading:linenCarousel.slides[2].title,
  slides:structuredClone(linenCarousel.slides),
  copy:linenCarousel.copy, cta:linenCarousel.cta
}));

test('Carrossel mantém os títulos da Copy em suas próprias lâminas quando o título geral repete o último',async()=>{
  const routed=linenCarousel.prompt+'\nSlide 3, macro do punho.\nTítulo: A manga em movimento';
  const options={catalog:emptyShop,compose:linenCopy,automaticPhoto:true,distinctPhotography:true};
  const [draft]=(await run(routed,{...options,userRequest:linenCarousel.prompt})).drafts;
  assert.deepEqual(draft.slides,linenCarousel.slides);
  assert.equal(draft.heading,linenCarousel.slides[0].title);
  assert.equal(draft.copy,linenCarousel.copy);

  const requested='Uma capa indicada pela loja';
  const [literal]=(await run(routed,{...options,userRequest:linenCarousel.prompt+'\nTítulo: '+requested})).drafts;
  assert.equal(literal.heading,requested);
  assert.deepEqual(literal.slides,[{...linenCarousel.slides[0],title:requested},...linenCarousel.slides.slice(1)]);
});

test('Revisão do título da capa preserva fotografias, composição, revisão visual e textos das outras lâminas',async()=>{
  const title='Novos caminhos do linho';
  const [initial]=(await run(linenCarousel.prompt,{catalog:emptyShop})).drafts;
  const photography=['full-photo','photo-detail','side-photo'].map((composition,i)=>({
    referenceImageId:'foto-de-linho-'+(i+1), composition,
    artDirection:{model:'fixture',title:'Tomada '+(i+1),direction:'Manter a luz lateral.'},
    visualReview:{model:'fixture',status:'ready',observations:'Foto '+(i+1)+' conferida.',adjustments:[]}
  }));
  const source={...initial,version:1,heading:linenCarousel.slides[0].title,slides:structuredClone(linenCarousel.slides),
    copy:linenCarousel.copy,cta:linenCarousel.cta,referenceImageId:photography[0].referenceImageId,slidePhotography:photography};
  const original=structuredClone(source);
  const [revision]=(await run('Ajuste somente o título da capa do carrossel.\nTítulo: '+title,{
    context:source,catalog:emptyShop,design:()=>assert.fail('Revisão de texto não precisa de um novo layout.')
  })).drafts;
  assert.deepEqual(source,original);
  assert.equal(revision.heading,title);
  assert.deepEqual(revision.slides,[{...original.slides[0],title},...original.slides.slice(1)]);
  assert.equal(revision.copy,original.copy);
  assert.equal(revision.cta,original.cta);
  assert.equal(revision.referenceImageId,original.referenceImageId);
  assert.deepEqual(revision.slidePhotography,original.slidePhotography);
  assert.deepEqual(revision.design,original.design);
});
