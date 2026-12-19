'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {cues,srt}=require('./capcut-timeline.cjs');
const {scheduleTitles,subtitles}=require('./capcut-media-text.cjs');
const cue=(text,startUs,endUs)=>({text,startUs,endUs});
function plan(words=[],options={}){
  return {width:1080,height:1920,introUs:0,durationUs:8500000,words,cues:cues(words),
    hook:'O gesto',cta:'Conheça a coleção',...options};
}
function tick(time){
  const [h,m,s,sub]=time.split(/[:,.]/).map(Number);
  return ((h*60+m)*60+s)*(time.includes(',')?1000:100)+sub;
}
function inspect(p,preset={}){
  const transcript=JSON.stringify(p.cues);
  const warnings=[];
  p.titleCues=scheduleTitles(p,warnings);
  const ass=subtitles(p,preset);
  const combined=[...p.cues,...p.titleCues].sort((a,b)=>a.startUs-b.startUs);
  const events=[...ass.matchAll(/^Dialogue: 0,([^,]+),([^,]+),(\w+),/gm)];
  const captions=[...srt(combined).matchAll(/^(\S+) --> (\S+)$/gm)];
  assert.equal(captions.length,combined.length);
  assert.equal(events.filter(e=>e[3]==='Title').length,p.titleCues.length);
  for(const source of [events,captions]){
    let prev=0;
    for(const [,from,to] of source){
      assert(tick(from)>=prev&&tick(to)>tick(from),from+' → '+to);
      prev=tick(to);
    }
  }
  assert.equal(JSON.stringify(p.cues),transcript);
  for(const title of p.titleCues){
    assert(title.startUs>=p.introUs&&title.endUs<=p.durationUs);
    assert(title.endUs-title.startUs>=1200000);
    assert(!p.words.some(w=>w.startUs<title.endUs&&title.startUs<w.endUs));
    assert.equal(title.startUs%10000,0);
    assert.equal(title.endUs%10000,0);
  }
  return {ass,events,warnings};
}
test('a fala ocupa toda a montagem e preserva o SRT, mesmo sem espaço para títulos',()=>{
  const p=plan([cue('Primeira frase',1500101,3000000),cue('Última frase',7165000,8499999)],{introUs:1500100});
  const r=inspect(p);
  assert.deepEqual(p.titleCues,[]);
  assert.equal(r.events.length,2);
  assert.equal(r.warnings.length,2);
  assert.match(r.warnings[0],/Gancho omitido.*sem fala.*foto/);
  assert.match(r.warnings[1],/CTA omitido.*sem fala.*foto/);
  assert.match(r.ass,/Dialogue: 0,0:00:01\.51,0:00:03\.00,Sub/);
});
test('abertura e fecho preservam margem para a vinheta e as falas, inclusive sem legendas',()=>{
  for(const show of [true,false]){
    const words=[cue('Uma frase',3375599,6905500)];
    const p=plan(words,{introUs:1500100,cues:show?cues(words):[]});
    const r=inspect(p);
    assert.equal(r.events.length,show?3:2);
    assert.deepEqual(p.titleCues,[cue(p.hook,1510000,3270000),cue(p.cta,7010000,8500000)]);
    assert.deepEqual(r.warnings,[]);
  }
});
test('cerâmica com 19 s e voz até 15,37 s termina com uma assinatura limpa',()=>{
  const p=plan([cue('Qual peça você colocaria?',13730000,15370000)],{durationUs:19000000,hook:''});
  const r=inspect(p,{name:'Filme de marca',captionStyle:'dynamic',animation:'pop'});
  assert.deepEqual(p.titleCues,[cue(p.cta,16300000,19000000)]);
  assert.deepEqual(r.warnings,[]);
  assert.match(r.ass,/\\fad\(180,180\)/);
  assert.doesNotMatch(r.ass,/\\move|\\fscx|\\1c/);
});
test('as cartelas dividem o espaço sem invadir a leitura e sem usar a vinheta',()=>{
  const p=plan([],{durationUs:4000000,introUs:1500000});
  const r=inspect(p);
  assert.equal(r.events.length,2);
  assert.deepEqual(p.titleCues,[cue(p.hook,1500000,2700000),cue(p.cta,2800000,4000000)]);
  const short=plan([],{durationUs:1800000});
  const partial=inspect(short);
  assert.equal(partial.events.length,1);
  assert.match(partial.warnings[0],/CTA omitido/);
  const long=plan([],{hook:'X'.repeat(100),cta:''});
  assert.match(inspect(long).warnings[0],/Encurte/);
});
test('reservar a narração sem transcrição e recusar variantes que perderiam sua diferença',()=>{
  const p=plan([],{voiceRegions:[{startUs:0,endUs:8500000}]});
  assert.equal(inspect(p).events.length,0);
  assert.throws(()=>scheduleTitles(p,[],2),/Gancho sem espaço.*versões.*foto/);
  assert.throws(()=>scheduleTitles({...p,hook:''},[],2),/CTA sem espaço.*versões.*foto/);
  const ok=plan([cue('Frase',4500000,8500000)]);
  const warnings=[];
  assert.deepEqual(scheduleTitles(ok,warnings,3),[cue(ok.hook,0,2700000)]);
  assert.match(warnings[0],/CTA omitido/);
});
test('voz dinâmica com palavras no mesmo centésimo exibe a frase inteira de uma só vez',()=>{
  const p=plan([cue('O',1530000,1532000),cue('gesto',1532000,1899500)]);
  const r=inspect(p,{captionStyle:'dynamic'});
  assert.equal(r.events.filter(e=>e[3]==='Sub').length,1);
  assert.match(r.ass,/Sub,.*O gesto/);
  assert.doesNotMatch(r.ass,/\\1c/);
});
test('CS e MS em pontos de arredondamento, virada de minuto e fronteiras de fala',()=>{
  for(const d of [0,499,500,4999,5000,9999]){
    const p=plan([cue('Um',58200000+d,59990000+d),cue('plano.',59990000+d,60000000+d),
      cue('Outro.',60000000+d,61230000+d)],{introUs:54100123,durationUs:65000000});
    const r=inspect(p,{captionStyle:'dynamic'});
    assert.equal(r.events.filter(e=>e[3]==='Sub').length,3);
    assert.match(r.ass,/\\1c/);
    const f=inspect(p,{name:'Filme de marca',captionStyle:'dynamic'});
    assert.equal(f.events.filter(e=>e[3]==='Sub').length,2);
    assert.doesNotMatch(f.ass,/\\1c/);
  }
});
test('não exportar SRT e ASS divergentes para marcações impossíveis',()=>{
  const p=plan([],{cues:[cue('Um',700000,800001),cue('Dois',800000,1000000)]});
  assert.throws(()=>inspect(p),/sobreposição/);
  const short=plan([cue('Curta',2000000,2001000)]);
  assert.throws(()=>inspect(short),/curta demais/);
});
