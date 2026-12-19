'use strict';

// Casos concretos de loja. O teste passa pelos mesmos seletores do chat e usa
// SQLite temporário nos fluxos completos. Nenhum modelo ou conta é acionado.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const mestre=require('./mestre.cjs');
const {isRequest}=require('./mac-local.cjs');
const {createDesk}=require('./mesa.cjs');
const {createStore}=require('./loja.cjs');

const cases=[
  ['crie um banner para uma loja da vivara.',{agent:'Mestre'},['Design'],[],['Design']],
  ['crie um banner para uma loja da vivara.',{},['Design'],[],['Design']],
  ['Agora só uma legenda de até 12 palavras para essa imagem.',{agent:'Mestre',lastAgent:'Design'},['Copy']],
  ['Mestre, faça um banner para o funil e uma legenda separada',{agent:'Mestre'},['Design','Copy'],[],['Design']],
  ['Minere ofertas de roupas de linho',{agent:'Mestre'},['Pesquisa de produto'],['Pesquisa de produto']],
  ['Minerador, pesquise criativos na biblioteca de anúncios sem usar a internet',{},['Pesquisa de produto']],
  ['Monte um funil de vendas com quiz e página de vendas e checkout',{},['Funil']],
  ['Monte um funil com quiz e escreva uma legenda para divulgá-lo',{},['Funil','Copy']],
  ['Monte uma VSL com quiz e roteiro personalizado',{},['VSL']],
  ['Transforme esse quiz em uma VSL personalizada',{lastAgent:'Quiz'},['VSL']],
  ['Crie uma legenda para divulgar a VSL',{},['Copy']],
  ['Crie uma capa para a VSL de quiz',{},['Design'],[],['Design']],
  ['Altere o valor do upsell para 29 reais',{lastAgent:'Funil'},['Funil']],
  ['Mestre, crie um quiz de perfil para minha loja',{agent:'Mestre'},['Quiz']],
  ['Monte um plano para nossa marca',{agent:'Mestre'},['Mestre']],
  ['Investigue as tendências de moda na web',{},['Oráculo'],['Oráculo']],
  ['Pesquise produtos em alta para minha loja',{},['Pesquisa de produto'],['Pesquisa de produto']],
  ['Procure produtos novos na biblioteca de anúncios do Facebook',{},['Pesquisa de produto'],['Pesquisa de produto']],
  ['Pesquise no catálogo da Shopify um blazer da coleção',{},['Pesquisa de produto']],
  ['Faça o preço de venda do meu produto com margem de 40%',{},['Produto e oferta']],
  ['Crie uma identidade visual para minha loja online',{},['Marca']],
  ['Escreve uma legenda curta para o banner',{},['Copy']],
  ['Escreva um e-mail para meus clientes',{},['Copy']],
  ['Agora só a legenda para a imagem',{lastAgent:'Design'},['Copy']],
  ['Quero criar um banner para uma loja online de roupas',{},['Design'],[],['Design']],
  ['Faça outra versão',{lastAgent:'Design',previousRequest:'Crie um banner de campanha'},['Design'],[],['Design']],
  ['Me dê 3 ideias de banner sem gerar imagens',{},['Design']],
  ['Faça um roteiro para Reels com legenda',{},['Vídeo UGC']],
  ['Faça um post para meus clientes no Instagram',{},['Social Media']],
  ['Monte o calendário editorial com fotos e legendas para a semana inteira',{},['Social Media']],
  ['Crie uma página de vendas para uma loja de roupa online',{},['Página de vendas']],
  ['Prepare a página de vendas de uma loja virtual',{},['Página de vendas']],
  ['Monte uma página de vendas com fotos do catálogo Shopify',{},['Página de vendas']],
  ['Preciso de uma landing page com prova social e CTA',{},['Página de vendas']],
  ['Crie uma nova seção Liquid para a vitrine do meu tema Shopify',{},['Temas Shopify']],
  ['Desenvolva a integração de pagamento com a Shopify',{},['Desenvolvimento']],
  ['Revisor, faça uma análise do banner',{hasImages:true},['Revisão']],
  ['Qual foi o faturamento da loja online nos últimos 30 dias?',{},['Desempenho']],
  ['Otimize o agente de Design para banners',{},['Otimizador']],
  ['Avalie a legenda e crie uma imagem do produto',{},['Revisão','Design'],[],['Design']],
  ['Pesquise na web as tendências e crie uma imagem de campanha',{},['Oráculo','Design'],['Oráculo'],['Design']],
  ['Planeje uma semana de posts e escreva a bio do Instagram',{},['Social Media','Copy']],
  ['Crie um quiz para minha loja com 5 perguntas e resultado personalizado',{},['Quiz']],
  ['Quero um quiz de diagnóstico para meus clientes',{},['Quiz']],
  ['Preciso de um quiz com um título, 5 perguntas, alternativas e fotos para cada resultado',{},['Quiz']],
  ['Acrescente uma opção na pergunta 3',{lastAgent:'Quiz',previousRequest:'Crie um quiz de estilo'},['Quiz']],
  ['Crie um quiz e uma legenda para promover o quiz',{},['Quiz','Copy']],
  ['Crie um banner de lançamento e um quiz de estilo',{},['Design','Quiz'],[],['Design']],
  ['Crie uma legenda para divulgar meu quiz no Instagram',{},['Copy']],
  ['Faça um banner para divulgar meu quiz',{},['Design'],[],['Design']],
  ['Faça só o roteiro para o vídeo do quiz',{},['Vídeo UGC']],
  ['Prepare a próxima entrega',{agent:'Quiz'},['Quiz']],
  ['@Quiz, crie uma experiência de escolha de perfumes',{},['Quiz']]
];

