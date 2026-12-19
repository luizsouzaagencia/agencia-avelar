'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {presets,plan,settings,context}=require('./capcut-planner.cjs');
const direction=require('./capcut-direction.cjs');
test('CapCut • 21 perfis completos, imutáveis e reutilizáveis',()=>{
  assert.equal(presets.length,21);
  assert.equal(new Set(presets.map(p=>p.name)).size,21);
  for(const p of presets){
    const {id,name,custom,...props}=p;
    assert.equal(Object.keys(props).length,16);
    assert.deepEqual(settings(props,true),props);
    assert.equal(plan({preset:name}).preset.name,name);
    assert(Object.isFrozen(p));
  }
});
test('CapCut • briefing de escala, 5 peças de 20 s em 9:16 para Facebook',()=>{
  const p=plan({brand:'Bíblia',product:'León',country:'México',campaign:'Abril',
    message:'Pegue os materiais da pasta desse produto e crie cinco anúncios profissionais de 20 segundos para Facebook Ads, com diferentes ganchos, legendas dinâmicas, música de fundo, efeitos sonoros e formato 9:16. Utilize o CapCut e deixe todos os projetos editáveis.'});
  assert.equal(p.mode,'creative');
  assert.equal(p.duration,20);
  assert.equal(p.language,'es-MX');
  assert.deepEqual(p.formats,['9:16']);
  assert.equal(p.platform,'Facebook Ads');
  assert(p.goals.music&&p.goals.sfx&&p.captions);
  assert.equal(p.preset.captionStyle,'dynamic');
  assert.equal(p.variants.length,5);
  for(const field of ['id','hook','angle','firstScene','order'])assert.equal(new Set(p.variants.map(x=>x[field])).size,5);
  for(const v of p.variants){
    assert.match(v.id,/^BIBLIA_LEON_MX_.+_9X16$/);
    assert.equal(v.scenes[0].start,0);
    assert.equal(v.scenes.at(-1).end,20);
    assert.equal(v.scenes.at(-1).action,v.cta);
    assert(v.scenes.every((s,i)=>s.end>s.start&&(!i||s.start===v.scenes[i-1].end)));
  }
});
test('CapCut • controles de gancho preservam ordem, roteiro e edição anterior',()=>{
  const previous=plan({message:'Crie um anúncio de 30 segundos para o México, 4:5, CTA "Comprar ahora".'});
  assert.deepEqual(previous.variants[0].scenes.map(s=>s.end),[3,7,15,22,27,30]);
  const p=plan({previous:{plan:previous},message:'Crie cinco versões desse criativo alterando apenas o gancho.'});
  assert.equal(p.mode,'hook');
  assert.equal(p.language,'es-MX');
  assert.deepEqual(p.formats,['4:5']);
  assert.equal(new Set(p.variants.map(x=>x.hook)).size,5);
  for(const {id,hook,...variant} of p.variants){
    const {id:ignoredId,hook:ignoredHook,...old}=previous.variants[0];
    assert.deepEqual(variant,old);
    assert.equal(variant.cta,'Comprar ahora');
    assert.notEqual(id,ignoredId);
  }
  assert.equal(plan({message:'Crie três versões mudando somente os primeiros segundos.'}).mode,'hook');
});
test('CapCut • 10 regiões e formatos múltiplos',()=>{
  for(const [country,language] of Object.entries({Brasil:'pt-BR',Portugal:'pt-PT',México:'es-MX',Espanha:'es-ES',Colômbia:'es-CO',EUA:'en-US',Inglaterra:'en-GB',França:'fr-FR',Itália:'it-IT',Alemanha:'de-DE'})){
    const p=plan({message:'Crie 10 anúncios para '+country+' em 9:16 e 4:5.'});
    assert.equal(p.language,language);
    assert.deepEqual(p.formats,['9:16','4:5']);
    assert.equal(new Set(p.variants.map(v=>v.hook)).size,10);
  }
  assert.equal(context({message:'Crie uma campanha para MX'}).country,'MX');
});
test('CapCut • preserva a voz e não injeta anúncios na edição técnica',()=>{
  const p=plan({message:'Mantenha minha voz original e somente adicione legendas.'});
  assert(p.captions&&p.goals.originalAudio&&!p.removePauses);
  assert.equal(p.variants[0].hook,'');
  assert.equal(p.variants[0].cta,'');
  assert.equal(p.duration,null);
  assert.equal(plan({message:'Corte as pausas e entregue somente o MP4.'}).removePauses,true);
  assert(!plan({message:'Sem legendas, sem cortar as pausas.'}).captions);
  assert(!plan({message:'Não corte as pausas.'}).removePauses);
});
test('CapCut • referência usa ritmo e cores medidos, sem copiar a oferta',()=>{
  const p=plan({message:'Faça uma edição semelhante a essa referência.',reference:{meanSceneDuration:1.3,palette:['#111111','#FACF91'],text:'Oferta do concorrente'}});
  assert.equal(p.preset.accent,'#FACF91');
  assert.equal(p.preset.pace,'fast');
  assert.equal(p.preset.cutSeconds,1.3);
  assert(!JSON.stringify(p).includes('concorrente'));
});
test('CapCut • rejeita limites inválidos e campos de configuração desconhecidos',()=>{
  for(const opts of [{variants:11},{variants:0},{duration:301},{duration:0},{duration:NaN},{format:'8:7'},{preset:'xyz'},{message:'Faça 12 vídeos'},{message:'Edite 6 minutos'},{preferences:{settings:{font:'{\\clip}'}}}])assert.throws(()=>plan(opts),{status:400});
});

