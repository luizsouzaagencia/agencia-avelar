'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const master=require('./mestre.cjs'),motion=require('./hyperframes.cjs');
const route=message=>master.plan({message,agent:'Automático',hasImages:true}).tasks.map(t=>t.agent);
const scene=(title,extra={})=>({duration:3,title,...extra});
const raw={format:'9:16',palette:'clay',style:'editorial',scenes:[scene('O barro ganha forma',{photo:1,focus:73}),scene('Para a mesa',{photo:1,focus:24})]};
test('Fotos da animação, legendas de fala e legenda de postagem têm os agentes certos',()=>{
  for(const message of [
    'Prepare um SRT da transcrição.',
    'Gere as legendas sincronizadas para minha gravação.',
    'Legende o vídeo com a transcrição em anexo.',
    'Edite meu vídeo, tire as pausas e prepare legendas em português.',
    'Edite o vídeo da loja de cerâmica usando esta transcrição. O original tem 16 segundos. Remova as pausas longas entre as quatro falas, preserve todas as palavras e prepare legendas em português. Diga o tempo que vamos economizar. Sem publicar.'
  ])assert.deepEqual(route(message),['Vórtex'],message);
  assert.deepEqual(route('Monte um filme animado em MP4 horizontal para a loja. Uma foto diferente por cena na ordem dos anexos.'),['HyperFrames']);
  assert.deepEqual(route('Crie um filme animado de 9 segundos em MP4 com a foto anexa.'),['HyperFrames']);
  assert.deepEqual(route('Escreva uma legenda de lançamento para o Instagram.'),['Copy']);
  assert.deepEqual(route('Edite o vídeo e escreva uma legenda para o Instagram.'),['Vórtex','Copy']);
  assert.deepEqual(route('Crie um vídeo animado em MP4 e uma legenda para o Instagram.'),['HyperFrames','Copy']);
  assert.deepEqual(route('Faça a animação e crie uma foto nova para a loja.'),['HyperFrames','Design']);
  assert.equal(master.subtitlesOnly('Prepare apenas as legendas SRT, sem cortes.'),true);
  assert.equal(master.subtitlesOnly('Edite o vídeo e prepare as legendas.'),false);
});
test('A revisão de uma frase conserva a foto e o corte aprovados',()=>{
  const prior=motion.validate(raw,1);
  const patch={...raw,palette:'noir',style:'studio',scenes:[scene('Ruído',{duration:1}),scene('Outra frase',{duration:4})]};
  const film=motion.validate(patch,1,'Troque o texto da segunda cena para “Outra frase”.',prior);
  const expected=structuredClone(prior);expected.scenes[1].title='Outra frase';
  assert.deepEqual(film,expected);
  assert.equal(motion.validate(patch,1,'Troque o texto da segunda cena e mude a cor.',prior).palette,'noir');
  assert.equal(motion.validate(patch,1,'Troque o texto da quarta cena',prior),null);
  assert.equal(motion.validate(patch,0,'Troque o texto da cena 2',prior),null);
});
test('A composição só aceita referências locais, campos conhecidos e texto escapado',()=>{
  for(const style of ['constructor','__proto__','<script>',false])assert.equal(motion.validate({...raw,style},1),null);
  for(const extra of [{focus:101},{focus:-1},{focus:Infinity},{focus:'50'},{layout:'background:url()'},{photo:5}]){
    assert.equal(motion.validate({...raw,scenes:[scene('Oi',extra)]},5),null);
  }
  const film=motion.validate({...raw,scenes:[scene('</h1><script>alert(1)</script>',{line:'<img onerror=alert(2)>',photo:1,layout:'detail'})]},1);
  const html=motion.composition(film,[,'webp']);
  assert.ok(html.includes('assets/p1.webp'));assert.ok(!html.includes('<script>alert'));assert.ok(html.includes('&lt;img'));
});
test('O roteiro respeita a duração total, o número de cenas e a transcrição literal',()=>{
  for(const request of ['Crie um vídeo de 7 segundos','Três cenas de 2 segundos.','MP4 16:9.','Use exatamente os títulos “Outro título” e “Para a mesa”.'])assert.equal(motion.validate(raw,1,request),null,request);
  const film=motion.validate(raw,1,'MP4 de 6 segundos, duas cenas de 3 segundos com os títulos “O barro ganha forma” e “Para a mesa”. Sem outros textos.');
  assert.equal(film.duration,6);assert.equal(film.scenes[1].start,3);
  assert.notEqual(film.scenes[1].layout,film.scenes[0].layout);
  assert.equal(motion.validate({...raw,style:undefined},1).style,'editorial');
  assert.equal(motion.validate({...raw,style:undefined,palette:'forest'},1,'Kit de ervas').style,'botanical');
});
test('Cada direção tem elementos e ritmo próprios nos três formatos',()=>{
  for(const format of ['9:16','16:9','1:1'])for(const [style,asset] of Object.entries({botanical:'class="blade"',editorial:'class="silk"',kinetic:'class="stripes"',studio:'class="sphere"'})){
    const film=motion.validate({...raw,format,style,scenes:[scene('Início'),scene('Fim')]});
    const html=motion.composition(film);
    assert.ok(html.includes(asset));assert.ok(html.includes('window.__timelines'));
    assert.ok(!html.includes('Math.random'));assert.ok(!html.includes('http://'));
  }
});
test('Uma foto por cena segue a ordem dos anexos e o ritmo solicitado',()=>{
  const request='Duas cenas de 3 segundos. Uma foto diferente por cena na ordem dos anexos.';
  const specs=(p1,p2,seconds=3)=>({...raw,scenes:[{...raw.scenes[0],photo:p1,duration:seconds},{...raw.scenes[1],photo:p2,duration:6-seconds}]});
  for(const plan of [specs(1,1),specs(2,1),specs(0,2),specs(1,2,2)])assert.equal(motion.validate(plan,2,request),null);
  assert.ok(motion.validate(specs(1,2),2,request));
  assert.equal(motion.validate(specs(0,1),1,'Quero a foto anexa em todas as cenas.'),null);
  const prior=motion.validate({...raw,scenes:[scene('Oi',{line:'Apoio aprovado'})]});
  const revision=motion.validate({...raw,scenes:[scene('Oi')]},0,'Troque o título da primeira cena para “Olá”.',prior);
  assert.equal(revision.scenes[0].title,'Olá');assert.equal(revision.scenes[0].line,'Apoio aprovado');
});
