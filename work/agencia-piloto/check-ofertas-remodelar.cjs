'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {randomUUID}=require('node:crypto');
const {createOffers}=require('./ofertas.cjs');
const owner=randomUUID(),other=randomUUID();
const title='200 pequenos-almoços',page='Cozinha da Vila',productUrl='https://loja.example.com/cozinha';
const row=(id,fields={})=>({id:String(id),title,page,productUrl,format:'VIDEO',body:'Receitas em 15 minutos.',cta:'Saiba mais',...fields});
function setup(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  return {db,...createOffers(db)};
}

test('a equipe recebe todas as ofertas confirmadas na ordem do painel',()=>{
  const {findings,handoff}=require('./agent-flow.cjs');
  const rows=Array.from({length:24},(_,i)=>row(i+1,{url:'https://www.facebook.com/ads/library/?id='+(i+1)}));
  const result=handoff({agent:'Pesquisa de produto',text:'Ofertas verificadas.',findings:findings(rows)});
  assert.deepEqual(result.anunciosVerificados.map(f=>f.anuncio),rows.map(r=>r.url));
  assert.equal(result.anunciosVerificados.at(-1).posicao,24);
});

test('Remodelador · separa o nome minerado do novo conceito e resolve o anúncio da seleção',t=>{
  const offers=setup(t);
  const related=(id,title)=>row(id,{title,productUrl:'https://loja.example.com/'});
  offers.add(owner,{rows:[related(12,'Aplicativo Receitas Sem Pensar'),related(13,'BR41 · Receitas Sem Pensar'),related(24,'Semana no Prato')]});
  const finding=id=>({anuncio:'https://www.facebook.com/ads/library/?id='+id});
  const prior=[{kind:'mining',state:'done',findings:[finding(24),finding(12)]}];
  const message='então manda os agentes remodelarem o Receitas Sem Pensar com essa ideia do “Semana no Prato”. Quero uma página de vendas.';
  const agent=require('./remodelador.cjs');
  assert.equal(agent.resolve({offers,owner,message,prior}).offer?.id,'12');
  assert.match(agent.instructions(message),/no campo nome[^\n]*"Semana no Prato"/);
  assert.equal(agent.resolve({offers,owner,message,prior:[]}).status,'ambiguous');
  assert.equal(agent.resolve({offers,owner,message:message.replace('Receitas Sem Pensar','Curso ausente'),prior}).status,'missing');
  assert.equal(agent.resolve({offers,owner:other,message,prior}).status,'missing');
});

test('Remodelador · ID textual no chat ou URL oficial da Meta, leitura isolada sem backfill nem mutações',t=>{
  const {db,add,remodel}=setup(t);
  const id='90071992547409939123919';
  add(owner,{rows:[row(id)]});
  add(other,{rows:[row(id,{title:'Outra conta'}),row(8,{body:'Cadastro de outra pessoa'})]});
  db.exec('PRAGMA query_only=ON');
  for(const prompt of ['Remodele a oferta minerada (ID '+id+') para a nossa marca.',
    'Remodelar [ID: '+id+']','Remodele a oferta #'+id,
    'Remodele https://www.facebook.com/ads/library/?country=BR&id='+id]){
    const r=remodel(owner,prompt);
    assert.equal(r.status,'found',prompt);assert.equal(r.offer.id,id);
    assert.equal(r.offer.title,title);assert.deepEqual(r.variants,[]);
  }
  assert.equal(remodel(other,'ID '+id).offer.title,'Outra conta');
  assert.throws(()=>remodel(null,'ID '+id),{status:401});
  for(const value of ['8','0008','0','99999','abc','1'.repeat(41),'8 (ID '+id+')']){
    const r=remodel(owner,'Remodele a oferta “'+title+'” (ID '+value+')');
    assert.equal(r.status,'missing',value);
    assert.doesNotMatch(JSON.stringify(r),/Cadastro de outra pessoa|Cozinha da Vila/);
  }
});

