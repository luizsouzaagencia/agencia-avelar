'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const ads=require('./remodelador-criativos.cjs');
const {agent}=require('./remodelador.cjs');
const run={state:'done',tasks:[{state:'done',agent,remodel:{sourceId:'123',study:{},proposal:{nome:'Amanhã sem pressa'}}}]};
test('A campanha usa a ordem do cliente, nunca o título citado, a página de referência ou o agente errado',()=>{
  for(const message of ['Remodele a oferta minerada “Um vídeo sem criativos” para o Brasil.',
    'Remodele a oferta minerada (ID 123) para a nossa marca.',
    'Depois de assistir ao vídeo original e analisar a página, remodele essa oferta.',
    'Remodele essa oferta com página de vendas, sem publicar.',
    'Reformule a oferta do Minerador.']){
    assert.equal(ads.automatic(message,'Automático'),true,message);
    assert.equal(ads.automatic(message,'Mestre'),true,message);
    assert.equal(ads.automatic(message,'Copy'),false);
    assert.equal(ads.count(message),2);
  }
  for(const appendix of ['só a proposta','somente a análise','sem criativos','não quero que você faça vídeos',
    'sem gastos','não gaste créditos','criativos pra depois','sem página de vendas nem criativos',
    'só o texto','apenas a página','faça um criativo estático','escreva o roteiro do vídeo','crie uma VSL']){
    assert.equal(ads.automatic('Remodele a oferta. '+appendix,'Automático'),false,appendix);
  }
  assert.equal(ads.count('Remodele a oferta e gere um criativo sem preço.'),1);
  assert.equal(ads.automatic('Ajuste os bônus da oferta.','Automático'),false);
});
test('Continuação reconhece só a proposta concluída, estudada e da conversa',()=>{
  const message='Crie os criativos dessa oferta remodelada, sem publicar.';
  assert.equal(ads.followup(message,run),true);
  assert.equal(ads.followup('Monte um criativo para Amanhã sem pressa.',run),true);
  assert.equal(ads.followup('Crie um criativo para Pequenos Semeadores.',run),false);
  assert.equal(ads.followup('Não quero que crie os criativos dessa oferta.',run),false);
  assert.equal(ads.followup('Remodele outra oferta e faça os criativos.',run),false);
  assert.equal(ads.followup(message,{...run,state:'failed'}),false);
  assert.equal(ads.followup(message,{state:'done',tasks:[]}),false);
  const old=structuredClone(run);delete old.tasks[0].remodel.study;
  assert.equal(ads.followup(message,old),false);
});
test('Tentar de novo preserva a primeira versão, o material e a recusa de voz, música e desktop',async t=>{
  const directory=require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'orbita-ads-'));
  t.after(()=>require('node:fs').rmSync(directory,{recursive:true,force:true}));
  const previous={variant:'A',script:'Comece pela manhã.'},created=[];
  const ctx={directory,verify(){},authorizeVoice(){assert.fail('Sem voz')},step:()=>({done(){},log(){}})};
  t.mock.method(require('./capcut-campaign.cjs'),'execute',async input=>{
    created.push(input);return {variant:input.remodeled.variant};
  });
  await ads.produce(ctx,{run,message:'Remodele essa oferta sem voz, sem música, sem abrir o CapCut e sem TikTok.',
    saved:['1','2','3'],asset:id=>id,completed:[{campaign:previous}]});
  assert.equal(created.length,1);
  assert.equal(created[0].remodeled.variant,'B');
  assert.equal(created[0].remodeled.avoid,previous);
  const opts=require('./capcut-campaign-plan.cjs').options(created[0].message);
  assert.equal(opts.speech.allowed,false);assert.equal(opts.music,false);assert.equal(opts.openTimeline,false);
});

