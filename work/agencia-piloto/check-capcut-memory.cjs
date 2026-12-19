'use strict';
const {DatabaseSync}=require('node:sqlite');
const {createMemory}=require('./capcut-memory.cjs');
const {plan,context}=require('./capcut-planner.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
function setup(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const m=createMemory(db);
  return {db,...m,ask:(action,body={},owner='owner1')=>m.handle(owner,{action,...body})};
}
test('Memória de edição • isolamento por conta e cinco níveis de contexto',t=>{
  const {db,ask,recall}=setup(t);
  const ctx={brand:'Aurora',product:'Jarro',country:'Portugal',campaign:'Maio'};
  for(const [scope,motion] of Object.entries({global:1,brand:3,product:4,country:2,campaign:5})){
    ask('memorySave',{...ctx,scope,note:scope,settings:{motion}});
  }
  assert.deepEqual(recall('owner1',ctx).notes,['global','country','brand','product','campaign']);
  assert.equal(recall('owner1',ctx).settings.motion,5);
  assert.equal(recall('owner1',{...ctx,campaign:''}).settings.motion,4);
  assert.deepEqual(recall('owner1',{...ctx,brand:'Outra'}).notes,['global','country']);
  assert.deepEqual(recall('owner1',{}).notes,['global']);
  assert.deepEqual(recall('owner2',ctx).notes,[]);
  assert.equal(createMemory(db).handle('owner1',{action:'memoryList'}).memories.length,5);
  assert.throws(()=>ask('memoryList',{},''),{status:401});
});
test('Memória de edição • correção contextual mantém motivo e alternativa, edição e exclusão só pelo titular',t=>{
  const {ask,recall}=setup(t);
  const ctx={brand:'Jardim'};
  const {id}=ask('memorySave',{scope:'brand',...ctx,note:'Evitar a transição',projectId:'p1',effect:'fade',reason:'Excessiva',alternative:'cut',settings:{transition:'cut'}}).saved;
  assert.equal(ask('memorySave',{id,note:'Prefiro corte seco.'}).saved.reason,'Excessiva');
  assert.equal(plan({...ctx,preferences:recall('owner1',ctx)}).preset.transition,'cut');
  for(const action of ['memorySave','memoryDelete'])assert.throws(()=>ask(action,{id,note:'x'},'owner2'),{status:404});
  assert(!ask('memoryDelete',{id}).memories.length);
  assert.throws(()=>ask('memorySave',{scope:'product',note:'teste'}),{status:400});
});
test('Memória de edição • personalizar, duplicar e reutilizar estilos por preferência e referência',t=>{
  const {ask,recall}=setup(t);
  const a=ask('presetSave',{name:'Assinatura',base:'Luxo',settings:{motion:35,captionStyle:'bold'}}).saved;
  const b=ask('presetSave',{name:'Suave',base:'Assinatura',settings:{captionStyle:'clean'}}).saved;
  assert.equal(a.motion,b.motion);
  assert.notEqual(a.id,b.id);
  assert.equal(b.font,'Georgia');
  const brand='Casa de la Biblia';
  ask('referenceSave',{name:'Campanha Primavera',brand,note:'Usar textura',settings:{preset:a.name}});
  ask('memorySave',{scope:'brand',brand,note:'Baixa rotação',settings:{preset:b.name}});
  const ctx=context({brand,message:'Nova peça'});
  assert.equal(plan({...ctx,preferences:recall('owner1',ctx)}).preset.name,b.name);
  ctx.message='Utilize o estilo daquele criativo que aprovamos para a Casa de la Biblia.';
  assert.equal(plan({...ctx,preferences:recall('owner1',ctx)}).preset.name,a.name);
  ask('referenceSave',{name:'Campanha Verão',brand,note:'Coral'});
  assert.throws(()=>recall('owner1',ctx),/várias referências/);
  assert.equal(recall('owner1',{...ctx,message:'Referência campanha verão'}).reference.note,'Coral');
  assert.equal(ask('memoryList',{},'owner2').presets.length,21);
  assert.throws(()=>ask('presetDelete',{id:a.id},'owner2'),{status:404});
  assert.equal(ask('presetDelete',{id:b.id}).presets.length,22);
});
test('Memória de edição • CSV e JSON idempotentes, custo, taxas e ligação com a edição',t=>{
  const {ask,register,recall}=setup(t);
  const p=plan({message:'Crie três anúncios para o México',brand:'Estúdio'});
  register('owner1',{id:'projeto',plan:p});
  const [a,b]=p.variants.map(v=>v.id);
  const csv='id;impressões;investimento;cliques;conversões;receita;alcance;retenção 3s;público;período;moeda\r\n'+
    a+';1500;100,00;30;10;250;750;14,5%;"A;B";abril;MXN\r\n'+b+';2000;100;20;8;400;2000;33%;"A;B";abril;MXN';
  assert.equal(ask('performanceImport',{data:csv}).imported,2);
  assert.equal(ask('performanceImport',{data:csv}).metricsCount,2);
  const q=ask('performanceQuery',{country:'MX',metric:'cpa'});
  assert.equal(q.rows[0].id,a);
  assert.equal(q.rows[0].hook,p.variants[0].hook);
  assert.equal(q.rows[0].cpa,10);
  assert.equal(q.rows[0].frequency,2);
  assert.equal(q.rows[0].ctr,2);
  assert.equal(q.rows[0].retention3s,14.5);
  assert.equal(q.rows[0].roas,2.5);
  assert(!q.mixed&&!q.thin);
  const ctx=context({brand:'Estúdio',message:'Crie cinco variações baseadas nos criativos de melhor desempenho no México.'});
  assert.equal(plan({...ctx,preferences:recall('owner1',ctx)}).basedOn,b);
  assert.equal(ask('performanceQuery',{},'owner2').total,0);
  ask('performanceImport',{data:JSON.stringify([{id:a,spend:10,revenue:20}])},'owner2');
  const row=ask('performanceQuery',{},'owner2').rows[0];
  assert(!row.hook&&!row.linked);
  assert.equal(row.roas,2);
  assert.equal(row.cpa,undefined);
});
test('Memória de edição • não força vencedor com poucos dados, divisores zero e recortes distintos',t=>{
  const {ask,recall}=setup(t);
  ask('performanceImport',{data:[{id:'ad1',spend:0,conversions:0,impressions:0,clicks:0},{id:'ad2',cpa:1,period:'P1'},{id:'ad3',cpa:3,period:'P2'}]});
  const q=ask('performanceQuery',{metric:'cpa'});
  assert(q.thin&&q.mixed);
  assert.equal(q.measured,2);
  assert.equal(q.rows.at(-1).cpa,undefined);
  assert.equal(q.rows.at(-1).ctr,undefined);
  assert.equal(recall('owner1',{message:'melhor CPA'}).best,null);
});
test('Memória de edição • recusa lote inteiro em erro e campos não previstos',t=>{
  const {ask}=setup(t);
  for(const data of ['id,spend\nad1,5\nad2,-1','id,spend\nad1,9\nad1,3','id,spend\nad1,"3','[','id,ctr\nad,101','id,spend\nad,1,2','id,spend,investimento\nad1,4,2',
    Array.from({length:1001},(_,i)=>({id:'v'+i,ctr:2})),[{id:'aa',spend:true}],' '.repeat(262145)]){
    assert.throws(()=>ask('performanceImport',{data}),{status:400});
  }
  assert.equal(ask('performanceQuery').total,0);
  assert.throws(()=>ask('presetSave',{name:'Teste',settings:{file:'/foo'}}),{status:400});
  assert.throws(()=>ask('constructor'),{status:400});
});