test('Remodelador · busca por nome, página, termo ou título editado sem depender da página de resultados',t=>{
  const {add,edit,remodel}=setup(t);
  const extras=Array.from({length:35},(_,i)=>row(i+1,{page:'Editora '+i,title:'Outro kit',body:'Papéis',productUrl:undefined}));
  add(owner,{rows:[...extras,row(90),row(91,{page:'Editora',title:'Ofertas especiais',body:'Essa oferta é para a nossa marca.',productUrl:undefined})]});
  for(const prompt of ['Remodele a oferta minerada “200 pequenos-almoços” para o mercado brasileiro.',
    'Remodele a oferta minerada 200 pequenos almoços para o mercado brasileiro.',
    'Remodele a oferta minerada: 200 pequenos-almoços, para a nossa marca.',
    'Remodele a oferta "pequenos almocos"','Remodele a oferta da Cozinha da Vila',
    'Remodele essa oferta “Receitas em 15 minutos”']){
    const found=remodel(owner,prompt);
    assert.equal(found.status,'found',prompt);
    assert.equal(found.offer.id,'90');
  }
  assert.equal(remodel(owner,'Remodele essa oferta').status,'missing');
  assert.equal(remodel(owner,'Remodele a oferta minerada para a nossa marca').status,'missing');
  assert.equal(remodel(owner,'Remodele a oferta para a nossa marca').status,'missing');
  assert.equal(remodel(owner,'Remodele a oferta "pequenos salgados"').status,'missing');
  edit(owner,{id:'90',title:'O meu café favorito',url:'',niche:'alimentacao'});
  const r=remodel(owner,'Remodele a oferta O MEU CAFE FAVORITO.');
  assert.equal(r.offer.title,'O meu café favorito');assert.equal(r.offer.niche,'Alimentação');
});

test('Remodelador · mesmo anunciante e oferta agrupam variações, sem duplicatas nem mistura de homônimos',t=>{
  const {add,remodel}=setup(t);
  add(owner,{rows:[row(1),row(2,{productUrl:productUrl+'/?utm_source=fb'}),row(3,{body:'Café da manhã prático'}),
    row(4,{title:'Uma receita por dia'}),row(5,{cta:'Acesse a oferta'}),row(6,{cta:'Venha conhecer'})]});
  const r=remodel(owner,'Remodele a oferta “'+title+'”');
  assert.equal(r.status,'found');assert.equal(r.offer.id,'1');
  assert.deepEqual(r.variants.map(v=>v.id),['3','4','5']);
  assert.equal(remodel(owner,'ID 4').offer.title,'Uma receita por dia');
  add(owner,{rows:[row(8,{productUrl:productUrl+'-premium'}),row(9,{page:'Outra editora'})]});
  const ambiguous=remodel(owner,'Remodele a oferta “'+title+'”');
  assert.equal(ambiguous.status,'ambiguous');
  assert.equal(ambiguous.choices.length,3);
  assert.match(ambiguous.message,/ID 8/);
  assert.equal(ambiguous.offer,undefined);
  assert.deepEqual(remodel(owner,'ID 9').variants,[]);
});

test('Remodelador · separa anúncio, loja e amostra de produto, sem transmitir mídia, prova bruta ou dados de autenticação',t=>{
  const {add,remodel}=setup(t);
  const id='123',country='PT',snapshot='2026-11-15',start='2026-11-09',at=Date.UTC(2026,10,15,12);
  t.mock.method(Date,'now',()=>at);
  const observations=[{id,start},...Array.from({length:30},(_,i)=>({id:String(i+1),start}))];
  const sourceUrl='https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=PT&view_all_page_id=888';
  const hidden=randomUUID();
  add(owner,{rows:[row(id,{active:true,days:6,start,country,snapshot,variants:3,storeAds:320,approximate:true,
    sourceUrl,pageId:'888',creativeVerified:true,videoUrl:'https://cdn.fbcdn.net/123.mp4?sig=private-media',
    productProof:{page,productUrl,snapshot,country,observations}})]},{source:'web',chat:hidden,at});
  const r=remodel(owner,'Remodelar oferta ID 123');
  assert.equal(r.offer.productAds,31);assert.equal(r.offer.storeAds,320);
  assert.equal(r.offer.format,'VIDEO');assert.match(r.offer.material,/não analisada/);
  assert.equal(r.offer.active,true);assert.equal(r.offer.variants,3);
  assert.equal(r.offer.country,country);assert.equal(r.offer.snapshot,snapshot);
  assert.equal(r.offer.recordedAt,new Date(at).toISOString());
  assert.equal(r.offer.url,'https://www.facebook.com/ads/library/?id=123');
  assert.equal(r.offer.sourceUrl,sourceUrl);
  assert.equal(r.offer.productUrl,productUrl);
  assert.doesNotMatch(JSON.stringify(r),/observations|fbcdn|sig=|private-media|productProof/);
  assert.ok(!JSON.stringify(r).includes(hidden));
  add(owner,{rows:[row(555,{title:'https://example.com/track?sig=private-title',
    body:'Bearer private-text',cta:'token=private-cta',productUrl:productUrl+'?sig=private-link',
    imageUrl:'https://cdn.example.com/thumbnail.jpg?sig=private-image',productAds:500,storeAds:900})]});
  const imported=remodel(owner,'ID 555');
  assert.equal(imported.offer.source,'arquivo');
  assert.equal(imported.offer.productAds,undefined);assert.equal(imported.offer.storeAds,undefined);
  assert.doesNotMatch(JSON.stringify(imported),/private-|thumbnail|sig=|token=/);
});