test('Cada roteiro recebe sua pauta inteira, mesmo se B vier depois do caractere 380',()=>{
  const msg='Crie os criativos. '+('Orientação comum. '.repeat(23))+'A, mostre o pão pronto. B, explique como substituir o queijo. https://example.org/nunca';
  assert.match(ads.directionFor(msg,'A'),/pão pronto/);
  assert.doesNotMatch(ads.directionFor(msg,'A'),/substituir|example/);
  assert.match(ads.directionFor(msg,'B'),/substituir o queijo/);
  assert.doesNotMatch(ads.directionFor(msg,'B'),/pão pronto|example/);
  assert.equal(ads.directionFor('Crie os criativos dessa oferta.','A'),'Crie os criativos dessa oferta.');
  assert.doesNotMatch(ads.directionFor('Versão B: rotina.\nVersão A: oferta.','B'),/oferta/);
});

test('O briefing mantém o exemplo inteiro, filtra preço e separa a orientação por versão',async t=>{
  const directory=require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'orbita-ads-'));
  t.after(()=>require('node:fs').rmSync(directory,{recursive:true,force:true}));
  const ctx={directory,verify(){},step:()=>({done(){},log(){}})};
  const r=structuredClone(run);
  r.id='teste';
  const proposal=r.tasks[0].remodel.proposal;
  proposal.amostra='Veja a instrução completa. Custa R$ 19,90. Depois faça a troca.';
  const bonus='Faltou um Ingrediente? Guia de trocas para adaptar recheios e coberturas sem abandonar a receita. Sem muçarela? Use queijo minas frescal esfarelado sobre o tomate depois de tirar o pão do fogo.';
  proposal.bonus=[bonus,'Dois','Três','Quarto material'];
  const old='Uma gravação anterior. '.repeat(24).trim();
  const previous={remodelOrigin:r.id,tasks:[{state:'done',campaign:{variant:'A',script:old}}]};
  const created=[];
  t.mock.method(require('./capcut-campaign.cjs'),'execute',async({remodeled:x})=>{created.push(x);return {variant:x.variant}});
  await ads.produce(ctx,{run:r,message:'Remodele essa oferta sem voz e sem TikTok. A, pão pronto. B, troca de queijo.',
    saved:['1','2','3'],asset:id=>id,previous});
  assert.equal(created.length,2);
  assert.doesNotMatch(created[0].direction,/troca de queijo/);
  assert.doesNotMatch(created[1].direction,/pão pronto/);
  for(const c of created){
    assert.equal(c.priorScripts[0],old);
    assert.deepEqual(JSON.parse(c.brief).bonus,proposal.bonus);
    assert.equal(JSON.parse(c.brief).amostra,'Veja a instrução completa. Depois faça a troca.');
  }
});

test('Um link pode usar o mesmo vídeo do acervo privado, com recorte autorizado e sem nova busca',async t=>{
  const directory=require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'orbita-cache-'));
  t.after(()=>require('node:fs').rmSync(directory,{recursive:true,force:true}));
  const owner='titular',ctx={owner,directory,verify(){},step:()=>({done(){},log(){}})};
  const url='https://www.tiktok.com/@teste/video/1234567890123456789';
  t.mock.method(require('./capcut-campaign-discovery.cjs'),'discover',()=>assert.fail('Busca indevida'));
  t.mock.method(require('./capcut-collection.cjs'),'list',({owner:id})=>id===owner?[{media:[{kind:'video',source:url,start:2,duration:6},{kind:'video',source:url+'3',start:2,duration:8}]}]:[]);
  const created=[];
  t.mock.method(require('./capcut-campaign.cjs'),'execute',async({remodeled:x})=>{created.push(x);return {variant:x.variant}});
  const base='Remodele a oferta e gere um criativo. Sem voz. Sem baixar. Use cenas reais do TikTok. ';
  const make=(s,c=ctx)=>ads.produce(c,{run,message:base+s,saved:['1','2','3'],asset:id=>id});
  await assert.rejects(make(url),/confirme o uso/);
  await assert.rejects(make('Pode usar o acervo. '+url+'#t=0,5'),/início indicado/);
  await assert.rejects(make('Pode usar o acervo. '+url,{...ctx,owner:'outra'}),/filmagem real/);
  await make('Pode usar o acervo. '+url+'#t=2.5,4.5');
  assert.deepEqual(created[0].media,[{kind:'video',source:url,start:2.5,duration:2}]);
});