for(const [message,options,names,search=[],generate=[]] of cases){
  test('Especialistas · '+message,()=>{
    const input={agent:'Automático',message,...options};
    assert.equal(isRequest(input),false,'O agente Meu Mac assumiu um pedido da agência.');
    const {tasks}=mestre.plan(input);
    assert.deepEqual(tasks.map(t=>t.agent),names);
    assert.deepEqual(tasks.filter(t=>t.search).map(t=>t.agent),search,'Acesso à busca');
    assert.deepEqual(tasks.filter(t=>t.generateImage).map(t=>t.agent),generate,'Geração de imagem');
  });
}

test('Especialistas · o contexto da campanha não transforma uma ação do Mac em criação',()=>{
  for (const message of [
    'Procure a foto da campanha na pasta Documentos',
    'Salve a última imagem na Mesa com o nome da coleção',
    'Crie uma pasta na Mesa para o quiz da loja',
    'Abra o Google Chrome',
    '/mac ls Downloads'
  ])assert.equal(isRequest({message,agent:'Automático'}),true,message);
  assert.equal(isRequest({message:'Crie uma legenda para a foto em Downloads',agent:'Copy'}),false);
});

test('Especialistas · o público da criação não dispara consulta de clientes da Shopify',async()=>{
  const calls=[];
  const shop=createStore({
    env:{SHOPIFY_STORE_DOMAIN:'qa-agencia.myshopify.com',SHOPIFY_ADMIN_TOKEN:'teste'},
    fetch:async(url,{body})=>{
      calls.push(JSON.parse(body).query);
      return Response.json({data:{customersCount:{precision:'EXACT',count:19}}});
    }
  });
  const consult=async message=>{
    const {tasks}=mestre.plan({agent:'Automático',message});
    assert.equal(tasks.length,1);
    return shop.consult({message,agent:tasks[0].agent});
  };
  for(const message of ['Faça um post para meus clientes no Instagram','Escreva um e-mail para meus clientes','Crie um quiz para meus clientes']){
    assert.equal(await consult(message),null,message);
  }
  assert.equal(calls.length,0);
  assert.equal((await consult('Quantos clientes estão cadastrados na Shopify?')).customers,19);
  assert.equal(calls.length,1);
});

test('Especialistas · a revisão do banner recupera a imagem mesmo após Copy e Meu Mac',async t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'orbita-sequencia-'));
  const owner=randomUUID(),chat=randomUUID(),session=randomUUID(),calls=[];
  const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgF8AAAAASUVORK5CYII=';
  const createBridge=()=>({
    status:async()=>({ready:true,models:[{id:'teste',efforts:['ultra']}]}),
    async run(input){
      calls.push(input);
      return {text:input.generateImage?'Capa em areia.':'Legenda da coleção.',images:input.generateImage?[image]:[],model:'teste',effort:'ultra'};
    },
    close(){}
  });
  const desk=createDesk({directory,createBridge,schedulerOptions:{intervalMs:0},macOptions:{home:directory}});
  t.after(async()=>{try{await desk.close()}finally{fs.rmSync(directory,{recursive:true,force:true})}});
  const api=(op,b)=>desk.handle(owner,op,b,session);
  async function finish(r){
    const end=Date.now()+3000;
    while(r.state==='running'){
      assert.ok(Date.now()<end,'A tarefa ficou presa.');
      await wait(1);r=await api('run',{id:r.id});
    }
    return r;
  }
  const send=async(message,conversation=chat)=>finish(await api('send',{agent:'Automático',id:randomUUID(),message,chat:conversation,model:'teste',effort:'ultra'}));
  const first=await send('Crie um banner de moda e escreva uma legenda para o Instagram');
  assert.equal(first.state,'done',first.error);
  assert.deepEqual(first.tasks.map(x=>x.agent),['Mestre','Design','Copy']);
  const local=await send('/mac mkdir Campanha');
  assert.equal(local.state,'review',local.error);
  assert.ok(!fs.existsSync(path.join(directory,'Documents','Órbita','Campanha')));
  const action=await finish(await api('macApprove',{id:local.id,ticket:local.mac.ticket}));
  assert.equal(action.state,'done',action.mac.notice);
  assert.ok(fs.statSync(path.join(directory,'Documents','Órbita','Campanha')).isDirectory());
  const revision=await send('Troque só o fundo do banner anterior');
  assert.equal(revision.state,'done',revision.error);
  assert.deepEqual(revision.tasks.map(x=>x.agent),['Mestre','Design']);
  const request=calls.at(-1);
  assert.deepEqual(request.images,[image]);
  assert.doesNotMatch(request.prompt,/\/mac mkdir|data:image/);
  const other=await send('Crie um banner de moda',randomUUID());
  assert.equal(other.state,'done',other.error);
  assert.deepEqual(calls.at(-1).images,[]);
});