test('Remodelador · escolha delegada lê só ofertas da conta, respeita referência explícita e não substitui categoria ausente',t=>{
  const offers=setup(t);
  offers.add(owner,{rows:[row(13,{title:'Aulas de teatro'}),row(14,{title:'Outro produto',active:false})]});
  offers.add(other,{rows:[row(15,{title:'Curso de culinária'})]});
  offers.db.exec('PRAGMA query_only=ON');
  const prior=[{state:'done',kind:'remodel',remodel:{sourceId:'13'}}];
  const request=message=>require('./remodelador.cjs').resolve({offers,owner,prior,message});
  for(const message of ['Remodele uma das ofertas que a gente minerou, seguindo o nosso modelo.', 'Pegue uma oferta do Minerador e remodele para o Brasil.']){
    assert.equal(request(message).offer.id,'13',message);
  }
  for(const message of ['Remodele essa oferta #999999','Remodele uma das ofertas que mineramos para culinária','Remodele a oferta minerada “Curso de culinária”','Remodele a oferta (ID 15)']){
    assert.equal(request(message).status,'missing',message);
  }
  assert.equal(request('Remodele essa oferta.').offer.id,'13');
});

test('Remodelador · escolha livre e variantes priorizam o MP4 com destino e respeitam sempre o ID',t=>{
  const {add,remodel,pickReference}=setup(t);
  const v=row(32,{creativeVerified:true,videoUrl:'https://cdn.fbcdn.net/32.mp4?sig=private-media',format:''});
  add(owner,{rows:[v]},{source:'web',at:1});
  add(owner,{rows:[row(33,{active:true,days:10,variants:80,format:'IMAGE',creativeVerified:true,imageUrl:'https://cdn.fbcdn.net/33.jpg'})]},{source:'web',at:2});
  const grouped=remodel(owner,'Remodele a oferta “'+title+'”');
  assert.equal(grouped.offer.id,'32');
  assert.equal(grouped.offer.format,'VIDEO');
  assert.doesNotMatch(JSON.stringify(grouped),/private-media|fbcdn/);
  assert.equal(pickReference(owner).offer.id,'32');
  assert.equal(remodel(owner,'ID 33').offer.id,'33');
});
test('Remodelador · pedidos sobre as fontes não alteram o nome pesquisado, a livre escolha ou a referência anterior',t=>{
  const offers=setup(t);
  offers.add(owner,{rows:[row(56,{creativeVerified:true,videoUrl:'https://cdn.fbcdn.net/56.mp4'})]},{source:'web'});
  const prior=[{state:'done',kind:'remodel',remodel:{sourceId:'56'}}];
  const resolve=message=>require('./remodelador.cjs').resolve({offers,owner,message,prior});
  for(const message of ['Remodele uma das ofertas que a gente minerou, depois de assistir ao vídeo original e analisar a página de vendas.',
    'Assista ao vídeo e leia a página de uma das ofertas que a gente minerou e remodele para o Brasil.',
    'Remodele a oferta minerada 200 pequenos-almoços depois de ver o vídeo e analisar a página.',
    'Remodele essa oferta minerada.'])assert.equal(resolve(message).offer?.id,'56',message);
  assert.equal(resolve('Remodele uma das ofertas que a gente minerou de teatro depois de assistir ao vídeo.').status,'missing');
});