test('CapCut • referência anexada após o pedido respeita cadência, CTA e variações já aprovadas',()=>{
  const previous=plan({message:'Crie dois anúncios em 9:16 e 16:9, mudando somente o gancho. Corte as pausas em ritmo natural e adicione legendas dinâmicas. CTA "Veja a coleção".'});
  const reference={meanSceneDuration:1.8,palette:['#f0f0d0']};
  const p=plan({previous,message:'',variants:2,reference});
  assert.equal(p.preset.pace,'soft');
  assert.equal(p.preset.cutSeconds,previous.preset.cutSeconds);
  assert.equal(p.preset.accent,'#f0f0d0');
  assert.deepEqual(p.variants.map(v=>v.hook),previous.variants.map(v=>v.hook));
  assert(p.variants.every(v=>v.cta==='Veja a coleção'&&v.preset.pace==='soft'&&v.preset.captionStyle==='dynamic'));
  assert.equal(plan({previous:p,reference,message:'Use o ritmo da referência'}).preset.pace,'fast');
  const fixed=plan({message:'Crie anúncio.',preset:'Luxo'});
  assert.deepEqual(plan({previous:fixed,message:'',reference}).preset,fixed.preset);
});
test('CapCut • negar música silencia a trilha anexada e evita o falso aviso',()=>{
  for(const message of ['Não use música','sem trilha','Não quero nenhuma música','Remova a trilha']){
    const p=plan({message,previous:plan({message:'Com música'})});
    assert.equal(p.goals.music,false);assert.equal(p.noMusic,true);
    assert(plan({previous:p,message:'Mude o gancho'}).noMusic);
    assert(!plan({previous:p,message:'Use música discreta'}).noMusic);
  }
});

test('Filme de marca evita chamadas automáticas e respeita a assinatura pedida',()=>{
  const p=plan({message:'Edite um comercial cinematográfico de marca com legenda'});
  assert.equal(p.preset.name,'Filme de marca');
  assert(!p.variants[0].hook&&!p.variants[0].cta);
  assert.equal(plan({message:'Filme de marca com CTA "Cerâmica de ateliê"'}).variants[0].cta,'Cerâmica de ateliê');
});

test('Anúncios • dor, solução e uma chamada final, inclusive nos cortes curtos',()=>{
  for(const duration of [5,10,30]){
    const p=plan({message:'Crie três anúncios.',duration,product:'Manual R$ 19,90'});
    assert.equal(p.variants[0].angle,'Problema e solução');
    assert.match(p.variants[0].firstScene,/obstáculo/);
    for(const v of p.variants){
      assert.doesNotMatch(v.hook,/19,90/);
      assert.match(v.scenes.find(s=>s.role==='Demonstração').action,/resolve a dificuldade/);
      assert.equal(v.cta,'Saiba mais');
      assert.deepEqual(v.scenes.filter(s=>s.role==='CTA'),[v.scenes.at(-1)]);
      assert.equal(v.scenes.at(-1).action,v.cta);
      assert.equal(v.scenes.at(-1).end,duration);
    }
  }
  assert.equal(plan({message:'Crie um criativo cinematográfico para esse produto.'}).variants[0].cta,'Saiba mais');
  assert.equal(plan({message:'Crie um anúncio para Portugal.'}).variants[0].cta,'Saiba mais');
  assert.equal(plan({message:'Crie um anúncio para os EUA.'}).variants[0].cta,'Learn more');
});

test('Anúncios • direção mantém a chamada do plano e recusa preços gerados sem alterar o plano',()=>{
  const message='Crie um anúncio para o produto "Manual".';
  const p=plan({message});
  assert.match(direction.brief(p,message),/dor concreta/);
  const answer=change=>JSON.stringify({variantes:[{gancho:'Travou na leitura do diagrama?',cena:'Aponte para dois símbolos parecidos.',chamada:'Compre por R$ 19,90',...change}]});
  for(const change of [{gancho:'Só R$ 19,90'},{cena:'Mostrar oferta de vinte reais.'}]){
    const original=structuredClone(p);
    assert.throws(()=>direction.apply(p,message,answer(change)),/Preço/);
    assert.deepEqual(p,original);
  }
  assert.throws(()=>direction.apply(p,message,answer({gancho:'Saiba mais!'})),/Chamada antes/);
  direction.apply(p,message,answer());
  const v=p.variants[0];
  assert.equal(v.hook,'Travou na leitura do diagrama?');
  assert.equal(v.cta,'Saiba mais');
  assert.equal(v.scenes.at(-1).action,v.cta);
});

test('Anúncios • preserva texto literal e pedidos sem chamada e não herda ofertas antigas',()=>{
  const answer=JSON.stringify({variantes:[{gancho:'Outra pergunta?',cena:'Cena de abertura.',chamada:'Compre agora'}]});
  for(const [request,expected,opts] of [
    ['CTA “Ver a aula”.','Ver a aula'],['Sem CTA.',''],['Não inclua a chamada.',''],
    ['','Ver amostra',{cta:'Ver amostra'}],['','Saiba mais',{preferences:{settings:{cta:'Quero conhecer'}}}],
    ['','Saiba mais',{preferences:{settings:{cta:'Por R$ 19,90'}}}]
  ]){
    const message='Crie um anúncio para o produto "Manual". Troque o gancho por “Já ficou em dúvida?” '+request;
    const p=plan({message,...opts});
    direction.apply(p,message,answer);
    const v=p.variants[0];
    assert.equal(v.hook,'Já ficou em dúvida?');
    assert.equal(v.cta,expected);
    assert.equal(v.scenes.at(-1).role,expected?'CTA':'Fecho');
  }
});
